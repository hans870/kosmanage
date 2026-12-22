import { $, $$, esc, rp, tgl, tglPanjang, per, bln, hariIni, bulanIni, ST, badge, METODE, api, toast, gagal, salin, fld, formDialog, info, konfirmasi,
  barChart, lineChart, donut, invoiceSheet, skeleton, bintang } from './core.js';

const tbl = (head, rows, { empty = 'Belum ada data.' } = {}) => `<div class="tablewrap"><table><thead><tr>${head.map((h) => `<th${h.startsWith('>') ? ' class="num"' : ''}>${esc(h.replace(/^>/, ''))}</th>`).join('')}</tr></thead>
  <tbody>${rows.length ? rows.join('') : `<tr><td colspan="${head.length}" class="empty">${esc(empty)}</td></tr>`}</tbody></table></div>`;
const bulanOpsi = (n = 12, mundur = 6) => {
  const out = []; let [y, m] = bulanIni().split('-').map(Number); m += n - mundur - 1;
  y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1;
  for (let i = 0; i < n; i++) { out.push(`${y}-${String(m).padStart(2, '0')}`); m--; if (m < 1) { m = 12; y--; } }
  return out;
};
const optPeriode = (sel) => bulanOpsi().map((p) => [p, per(p)]);
const rahasia = (label, val) => `<div class="secret"><div><span class="l">${esc(label)}</span>${esc(val)}</div><button type="button" class="btn sm" data-salin="${esc(val)}">Salin</button></div>`;
const bindSalin = (d) => d.addEventListener('click', (e) => { const b = e.target.closest('[data-salin]'); if (b) salin(b.dataset.salin); });

// ===================================================== DASHBOARD
export async function dashboard(el, ctx) {
  el.innerHTML = skeleton;
  const d = await api('GET', '/api/admin/dashboard');
  const k = d.kamar, g = d.grafik, lb = g.bulan.map(bln);
  el.innerHTML = `<div class="top"><div><h1>Dashboard</h1><p class="mute">Ringkasan operasional kos hari ini.</p></div>
    <div class="quick"><a class="btn" href="#/admin/kos/penghuni?baru=1">Tambah penghuni</a><a class="btn" href="#/admin/kos/kamar?baru=1">Tambah kamar</a>
    <a class="btn" href="#/admin/kos/aset?baru=1">Catat pembelian</a><a class="btn" href="#/admin/akuntansi">Lihat laporan</a>
    <a class="btn primary" href="#/admin/kos/tagihan?baru=1">Buat tagihan</a></div></div>
  <div class="stack-lg">
  <div class="stats">
    <div class="stat hero"><div class="k">Saldo kas</div><div class="v">${rp(d.saldo_kas)}</div><div class="s">Modal ditambah pembayaran terverifikasi, dikurangi pengeluaran</div></div>
    <div class="stat"><div class="k">Pendapatan bulan ini</div><div class="v">${rp(d.pendapatan_bulan)}</div><div class="s">Hanya pembayaran terverifikasi</div></div>
    <div class="stat"><div class="k">Pengeluaran bulan ini</div><div class="v">${rp(d.pengeluaran_bulan)}</div></div>
    <div class="stat"><div class="k">Kamar terisi</div><div class="v">${k.terisi} dari ${k.total}</div><div class="s">${k.kosong} kosong, ${k.maintenance} maintenance</div></div>
    <div class="stat"><div class="k">Penghuni aktif</div><div class="v">${d.penghuni_aktif}</div></div>
    <div class="stat"><div class="k">Invoice UNPAID</div><div class="v">${d.unpaid}</div><div class="s">Belum diterima ${rp(d.belum_dibayar.j + d.terlambat.j + d.menunggu.j)}</div></div>
    <div class="stat"><div class="k">Invoice PAID</div><div class="v">${d.paid}</div></div>
    <div class="stat"><div class="k">Terlambat</div><div class="v">${d.terlambat.n}</div><div class="s">${rp(d.terlambat.j)}</div></div>
  </div>
  ${d.menunggu_verifikasi.length ? `<div class="card fokus" id="antrian"><h2>Menunggu verifikasi (${d.menunggu_verifikasi.length})</h2>${tbl(['Penghuni', 'Invoice', 'Transaksi', 'Metode', '>Jumlah', ''],
    d.menunggu_verifikasi.map((p) => `<tr><td>${esc(p.nama)}</td><td>${esc(p.nomor_invoice)}</td><td>${esc(p.nomor_transaksi)}</td><td>${esc(METODE[p.metode])}</td><td class="num">${rp(p.jumlah)}</td>
      <td class="num nowrap"><button class="btn sm" data-act="tolak" data-id="${p.id}">Tolak</button> <button class="btn sm primary" data-act="verifikasi" data-id="${p.id}">Verifikasi pembayaran</button></td></tr>`))}</div>` : ''}
  <div class="cols">
    <div class="card"><h2>Pendapatan dan pengeluaran</h2>${barChart(lb, [{ name: 'Pendapatan', values: g.pendapatan }, { name: 'Pengeluaran', values: g.pengeluaran }], { label: 'Pendapatan dan pengeluaran 6 bulan terakhir' })}</div>
    <div class="card"><h2>Status kamar</h2>${donut([{ label: 'Terisi', value: k.terisi, color: 'var(--c1)' }, { label: 'Kosong', value: k.kosong, color: 'var(--c5)' }, { label: 'Maintenance', value: k.maintenance, color: 'var(--c3)' }], { fmt: String })}</div>
    <div class="card"><h2>Pembayaran penghuni per periode</h2>${barChart(lb, [{ name: 'Lunas', color: 'var(--ok)', values: g.pembayaran.map((x) => x.lunas), fmt: (v) => v + ' invoice' }, { name: 'Belum lunas', color: 'var(--c3)', values: g.pembayaran.map((x) => x.belum), fmt: (v) => v + ' invoice' }], { label: 'Jumlah invoice lunas dan belum lunas' })}</div>
    <div class="card"><h2>Perkembangan saldo kas</h2>${lineChart(lb, g.saldo, { label: 'Saldo kas akhir bulan' })}</div>
  </div>
  <div class="card"><h2>Aktivitas terbaru</h2><ul class="list">${d.aktivitas.map((a) => `<li><span>${esc(a.teks)}</span><span class="mute nowrap">${a.nilai != null ? rp(a.nilai) + ' · ' : ''}${tgl(a.waktu)}</span></li>`).join('') || '<li class="mute">Belum ada aktivitas.</li>'}</ul></div></div>`;
  ctx.acts.verifikasi = async (b) => {
    try { await api('POST', `/api/admin/pembayaran/${b.dataset.id}/verifikasi`); toast('Pembayaran diverifikasi. Invoice kini lunas.', 'ok'); ctx.render(); } catch (e) { gagal(e); }
  };
  ctx.acts.tolak = (b) => formDialog({ title: 'Tolak pembayaran', body: fld('Alasan', 'alasan', { req: false, max: 200 }), ok: 'Tolak pembayaran',
    onSubmit: async (v) => { await api('POST', `/api/admin/pembayaran/${b.dataset.id}/tolak`, v); toast('Pembayaran ditolak.'); ctx.render(); } });
}

// ===================================================== MANAJEMEN KOS
const TABS = [['kamar', 'Kamar'], ['penghuni', 'Penghuni'], ['tagihan', 'Tagihan'], ['aset', 'Pembelian aset'], ['maintenance', 'Maintenance'], ['evaluasi', 'Evaluasi'], ['pengumuman', 'Pengumuman']];
export async function kos(el, ctx) {
  const tab = ctx.parts[2] || 'kamar';
  el.innerHTML = `<div class="top"><h1>Manajemen kos</h1></div><nav class="tabs" aria-label="Subnavigasi manajemen kos">${TABS.map(([k, t]) =>
    `<a href="#/admin/kos/${k}"${k === tab ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav><div id="tab">${skeleton}</div>`;
  const box = $('#tab', el);
  await ({ kamar, penghuni, tagihan, aset, maintenance, evaluasi, pengumuman }[tab] || kamar)(box, ctx);
  if (ctx.query.get('baru') && ctx.acts.baru) { ctx.acts.baru(); history.replaceState(null, '', location.hash.split('?')[0]); }
}

const head = (judul, aksi) => `<div class="top" style="margin-bottom:16px"><h2>${esc(judul)}</h2><div class="quick">${aksi || ''}</div></div>`;

// ---- kamar
async function kamar(el, ctx) {
  const rows = await api('GET', '/api/admin/kamar');
  const status = { terisi: ['Terisi', 'b-ok'], kosong: ['Kosong', 'b-mute'], maintenance: ['Maintenance', 'b-warn'] };
  el.innerHTML = head('Informasi kamar', '<button class="btn primary" data-act="baru">Tambah kamar</button>') + `<div class="card flush">${tbl(['Kode', 'Nomor', '>Harga sewa', 'Fasilitas', 'Status', 'Penghuni', ''],
    rows.map((k) => `<tr><td><b>${esc(k.kode)}</b></td><td>${esc(k.nomor)}</td><td class="num">${rp(k.harga)}</td><td>${esc(k.fasilitas)}</td><td><span class="badge ${status[k.status][1]}">${status[k.status][0]}</span></td>
      <td>${esc(k.penghuni || '-')}${k.keterangan ? `<div class="hint">${esc(k.keterangan)}</div>` : ''}</td>
      <td class="num nowrap"><button class="btn sm quiet" data-act="detail" data-id="${k.id}">Detail</button><button class="btn sm quiet" data-act="edit" data-id="${k.id}">Edit</button><button class="btn sm danger" data-act="hapus" data-id="${k.id}">Hapus</button></td></tr>`))}</div>`;
  const form = (k = {}) => `<div class="grid2">${fld('Kode kamar', 'kode', { value: k.kode, max: 20 })}${fld('Nomor kamar', 'nomor', { value: k.nomor, max: 20 })}</div>
    ${fld('Harga sewa per bulan (Rp)', 'harga', { type: 'number', min: 0, value: k.harga })}${fld('Fasilitas', 'fasilitas', { value: k.fasilitas, req: false, max: 300 })}
    ${k.status === 'terisi' ? '<p class="hint">Kamar sedang terisi; status mengikuti penghuni aktif.</p>' : fld('Status', 'status', { value: k.status || 'kosong', opts: [['kosong', 'Kosong'], ['maintenance', 'Maintenance']] })}${fld('Keterangan', 'keterangan', { value: k.keterangan, req: false, max: 300 })}`;
  ctx.acts.baru = () => formDialog({ title: 'Tambah kamar', body: form(), onSubmit: async (v) => { await api('POST', '/api/admin/kamar', v); toast('Kamar ditambahkan.', 'ok'); ctx.render(); } });
  ctx.acts.edit = (b) => { const k = rows.find((x) => x.id == b.dataset.id); formDialog({ title: `Edit kamar ${k.kode}`, body: form(k),
    onSubmit: async (v) => { await api('PUT', `/api/admin/kamar/${k.id}`, { ...v, status: v.status || k.status }); toast('Kamar diperbarui.', 'ok'); ctx.render(); } }); };
  ctx.acts.hapus = async (b) => { if (!(await konfirmasi('Hapus kamar ini? Tindakan tidak dapat dibatalkan.', 'Hapus'))) return;
    try { await api('DELETE', `/api/admin/kamar/${b.dataset.id}`); toast('Kamar dihapus.'); ctx.render(); } catch (e) { gagal(e); } };
  ctx.acts.detail = async (b) => { const k = await api('GET', `/api/admin/kamar/${b.dataset.id}`);
    info({ title: `Kamar ${k.kode}`, body: `<p>${esc(k.fasilitas || '-')}</p><p><b>${rp(k.harga)}</b> per bulan</p><h3>Penghuni saat ini</h3><p>${k.penghuni ? `${esc(k.penghuni.nama)} sejak ${tgl(k.penghuni.tgl_mulai)}` : 'Tidak ada'}</p>
      <h3>Riwayat penghuni</h3>${k.riwayat.length ? `<ul class="list">${k.riwayat.map((r) => `<li><span>${esc(r.nama)}</span><span class="mute">${tgl(r.mulai)} - ${r.selesai ? tgl(r.selesai) : 'sekarang'}</span></li>`).join('')}</ul>` : '<p class="mute">Belum ada.</p>'}` }); };
}

// ---- penghuni
async function penghuni(el, ctx) {
  const [rows, kamarList] = await Promise.all([api('GET', '/api/admin/penghuni'), api('GET', '/api/admin/kamar')]);
  const kosong = kamarList.filter((k) => k.status === 'kosong');
  el.innerHTML = head('Penghuni dan akun', '<button class="btn primary" data-act="baru">Tambah penghuni</button>') + `<div class="card flush">${tbl(['Nama', 'Kamar', 'Telepon', 'Mulai', '>Harga sewa', 'Username', 'Status', ''],
    rows.map((p) => `<tr><td><b>${esc(p.nama)}</b><div class="hint">${esc(p.email)}</div></td><td>${esc(p.kamar || '-')}</td><td>${esc(p.telepon)}</td><td>${tgl(p.tgl_mulai)}</td><td class="num">${rp(p.harga_sewa)}</td>
      <td><code>${esc(p.username)}</code></td><td>${p.status === 'aktif' ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-mute">Nonaktif</span>'}</td>
      <td class="num nowrap">${p.status === 'aktif' ? `<button class="btn sm quiet" data-act="edit" data-id="${p.id}">Edit</button><button class="btn sm quiet" data-act="pindah" data-id="${p.id}">Pindah</button><button class="btn sm quiet" data-act="reset" data-id="${p.id}">Reset password</button><button class="btn sm danger" data-act="nonaktif" data-id="${p.id}">Nonaktifkan</button>` : `<button class="btn sm danger" data-act="hapus" data-id="${p.id}">Hapus</button>`}</td></tr>`))}</div>`;
  const kamarOpsi = () => kosong.map((k) => [k.id, `${k.kode} - ${rp(k.harga)}`]);
  const hasilAkun = (title, r) => { const d = info({ title, body: `<p>Catat password sementara ini sekarang. Password tidak dapat dilihat lagi setelah dialog ditutup.</p>${rahasia('Username', r.username)}${rahasia('Password sementara', r.password)}` }); bindSalin(d); };
  const form = (p = {}, baru = false) => `<div class="grid2">${fld('Nama lengkap', 'nama', { value: p.nama, max: 100 })}${fld('Telepon', 'telepon', { value: p.telepon, req: false, max: 30, type: 'tel' })}</div>
    ${fld('Email', 'email', { value: p.email, req: false, max: 120, type: 'email' })}${fld('Alamat', 'alamat', { value: p.alamat, req: false, max: 200 })}
    ${baru ? fld('Kamar', 'kamar_id', { opts: kamarOpsi() }) : ''}<div class="grid2">${fld('Tanggal mulai tinggal', 'tgl_mulai', { type: 'date', value: p.tgl_mulai || hariIni() })}${fld('Harga sewa (Rp)', 'harga_sewa', { type: 'number', min: 0, value: p.harga_sewa ?? kosong[0]?.harga })}</div>`;
  ctx.acts.baru = () => {
    if (!kosong.length) return toast('Tidak ada kamar kosong. Tambah kamar atau kosongkan kamar terlebih dahulu.', 'bad');
    formDialog({ title: 'Tambah penghuni', body: form({}, true) + '<p class="hint">Username dan password sementara dibuat otomatis.</p>', ok: 'Simpan dan buat akun',
      onOpen: (d) => $('[name=kamar_id]', d).addEventListener('change', (e) => { $('[name=harga_sewa]', d).value = kosong.find((k) => k.id == e.target.value)?.harga ?? ''; }),
      onSubmit: async (v) => { const r = await api('POST', '/api/admin/penghuni', v); ctx.render(); setTimeout(() => hasilAkun('Akun penghuni dibuat', r), 50); } });
  };
  ctx.acts.edit = (b) => { const p = rows.find((x) => x.id == b.dataset.id); formDialog({ title: `Edit ${p.nama}`, body: form(p), onSubmit: async (v) => { await api('PUT', `/api/admin/penghuni/${p.id}`, v); toast('Data penghuni diperbarui.', 'ok'); ctx.render(); } }); };
  ctx.acts.pindah = (b) => { const p = rows.find((x) => x.id == b.dataset.id); if (!kosong.length) return toast('Tidak ada kamar kosong.', 'bad');
    formDialog({ title: `Pindahkan ${p.nama}`, body: `<p class="mute">Dari kamar ${esc(p.kamar)}. Invoice yang sudah terbit tidak berubah.</p>${fld('Kamar tujuan', 'kamar_id', { opts: kamarOpsi() })}${fld('Harga sewa baru (Rp)', 'harga_sewa', { type: 'number', min: 0, value: kosong[0].harga })}`,
      onSubmit: async (v) => { const r = await api('POST', `/api/admin/penghuni/${p.id}/pindah`, v); toast(`Dipindahkan ke kamar ${r.kamar}.`, 'ok'); ctx.render(); } }); };
  ctx.acts.reset = async (b) => { const p = rows.find((x) => x.id == b.dataset.id); if (!(await konfirmasi(`Buat password baru untuk ${p.nama}? Password lama tidak berlaku lagi.`, 'Buat password baru'))) return;
    try { hasilAkun('Password baru dibuat', await api('POST', `/api/admin/penghuni/${p.id}/reset-password`)); } catch (e) { gagal(e); } };
  ctx.acts.nonaktif = async (b) => { const p = rows.find((x) => x.id == b.dataset.id); if (!(await konfirmasi(`Nonaktifkan ${p.nama}? Kamar ${p.kamar} menjadi kosong dan akun tidak dapat login.`, 'Nonaktifkan'))) return;
    try { await api('POST', `/api/admin/penghuni/${p.id}/nonaktif`); toast('Penghuni dinonaktifkan.'); ctx.render(); } catch (e) { gagal(e); } };
  ctx.acts.hapus = async (b) => { if (!(await konfirmasi('Hapus data penghuni ini secara permanen?', 'Hapus'))) return;
    try { await api('DELETE', `/api/admin/penghuni/${b.dataset.id}`); toast('Penghuni dihapus.'); ctx.render(); } catch (e) { gagal(e); } };
}

// ---- tagihan
async function tagihan(el, ctx) {
  const q = { status: ctx.query.get('status') || '', periode: ctx.query.get('periode') || '' };
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  const [rows, ph] = await Promise.all([api('GET', '/api/admin/tagihan' + (qs ? '?' + qs : '')), api('GET', '/api/admin/penghuni')]);
  const aktif = ph.filter((p) => p.status === 'aktif');
  el.innerHTML = head('Tagihan dan invoice', '<button class="btn" data-act="baru">Buat tagihan</button><button class="btn primary" data-act="bulanan">Generate tagihan bulanan</button>') +
    `<form class="filters" id="flt"><label class="field"><span>Status</span><select name="status"><option value="">Semua</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}"${q.status === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <label class="field"><span>Periode</span><select name="periode"><option value="">Semua periode</option>${bulanOpsi(14, 10).map((p) => `<option value="${p}"${q.periode === p ? ' selected' : ''}>${per(p)}</option>`).join('')}</select></label></form>
    <div class="card flush">${tbl(['Invoice', 'Penghuni', 'Kamar', 'Periode', 'Jatuh tempo', '>Total', 'Status'],
    rows.map((t) => `<tr class="klik" data-act="buka" data-id="${t.id}" tabindex="0" aria-expanded="false"><td><b>${esc(t.nomor_invoice)}</b></td><td>${esc(t.nama_penghuni)}</td><td>${esc(t.kode_kamar)}</td><td>${esc(per(t.periode))}</td><td>${tgl(t.jatuh_tempo)}</td><td class="num">${rp(t.total)}</td><td>${badge(t.status_tampil)}</td></tr>
      <tr class="detail"><td colspan="7"><div class="expand"><div><div class="dalam" id="d${t.id}"></div></div></div></td></tr>`), { empty: 'Tidak ada invoice untuk filter ini.' })}</div>
    <p class="hint" style="margin-top:8px">Klik baris untuk membuka rincian, riwayat status, dan tindakan.</p>`;
  $('#flt', el).addEventListener('change', (e) => { const f = new FormData(e.currentTarget); const p = new URLSearchParams(); for (const [k, v] of f) if (v) p.set(k, v); location.hash = '#/admin/kos/tagihan' + (p.size ? '?' + p : ''); });

  const aksiDetail = (d) => {
    const t = d.tagihan, tunggu = d.pembayaran.find((p) => p.status === 'menunggu');
    return `<div class="aksi" style="margin-top:0"><button class="btn sm" data-act="lihat" data-id="${t.id}">Lihat invoice</button><a class="btn sm" href="#" data-berkas="/api/admin/tagihan/${t.id}/pdf?unduh=1">Unduh PDF</a>
      ${tunggu ? `<button class="btn sm primary" data-act="verifikasi" data-pid="${tunggu.id}">Verifikasi pembayaran</button><button class="btn sm" data-act="tolak" data-pid="${tunggu.id}">Tolak</button>` : ''}
      ${t.status === 'belum_dibayar' ? `<button class="btn sm" data-act="tunai" data-id="${t.id}">Terima tunai</button><button class="btn sm" data-act="ingatkan" data-id="${t.id}">Kirim pengingat</button><button class="btn sm" data-act="ubah" data-id="${t.id}">Edit</button><button class="btn sm danger" data-act="batal" data-id="${t.id}">Batalkan</button>` : ''}</div>
      <h3>Riwayat status</h3><ul class="timeline">${d.riwayat.map((r) => `<li><b>${esc(ST[r.status_baru]?.[0] || r.status_baru)}</b> · ${tgl(r.waktu_perubahan)}${r.oleh ? ` · ${esc(r.oleh)}` : ' · sistem'}<div class="mute">${esc(r.catatan)}</div></li>`).join('')}</ul>`;
  };
  const muat = async (id) => { const d = await api('GET', `/api/admin/tagihan/${id}`); $('#d' + id, el).innerHTML = aksiDetail(d); return d; };
  ctx.acts.buka = async (tr, e) => {
    if (e.target.closest('button,a')) return;
    const buka = tr.classList.toggle('terbuka'); tr.setAttribute('aria-expanded', buka);
    if (buka) try { await muat(tr.dataset.id); } catch (x) { gagal(x); }
  };
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr.klik')) e.target.click(); });
  ctx.acts.lihat = async (b) => { const d = await api('GET', `/api/admin/tagihan/${b.dataset.id}`); info({ title: 'Invoice', wide: true, body: invoiceSheet(d, ctx.cfg) + `<iframe title="PDF" data-src="/api/admin/tagihan/${b.dataset.id}/pdf" style="width:100%;height:520px;border:1px solid var(--line);border-radius:8px"></iframe>` }); };
  ctx.acts.verifikasi = async (b) => { try { await api('POST', `/api/admin/pembayaran/${b.dataset.pid}/verifikasi`); toast('Pembayaran diverifikasi. Invoice kini lunas.', 'ok'); ctx.render(); } catch (e) { gagal(e); } };
  ctx.acts.tolak = (b) => formDialog({ title: 'Tolak pembayaran', body: fld('Alasan', 'alasan', { req: false, max: 200 }), ok: 'Tolak pembayaran', onSubmit: async (v) => { await api('POST', `/api/admin/pembayaran/${b.dataset.pid}/tolak`, v); toast('Pembayaran ditolak.'); ctx.render(); } });
  ctx.acts.tunai = async (b) => { if (!(await konfirmasi('Catat penerimaan uang tunai untuk invoice ini? Status langsung menjadi lunas.', 'Catat tunai'))) return;
    try { await api('POST', `/api/admin/tagihan/${b.dataset.id}/bayar-tunai`); toast('Pembayaran tunai dicatat.', 'ok'); ctx.render(); } catch (e) { gagal(e); } };
  ctx.acts.ingatkan = async (b) => { try { await api('POST', `/api/admin/tagihan/${b.dataset.id}/pengingat`); toast('Pengingat terkirim ke penghuni.', 'ok'); } catch (e) { gagal(e); } };
  ctx.acts.batal = (b) => formDialog({ title: 'Batalkan invoice', body: fld('Alasan pembatalan', 'alasan', { req: false, max: 200 }), ok: 'Batalkan invoice', onSubmit: async (v) => { await api('POST', `/api/admin/tagihan/${b.dataset.id}/batal`, v); toast('Invoice dibatalkan.'); ctx.render(); } });
  ctx.acts.ubah = async (b) => { const d = (await api('GET', `/api/admin/tagihan/${b.dataset.id}`)).tagihan;
    formDialog({ title: `Edit ${d.nomor_invoice}`, body: `<p class="mute">Nominal sewa ${rp(d.nominal_sewa)} tetap. Ubah biaya tambahan, diskon, atau jatuh tempo.</p><div class="grid2">${fld('Biaya tambahan (Rp)', 'biaya_tambahan', { type: 'number', min: 0, value: d.biaya_tambahan })}${fld('Diskon (Rp)', 'diskon', { type: 'number', min: 0, value: d.diskon })}</div>${fld('Keterangan biaya tambahan', 'ket_biaya', { value: d.ket_biaya, req: false, max: 100 })}${fld('Jatuh tempo', 'jatuh_tempo', { type: 'date', value: d.jatuh_tempo })}`,
      onSubmit: async (v) => { await api('PUT', `/api/admin/tagihan/${d.id}`, v); toast('Invoice diperbarui.', 'ok'); ctx.render(); } }); };
  // Tanggal 10 bulan berjalan yang sudah lewat membuat invoice baru langsung terlambat; pakai hari ini + 7.
  const jt = (p) => { const d = `${p}-10`; return p >= bulanIni() && d < hariIni() ? new Date(Date.parse(hariIni() + 'T00:00:00Z') + 7 * 864e5).toISOString().slice(0, 10) : d; };
  ctx.acts.baru = () => {
    if (!aktif.length) return toast('Belum ada penghuni aktif.', 'bad');
    formDialog({ title: 'Buat tagihan', body: `${fld('Penghuni', 'penghuni_id', { opts: aktif.map((p) => [p.id, `${p.nama} (${p.kamar}) - ${rp(p.harga_sewa)}`]) })}<div class="grid2">${fld('Periode', 'periode', { opts: optPeriode(), value: bulanIni() })}${fld('Jatuh tempo', 'jatuh_tempo', { type: 'date', value: jt(bulanIni()) })}</div>
      <div class="grid2">${fld('Biaya tambahan (Rp)', 'biaya_tambahan', { type: 'number', min: 0, value: 0 })}${fld('Diskon (Rp)', 'diskon', { type: 'number', min: 0, value: 0 })}</div>${fld('Keterangan biaya tambahan', 'ket_biaya', { req: false, max: 100 })}`,
      onOpen: (d) => $('[name=periode]', d).addEventListener('change', (e) => { $('[name=jatuh_tempo]', d).value = jt(e.target.value); }),
      onSubmit: async (v) => { await api('POST', '/api/admin/tagihan', v); toast('Invoice diterbitkan dengan status Belum dibayar.', 'ok'); ctx.render(); } });
  };
  ctx.acts.bulanan = () => formDialog({ title: 'Generate tagihan bulanan', ok: 'Generate tagihan',
    body: `<p class="mute">Sistem membuat satu invoice untuk setiap penghuni aktif dengan harga sewa masing-masing, melewati penghuni yang sudah memiliki invoice pada periode itu, lalu mengirim notifikasi.</p><div class="grid2">${fld('Periode', 'periode', { opts: optPeriode(), value: bulanIni() })}${fld('Jatuh tempo', 'jatuh_tempo', { type: 'date', value: jt(bulanIni()) })}</div>`,
    onOpen: (d) => $('[name=periode]', d).addEventListener('change', (e) => { $('[name=jatuh_tempo]', d).value = jt(e.target.value); }),
    onSubmit: async (v) => { const r = await api('POST', '/api/admin/tagihan/bulanan', v); ctx.render();
      setTimeout(() => info({ title: 'Ringkasan pembuatan tagihan', body: `<p><b>${r.dibuat}</b> invoice dibuat, <b>${r.dilewati}</b> dilewati karena sudah ada. Total ${rp(r.total_nominal)}.</p><ul class="list">${r.items.map((i) => `<li><span>${esc(i.nama)} (${esc(i.kamar)})</span><span class="mute">${esc(i.nomor || '')} ${esc(i.hasil)}</span></li>`).join('')}</ul>` }), 60); } });
}

// ---- pembelian aset
async function aset(el, ctx) {
  const rows = await api('GET', '/api/admin/pembelian');
  const kats = [...new Set(rows.map((r) => r.kategori))].sort();
  el.innerHTML = head('Pembelian aset', '<button class="btn" data-act="cetak">Cetak</button><button class="btn primary" data-act="baru">Catat pembelian</button>') +
    `<div class="filters noprint"><label class="field"><span>Cari</span><input id="cari" type="search" placeholder="Nama aset atau pemasok"></label><label class="field"><span>Kategori</span><select id="kat"><option value="">Semua</option>${kats.map((k) => `<option>${esc(k)}</option>`).join('')}</select></label>
    <label class="field"><span>Bulan</span><select id="bl"><option value="">Semua</option>${[...new Set(rows.map((r) => r.tanggal.slice(0, 7)))].sort().reverse().map((b) => `<option value="${b}">${per(b)}</option>`).join('')}</select></label></div><div class="card flush" id="isi"></div>`;
  const form = (r = {}) => `<div class="grid2">${fld('Tanggal', 'tanggal', { type: 'date', value: r.tanggal || hariIni() })}${fld('Kategori', 'kategori', { value: r.kategori, max: 50 })}</div>${fld('Nama aset', 'nama_aset', { value: r.nama_aset, max: 100 })}
    <div class="grid2">${fld('Jumlah', 'jumlah', { type: 'number', min: 1, value: r.jumlah ?? 1 })}${fld('Harga satuan (Rp)', 'harga_satuan', { type: 'number', min: 0, value: r.harga_satuan })}</div><p class="hint" id="tot"></p>
    <div class="grid2">${fld('Pemasok', 'pemasok', { value: r.pemasok, req: false, max: 100 })}${fld('Metode pembayaran', 'metode', { value: r.metode || 'Transfer bank', req: false, opts: ['Transfer bank', 'Tunai', 'QRIS', 'E-wallet'].map((x) => [x, x]) })}</div>${fld('Keterangan', 'keterangan', { value: r.keterangan, req: false, max: 300 })}`;
  const total = (d) => { const f = () => { $('#tot', d).textContent = `Total harga: ${rp(($('[name=jumlah]', d).value || 0) * ($('[name=harga_satuan]', d).value || 0))}`; }; $$('input', d).forEach((i) => i.addEventListener('input', f)); f(); };
  const tampil = () => {
    const c = $('#cari', el).value.toLowerCase(), k = $('#kat', el).value, b = $('#bl', el).value;
    const f = rows.filter((r) => (!c || (r.nama_aset + ' ' + r.pemasok).toLowerCase().includes(c)) && (!k || r.kategori === k) && (!b || r.tanggal.startsWith(b)));
    $('#isi', el).innerHTML = tbl(['Tanggal', 'Aset', 'Kategori', '>Jumlah', '>Harga satuan', '>Total', 'Pemasok', 'Metode', ''],
      f.map((r) => `<tr><td>${tgl(r.tanggal)}</td><td><b>${esc(r.nama_aset)}</b><div class="hint">${esc(r.keterangan)}</div></td><td>${esc(r.kategori)}</td><td class="num">${r.jumlah}</td><td class="num">${rp(r.harga_satuan)}</td><td class="num">${rp(r.total)}</td><td>${esc(r.pemasok)}</td><td>${esc(r.metode)}</td>
        <td class="num nowrap noprint"><button class="btn sm quiet" data-act="edit" data-id="${r.id}">Edit</button><button class="btn sm danger" data-act="hapus" data-id="${r.id}">Hapus</button></td></tr>`).concat(f.length ? [`<tr><td colspan="5" class="right"><b>Total</b></td><td class="num"><b>${rp(f.reduce((a, r) => a + r.total, 0))}</b></td><td colspan="3"></td></tr>`] : []));
  };
  $$('#cari,#kat,#bl', el).forEach((i) => i.addEventListener('input', tampil)); tampil();
  ctx.acts.cetak = () => window.print();
  ctx.acts.baru = () => formDialog({ title: 'Catat pembelian aset', body: form(), onOpen: total, onSubmit: async (v) => { await api('POST', '/api/admin/pembelian', v); toast('Pembelian dicatat dan masuk daftar aset serta pengeluaran.', 'ok'); ctx.render(); } });
  ctx.acts.edit = (b) => { const r = rows.find((x) => x.id == b.dataset.id); formDialog({ title: 'Edit pembelian', body: form(r), onOpen: total, onSubmit: async (v) => { await api('PUT', `/api/admin/pembelian/${r.id}`, v); toast('Pembelian diperbarui.', 'ok'); ctx.render(); } }); };
  ctx.acts.hapus = async (b) => { if (!(await konfirmasi('Hapus pembelian ini beserta catatan asetnya?', 'Hapus'))) return; try { await api('DELETE', `/api/admin/pembelian/${b.dataset.id}`); toast('Pembelian dihapus.'); ctx.render(); } catch (e) { gagal(e); } };
}

// ---- maintenance
async function maintenance(el, ctx) {
  const rows = await api('GET', '/api/admin/maintenance');
  const sb = { direncanakan: ['Direncanakan', 'b-mute'], berlangsung: ['Berlangsung', 'b-warn'], selesai: ['Selesai', 'b-ok'] };
  el.innerHTML = head('Maintenance', '<button class="btn primary" data-act="baru">Catat maintenance</button>') + `<div class="card flush">${tbl(['Tanggal', 'Jenis jasa', 'Penyedia', 'Deskripsi', '>Biaya', 'Status', ''],
    rows.map((r) => `<tr><td>${tgl(r.tanggal)}</td><td><b>${esc(r.jenis)}</b></td><td>${esc(r.penyedia)}</td><td>${esc(r.deskripsi)}${r.keterangan ? `<div class="hint">${esc(r.keterangan)}</div>` : ''}</td><td class="num">${rp(r.biaya)}</td>
      <td><span class="badge ${sb[r.status][1]}">${sb[r.status][0]}</span></td><td class="num nowrap"><button class="btn sm quiet" data-act="edit" data-id="${r.id}">Edit</button><button class="btn sm danger" data-act="hapus" data-id="${r.id}">Hapus</button></td></tr>`))}</div>`;
  const form = (r = {}) => `<div class="grid2">${fld('Tanggal', 'tanggal', { type: 'date', value: r.tanggal || hariIni() })}${fld('Status pekerjaan', 'status', { value: r.status || 'selesai', opts: Object.entries(sb).map(([k, v]) => [k, v[0]]) })}</div>
    ${fld('Jenis jasa', 'jenis', { value: r.jenis, max: 100 })}${fld('Penyedia jasa', 'penyedia', { value: r.penyedia, req: false, max: 100 })}${fld('Deskripsi', 'deskripsi', { value: r.deskripsi, req: false, max: 300 })}
    ${fld('Biaya (Rp)', 'biaya', { type: 'number', min: 0, value: r.biaya })}${fld('Keterangan', 'keterangan', { value: r.keterangan, req: false, max: 300 })}`;
  ctx.acts.baru = () => formDialog({ title: 'Catat maintenance', body: form(), onSubmit: async (v) => { await api('POST', '/api/admin/maintenance', v); toast('Maintenance dicatat dan masuk laporan pengeluaran.', 'ok'); ctx.render(); } });
  ctx.acts.edit = (b) => { const r = rows.find((x) => x.id == b.dataset.id); formDialog({ title: 'Edit maintenance', body: form(r), onSubmit: async (v) => { await api('PUT', `/api/admin/maintenance/${r.id}`, v); toast('Diperbarui.', 'ok'); ctx.render(); } }); };
  ctx.acts.hapus = async (b) => { if (!(await konfirmasi('Hapus catatan maintenance ini?', 'Hapus'))) return; try { await api('DELETE', `/api/admin/maintenance/${b.dataset.id}`); toast('Dihapus.'); ctx.render(); } catch (e) { gagal(e); } };
}

// ---- evaluasi (hanya baca: admin tidak dapat mengubah rating)
async function evaluasi(el) {
  const { rata, daftar } = await api('GET', '/api/admin/evaluasi');
  const asp = [['kebersihan', 'Kebersihan'], ['fasilitas', 'Fasilitas'], ['keamanan', 'Keamanan'], ['pelayanan', 'Pelayanan admin'], ['kenyamanan', 'Kenyamanan'], ['keseluruhan', 'Kepuasan keseluruhan']];
  el.innerHTML = `<div class="stack-lg"><div class="stats">${asp.map(([k, t]) => `<div class="stat"><div class="k">${t}</div><div class="v">${rata[k] ?? '-'}</div><div class="s">dari 5, ${rata.n} evaluasi</div></div>`).join('')}</div>
    <div class="card flush">${tbl(['Tanggal', 'Penghuni', 'Periode', ...asp.map((a) => '>' + a[1].split(' ')[0]), 'Kritik dan saran'],
    daftar.map((r) => `<tr><td>${tgl(r.created_at)}</td><td>${esc(r.nama)}<div class="hint">${esc(r.kamar)}</div></td><td>${esc(per(r.periode))}</td>${asp.map(([k]) => `<td class="num">${r[k]}</td>`).join('')}
      <td>${r.kritik ? `<div><b>Kritik:</b> ${esc(r.kritik)}</div>` : ''}${r.saran ? `<div><b>Saran:</b> ${esc(r.saran)}</div>` : ''}${!r.kritik && !r.saran ? '<span class="mute">-</span>' : ''}</td></tr>`), { empty: 'Belum ada evaluasi.' })}</div></div>`;
}

// ---- pengumuman
async function pengumuman(el, ctx) {
  const rows = await api('GET', '/api/admin/pengumuman');
  el.innerHTML = head('Pengumuman', '<button class="btn primary" data-act="baru">Buat pengumuman</button>') + `<div class="card"><ul class="list">${rows.map((p) => `<li><div><b>${esc(p.judul)}</b><div class="mute">${esc(p.isi)}</div></div><div class="nowrap"><span class="mute">${tgl(p.tanggal)}</span> <button class="btn sm danger" data-act="hapus" data-id="${p.id}">Hapus</button></div></li>`).join('') || '<li class="mute">Belum ada pengumuman.</li>'}</ul></div>`;
  ctx.acts.baru = () => formDialog({ title: 'Buat pengumuman', body: `${fld('Judul', 'judul', { max: 120 })}${fld('Isi', 'isi', { area: true, max: 1000 })}<p class="hint">Pengumuman dikirim sebagai notifikasi ke semua penghuni aktif.</p>`, ok: 'Kirim pengumuman',
    onSubmit: async (v) => { await api('POST', '/api/admin/pengumuman', v); toast('Pengumuman terkirim.', 'ok'); ctx.render(); } });
  ctx.acts.hapus = async (b) => { if (!(await konfirmasi('Hapus pengumuman ini?', 'Hapus'))) return; await api('DELETE', `/api/admin/pengumuman/${b.dataset.id}`); ctx.render(); };
}

// ===================================================== AKUNTANSI
export async function akuntansi(el, ctx) {
  const q = { dari: ctx.query.get('dari') || '', sampai: ctx.query.get('sampai') || '' };
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  el.innerHTML = skeleton;
  const a = await api('GET', '/api/admin/akuntansi' + (qs ? '?' + qs : ''));
  const t = hariIni(), thn = t.slice(0, 4), akhirBln = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };
  const lb = a.grafik.bulan.map(bln);
  const LAP = [['pendapatan', 'Laporan pendapatan'], ['pengeluaran', 'Laporan pengeluaran'], ['arus_kas', 'Laporan arus kas'], ['modal', 'Laporan modal'], ['piutang', 'Laporan piutang'], ['aset', 'Laporan aset'], ['rekap', 'Rekapitulasi bulanan']];
  el.innerHTML = `<div class="top"><div><h1>Akuntansi dan laporan</h1><p class="mute">Kas hanya mencatat pembayaran yang sudah terverifikasi. Invoice belum lunas tercatat sebagai piutang.</p></div><button class="btn" data-act="transaksi">Catat transaksi</button></div>
  <div class="stack-lg">
  <form class="filters" id="flt"><label class="field"><span>Dari tanggal</span><input type="date" name="dari" value="${q.dari}"></label><label class="field"><span>Sampai tanggal</span><input type="date" name="sampai" value="${q.sampai}"></label>
    <button class="btn" type="submit">Terapkan</button><a class="btn quiet" href="#/admin/akuntansi?dari=${t.slice(0, 7)}-01&sampai=${akhirBln(t.slice(0, 7))}">Bulan ini</a><a class="btn quiet" href="#/admin/akuntansi?dari=${thn}-01-01&sampai=${thn}-12-31">Tahun ini</a><a class="btn quiet" href="#/admin/akuntansi">Semua</a></form>
  <div class="stats"><div class="stat hero"><div class="k">Saldo kas</div><div class="v">${rp(a.saldo_kas)}</div><div class="s">Per ${a.rentang.sampai === '9999-12-31' ? 'sekarang' : tglPanjang(a.rentang.sampai)}</div></div>
    <div class="stat"><div class="k">Modal awal</div><div class="v">${rp(a.modal_awal)}</div></div><div class="stat"><div class="k">Tambahan modal</div><div class="v">${rp(a.tambahan_modal + a.investasi_pemilik)}</div></div>
    <div class="stat"><div class="k">Total pendapatan</div><div class="v">${rp(a.total_pendapatan)}</div></div><div class="stat"><div class="k">Total pengeluaran</div><div class="v">${rp(a.total_pengeluaran)}</div></div>
    <div class="stat"><div class="k">Piutang penghuni</div><div class="v">${rp(a.piutang)}</div></div><div class="stat"><div class="k">Pembelian aset</div><div class="v">${rp(a.total_aset)}</div></div><div class="stat"><div class="k">Biaya maintenance</div><div class="v">${rp(a.total_maintenance)}</div></div></div>
  <div class="cols">
    <div class="card"><h2>Pendapatan dan pengeluaran</h2>${donut([{ label: 'Pendapatan', value: a.total_pendapatan, color: 'var(--c1)' }, { label: 'Pengeluaran', value: a.total_pengeluaran, color: 'var(--c3)' }])}</div>
    <div class="card"><h2>Komposisi biaya operasional</h2>${donut(a.operasional.map((r) => ({ label: r.kategori, value: r.jumlah })))}</div>
    <div class="card"><h2>Pendapatan bulanan</h2>${barChart(lb, [{ name: 'Pendapatan', values: a.grafik.pendapatan }], { label: 'Pendapatan 12 bulan terakhir' })}</div>
    <div class="card"><h2>Pengeluaran bulanan</h2>${barChart(lb, [{ name: 'Pengeluaran', color: 'var(--c3)', values: a.grafik.pengeluaran }], { label: 'Pengeluaran 12 bulan terakhir' })}</div>
    <div class="card" style="grid-column:1/-1"><h2>Perkembangan saldo kas</h2>${lineChart(lb, a.grafik.saldo, { label: 'Saldo kas akhir bulan' })}</div></div>
  <div class="card"><h2>Laporan</h2><div class="tablewrap">${tbl(['Laporan', ''], LAP.map(([k, n]) => `<tr><td>${n}</td><td class="num nowrap"><button class="btn sm" data-act="lihat" data-j="${k}">Lihat</button> <a class="btn sm" href="#" data-berkas="/api/admin/laporan/${k}?format=pdf${qs ? '&' + qs : ''}">Cetak PDF</a> <a class="btn sm" href="#" data-berkas="/api/admin/laporan/${k}?format=xlsx${qs ? '&' + qs : ''}">Ekspor Excel</a></td></tr>`))}</div></div></div>`;
  $('#flt', el).addEventListener('submit', (e) => { e.preventDefault(); const p = new URLSearchParams(); for (const [k, v] of new FormData(e.currentTarget)) if (v) p.set(k, v); location.hash = '#/admin/akuntansi' + (p.size ? '?' + p : ''); });
  ctx.acts.lihat = async (b) => { const r = await api('GET', `/api/admin/laporan/${b.dataset.j}` + (qs ? '?' + qs : ''));
    const f = (v, k) => (k.fmt === 'rp' ? rp(v) : k.fmt === 'tgl' ? tgl(v) : esc(v ?? ''));
    info({ title: `${r.judul} · ${r.sub}`, wide: true, body: tbl(r.kolom.map((k) => (k.fmt === 'rp' ? '>' : '') + k.label), r.baris.map((row) => `<tr>${row.map((v, i) => `<td${r.kolom[i].fmt === 'rp' ? ' class="num"' : ''}>${f(v, r.kolom[i])}</td>`).join('')}</tr>`), { empty: 'Tidak ada data pada periode ini.' }) }); };
  ctx.acts.transaksi = () => formDialog({ title: 'Catat transaksi', body: `${fld('Jenis', 'jenis', { opts: [['pengeluaran', 'Pengeluaran operasional'], ['pendapatan', 'Pendapatan lainnya'], ['modal', 'Modal']] })}<div id="kt">${fld('Kategori', 'kategori', { opts: ['Listrik', 'Air', 'Internet', 'Kebersihan', 'Operasional lainnya'].map((x) => [x, x]) })}</div>
    <div class="grid2">${fld('Tanggal', 'tanggal', { type: 'date', value: hariIni() })}${fld('Jumlah (Rp)', 'jumlah', { type: 'number', min: 1 })}</div>${fld('Keterangan', 'keterangan', { req: false, max: 200 })}`,
    onOpen: (d) => $('[name=jenis]', d).addEventListener('change', (e) => { const v = e.target.value; $('#kt', d).innerHTML = v === 'pengeluaran' ? fld('Kategori', 'kategori', { opts: ['Listrik', 'Air', 'Internet', 'Kebersihan', 'Operasional lainnya'].map((x) => [x, x]) })
      : v === 'modal' ? fld('Jenis modal', 'kategori', { opts: [['modal_awal', 'Modal awal'], ['tambahan_modal', 'Tambahan modal'], ['investasi_pemilik', 'Investasi pemilik']] }) : ''; }),
    onSubmit: async (v) => { await api('POST', '/api/admin/transaksi', v); toast('Transaksi dicatat.', 'ok'); ctx.render(); } });
}

// ===================================================== PROFIL (admin dan penghuni)
export async function profil(el, ctx) {
  const me = await api('GET', '/api/me'), adm = me.role === 'admin', p = me.penghuni || {};
  el.innerHTML = `<div class="top"><h1>Profil</h1></div><div class="cols"><div class="card"><div class="row" style="margin-bottom:16px">${avatarHtml(me)}<div><b>${esc(me.nama)}</b><div class="mute">${esc(me.username)}</div></div></div>
    <button class="btn sm" data-act="foto">Ubah foto</button><input type="file" id="berkas" accept="image/png,image/jpeg,image/webp" class="sr" tabindex="-1">
    <dl class="meta" style="border:0;padding-bottom:0"><div><dt>Akun dibuat</dt><dd>${tgl(me.created_at)}</dd></div>${adm ? `<div><dt>Jabatan</dt><dd>${esc(me.jabatan || '-')}</dd></div>` : `<div><dt>Kamar</dt><dd>${esc(p.kamar || '-')}</dd></div><div><dt>Harga sewa</dt><dd>${rp(p.harga_sewa)}</dd></div><div><dt>Mulai tinggal</dt><dd>${tgl(p.tgl_mulai)}</dd></div><div><dt>Status</dt><dd>${p.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</dd></div>`}</dl></div>
    <form class="card stack" id="fp"><h2>Informasi pribadi</h2>${fld('Nama lengkap', 'nama', { value: me.nama, max: 100 })}${fld('Username', 'u', { value: me.username, ro: true, hint: 'Username tidak dapat diubah.', req: false })}
      ${fld('Email', 'email', { value: me.email, req: false, type: 'email', max: 120 })}${fld('Telepon', 'telepon', { value: me.telepon, req: false, type: 'tel', max: 30 })}
      ${adm ? fld('Jabatan', 'jabatan', { value: me.jabatan, req: false, max: 60 }) : fld('Alamat', 'alamat', { value: p.alamat, req: false, max: 200 })}<p class="err"></p><div><button class="btn primary">Simpan profil</button></div></form>
    <form class="card stack" id="fw"><h2>Keamanan</h2>${fld('Password lama', 'lama', { type: 'password', auto: 'current-password' })}${fld('Password baru', 'baru', { type: 'password', auto: 'new-password', hint: 'Minimal 8 karakter: huruf kapital, huruf kecil, dan angka.' })}<p class="err"></p>
      <div><button class="btn">Ganti password</button></div></form>
    <div class="card"><h2>Sesi</h2><p class="mute" style="margin-bottom:16px">Keluar dari akun ini di perangkat ini.</p><button class="btn" data-act="keluar">Keluar</button></div></div>`;
  const kirim = (sel, url, method, ok, bersih) => $(sel, el).addEventListener('submit', async (e) => { e.preventDefault(); const er = $('.err', e.currentTarget); er.textContent = '';
    try { await api(method, url, Object.fromEntries(new FormData(e.currentTarget))); toast(ok, 'ok'); if (bersih) e.currentTarget.reset(); else ctx.refreshMe(); } catch (x) { er.textContent = x.message; } });
  kirim('#fp', '/api/profil', 'PUT', 'Profil disimpan.'); kirim('#fw', '/api/password', 'POST', 'Password diganti.', true);
  ctx.acts.foto = () => $('#berkas', el).click();
  $('#berkas', el).addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(); img.onload = async () => { const c = document.createElement('canvas'), s = Math.min(1, 256 / Math.max(img.width, img.height)); c.width = img.width * s; c.height = img.height * s;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      try { await api('POST', '/api/foto', { data: c.toDataURL('image/jpeg', 0.82) }); toast('Foto diperbarui.', 'ok'); ctx.refreshMe(); ctx.render(); } catch (x) { gagal(x); } URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(f);
  });
}
const avatarHtml = (u) => `<span class="avatar big">${u.foto ? `<img src="${esc(u.foto)}" alt="">` : esc(u.nama.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase())}</span>`;
