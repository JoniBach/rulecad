// Hashes in a browser, where '#crypto' leads (package.json "imports"; Node's own node:crypto everywhere else). The core
// names what it builds and keeps by hashes worked out at once, in the middle of other work, where the browser's own
// (crypto.subtle) only answers later: so SHA-256 and SHA-1, and HMAC-SHA-256, are worked out here, as plain arithmetic
// on bytes, with the same answers as Node's (test/browser-stand-ins.test.mjs holds them to it). Random bytes come from the
// browser's own crypto.getRandomValues.
import { Bytes } from './bytes.mjs';

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));
const rotl = (x, n) => (x << n) | (x >>> (32 - n));

// One 64-byte block of SHA-256 into the state h
function block256(h, w, bytes, at) {
  for (let i = 0; i < 16; i++)
    w[i] =
      (bytes[at + 4 * i] << 24) | (bytes[at + 4 * i + 1] << 16) | (bytes[at + 4 * i + 2] << 8) | bytes[at + 4 * i + 3];
  for (let i = 16; i < 64; i++) {
    const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3),
      s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
    w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
  }
  let [a, b, c, d, e, f, g, k] = h;
  for (let i = 0; i < 64; i++) {
    const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0,
      t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    k = g;
    g = f;
    f = e;
    e = (d + t1) | 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) | 0;
  }
  h[0] += a;
  h[1] += b;
  h[2] += c;
  h[3] += d;
  h[4] += e;
  h[5] += f;
  h[6] += g;
  h[7] += k;
}

// One 64-byte block of SHA-1 into the state h
function block1(h, w, bytes, at) {
  for (let i = 0; i < 16; i++)
    w[i] =
      (bytes[at + 4 * i] << 24) | (bytes[at + 4 * i + 1] << 16) | (bytes[at + 4 * i + 2] << 8) | bytes[at + 4 * i + 3];
  for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
  let [a, b, c, d, e] = h;
  for (let i = 0; i < 80; i++) {
    const [f, k] =
      i < 20
        ? [(b & c) | (~b & d), 0x5a827999]
        : i < 40
          ? [b ^ c ^ d, 0x6ed9eba1]
          : i < 60
            ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
            : [b ^ c ^ d, 0xca62c1d6];
    const t = (rotl(a, 5) + f + e + k + w[i]) | 0;
    e = d;
    d = c;
    c = rotl(b, 30);
    b = a;
    a = t;
  }
  h[0] += a;
  h[1] += b;
  h[2] += c;
  h[3] += d;
  h[4] += e;
}

const ALGORITHMS = {
  sha256: {
    start: () =>
      new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]),
    block: block256,
    words: 64,
  },
  sha1: {
    start: () => new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]),
    block: block1,
    words: 80,
  },
};

const toBytes = (data, encoding) =>
  typeof data === 'string'
    ? Bytes.from(data, encoding || 'utf8')
    : data instanceof Uint8Array
      ? data
      : new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength);

class Hash {
  constructor(name) {
    const a = ALGORITHMS[String(name).toLowerCase().replace('-', '')];
    if (!a) throw new Error(`Digest method not supported: ${name} (in a browser: sha256 and sha1)`);
    this.a = a;
    this.h = a.start();
    this.w = new Int32Array(a.words);
    this.rest = new Uint8Array(64);
    this.held = 0;
    this.length = 0;
  }
  update(data, encoding) {
    const b = toBytes(data, encoding);
    this.length += b.length;
    let i = 0;
    if (this.held) {
      const take = Math.min(64 - this.held, b.length);
      this.rest.set(b.subarray(0, take), this.held);
      this.held += take;
      i = take;
      if (this.held < 64) return this;
      this.a.block(this.h, this.w, this.rest, 0);
      this.held = 0;
    }
    for (; i + 64 <= b.length; i += 64) this.a.block(this.h, this.w, b, i);
    this.rest.set(b.subarray(i), 0);
    this.held = b.length - i;
    return this;
  }
  digest(encoding) {
    const bits = this.length * 8,
      pad = new Uint8Array(((this.held + 8) >> 6) * 64 + 64 - this.held);
    pad[0] = 0x80;
    const n = pad.length;
    for (let i = 0; i < 8; i++) pad[n - 1 - i] = Math.floor(bits / 2 ** (8 * i)) & 0xff;
    this.update(pad);
    const out = new Bytes(this.h.length * 4);
    this.h.forEach((x, i) => {
      out[4 * i] = x >>> 24;
      out[4 * i + 1] = (x >>> 16) & 0xff;
      out[4 * i + 2] = (x >>> 8) & 0xff;
      out[4 * i + 3] = x & 0xff;
    });
    return encoding ? out.toString(encoding) : out;
  }
}

/** A hash, as Node's createHash: update(text or bytes) as often as wanted, then digest('hex'), or digest() for bytes. */
export const createHash = (name) => new Hash(name);

/** An HMAC, as Node's createHmac: SHA-256 (or SHA-1) keyed with `key`. */
export function createHmac(name, key) {
  let k = toBytes(key);
  if (k.length > 64) k = createHash(name).update(k).digest();
  const pad = (x) => {
    const p = new Uint8Array(64).fill(x);
    k.forEach((v, i) => (p[i] ^= v));
    return p;
  };
  const inner = createHash(name).update(pad(0x36));
  return {
    update(data, encoding) {
      inner.update(data, encoding);
      return this;
    },
    digest: (encoding) => createHash(name).update(pad(0x5c)).update(inner.digest()).digest(encoding),
  };
}

/** `n` random bytes, from the browser's own crypto. @param {number} n */
export function randomBytes(n) {
  const out = new Bytes(n);
  for (let i = 0; i < n; i += 65536) globalThis.crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out;
}

/** A random UUID, the browser's own. */
export const randomUUID = () => globalThis.crypto.randomUUID();

/** Whether two byte strings are the same, looking at every byte whatever the first difference. */
export function timingSafeEqual(a, b) {
  if (a.byteLength !== b.byteLength) throw new RangeError('Input buffers must have the same byte length');
  const x = toBytes(a),
    y = toBytes(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export default { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual };
