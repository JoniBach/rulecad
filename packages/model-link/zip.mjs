// A zip file written with the browser's (or Node's) own CompressionStream, and the streams it and the link's packing
// share (@rulecad/model-link). No library needed.

// most: stop reading once this many bytes have come out (a small link can unpack to a great deal)
export async function pipe(bytes, stream, most = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(),
    chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      await reader.cancel();
      throw Object.assign(new Error('model too big for a link'), { tooBig: true });
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/**
 * A ZIP file, each file deflated with the browser's (or Node's) own CompressionStream: no library needed.
 * @param {[string, string][]} entries [name, text] pairs
 * @returns {Promise<Uint8Array>}
 */
export async function zip(entries) {
  const enc = new TextEncoder(),
    parts = [],
    dir = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const n = enc.encode(name),
      raw = enc.encode(text),
      crc = crc32(raw),
      d = await pipe(raw, new CompressionStream('deflate-raw'));
    const local = new DataView(new ArrayBuffer(30));
    [
      [0, 0x04034b50, 4],
      [4, 20, 2],
      [8, 8, 2],
      [14, crc, 4],
      [18, d.length, 4],
      [22, raw.length, 4],
      [26, n.length, 2],
    ].forEach(([o, v, s]) => (s === 4 ? local.setUint32(o, v, true) : local.setUint16(o, v, true)));
    const central = new DataView(new ArrayBuffer(46));
    [
      [0, 0x02014b50, 4],
      [4, 20, 2],
      [6, 20, 2],
      [10, 8, 2],
      [16, crc, 4],
      [20, d.length, 4],
      [24, raw.length, 4],
      [28, n.length, 2],
      [42, offset, 4],
    ].forEach(([o, v, s]) => (s === 4 ? central.setUint32(o, v, true) : central.setUint16(o, v, true)));
    parts.push(new Uint8Array(local.buffer), n, d);
    dir.push(new Uint8Array(central.buffer), n);
    offset += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0),
    end = new DataView(new ArrayBuffer(22));
  [
    [0, 0x06054b50, 4],
    [8, entries.length, 2],
    [10, entries.length, 2],
    [12, size, 4],
    [16, offset, 4],
  ].forEach(([o, v, s]) => (s === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
  const all = [...parts, ...dir, new Uint8Array(end.buffer)],
    out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let at = 0;
  for (const b of all) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}
