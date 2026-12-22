// Pengganti node:sqlite (DatabaseSync) di atas sql.js. Perubahan disimpan ke IndexedDB lewat globalThis.__kos.save.
export class DatabaseSync {
  constructor() {
    const { SQL, saved } = globalThis.__kos;
    this.d = saved ? new SQL.Database(saved) : new SQL.Database();
    this.timer = 0;
  }
  ubah() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const bytes = this.d.export();
      this.d.run('PRAGMA foreign_keys=ON'); // export() membuka ulang database dan mereset PRAGMA
      globalThis.__kos.save(bytes);
    }, 400);
  }
  exec(sql) { this.d.exec(sql); this.ubah(); }
  prepare(sql) {
    const d = this.d;
    const baca = (p, fn) => { const s = d.prepare(sql); try { s.bind(p); return fn(s); } finally { s.free(); } };
    return {
      get: (...p) => baca(p, (s) => (s.step() ? s.getAsObject() : undefined)),
      all: (...p) => baca(p, (s) => { const o = []; while (s.step()) o.push(s.getAsObject()); return o; }),
      run: (...p) => {
        d.run(sql, p);
        const r = { changes: d.getRowsModified(), lastInsertRowid: d.exec('SELECT last_insert_rowid()')[0].values[0][0] };
        this.ubah();
        return r;
      },
    };
  }
}
