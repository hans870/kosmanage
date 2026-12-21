import { tx, TABEL } from './db.js';
import { makeServices } from './services.js';
import { hashPw, today, addDays, addMonths, nowIso } from './util.js';

export const DEMO_ADMIN = { username: 'admin_demo', password: 'AdminDemo123!' };
export const DEMO_TENANT = { username: 'muhammad_farhan_wahyu_syahputra', password: 'TenantDemo123!' };

// PRNG deterministik agar data demo sama setiap reset.
function prng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const KRITIK = ['Air panas di kamar mandi bersama sering tidak menyala.', 'Sinyal WiFi di kamar paling ujung masih lemah.',
  'Kipas angin di area jemur kurang kencang.', '', '', ''];
const SARAN = ['Jadwal kebersihan lorong ditambah di akhir pekan.', 'Tambahkan tempat sampah di dekat tangga.',
  'Pelayanan admin sudah baik, pertahankan.', 'Tolong cek lampu lorong lantai dua secara berkala.', '', ''];

export function seedDemo(db) {
  const svc = makeServices(db);
  const run = (sql, ...p) => db.prepare(sql).run(...p);
  const rnd = prng(20260101);
  const t0 = today();
  const cur = t0.slice(0, 7);
  const at = (d, jam = 2) => `${d}T0${jam}:30:00.000Z`;
  const maks = (a, b) => (a > b ? a : b);

  tx(db, () => {
    const adm = run('INSERT INTO users(username,password_hash,role,nama,email,telepon,jabatan,created_at) VALUES(?,?,?,?,?,?,?,?)',
      DEMO_ADMIN.username, hashPw(DEMO_ADMIN.password), 'admin', 'Administrator Demo', 'admin.demo@kosmanage.local',
      '081200000001', 'Pengelola kos', at(addMonths(cur, -6) + '-01')).lastInsertRowid;
    const admId = Number(adm);

    const kamar = [
      ['A-01', '1', 1500000, 'AC, kasur, lemari, kamar mandi dalam, WiFi', 'terisi', ''],
      ['A-02', '2', 1500000, 'AC, kasur, lemari, kamar mandi dalam, WiFi', 'terisi', ''],
      ['A-03', '3', 1500000, 'AC, kasur, lemari, kamar mandi dalam, WiFi', 'terisi', ''],
      ['A-04', '4', 1500000, 'AC, kasur, lemari, kamar mandi dalam, WiFi', 'kosong', 'Siap huni'],
      ['A-05', '5', 1600000, 'AC, kasur, lemari, meja belajar, kamar mandi dalam, WiFi', 'terisi', ''],
      ['A-06', '6', 1600000, 'AC, kasur, lemari, meja belajar, kamar mandi dalam, WiFi', 'terisi', ''],
      ['B-01', '1', 1200000, 'Kipas angin, kasur, lemari, WiFi', 'maintenance', 'Perbaikan atap dan saluran air'],
      ['B-02', '2', 1200000, 'Kipas angin, kasur, lemari, WiFi', 'terisi', ''],
      ['B-03', '3', 1200000, 'Kipas angin, kasur, lemari, WiFi', 'kosong', 'Siap huni'],
    ];
    const kid = {};
    for (const k of kamar) {
      // Kamar terisi dipasang lewat tambahPenghuni; di sini semua dibuat kosong dulu.
      kid[k[0]] = Number(run('INSERT INTO kamar(kode,nomor,harga,fasilitas,status,keterangan) VALUES(?,?,?,?,?,?)',
        k[0], k[1], k[2], k[3], k[4] === 'terisi' ? 'kosong' : k[4], k[5]).lastInsertRowid);
    }

    const tenants = [
      { nama: 'Muhammad Farhan Wahyu Syahputra', kamar: 'A-03', mulai: '2026-01-01', username: DEMO_TENANT.username, password: DEMO_TENANT.password,
        telepon: '081211110003', email: 'farhan.demo@kosmanage.local', alamat: 'Jl. Melati No. 12, Bandung' },
      { nama: 'Aulia Rahmawati', kamar: 'A-01', mulai: '2026-01-01', telepon: '081211110001', email: 'aulia.demo@kosmanage.local', alamat: 'Jl. Kenanga No. 5, Cirebon' },
      { nama: 'Rizky Pratama', kamar: 'A-02', mulai: '2026-02-01', telepon: '081211110002', email: 'rizky.demo@kosmanage.local', alamat: 'Jl. Anggrek No. 8, Garut' },
      { nama: 'Siti Nurhaliza', kamar: 'A-05', mulai: '2026-03-01', telepon: '081211110005', email: 'siti.demo@kosmanage.local', alamat: 'Jl. Dahlia No. 3, Tasikmalaya' },
      { nama: 'Bagas Dwi Anggoro', kamar: 'A-06', mulai: '2026-04-01', telepon: '081211110006', email: 'bagas.demo@kosmanage.local', alamat: 'Jl. Mawar No. 21, Sumedang' },
      { nama: 'Dewi Lestari', kamar: 'B-02', mulai: '2026-05-01', telepon: '081211110007', email: 'dewi.demo@kosmanage.local', alamat: 'Jl. Flamboyan No. 14, Subang' },
    ];
    for (const t of tenants) {
      const harga = kamar.find((k) => k[0] === t.kamar)[2];
      const r = svc.tambahPenghuni({ ...t, kamar_id: kid[t.kamar], tgl_mulai: t.mulai, harga_sewa: harga, waktu: at(t.mulai) });
      t.id = r.id;
      t.userId = r.user_id;
    }

    // ---- modal, pengeluaran, pendapatan lain ----
    run('INSERT INTO modal(tanggal,jenis,jumlah,keterangan,created_at) VALUES(?,?,?,?,?)',
      addMonths(cur, -6) + '-01', 'modal_awal', 60000000, 'Modal awal usaha kos', at(addMonths(cur, -6) + '-01'));
    run('INSERT INTO modal(tanggal,jenis,jumlah,keterangan,created_at) VALUES(?,?,?,?,?)',
      addMonths(cur, -3) + '-15', 'tambahan_modal', 5000000, 'Tambahan modal dari pemilik', at(addMonths(cur, -3) + '-15'));
    for (let i = 5; i >= 1; i--) {
      const m = addMonths(cur, -i);
      const ops = [['Listrik', 600000 + Math.round(rnd() * 300000), 'Tagihan listrik'], ['Air', 150000 + Math.round(rnd() * 100000), 'Tagihan air'],
        ['Internet', 350000, 'Langganan internet'], ['Kebersihan', 300000, 'Jasa kebersihan bulanan']];
      ops.forEach(([kat, jml, ket], n) => run('INSERT INTO pengeluaran(tanggal,kategori,jumlah,keterangan,created_at) VALUES(?,?,?,?,?)',
        `${m}-0${5 + n}`, kat, Math.round(jml / 1000) * 1000, `${ket} ${m}`, at(`${m}-0${5 + n}`)));
      if (i === 4 || i === 2 || i === 1)
        run('INSERT INTO pendapatan(tanggal,jumlah,keterangan,created_at) VALUES(?,?,?,?)', `${m}-12`, 150000, 'Sewa area parkir', at(`${m}-12`));
    }
    if (`${cur}-05` <= t0)
      run('INSERT INTO pengeluaran(tanggal,kategori,jumlah,keterangan,created_at) VALUES(?,?,?,?,?)',
        `${cur}-05`, 'Internet', 350000, `Langganan internet ${cur}`, at(`${cur}-05`));

    // ---- pembelian aset (otomatis membuat aset) ----
    const beli = [
      [`${addMonths(cur, -5)}-03`, 'Kasur', 'Perabot', 4, 1250000, 'Toko Mebel Sejahtera', 'Transfer bank', 'Kasur untuk kamar baru'],
      [`${addMonths(cur, -5)}-10`, 'Lemari', 'Perabot', 3, 1750000, 'Toko Mebel Sejahtera', 'Transfer bank', ''],
      [`${addMonths(cur, -4)}-12`, 'AC 1 PK', 'Elektronik', 2, 3800000, 'Sinar Elektronik', 'Transfer bank', 'AC kamar A-04 dan A-06'],
      [`${addMonths(cur, -3)}-08`, 'CCTV 4 kanal', 'Keamanan', 1, 2900000, 'Pusat Keamanan Digital', 'Tunai', 'Pemasangan area depan dan lorong'],
    ];
    for (const b of beli) {
      const total = b[3] * b[4];
      const r = run('INSERT INTO pembelian_aset(tanggal,nama_aset,kategori,jumlah,harga_satuan,total,pemasok,metode,keterangan,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
        b[0], b[1], b[2], b[3], b[4], total, b[5], b[6], b[7], at(b[0]));
      run('INSERT INTO aset(pembelian_id,nama,kategori,jumlah,nilai_perolehan,tgl_perolehan) VALUES(?,?,?,?,?,?)',
        r.lastInsertRowid, b[1], b[2], b[3], total, b[0]);
    }

    // ---- maintenance ----
    const mt = [
      [`${addMonths(cur, -2)}-14`, 'Perbaikan AC', 'Teknisi Dingin Jaya', 'Servis dan isi freon AC kamar A-02', 450000, 'selesai', ''],
      [`${addMonths(cur, -1)}-20`, 'Perbaikan saluran air', 'Ahmad Plumbing', 'Saluran kamar mandi lantai 1 tersumbat', 350000, 'selesai', ''],
      [addDays(t0, -2), 'Perbaikan listrik', 'CV Listrik Mandiri', 'Penggantian MCB dan kabel lorong lantai 2', 275000, 'berlangsung', 'Menunggu material'],
    ];
    for (const m of mt)
      run('INSERT INTO maintenance(tanggal,jenis,penyedia,deskripsi,biaya,status,keterangan,created_at) VALUES(?,?,?,?,?,?,?,?)', ...m, at(m[0]));

    run('INSERT INTO pengumuman(judul,isi,tanggal,created_at) VALUES(?,?,?,?)', 'Jadwal kebersihan area bersama',
      'Kebersihan lorong dan dapur bersama dilakukan setiap Senin dan Kamis pukul 09.00.', addDays(t0, -6), at(addDays(t0, -6)));
    run('INSERT INTO pengumuman(judul,isi,tanggal,created_at) VALUES(?,?,?,?)', 'Perbaikan listrik lorong lantai 2',
      'Perbaikan sedang berjalan. Listrik lorong dapat padam sebentar pada jam kerja.', addDays(t0, -2), at(addDays(t0, -2)));

    // ---- invoice, evaluasi, pembayaran ----
    const metode = ['transfer_bank', 'qris', 'e_wallet', 'transfer_bank'];
    let n = 0;
    const nilai = () => {
      const v = () => 3 + Math.floor(rnd() * 3);
      return { kebersihan: v(), fasilitas: v(), keamanan: v(), pelayanan: v(), kenyamanan: v(), keseluruhan: v() };
    };
    const ratingUntuk = (t, tid, waktu) => svc.simpanRating({
      tagihan_id: tid, penghuni_id: t.id, nilai: nilai(), waktu,
      kritik: KRITIK[Math.floor(rnd() * KRITIK.length)], saran: SARAN[Math.floor(rnd() * SARAN.length)],
    });
    const lunas = (t, tid, hari, m) => {
      ratingUntuk(t, tid, at(`${m}-0${hari}`));
      const b = svc.ajukanPembayaran({ tagihan_id: tid, penghuni_id: t.id, metode: metode[n++ % metode.length], waktu: at(`${m}-0${hari}`, 3) });
      svc.verifikasi(b.id, admId, at(`${m}-0${hari + 1}`));
    };

    tenants.forEach((t, idx) => {
      const awal = maks(t.mulai.slice(0, 7), addMonths(cur, -5));
      // Siti (idx 3): invoice bulan lalu dibiarkan belum dibayar sehingga terlambat.
      const akhir = idx === 3 ? addMonths(cur, -2) : addMonths(cur, -1);
      for (let m = awal; m <= akhir; m = addMonths(m, 1)) {
        const tid = svc.buatTagihan({ penghuni_id: t.id, periode: m, tgl_terbit: `${m}-01`, jatuh_tempo: `${m}-10`, oleh: admId, waktu: at(`${m}-01`) });
        lunas(t, tid, 2 + ((idx + n) % 6), m);
      }
      if (idx === 3)
        svc.buatTagihan({ penghuni_id: t.id, periode: addMonths(cur, -1), tgl_terbit: `${addMonths(cur, -1)}-01`, jatuh_tempo: `${addMonths(cur, -1)}-10`, oleh: admId, waktu: at(`${addMonths(cur, -1)}-01`) });
      // Periode berjalan.
      const terbit = maks(`${cur}-01`, addDays(t0, -3));
      const jt = addDays(t0, 10);
      if (idx <= 2 && t.mulai.slice(0, 7) <= cur) {
        const tid = svc.buatTagihan({ penghuni_id: t.id, periode: cur, tgl_terbit: terbit, jatuh_tempo: jt, oleh: admId, waktu: at(terbit) });
        if (idx === 1) { // Aulia: sudah lunas
          ratingUntuk(t, tid, at(terbit, 3));
          const b = svc.ajukanPembayaran({ tagihan_id: tid, penghuni_id: t.id, metode: 'qris', waktu: at(terbit, 4) });
          svc.verifikasi(b.id, admId, at(terbit, 5));
        }
        if (idx === 2) { // Rizky: menunggu verifikasi
          ratingUntuk(t, tid, at(t0, 1));
          svc.ajukanPembayaran({ tagihan_id: tid, penghuni_id: t.id, metode: 'transfer_bank', waktu: at(t0, 1) });
        }
        // idx 0 (Farhan): belum dibayar dan belum mengisi evaluasi.
      }
    });
    svc.jalankanPengingat();
  });
}

export function kosongkan(db) {
  db.exec('PRAGMA foreign_keys=OFF');
  try {
    tx(db, () => TABEL.forEach((t) => db.exec(`DELETE FROM ${t}`)));
  } finally {
    db.exec('PRAGMA foreign_keys=ON');
  }
}
