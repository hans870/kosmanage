import crypto from 'node:crypto';

export const TZ = process.env.KOS_TZ || 'Asia/Jakarta';
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
export const nowIso = () => new Date().toISOString();

export function addDays(d, n) {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
export function addMonths(ym, n) {
  let [y, m] = ym.split('-').map(Number);
  m += n;
  y += Math.floor((m - 1) / 12);
  m = (((m - 1) % 12) + 12) % 12 + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

export class Err extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

export function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
export function checkPw(pw, stored) {
  const [salt, h] = stored.split(':');
  const a = Buffer.from(h, 'hex');
  const b = crypto.scryptSync(String(pw), salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// 12 karakter: huruf kapital, huruf kecil, angka; tanpa karakter yang mudah tertukar (0/O, 1/l/I).
export function genPassword() {
  const U = 'ABCDEFGHJKLMNPQRSTUVWXYZ', L = 'abcdefghijkmnopqrstuvwxyz', D = '23456789';
  const pick = (s) => s[crypto.randomInt(s.length)];
  const chars = [pick(U), pick(U), pick(L), pick(L), pick(D), pick(D)];
  while (chars.length < 12) chars.push(pick(U + L + D));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function slugUsername(nama) {
  return String(nama).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');
export const tglPanjang = (d) => d
  ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d.slice(0, 10) + 'T00:00:00Z'))
  : '-';
export const periodeLabel = (p) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(p + '-01T00:00:00Z'));

// ---- validasi input di batas kepercayaan ----
export function str(v, nama, { max = 200, req = true } = {}) {
  const s = v == null ? '' : String(v).trim();
  if (!s && req) throw new Err(400, `${nama} wajib diisi.`);
  if (s.length > max) throw new Err(400, `${nama} terlalu panjang (maks ${max} karakter).`);
  return s;
}
export function int(v, nama, { min = 0, max = 1e12, req = true } = {}) {
  if ((v === '' || v == null) && !req) return 0;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Err(400, `${nama} harus berupa bilangan bulat ${min}–${max}.`);
  return n;
}
export function tgl(v, nama, { req = true } = {}) {
  if (!v && !req) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '') || isNaN(new Date(v + 'T00:00:00Z'))) throw new Err(400, `${nama} tidak valid (format YYYY-MM-DD).`);
  return v;
}
export function periode(v) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v || '')) throw new Err(400, 'Periode tidak valid (format YYYY-MM).');
  return v;
}
export function oneOf(v, list, nama) {
  if (!list.includes(v)) throw new Err(400, `${nama} tidak valid.`);
  return v;
}
