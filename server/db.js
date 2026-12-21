import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE users(
  id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN('admin','penghuni')), nama TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '', telepon TEXT NOT NULL DEFAULT '', jabatan TEXT NOT NULL DEFAULT '',
  foto TEXT, aktif INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE sesi(
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL);
CREATE TABLE kamar(
  id INTEGER PRIMARY KEY, kode TEXT NOT NULL UNIQUE, nomor TEXT NOT NULL,
  harga INTEGER NOT NULL CHECK(harga>=0), fasilitas TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'kosong' CHECK(status IN('terisi','kosong','maintenance')),
  keterangan TEXT NOT NULL DEFAULT '');
CREATE TABLE penghuni(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  alamat TEXT NOT NULL DEFAULT '', kamar_id INTEGER REFERENCES kamar(id),
  tgl_mulai TEXT NOT NULL, tgl_selesai TEXT, harga_sewa INTEGER NOT NULL CHECK(harga_sewa>=0),
  status TEXT NOT NULL DEFAULT 'aktif' CHECK(status IN('aktif','nonaktif')), created_at TEXT NOT NULL);
CREATE UNIQUE INDEX uq_kamar_aktif ON penghuni(kamar_id) WHERE status='aktif';
CREATE TABLE riwayat_kamar(
  id INTEGER PRIMARY KEY, penghuni_id INTEGER NOT NULL REFERENCES penghuni(id),
  kamar_id INTEGER NOT NULL REFERENCES kamar(id), mulai TEXT NOT NULL, selesai TEXT);
CREATE TABLE tagihan(
  id INTEGER PRIMARY KEY, nomor_invoice TEXT NOT NULL UNIQUE,
  penghuni_id INTEGER NOT NULL REFERENCES penghuni(id), kamar_id INTEGER NOT NULL REFERENCES kamar(id),
  periode TEXT NOT NULL, tgl_terbit TEXT NOT NULL, jatuh_tempo TEXT NOT NULL,
  nominal_sewa INTEGER NOT NULL, biaya_tambahan INTEGER NOT NULL DEFAULT 0, ket_biaya TEXT NOT NULL DEFAULT '',
  diskon INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL CHECK(total>=0),
  status TEXT NOT NULL DEFAULT 'belum_dibayar' CHECK(status IN('belum_dibayar','menunggu_verifikasi','sudah_dibayar','dibatalkan')),
  created_at TEXT NOT NULL, UNIQUE(penghuni_id, periode));
CREATE TABLE detail_tagihan(
  id INTEGER PRIMARY KEY, tagihan_id INTEGER NOT NULL REFERENCES tagihan(id) ON DELETE CASCADE,
  deskripsi TEXT NOT NULL, jumlah INTEGER NOT NULL);
CREATE TABLE pembayaran(
  id INTEGER PRIMARY KEY, tagihan_id INTEGER NOT NULL REFERENCES tagihan(id),
  nomor_transaksi TEXT NOT NULL UNIQUE, tanggal_pembayaran TEXT NOT NULL, jumlah INTEGER NOT NULL,
  metode TEXT NOT NULL CHECK(metode IN('transfer_bank','qris','e_wallet','tunai')),
  nomor_referensi TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK(status IN('menunggu','terverifikasi','ditolak')),
  diverifikasi_oleh INTEGER REFERENCES users(id), waktu_verifikasi TEXT, created_at TEXT NOT NULL);
CREATE UNIQUE INDEX uq_bayar_ok ON pembayaran(tagihan_id) WHERE status='terverifikasi';
CREATE UNIQUE INDEX uq_bayar_tunggu ON pembayaran(tagihan_id) WHERE status='menunggu';
CREATE TABLE riwayat_status_invoice(
  id INTEGER PRIMARY KEY, tagihan_id INTEGER NOT NULL REFERENCES tagihan(id) ON DELETE CASCADE,
  status_lama TEXT, status_baru TEXT NOT NULL, diubah_oleh INTEGER REFERENCES users(id),
  waktu_perubahan TEXT NOT NULL, catatan TEXT NOT NULL DEFAULT '');
CREATE TABLE rating(
  id INTEGER PRIMARY KEY, tagihan_id INTEGER NOT NULL UNIQUE REFERENCES tagihan(id),
  penghuni_id INTEGER NOT NULL REFERENCES penghuni(id),
  kebersihan INTEGER NOT NULL CHECK(kebersihan BETWEEN 1 AND 5), fasilitas INTEGER NOT NULL CHECK(fasilitas BETWEEN 1 AND 5),
  keamanan INTEGER NOT NULL CHECK(keamanan BETWEEN 1 AND 5), pelayanan INTEGER NOT NULL CHECK(pelayanan BETWEEN 1 AND 5),
  kenyamanan INTEGER NOT NULL CHECK(kenyamanan BETWEEN 1 AND 5), keseluruhan INTEGER NOT NULL CHECK(keseluruhan BETWEEN 1 AND 5),
  created_at TEXT NOT NULL);
CREATE TABLE kritik_saran(
  id INTEGER PRIMARY KEY, rating_id INTEGER NOT NULL UNIQUE REFERENCES rating(id),
  kritik TEXT NOT NULL DEFAULT '', saran TEXT NOT NULL DEFAULT '');
CREATE TRIGGER rating_tetap BEFORE UPDATE ON rating BEGIN SELECT RAISE(ABORT,'Rating tidak dapat diubah.'); END;
CREATE TRIGGER kritik_tetap BEFORE UPDATE ON kritik_saran BEGIN SELECT RAISE(ABORT,'Kritik dan saran tidak dapat diubah.'); END;
CREATE TABLE pembelian_aset(
  id INTEGER PRIMARY KEY, tanggal TEXT NOT NULL, nama_aset TEXT NOT NULL, kategori TEXT NOT NULL,
  jumlah INTEGER NOT NULL CHECK(jumlah>0), harga_satuan INTEGER NOT NULL CHECK(harga_satuan>=0),
  total INTEGER NOT NULL, pemasok TEXT NOT NULL DEFAULT '', metode TEXT NOT NULL DEFAULT '',
  keterangan TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE aset(
  id INTEGER PRIMARY KEY, pembelian_id INTEGER NOT NULL UNIQUE REFERENCES pembelian_aset(id) ON DELETE CASCADE,
  nama TEXT NOT NULL, kategori TEXT NOT NULL, jumlah INTEGER NOT NULL, nilai_perolehan INTEGER NOT NULL,
  tgl_perolehan TEXT NOT NULL, kondisi TEXT NOT NULL DEFAULT 'baik');
CREATE TABLE maintenance(
  id INTEGER PRIMARY KEY, tanggal TEXT NOT NULL, jenis TEXT NOT NULL, penyedia TEXT NOT NULL DEFAULT '',
  deskripsi TEXT NOT NULL DEFAULT '', biaya INTEGER NOT NULL CHECK(biaya>=0),
  status TEXT NOT NULL DEFAULT 'selesai' CHECK(status IN('direncanakan','berlangsung','selesai')),
  keterangan TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE modal(
  id INTEGER PRIMARY KEY, tanggal TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK(jenis IN('modal_awal','tambahan_modal','investasi_pemilik')),
  jumlah INTEGER NOT NULL CHECK(jumlah>0), keterangan TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE pengeluaran(
  id INTEGER PRIMARY KEY, tanggal TEXT NOT NULL,
  kategori TEXT NOT NULL CHECK(kategori IN('Listrik','Air','Internet','Kebersihan','Operasional lainnya')),
  jumlah INTEGER NOT NULL CHECK(jumlah>0), keterangan TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE pendapatan(
  id INTEGER PRIMARY KEY, tanggal TEXT NOT NULL, jumlah INTEGER NOT NULL CHECK(jumlah>0),
  keterangan TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE notifikasi(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  judul TEXT NOT NULL, isi TEXT NOT NULL, dibaca INTEGER NOT NULL DEFAULT 0, ref TEXT, created_at TEXT NOT NULL);
CREATE UNIQUE INDEX uq_notif_ref ON notifikasi(user_id, ref) WHERE ref IS NOT NULL;
CREATE TABLE pengumuman(
  id INTEGER PRIMARY KEY, judul TEXT NOT NULL, isi TEXT NOT NULL, tanggal TEXT NOT NULL, created_at TEXT NOT NULL);
-- Kas: pendapatan hanya dari pembayaran terverifikasi; invoice belum lunas tidak masuk (jadi piutang).
CREATE VIEW kas_masuk AS
  SELECT p.tanggal_pembayaran AS tanggal, 'Sewa kamar' AS kategori, p.jumlah AS jumlah,
         'Pembayaran ' || t.nomor_invoice AS keterangan
  FROM pembayaran p JOIN tagihan t ON t.id=p.tagihan_id WHERE p.status='terverifikasi'
  UNION ALL SELECT tanggal, 'Pendapatan lainnya', jumlah, keterangan FROM pendapatan;
CREATE VIEW kas_keluar AS
  SELECT tanggal, 'Pembelian aset' AS kategori, total AS jumlah, nama_aset AS keterangan FROM pembelian_aset
  UNION ALL SELECT tanggal, 'Maintenance', biaya, jenis || CASE WHEN penyedia<>'' THEN ' - ' || penyedia ELSE '' END FROM maintenance
  UNION ALL SELECT tanggal, kategori, jumlah, keterangan FROM pengeluaran;
`;

export const TABEL = ['sesi', 'notifikasi', 'pengumuman', 'kritik_saran', 'rating', 'riwayat_status_invoice', 'pembayaran',
  'detail_tagihan', 'tagihan', 'riwayat_kamar', 'penghuni', 'kamar', 'aset', 'pembelian_aset', 'maintenance',
  'modal', 'pengeluaran', 'pendapatan', 'users'];

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
  const ada = db.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get();
  if (!ada) db.exec(SCHEMA);
  return db;
}

let sp = 0;
// Transaksi bersarang lewat SAVEPOINT agar seed dan layanan bisa saling memanggil.
export const tx = (db, fn) => {
  const name = 'sp' + ++sp;
  db.exec('SAVEPOINT ' + name);
  try {
    const r = fn();
    db.exec('RELEASE ' + name);
    return r;
  } catch (e) {
    db.exec('ROLLBACK TO ' + name);
    db.exec('RELEASE ' + name);
    throw e;
  }
};
