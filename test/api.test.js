import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { seedDemo } from '../server/seed.js';

const db = openDb(':memory:'); seedDemo(db);
const { app } = createApp({ db, demo: true, rekening: 'Bank X 123' });
const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
test.after(() => srv.close());

async function sesi(username, password, role) {
  const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password, role }) });
  assert.equal(r.status, 200);
  const ck = r.headers.get('set-cookie').split(';')[0];
  const f = async (m, p, b) => {
    const x = await fetch(base + p, { method: m, headers: { cookie: ck, 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
    const ct = x.headers.get('content-type') || '';
    return { s: x.status, j: ct.includes('json') ? await x.json() : null, buf: ct.includes('pdf') ? Buffer.from(await x.arrayBuffer()) : null };
  };
  return f;
}

test('skenario demo: bayar, verifikasi, PAID, tidak bisa bayar ulang', async () => {
  const A = await sesi('admin_demo', 'AdminDemo123!', 'admin');
  const T = await sesi('muhammad_farhan_wahyu_syahputra', 'TenantDemo123!', 'penghuni');
  assert.equal((await T('GET', '/api/admin/dashboard')).s, 403); // RBAC
  const d0 = (await A('GET', '/api/admin/dashboard')).j;
  const list = (await T('GET', '/api/tenant/tagihan?status=belum_dibayar')).j;
  assert.equal(list.length, 1);
  const inv = list[0];
  // bayar sebelum rating -> ditolak dengan kode rating_diperlukan
  let r = await T('POST', `/api/tenant/tagihan/${inv.id}/bayar`, { metode: 'qris' });
  assert.equal(r.s, 409); assert.equal(r.j.kode, 'rating_diperlukan');
  assert.equal((await T('POST', '/api/tenant/rating', { tagihan_id: inv.id, kebersihan: 4, fasilitas: 4, keamanan: 5, pelayanan: 5, kenyamanan: 4, keseluruhan: 4, kritik: '', saran: 'ok' })).s, 201);
  assert.equal((await T('POST', '/api/tenant/rating', { tagihan_id: inv.id, kebersihan: 4, fasilitas: 4, keamanan: 5, pelayanan: 5, kenyamanan: 4, keseluruhan: 4 })).s, 409); // satu evaluasi
  r = await T('POST', `/api/tenant/tagihan/${inv.id}/bayar`, { metode: 'qris' });
  assert.equal(r.s, 201);
  assert.equal((await T('POST', `/api/tenant/tagihan/${inv.id}/bayar`, { metode: 'qris' })).s, 409); // dobel
  // belum diverifikasi: kas tidak bertambah
  const d1 = (await A('GET', '/api/admin/dashboard')).j;
  assert.equal(d1.saldo_kas, d0.saldo_kas);
  assert.equal(d1.paid, d0.paid);
  assert.equal((await T('GET', `/api/tenant/tagihan/${inv.id}/pdf`)).buf.subarray(0, 4).toString(), '%PDF');
  assert.equal((await T('POST', `/api/admin/pembayaran/${r.j.id}/verifikasi`)).s, 403);
  assert.equal((await A('POST', `/api/admin/pembayaran/${r.j.id}/verifikasi`)).s, 200);
  assert.equal((await A('POST', `/api/admin/pembayaran/${r.j.id}/verifikasi`)).s, 409);
  const d2 = (await A('GET', '/api/admin/dashboard')).j;
  assert.equal(d2.saldo_kas, d0.saldo_kas + inv.total);
  assert.equal(d2.paid, d0.paid + 1);
  const det = (await T('GET', `/api/tenant/tagihan/${inv.id}`)).j;
  assert.equal(det.tagihan.status, 'sudah_dibayar');
  assert.ok(det.pembayaran_aktif.nomor_referensi && det.pembayaran_aktif.nomor_transaksi);
  assert.ok(det.riwayat.length >= 3);
  assert.equal((await T('POST', `/api/tenant/tagihan/${inv.id}/bayar`, { metode: 'qris' })).s, 409); // lunas tak bisa dibayar
  assert.equal((await T('GET', `/api/tenant/tagihan/${inv.id}/pdf`)).buf.subarray(0, 4).toString(), '%PDF');
});

test('penghuni tidak bisa baca invoice orang lain', async () => {
  const T = await sesi('muhammad_farhan_wahyu_syahputra', 'TenantDemo123!', 'penghuni');
  const A = await sesi('admin_demo', 'AdminDemo123!', 'admin');
  const semua = (await A('GET', '/api/admin/tagihan')).j;
  const mine = new Set((await T('GET', '/api/tenant/tagihan')).j.map((x) => x.id));
  const orang = semua.find((x) => !mine.has(x.id));
  assert.equal((await T('GET', `/api/tenant/tagihan/${orang.id}`)).s, 404);
  assert.equal((await T('GET', `/api/tenant/tagihan/${orang.id}/pdf`)).s, 404);
});

test('generate bulanan tanpa duplikat, penghuni baru dapat akun', async () => {
  const A = await sesi('admin_demo', 'AdminDemo123!', 'admin');
  const periode = '2027-03';
  const a = (await A('POST', '/api/admin/tagihan/bulanan', { periode, jatuh_tempo: '2027-03-10' })).j;
  assert.equal(a.dibuat, 6);
  const b = (await A('POST', '/api/admin/tagihan/bulanan', { periode, jatuh_tempo: '2027-03-10' })).j;
  assert.equal(b.dibuat, 0); assert.equal(b.dilewati, 6);
  const kamar = (await A('GET', '/api/admin/kamar')).j.find((k) => k.status === 'kosong');
  const n = (await A('POST', '/api/admin/penghuni', { nama: 'Muhammad Farhan Wahyu Syahputra', tgl_mulai: '2026-12-21', harga_sewa: 1500000, kamar_id: kamar.id })).j;
  assert.equal(n.username, 'muhammad_farhan_wahyu_syahputra2');
  assert.match(n.password, /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12}$/);
  assert.equal((await sesi(n.username, n.password, 'penghuni') !== null), true);
});

test('laporan pdf, xlsx, dan akuntansi', async () => {
  const A = await sesi('admin_demo', 'AdminDemo123!', 'admin');
  for (const j of ['pendapatan', 'pengeluaran', 'arus_kas', 'modal', 'piutang', 'aset', 'rekap']) {
    assert.equal((await A('GET', `/api/admin/laporan/${j}`)).s, 200, j);
    assert.equal((await A('GET', `/api/admin/laporan/${j}?format=pdf`)).buf.subarray(0, 4).toString(), '%PDF', j);
  }
  const ak = (await A('GET', '/api/admin/akuntansi')).j;
  assert.equal(ak.saldo_kas, ak.modal_awal + ak.tambahan_modal + ak.investasi_pemilik + ak.total_pendapatan - ak.total_pengeluaran);
});

test('login salah ditolak; reset demo memulihkan data', async () => {
  const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin_demo', password: 'salah', role: 'admin' }) });
  assert.equal(r.status, 401);
  const r2 = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin_demo', password: 'AdminDemo123!', role: 'penghuni' }) });
  assert.equal(r2.status, 401); // peran tidak cocok
  const A = await sesi('admin_demo', 'AdminDemo123!', 'admin');
  assert.equal((await A('POST', '/api/admin/demo/reset')).s, 200);
  const A2 = await sesi('admin_demo', 'AdminDemo123!', 'admin'); // reset menghapus sesi lama
  assert.equal((await A2('GET', '/api/admin/dashboard')).j.penghuni_aktif, 6);
});
