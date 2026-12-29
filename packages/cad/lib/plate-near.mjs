// Whether two parts of a plate stand nearer each other than the printer prints apart (issue #1106). printcheck looks at
// each printed part alone, as an assembly's parts may well touch; two on one plate may not. So the parts are cut at each
// layer's middle, and the distance between two parts' outlines is held to the gap the printer needs there: print_gap,
// and on the first layer the spread each side (foot) with it. Two that overlap are checkAssembly's to find.
import { bounds } from '@rulecad/printcheck';

/** @typedef {number[][]} Line two points in the plane */

// (mm: positions in a plate's file are to 0.001, so a part packed at just the gap can read a hair under it)
const NEAR = 0.01;

/**
 * Where a part's faces cross height z, as lines.
 * @param {number[][][]} tris @param {number} z @returns {Line[]}
 */
function cutAt(tris, z) {
  const out = [];
  for (const t of tris) {
    const ends = [];
    for (let i = 0; i < t.length; i++) {
      const a = t[i],
        b = t[(i + 1) % t.length];
      if (a[2] <= z === b[2] <= z) continue;
      const k = (z - a[2]) / (b[2] - a[2]);
      ends.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
    }
    if (ends.length === 2) out.push(ends);
  }
  return out;
}

/** The point of line ab nearest p. @param {number[]} p @param {Line} ab @returns {number[]} */
function onLine(p, [a, b]) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]],
    long = dx * dx + dy * dy,
    k = long ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long)) : 0;
  return [a[0] + k * dx, a[1] + k * dy];
}
/** Which side of line ab p is on. @param {Line} ab @param {number[]} p @returns {number} */
const side = ([a, b], p) => Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));

/**
 * How far apart two lines are, and the middle of the way between them.
 * @param {Line} s @param {Line} t @returns {{ gap: number, at: number[] }}
 */
function apart(s, t) {
  if (side(s, t[0]) * side(s, t[1]) < 0 && side(t, s[0]) * side(t, s[1]) < 0) return { gap: 0, at: onLine(s[0], t) };
  let best = { gap: Infinity, at: s[0] };
  for (const [ends, line] of [
    [s, t],
    [t, s],
  ])
    for (const p of ends) {
      const q = onLine(p, line),
        gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best.gap) best = { gap, at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] };
    }
  return best;
}

/**
 * Each two parts of a plate that stand nearer each other than prints apart, at their nearest: on the first layer, or
 * with `all` on any layer.
 * @param {Map<string, number[][][]>} parts each part's faces, by its name, laid on the bed (z 0)
 * @param {{ print_gap?: number, foot?: number, layer?: number }} printer the printer's rules, as numbers
 * @param {{ all?: boolean }} [options]
 * @returns {{ a: string, b: string, gap: number, need: number, at: number[] }[]}
 */
export function nearParts(parts, { print_gap = 0.3, foot = 0.15, layer = 0.2 }, { all = false } = {}) {
  const list = [...parts].map(([name, tris]) => ({ name, tris, ...bounds(tris) })),
    most = print_gap + 2 * foot,
    out = [];
  // (only the faces of one part within reach of the other's box can be too near it)
  const facing = (p, q) =>
    p.tris.filter((t) =>
      [0, 1].every(
        (k) => Math.min(...t.map((v) => v[k])) < q.hi[k] + most && Math.max(...t.map((v) => v[k])) > q.lo[k] - most,
      ),
    );
  list.forEach((a, i) => {
    for (const b of list.slice(i + 1)) {
      if ([0, 1].some((k) => a.lo[k] - b.hi[k] > most || b.lo[k] - a.hi[k] > most)) continue;
      const [fa, fb] = [facing(a, b), facing(b, a)],
        top = all ? Math.min(a.hi[2], b.hi[2]) : layer;
      let worst = null;
      for (let n = 0; (n + 0.5) * layer < top; n++) {
        const z = (n + 0.5) * layer,
          need = n ? print_gap : most,
          other = cutAt(fb, z);
        for (const s of cutAt(fa, z))
          for (const t of other) {
            const { gap, at } = apart(s, t);
            if (gap < need - NEAR && (!worst || gap < worst.gap)) worst = { gap, need, at: [...at, z] };
          }
      }
      if (worst) out.push({ a: a.name, b: b.name, ...worst });
    }
  });
  return out;
}
