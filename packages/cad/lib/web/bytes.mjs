// Bytes in a browser: a Uint8Array that reads and writes itself as text the way Node's Buffer does for the encodings
// the core uses (utf8, hex, base64, latin1). What the browser's hashes (crypto.mjs) give back, so that a digest() reads
// as Node's does: digest().toString('hex').

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

export class Bytes extends Uint8Array {
  /**
   * Bytes from text in an encoding (utf8 unless said), or from bytes.
   * @param {string | ArrayLike<number>} data @param {string} [encoding] @returns {Bytes}
   */
  static from(data, encoding = 'utf8') {
    if (typeof data !== 'string') return new Bytes(Uint8Array.from(/** @type {ArrayLike<number>} */ (data)));
    const enc = encoding.toLowerCase().replace('-', '');
    if (enc === 'utf8') return new Bytes(new TextEncoder().encode(data));
    if (enc === 'hex') {
      const out = new Bytes(data.length >> 1);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(data.slice(2 * i, 2 * i + 2), 16);
      return out;
    }
    if (enc === 'base64') return Bytes.from(atob(data), 'latin1');
    if (enc === 'latin1' || enc === 'binary') return new Bytes(Array.from(data, (c) => c.charCodeAt(0) & 0xff));
    throw new Error(`Unknown encoding: ${encoding}`);
  }
  /** The bytes as text in an encoding (utf8 unless said). @param {string} [encoding] @returns {string} */
  toString(encoding = 'utf8') {
    const enc = encoding.toLowerCase().replace('-', '');
    if (enc === 'utf8') return new TextDecoder().decode(this);
    if (enc === 'hex') return Array.from(this, (b) => HEX[b]).join('');
    if (enc === 'latin1' || enc === 'binary') {
      let s = '';
      for (let i = 0; i < this.length; i += 8192) s += String.fromCharCode(...this.subarray(i, i + 8192));
      return s;
    }
    if (enc === 'base64') return btoa(this.toString('latin1'));
    throw new Error(`Unknown encoding: ${encoding}`);
  }
}
