// Pengganti node:crypto untuk browser. Data hanya ada di browser pemakai, jadi scrypt dibuat ringan (N=4096) agar seed cepat di Android.
import { Buffer } from 'buffer';
import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';

const acak = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export default {
  randomBytes: (n) => Buffer.from(acak(n)),
  randomInt(a, b) {
    const [lo, n] = b === undefined ? [0, a] : [a, b - a], x = new Uint32Array(1), batas = 2 ** 32 - (2 ** 32 % n);
    do globalThis.crypto.getRandomValues(x); while (x[0] >= batas);
    return lo + (x[0] % n);
  },
  scryptSync: (pw, salt, len) => Buffer.from(scrypt(String(pw), String(salt), { N: 4096, r: 8, p: 1, dkLen: len })),
  timingSafeEqual(a, b) { let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; },
  createHash: () => ({ s: '', update(s) { this.s = s; return this; }, digest: function () { return Buffer.from(sha256(new TextEncoder().encode(this.s))).toString('hex'); } }),
};
