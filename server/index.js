import { openDb } from './db.js';
import { createApp } from './app.js';
import { seedDemo } from './seed.js';

const demo = process.env.DEMO_MODE !== '0';
const db = openDb(process.env.DB_FILE || './data/kosmanage.db');
if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  if (!demo) { console.error('Database kosong. Jalankan dengan DEMO_MODE=1 untuk data demo, atau buat admin secara manual.'); process.exit(1); }
  seedDemo(db);
}
const { app, svc } = createApp({
  db, demo, rekening: process.env.REKENING || 'Bank Contoh 000-000-0000 a.n. Pengelola KosManage',
});
svc.jalankanPengingat();
setInterval(() => svc.jalankanPengingat(), 6 * 3600e3).unref();
const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () => console.log(`KosManage berjalan di http://localhost:${port}${demo ? ' (DEMO MODE)' : ''}`));
