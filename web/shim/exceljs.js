// ExcelJS (~1 MB) dimuat hanya saat ekspor Excel diminta: lihat muatPustaka() di entry.js.
export default new Proxy({}, { get: (_, k) => globalThis.ExcelJS[k] });
