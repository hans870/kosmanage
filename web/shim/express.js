// Mini pengganti express: hanya yang dipakai server/app.js (use, get/post/put/delete, Router, middleware galat).
function jalankan(tumpukan, req, res, keluar) {
  let i = 0;
  const lanjut = (err) => {
    const l = tumpukan[i++];
    if (!l) return keluar(err);
    const galat = l.f.length === 4;
    if (!err === galat) return lanjut(err);
    const asal = req.path;
    if (l.rute) {
      const m = l.rute.re.exec(req.path);
      if (l.m !== req.method || !m) return lanjut(err);
      req.params = Object.fromEntries(l.rute.kunci.map((k, j) => [k, decodeURIComponent(m[j + 1])]));
    } else if (l.p) {
      if (!(req.path === l.p || req.path.startsWith(l.p + '/'))) return lanjut(err);
      req.path = req.path.slice(l.p.length) || '/';
    }
    const selesai = (e) => { req.path = asal; lanjut(e); };
    try { (galat ? l.f(err, req, res, selesai) : l.f(req, res, selesai))?.catch?.(selesai); } catch (e) { selesai(e); }
  };
  lanjut();
}

function Router() {
  const t = [];
  const r = (req, res, keluar) => jalankan(t, req, res, keluar);
  r.use = (a, b) => { t.push(typeof a === 'string' ? { p: a, f: b } : { p: '', f: a }); return r; };
  for (const m of ['get', 'post', 'put', 'delete']) r[m] = (p, ...fs) => {
    const kunci = [], re = new RegExp('^' + p.replace(/:(\w+)/g, (_, k) => (kunci.push(k), '([^/]+)')) + '/?$');
    for (const f of fs) t.push({ m: m.toUpperCase(), rute: { re, kunci }, f });
    return r;
  };
  r.t = t;
  return r;
}

export default function express() {
  const app = Router();
  app.disable = app.set = () => {};
  // Kirim satu permintaan ke aplikasi; hasil: { status, type, headers, cookies, data(string JSON atau Blob) }.
  app.dispatch = (method, url, body, headers = {}) => new Promise((ok) => {
    const u = new URL(url, 'http://lokal');
    const req = { method, path: u.pathname, query: Object.fromEntries(u.searchParams), body, headers, ip: '127.0.0.1', params: {}, is: () => true };
    const h = {}, cookies = [], chunks = [];
    const selesai = (data) => {
      const type = h['content-type'] || '';
      ok({ status: res.statusCode, type, headers: h, cookies, data: typeof data === 'string' ? data : new Blob([data], { type }) });
    };
    const res = {
      statusCode: 200,
      status(c) { this.statusCode = c; return this; },
      set(k, v) { if (typeof k === 'object') for (const x in k) h[x.toLowerCase()] = k[x]; else h[k.toLowerCase()] = v; return this; },
      append(k, v) { if (k.toLowerCase() === 'set-cookie') cookies.push(v); return this; },
      json(o) { h['content-type'] = 'application/json'; selesai(JSON.stringify(o)); },
      send(b) { selesai(b); },
      write(c) { chunks.push(c); },
      end() { selesai(new Blob(chunks)); },
    };
    jalankan(app.t, req, res, (err) => res.status(err?.status || 404).json({ error: err?.message || 'Tidak ditemukan.' }));
  });
  return app;
}
express.Router = Router;
express.json = express.static = () => (req, res, next) => next();
