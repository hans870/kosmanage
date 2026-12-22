// pdfkit.standalone.js dimuat saat PDF diminta (entry.js). Stream node diganti pengiriman data ke "res" buatan.
export default function PDFDocument(opsi) {
  const d = new globalThis.PDFDocument(opsi);
  d.pipe = (res) => { d.on('data', (c) => res.write(c)); d.on('end', () => res.end()); return res; };
  return d;
}
