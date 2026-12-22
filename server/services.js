import crypto from 'node:crypto';
import { tx } from './db.js';
import { Err, nowIso, today, addDays, hashPw, genPassword, slugUsername, periodeLabel, rupiah } from './util.js';

export const METODE = ['transfer_bank', 'qris', 'e_wallet', 'tunai'];

export function makeServices(db) {
  const get = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const run = (sql, ...p) => db.prepare(sql).run(...p);

  function notif(userId, judul, isi, ref = null, waktu = nowIso()) {
    run('INSERT OR IGNORE INTO notifikasi(user_id,judul,isi,ref,created_at) VALUES(?,?,?,?,?)', userId, judul, isi, ref, waktu);
  }
  const notifAdmin = (judul, isi, ref) =>
    all("SELECT id FROM users WHERE role='admin' AND aktif=1").forEach((a) => notif(a.id, judul, isi, ref));

  function logStatus(tid, lama, baru, oleh, catatan = '', waktu = nowIso()) {
    run('INSERT INTO riwayat_status_invoice(tagihan_id,status_lama,status_baru,diubah_oleh,waktu_perubahan,catatan) VALUES(?,?,?,?,?,?)',
      tid, lama, baru, oleh ?? null, waktu, catatan);
  }

  function usernameUnik(nama) {
    const base = slugUsername(nama) || 'penghuni';
    let u = base, i = 1;
    while (get('SELECT 1 FROM users WHERE username=?', u)) u = `${base}${++i}`;
    return u;
  }

  const tambahPenghuni = (d) => tx(db, () => {
    const kamar = get('SELECT * FROM kamar WHERE id=?', d.kamar_id);
    if (!kamar) throw new Err(400, 'Kamar tidak ditemukan.');
    if (kamar.status !== 'kosong') throw new Err(409, `Kamar ${kamar.kode} tidak tersedia (status: ${kamar.status}).`);
    const username = d.username || usernameUnik(d.nama);
    const password = d.password || genPassword();
    const waktu = d.waktu || nowIso();
    const u = run('INSERT INTO users(username,password_hash,role,nama,email,telepon,created_at) VALUES(?,?,?,?,?,?,?)',
      username, hashPw(password), 'penghuni', d.nama, d.email || '', d.telepon || '', waktu);
    const p = run('INSERT INTO penghuni(user_id,alamat,kamar_id,tgl_mulai,harga_sewa,created_at) VALUES(?,?,?,?,?,?)',
      u.lastInsertRowid, d.alamat || '', kamar.id, d.tgl_mulai, d.harga_sewa ?? kamar.harga, waktu);
    run('INSERT INTO riwayat_kamar(penghuni_id,kamar_id,mulai) VALUES(?,?,?)', p.lastInsertRowid, kamar.id, d.tgl_mulai);
    run("UPDATE kamar SET status='terisi' WHERE id=?", kamar.id);
    notif(Number(u.lastInsertRowid), 'Selamat datang di KosManage', `Kamar ${kamar.kode} sudah terdaftar atas nama Anda.`, null, waktu);
    return { id: Number(p.lastInsertRowid), user_id: Number(u.lastInsertRowid), username, password, kamar: kamar.kode };
  });

  const pindahKamar = (pid, kamarBaru, harga) => tx(db, () => {
    const p = get("SELECT * FROM penghuni WHERE id=? AND status='aktif'", pid);
    if (!p) throw new Err(404, 'Penghuni aktif tidak ditemukan.');
    const k = get('SELECT * FROM kamar WHERE id=?', kamarBaru);
    if (!k) throw new Err(400, 'Kamar tujuan tidak ditemukan.');
    if (k.status !== 'kosong') throw new Err(409, `Kamar ${k.kode} tidak kosong.`);
    const t = today();
    run('UPDATE riwayat_kamar SET selesai=? WHERE penghuni_id=? AND selesai IS NULL', t, pid);
    run("UPDATE kamar SET status='kosong' WHERE id=?", p.kamar_id);
    run('INSERT INTO riwayat_kamar(penghuni_id,kamar_id,mulai) VALUES(?,?,?)', pid, k.id, t);
    run("UPDATE kamar SET status='terisi' WHERE id=?", k.id);
    run('UPDATE penghuni SET kamar_id=?, harga_sewa=? WHERE id=?', k.id, harga ?? k.harga, pid);
    notif(p.user_id, 'Pindah kamar', `Anda dipindahkan ke kamar ${k.kode}.`);
    return k.kode;
  });

  const nonaktifkan = (pid) => tx(db, () => {
    const p = get("SELECT * FROM penghuni WHERE id=? AND status='aktif'", pid);
    if (!p) throw new Err(404, 'Penghuni aktif tidak ditemukan.');
    const t = today();
    run('UPDATE riwayat_kamar SET selesai=? WHERE penghuni_id=? AND selesai IS NULL', t, pid);
    run("UPDATE kamar SET status='kosong' WHERE id=?", p.kamar_id);
    run("UPDATE penghuni SET status='nonaktif', tgl_selesai=?, kamar_id=NULL WHERE id=?", t, pid);
    run('UPDATE users SET aktif=0 WHERE id=?', p.user_id);
    run('DELETE FROM sesi WHERE user_id=?', p.user_id);
  });

  function simpanDetail(tid, t) {
    run('DELETE FROM detail_tagihan WHERE tagihan_id=?', tid);
    const ins = (d, j) => run('INSERT INTO detail_tagihan(tagihan_id,deskripsi,jumlah) VALUES(?,?,?)', tid, d, j);
    ins(`Sewa kamar periode ${periodeLabel(t.periode)}`, t.nominal_sewa);
    if (t.biaya_tambahan) ins(t.ket_biaya || 'Biaya tambahan', t.biaya_tambahan);
    if (t.diskon) ins('Diskon', -t.diskon);
  }

  const buatTagihan = (d) => tx(db, () => {
    const p = get("SELECT * FROM penghuni WHERE id=? AND status='aktif'", d.penghuni_id);
    if (!p) throw new Err(404, 'Penghuni aktif tidak ditemukan.');
    if (get('SELECT 1 FROM tagihan WHERE penghuni_id=? AND periode=?', p.id, d.periode))
      throw new Err(409, `Invoice periode ${periodeLabel(d.periode)} untuk penghuni ini sudah ada.`);
    const biaya = d.biaya_tambahan || 0, diskon = d.diskon || 0;
    const total = p.harga_sewa + biaya - diskon;
    if (total < 0) throw new Err(400, 'Diskon melebihi total tagihan.');
    const waktu = d.waktu || nowIso();
    const seq = get('SELECT COUNT(*) AS n FROM tagihan WHERE periode=?', d.periode).n + 1;
    const nomor = `INV-${d.periode.replace('-', '')}-${String(seq).padStart(4, '0')}`;
    const r = run(`INSERT INTO tagihan(nomor_invoice,penghuni_id,kamar_id,periode,tgl_terbit,jatuh_tempo,nominal_sewa,biaya_tambahan,ket_biaya,diskon,total,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, nomor, p.id, p.kamar_id, d.periode, d.tgl_terbit || today(), d.jatuh_tempo,
      p.harga_sewa, biaya, d.ket_biaya || '', diskon, total, waktu);
    const id = Number(r.lastInsertRowid);
    simpanDetail(id, { periode: d.periode, nominal_sewa: p.harga_sewa, biaya_tambahan: biaya, ket_biaya: d.ket_biaya, diskon });
    logStatus(id, null, 'belum_dibayar', d.oleh, 'Invoice diterbitkan', waktu);
    notif(p.user_id, 'Tagihan baru', `Invoice ${nomor} periode ${periodeLabel(d.periode)} sebesar ${rupiah(total)}, jatuh tempo ${d.jatuh_tempo}.`, `tagihan:${id}`, waktu);
    return id;
  });

  const generateBulanan = ({ periode, jatuh_tempo, oleh }) => tx(db, () => {
    const aktif = all(`SELECT p.id, u.nama, k.kode FROM penghuni p JOIN users u ON u.id=p.user_id JOIN kamar k ON k.id=p.kamar_id
      WHERE p.status='aktif' ORDER BY k.kode`);
    const hasil = { dibuat: 0, dilewati: 0, total_nominal: 0, items: [] };
    for (const p of aktif) {
      if (get('SELECT 1 FROM tagihan WHERE penghuni_id=? AND periode=?', p.id, periode)) {
        hasil.dilewati++;
        hasil.items.push({ nama: p.nama, kamar: p.kode, hasil: 'dilewati (sudah ada)' });
        continue;
      }
      const id = buatTagihan({ penghuni_id: p.id, periode, jatuh_tempo, oleh });
      const t = get('SELECT nomor_invoice, total FROM tagihan WHERE id=?', id);
      hasil.dibuat++;
      hasil.total_nominal += t.total;
      hasil.items.push({ nama: p.nama, kamar: p.kode, nomor: t.nomor_invoice, total: t.total, hasil: 'dibuat' });
    }
    return hasil;
  });

  const ubahTagihan = (id, d) => tx(db, () => {
    const t = get('SELECT * FROM tagihan WHERE id=?', id);
    if (!t) throw new Err(404, 'Invoice tidak ditemukan.');
    if (t.status !== 'belum_dibayar') throw new Err(409, 'Invoice hanya dapat diedit sebelum dibayar.');
    const biaya = d.biaya_tambahan ?? t.biaya_tambahan, diskon = d.diskon ?? t.diskon;
    const ket = d.ket_biaya ?? t.ket_biaya;
    const total = t.nominal_sewa + biaya - diskon;
    if (total < 0) throw new Err(400, 'Diskon melebihi total tagihan.');
    run('UPDATE tagihan SET biaya_tambahan=?, ket_biaya=?, diskon=?, total=?, jatuh_tempo=? WHERE id=?',
      biaya, ket, diskon, total, d.jatuh_tempo ?? t.jatuh_tempo, id);
    simpanDetail(id, { ...t, biaya_tambahan: biaya, ket_biaya: ket, diskon });
    logStatus(id, t.status, t.status, d.oleh, 'Invoice diedit');
  });

  const batalTagihan = (id, oleh, alasan) => tx(db, () => {
    const t = get('SELECT * FROM tagihan WHERE id=?', id);
    if (!t) throw new Err(404, 'Invoice tidak ditemukan.');
    if (t.status !== 'belum_dibayar') throw new Err(409, 'Hanya invoice berstatus belum dibayar yang dapat dibatalkan.');
    run("UPDATE tagihan SET status='dibatalkan' WHERE id=?", id);
    logStatus(id, t.status, 'dibatalkan', oleh, alasan || 'Dibatalkan admin');
  });

  const ajukanPembayaran = ({ tagihan_id, penghuni_id, metode, waktu }) => tx(db, () => {
    if (!METODE.includes(metode)) throw new Err(400, 'Metode pembayaran tidak valid.');
    const t = get('SELECT * FROM tagihan WHERE id=? AND penghuni_id=?', tagihan_id, penghuni_id);
    if (!t) throw new Err(404, 'Invoice tidak ditemukan.');
    if (t.status === 'sudah_dibayar') throw new Err(409, 'Invoice ini sudah lunas dan tidak dapat dibayar kembali.');
    if (t.status === 'menunggu_verifikasi') throw new Err(409, 'Pembayaran untuk invoice ini sedang menunggu verifikasi admin.');
    if (t.status !== 'belum_dibayar') throw new Err(409, 'Invoice ini tidak dapat dibayar.');
    if (!get('SELECT 1 FROM rating WHERE tagihan_id=?', t.id))
      throw Object.assign(new Err(409, 'Isi rating dan saran untuk periode ini sebelum membayar.'), { kode: 'rating_diperlukan' });
    const w = waktu || nowIso();
    const ymd = w.slice(0, 10).replace(/-/g, '');
    const trx = `TRX-${ymd}-${crypto.randomInt(100000, 999999)}`;
    const ref = 'REF-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const r = run(`INSERT INTO pembayaran(tagihan_id,nomor_transaksi,tanggal_pembayaran,jumlah,metode,nomor_referensi,created_at)
      VALUES(?,?,?,?,?,?,?)`, t.id, trx, waktu ? waktu.slice(0, 10) : today(), t.total, metode, ref, w);
    run("UPDATE tagihan SET status='menunggu_verifikasi' WHERE id=?", t.id);
    logStatus(t.id, t.status, 'menunggu_verifikasi', get('SELECT user_id FROM penghuni WHERE id=?', penghuni_id).user_id,
      `Pembayaran ${metode} diajukan (${trx})`, w);
    notifAdmin('Pembayaran menunggu verifikasi', `Invoice ${t.nomor_invoice}: ${rupiah(t.total)} via ${metode}.`, `verif:${r.lastInsertRowid}`);
    return get('SELECT * FROM pembayaran WHERE id=?', r.lastInsertRowid);
  });

  const verifikasi = (pid, oleh, waktu = nowIso()) => tx(db, () => {
    const b = get('SELECT * FROM pembayaran WHERE id=?', pid);
    if (!b) throw new Err(404, 'Pembayaran tidak ditemukan.');
    if (b.status !== 'menunggu') throw new Err(409, 'Pembayaran ini sudah diproses.');
    const t = get('SELECT t.*, p.user_id FROM tagihan t JOIN penghuni p ON p.id=t.penghuni_id WHERE t.id=?', b.tagihan_id);
    run("UPDATE pembayaran SET status='terverifikasi', diverifikasi_oleh=?, waktu_verifikasi=? WHERE id=?", oleh, waktu, pid);
    run("UPDATE tagihan SET status='sudah_dibayar' WHERE id=?", t.id);
    logStatus(t.id, t.status, 'sudah_dibayar', oleh, `Pembayaran ${b.nomor_transaksi} diverifikasi`, waktu);
    notif(t.user_id, 'Pembayaran diterima', `Invoice ${t.nomor_invoice} lunas. Bukti pembayaran tersedia di halaman tagihan.`, `lunas:${t.id}`, waktu);
  });

  const tolak = (pid, oleh, alasan) => tx(db, () => {
    const b = get('SELECT * FROM pembayaran WHERE id=?', pid);
    if (!b) throw new Err(404, 'Pembayaran tidak ditemukan.');
    if (b.status !== 'menunggu') throw new Err(409, 'Pembayaran ini sudah diproses.');
    const t = get('SELECT t.*, p.user_id FROM tagihan t JOIN penghuni p ON p.id=t.penghuni_id WHERE t.id=?', b.tagihan_id);
    run("UPDATE pembayaran SET status='ditolak', diverifikasi_oleh=?, waktu_verifikasi=? WHERE id=?", oleh, nowIso(), pid);
    run("UPDATE tagihan SET status='belum_dibayar' WHERE id=?", t.id);
    logStatus(t.id, t.status, 'belum_dibayar', oleh, `Pembayaran ${b.nomor_transaksi} ditolak: ${alasan || '-'}`);
    notif(t.user_id, 'Pembayaran ditolak', `Pembayaran invoice ${t.nomor_invoice} ditolak. ${alasan || ''} Silakan ulangi.`);
  });

  // Admin menerima uang tunai langsung: dicatat dan dikonfirmasi dalam satu langkah.
  const bayarTunai = (tid, oleh) => tx(db, () => {
    const t = get('SELECT * FROM tagihan WHERE id=?', tid);
    if (!t) throw new Err(404, 'Invoice tidak ditemukan.');
    if (t.status !== 'belum_dibayar') throw new Err(409, 'Invoice ini tidak berstatus belum dibayar.');
    const w = nowIso();
    const trx = `TRX-${today().replace(/-/g, '')}-${crypto.randomInt(100000, 999999)}`;
    const ref = 'REF-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    run(`INSERT INTO pembayaran(tagihan_id,nomor_transaksi,tanggal_pembayaran,jumlah,metode,nomor_referensi,status,diverifikasi_oleh,waktu_verifikasi,created_at)
      VALUES(?,?,?,?,?,?,'terverifikasi',?,?,?)`, t.id, trx, today(), t.total, 'tunai', ref, oleh, w, w);
    run("UPDATE tagihan SET status='sudah_dibayar' WHERE id=?", t.id);
    logStatus(t.id, t.status, 'sudah_dibayar', oleh, `Pembayaran tunai dicatat admin (${trx})`);
    const p = get('SELECT user_id FROM penghuni WHERE id=?', t.penghuni_id);
    notif(p.user_id, 'Pembayaran diterima', `Invoice ${t.nomor_invoice} lunas (tunai).`, `lunas:${t.id}`);
  });

  const simpanRating = (d) => tx(db, () => {
    const t = get('SELECT * FROM tagihan WHERE id=? AND penghuni_id=?', d.tagihan_id, d.penghuni_id);
    if (!t) throw new Err(404, 'Invoice tidak ditemukan.');
    if (t.status === 'dibatalkan') throw new Err(409, 'Invoice dibatalkan.');
    if (get('SELECT 1 FROM rating WHERE tagihan_id=?', t.id)) throw new Err(409, 'Evaluasi untuk periode ini sudah dikirim.');
    const n = d.nilai, waktu = d.waktu || nowIso();
    const r = run(`INSERT INTO rating(tagihan_id,penghuni_id,kebersihan,fasilitas,keamanan,pelayanan,kenyamanan,keseluruhan,created_at)
      VALUES(?,?,?,?,?,?,?,?,?)`, t.id, d.penghuni_id, n.kebersihan, n.fasilitas, n.keamanan, n.pelayanan, n.kenyamanan, n.keseluruhan, waktu);
    run('INSERT INTO kritik_saran(rating_id,kritik,saran) VALUES(?,?,?)', r.lastInsertRowid, d.kritik || '', d.saran || '');
    return Number(r.lastInsertRowid);
  });

  // Pengingat jatuh tempo: sekali per invoice per hari.
  function jalankanPengingat() {
    const t0 = today(), batas = addDays(t0, 3);
    for (const t of all(`SELECT t.id, t.nomor_invoice, t.jatuh_tempo, p.user_id FROM tagihan t JOIN penghuni p ON p.id=t.penghuni_id
        WHERE t.status='belum_dibayar' AND t.jatuh_tempo<=?`, batas)) {
      const telat = t.jatuh_tempo < t0;
      notif(t.user_id, telat ? 'Tagihan terlambat' : 'Pengingat jatuh tempo',
        `Invoice ${t.nomor_invoice} ${telat ? 'sudah melewati' : 'jatuh tempo pada'} ${t.jatuh_tempo}.`, `ingat:${t.id}:${t0}`);
    }
  }

  return { notif, notifAdmin, tambahPenghuni, pindahKamar, nonaktifkan, buatTagihan, generateBulanan, ubahTagihan, batalTagihan,
    ajukanPembayaran, verifikasi, tolak, bayarTunai, simpanRating, jalankanPengingat, logStatus, usernameUnik };
}
