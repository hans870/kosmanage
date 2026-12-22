import { $, $$, esc, rp, tgl, per, bulanIni, ST, badge, METODE, api, toast, gagal, fld, formDialog, info, invoiceSheet, skeleton, bintang } from './core.js';

const tbl = (head, rows, empty = 'Belum ada data.') => `<div class="tablewrap"><table><thead><tr>${head.map((h) => `<th${h.startsWith('>') ? ' class="num"' : ''}>${esc(h.replace(/^>/, ''))}</th>`).join('')}</tr></thead>
  <tbody>${rows.length ? rows.join('') : `<tr><td colspan="${head.length}" class="empty">${esc(empty)}</td></tr>`}</tbody></table></div>`;
const bisaBayar = (t) => t.status === 'belum_dibayar';

// ===================================================== DASHBOARD
export async function dashboard(el, ctx) {
  el.innerHTML = skeleton;
  const [d, n] = await Promise.all([api('GET', '/api/tenant/dashboard'), api('GET', '/api/notifikasi')]);
  const t = d.tagihan_bulan_ini, i = d.info;
  el.innerHTML = `<div class="top"><div><h1>Halo, ${esc(i.nama.split(' ')[0])}</h1><p class="mute">Kamar ${esc(i.kamar || '-')} · mulai tinggal ${tgl(i.tgl_mulai)}</p></div>
    <div class="quick"><a class="btn" href="#/tenant/tagihan">Lihat tagihan</a><a class="btn" href="#/tenant/rating">Berikan rating</a><a class="btn" href="#/tenant/profil">Edit profil</a>
    ${d.belum_lunas.some(bisaBayar) ? `<a class="btn primary" href="#/tenant/tagihan/${d.belum_lunas.find(bisaBayar).id}">Bayar sekarang</a>` : ''}</div></div>
  <div class="stack-lg">
  <div class="stats">
    <div class="stat hero"><div class="k">Tagihan terbaru${t ? ' · ' + esc(per(t.periode)) : ''}</div><div class="v">${t ? rp(t.total) : 'Tidak ada tagihan'}</div><div class="s">${t ? `${esc(ST[t.status_tampil][0])} · jatuh tempo ${tgl(t.jatuh_tempo)}` : ''}</div></div>
    <div class="stat"><div class="k">Harga sewa</div><div class="v">${rp(i.harga_sewa)}</div><div class="s">per bulan</div></div>
    <div class="stat"><div class="k">Total pembayaran</div><div class="v">${rp(d.total_dibayar)}</div><div class="s">Pembayaran terverifikasi</div></div>
    <div class="stat"><div class="k">Status penghuni</div><div class="v">${i.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</div></div></div>
  <div class="card"><h2>Tagihan yang belum dibayar</h2>${tbl(['Invoice', 'Periode', 'Jatuh tempo', '>Total', 'Status', ''], d.belum_lunas.map((x) => `<tr><td>${esc(x.nomor_invoice)}</td><td>${esc(per(x.periode))}</td><td>${tgl(x.jatuh_tempo)}</td><td class="num">${rp(x.total)}</td><td>${badge(x.status_tampil)}</td>
    <td class="num"><a class="btn sm" href="#/tenant/tagihan/${x.id}">Lihat invoice</a></td></tr>`), 'Tidak ada tagihan yang belum dibayar.')}</div>
  <div class="cols">
    <div class="card"><h2>Riwayat pembayaran</h2>${tbl(['Tanggal', 'Periode', 'Metode', '>Jumlah', ''], d.riwayat.map((x) => `<tr><td>${tgl(x.tanggal_pembayaran)}</td><td>${esc(per(x.periode))}</td><td>${esc(METODE[x.metode])}</td><td class="num">${rp(x.jumlah)}</td><td class="num"><a class="btn sm" href="#/tenant/tagihan/${x.tagihan_id}">Bukti</a></td></tr>`), 'Belum ada pembayaran lunas.')}</div>
    <div class="card"><div class="row between"><h2>Notifikasi</h2>${n.tak_terbaca ? '<button class="btn sm" data-act="baca">Tandai terbaca</button>' : ''}</div><ul class="list">${n.daftar.slice(0, 6).map((x) => `<li><div><b>${x.dibaca ? '' : '• '}${esc(x.judul)}</b><div class="mute">${esc(x.isi)}</div></div><span class="mute nowrap">${tgl(x.created_at)}</span></li>`).join('') || '<li class="mute">Tidak ada notifikasi.</li>'}</ul></div></div>
  <div class="cols"><div class="card"><h2>Pengumuman kos</h2><ul class="list">${d.pengumuman.map((p) => `<li><div><b>${esc(p.judul)}</b><div class="mute">${esc(p.isi)}</div></div><span class="mute nowrap">${tgl(p.tanggal)}</span></li>`).join('') || '<li class="mute">Belum ada pengumuman.</li>'}</ul></div>
    <div class="card"><h2>Informasi maintenance</h2><ul class="list">${d.maintenance.map((m) => `<li><div><b>${esc(m.jenis)}</b><div class="mute">${esc(m.deskripsi)}</div></div><span class="badge ${m.status === 'selesai' ? 'b-ok' : 'b-warn'}">${m.status === 'selesai' ? 'Selesai' : m.status === 'berlangsung' ? 'Berlangsung' : 'Direncanakan'}</span></li>`).join('') || '<li class="mute">Tidak ada pekerjaan.</li>'}</ul></div></div></div>`;
  ctx.acts.baca = async () => { await api('POST', '/api/notifikasi/baca'); ctx.render(); };
}

// ===================================================== DAFTAR TAGIHAN
export async function tagihan(el, ctx) {
  const q = { status: ctx.query.get('status') || '', periode: ctx.query.get('periode') || '' };
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  const rows = await api('GET', '/api/tenant/tagihan' + (qs ? '?' + qs : ''));
  const bl = []; let [y, m] = bulanIni().split('-').map(Number);
  for (let i = 0; i < 14; i++) { bl.push(`${y}-${String(m).padStart(2, '0')}`); if (--m < 1) { m = 12; y--; } }
  el.innerHTML = `<div class="top"><h1>Tagihan dan pembayaran</h1></div><form class="filters" id="flt"><label class="field"><span>Status</span><select name="status"><option value="">Semua</option>
    ${['belum_dibayar', 'terlambat', 'menunggu_verifikasi', 'sudah_dibayar'].map((k) => `<option value="${k}"${q.status === k ? ' selected' : ''}>${ST[k][0]}</option>`).join('')}</select></label>
    <label class="field"><span>Periode</span><select name="periode"><option value="">Semua periode</option>${bl.map((p) => `<option value="${p}"${q.periode === p ? ' selected' : ''}>${per(p)}</option>`).join('')}</select></label></form>
    <div class="card flush">${tbl(['Invoice', 'Periode', 'Jatuh tempo', '>Total', 'Status', ''], rows.map((t) => `<tr><td><b>${esc(t.nomor_invoice)}</b></td><td>${esc(per(t.periode))}</td><td>${tgl(t.jatuh_tempo)}</td><td class="num">${rp(t.total)}</td><td>${badge(t.status_tampil)}</td>
      <td class="num nowrap"><a class="btn sm${bisaBayar(t) ? ' primary' : ''}" href="#/tenant/tagihan/${t.id}">${t.status === 'sudah_dibayar' ? 'Lihat bukti pembayaran' : bisaBayar(t) ? 'Bayar sekarang' : 'Lihat invoice'}</a></td></tr>`), 'Tidak ada invoice untuk filter ini.')}</div>`;
  $('#flt', el).addEventListener('change', (e) => { const p = new URLSearchParams(); for (const [k, v] of new FormData(e.currentTarget)) if (v) p.set(k, v); location.hash = '#/tenant/tagihan' + (p.size ? '?' + p : ''); });
}

// ===================================================== DETAIL INVOICE + BAYAR
export async function invoice(el, ctx) {
  const id = ctx.parts[2];
  el.innerHTML = skeleton;
  const d = await api('GET', `/api/tenant/tagihan/${id}`), t = d.tagihan, lunas = t.status === 'sudah_dibayar', tunggu = t.status === 'menunggu_verifikasi';
  const base = `/api/tenant/tagihan/${id}/pdf`;
  el.innerHTML = `<div class="top"><div><a href="#/tenant/tagihan" class="mute">← Semua tagihan</a><h1>${lunas ? 'Bukti pembayaran' : 'Invoice'} ${esc(t.nomor_invoice)}</h1></div></div>
    <div class="aksi">${lunas ? '' : `<button class="btn primary lg" data-act="bayar"${bisaBayar(t) ? '' : ' disabled'}>${tunggu ? 'Menunggu verifikasi admin' : t.status === 'dibatalkan' ? 'Invoice dibatalkan' : 'Bayar sekarang'}</button>`}
      <button class="btn" data-act="pdf">Pratinjau PDF</button><a class="btn" href="#" data-berkas="${base}?unduh=1">Unduh PDF</a><button class="btn" data-act="cetak">${lunas ? 'Cetak bukti pembayaran' : 'Cetak invoice'}</button></div>
    <div class="mask-reveal">${invoiceSheet(d, ctx.cfg)}</div>
    ${d.riwayat.length ? `<div class="card noprint" style="margin-top:24px;max-width:820px"><h2>Riwayat status</h2><ul class="timeline">${d.riwayat.map((r) => `<li><b>${esc(ST[r.status_baru]?.[0] || r.status_baru)}</b> · ${tgl(r.waktu_perubahan)}<div class="mute">${esc(r.catatan)}</div></li>`).join('')}</ul></div>` : ''}`;
  ctx.acts.cetak = () => window.print();
  ctx.acts.pdf = () => info({ title: lunas ? 'Bukti pembayaran (PDF)' : 'Invoice (PDF)', wide: true, body: `<iframe title="Pratinjau PDF" data-src="${base}" style="width:100%;height:560px;border:1px solid var(--line);border-radius:8px"></iframe>` });

  const ket = { transfer_bank: `Transfer ke ${ctx.cfg.rekening}. Cantumkan ${t.nomor_invoice} pada berita transfer.`, qris: 'Pindai kode QRIS pengelola, lalu simpan bukti transaksi.',
    e_wallet: 'Kirim melalui e-wallet pengelola, lalu simpan bukti transaksi.', tunai: 'Serahkan uang tunai kepada admin. Admin yang mengonfirmasi pembayaran.' };
  const bayar = () => formDialog({ title: `Bayar ${rp(t.total)}`, ok: ctx.cfg.demo ? 'Kirim pembayaran (simulasi)' : 'Kirim pembayaran',
    body: `${ctx.cfg.demo ? '<p class="note" style="background:var(--warn-soft);color:var(--warn);margin:0">DEMO MODE: simulasi, tidak ada uang sungguhan yang diproses.</p>' : ''}<p class="mute">Pilih metode pembayaran. Status menjadi lunas setelah admin memverifikasi.</p>
      ${Object.keys(METODE).map((k, i) => `<label class="pay-opt"><input type="radio" name="metode" value="${k}"${i === 0 ? ' checked' : ''}><span><b>${METODE[k]}</b><small>${esc(ket[k])}</small></span></label>`).join('')}`,
    onSubmit: async (v) => {
      try { await api('POST', `/api/tenant/tagihan/${id}/bayar`, v); } catch (e) { if (e.kode === 'rating_diperlukan') { location.hash = `#/tenant/rating?inv=${id}&lanjut=bayar`; return; } throw e; }
      toast('Pembayaran terkirim dan menunggu verifikasi admin.', 'ok'); ctx.render();
    } });
  ctx.acts.bayar = () => {
    if (!t.sudah_rating) { toast('Isi rating dan saran untuk periode ini sebelum membayar.'); location.hash = `#/tenant/rating?inv=${id}&lanjut=bayar`; return; }
    bayar();
  };
  if (ctx.query.get('bayar') && bisaBayar(t) && t.sudah_rating) { history.replaceState(null, '', `#/tenant/tagihan/${id}`); setTimeout(bayar, 120); }
}

// ===================================================== RATING
const ASPEK = [['kebersihan', 'Kebersihan'], ['fasilitas', 'Fasilitas'], ['keamanan', 'Keamanan'], ['pelayanan', 'Pelayanan admin'], ['kenyamanan', 'Kenyamanan'], ['keseluruhan', 'Kepuasan keseluruhan']];
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7L12 17.6 6 20.8l1.3-6.7-5-4.6 6.8-.8z"/></svg>';
export async function rating(el, ctx) {
  const r = await api('GET', '/api/tenant/rating');
  const pre = ctx.query.get('inv'), lanjut = ctx.query.get('lanjut');
  el.innerHTML = `<div class="top"><div><h1>Rating, kritik, dan saran</h1><p class="mute">Satu evaluasi untuk setiap periode tagihan. Nilai yang Anda berikan tidak memengaruhi pembayaran.</p></div></div>
  <div class="stack-lg">${r.tertunda.length ? `<form class="card stack fokus" id="fr" style="max-width:680px">${lanjut ? '<p class="note" style="background:var(--info-soft);color:var(--info);margin:0">Isi evaluasi periode ini untuk melanjutkan ke pembayaran.</p>' : ''}
    ${fld('Periode tagihan', 'tagihan_id', { value: pre, opts: r.tertunda.map((x) => [x.id, `${per(x.periode)} (${x.nomor_invoice})`]) })}
    ${ASPEK.map(([k, t]) => `<div class="rate-row"><span id="l-${k}">${t}</span><div class="stars" role="radiogroup" aria-labelledby="l-${k}">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="${k}" id="${k}${n}" value="${n}"${n === 5 ? ' required' : ''}><label for="${k}${n}" title="${n} dari 5"><span class="sr">${n} bintang</span>${STAR}</label>`).join('')}</div></div>`).join('')}
    ${fld('Kritik', 'kritik', { area: true, req: false, hint: 'Boleh dikosongkan.' })}${fld('Saran', 'saran', { area: true, req: false, hint: 'Boleh dikosongkan.' })}<p class="err"></p>
    <div><button class="btn primary">${lanjut ? 'Kirim dan lanjut membayar' : 'Kirim evaluasi'}</button></div></form>` : '<div class="card"><p class="mute">Semua periode sudah dievaluasi. Terima kasih atas masukan Anda.</p></div>'}
  <div class="card flush"><div style="padding:24px 24px 0"><h2>Riwayat evaluasi</h2></div>${tbl(['Periode', 'Invoice', ...ASPEK.map((a) => '>' + a[1].split(' ')[0]), 'Kritik dan saran'], r.riwayat.map((x) => `<tr><td>${esc(per(x.periode))}</td><td>${esc(x.nomor_invoice)}</td>${ASPEK.map(([k]) => `<td class="num">${x[k]}</td>`).join('')}
    <td>${x.kritik ? `<div><b>Kritik:</b> ${esc(x.kritik)}</div>` : ''}${x.saran ? `<div><b>Saran:</b> ${esc(x.saran)}</div>` : ''}${!x.kritik && !x.saran ? '<span class="mute">-</span>' : ''}</td></tr>`), 'Belum ada evaluasi.')}</div></div>`;
  $('#fr', el)?.addEventListener('submit', async (e) => {
    e.preventDefault(); const er = $('.err', e.currentTarget); er.textContent = '';
    const v = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api('POST', '/api/tenant/rating', v); toast('Evaluasi terkirim. Terima kasih.', 'ok');
      location.hash = lanjut && v.tagihan_id == pre ? `#/tenant/tagihan/${v.tagihan_id}?bayar=1` : '#/tenant/rating';
      if (!(lanjut && v.tagihan_id == pre)) ctx.render();
    } catch (x) { er.textContent = x.message; }
  });
}
