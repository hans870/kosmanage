// Mesin KosManage di browser: server/ yang sama (app.js, services.js, db.js) berjalan di sini tanpa Node.
import SQLJS from 'sql.js/dist/sql-wasm-browser.js';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { seedDemo } from '../server/seed.js';

const REKENING = 'Bank Contoh 000-000-0000 a.n. Pengelola KosManage';
const simpan = (mode, fn) => new Promise((ok, no) => {
  const r = indexedDB.open('kosmanage', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onerror = () => no(r.error);
  r.onsuccess = () => {
    const t = r.result.transaction('kv', mode), q = fn(t.objectStore('kv'));
    t.oncomplete = () => ok(q.result);
    t.onerror = () => no(t.error);
  };
});
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const pustaka = {};
const muatPustaka = (f) => (pustaka[f] ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = new URL('vendor/' + f, document.baseURI).href; s.onload = ok; s.onerror = no; document.head.append(s);
}));

export async function startEngine() {
  const SQL = await SQLJS({ locateFile: (f) => new URL('vendor/' + f, document.baseURI).href });
  let saved = null;
  try { saved = await simpan('readonly', (s) => s.get('db')); } catch {} // tanpa IndexedDB (mode privat) data hanya di memori
  globalThis.__kos = { SQL, saved, save: (b) => simpan('readwrite', (s) => s.put(b, 'db')).catch(() => {}) };
  const db = openDb(':memory:');
  if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) seedDemo(db);
  const { app, svc } = createApp({ db, demo: true, rekening: REKENING });
  svc.jalankanPengingat();
  setInterval(() => svc.jalankanPengingat(), 6 * 3600e3);

  return async (method, url, body) => {
    if (/\/pdf|format=pdf/.test(url)) await muatPustaka('pdfkit.standalone.js');
    if (/format=xlsx/.test(url)) await muatPustaka('exceljs.min.js');
    const sid = ls('kos_sid');
    const r = await app.dispatch(method, url, body, sid ? { cookie: 'sid=' + sid } : {});
    for (const c of r.cookies) { const m = /^sid=([^;]*)/.exec(c); if (m) ls('kos_sid', m[1] || null); }
    return r;
  };
}
