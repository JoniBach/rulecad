// Text as bytes, the same in Node and in a browser (a page has no Buffer: Node's is used where it is there, as the
// quicker): how many bytes a text takes as UTF-8, bytes as base64 and back, and as hexadecimal digits.

const encoder = new TextEncoder();
const NodeBuffer = globalThis.Buffer;

/** How many bytes `text` takes as UTF-8. @param {string} text @returns {number} */
export const utf8Length = (text) => (NodeBuffer ? NodeBuffer.byteLength(text, 'utf8') : encoder.encode(text).length);

/** Bytes in base64. @param {Uint8Array} bytes @returns {string} */
export function bytesToBase64(bytes) {
  if (NodeBuffer) return NodeBuffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

/** The bytes base64 text stands for. @param {string} text @returns {Uint8Array} */
export function base64ToBytes(text) {
  if (NodeBuffer) return NodeBuffer.from(text, 'base64');
  const s = atob(text),
    out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** The bytes of `text` as UTF-8. @param {string} text @returns {Uint8Array} */
export const utf8Bytes = (text) => encoder.encode(text);

/** `text`, as UTF-8, in base64. @param {string} text @returns {string} */
export const toBase64 = (text) => bytesToBase64(encoder.encode(text));

/** Bytes from hexadecimal digits, two to a byte. @param {string} hex @returns {Uint8Array} */
export function fromHex(hex) {
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  return out;
}

/** Bytes as hexadecimal digits, two to a byte. @param {Uint8Array} bytes @returns {string} */
export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
