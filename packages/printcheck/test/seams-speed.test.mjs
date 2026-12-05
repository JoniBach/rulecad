// seams() looks at each open edge's neighbours only, so a mesh with holes or many T-junctions is checked in a moment,
// not in minutes (#512): a 40,000-triangle block with 1,224 open edges took three minutes when every open edge was
// compared with every other edge and every triangle. The counts are those of the old way, which is kept here as the
// reference and run on small meshes with gaps, T-junctions and hairline seams.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seams, flipped, HAIRLINE } from '@rulecad/printcheck';
import { block } from '../../../test/block.mjs';

// The old seams(), every open edge against every edge and every triangle: slow, but plainly right
function pointToTriangle(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]],
    dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a),
    ac = sub(c, a),
    ap = sub(p, a),
    d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  const at = (q) => Math.hypot(...sub(p, q)),
    mix = (u, v, w) => [0, 1, 2].map((k) => a[k] * u + b[k] * v + c[k] * w);
  if (d1 <= 0 && d2 <= 0) return at(a);
  const bp = sub(p, b),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(mix(1 - d1 / (d1 - d3), d1 / (d1 - d3), 0));
  const cp = sub(p, c),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(mix(1 - d2 / (d2 - d6), 0, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return at(mix(0, 1 - w, w));
  }
  const den = 1 / (va + vb + vc);
  return at(mix(1 - vb * den - vc * den, vb * den, vc * den));
}
function reference(polys, eps = 1e-3) {
  const key = (v) => v.map((c) => Math.round(c / eps)).join(','),
    segs = [],
    count = new Map();
  for (const p of polys)
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      if (key(a) !== key(b)) {
        segs.push([a, b]);
        const k = `${key(a)}|${key(b)}`;
        count.set(k, (count.get(k) || 0) + 1);
      }
    });
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const on = (p, a, b) => Math.abs(d(a, p) + d(p, b) - d(a, b)) < eps;
  const tris = polys.flatMap((t) => t.slice(1, -1).map((_, i) => [t[0], t[i + 1], t[i + 2]]));
  const hairline = (a, b) => {
    const mid = [0, 1, 2].map((k) => (a[k] + b[k]) / 2),
      own = (t) => t.some((v) => key(v) === key(a)) && t.some((v) => key(v) === key(b));
    return tris.some((t) => !own(t) && pointToTriangle(mid, ...t) < HAIRLINE);
  };
  let gaps = 0,
    tjunctions = 0,
    hairlines = 0;
  for (const [a, b] of segs) {
    if ((count.get(`${key(b)}|${key(a)}`) || 0) > 0) continue;
    if ((count.get(`${key(a)}|${key(b)}`) || 0) > 1) continue;
    const len = d(a, b),
      along = segs
        .filter(([x, y]) => on(x, b, a) && on(y, b, a) && d(b, x) < d(b, y))
        .map(([x, y]) => [d(b, x) / len, d(b, y) / len])
        .sort((p, q) => p[0] - q[0]);
    let reach = 0;
    for (const [from, to] of along) {
      if (from > reach + (eps / len) * 10) break;
      reach = Math.max(reach, to);
    }
    const covered = along.length > 0 && reach >= 1 - (eps / len) * 10;
    const within = segs.some(([x, y]) => on(a, y, x) && on(b, y, x) && d(y, a) < d(y, b) && d(x, y) > d(a, b) + eps);
    if (covered || within) tjunctions++;
    else if (hairline(a, b)) hairlines++;
    else gaps++;
  }
  return { gaps, tjunctions, hairlines, flipped: flipped(polys, eps).size };
}

const mid = (a, b) => [0, 1, 2].map((k) => (a[k] + b[k]) / 2);
// Every k-th triangle split at the middle of its first side, its neighbour left whole: T-junctions
const split = (tris, k) =>
  tris.flatMap((t, i) =>
    i % k
      ? [t]
      : [
          [t[0], mid(t[0], t[1]), t[2]],
          [mid(t[0], t[1]), t[1], t[2]],
        ],
  );
// Every k-th triangle's first corner moved by a few thousandths of a millimetre: hairline seams about it
const nudge = (tris, k, by = 0.004) =>
  tris.map((t, i) => (i % k ? t : [[t[0][0] + by, t[0][1] - by / 2, t[0][2] + by / 3], t[1], t[2]]));
// Every k-th triangle left out: real gaps
const holes = (tris, k, from = 0) => tris.filter((_, i) => (i + from) % k);
// A flat triangle with one long side, n mm, and n triangles 1 mm wide along it on the other side, the one at missing
// left out: T-junctions along the long side, and gaps
const longEdge = (n, missing) => [
  [
    [0, 0, 0],
    [n, 0, 0],
    [n / 2, 1, 0],
  ],
  ...Array.from({ length: n }, (_, k) => [
    [k + 1, 0, 0],
    [k, 0, 0],
    [k + 0.5, -1, 0],
  ]).filter((_, k) => k !== missing),
];

test('seams() gives the counts of the old every-edge-against-every-edge test', () => {
  const meshes = {
    'a closed block': block(8),
    'a block with holes': holes(block(10), 7),
    'a block with T-junctions': split(block(10), 5),
    'a block with hairline seams': nudge(block(10), 9),
    'all three at once': holes(nudge(split(block(12), 4), 11), 13, 3),
    'T-junctions split twice': split(split(block(6), 3), 4),
    'a coarse block with hairlines and holes, short steps': holes(nudge(block(4, { size: 2 }), 5, 0.003), 9),
    // (edges and faces far longer than the rest are kept apart from the grid and measured every time)
    'a long edge on many short ones, flat, one short one missing': longEdge(200, 120),
    'a short open edge along a long one': [
      [
        [0, 0, 0],
        [200, 0, 0],
        [100, 1, 0],
      ],
      [
        [120, 0, 0],
        [80, 0, 0],
        [100, -1, 0],
      ],
    ],
  };
  for (const [name, tris] of Object.entries(meshes)) assert.deepEqual(seams(tris), reference(tris), name);
  // (and each kind is really there: the comparison means something)
  assert.ok(seams(meshes['a block with holes']).gaps > 0);
  assert.ok(seams(meshes['a block with T-junctions']).tjunctions > 0);
  assert.ok(seams(meshes['a block with hairline seams']).hairlines > 0);
});

// seams() timed: a second go when the first is over the bound, as a busy test machine can stall one run (the old way
// took minutes either way)
function timed(tris) {
  let best;
  for (let go = 0; go < 2 && !(best?.took < 2000); go++) {
    const t0 = performance.now(),
      found = seams(tris),
      took = performance.now() - t0;
    if (!best || took < best.took) best = { found, took };
  }
  return best;
}

test('seams() on a 40,000-triangle block with 1,224 open edges takes under 2 s', () => {
  const tris = holes(block(100), 100);
  assert.equal(tris.length, 40392);
  const { found, took } = timed(tris);
  assert.equal(found.gaps, 1224);
  assert.deepEqual([found.tjunctions, found.hairlines, found.flipped], [0, 0, 0]);
  assert.ok(took < 2000, `took ${(took / 1000).toFixed(1)} s`);
});

test('seams() on a 40,000-triangle block full of T-junctions takes under 2 s, all of them closed', () => {
  const { found, took } = timed(split(block(100), 20));
  assert.ok(found.tjunctions > 1000, JSON.stringify(found));
  assert.deepEqual([found.gaps, found.hairlines], [0, 0]);
  assert.ok(took < 2000, `took ${(took / 1000).toFixed(1)} s`);
});
