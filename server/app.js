import express from 'express';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import ExcelJS from 'exceljs';
import { tx } from './db.js';
import { makeServices, METODE } from './services.js';
import { seedDemo, kosongkan, DEMO_ADMIN, DEMO_TENANT } from './seed.js';
import { invoicePdf, tabelPdf } from './pdf.js';
import { Err, today, nowIso, addDays, addMonths, hashPw, checkPw, genPassword, sha, rupiah, tglPanjang, periodeLabel,
  str, int, tgl, periode, oneOf } from './util.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SESI_JAM = 8;
const DUMMY = hashPw('dummy-password');

export function createApp({ db, demo, rekening, namaKos = 'KosManage' }) {
  const svc = makeServices(db);
  const get = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const run = (sql, ...p) => db.prepare(sql).run(...p);
  const B = (req) => req.body ?? {};
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self'; object-src 'self'",
    });
    next();
  });
  app.use(express.json({ limit: '400kb' }));
  // Perlindungan CSRF: permintaan yang mengubah data harus berupa JSON (tidak bisa dikirim lintas situs dari form biasa).
  app.use('/api', (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) return next(new Err(415, 'Content-Type harus application/json.'));
    next();
  });

  // ---------- sesi ----------
  const cookieVal = (req, n) => (req.headers.cookie || '').split(';').map((s) => s.trim().split('=')).find(([k]) => k === n)?.[1];
  function buatSesi(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    run('INSERT INTO sesi(token_hash,user_id,expires_at) VALUES(?,?,?)', sha(token), userId, new Date(Date.now() + SESI_JAM * 3600e3).toISOString());
    res.append('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESI_JAM * 3600}${process.env.COOKIE_SECURE ? '; Secure' : ''}`);
  }
  app.use('/api', (req, res, next) => {
    const t = cookieVal(req, 'sid');
    req.user = t ? get(`SELECT u.id,u.username,u.role,u.nama,u.email,u.telepon,u.jabatan,u.foto,u.created_at FROM sesi s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=? AND s.expires_at>? AND u.aktif=1`, sha(t), nowIso()) : null;
    req.sid = t ? sha(t) : null;
    next();
  });
  const perluLogin = (req, res, next) => (req.user ? next() : next(new Err(401, 'Silakan login terlebih dahulu.')));
  const perluPeran = (role) => (req, res, next) =>
    !req.user ? next(new Err(401, 'Silakan login terlebih dahulu.')) : req.user.role !== role ? next(new Err(403, 'Anda tidak memiliki akses ke halaman ini.')) : next();

  const gagal = new Map();
  app.get('/api/config', (req, res) => res.json({
    demo, nama: namaKos, rekening,
    akun_demo: demo ? { admin: DEMO_ADMIN, penghuni: DEMO_TENANT } : undefined,
  }));

  app.post('/api/login', (req, res) => {
    const username = String(B(req).username || '').trim().toLowerCase(), password = String(B(req).password || ''), role = B(req).role;
    const key = `${req.ip}|${username}`;
    const f = (gagal.get(key) || []).filter((x) => Date.now() - x < 600e3);
    if (f.length >= 8) throw new Err(429, 'Terlalu banyak percobaan login. Coba lagi dalam beberapa menit.');
    const u = get('SELECT * FROM users WHERE username=? AND aktif=1', username);
    const ok = checkPw(password, u ? u.password_hash : DUMMY) && u && u.role === role;
    if (!ok) {
      gagal.set(key, [...f, Date.now()]);
      throw new Err(401, 'Username atau password tidak cocok untuk peran ini.');
    }
    gagal.delete(key);
    buatSesi(res, u.id);
    res.json({ role: u.role });
  });
  app.post('/api/logout', (req, res) => {
    if (req.sid) run('DELETE FROM sesi WHERE token_hash=?', req.sid);
    res.append('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ ok: true });
  });

  // ---------- akun sendiri ----------
  app.get('/api/me', perluLogin, (req, res) => {
    const me = { ...req.user };
    if (me.role === 'penghuni')
      me.penghuni = get(`SELECT p.id, p.alamat, p.tgl_mulai, p.harga_sewa, p.status, k.kode AS kamar, k.fasilitas
        FROM penghuni p LEFT JOIN kamar k ON k.id=p.kamar_id WHERE p.user_id=?`, me.id);
    res.json(me);
  });
  app.put('/api/profil', perluLogin, (req, res) => {
    const b = B(req);
    const nama = str(b.nama, 'Nama', { max: 100 }), email = str(b.email, 'Email', { max: 120, req: false }), telepon = str(b.telepon, 'Telepon', { max: 30, req: false });
    if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Err(400, 'Format email tidak valid.');
    tx(db, () => {
      run('UPDATE users SET nama=?, email=?, telepon=? WHERE id=?', nama, email, telepon, req.user.id);
      if (req.user.role === 'admin') run('UPDATE users SET jabatan=? WHERE id=?', str(b.jabatan, 'Jabatan', { max: 60, req: false }), req.user.id);
      else run('UPDATE penghuni SET alamat=? WHERE user_id=?', str(b.alamat, 'Alamat', { max: 200, req: false }), req.user.id);
    });
    res.json({ ok: true });
  });
  app.post('/api/password', perluLogin, (req, res) => {
    const { lama, baru } = B(req);
    const u = get('SELECT password_hash FROM users WHERE id=?', req.user.id);
    if (!checkPw(String(lama || ''), u.password_hash)) throw new Err(400, 'Password lama salah.');
    if (typeof baru !== 'string' || baru.length < 8 || !/[a-z]/.test(baru) || !/[A-Z]/.test(baru) || !/\d/.test(baru))
      throw new Err(400, 'Password baru minimal 8 karakter dan memuat huruf kapital, huruf kecil, dan angka.');
    run('UPDATE users SET password_hash=? WHERE id=?', hashPw(baru), req.user.id);
    run('DELETE FROM sesi WHERE user_id=? AND token_hash<>?', req.user.id, req.sid);
    res.json({ ok: true });
  });
  app.post('/api/foto', perluLogin, (req, res) => {
    const d = String(B(req).data || '');
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > 300000) throw new Err(400, 'Foto harus PNG/JPEG/WebP maksimal sekitar 200 KB.');
    run('UPDATE users SET foto=? WHERE id=?', d, req.user.id);
    res.json({ ok: true });
  });
  app.get('/api/notifikasi', perluLogin, (req, res) => res.json({
    tak_terbaca: get('SELECT COUNT(*) AS n FROM notifikasi WHERE user_id=? AND dibaca=0', req.user.id).n,
    daftar: all('SELECT id,judul,isi,dibaca,created_at FROM notifikasi WHERE user_id=? ORDER BY id DESC LIMIT 30', req.user.id),
  }));
  app.post('/api/notifikasi/baca', perluLogin, (req, res) => {
    run('UPDATE notifikasi SET dibaca=1 WHERE user_id=?', req.user.id);
    res.json({ ok: true });
  });

  // ---------- query bersama ----------
  const statusTampil = () => `CASE WHEN t.status='belum_dibayar' AND t.jatuh_tempo < '${today()}' THEN 'terlambat' ELSE t.status END`;
  const TAGIHAN_SEL = () => `SELECT t.*, ${statusTampil()} AS status_tampil, u.nama AS nama_penghuni, k.kode AS kode_kamar,
    EXISTS(SELECT 1 FROM rating r WHERE r.tagihan_id=t.id) AS sudah_rating
    FROM tagihan t JOIN penghuni p ON p.id=t.penghuni_id JOIN users u ON u.id=p.user_id JOIN kamar k ON k.id=t.kamar_id`;
  function tagihanDetail(id, penghuniId) {
    const t = penghuniId ? get(TAGIHAN_SEL() + ' WHERE t.id=? AND t.penghuni_id=?', id, penghuniId) : get(TAGIHAN_SEL() + ' WHERE t.id=?', id);
    if (!t) throw new Err(404, 'Invoice tidak ditemukan.');
    const pembayaran = all('SELECT * FROM pembayaran WHERE tagihan_id=? ORDER BY id', t.id);
    return {
      tagihan: t, pembayaran,
      detail: all('SELECT deskripsi,jumlah FROM detail_tagihan WHERE tagihan_id=? ORDER BY id', t.id),
      pembayaran_aktif: pembayaran.find((p) => p.status === 'terverifikasi') || pembayaran.find((p) => p.status === 'menunggu') || null,
      riwayat: all(`SELECT r.status_lama,r.status_baru,r.waktu_perubahan,r.catatan,u.nama AS oleh FROM riwayat_status_invoice r
        LEFT JOIN users u ON u.id=r.diubah_oleh WHERE r.tagihan_id=? ORDER BY r.id`, t.id),
    };
  }
  function kirimPdf(res, d, unduh) {
    const lunas = d.tagihan.status === 'sudah_dibayar';
    res.set({ 'Content-Type': 'application/pdf',
      'Content-Disposition': `${unduh ? 'attachment' : 'inline'}; filename="${lunas ? 'bukti-pembayaran' : 'invoice'}-${d.tagihan.nomor_invoice}.pdf"` });
    invoicePdf(res, d, { demo, rekening, namaKos });
  }

  const saldoSampai = (akhir) => get(`SELECT (SELECT COALESCE(SUM(jumlah),0) FROM modal WHERE tanggal<=?)
    + (SELECT COALESCE(SUM(jumlah),0) FROM kas_masuk WHERE tanggal<=?) - (SELECT COALESCE(SUM(jumlah),0) FROM kas_keluar WHERE tanggal<=?) AS s`, akhir, akhir, akhir).s;
  const bulanTerakhir = (n) => Array.from({ length: n }, (_, i) => addMonths(today().slice(0, 7), i - n + 1));
  const seri = (view, bulan) => {
    const r = all(`SELECT substr(tanggal,1,7) AS b, SUM(jumlah) AS j FROM ${view} WHERE substr(tanggal,1,7)>=? GROUP BY b`, bulan[0]);
    return bulan.map((b) => r.find((x) => x.b === b)?.j || 0);
  };

  // ======================= ADMIN =======================
  const A = express.Router();
  A.use(perluPeran('admin'));
  app.use('/api/admin', A);

  A.get('/dashboard', (req, res) => {
    const t0 = today(), bln = t0.slice(0, 7);
    const k = Object.fromEntries(all('SELECT status, COUNT(*) AS n FROM kamar GROUP BY status').map((r) => [r.status, r.n]));
    const sum = (sql, ...p) => get(sql, ...p).s || 0;
    const st = (s) => get(`SELECT COUNT(*) AS n, COALESCE(SUM(t.total),0) AS j FROM tagihan t WHERE ${statusTampil()}=?`, s);
    const bulan = bulanTerakhir(6);
    const masuk = seri('kas_masuk', bulan), keluar = seri('kas_keluar', bulan);
    const bayarBulan = all(`SELECT periode, SUM(status='sudah_dibayar') AS lunas, SUM(status IN('belum_dibayar','menunggu_verifikasi')) AS belum
      FROM tagihan WHERE periode>=? GROUP BY periode`, bulan[0]);
    res.json({
      kamar: { total: all('SELECT 1 FROM kamar').length, terisi: k.terisi || 0, kosong: k.kosong || 0, maintenance: k.maintenance || 0 },
      penghuni_aktif: get("SELECT COUNT(*) AS n FROM penghuni WHERE status='aktif'").n,
      pendapatan_bulan: sum("SELECT SUM(jumlah) AS s FROM kas_masuk WHERE substr(tanggal,1,7)=?", bln),
      pengeluaran_bulan: sum("SELECT SUM(jumlah) AS s FROM kas_keluar WHERE substr(tanggal,1,7)=?", bln),
      saldo_kas: saldoSampai('9999-12-31'),
      belum_dibayar: st('belum_dibayar'), terlambat: st('terlambat'), menunggu: st('menunggu_verifikasi'), lunas: st('sudah_dibayar'),
      unpaid: get(`SELECT COUNT(*) AS n FROM tagihan WHERE status IN('belum_dibayar','menunggu_verifikasi')`).n,
      paid: get(`SELECT COUNT(*) AS n FROM tagihan WHERE status='sudah_dibayar'`).n,
      menunggu_verifikasi: all(`SELECT pb.id, pb.nomor_transaksi, pb.metode, pb.jumlah, t.nomor_invoice, t.id AS tagihan_id, u.nama
        FROM pembayaran pb JOIN tagihan t ON t.id=pb.tagihan_id JOIN penghuni p ON p.id=t.penghuni_id JOIN users u ON u.id=p.user_id
        WHERE pb.status='menunggu' ORDER BY pb.id`),
      grafik: {
        bulan, pendapatan: masuk, pengeluaran: keluar,
        saldo: bulan.map((b) => saldoSampai(b + '-31')),
        pembayaran: bulan.map((b) => ({ lunas: bayarBulan.find((x) => x.periode === b)?.lunas || 0, belum: bayarBulan.find((x) => x.periode === b)?.belum || 0 })),
      },
      aktivitas: all(`SELECT * FROM (
        SELECT 'pembayaran' AS jenis, p.created_at AS waktu, 'Pembayaran ' || u.nama || ' (' || t.nomor_invoice || ')' AS teks, p.jumlah AS nilai
          FROM pembayaran p JOIN tagihan t ON t.id=p.tagihan_id JOIN penghuni pe ON pe.id=t.penghuni_id JOIN users u ON u.id=pe.user_id WHERE p.status<>'ditolak'
        UNION ALL SELECT 'aset', created_at, 'Pembelian ' || nama_aset, total FROM pembelian_aset
        UNION ALL SELECT 'maintenance', created_at, jenis, biaya FROM maintenance
        UNION ALL SELECT 'penghuni', pe.created_at, 'Penghuni baru: ' || u.nama, NULL FROM penghuni pe JOIN users u ON u.id=pe.user_id
        UNION ALL SELECT 'tagihan', t.created_at, 'Invoice ' || t.nomor_invoice || ' untuk ' || u.nama, t.total
          FROM tagihan t JOIN penghuni pe ON pe.id=t.penghuni_id JOIN users u ON u.id=pe.user_id
      ) ORDER BY waktu DESC LIMIT 10`),
    });
  });

  // ---- kamar ----
  const kamarBody = (b) => ({
    kode: str(b.kode, 'Kode kamar', { max: 20 }).toUpperCase(), nomor: str(b.nomor, 'Nomor kamar', { max: 20 }),
    harga: int(b.harga, 'Harga sewa'), fasilitas: str(b.fasilitas, 'Fasilitas', { max: 300, req: false }),
    keterangan: str(b.keterangan, 'Keterangan', { max: 300, req: false }),
  });
  A.get('/kamar', (req, res) => res.json(all(`SELECT k.*, (SELECT u.nama FROM penghuni p JOIN users u ON u.id=p.user_id
    WHERE p.kamar_id=k.id AND p.status='aktif') AS penghuni FROM kamar k ORDER BY k.kode`)));
  A.get('/kamar/:id', (req, res) => {
    const k = get('SELECT * FROM kamar WHERE id=?', req.params.id);
    if (!k) throw new Err(404, 'Kamar tidak ditemukan.');
    res.json({ ...k, penghuni: get(`SELECT p.id, u.nama, p.tgl_mulai, p.harga_sewa FROM penghuni p JOIN users u ON u.id=p.user_id WHERE p.kamar_id=? AND p.status='aktif'`, k.id) || null,
      riwayat: all(`SELECT u.nama, r.mulai, r.selesai FROM riwayat_kamar r JOIN penghuni p ON p.id=r.penghuni_id JOIN users u ON u.id=p.user_id WHERE r.kamar_id=? ORDER BY r.mulai DESC`, k.id) });
  });
  A.post('/kamar', (req, res) => {
    const d = kamarBody(B(req)), status = oneOf(B(req).status || 'kosong', ['kosong', 'maintenance'], 'Status');
    if (get('SELECT 1 FROM kamar WHERE kode=?', d.kode)) throw new Err(409, `Kode kamar ${d.kode} sudah digunakan.`);
    const r = run('INSERT INTO kamar(kode,nomor,harga,fasilitas,status,keterangan) VALUES(?,?,?,?,?,?)', d.kode, d.nomor, d.harga, d.fasilitas, status, d.keterangan);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });
  A.put('/kamar/:id', (req, res) => {
    const k = get('SELECT * FROM kamar WHERE id=?', req.params.id);
    if (!k) throw new Err(404, 'Kamar tidak ditemukan.');
    const d = kamarBody(B(req));
    const dup = get('SELECT 1 FROM kamar WHERE kode=? AND id<>?', d.kode, k.id);
    if (dup) throw new Err(409, `Kode kamar ${d.kode} sudah digunakan.`);
    const aktif = get("SELECT 1 FROM penghuni WHERE kamar_id=? AND status='aktif'", k.id);
    const status = aktif ? 'terisi' : oneOf(B(req).status, ['kosong', 'maintenance'], 'Status');
    run('UPDATE kamar SET kode=?,nomor=?,harga=?,fasilitas=?,status=?,keterangan=? WHERE id=?', d.kode, d.nomor, d.harga, d.fasilitas, status, d.keterangan, k.id);
    res.json({ ok: true });
  });
  A.delete('/kamar/:id', (req, res) => {
    const id = Number(req.params.id);
    if (get('SELECT 1 FROM penghuni WHERE kamar_id=? UNION SELECT 1 FROM riwayat_kamar WHERE kamar_id=? UNION SELECT 1 FROM tagihan WHERE kamar_id=?', id, id, id))
      throw new Err(409, 'Kamar memiliki riwayat penghuni atau tagihan, sehingga tidak dapat dihapus. Ubah status kamar saja.');
    run('DELETE FROM kamar WHERE id=?', id);
    res.json({ ok: true });
  });

  // ---- penghuni ----
  const PENGHUNI_SEL = `SELECT p.id, p.user_id, u.nama, u.telepon, u.email, p.alamat, k.kode AS kamar, p.kamar_id, p.tgl_mulai, p.tgl_selesai,
    p.harga_sewa, p.status, u.username, u.aktif AS akun_aktif FROM penghuni p JOIN users u ON u.id=p.user_id LEFT JOIN kamar k ON k.id=p.kamar_id`;
  A.get('/penghuni', (req, res) => res.json(all(PENGHUNI_SEL + " ORDER BY (p.status='aktif') DESC, k.kode, u.nama")));
  const penghuniBody = (b) => {
    const email = str(b.email, 'Email', { max: 120, req: false });
    if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Err(400, 'Format email tidak valid.');
    return { nama: str(b.nama, 'Nama lengkap', { max: 100 }), telepon: str(b.telepon, 'Telepon', { max: 30, req: false }), email,
      alamat: str(b.alamat, 'Alamat', { max: 200, req: false }), tgl_mulai: tgl(b.tgl_mulai, 'Tanggal mulai'), harga_sewa: int(b.harga_sewa, 'Harga sewa') };
  };
  A.post('/penghuni', (req, res) => {
    const d = penghuniBody(B(req));
    const r = svc.tambahPenghuni({ ...d, kamar_id: int(B(req).kamar_id, 'Kamar', { min: 1 }) });
    res.status(201).json(r); // password sementara hanya ditampilkan sekali di sini
  });
  A.put('/penghuni/:id', (req, res) => {
    const p = get('SELECT * FROM penghuni WHERE id=?', req.params.id);
    if (!p) throw new Err(404, 'Penghuni tidak ditemukan.');
    const d = penghuniBody(B(req));
    tx(db, () => {
      run('UPDATE users SET nama=?, telepon=?, email=? WHERE id=?', d.nama, d.telepon, d.email, p.user_id);
      run('UPDATE penghuni SET alamat=?, tgl_mulai=?, harga_sewa=? WHERE id=?', d.alamat, d.tgl_mulai, d.harga_sewa, p.id);
    });
    res.json({ ok: true });
  });
  A.post('/penghuni/:id/pindah', (req, res) =>
    res.json({ kamar: svc.pindahKamar(Number(req.params.id), int(B(req).kamar_id, 'Kamar', { min: 1 }), B(req).harga_sewa === '' || B(req).harga_sewa == null ? undefined : int(B(req).harga_sewa, 'Harga sewa')) }));
  A.post('/penghuni/:id/reset-password', (req, res) => {
    const p = get('SELECT p.user_id, u.username FROM penghuni p JOIN users u ON u.id=p.user_id WHERE p.id=?', req.params.id);
    if (!p) throw new Err(404, 'Penghuni tidak ditemukan.');
    const password = genPassword();
    run('UPDATE users SET password_hash=? WHERE id=?', hashPw(password), p.user_id);
    run('DELETE FROM sesi WHERE user_id=?', p.user_id);
    res.json({ username: p.username, password });
  });
  A.post('/penghuni/:id/nonaktif', (req, res) => { svc.nonaktifkan(Number(req.params.id)); res.json({ ok: true }); });
  A.delete('/penghuni/:id', (req, res) => {
    const p = get('SELECT * FROM penghuni WHERE id=?', req.params.id);
    if (!p) throw new Err(404, 'Penghuni tidak ditemukan.');
    if (get('SELECT 1 FROM tagihan WHERE penghuni_id=?', p.id)) throw new Err(409, 'Penghuni memiliki invoice, sehingga tidak dapat dihapus. Nonaktifkan saja.');
    tx(db, () => {
      if (p.status === 'aktif') run("UPDATE kamar SET status='kosong' WHERE id=?", p.kamar_id);
      run('DELETE FROM riwayat_kamar WHERE penghuni_id=?', p.id);
      run('DELETE FROM penghuni WHERE id=?', p.id);
      run('DELETE FROM users WHERE id=?', p.user_id);
    });
    res.json({ ok: true });
  });

  // ---- pembelian aset ----
  const asetBody = (b) => {
    const jumlah = int(b.jumlah, 'Jumlah', { min: 1, max: 100000 }), harga = int(b.harga_satuan, 'Harga satuan');
    return { tanggal: tgl(b.tanggal, 'Tanggal'), nama: str(b.nama_aset, 'Nama aset', { max: 100 }), kategori: str(b.kategori, 'Kategori', { max: 50 }),
      jumlah, harga, total: jumlah * harga, pemasok: str(b.pemasok, 'Pemasok', { max: 100, req: false }), metode: str(b.metode, 'Metode', { max: 50, req: false }),
      ket: str(b.keterangan, 'Keterangan', { max: 300, req: false }) };
  };
  A.get('/pembelian', (req, res) => res.json(all('SELECT * FROM pembelian_aset ORDER BY tanggal DESC, id DESC')));
  A.post('/pembelian', (req, res) => {
    const d = asetBody(B(req));
    const id = tx(db, () => {
      const r = run('INSERT INTO pembelian_aset(tanggal,nama_aset,kategori,jumlah,harga_satuan,total,pemasok,metode,keterangan,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
        d.tanggal, d.nama, d.kategori, d.jumlah, d.harga, d.total, d.pemasok, d.metode, d.ket, nowIso());
      run('INSERT INTO aset(pembelian_id,nama,kategori,jumlah,nilai_perolehan,tgl_perolehan) VALUES(?,?,?,?,?,?)', r.lastInsertRowid, d.nama, d.kategori, d.jumlah, d.total, d.tanggal);
      return Number(r.lastInsertRowid);
    });
    res.status(201).json({ id });
  });
  A.put('/pembelian/:id', (req, res) => {
    const d = asetBody(B(req)), id = Number(req.params.id);
    if (!get('SELECT 1 FROM pembelian_aset WHERE id=?', id)) throw new Err(404, 'Pembelian tidak ditemukan.');
    tx(db, () => {
      run('UPDATE pembelian_aset SET tanggal=?,nama_aset=?,kategori=?,jumlah=?,harga_satuan=?,total=?,pemasok=?,metode=?,keterangan=? WHERE id=?',
        d.tanggal, d.nama, d.kategori, d.jumlah, d.harga, d.total, d.pemasok, d.metode, d.ket, id);
      run('UPDATE aset SET nama=?,kategori=?,jumlah=?,nilai_perolehan=?,tgl_perolehan=? WHERE pembelian_id=?', d.nama, d.kategori, d.jumlah, d.total, d.tanggal, id);
    });
    res.json({ ok: true });
  });
  A.delete('/pembelian/:id', (req, res) => { run('DELETE FROM pembelian_aset WHERE id=?', req.params.id); res.json({ ok: true }); });
  A.get('/aset', (req, res) => res.json(all('SELECT * FROM aset ORDER BY tgl_perolehan DESC')));

  // ---- maintenance ----
  const mtBody = (b) => ({ tanggal: tgl(b.tanggal, 'Tanggal'), jenis: str(b.jenis, 'Jenis jasa', { max: 100 }), penyedia: str(b.penyedia, 'Penyedia jasa', { max: 100, req: false }),
    deskripsi: str(b.deskripsi, 'Deskripsi', { max: 300, req: false }), biaya: int(b.biaya, 'Biaya'),
    status: oneOf(b.status || 'selesai', ['direncanakan', 'berlangsung', 'selesai'], 'Status'), ket: str(b.keterangan, 'Keterangan', { max: 300, req: false }) });
  A.get('/maintenance', (req, res) => res.json(all('SELECT * FROM maintenance ORDER BY tanggal DESC, id DESC')));
  A.post('/maintenance', (req, res) => {
    const d = mtBody(B(req));
    const r = run('INSERT INTO maintenance(tanggal,jenis,penyedia,deskripsi,biaya,status,keterangan,created_at) VALUES(?,?,?,?,?,?,?,?)', d.tanggal, d.jenis, d.penyedia, d.deskripsi, d.biaya, d.status, d.ket, nowIso());
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });
  A.put('/maintenance/:id', (req, res) => {
    const d = mtBody(B(req));
    const r = run('UPDATE maintenance SET tanggal=?,jenis=?,penyedia=?,deskripsi=?,biaya=?,status=?,keterangan=? WHERE id=?', d.tanggal, d.jenis, d.penyedia, d.deskripsi, d.biaya, d.status, d.ket, req.params.id);
    if (!r.changes) throw new Err(404, 'Data tidak ditemukan.');
    res.json({ ok: true });
  });
  A.delete('/maintenance/:id', (req, res) => { run('DELETE FROM maintenance WHERE id=?', req.params.id); res.json({ ok: true }); });

  // ---- tagihan ----
  A.get('/tagihan', (req, res) => {
    const { status, periode: per } = req.query;
    let sql = TAGIHAN_SEL() + ' WHERE 1=1';
    const p = [];
    if (per) { sql += ' AND t.periode=?'; p.push(periode(per)); }
    if (status) sql += ` AND ${statusTampil()}='${oneOf(status, ['belum_dibayar', 'menunggu_verifikasi', 'sudah_dibayar', 'terlambat', 'dibatalkan'], 'Status')}'`;
    res.json(all(sql + ' ORDER BY t.periode DESC, k.kode', ...p));
  });
  A.get('/tagihan/:id', (req, res) => res.json(tagihanDetail(req.params.id)));
  A.get('/tagihan/:id/pdf', (req, res) => kirimPdf(res, tagihanDetail(req.params.id), req.query.unduh));
  A.post('/tagihan', (req, res) => {
    const b = B(req);
    const id = svc.buatTagihan({ penghuni_id: int(b.penghuni_id, 'Penghuni', { min: 1 }), periode: periode(b.periode), jatuh_tempo: tgl(b.jatuh_tempo, 'Jatuh tempo'),
      biaya_tambahan: int(b.biaya_tambahan, 'Biaya tambahan', { req: false }), ket_biaya: str(b.ket_biaya, 'Keterangan biaya', { max: 100, req: false }),
      diskon: int(b.diskon, 'Diskon', { req: false }), oleh: req.user.id });
    res.status(201).json({ id });
  });
  A.post('/tagihan/bulanan', (req, res) =>
    res.json(svc.generateBulanan({ periode: periode(B(req).periode), jatuh_tempo: tgl(B(req).jatuh_tempo, 'Jatuh tempo'), oleh: req.user.id })));
  A.put('/tagihan/:id', (req, res) => {
    const b = B(req);
    svc.ubahTagihan(Number(req.params.id), { biaya_tambahan: int(b.biaya_tambahan, 'Biaya tambahan', { req: false }), ket_biaya: str(b.ket_biaya, 'Keterangan biaya', { max: 100, req: false }),
      diskon: int(b.diskon, 'Diskon', { req: false }), jatuh_tempo: tgl(b.jatuh_tempo, 'Jatuh tempo'), oleh: req.user.id });
    res.json({ ok: true });
  });
  A.post('/tagihan/:id/batal', (req, res) => { svc.batalTagihan(Number(req.params.id), req.user.id, str(B(req).alasan, 'Alasan', { max: 200, req: false })); res.json({ ok: true }); });
  A.post('/tagihan/:id/pengingat', (req, res) => {
    const t = get('SELECT t.*, p.user_id FROM tagihan t JOIN penghuni p ON p.id=t.penghuni_id WHERE t.id=?', req.params.id);
    if (!t) throw new Err(404, 'Invoice tidak ditemukan.');
    if (t.status !== 'belum_dibayar') throw new Err(409, 'Pengingat hanya untuk invoice yang belum dibayar.');
    svc.notif(t.user_id, 'Pengingat pembayaran', `Invoice ${t.nomor_invoice} sebesar ${rupiah(t.total)} jatuh tempo ${tglPanjang(t.jatuh_tempo)}.`);
    res.json({ ok: true });
  });
  A.post('/tagihan/:id/bayar-tunai', (req, res) => { svc.bayarTunai(Number(req.params.id), req.user.id); res.json({ ok: true }); });
  A.post('/pembayaran/:id/verifikasi', (req, res) => { svc.verifikasi(Number(req.params.id), req.user.id); res.json({ ok: true }); });
  A.post('/pembayaran/:id/tolak', (req, res) => { svc.tolak(Number(req.params.id), req.user.id, str(B(req).alasan, 'Alasan', { max: 200, req: false })); res.json({ ok: true }); });

  // ---- evaluasi (hanya baca) ----
  A.get('/evaluasi', (req, res) => res.json({
    rata: get(`SELECT COUNT(*) AS n, ROUND(AVG(kebersihan),2) AS kebersihan, ROUND(AVG(fasilitas),2) AS fasilitas, ROUND(AVG(keamanan),2) AS keamanan,
      ROUND(AVG(pelayanan),2) AS pelayanan, ROUND(AVG(kenyamanan),2) AS kenyamanan, ROUND(AVG(keseluruhan),2) AS keseluruhan FROM rating`),
    daftar: all(`SELECT r.id, r.created_at, t.periode, t.nomor_invoice, u.nama, k.kode AS kamar, r.kebersihan, r.fasilitas, r.keamanan, r.pelayanan, r.kenyamanan, r.keseluruhan,
      ks.kritik, ks.saran FROM rating r JOIN tagihan t ON t.id=r.tagihan_id JOIN penghuni p ON p.id=r.penghuni_id JOIN users u ON u.id=p.user_id
      JOIN kamar k ON k.id=t.kamar_id LEFT JOIN kritik_saran ks ON ks.rating_id=r.id ORDER BY r.created_at DESC, r.id DESC`),
  }));

  // ---- pengumuman ----
  A.get('/pengumuman', (req, res) => res.json(all('SELECT * FROM pengumuman ORDER BY id DESC')));
  A.post('/pengumuman', (req, res) => {
    const judul = str(B(req).judul, 'Judul', { max: 120 }), isi = str(B(req).isi, 'Isi', { max: 1000 });
    const id = tx(db, () => {
      const r = run('INSERT INTO pengumuman(judul,isi,tanggal,created_at) VALUES(?,?,?,?)', judul, isi, today(), nowIso());
      for (const p of all("SELECT user_id FROM penghuni WHERE status='aktif'")) svc.notif(p.user_id, 'Pengumuman: ' + judul, isi, `pengumuman:${r.lastInsertRowid}`);
      return Number(r.lastInsertRowid);
    });
    res.status(201).json({ id });
  });
  A.delete('/pengumuman/:id', (req, res) => { run('DELETE FROM pengumuman WHERE id=?', req.params.id); res.json({ ok: true }); });

  // ---- akuntansi ----
  const rentang = (q) => {
    const dari = q.dari ? tgl(q.dari, 'Tanggal awal') : '0000-01-01', sampai = q.sampai ? tgl(q.sampai, 'Tanggal akhir') : '9999-12-31';
    return { dari, sampai };
  };
  A.get('/akuntansi', (req, res) => {
    const { dari, sampai } = rentang(req.query);
    const s = (sql, ...p) => get(sql, ...p).s || 0;
    const modalJenis = (j) => s('SELECT SUM(jumlah) AS s FROM modal WHERE jenis=? AND tanggal BETWEEN ? AND ?', j, dari, sampai);
    const pend = all('SELECT kategori, SUM(jumlah) AS jumlah FROM kas_masuk WHERE tanggal BETWEEN ? AND ? GROUP BY kategori', dari, sampai);
    const peng = all('SELECT kategori, SUM(jumlah) AS jumlah FROM kas_keluar WHERE tanggal BETWEEN ? AND ? GROUP BY kategori ORDER BY jumlah DESC', dari, sampai);
    const bulan = bulanTerakhir(12);
    res.json({
      rentang: { dari, sampai },
      modal_awal: modalJenis('modal_awal'), tambahan_modal: modalJenis('tambahan_modal'), investasi_pemilik: modalJenis('investasi_pemilik'),
      total_pendapatan: pend.reduce((a, r) => a + r.jumlah, 0), total_pengeluaran: peng.reduce((a, r) => a + r.jumlah, 0),
      saldo_kas: saldoSampai(sampai),
      piutang: s("SELECT SUM(total) AS s FROM tagihan WHERE status IN('belum_dibayar','menunggu_verifikasi') AND tgl_terbit<=?", sampai),
      total_aset: s('SELECT SUM(total) AS s FROM pembelian_aset WHERE tanggal BETWEEN ? AND ?', dari, sampai),
      total_maintenance: s('SELECT SUM(biaya) AS s FROM maintenance WHERE tanggal BETWEEN ? AND ?', dari, sampai),
      pendapatan: pend, pengeluaran: peng,
      operasional: peng.filter((r) => !['Pembelian aset'].includes(r.kategori)),
      grafik: { bulan, pendapatan: seri('kas_masuk', bulan), pengeluaran: seri('kas_keluar', bulan), saldo: bulan.map((b) => saldoSampai(b + '-31')) },
    });
  });
  A.get('/transaksi', (req, res) => res.json([
    ...all("SELECT id,'pengeluaran' AS jenis,tanggal,kategori AS kategori,jumlah,keterangan FROM pengeluaran"),
    ...all("SELECT id,'pendapatan' AS jenis,tanggal,'Pendapatan lainnya' AS kategori,jumlah,keterangan FROM pendapatan"),
    ...all("SELECT id,'modal' AS jenis,tanggal,jenis AS kategori,jumlah,keterangan FROM modal"),
  ].sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1))));
  A.post('/transaksi', (req, res) => {
    const b = B(req), jenis = oneOf(b.jenis, ['pengeluaran', 'pendapatan', 'modal'], 'Jenis transaksi');
    const d = { tanggal: tgl(b.tanggal, 'Tanggal'), jumlah: int(b.jumlah, 'Jumlah', { min: 1 }), ket: str(b.keterangan, 'Keterangan', { max: 200, req: false }) };
    if (jenis === 'pengeluaran')
      run('INSERT INTO pengeluaran(tanggal,kategori,jumlah,keterangan,created_at) VALUES(?,?,?,?,?)', d.tanggal,
        oneOf(b.kategori, ['Listrik', 'Air', 'Internet', 'Kebersihan', 'Operasional lainnya'], 'Kategori'), d.jumlah, d.ket, nowIso());
    else if (jenis === 'pendapatan') run('INSERT INTO pendapatan(tanggal,jumlah,keterangan,created_at) VALUES(?,?,?,?)', d.tanggal, d.jumlah, d.ket, nowIso());
    else run('INSERT INTO modal(tanggal,jenis,jumlah,keterangan,created_at) VALUES(?,?,?,?,?)', d.tanggal,
      oneOf(b.kategori, ['modal_awal', 'tambahan_modal', 'investasi_pemilik'], 'Jenis modal'), d.jumlah, d.ket, nowIso());
    res.status(201).json({ ok: true });
  });
  A.delete('/transaksi/:jenis/:id', (req, res) => {
    const tabel = { pengeluaran: 'pengeluaran', pendapatan: 'pendapatan', modal: 'modal' }[req.params.jenis];
    if (!tabel) throw new Err(400, 'Jenis transaksi tidak valid.');
    run(`DELETE FROM ${tabel} WHERE id=?`, req.params.id);
    res.json({ ok: true });
  });

  // ---- laporan ----
  const M = { fmt: 'tgl' };
  function buatLaporan(jenis, { dari, sampai }) {
    const r = (sql, ...p) => all(sql, ...p).map((o) => Object.values(o));
    switch (jenis) {
      case 'pendapatan': return { judul: 'Laporan pendapatan', kolom: [{ label: 'Tanggal', fmt: 'tgl' }, { label: 'Kategori' }, { label: 'Keterangan' }, { label: 'Jumlah', fmt: 'rp' }],
        baris: r('SELECT tanggal,kategori,keterangan,jumlah FROM kas_masuk WHERE tanggal BETWEEN ? AND ? ORDER BY tanggal', dari, sampai) };
      case 'pengeluaran': return { judul: 'Laporan pengeluaran', kolom: [{ label: 'Tanggal', fmt: 'tgl' }, { label: 'Kategori' }, { label: 'Keterangan' }, { label: 'Jumlah', fmt: 'rp' }],
        baris: r('SELECT tanggal,kategori,keterangan,jumlah FROM kas_keluar WHERE tanggal BETWEEN ? AND ? ORDER BY tanggal', dari, sampai) };
      case 'modal': return { judul: 'Laporan modal', kolom: [{ label: 'Tanggal', fmt: 'tgl' }, { label: 'Jenis' }, { label: 'Keterangan' }, { label: 'Jumlah', fmt: 'rp' }],
        baris: r("SELECT tanggal, REPLACE(jenis,'_',' '), keterangan, jumlah FROM modal WHERE tanggal BETWEEN ? AND ? ORDER BY tanggal", dari, sampai) };
      case 'arus_kas': {
        const rows = [
          ...all("SELECT tanggal,'Modal' AS kategori, REPLACE(jenis,'_',' ') AS ket, jumlah AS masuk, 0 AS keluar FROM modal WHERE tanggal BETWEEN ? AND ?", dari, sampai),
          ...all('SELECT tanggal,kategori,keterangan AS ket,jumlah AS masuk,0 AS keluar FROM kas_masuk WHERE tanggal BETWEEN ? AND ?', dari, sampai),
          ...all('SELECT tanggal,kategori,keterangan AS ket,0 AS masuk,jumlah AS keluar FROM kas_keluar WHERE tanggal BETWEEN ? AND ?', dari, sampai),
        ].sort((a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : b.masuk - a.masuk));
        let saldo = dari > '0000-01-01' ? saldoSampai(addDays(dari, -1)) : 0;
        const baris = rows.map((x) => [x.tanggal, x.kategori, x.ket, x.masuk, x.keluar, (saldo += x.masuk - x.keluar)]);
        return { judul: 'Laporan arus kas', kolom: [{ label: 'Tanggal', fmt: 'tgl' }, { label: 'Kategori' }, { label: 'Keterangan' }, { label: 'Masuk', fmt: 'rp' }, { label: 'Keluar', fmt: 'rp' }, { label: 'Saldo', fmt: 'rp' }], baris };
      }
      case 'piutang': return { judul: 'Laporan piutang', kolom: [{ label: 'Invoice' }, { label: 'Penghuni' }, { label: 'Kamar' }, { label: 'Periode' }, { label: 'Jatuh tempo', fmt: 'tgl' }, { label: 'Status' }, { label: 'Total', fmt: 'rp' }],
        baris: all(`${TAGIHAN_SEL()} WHERE t.status IN('belum_dibayar','menunggu_verifikasi') AND t.tgl_terbit<=? ORDER BY t.jatuh_tempo`, sampai)
          .map((t) => [t.nomor_invoice, t.nama_penghuni, t.kode_kamar, periodeLabel(t.periode), t.jatuh_tempo, { belum_dibayar: 'Belum dibayar', terlambat: 'Terlambat', menunggu_verifikasi: 'Menunggu verifikasi' }[t.status_tampil], t.total]) };
      case 'aset': return { judul: 'Laporan aset', kolom: [{ label: 'Tanggal perolehan', fmt: 'tgl' }, { label: 'Aset' }, { label: 'Kategori' }, { label: 'Jumlah' }, { label: 'Nilai perolehan', fmt: 'rp' }, { label: 'Kondisi' }],
        baris: r('SELECT tgl_perolehan,nama,kategori,jumlah,nilai_perolehan,kondisi FROM aset WHERE tgl_perolehan BETWEEN ? AND ? ORDER BY tgl_perolehan', dari, sampai) };
      case 'rekap': {
        const bln = new Set([...all('SELECT DISTINCT substr(tanggal,1,7) AS b FROM kas_masuk WHERE tanggal BETWEEN ? AND ?', dari, sampai),
          ...all('SELECT DISTINCT substr(tanggal,1,7) AS b FROM kas_keluar WHERE tanggal BETWEEN ? AND ?', dari, sampai),
          ...all('SELECT DISTINCT substr(tanggal,1,7) AS b FROM modal WHERE tanggal BETWEEN ? AND ?', dari, sampai)].map((x) => x.b));
        const s = (v, b) => get(`SELECT COALESCE(SUM(jumlah),0) AS s FROM ${v} WHERE substr(tanggal,1,7)=? AND tanggal BETWEEN ? AND ?`, b, dari, sampai).s;
        const baris = [...bln].sort().map((b) => [periodeLabel(b), s('modal', b), s('kas_masuk', b), s('kas_keluar', b), s('kas_masuk', b) - s('kas_keluar', b), saldoSampai(b + '-31')]);
        return { judul: 'Rekapitulasi bulanan', kolom: [{ label: 'Bulan' }, { label: 'Modal', fmt: 'rp' }, { label: 'Pendapatan', fmt: 'rp' }, { label: 'Pengeluaran', fmt: 'rp' }, { label: 'Selisih', fmt: 'rp' }, { label: 'Saldo kas', fmt: 'rp' }], baris };
      }
      default: throw new Err(404, 'Jenis laporan tidak dikenal.');
    }
  }
  const fmtSel = (v, f) => (f === 'rp' ? rupiah(v) : f === 'tgl' ? tglPanjang(v) : v ?? '');
  A.get('/laporan/:jenis', async (req, res) => {
    const rg = rentang(req.query), lap = buatLaporan(req.params.jenis, rg);
    const sub = rg.dari === '0000-01-01' && rg.sampai === '9999-12-31' ? 'Semua periode' : `${rg.dari === '0000-01-01' ? 'Awal' : tglPanjang(rg.dari)} s.d. ${rg.sampai === '9999-12-31' ? 'sekarang' : tglPanjang(rg.sampai)}`;
    const fmt = req.query.format || 'json';
    if (fmt === 'pdf') {
      res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${req.params.jenis}.pdf"` });
      return tabelPdf(res, { judul: lap.judul, sub, demo, kolom: lap.kolom.map((k) => ({ label: k.label, w: k.fmt === 'rp' ? 1.2 : k.label === 'Keterangan' ? 2.4 : 1.4, right: k.fmt === 'rp' })),
        baris: lap.baris.map((b) => b.map((v, i) => fmtSel(v, lap.kolom[i].fmt))) });
    }
    if (fmt === 'xlsx') {
      const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(lap.judul.slice(0, 30));
      ws.addRow([lap.judul]).font = { bold: true, size: 14 };
      ws.addRow([sub]);
      ws.addRow([]);
      const head = ws.addRow(lap.kolom.map((k) => k.label));
      head.font = { bold: true };
      lap.baris.forEach((b) => ws.addRow(b));
      lap.kolom.forEach((k, i) => { const c = ws.getColumn(i + 1); c.width = k.fmt === 'rp' ? 18 : 24; if (k.fmt === 'rp') c.numFmt = '"Rp"#,##0'; });
      res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${req.params.jenis}.xlsx"` });
      return res.send(Buffer.from(await wb.xlsx.writeBuffer()));
    }
    res.json({ ...lap, sub });
  });

  A.post('/demo/reset', (req, res) => {
    if (!demo) throw new Err(404, 'Fitur reset hanya tersedia pada DEMO MODE.');
    kosongkan(db);
    seedDemo(db);
    const u = get('SELECT id FROM users WHERE username=?', DEMO_ADMIN.username);
    buatSesi(res, u.id);
    res.json({ ok: true });
  });

  // ======================= PENGHUNI =======================
  const T = express.Router();
  T.use(perluPeran('penghuni'));
  app.use('/api/tenant', T);
  const pid = (req) => get('SELECT id FROM penghuni WHERE user_id=?', req.user.id).id;

  T.get('/dashboard', (req, res) => {
    const id = pid(req);
    const info = get(`SELECT u.nama, k.kode AS kamar, p.harga_sewa, p.tgl_mulai, p.status FROM penghuni p JOIN users u ON u.id=p.user_id LEFT JOIN kamar k ON k.id=p.kamar_id WHERE p.id=?`, id);
    res.json({
      info,
      tagihan_bulan_ini: get(`${TAGIHAN_SEL()} WHERE t.penghuni_id=? AND t.status<>'dibatalkan' ORDER BY t.periode DESC LIMIT 1`, id) || null,
      belum_lunas: all(`${TAGIHAN_SEL()} WHERE t.penghuni_id=? AND t.status IN('belum_dibayar','menunggu_verifikasi') ORDER BY t.periode`, id),
      total_dibayar: get(`SELECT COALESCE(SUM(pb.jumlah),0) AS s FROM pembayaran pb JOIN tagihan t ON t.id=pb.tagihan_id WHERE t.penghuni_id=? AND pb.status='terverifikasi'`, id).s,
      riwayat: all(`SELECT pb.id, pb.nomor_transaksi, pb.tanggal_pembayaran, pb.jumlah, pb.metode, t.periode, t.id AS tagihan_id FROM pembayaran pb JOIN tagihan t ON t.id=pb.tagihan_id
        WHERE t.penghuni_id=? AND pb.status='terverifikasi' ORDER BY pb.tanggal_pembayaran DESC, pb.id DESC LIMIT 5`, id),
      pengumuman: all('SELECT judul,isi,tanggal FROM pengumuman ORDER BY id DESC LIMIT 3'),
      maintenance: all("SELECT tanggal,jenis,deskripsi,status FROM maintenance WHERE status<>'selesai' OR tanggal>=? ORDER BY tanggal DESC LIMIT 4", addDays(today(), -30)),
    });
  });
  T.get('/tagihan', (req, res) => {
    let sql = `${TAGIHAN_SEL()} WHERE t.penghuni_id=? AND t.status<>'dibatalkan'`;
    if (req.query.periode) sql += ` AND t.periode='${periode(req.query.periode)}'`;
    if (req.query.status) sql += ` AND ${statusTampil()}='${oneOf(req.query.status, ['belum_dibayar', 'menunggu_verifikasi', 'sudah_dibayar', 'terlambat'], 'Status')}'`;
    res.json(all(sql + ' ORDER BY t.periode DESC', pid(req)));
  });
  T.get('/tagihan/:id', (req, res) => res.json(tagihanDetail(req.params.id, pid(req))));
  T.get('/tagihan/:id/pdf', (req, res) => kirimPdf(res, tagihanDetail(req.params.id, pid(req)), req.query.unduh));
  T.post('/tagihan/:id/bayar', (req, res) => {
    const b = svc.ajukanPembayaran({ tagihan_id: Number(req.params.id), penghuni_id: pid(req), metode: oneOf(B(req).metode, METODE, 'Metode pembayaran') });
    res.status(201).json(b);
  });
  T.get('/rating', (req, res) => res.json({
    tertunda: all(`SELECT t.id, t.periode, t.nomor_invoice FROM tagihan t WHERE t.penghuni_id=? AND t.status<>'dibatalkan'
      AND NOT EXISTS(SELECT 1 FROM rating r WHERE r.tagihan_id=t.id) ORDER BY t.periode DESC`, pid(req)),
    riwayat: all(`SELECT r.created_at, t.periode, t.nomor_invoice, r.kebersihan, r.fasilitas, r.keamanan, r.pelayanan, r.kenyamanan, r.keseluruhan, ks.kritik, ks.saran
      FROM rating r JOIN tagihan t ON t.id=r.tagihan_id LEFT JOIN kritik_saran ks ON ks.rating_id=r.id WHERE r.penghuni_id=? ORDER BY t.periode DESC`, pid(req)),
  }));
  T.post('/rating', (req, res) => {
    const b = B(req), n = (k, l) => int(b[k], l, { min: 1, max: 5 });
    svc.simpanRating({ tagihan_id: int(b.tagihan_id, 'Invoice', { min: 1 }), penghuni_id: pid(req),
      nilai: { kebersihan: n('kebersihan', 'Kebersihan'), fasilitas: n('fasilitas', 'Fasilitas'), keamanan: n('keamanan', 'Keamanan'),
        pelayanan: n('pelayanan', 'Pelayanan admin'), kenyamanan: n('kenyamanan', 'Kenyamanan'), keseluruhan: n('keseluruhan', 'Kepuasan keseluruhan') },
      kritik: str(b.kritik, 'Kritik', { max: 1000, req: false }), saran: str(b.saran, 'Saran', { max: 1000, req: false }) });
    res.status(201).json({ ok: true });
  });

  // ---------- statis + galat ----------
  app.use('/api', (req, res, next) => next(new Err(404, 'Endpoint tidak ditemukan.')));
  app.use('/fonts', express.static(join(ROOT, 'node_modules/@fontsource/ibm-plex-sans/files'), { maxAge: '7d' }));
  app.use(express.static(join(ROOT, 'public'), { maxAge: 0 }));
  app.use((err, req, res, next) => {
    if (err instanceof Err || err.status) return res.status(err.status || 400).json({ error: err.status === 400 && !(err instanceof Err) ? 'Permintaan tidak valid.' : err.message, kode: err.kode });
    if (err.code === 'ERR_SQLITE_ERROR') {
      console.error(err);
      return res.status(409).json({ error: 'Data tidak dapat disimpan karena melanggar aturan database (duplikat atau terkait data lain).' });
    }
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  });

  return { app, svc };
}
