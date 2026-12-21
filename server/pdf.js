import PDFDocument from 'pdfkit';
import { rupiah, tglPanjang, periodeLabel } from './util.js';

const C = { ink: '#1c2321', mute: '#5d6b67', line: '#d9ddd8', accent: '#1d5c63', paid: '#17803d', unpaid: '#c2570c', late: '#b42318' };
const METODE = { transfer_bank: 'Transfer bank', qris: 'QRIS', e_wallet: 'E-wallet', tunai: 'Tunai melalui admin' };
export const namaMetode = (m) => METODE[m] || m || '-';

function awal(res, judul) {
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: judul, Author: 'KosManage' } });
  doc.pipe(res);
  return doc;
}

// Satu kerangka untuk dua desain: UNPAID (oranye/merah) dan PAID (hijau).
export function invoicePdf(res, d, { demo, rekening, namaKos }) {
  const t = d.tagihan, lunas = t.status === 'sudah_dibayar';
  const telat = t.status_tampil === 'terlambat';
  const judul = lunas ? 'BUKTI PEMBAYARAN' : 'INVOICE';
  const warna = lunas ? C.paid : telat ? C.late : C.unpaid;
  const label = lunas ? 'LUNAS' : t.status === 'menunggu_verifikasi' ? 'MENUNGGU VERIFIKASI' : telat ? 'TERLAMBAT' : 'BELUM DIBAYAR';
  const doc = awal(res, `${judul} ${t.nomor_invoice}`);
  const L = 48, R = 547, W = R - L;

  doc.font('Helvetica-Bold').fontSize(18).fillColor(C.accent).text(namaKos, L, 48);
  doc.font('Helvetica').fontSize(9).fillColor(C.mute).text('Sistem Manajemen dan Akuntansi Kos', L, 70);
  doc.font('Helvetica').fontSize(20).fillColor(C.ink).text(judul, L, 48, { width: W, align: 'right' });
  const lw = doc.font('Helvetica-Bold').fontSize(9).widthOfString(label) + 20;
  doc.roundedRect(R - lw, 78, lw, 20, 4).fillAndStroke('#ffffff', warna);
  doc.fillColor(warna).text(label, R - lw, 84, { width: lw, align: 'center' });
  doc.moveTo(L, 112).lineTo(R, 112).lineWidth(0.5).strokeColor(C.line).stroke();

  const kv = (x, y, k, v, w = 220) => {
    doc.font('Helvetica').fontSize(8).fillColor(C.mute).text(k, x, y, { width: w });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(C.ink).text(v || '-', x, y + 11, { width: w });
  };
  kv(L, 126, 'Nomor invoice', t.nomor_invoice);
  kv(L, 160, 'Periode tagihan', periodeLabel(t.periode));
  kv(L + 260, 126, 'Tanggal terbit', tglPanjang(t.tgl_terbit));
  kv(L + 260, 160, 'Jatuh tempo', tglPanjang(t.jatuh_tempo));
  doc.moveTo(L, 198).lineTo(R, 198).stroke();
  kv(L, 212, 'Ditagihkan kepada', t.nama_penghuni);
  kv(L + 260, 212, 'Kamar', t.kode_kamar);

  // Rincian biaya
  let y = 262;
  doc.rect(L, y, W, 22).fill('#eef1ee');
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.mute).text('Deskripsi', L + 8, y + 7).text('Jumlah', L, y + 7, { width: W - 8, align: 'right' });
  y += 22;
  for (const r of d.detail) {
    doc.font('Helvetica').fontSize(10).fillColor(C.ink).text(r.deskripsi, L + 8, y + 8, { width: W - 140 });
    doc.text((r.jumlah < 0 ? '-' : '') + rupiah(Math.abs(r.jumlah)), L, y + 8, { width: W - 8, align: 'right' });
    y += 28;
    doc.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor(C.line).stroke();
  }
  y += 14;
  doc.font('Helvetica').fontSize(10).fillColor(C.mute).text(lunas ? 'Total pembayaran' : 'Total yang harus dibayar', L + 8, y + 4);
  doc.font('Helvetica-Bold').fontSize(18).fillColor(C.ink).text(rupiah(t.total), L, y, { width: W - 8, align: 'right' });
  y += 50;

  const b = d.pembayaran_aktif;
  if (lunas && b) {
    doc.roundedRect(L, y, W, 96, 8).lineWidth(0.5).strokeColor(C.line).stroke();
    kv(L + 16, y + 14, 'Tanggal pembayaran', tglPanjang(b.tanggal_pembayaran), 200);
    kv(L + 16, y + 50, 'Metode pembayaran', namaMetode(b.metode), 200);
    kv(L + 250, y + 14, 'ID transaksi', b.nomor_transaksi, 240);
    kv(L + 250, y + 50, 'Nomor referensi', b.nomor_referensi, 240);
    // Stempel LUNAS dengan tanda centang yang digambar sendiri.
    doc.save();
    doc.rotate(-10, { origin: [R - 90, y + 150] });
    doc.roundedRect(R - 160, y + 120, 140, 56, 6).lineWidth(2.5).strokeColor(C.paid).stroke();
    doc.lineWidth(3).moveTo(R - 148, y + 148).lineTo(R - 138, y + 158).lineTo(R - 120, y + 136).stroke();
    doc.font('Helvetica-Bold').fontSize(22).fillColor(C.paid).text('LUNAS', R - 112, y + 135);
    doc.restore();
    doc.font('Helvetica').fontSize(10).fillColor(C.ink).text('Pembayaran telah berhasil diterima. Terima kasih.', L, y + 116, { width: 260 });
  } else {
    if (t.status === 'menunggu_verifikasi' && b) {
      doc.roundedRect(L, y, W, 64, 8).lineWidth(0.5).strokeColor(C.line).stroke();
      kv(L + 16, y + 12, 'ID transaksi', b.nomor_transaksi, 220);
      kv(L + 250, y + 12, 'Metode', namaMetode(b.metode), 240);
      doc.font('Helvetica').fontSize(9).fillColor(C.mute).text('Pembayaran sedang diverifikasi admin. Status berubah menjadi lunas setelah dikonfirmasi.', L + 16, y + 46, { width: W - 32 });
      y += 80;
    }
    doc.font('Helvetica-Bold').fontSize(10).fillColor(C.ink).text('Petunjuk pembayaran', L, y);
    doc.font('Helvetica').fontSize(9).fillColor(C.mute).text(
      `Metode: transfer bank, QRIS, e-wallet, atau tunai melalui admin.\nRekening: ${rekening}\nCantumkan nomor invoice ${t.nomor_invoice} pada berita transfer. Pembayaran dilakukan melalui halaman Tagihan di akun penghuni.`,
      L, y + 16, { width: W });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(warna).text('Pembayaran belum diterima.', L, y + 70);
  }

  doc.font('Helvetica').fontSize(8).fillColor(C.mute).text(
    `Dokumen dibuat otomatis oleh ${namaKos}.${demo ? ' DEMO: bukan transaksi nyata.' : ''}`, L, 780, { width: W, align: 'center' });
  if (demo) {
    doc.save().rotate(-30, { origin: [300, 480] }).font('Helvetica-Bold').fontSize(90).fillColor('#000000').fillOpacity(0.05)
      .text('DEMO', 150, 430).restore();
  }
  doc.end();
}

// PDF tabel sederhana untuk laporan.
export function tabelPdf(res, { judul, sub, kolom, baris, demo }) {
  const doc = awal(res, judul);
  const L = 40, W = 515;
  const total = kolom.reduce((a, k) => a + k.w, 0);
  const lebar = kolom.map((k) => (k.w / total) * W);
  const kepala = () => {
    doc.font('Helvetica-Bold').fontSize(14).fillColor(C.accent).text(judul, L, 40);
    doc.font('Helvetica').fontSize(9).fillColor(C.mute).text(`${sub}${demo ? '  |  DEMO' : ''}`, L, 60);
    return 84;
  };
  const th = (y) => {
    doc.rect(L, y, W, 20).fill('#eef1ee');
    let x = L;
    kolom.forEach((k, i) => {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(C.mute).text(k.label, x + 4, y + 6, { width: lebar[i] - 8, align: k.right ? 'right' : 'left' });
      x += lebar[i];
    });
    return y + 20;
  };
  let y = th(kepala());
  for (const row of baris) {
    if (y > 780) { doc.addPage(); y = th(kepala()); }
    let x = L, tinggi = 18;
    doc.font('Helvetica').fontSize(8);
    row.forEach((c, i) => { tinggi = Math.max(tinggi, doc.heightOfString(String(c), { width: lebar[i] - 8 }) + 8); });
    row.forEach((c, i) => {
      doc.fillColor(C.ink).text(String(c), x + 4, y + 5, { width: lebar[i] - 8, align: kolom[i].right ? 'right' : 'left' });
      x += lebar[i];
    });
    y += tinggi;
    doc.moveTo(L, y).lineTo(L + W, y).lineWidth(0.4).strokeColor(C.line).stroke();
  }
  if (!baris.length) doc.font('Helvetica').fontSize(9).fillColor(C.mute).text('Tidak ada data pada periode ini.', L, y + 10);
  doc.end();
}
