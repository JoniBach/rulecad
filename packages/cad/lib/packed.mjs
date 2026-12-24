// A built part's meshes as the build cache keeps them (issue #513). A part carries three lists of faces: its polygons
// (for the model and the preview), its triangles (for slicers and the checks) and its solid (for booleans). Kept as
// JSON, each corner of each was written out in full three times over: one large part took 149 MB. Here each part's
// corners are kept once, as 64-bit numbers exactly as they were made (so a kept build gives back the very same numbers,
// even a minus zero, which JSON loses), and each list of faces as the corners' places in that list. Nothing is rounded
// and nothing is worked out again on load, so a check on a kept build reads what a fresh build reads.
//
// The numbers are written as base64 text of little-endian arrays, inside the cache's JSON file. A machine that stores
// numbers the other way round (none that Node runs on today, in practice) keeps no builds rather than misread them.

import { bytesToBase64, base64ToBytes } from './bytes.mjs';

/** Whether this machine stores numbers little-end first, as the packed form is written. */
export const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

const toBase64 = (a) => bytesToBase64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
// (copied into a buffer of its own, which a typed array of 8-byte numbers needs to start on an 8-byte boundary)
function fromBase64(text, Type) {
  if (typeof text !== 'string') throw new Error('not packed text');
  const b = base64ToBytes(text);
  if (b.byteLength % Type.BYTES_PER_ELEMENT) throw new Error('packed text of the wrong length');
  const out = new Type(b.byteLength / Type.BYTES_PER_ELEMENT);
  new Uint8Array(out.buffer).set(b);
  return out;
}

// A corner's key in the list of corners: its three numbers' own bits, as twelve 16-bit characters (so a minus zero is
// kept apart from zero, and no number is turned into text)
const bits = new Float64Array(3),
  halves = new Uint16Array(bits.buffer);
const keyOf = (v) => {
  bits[0] = v[0];
  bits[1] = v[1];
  bits[2] = v[2];
  return String.fromCharCode.apply(null, halves);
};

/**
 * One part's lists of faces packed together: each corner once, each face as its corners' places.
 * @param {Record<string, number[][][]>} lists named lists of faces, each face a list of [x, y, z] corners
 * @returns {{ corners: string, faces: Record<string, { sizes: string | number, at: string }> }}
 */
export function packMeshes(lists) {
  const place = new Map(),
    xyz = [];
  const faces = {};
  for (const [name, list] of Object.entries(lists)) {
    const sizes = [],
      at = [];
    for (const face of list) {
      sizes.push(face.length);
      for (const v of face) {
        const k = keyOf(v);
        let i = place.get(k);
        if (i === undefined) {
          i = xyz.length / 3;
          place.set(k, i);
          xyz.push(v[0], v[1], v[2]);
        }
        at.push(i);
      }
    }
    // (faces all of one size, as triangles are, kept as that size alone)
    const same = sizes.length > 0 && sizes.every((n) => n === sizes[0]);
    faces[name] = {
      sizes: same ? sizes[0] : toBase64(Uint32Array.from(sizes)),
      at: toBase64(Uint32Array.from(at)),
    };
  }
  return { corners: toBase64(Float64Array.from(xyz)), faces };
}

/**
 * The lists of faces packMeshes() packed, as they were: each corner a new [x, y, z]. Throws on a packed form that does not
 * hold together (a list of the wrong length, a corner that is not there), which the cache takes for a miss.
 * @param {ReturnType<typeof packMeshes>} packed @returns {Record<string, number[][][]>}
 */
export function unpackMeshes(packed) {
  if (!packed || typeof packed !== 'object' || !packed.faces || typeof packed.faces !== 'object')
    throw new Error('not a packed mesh');
  const xyz = fromBase64(packed.corners, Float64Array),
    count = xyz.length / 3;
  if (!Number.isInteger(count)) throw new Error('corners of the wrong length');
  const out = {};
  for (const [name, f] of Object.entries(packed.faces)) {
    const at = fromBase64(f.at, Uint32Array);
    let sizes = null;
    if (typeof f.sizes !== 'number') sizes = fromBase64(f.sizes, Uint32Array);
    else if (!(Number.isInteger(f.sizes) && f.sizes > 0 && at.length % f.sizes === 0))
      throw new Error('faces of a size that does not fit');
    const list = [];
    let k = 0;
    const corner = () => {
      const i = at[k++];
      if (i >= count) throw new Error('a corner that is not there');
      return [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
    };
    if (sizes === null) {
      const n = f.sizes;
      while (k < at.length) {
        const face = new Array(n);
        for (let j = 0; j < n; j++) face[j] = corner();
        list.push(face);
      }
    } else {
      for (const n of sizes) {
        if (k + n > at.length) throw new Error('faces longer than their corners');
        const face = new Array(n);
        for (let j = 0; j < n; j++) face[j] = corner();
        list.push(face);
      }
      if (k !== at.length) throw new Error('corners left over');
    }
    out[name] = list;
  }
  return out;
}
