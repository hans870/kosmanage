import { $, $$, esc, api, toast, gagal, avatar, skeleton, invoiceSheet, konfirmasi } from './core.js';
import * as A from './admin.js';
import * as T from './tenant.js';

let cfg, me, ctx = null, token = 0;
const root = $('#root');

async function boot() {
  cfg = await api('GET', '/api/config');
  try { me = await api('GET', '/api/me'); } catch { me = null; }
  tampil();
}
document.addEventListener('sesi-habis', () => { if (me) { me = null; toast('Sesi berakhir. Silakan login kembali.', 'bad'); tampil(); } });
addEventListener('hashchange', () => { if (me) rute(); });

function tampil() {
  if (!me) { location.hash = ''; return login(); }
  const adm = me.role === 'admin';
  const nav = adm ? [['/admin', 'Dashboard'], ['/admin/kos', 'Manajemen kos'], ['/admin/akuntansi', 'Akuntansi'], ['/admin/profil', 'Profil']]
    : [['/tenant', 'Dashboard'], ['/tenant/tagihan', 'Tagihan'], ['/tenant/rating', 'Rating dan saran'], ['/tenant/profil', 'Profil']];
  root.innerHTML = `${cfg.demo ? `<div class="demo-bar"><span><b>DEMO MODE</b> · data contoh, pembayaran tidak memproses uang sungguhan</span>${adm ? '<button class="btn sm" id="reset">Reset data demo</button>' : ''}</div>` : ''}
    <div class="app"><aside class="side" id="side"><div class="brand">${esc(cfg.nama)}<small>${adm ? 'Administrator' : 'Penghuni'}</small></div>
      <nav class="nav" aria-label="Menu utama">${nav.map(([h, t]) => `<a href="#${h}" data-h="${h}">${t}</a>`).join('')}</nav>
      <div class="bawah"><div class="who">${avatar(me)}<div style="min-width:0"><div style="font-weight:500;overflow:hidden;text-overflow:ellipsis">${esc(me.nama)}</div><div class="hint">${esc(me.username)}</div></div></div>
      <button class="btn" id="keluar">Keluar</button></div></aside>
      <div><div class="main"><button class="btn menubtn" id="menu" aria-label="Buka menu" style="margin-bottom:16px">Menu</button><main id="view" tabindex="-1"></main></div></div></div>`;
  $('#keluar').addEventListener('click', keluar);
  $('#menu').addEventListener('click', () => $('#side').classList.toggle('buka'));
  $('#reset')?.addEventListener('click', async () => {
    if (!(await konfirmasi('Reset data demo? Semua perubahan akan dikembalikan ke data awal.', 'Reset data demo'))) return;
    try { await api('POST', '/api/admin/demo/reset'); toast('Data demo dikembalikan.', 'ok'); me = await api('GET', '/api/me'); rute(); } catch (e) { gagal(e); }
  });
  $('#view').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !ctx) return;
    const fn = ctx.acts[b.dataset.act] || (b.dataset.act === 'keluar' ? keluar : null);
    if (fn) Promise.resolve(fn(b, e)).catch(gagal);
  });
  rute();
}

async function keluar() { try { await api('POST', '/api/logout'); } catch {} me = null; tampil(); }

async function rute() {
  const [path, qs] = location.hash.slice(1).split('?');
  const parts = path.split('/').filter(Boolean), role = me.role === 'admin' ? 'admin' : 'tenant';
  if (parts[0] !== role) { location.hash = '#/' + role; return; } // penghuni tidak bisa membuka halaman admin lewat URL
  const my = ++token;
  const view = $('#view');
  $$('.nav a').forEach((a) => { const h = a.dataset.h, on = h === '/' + role ? parts.length === 1 : path.startsWith(h); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#side')?.classList.remove('buka');
  const el = document.createElement('div'); el.className = 'fade-in';
  view.replaceChildren(el);
  ctx = { cfg, me, parts, query: new URLSearchParams(qs || ''), acts: {}, render: rute, refreshMe: async () => { me = await api('GET', '/api/me'); } };
  const c = ctx;
  try {
    const sec = parts[1] || '';
    const f = role === 'admin'
      ? { '': A.dashboard, kos: A.kos, akuntansi: A.akuntansi, profil: A.profil }[sec]
      : { '': T.dashboard, tagihan: parts[2] ? T.invoice : T.tagihan, rating: T.rating, profil: A.profil }[sec];
    if (!f) { location.hash = '#/' + role; return; }
    await f(el, c);
    if (my === token) { document.title = `${$('h1', el)?.textContent || 'KosManage'} · ${cfg.nama}`; }
  } catch (e) {
    if (my === token && e.status !== 401) el.innerHTML = `<div class="card"><h2>Halaman tidak dapat dimuat</h2><p class="mute">${esc(e.message)}</p></div>`;
  }
}

// ----------------------------------------------------------- login
function login() {
  let role = 'penghuni';
  const demo = cfg.demo ? cfg.akun_demo : null;
  const contoh = {
    tagihan: { nomor_invoice: 'INV-202601-0001', nama_penghuni: 'Contoh Penghuni', kode_kamar: 'A-01', periode: '2026-01', tgl_terbit: '2026-01-01', jatuh_tempo: '2026-01-10', total: 1500000, status: 'sudah_dibayar', status_tampil: 'sudah_dibayar' },
    detail: [{ deskripsi: 'Sewa kamar periode Januari 2026', jumlah: 1500000 }],
    pembayaran_aktif: { tanggal_pembayaran: '2026-01-03', metode: 'transfer_bank', nomor_transaksi: 'TRX-20260103-000000', nomor_referensi: 'REF-0000000000' },
  };
  const draw = () => {
    root.innerHTML = `<div class="login"><div class="kiri">${cfg.demo ? '<p class="mute" style="margin-bottom:8px">DEMO MODE</p>' : ''}<h1 style="font-size:28px">${esc(cfg.nama)}</h1><p class="mute" style="margin:4px 0 32px">Sistem Manajemen dan Akuntansi Kos Terintegrasi</p>
      <div class="seg" role="group" aria-label="Masuk sebagai"><button type="button" data-r="penghuni" aria-pressed="${role === 'penghuni'}">Penghuni</button><button type="button" data-r="admin" aria-pressed="${role === 'admin'}">Admin</button></div>
      <form id="lf" class="stack" style="margin-top:24px" novalidate><label class="field"><span>Username</span><input name="username" autocomplete="username" required autofocus></label>
        <label class="field"><span>Password</span><div class="pw"><input name="password" type="password" autocomplete="current-password" required><button type="button" class="btn sm quiet" id="lihat" aria-pressed="false">Tampilkan</button></div></label>
        <p class="err" id="le" role="alert"></p><button class="btn primary lg" style="width:100%">Masuk sebagai ${role === 'admin' ? 'admin' : 'penghuni'}</button></form>
      <p class="hint" style="margin-top:16px">Lupa password? Minta admin kos membuat password baru dari menu Manajemen kos, tab Penghuni.</p>
      ${demo ? `<div class="demo-box" style="margin-top:24px"><b>Akun demo ${role === 'admin' ? 'admin' : 'penghuni'}</b><div style="margin:8px 0"><code>${esc(demo[role].username)}</code><br><code>${esc(demo[role].password)}</code></div><button type="button" class="btn sm" id="isi">Isi otomatis</button></div>` : ''}</div>
      <div class="kanan"><p class="mute">Contoh tampilan bukti pembayaran</p><div class="sample" aria-hidden="true">${invoiceSheet(contoh, { ...cfg, demo: false })}</div></div></div>`;
    $$('.seg button').forEach((b) => b.addEventListener('click', () => { role = b.dataset.r; draw(); }));
    $('#lihat').addEventListener('click', (e) => { const i = $('[name=password]'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; e.currentTarget.textContent = on ? 'Sembunyikan' : 'Tampilkan'; e.currentTarget.setAttribute('aria-pressed', on); });
    $('#isi')?.addEventListener('click', () => { $('[name=username]').value = demo[role].username; $('[name=password]').value = demo[role].password; });
    $('#lf').addEventListener('submit', async (e) => {
      e.preventDefault(); const er = $('#le'), btn = $('#lf .primary'); er.textContent = '';
      const v = Object.fromEntries(new FormData(e.currentTarget));
      if (!v.username.trim() || !v.password) { er.textContent = 'Username dan password wajib diisi.'; return; }
      btn.classList.add('loading');
      try { await api('POST', '/api/login', { ...v, role }); me = await api('GET', '/api/me'); location.hash = '#/' + (me.role === 'admin' ? 'admin' : 'tenant'); tampil(); }
      catch (x) { er.textContent = x.message; btn.classList.remove('loading'); }
    });
  };
  draw();
}

boot();
