// The bays of a frame, found one way for every reader: the frame check (its panels as shear webs and frame.rack's
// braces and panels), and the cad command's frame.square, cad order, the build page and cad kit (each bay's diagonals).
// It works from the beams' lines and the joins alone, so it needs no solve.
//   A bay is four beams round a rectangle in one plane, two each way. Each neighbouring pair is joined to each other
//   (a side of a box whose rails meet its posts), or both are joined to one other beam at one place (the top and bottom
//   rings of a corner-post box: each rail's end meets a post, and the rails meet each other only through it). Each
//   corner is where two neighbouring beams' axes cross, and lies within a profile's width of both beams' lengths, or of
//   the beam both join there.
// check.mjs puts a node at each corner; cad's lib/framebuild.mjs works out each bay's opening and its diagonals.

import { dot, sub, add, scale, cross, unit } from './check-vectors.mjs';

/**
 * The bays of a frame: four beams round a rectangle in one plane, each neighbouring pair joined to each other or both
 * joined to one beam at one place.
 * @param {{ id: string, A: number[], u: number[], L: number, reach: number }[]} beams each beam's end a, its axis (a unit
 *   vector from a to b), its length and how far its section reaches from its axis (the larger of its width and height)
 * @param {{ a: string, b: string, za: number, zb: number }[]} joins where each join meets its beams, as stations along
 *   each (mm from its end a)
 * @returns {{ beams: string[], name: string, n: number[], corners: { at: number[], joined: boolean, through: string[] }[], through: string[] }[]}
 *   beams in order round the bay (the first and third parallel), n the bay's normal, each corner between beams i and i+1
 *   (its point, whether the two are joined to each other, and the beams both join there), and the beams the bay's
 *   corners are joined through (the posts of a corner-post box's ring; empty for a bay whose beams join each other)
 */
export function baysOf(beams, joins) {
  const byId = new Map(beams.map((b) => [b.id, b])),
    ids = beams.map((b) => b.id);
  const pairs = new Set();
  for (const x of joins) {
    pairs.add(`${x.a}|${x.b}`);
    pairs.add(`${x.b}|${x.a}`);
  }
  const direct = (p, q) => pairs.has(`${p}|${q}`);
  // the beams p and q both join at one place: each end on that beam within a profile's width of the other's
  const memo = new Map();
  const via = (p, q) => {
    const key = `${p}|${q}`;
    if (memo.has(key)) return memo.get(key);
    const at = (id) =>
      joins.flatMap((x) => (x.a === id ? [[x.b, x.zb]] : x.b === id ? [[x.a, x.za]] : [])).filter(([r]) => byId.has(r));
    const out = new Set();
    for (const [r, z] of at(p))
      for (const [r2, z2] of at(q))
        if (r === r2 && r !== p && r !== q && Math.abs(z - z2) <= byId.get(r).reach) out.add(r);
    memo.set(key, [...out]);
    return memo.get(key);
  };
  const linked = (p, q) => direct(p, q) || via(p, q).length > 0;
  const par = (p, q) => Math.abs(Math.abs(dot(p.u, q.u)) - 1) < 1e-3,
    square = (p, q) => Math.abs(dot(p.u, q.u)) < 1e-3;
  // how far a point lies past a beam's ends, along its axis (0 within its length)
  const past = (b, X) => {
    const t = dot(sub(X, b.A), b.u);
    return t < 0 ? -t : t > b.L ? t - b.L : 0;
  };
  const out = [],
    seen = new Set();
  for (const a of ids)
    for (const b of ids)
      if (b !== a && linked(a, b))
        for (const c of ids)
          if (c !== a && c !== b && linked(b, c))
            for (const d of ids) {
              if ([a, b, c].includes(d) || !linked(c, d) || !linked(d, a)) continue;
              const key = [a, b, c, d].sort().join(',');
              if (seen.has(key)) continue;
              const B = [a, b, c, d].map((id) => byId.get(id));
              if (!(par(B[0], B[2]) && par(B[1], B[3]) && square(B[0], B[1]))) continue;
              const n = unit(cross(B[0].u, B[1].u));
              if (B.some((q) => Math.abs(dot(sub(q.A, B[0].A), n)) > 1)) continue;
              const corners = B.map((p, i) => {
                const q = B[(i + 1) % 4],
                  X = add(p.A, scale(p.u, dot(sub(q.A, p.A), p.u))),
                  joined = direct(p.id, q.id);
                return { at: X, joined, through: via(p.id, q.id) };
              });
              // each corner on both its beams (within a profile's width of their lengths), or where both join a beam
              const near = (cn, i) => {
                const p = B[i],
                  q = B[(i + 1) % 4],
                  r = Math.max(p.reach, q.reach);
                if (cn.joined && past(p, cn.at) <= r && past(q, cn.at) <= r) return true;
                return cn.through.some((id) => past(byId.get(id), cn.at) <= r);
              };
              if (!corners.every(near)) continue;
              seen.add(key);
              out.push({
                beams: [a, b, c, d],
                name: [a, b, c, d].join('-'),
                n,
                corners,
                through: [...new Set(corners.flatMap((x) => (x.joined ? [] : x.through)))],
              });
            }
  return out;
}
