export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const rp = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');
const dtf = (o) => new Intl.DateTimeFormat('id-ID', { ...o, timeZone: 'UTC' });
export const tgl = (d) => (d ? dtf({ day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(String(d).slice(0, 10) + 'T00:00:00Z')) : '-');
export const tglPanjang = (d) => (d ? dtf({ day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(String(d).slice(0, 10) + 'T00:00:00Z')) : '-');
export const per = (p) => dtf({ month: 'long', year: 'numeric' }).format(new Date(p + '-01T00:00:00Z'));
export const bln = (p) => dtf({ month: 'short' }).format(new Date(p + '-01T00:00:00Z'));
export const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
export const bulanIni = () => hariIni().slice(0, 7);
export const short = (n) => {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(a % 1e6 ? 1 : 0).replace('.', ',') + ' jt';
  if (a >= 1e3) return Math.round(n / 1e3) + ' rb';
  return String(n);
};

export const ST = {
  belum_dibayar: ['Belum dibayar', 'b-warn'], terlambat: ['Terlambat', 'b-bad'], menunggu_verifikasi: ['Menunggu verifikasi', 'b-info'],
  sudah_dibayar: ['Lunas', 'b-ok'], dibatalkan: ['Dibatalkan', 'b-mute'],
};
export const badge = (s) => `<span class="badge ${ST[s]?.[1] || 'b-mute'}">${esc(ST[s]?.[0] || s)}</span>`;
export const METODE = { transfer_bank: 'Transfer bank', qris: 'QRIS', e_wallet: 'E-wallet', tunai: 'Tunai melalui admin' };

// Server berjalan di browser (engine.js, dimuat saat pertama dipakai): tanpa Node dan tanpa jaringan.
let mesin;
export const engine = () => (mesin ??= import('./engine.js').then((m) => m.startEngine()));
export async function api(method, url, body) {
  const r = await (await engine())(method, url, body);
  const j = r.type.includes('json') ? JSON.parse(r.data) : null;
  if (r.status >= 400) {
    const e = new Error(j?.error || 'Terjadi kesalahan.');
    e.status = r.status; e.kode = j?.kode;
    if (r.status === 401 && !url.endsWith('/login')) document.dispatchEvent(new Event('sesi-habis'));
    throw e;
  }
  return j;
}
// PDF/Excel dibuat di browser, lalu dibuka lewat blob URL.
async function berkas(url) {
  const r = await (await engine())('GET', url);
  if (r.status >= 400) throw new Error('Berkas tidak dapat dibuat.');
  return { url: URL.createObjectURL(r.data), nama: /filename="([^"]+)"/.exec(r.headers['content-disposition'] || '')?.[1] || 'berkas' };
}
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-berkas]');
  if (!a) return;
  e.preventDefault();
  const unduh = /unduh=1|format=xlsx/.test(a.dataset.berkas), w = unduh ? null : window.open('', '_blank'); // dibuka sinkron agar tidak diblokir popup
  try {
    const f = await berkas(a.dataset.berkas);
    if (w) w.location.href = f.url;
    else Object.assign(document.createElement('a'), { href: f.url, download: f.nama }).click();
  } catch (x) { w?.close(); toast(x.message, 'bad'); }
});

export function toast(msg, kind = '') {
  const box = $('#toasts'), t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg; t.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
  box.append(t);
  setTimeout(() => t.remove(), kind === 'bad' ? 6000 : 3500);
}
export const gagal = (e) => toast(e.message, 'bad');

export async function salin(teks) {
  try { await navigator.clipboard.writeText(teks); } catch {
    const t = document.createElement('textarea'); t.value = teks; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast('Tersalin.', 'ok');
}

export const fld = (label, name, o = {}) => {
  const v = o.value ?? '', req = o.req === false ? '' : ' required';
  let inp;
  if (o.opts) inp = `<select name="${name}"${req}>${o.opts.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  else if (o.area) inp = `<textarea name="${name}" maxlength="${o.max || 1000}">${esc(v)}</textarea>`;
  else inp = `<input name="${name}" type="${o.type || 'text'}" value="${esc(v)}"${req}${o.min != null ? ` min="${o.min}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}${o.ro ? ' readonly' : ''}${o.auto ? ` autocomplete="${o.auto}"` : ''}>`;
  return `<label class="field"><span>${esc(label)}</span>${inp}${o.hint ? `<small class="hint">${esc(o.hint)}</small>` : ''}</label>`;
};

// Dialog formulir: onSubmit(obj, dlg) boleh melempar galat; dialog tertutup bila berhasil.
export function formDialog({ title, body, ok = 'Simpan', wide = false, onSubmit, onOpen, hideCancel = false, cancel = 'Batal' }) {
  const d = document.createElement('dialog');
  if (wide) d.className = 'wide';
  d.innerHTML = `<form method="dialog"><header><h2>${esc(title)}</h2></header><div class="isi">${body}<p class="err" role="alert"></p></div>
    <footer>${hideCancel ? '' : `<button type="button" class="btn" data-x>${esc(cancel)}</button>`}${ok ? `<button class="btn primary" type="submit">${esc(ok)}</button>` : ''}</footer></form>`;
  document.body.append(d);
  $$('iframe[data-src]', d).forEach(async (fr) => { // Chrome Android tidak menampilkan PDF di iframe: beri tombol
    try {
      const f = await berkas(fr.dataset.src);
      if (/Android|iPhone|iPad/i.test(navigator.userAgent)) fr.outerHTML = `<a class="btn" href="${f.url}" target="_blank" rel="noopener">Buka PDF</a>`;
      else fr.src = f.url;
    } catch {}
  });
  const f = $('form', d), er = $('.err', d);
  d.addEventListener('close', () => d.remove());
  $('[data-x]', d)?.addEventListener('click', () => d.close());
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', d);
    er.textContent = '';
    btn?.classList.add('loading');
    try {
      await onSubmit?.(Object.fromEntries(new FormData(f)), d);
      d.close();
    } catch (x) { er.textContent = x.message; } finally { btn?.classList.remove('loading'); }
  });
  d.showModal();
  onOpen?.(d);
  return d;
}

export function info({ title, body, wide = false }) {
  return formDialog({ title, body, ok: null, wide, cancel: 'Tutup', onSubmit: () => {} });
}

export async function konfirmasi(teks, ok = 'Ya, lanjutkan') {
  return new Promise((res) => {
    let hasil = false;
    const d = formDialog({ title: 'Konfirmasi', body: `<p>${esc(teks)}</p>`, ok, onSubmit: () => { hasil = true; } });
    d.addEventListener('close', () => res(hasil));
  });
}

// ----------------------- grafik SVG -----------------------
const COL = ['var(--c1)', 'var(--c3)', 'var(--c2)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];
const nice = (max) => {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max)), f = max / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};
const legend = (items) => `<div class="legend">${items.map((s, i) => `<span><i style="background:${s.color || COL[i]}"></i>${esc(s.name)}</span>`).join('')}</div>`;

export function barChart(labels, series, { label = 'Grafik batang' } = {}) {
  const W = 520, H = 220, L = 44, B = 24, T = 8, w = W - L - 8, h = H - B - T;
  const max = nice(Math.max(1, ...series.flatMap((s) => s.values)));
  const gw = w / labels.length, bw = Math.min(26, (gw - 10) / series.length);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const y = T + h - (h * i) / 4;
    g += `<line class="grid" x1="${L}" x2="${W - 8}" y1="${y}" y2="${y}"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${short((max * i) / 4)}</text>`;
  }
  labels.forEach((lb, i) => {
    const x0 = L + gw * i + (gw - bw * series.length) / 2;
    series.forEach((s, j) => {
      const v = s.values[i], bh = (h * v) / max;
      g += `<rect x="${x0 + bw * j}" y="${T + h - bh}" width="${bw - 2}" height="${Math.max(bh, 0)}" rx="3" fill="${s.color || COL[j]}"><title>${esc(s.name)}, ${esc(lb)}: ${esc(s.fmt ? s.fmt(v) : rp(v))}</title></rect>`;
    });
    g += `<text x="${L + gw * i + gw / 2}" y="${H - 6}" text-anchor="middle">${esc(lb)}</text>`;
  });
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}</svg>${series.length > 1 || series[0].name ? legend(series) : ''}</div>`;
}

export function lineChart(labels, values, { label = 'Grafik garis', name = '' } = {}) {
  const W = 520, H = 220, L = 44, B = 24, T = 10, w = W - L - 12, h = H - B - T;
  const lo = Math.min(0, ...values), hi = Math.max(1, ...values), span = nice(hi - lo) || 1;
  const top = lo + span, y = (v) => T + h - (h * (v - lo)) / (top - lo), x = (i) => L + (labels.length === 1 ? w / 2 : (w * i) / (labels.length - 1));
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((top - lo) * i) / 4, yy = y(v);
    g += `<line class="grid" x1="${L}" x2="${W - 12}" y1="${yy}" y2="${yy}"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end">${short(v)}</text>`;
  }
  g += `<polyline fill="none" stroke="var(--c1)" stroke-width="2.5" stroke-linejoin="round" points="${values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
  values.forEach((v, i) => { g += `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="var(--surface)" stroke="var(--c1)" stroke-width="2"><title>${esc(labels[i])}: ${rp(v)}</title></circle><text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(labels[i])}</text>`; });
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}</svg>${name ? legend([{ name, color: 'var(--c1)' }]) : ''}</div>`;
}

export function donut(items, { fmt = rp, label = 'Diagram lingkaran' } = {}) {
  const tot = items.reduce((a, i) => a + i.value, 0);
  if (!tot) return '<p class="empty">Belum ada data.</p>';
  const R = 54, C = 2 * Math.PI * R;
  let off = 0, arcs = '';
  items.forEach((it, i) => {
    const len = (C * it.value) / tot;
    arcs += `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${it.color || COL[i % COL.length]}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${esc(it.label)}: ${esc(fmt(it.value))}</title></circle>`;
    off += len;
  });
  return `<div class="donut-wrap"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(label)}">${arcs}</svg><ul>${items.map((it, i) =>
    `<li><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px;background:${it.color || COL[i % COL.length]}"></i>${esc(it.label)}</span><b>${esc(fmt(it.value))}</b></li>`).join('')}</ul></div>`;
}

// ----------------------- invoice (dua desain) -----------------------
const CEK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>';
export function invoiceSheet(d, cfg) {
  const t = d.tagihan, lunas = t.status === 'sudah_dibayar', telat = t.status_tampil === 'terlambat', tunggu = t.status === 'menunggu_verifikasi', b = d.pembayaran_aktif;
  const cls = lunas ? 'paid' : telat ? 'late' : 'unpaid';
  const label = lunas ? 'LUNAS' : tunggu ? 'MENUNGGU VERIFIKASI' : telat ? 'TERLAMBAT' : 'BELUM DIBAYAR';
  return `<article class="sheet ${cls}" aria-label="${lunas ? 'Bukti pembayaran' : 'Invoice'} ${esc(t.nomor_invoice)}">
    ${cfg.demo ? '<div class="watermark" aria-hidden="true">DEMO</div>' : ''}
    <div class="kop"><div><div class="logo">${esc(cfg.nama)}</div><div class="mute">Sistem Manajemen dan Akuntansi Kos</div></div>
      <div><div class="jd">${lunas ? 'BUKTI PEMBAYARAN' : 'INVOICE'}</div><div class="right"><span class="stlabel">${label}</span></div></div></div>
    <dl class="meta">
      <div><dt>Nomor invoice</dt><dd>${esc(t.nomor_invoice)}</dd></div><div><dt>Periode tagihan</dt><dd>${esc(per(t.periode))}</dd></div>
      <div><dt>Tanggal terbit</dt><dd>${tglPanjang(t.tgl_terbit)}</dd></div><div><dt>Jatuh tempo</dt><dd>${tglPanjang(t.jatuh_tempo)}</dd></div>
      <div><dt>Ditagihkan kepada</dt><dd>${esc(t.nama_penghuni)}</dd></div><div><dt>Kamar</dt><dd>${esc(t.kode_kamar)}</dd></div></dl>
    <table><thead><tr><th>Deskripsi</th><th class="num">Jumlah</th></tr></thead><tbody>${d.detail.map((r) =>
      `<tr><td>${esc(r.deskripsi)}</td><td class="num">${r.jumlah < 0 ? '-' : ''}${rp(Math.abs(r.jumlah))}</td></tr>`).join('')}</tbody></table>
    <div class="total"><span class="mute">${lunas ? 'Total pembayaran' : 'Total yang harus dibayar'}</span><b>${rp(t.total)}</b></div>
    ${lunas && b ? `<dl class="paidbox"><div><dt>Tanggal pembayaran</dt><dd>${tglPanjang(b.tanggal_pembayaran)}</dd></div><div><dt>Metode pembayaran</dt><dd>${esc(METODE[b.metode] || b.metode)}</dd></div>
      <div><dt>ID transaksi</dt><dd>${esc(b.nomor_transaksi)}</dd></div><div><dt>Nomor referensi</dt><dd>${esc(b.nomor_referensi)}</dd></div></dl>
      <div class="stamp" role="img" aria-label="Stempel lunas">${CEK}LUNAS</div>
      <p class="note">Pembayaran telah berhasil diterima. Terima kasih.</p>`
    : `${tunggu && b ? `<dl class="paidbox"><div><dt>ID transaksi</dt><dd>${esc(b.nomor_transaksi)}</dd></div><div><dt>Metode</dt><dd>${esc(METODE[b.metode] || b.metode)}</dd></div></dl>
        <p class="note" style="background:var(--info-soft);color:var(--info)">Pembayaran sedang diverifikasi admin. Status berubah menjadi lunas setelah dikonfirmasi.</p>` : ''}
      <h3 style="margin-top:24px">Petunjuk pembayaran</h3>
      <p class="mute" style="margin-top:4px">Metode: transfer bank, QRIS, e-wallet, atau tunai melalui admin.<br>Rekening: ${esc(cfg.rekening)}<br>Cantumkan nomor invoice ${esc(t.nomor_invoice)} pada berita transfer.</p>
      <p class="note">Pembayaran belum diterima.</p>`}
  </article>`;
}

export const initial = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
export const avatar = (u, big) => `<span class="avatar${big ? ' big' : ''}">${u.foto ? `<img src="${esc(u.foto)}" alt="">` : esc(initial(u.nama))}</span>`;

export const skeleton = '<div class="stack"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
export const bintang = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
