// Latihan skenario video: jalankan terhadap situs statis docs/ yang disajikan lewat HTTP. Pemakaian: BASE=http://localhost:3100/kosmanage node test/e2e.cjs (sajikan folder docs lewat server statis apa pun)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3100', OUT = process.env.OUT || '/tmp/shots';
require('fs').mkdirSync(OUT, { recursive: true });
const salah = [];
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1, acceptDownloads: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => salah.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') salah.push('console: ' + m.text()); });
  p.on('response', (r) => { if (r.status() >= 500) salah.push(`HTTP ${r.status()} ${r.url()}`); });
  const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
  const login = async (role) => { await p.goto(BASE + '/'); await p.click(`.seg [data-r=${role}]`); await p.click('#isi'); await p.click('#lf .primary'); await p.waitForSelector('#view h1'); };
  const tab = async (t) => { await p.goto(`${BASE}/#/admin/kos/${t}`); await p.waitForSelector('.tabs [aria-current=page]'); await p.waitForTimeout(250); };

  await p.goto(BASE + '/'); await shot('00-login');
  await login('admin'); await p.waitForSelector('.stats'); await p.waitForTimeout(300); await shot('01-admin-dashboard');
  for (const t of ['kamar', 'penghuni', 'tagihan', 'aset', 'maintenance', 'evaluasi', 'pengumuman']) { await tab(t); await shot('02-' + t); }
  // 5. buat penghuni baru
  await tab('penghuni'); await p.click('[data-act=baru]');
  await p.fill('dialog [name=nama]', 'Budi Santoso'); await p.fill('dialog [name=telepon]', '081300000000'); await p.click('dialog button[type=submit]');
  await p.waitForSelector('dialog .secret'); const akun = await p.$$eval('dialog .secret', (e) => e.map((x) => x.textContent)); console.log('akun baru:', akun.join(' | ')); await shot('03-akun-baru'); await p.keyboard.press('Escape');
  // 6-7 aset & maintenance
  await tab('aset'); await p.click('[data-act=baru]'); await p.fill('dialog [name=kategori]', 'Perabot'); await p.fill('dialog [name=nama_aset]', 'Meja belajar'); await p.fill('dialog [name=harga_satuan]', '450000'); await p.click('dialog button[type=submit]'); await p.waitForSelector('text=Meja belajar');
  await tab('maintenance'); await p.click('[data-act=baru]'); await p.fill('dialog [name=jenis]', 'Pengecatan'); await p.fill('dialog [name=biaya]', '600000'); await p.click('dialog button[type=submit]'); await p.waitForSelector('text=Pengecatan');
  // 8-10 tagihan massal dan individu
  await tab('tagihan'); await p.click('[data-act=bulanan]'); await p.click('dialog button[type=submit]'); await p.waitForSelector('dialog .list'); await p.waitForTimeout(200); await shot('04-ringkasan-generate'); console.log('ringkasan:', (await p.textContent('dialog .isi p')).trim()); await p.keyboard.press('Escape');
  await p.waitForTimeout(300); await p.click('tr.klik >> nth=0'); await p.waitForTimeout(450); await shot('05-tagihan-terbuka');
  // 11-13 akuntansi
  await p.goto(BASE + '/#/admin/akuntansi'); await p.waitForSelector('.stats'); await p.waitForTimeout(300); await shot('06-akuntansi');
  await p.click('[data-j=arus_kas]'); await p.waitForSelector('dialog table'); await shot('07-laporan'); await p.keyboard.press('Escape');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('a:has-text("Ekspor Excel") >> nth=0')]); console.log('xlsx:', dl.suggestedFilename());
  await p.click('#keluar'); await p.waitForSelector('.login');
  // 15-23 penghuni
  await login('penghuni'); await p.waitForSelector('.stats'); await shot('08-tenant-dashboard');
  await p.goto(BASE + '/#/admin'); await p.waitForTimeout(300); console.log('tenant ke /admin ->', await p.evaluate(() => location.hash));
  await p.goto(BASE + '/#/tenant/tagihan'); await p.waitForSelector('tbody tr'); await shot('09-tenant-tagihan');
  await p.locator('tbody tr', { hasText: 'Belum dibayar' }).locator('a').first().click();
  await p.waitForSelector('.sheet'); await p.waitForTimeout(400); await shot('10-invoice-unpaid');
  await p.click('[data-act=pdf]'); await p.waitForSelector('dialog iframe'); await p.waitForTimeout(800); await shot('11-pdf-unpaid'); await p.click('dialog [data-x]');
  await p.click('[data-act=bayar]'); await p.waitForSelector('.note:has-text("rating"), h1:has-text("Rating")'); await p.waitForTimeout(300); await shot('12-alihkan-rating');
  for (const k of ['kebersihan', 'fasilitas', 'keamanan', 'pelayanan', 'kenyamanan', 'keseluruhan']) await p.click(`label[for=${k}4]`);
  await p.fill('[name=saran]', 'Tambahkan jemuran di lantai 2.'); await shot('13-rating-form'); await p.click('#fr .btn.primary');
  await p.waitForSelector('dialog .pay-opt'); await shot('14-metode'); await p.click('dialog button[type=submit]'); await p.waitForSelector('text=Menunggu verifikasi admin'); await shot('15-menunggu');
  await p.click('#keluar'); await p.waitForSelector('.login');
  await login('admin'); await p.waitForSelector('#antrian'); await shot('16-antrian');
  await p.click('#antrian [data-act=verifikasi] >> nth=0'); await p.waitForTimeout(600);
  await p.click('#keluar'); await p.waitForSelector('.login'); await login('penghuni'); await p.goto(BASE + '/#/tenant/tagihan'); await p.waitForSelector('tbody tr');
  await p.locator('tbody tr', { hasText: 'Lunas' }).locator('a').first().click(); await p.waitForSelector('.stamp'); await p.waitForTimeout(500); await shot('17-bukti-lunas');
  console.log('tombol bayar pada lunas:', await p.locator('[data-act=bayar]').count());
  await p.click('[data-act=pdf]'); await p.waitForSelector('dialog iframe'); await p.waitForTimeout(800); await shot('18-pdf-lunas');
  await p.click('dialog [data-x]'); await p.goto(BASE + '/#/tenant/profil'); await p.waitForSelector('#fp'); await shot('19-profil');
  await p.setViewportSize({ width: 390, height: 800 }); await p.goto(BASE + '/#/tenant'); await p.waitForSelector('.stats'); await p.waitForTimeout(300); await shot('20-mobile');
  console.log('galat browser:', salah.length ? salah : 'tidak ada');
  await b.close();
})().catch((e) => { console.error('GAGAL:', e.message.split('\n')[0], (e.stack.match(/e2e.cjs:(\d+)/)||[])[1]); console.log('galat browser:', salah); process.exit(1); });
