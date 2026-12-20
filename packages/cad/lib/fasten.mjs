// Screwed joints in assemblies: "fasten": [{ "screw": "M3 cap", "through": ["bracket"], "into": "base",
//   "at": ["bracket.h1", "bracket.h2"] | "holes": "bracket.body", "nut", "washer", "length", "torque", "note" }]
// One relation for what a "fastens" fit and a holes fit said apart, and it knows the screw. For each screw the parts
// are read as drawn: a line is followed from under the head, through each part in `through`, into `into`, and what
// lies round that line is measured from the meshes (profile, below). From those measures: the holes share the axis
// (fasten.holes), each part passed has a clearance hole for the thread (fasten.clearance), the far end is a pilot, a
// tapped or printed thread, an insert's hole or a nut's seat, or a nut is given (fasten.end), the length is chosen or
// checked (fasten.length), enough thread is engaged for what it is in (fasten.engagement), and the head has a flat
// seat that takes its pressure (fasten.seat). Every figure for the thread comes from @rulecad/fixings, bound to the
// workspace's rule sets and the project's printer, as v.fixings is. The screws, nuts, washers and inserts are placed
// as reference parts (hardware, below): faint, checked for overlap, and carried into previews and links.
import crypto from 'node:crypto';
import { fixingsFor, DEFAULTS, screwGroup, parseName, threads, MATERIALS, MATERIAL_CLASSES } from '@rulecad/fixings';
import { classOfStock } from '@rulecad/fixings/internal';
import { placeItems, jointValues } from '@rulecad/model-link';
import { massesOf } from './loads.mjs';
import { mountTorque } from './motors.mjs';
import { jscad, fixingsContext } from './design.mjs';
import { named } from './parts.mjs';
import { paths } from './workspace.mjs';
import { peekRuleSet } from './rules.mjs';
import { orderOf, isBuilt } from './order.mjs';
import { frameBuild, frameStepOf } from './framebuild.mjs';
import { nutFor, slotNut, beamAnchor, NUT_KINDS } from '@rulecad/frames';
import { framesContext, onItem } from './beams.mjs';
import { givenFor } from './frames.mjs';
import { entryName } from './origin.mjs';
import { mm, mm2, dot, sub, add, scale, cross, unit, top, isNamed } from './helpers.mjs';

const { mat4, vec3 } = jscad.maths;
const r3 = (x) => +x.toFixed(3);
// (mm says a length to a thousandth; mm2, for lengths along a screw's stack, to a hundredth: measured off drawn parts,
// a micron either way is the drawing's grid, not the screw, and "1.999 mm under its head and 10.001 mm" reads as a fault)
const fan = (poly) =>
  poly.length === 3 ? [poly] : poly.slice(1, -1).map((_, i) => [poly[0], poly[i + 1], poly[i + 2]]);
const EPS = 1e-4; // mm: under this, two lengths read from a mesh are the same
const READ = 1e-3; // mm: a length read off a part cut by a boolean, whose corners are snapped to its grid, wanders by under this (a seat read 0.0002 mm off on a supply's mount); held against a maker's limit, it is within it
const an = (t) => (/^(?:[aeiou8]|M\d)/i.test(String(t)) ? 'an' : 'a'); // (an M3 screw, a 6-32 screw)

/** The working figures of the fasten checks that no rule set holds, each with what it rests on. */
export const FASTEN = {
  align: {
    value: 0.05,
    unit: 'mm',
    rule: 'Holes share an axis when their centres lie this near it: the play of floating point and of a hole drawn in flats, far under any clearance',
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-11-15',
  },
  size: {
    value: 0.06,
    unit: 'mm',
    rule: "A hole as drawn is taken for a thread's pilot, tap, insert or clearance hole when its diameter is within this of that figure",
    kind: 'default',
    source:
      "A working figure of @rulecad/cad: under the least step between two of a thread's holes (M2 tap 1.7 mm, pilot 1.9 mm)",
    checked: '2026-11-15',
  },
  proud: {
    value: 1,
    unit: '× diameter',
    rule: "A screw's tip may stand up to its own diameter past its nut or the far face of what it is threaded through: more is a longer screw than the joint needs, and it catches",
    kind: 'default',
    source: 'A working figure of @rulecad/cad: no standard was found for it',
    checked: '2026-11-15',
  },
  floor: {
    value: 0.3,
    unit: 'mm',
    rule: "A screw into a slot nut stops at least this far short of the slot's floor, so it tightens on its head and does not press on the beam's core: the play of a cut length and a nut's height, not a standard",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-11-16',
  },
  square: {
    value: 0.5,
    unit: '°',
    rule: "A screw into a slot is square to the beam's face when its axis is within this of the face's normal, as a join's end is (JOIN_CHECK.square)",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-11-16',
  },
  stack: {
    value: 0.05,
    unit: 'mm',
    rule: 'Two parts a screw holds lie face to face along it when the far face of one is within this of the near face of the next: more is air the screw is lengthened across, and the parts are not clamped',
    kind: 'default',
    source: 'A working figure of @rulecad/cad: the closest gap a fit of parts that touch is given (0 to 0.05 mm)',
    checked: '2026-11-29',
  },
  wall: {
    value: 0.05,
    unit: 'mm',
    rule: "The plastic round a fasten's far hole is taken as the wall its rule asks when it is within this of it: the play of a hole and a boss drawn in flats",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-11-29',
  },
  countersink: {
    value: 2,
    unit: '°',
    rule: "A countersink drawn in flat faces is taken for the head's angle when it is within this of it",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-11-15',
  },
};

// ---------- a part measured along an axis ----------
// Coordinates about an axis: z along it from O, x and y across it
function frameOf(O, D) {
  const z = unit(D),
    seed = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0],
    x = unit(cross(seed, z)),
    y = cross(z, x);
  return {
    x,
    y,
    z,
    to: (p) => {
      const q = [p[0] - O[0], p[1] - O[1], p[2] - O[2]];
      return [dot(q, x), dot(q, y), dot(q, z)];
    },
  };
}
// A slice across the axis at z, as 2D segments. Each end is worked out from its edge's lower corner, so the two faces
// that share an edge give the very same point, and the segments join end to end exactly.
function slice(tris, z) {
  const segs = [];
  for (const t of tris) {
    const c = [];
    for (let i = 0; i < 3; i++) {
      let a = t[i],
        b = t[(i + 1) % 3];
      if ((a[2] - z) * (b[2] - z) >= 0) continue;
      if (a[2] > b[2] || (a[2] === b[2] && (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])))) [a, b] = [b, a];
      const u = (z - a[2]) / (b[2] - a[2]);
      c.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]);
    }
    if (c.length === 2) segs.push(c);
  }
  return segs;
}
const toSeg = (p, q) => {
  // how far the axis (the origin) is from a segment
  const ex = q[0] - p[0],
    ey = q[1] - p[1],
    l2 = ex * ex + ey * ey,
    u = l2 ? Math.max(0, Math.min(1, -(p[0] * ex + p[1] * ey) / l2)) : 0;
  return Math.hypot(p[0] + u * ex, p[1] + u * ey);
};
// The circle through a set of points (Kasa's fit: least squares on x² + y² + Dx + Ey + F), or null where they lie in a line
function circle(pts) {
  let sx = 0,
    sy = 0,
    sxx = 0,
    syy = 0,
    sxy = 0,
    sxz = 0,
    syz = 0,
    sz = 0;
  const n = pts.length;
  for (const [x, y] of pts) {
    const z = x * x + y * y;
    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
    sxz += x * z;
    syz += y * z;
    sz += z;
  }
  // [sxx sxy sx; sxy syy sy; sx sy n] [D E F]' = -[sxz syz sz]'
  const A = [
    [sxx, sxy, sx, -sxz],
    [sxy, syy, sy, -syz],
    [sx, sy, n, -sz],
  ];
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    if (Math.abs(A[p][i]) < 1e-12) return null;
    [A[i], A[p]] = [A[p], A[i]];
    for (let k = 0; k < 3; k++)
      if (k !== i) {
        const f = A[k][i] / A[i][i];
        for (let j = i; j < 4; j++) A[k][j] -= f * A[i][j];
      }
  }
  const D = A[0][3] / A[0][0],
    E = A[1][3] / A[1][1],
    F = A[2][3] / A[2][2],
    c = [-D / 2, -E / 2],
    r2 = c[0] * c[0] + c[1] * c[1] - F;
  return r2 > 0 ? { c, r: Math.sqrt(r2) } : null;
}
// Points as a round: the circle they lie on once the few that do not (a teardrop's roof) are left out, and whether
// they go all the way round it
function roundOf(pts) {
  if (pts.length < 3) return null;
  let fit = circle(pts);
  if (!fit) return null;
  const off = (f, p) => Math.abs(Math.hypot(p[0] - f.c[0], p[1] - f.c[1]) - f.r),
    slack = (f) => Math.max(0.02 * f.r, 0.005);
  let on = pts.filter((p) => off(fit, p) <= slack(fit));
  if (on.length < pts.length && on.length >= 6) {
    const again = circle(on);
    if (again) {
      fit = again;
      on = pts.filter((p) => off(fit, p) <= slack(fit));
    }
  }
  if (on.length < 3 || on.length < pts.length * 0.7) return null;
  const worst = Math.max(...on.map((p) => off(fit, p)));
  if (worst > 0.004 * fit.r + 0.002) return null;
  const angles = on.map((p) => Math.atan2(p[1] - fit.c[1], p[0] - fit.c[0])).sort((a, b) => a - b);
  let gap = angles[0] + 2 * Math.PI - angles.at(-1);
  for (let i = 1; i < angles.length; i++) gap = Math.max(gap, angles[i] - angles[i - 1]);
  if (gap > (on.length <= 8 ? 2.2 : 1.75)) return null; // (a square's corners are 90° apart; a round with a roof has one gap of 90°)
  return { ...fit, points: on.length, all: on.length === pts.length, corner: on[0] };
}
// What lies round the axis in one slice: how near the nearest wall comes (free), and the outline that wall belongs
// to: whether it closes round the axis (the axis is in a hole), its centre and diameter where it is a round or a
// regular polygon (a nut's seat), and how far that centre is from the axis
function measure(all, R) {
  // Ends are joined on a 0.001 mm grid: a mesh snapped to a boolean's grid can leave one corner as two points a few
  // ten-thousandths apart (the snap rounds a corner that lies on a grid line's middle either way), which would open a
  // closed outline. A segment that starts and ends at one point (a sliver face, cut) is no wall: it would count its
  // point twice
  const G = 1e3,
    key = (p) => `${Math.round(p[0] * G)},${Math.round(p[1] * G)}`,
    segs = all.filter(([p, q]) => key(p) !== key(q));
  let best = -1,
    free = Infinity;
  segs.forEach(([p, q], i) => {
    const d = toSeg(p, q);
    if (d < free) {
      free = d;
      best = i;
    }
  });
  if (best < 0 || free > R) return { free: Infinity, loop: null };
  const at = new Map();
  segs.forEach((s, i) => {
    for (const p of s) {
      const k = key(p);
      if (!at.has(k)) at.set(k, []);
      at.get(k).push(i);
    }
  });
  const mine = new Set([best]),
    todo = [best];
  while (todo.length)
    for (const p of segs[todo.pop()])
      for (const j of at.get(key(p)))
        if (!mine.has(j)) {
          mine.add(j);
          todo.push(j);
        }
  const pts = new Map();
  let closed = true,
    inside = false;
  for (const i of mine) {
    const [p, q] = segs[i];
    for (const e of [p, q]) {
      const k = key(e);
      pts.set(k, e);
      if (at.get(k).filter((j) => mine.has(j)).length !== 2) closed = false;
    }
    // (a ray from the axis along +x, its ends read on the grid they are joined on: two faces' ends a hair either side of
    // the ray at one corner, as a teardrop's point can be, are one point and cross it once)
    const py = Math.round(p[1] * G),
      qy = Math.round(q[1] * G);
    if (py > 0 !== qy > 0 && p[0] + ((0 - p[1]) / (q[1] - p[1])) * (q[0] - p[0]) > 0) inside = !inside;
  }
  // corners only: a point where the outline runs straight on is a seam between two faces, not a corner
  const list = !closed
      ? []
      : [...pts]
          .filter(([k, e]) => {
            const [p, q] = at
              .get(k)
              .filter((j) => mine.has(j))
              .map((j) => (key(segs[j][0]) === k ? segs[j][1] : segs[j][0]));
            const ux = e[0] - p[0],
              uy = e[1] - p[1],
              vx = q[0] - e[0],
              vy = q[1] - e[1];
            return Math.abs(ux * vy - uy * vx) > 2e-3 * Math.hypot(ux, uy) * Math.hypot(vx, vy); // (0.1°: a seam left by a boolean lies within its snap of the line; a round's corners turn by degrees)
          })
          .map(([, e]) => e),
    round = closed ? roundOf(list) : null;
  let shape = 'other',
    d = null,
    flats = null,
    offset = null,
    c = null,
    corner = null;
  if (round) {
    c = round.c;
    d = 2 * round.r;
    offset = Math.hypot(c[0], c[1]);
    let least = Infinity;
    for (const i of mine) {
      const [p, q] = segs[i];
      least = Math.min(least, toSeg([p[0] - c[0], p[1] - c[1]], [q[0] - c[0], q[1] - c[1]]));
    }
    flats = 2 * least;
    const sides = round.all ? Math.round(Math.PI / Math.acos(Math.min(1, least / round.r))) : 0; // (a regular polygon's flats lie at r cos(π / n))
    shape = round.all && sides === 6 ? 'hex' : round.all && sides === 4 ? 'square' : 'round';
    corner = round.corner;
  }
  const [bp, bq] = segs[best],
    bl = Math.hypot(bq[0] - bp[0], bq[1] - bp[1]),
    along = bl > 0 ? [(bq[0] - bp[0]) / bl, (bq[1] - bp[1]) / bl] : null; // (the nearest wall's run: a nut's corners point along a slot's walls)
  return { free, loop: { closed, inside: closed && inside, shape, d, flats, offset, c, corner, along } };
}
const same = (a, b) => {
  if (!a.loop || !b.loop) return !a.loop && !b.loop;
  const near = (x, y) => (x == null || y == null ? x == y : Math.abs(x - y) < 1e-3); // (a fit through corners snapped to a boolean's grid wanders by less)
  return (
    near(a.free, b.free) &&
    a.loop.shape === b.loop.shape &&
    a.loop.inside === b.loop.inside &&
    near(a.loop.d, b.loop.d) &&
    near(a.loop.offset, b.loop.offset)
  );
};

/**
 * A part measured along an axis: the stretches along it, each with what lies round the axis there.
 * @param {number[][][]} tris the part's faces (triangles, or polygons that are fanned) @param {number[]} O a point on the axis @param {number[]} D its direction
 * @param {number} R how far from the axis to look, mm
 * @returns {{ segs: { z0: number, z1: number, solid: boolean, hole: boolean, a: object, b: object }[], near: number[][][], x: number[], y: number[] }}
 *   segs: in order along the axis (z from O along D). solid: the axis is in material; hole: it is in a space the part
 *   closes round; a, b: the measure just inside each end ({ free, loop }, see measure): equal on a straight bore, apart on a cone.
 *   near: the faces within R, in the axis's own coordinates, for further slices; x, y: the directions across the axis
 */
export function profile(tris, O, D, R) {
  const f = frameOf(O, D),
    near = [],
    hits = [],
    cuts = new Set(),
    flats = new Set();
  for (const poly of tris)
    for (const t of fan(poly)) {
      const q = t.map(f.to);
      if (
        Math.min(q[0][0], q[1][0], q[2][0]) > R ||
        Math.max(q[0][0], q[1][0], q[2][0]) < -R ||
        Math.min(q[0][1], q[1][1], q[2][1]) > R ||
        Math.max(q[0][1], q[1][1], q[2][1]) < -R
      )
        continue;
      near.push(q);
      for (const p of q) cuts.add(Math.round(p[2] * 1e6) / 1e6);
      if (Math.abs(q[0][2] - q[1][2]) < 1e-6 && Math.abs(q[0][2] - q[2][2]) < 1e-6)
        flats.add(Math.round(q[0][2] * 1e6) / 1e6); // (a face square to the axis: a seat, a floor)
      // where the axis itself goes through this face, and which way the face looks
      const [a, b, c] = q,
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(det) < 1e-12) continue;
      const l1 = (b[0] * c[1] - c[0] * b[1]) / det,
        l2 = (c[0] * a[1] - a[0] * c[1]) / det,
        l3 = 1 - l1 - l2;
      if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) hits.push([l1 * a[2] + l2 * b[2] + l3 * c[2], Math.sign(det)]);
    }
  // The axis is in material between a face it enters by (looking back along it) and one it leaves by. Faces that
  // meet on the axis (a hole's floor drawn as a fan, a cone's point) are met together, and count once.
  hits.sort((p, q) => p[0] - q[0]);
  const walls = [];
  for (let i = 0; i < hits.length;) {
    let j = i,
      net = 0;
    while (j < hits.length && hits[j][0] - hits[i][0] < 1e-6) net += hits[j++][1];
    if (net) walls.push([hits[i][0], net > 0 ? -1 : 1]);
    i = j;
  }
  const solidAt = (z) => {
    let depth = 0;
    for (const [w, s] of walls) {
      if (w > z) break;
      depth += s;
    }
    return depth > 0;
  };
  let zs = [...cuts].sort((a, b) => a - b);
  // (a drawn thread: sampled evenly, and at every face square to the axis, so a counterbore's floor is a step, not a cone)
  if (zs.length > 600) {
    const lo = zs[0],
      hi = zs.at(-1);
    zs = [...new Set([...Array.from({ length: 401 }, (_, i) => lo + ((hi - lo) * i) / 400), ...flats])].sort(
      (a, b) => a - b,
    );
  }
  const segs = [];
  for (let i = 0; i + 1 < zs.length; i++) {
    const z0 = zs[i],
      z1 = zs[i + 1],
      len = z1 - z0;
    if (len < 1e-5) continue;
    const e = Math.min(1e-3, len / 4),
      a = measure(slice(near, z0 + e), R),
      b = measure(slice(near, z1 - e), R),
      solid = solidAt((z0 + z1) / 2);
    const hole = !solid && !!a.loop?.inside && !!b.loop?.inside,
      last = segs.at(-1);
    if (
      last &&
      last.solid === solid &&
      Math.abs(last.z1 - z0) < 1e-4 &&
      same(last.a, last.b) &&
      same(a, b) &&
      same(last.b, a)
    )
      last.z1 = z1;
    else segs.push({ z0, z1, solid, hole, a, b });
  }
  return { segs, near, x: f.x, y: f.y };
}

// A placed part measured along a world axis, in the part's own frame, so the answer holds wherever the part is put
// (every pose, every copy): kept by what the part is built from and where the axis lies in it
const kept = new Map();
function partProfile(p, O, D, R) {
  if (!p.m || !p.localTriangles) return profile(p.triangles, O, D, R);
  const inv = mat4.invert(mat4.create(), p.m),
    o = vec3.transform([0, 0, 0], O, inv),
    e = vec3.transform([0, 0, 0], add(O, D), inv),
    d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]];
  const key = `${p.hash ?? p.shape}|${[...o, ...d, R].map((x) => Math.round(x * 1e6) / 1e6).join(',')}`;
  if (!kept.has(key)) {
    if (kept.size > 4000) kept.clear();
    kept.set(key, profile(p.localTriangles, o, d, R));
  }
  return kept.get(key);
}
// The stretches of several parts as one run along the axis, turned to run the other way where asked
function along(parts, O, D, R, flip) {
  const segs = parts.flatMap((p) => {
    const pr = partProfile(p, O, D, R);
    return pr.segs.map((s) => ({ ...s, part: p, of: pr }));
  });
  const out = flip ? segs.map((s) => ({ ...s, z0: -s.z1, z1: -s.z0, a: s.b, b: s.a })) : segs;
  return out.sort((a, b) => a.z0 - b.z0);
}
const reach = (segs) => {
  const on = segs.filter((s) => s.solid || s.hole);
  return on.length ? [Math.min(...on.map((s) => s.z0)), Math.max(...on.map((s) => s.z1))] : null;
};
// fasten.stack: the parts a screw holds, walked along its axis from under the head, each one's far face held to the
// next one's near face. A gap is air the screw is lengthened across: a part placed wrong, which the length chosen would
// hide. Where a fit between the two parts gives a range that holds the gap, the gap is meant (a fit that says so), and
// it is a warning; otherwise a failure. A part's faces are where it has any material within R of the axis, not only
// round it: a hole's lead-in that breaks out of a thin wall leaves the part's face where it is, not lower.
// A gap that a beam's own material fills, within R of the axis, from one face to the next, is no air: the screw clamps
// the beam's lips between the two, as a rail screwed through a slot into a strip of nuts under the lips does.
// runs: the members in order, each with its stretches along the axis; across(z0, z1): the beam that fills z0 to z1, or null
function stackSays(runs, R, fits, num, say, across = () => null) {
  if (runs.length < 2) return;
  const faces = runs.map((r) =>
    reach(r.segs.map((g) => (Math.min(g.a.free, g.b.free) < R - 1e-6 ? { ...g, solid: true } : g))),
  );
  const gaps = [],
    bridged = [];
  for (let j = 0; j + 1 < runs.length; j++) {
    const a = runs[j],
      b = runs[j + 1],
      gap = faces[j + 1][0] - faces[j][1];
    if (gap <= FASTEN.stack.value + EPS) continue;
    const beam = across(faces[j][1], faces[j + 1][0]);
    if (beam) bridged.push(`${a.name} and ${b.name} clamp ${beam} between them`);
    else gaps.push({ a, b, gap });
  }
  if (!gaps.length)
    return say(
      'fasten.stack',
      'pass',
      `${runs.map((r) => r.name).join(', ')} lie face to face along the screw, nothing between them more than ${mm(FASTEN.stack.value)} mm apart${bridged.length ? ` (${bridged.join('; ')})` : ''}`,
    );
  for (const { a, b, gap } of gaps) {
    const pair = [top(a.name), top(b.name)].sort().join(),
      fit = (fits || []).find((x) => {
        if (x.fastens || x.holes || typeof x.a !== 'string' || typeof x.b !== 'string') return false;
        if ([top(x.a), top(x.b)].sort().join() !== pair) return false;
        try {
          const lo = x.min == null ? 0 : num(x.min),
            hi = x.max == null ? Infinity : num(x.max);
          return gap >= lo - FASTEN.stack.value && gap <= hi + FASTEN.stack.value;
        } catch {
          return false; // (a range that does not read is no declared gap: said by the fit's own check)
        }
      }),
      values = { gap: r3(gap), between: [a.name, b.name] };
    if (fit)
      say(
        'fasten.stack',
        'warn',
        `${a.name} and ${b.name} are ${mm2(gap)} mm apart along the screw, as the fit "${fit.note || `${fit.a} and ${fit.b}`}" allows: the screw is lengthened across the gap and holds them apart, not clamped face to face. A spacer in the gap, named in "through", carries the clamp`,
        { ...values, fit: fit.note ?? null },
      );
    else
      say(
        'fasten.stack',
        'fail',
        `${a.name} and ${b.name} are ${mm2(gap)} mm apart along the screw: the screw would be lengthened across the air and clamp nothing. Move ${b.name} or ${a.name} so they meet, or name the spacer that fills the gap in "through"`,
        values,
      );
  }
}
// Whether there is material at each of a ring of points round the axis in one slice: counted from the axis outwards,
// each wall crossed changes it. `from`: whether the axis itself is in material there
function ring(near, z, radius, from, n = 24) {
  const segs = slice(near, z);
  let solid = 0;
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.37) * 2 * Math.PI) / n,
      crossed = crossings(segs, Math.cos(a), Math.sin(a)).filter((t) => t < radius).length;
    if (from !== (crossed % 2 === 1)) solid++;
  }
  return solid / n;
}
// How far along a ray from the axis (dx, dy) each wall of a slice is crossed, nearest first
function crossings(segs, dx, dy) {
  const out = [];
  for (const [p, q] of segs) {
    const ex = q[0] - p[0],
      ey = q[1] - p[1],
      den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (p[0] * ey - p[1] * ex) / den,
      u = (p[0] * dy - p[1] * dx) / den;
    if (t > 1e-9 && u >= 0 && u < 1) out.push(t);
  }
  return out.sort((a, b) => a - b);
}
// The plastic round a hole on the axis, side by side: on each of a ring of rays from the axis in one slice, from the
// hole's wall (the first wall crossed) to the part's outside (the next). A side the slice sees no outside on within
// `radius` (the part goes on past what was gathered) is at least radius less the hole, and is taken as no thinner than
// any side seen whole; one with no wall at all is open. Gives the thinnest side: its wall, its angle in the slice, and
// atLeast where no side's outside was seen (the wall is then more than the figure)
function thinnest(near, z, radius, n = 48) {
  const segs = slice(near, z);
  let worst = null,
    beyond = null;
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.37) * 2 * Math.PI) / n,
      t = crossings(segs, Math.cos(a), Math.sin(a));
    if (t.length === 1) {
      const w = Math.max(0, radius - t[0]);
      if (!beyond || w < beyond.wall) beyond = { wall: w, angle: a, open: false, atLeast: true };
      continue;
    }
    const wall = t.length ? t[1] - t[0] : 0;
    if (!worst || wall < worst.wall) worst = { wall, angle: a, open: !t.length, atLeast: false };
  }
  return worst ?? beyond;
}

// ---------- the holes of a part, where a relation names a part and not anchors ----------
// Round holes found in a part as drawn, along each of its own three axes: walls that stand along the axis, joined
// where they share a corner, kept where their corners lie on one circle and the walls face its centre.
const found = new Map();
export function holesIn(p) {
  const key = p.hash ?? p.shape;
  if (found.has(key)) return found.get(key);
  const out = [],
    tris = (p.localTriangles ?? p.triangles).flatMap(fan);
  for (let k = 0; k < 3; k++) {
    const [u, w] = k === 0 ? [1, 2] : k === 1 ? [2, 0] : [0, 1]; // (u × w = k, so a normal's sense carries over)
    const id = new Map(),
      parent = [],
      pts = [],
      span = [],
      face = [];
    const find = (i) => {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    };
    const node = (v) => {
      const q = `${Math.round(v[u] * 1e4)},${Math.round(v[w] * 1e4)}`;
      if (!id.has(q)) {
        id.set(q, pts.length);
        parent.push(pts.length);
        pts.push([v[u], v[w]]);
        span.push([v[k], v[k]]);
        face.push(null);
      }
      const i = id.get(q);
      span[i][0] = Math.min(span[i][0], v[k]);
      span[i][1] = Math.max(span[i][1], v[k]);
      return i;
    };
    for (const t of tris) {
      const n = cross(
          [t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]],
          [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]],
        ),
        l = Math.hypot(...n);
      if (!(l > 1e-12) || Math.abs(n[k]) > 1e-4 * l) continue; // (a wall: it stands along the axis)
      const [a, b, c] = t.map(node);
      parent[find(a)] = find(b);
      parent[find(c)] = find(b);
      face[a] ||= [n[u] / l, n[w] / l];
    }
    const groups = new Map();
    pts.forEach((_, i) => {
      const r = find(i);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(i);
    });
    for (const g of groups.values()) {
      if (g.length < 8) continue;
      const round = roundOf(g.map((i) => pts[i]));
      if (!round || round.r < 0.4 || round.r > 20) continue;
      const i = g.find((j) => face[j]),
        inward = face[i][0] * (round.c[0] - pts[i][0]) + face[i][1] * (round.c[1] - pts[i][1]) > 0;
      if (!inward) continue; // (a boss's outside, not a hole)
      const lo = Math.min(...g.map((j) => span[j][0])),
        hi = Math.max(...g.map((j) => span[j][1]));
      const twin = out.find((h) => h.k === k && Math.hypot(h.c[0] - round.c[0], h.c[1] - round.c[1]) < 0.02);
      if (twin) {
        twin.d = Math.min(twin.d, 2 * round.r);
        twin.lo = Math.min(twin.lo, lo);
        twin.hi = Math.max(twin.hi, hi);
      } else out.push({ k, c: round.c, d: 2 * round.r, lo, hi });
    }
  }
  const holes = out
    .map((h) => {
      const [u, w] = h.k === 0 ? [1, 2] : h.k === 1 ? [2, 0] : [0, 1],
        at = [0, 0, 0],
        axis = [0, 0, 0];
      at[u] = h.c[0];
      at[w] = h.c[1];
      at[h.k] = (h.lo + h.hi) / 2;
      axis[h.k] = 1;
      return { at, axis, d: h.d };
    })
    .sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1] || a.at[2] - b.at[2]);
  found.set(key, holes);
  return holes;
}

// ---------- the key's way to the head ----------
// The tool a head is turned with, from the hexkey rule set: a hex key in a socket head (its size from the thread's set,
// as the screw model gives it), a socket or a spanner on a hexagon head. radius: the room it needs round the screw's
// axis; reach: how far over the head that room is needed (a key's long arm, put in along the axis)
function toolFor(model, form, fx) {
  let set;
  try {
    set = peekRuleSet('hexkey').rules;
  } catch {
    return null;
  }
  const sizes = set.sizes.value,
    at = (s) => {
      const i = sizes.findIndex((k) => k >= s - 1e-6);
      return i < 0 ? sizes.length - 1 : i;
    };
  if (form === 'hex') {
    const flats = fx.figures.hex_head_flats?.value ?? model.headDiameter,
      i = at(flats);
    return {
      name: `${mm(flats)} mm socket or spanner`,
      size: flats,
      radius: flats / Math.cos(Math.PI / 6) / 2 + set.socket_wall.value,
      reach: set.long_arm.value[i],
      tilt: 0,
      rests: ['hexkey.socket_wall', 'hexkey.long_arm'],
    };
  }
  const s = model.key;
  if (s == null) return null;
  const i = at(s),
    exact = Math.abs(sizes[i] - s) < 1e-6;
  return {
    name: `${mm(s)} mm hex key`,
    size: s,
    radius: (exact ? set.corners.value[i] : s / Math.cos(Math.PI / 6)) / 2,
    reach: set.long_arm.value[i],
    tilt: set.ball_end_tilt?.value ?? 0,
    rests: ['hexkey.corners', 'hexkey.long_arm', 'hexkey.ball_end_tilt'],
  };
}
// What stands in a tool's way: every part with material within its radius of the line from P along U, up to its
// reach, each with how far over the head it is first met
function inTheWay(parts, P, U, radius, reach) {
  const out = new Map();
  for (const p of parts) {
    for (const seg of partProfile(p, P, U, radius).segs) {
      if (seg.z1 <= 1e-3 || seg.z0 >= reach) continue;
      if (seg.solid || Math.min(seg.a.free, seg.b.free) < radius - 1e-3) {
        const z = Math.max(0, seg.z0);
        if (!out.has(p.item) || out.get(p.item) > z) out.set(p.item, z);
        break;
      }
    }
  }
  return [...out].map(([item, z]) => ({ item, z: r3(z) })).sort((a, b) => a.z - b.z);
}
// A screw's access: its tool, what stands on the straight line over its head, and the tilt a ball end reaches it at where that is blocked
function accessOf(parts, tool, P, U) {
  const lift = 0.05,
    start = add(P, U, lift),
    blockers = inTheWay(parts, start, U, tool.radius, tool.reach).map((b) => ({ ...b, z: r3(b.z + lift) })); // (from just over the head, so the head's own seat is not met)
  let tilt = null;
  if (blockers.length && tool.tilt > 0) {
    const f = frameOf(start, U),
      t = (tool.tilt * Math.PI) / 180;
    for (let k = 0; k < 8 && tilt == null; k++) {
      const a = (k * Math.PI) / 4,
        W = unit(
          [0, 1, 2].map((c) => U[c] * Math.cos(t) + (f.x[c] * Math.cos(a) + f.y[c] * Math.sin(a)) * Math.sin(t)),
        );
      if (!inTheWay(parts, start, W, tool.radius, tool.reach).length) tilt = tool.tilt;
    }
  }
  return {
    tool: { name: tool.name, size: tool.size, radius: r3(tool.radius), reach: tool.reach, rests: tool.rests },
    top: P.map(r3),
    axis: U.map(r3),
    blockers,
    tilt,
  };
}

// ---------- the project's fixings ----------
const bound = new Map();
export function fixingsOf(project) {
  const { context, hash } = fixingsContext({ project, dir: paths.project(project) });
  if (bound.get(project)?.hash !== hash)
    bound.set(project, {
      hash,
      F: fixingsFor({
        ...(Object.keys(context.sets).length ? { sets: context.sets } : {}),
        ...(context.printer ? { printer: context.printer } : {}),
      }),
      material: context.material,
      printer: context.printer?.name ?? 'x1c',
    });
  return bound.get(project);
}
// A piece of hardware as a part's shape, made once for each name: the light solid of @rulecad/fixings, its faces, a hash.
// m is a model (a screw) or a thread's name (a nut, a washer, an insert), so a thread's name is the key as it is
const shapes = new Map();
function shapeOf(F, kind, m, o) {
  const key = `${kind}:${typeof m === 'string' ? m : m.name}:${JSON.stringify(o)}`;
  if (!shapes.has(key)) {
    const g = F[kind](m, o),
      [p] = named({ body: g }, { body: { label: g.model.name } });
    shapes.set(key, {
      geometry: p.geometry,
      polygons: p.polygons,
      triangles: p.triangles,
      model: g.model,
      hash: `fixing:${crypto
        .createHash('sha256')
        .update(JSON.stringify([key, p.polygons]))
        .digest('hex')
        .slice(0, 16)}`,
    });
  }
  return shapes.get(key);
}
// Where a piece of hardware stands in the world: its own z along Z from P, its x towards X where one is given
function standing(P, Z, X) {
  const z = unit(Z);
  let x = X && unit(add(X, z, -dot(X, z)));
  if (!x || !x.every(Number.isFinite)) {
    const seed = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    x = unit(cross(seed, z));
  }
  const y = cross(z, x);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, P[0], P[1], P[2], 1];
}

const NUTS = ['hex', 'square', 'lock'];

// A head on a beam's slot (a join's screw, lib/joins.mjs: x.lips is { item, slot, inside }): the slot's opening, its
// cavity's width under the lips, and the room there at that width, from the profile's slot family
function lipsOf(s, l, fx) {
  const b = s.objects.find((o) => o.id === l.item)?.beam,
    sl = b?.profile.slots[l.slot];
  if (!sl) throw new Error(`fasten: ${l.item} has no slot ${l.slot} for a head to sit in`);
  return {
    slot: l.slot,
    inside: !!l.inside,
    opening: sl.opening,
    cavityWidth: sl.cavityWidth,
    room: sl.straight > 0 ? sl.straight : sl.cavityDepth - sl.lip,
    thread: fx.thread,
  };
}
// What a slot's lips take under a head D across, over an opening w: the head's circle less the strip of the opening across
// it, A = π D² / 4 - 2 (c √(R² - c²) + R² asin(c / R)) with R = D / 2 and c = w / 2, at the beam alloy's strength (taken
// as what it bears, an estimate: the lips' bending is not counted), and the torque for that force by T = K d F; the
// least of that and a screw tightened fully. null where the beam's alloy has no strength in its rule set.
function lipsTake(F, s, item, fx, D, w) {
  const name = s.objects.find((o) => o.id === item)?.beam?.material?.name;
  let mat = null;
  try {
    mat = name ? peekRuleSet(name) : null;
  } catch {
    mat = null;
  }
  if (!mat?.rules?.strength || !mat.rules.modulus) return null;
  const R = D / 2,
    c = Math.min(w / 2, R),
    area = Math.PI * R * R - 2 * (c * Math.sqrt(R * R - c * c) + R * R * Math.asin(c / R));
  let limit, full;
  try {
    limit = F.seating(fx, { head: 'button', material: { name, rules: mat.rules }, force: 1 }).limit;
    full = fullOf(F, fx);
  } catch {
    return null;
  }
  const K = DEFAULTS.nut_factor.value,
    force = limit * area,
    torque = (K * fx.major * force) / 1000,
    by = torque <= full.torque ? 'lips' : 'screw';
  const T = +Math.min(torque, full.torque).toFixed(2),
    most = seatMost(fx, force, full.torque);
  return {
    area: +area.toFixed(2),
    limit,
    force: +force.toFixed(1),
    torque: T,
    most,
    text:
      by === 'lips'
        ? `on ${name} (${mm(limit)} MPa) the ${mm(+area.toFixed(1))} mm² either side of the opening takes ${mm(+force.toFixed(0))} N, a tightening of ${mm(T)} N m (the lips' bending not counted: an estimate), so tighten to ${mm(most)} N m at most, ${HALF_THAT}`
        : `the lips take ${mm(+force.toFixed(0))} N on ${mm(+area.toFixed(1))} mm² of ${name}, more than the screw tightened fully: ${mm(T)} N m, three quarters of its proof load${most < hundredthDown(full.torque) ? `; half what the lips take, ${mm(most)} N m, is the most to tighten to (${SCATTER})` : ''}`,
  };
}
// The most torque to tighten a screw to on a seat that takes `force` N (issue #582): half what the seat takes
// (fixings.load_margin, since the clamp a torque gives scatters by a quarter to a third), within a screw tightened
// fully (three quarters of its proof load, `full` N m), rounded down to the hundredth. The rule screwLoad of
// @rulecad/fixings keeps under a load, so a joint is tightened alike with a load on it and without
const hundredthDown = (t) => Math.floor(t * 100 + 1e-9) / 100,
  // a screw tightened fully, as @rulecad/fixings gives it, its torque in cad's N m (fixings works in N·mm: issue #493)
  fullOf = (F, fx) => {
    const { force, torque } = F.preload(fx, { force: 1 }).full;
    return { force, torque: torque / 1000 };
  },
  SCATTER = "fixings.load_margin: a torque's clamp scatters by a quarter to a third",
  HALF_THAT = `half that (${SCATTER})`;
function seatMost(fx, force, full = Infinity) {
  return hundredthDown(
    Math.min((DEFAULTS.nut_factor.value * fx.major * force) / DEFAULTS.load_margin.value / 1000, full),
  );
}
// The internal threads fixings draws to print for a screw or a thread's name `m`, on this printer: one for a printed
// bolt (the default) and one for a bought screw (mate 'bought'), each with its drawn tips (drawn.minor); none where
// the thread is too fine to print
function printedThreads(F, m) {
  return [{}, { mate: 'bought' }].flatMap((o) => {
    try {
      return [F.threadModel(m, { internal: true, length: (m.pitch ?? 1) * 4, ...o })];
    } catch {
      return []; // (no thread the fixings draw for it this way)
    }
  });
}
// The threads a printed thread whose tips measure `free` mm across looks drawn for (issue #749): those of the
// project's fixings (or the kit's) other than `not`, each with what it is drawn to take, whose drawn tips are within
// `tol` mm of `free`. Tips alone do not tell some apart (M8's for a printed bolt and 5/16-18 UNC's for a bought screw
// are 0.016 mm apart), so all are given: those of the same family as `not` (metric or not) first, then the nearest
function drawnFor(F, project, free, tol, not) {
  let sets = {};
  try {
    sets = fixingsContext({ project, dir: paths.project(project) }).context.sets;
  } catch {
    // (the project's fixings can't be read: only the kit's own threads are known)
  }
  const metric = (t) => /^M\d/.test(t),
    away = (c) => (metric(c.thread) === metric(not) ? 0 : 1);
  const near = threads({ sets })
    .filter((t) => t !== not)
    .map(
      (t) =>
        printedThreads(F, t)
          .map((m) => ({ thread: t, mate: m.mate, off: Math.abs(m.drawn.minor - free) }))
          .sort((p, q) => p.off - q.off)[0],
    )
    .filter((c) => c && c.off <= tol);
  return near.sort((p, q) => away(p) - away(q) || p.off - q.off);
}
// The words that name the threads a printed thread looks drawn for (drawnFor), or none
const seenFor = (like) =>
  like.length
    ? `. It looks drawn for ${like.map((c) => `${an(c.thread)} ${c.thread} screw (for ${c.mate === 'bought' ? 'a bought screw' : 'a printed bolt'})`).join(' or ')}`
    : '';
// The hole a bought screw forms or meets its thread in, as @rulecad/fixings' stripping and screwLoad take it (their
// `hole`), so the thread's strength is worked on the tooth that hole leaves and not on the standard's full tooth
// (issue #710). A wider hole leaves a shallower tooth, which strips sooner.
// - A pilot or a hole to tap, in a printed part: the hole as printed, which is the size drawn less the printer's
//   hole_comp (a printed hole comes out that much small), never less than the thread's basic minor diameter (where the
//   standard's tooth already stands whole). hole_comp is an estimate on the X1C ("common FDM practice"), so the size
//   it gives is one too: the finding says so. A printer whose hole_comp is 0 prints a hole as drawn.
// - The same in a part that is not printed (a reference, a circuit board, a bought plate): as drawn, being drilled.
// - A thread drawn to print: its model, as fixings draws it for this printer, whose drawn tips fixings reads as they
//   stand; the model whose tips are those measured (drawn for a printed bolt, or for a bought screw), else the tips as
//   measured. Null for any other end (a nut, an insert, a motor's or a beam's own thread: a cut thread, whole)
// comp: the printer's hole_comp, as a rest ({ name, value, kind }), or null; tol: FASTEN.size, mm
function threadHole(F, fx, { kind, d, free, drilled, comp, tol }) {
  const D1 = r3(fx.major - 1.0825 * fx.pitch),
    trust = (k) => (k === 'measured' ? 'measured' : k === 'spec' ? "a standard's figure" : `${an(k)} ${k} figure`);
  if (kind === 'pilot' || kind === 'tap') {
    const what = kind === 'pilot' ? 'pilot' : 'hole to tap',
      take = !drilled && comp && comp.value > 0 ? comp.value : 0,
      held = d - take < D1,
      printed = r3(held ? D1 : d - take);
    const short = `its ${mm(printed)} mm ${what} as ${drilled ? 'drilled' : 'printed'}`,
      says = drilled
        ? `${short} (the part is not printed: drilled as drawn)`
        : take
          ? `${short} (${mm(r3(d))} mm drawn less ${comp.name} ${mm(take)} mm${held ? `, held at the thread's basic minor diameter, ${mm(D1)} mm` : ''}; ${comp.name} is ${trust(comp.kind)}, so the size printed is an estimate)`
          : `${short} (the size drawn: the printer has no hole_comp, so a printed hole is taken as drawn, an estimate)`;
    return { hole: printed, diameter: printed, drawn: r3(d), comp: take, short, says };
  }
  if (kind === 'thread') {
    const t = printedThreads(F, fx)
      .filter((m) => Math.abs(m.drawn.minor - free) <= tol)
      .sort((p, q) => Math.abs(p.drawn.minor - free) - Math.abs(q.drawn.minor - free))[0];
    if (t)
      return {
        hole: t,
        diameter: t.drawn.minor,
        drawn: t.drawn.minor,
        comp: 0,
        short: `a printed thread whose tips are ${mm(t.drawn.minor)} mm across as drawn`,
        says: `its thread's tips, ${mm(t.drawn.minor)} mm across as drawn for ${t.mate === 'bought' ? 'a bought screw' : 'a printed bolt'} (threadModel)`,
      };
    if (free < fx.major)
      return {
        hole: r3(free),
        diameter: r3(free),
        drawn: r3(free),
        comp: 0,
        short: `a printed thread whose tips are ${mm(r3(free))} mm across as drawn`,
        says: `its thread's tips, ${mm(r3(free))} mm across as drawn`,
      };
  }
  return null;
}
// "into" as a slot on a beam (x1.top, x1.top.2, x1.top@120): the beam, the face's slots the screws may go in, the distance
// where one is given; null where into is not a beam's face (a part, or a beam's end: a tap there is read from its ops)
function slotInto(s, n, what) {
  const i = String(n).indexOf('.'),
    id = i < 0 ? n : n.slice(0, i),
    rest = i < 0 ? '' : n.slice(i + 1).trim(),
    o = s.objects.find((x) => x.id === id && x.beam);
  const m = o && /^(top|bottom|front|back)(?:\.(\d+))?(?:@(.+))?$/.exec(rest);
  if (!m) return null;
  const b = o.beam,
    all = b.places.filter((p) => p.face === m[1]),
    places = m[2] ? all.filter((p) => p.index === +m[2]) : all;
  if (!places.length)
    throw new Error(
      `${what}: ${id}'s ${m[1]} face has ${all.length} slot${all.length === 1 ? '' : 's'}: into names ${all.map((p) => `${id}.${p.name}`).join(' or ') || `another face of ${id}`}`,
    );
  const open = places.filter((p) => p.slot);
  if (!open.length)
    throw new Error(
      `${what}: ${id}'s ${rest.split('@')[0]} face is closed: there is no slot there for a nut. Faces of ${b.profile.name} with a slot: ${[...new Set(b.places.filter((p) => p.slot).map((p) => p.face))].join(', ') || 'none'}`,
    );
  let distance = null;
  if (m[3] != null) {
    try {
      distance = beamAnchor(b, `${open[0].name}@${m[3]}`).distance;
    } catch (e) {
      throw new Error(`${what}: ${onItem(e, id)}`);
    }
  }
  return {
    item: id,
    beam: b,
    face: m[1],
    places: open.map((p) => ({ ...p, slotModel: b.profile.slots[p.slot] })),
    distance,
    address: rest,
  };
}
// what is under a screw's head in a slot past the part: the lip, or down to where the nut seats under sloped lips
const lipSays = (sl) =>
  sl.seat > sl.lip + 1e-6
    ? `the ${mm2(sl.seat)} mm down to its nut's seat under the slot's sloped ${mm2(sl.lip)} mm lips`
    : `the slot's ${mm2(sl.lip)} mm lip`;
// The world's axis a direction lies nearest, as a side is named: "+x", "-z"
const sideOf = (v) => {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0);
  return `${v[k] < 0 ? '-' : '+'}${'xyz'[k]}`;
};
// fasten.wall: the plastic round the far hole, side by side at the middle of its first full-size stretch, where the screw forms or holds
// its thread in a printed part (a pilot, a tapped or printed thread, a heat-set insert). The thinnest side is held to
// the insert's least wall (the thread set's insert_wall), or, for a thread in the plastic itself, to the wall a boss
// fixings.boss_diameter across leaves round the hole as drawn. A thin side splits as the screw goes in or the insert is
// pressed, and the joint holds less than its engagement says. Said as a warning: the figures are makers' guides
function wallSays(end, { x, fx, flip, R, intoMat, say }) {
  if (!['pilot', 'tap', 'thread', 'insert'].includes(end.kind) || end.beamTap || end.motor || end.slot) return;
  if (intoMat.cls !== 'plastic' || !end.main?.of?.near || !(end.depth > 0)) return;
  const insert = end.kind === 'insert',
    holeD = insert ? end.d : end.kind === 'thread' ? end.free : end.d;
  let want, rule;
  if (insert) {
    const w = fx.figures.insert_wall?.value;
    if (typeof w !== 'number') return;
    want = w;
    rule = `${fx.set}.insert_wall asks ${mm(w)} mm`;
  } else {
    const k = DEFAULTS.boss_diameter.value,
      outer = k * fx.major;
    want = (outer - holeD) / 2;
    rule = `fixings.boss_diameter asks a boss ${mm(k)} diameters across, ${mm(outer)} mm, so ${mm2(want)} mm round its ${mm2(holeD)} mm hole`;
  }
  // (the middle of the hole's first stretch at its full size, where the thread is: a hole that runs on through a cavity,
  // as a set screw's down through a wall into a bore, has only air round it there)
  const lo = Math.max(end.mouth, end.main.z0 ?? end.mouth),
    hi = Math.min(end.mouth + end.depth, end.main.z1 ?? end.mouth + end.depth),
    z = hi > lo ? (lo + hi) / 2 : end.mouth + end.depth / 2,
    down = z - end.mouth,
    t = thinnest(end.main.of.near, flip ? -z : z, R);
  if (!t) return;
  const pr = end.main.of,
    local = [0, 1, 2].map((c) => pr.x[c] * Math.cos(t.angle) + pr.y[c] * Math.sin(t.angle)),
    m = end.main.part?.m,
    world = m ? [0, 1, 2].map((r) => m[r] * local[0] + m[4 + r] * local[1] + m[8 + r] * local[2]) : local,
    side = sideOf(world),
    what = insert ? "its heat-set insert's hole" : end.kind === 'pilot' ? 'its pilot' : 'its thread',
    values = { wall: r3(t.wall), least: r3(want), side, depth: r3(down) };
  if (t.atLeast || t.wall >= want - FASTEN.wall.value)
    say(
      'fasten.wall',
      'pass',
      // (said the same for each screw that passes, so the screws share one finding; the wall measured is in values)
      `${x.into} has at least ${mm2(want)} mm of plastic round ${what} on every side, ${mm2(down)} mm down: ${rule}`,
      values,
    );
  else
    say(
      'fasten.wall',
      'warn',
      `${x.into} has ${t.open ? 'no plastic' : `only ${mm2(t.wall)} mm of plastic`} round ${what} on its ${side} side, ${mm2(down)} mm down, where ${rule}: the wall can split as the ${insert ? 'insert is pressed in' : 'screw cuts its thread'}, and the joint holds less than its thread says. Move the hole in from that side, or give ${x.into} more material there`,
      values,
    );
}
// A screw into a slot (into is slotInto's): where its axis meets the face, read in the beam's own frame, held to a slot's
// centre line within the play its hole gives it (fasten.slot); then the slot nut under the lips, as the far end: its
// thread from its tongue down, the slot's floor under it. null where the screw is not over a slot, said as fasten.slot
function slotEnd(s, at, n, { B, O, D, x, fx, cl, clr, say, sc }) {
  const pm = B.parts.find((p) => p.m)?.m,
    item = at.item,
    part = top(x.through.at(-1));
  if (!pm) {
    say('fasten.slot', 'fail', `${item} is not placed, so its slots are nowhere`);
    return null;
  }
  const hits = slotHits(at, pm, O, D);
  const face = `${item}'s ${at.face} face`;
  if (!hits.length) {
    say('fasten.slot', 'fail', `the screw does not go into ${face}: its axis points along it or away from it`);
    return null;
  }
  const h = hits[0],
    hole = cl.at(-1),
    d = hole && !hole.lips ? hole.d : (clr.normal?.diameter ?? fx.major),
    play = Math.max(0, (d - fx.major) / 2),
    off = Math.abs(h.across),
    L = at.beam.length;
  const named = at.beam.places.filter((q) => q.face === h.p.face).length > 1 ? h.p.name : h.p.face,
    slot = `${item}'s ${named} slot`,
    values = { distance: r3(off), play: r3(play), along: r3(h.along) };
  const pitch =
    at.places.length > 1
      ? Math.hypot(at.places[1].at[0] - at.places[0].at[0], at.places[1].at[1] - at.places[0].at[1])
      : null;
  const bad = (text, v = values) => {
    say('fasten.slot', 'fail', text, v);
    return null;
  };
  if (h.angle > FASTEN.square.value)
    return bad(
      `the screw meets ${face} ${mm(+h.angle.toFixed(2))}° from square: a slot nut pulls straight out of its slot, so the screw stands square to the face`,
      { ...values, angle: +h.angle.toFixed(2) },
    );
  if (off > play + 1e-3)
    return bad(
      `${part}'s hole is ${mm(off)} mm off the centre line of ${slot}, where its ${mm(d)} mm hole lets ${an(fx.thread)} ${fx.thread} screw move ${mm(play)} mm: the screw meets ${at.face === 'top' || at.face === 'bottom' ? 'the face' : 'the side'} beside the slot, not its nut${pitch ? `. ${item}'s ${at.face} slots are ${mm(pitch)} mm apart` : ''}. Move the hole ${mm(off)} mm, or ${part} is drawn for another profile`,
    );
  if (h.along < -1e-3 || h.along > L + 1e-3)
    return bad(`the screw meets ${face} ${mm(h.along)} mm from its end a, past the beam: it is ${mm(L)} mm long`);
  // the nut is no point: it runs half its length either side of the screw along the slot, and all of it is in the slot
  const half = (n.length ?? 0) / 2,
    span = [h.along - half, h.along + half],
    past = span[0] < -1e-3 ? { end: 'a', by: -span[0] } : span[1] > L + 1e-3 ? { end: 'b', by: span[1] - L } : null;
  if (past)
    return bad(
      `the screw meets ${face} ${mm(h.along)} mm from its end a, and its nut, ${n.name}, is ${mm(n.length)} mm long along the slot: it runs ${mm(+past.by.toFixed(3))} mm past ${item}'s end ${past.end}, out of the slot (the beam is ${mm(L)} mm long). Move ${part}'s hole at least ${mm(+past.by.toFixed(3))} mm in from end ${past.end}`,
      { ...values, length: n.length, span: span.map(r3), end: past.end, past: r3(past.by) },
    );
  say(
    'fasten.slot',
    'pass',
    `over the centre line of ${slot} (${h.p.slot})${off > 1e-3 ? `, ${mm(off)} mm off it, within the ${mm(play)} mm its ${mm(d)} mm hole gives` : ''}, ${mm(h.along)} mm from ${item}'s end a`,
    values,
  );
  return slotNutEnd(at, n, { h, pm, fx, sc, item, part, named, span, play, slot });
}
// Where the screw's axis (O, D) meets each slot of the face, read in the beam's own frame (pm, the beam's place):
// nearest a slot's centre line first; none where the axis points out of the face or along it
function slotHits(at, pm, O, D) {
  const inv = mat4.invert(mat4.create(), pm),
    Ol = vec3.transform([0, 0, 0], O, inv),
    El = vec3.transform([0, 0, 0], add(O, D), inv),
    Dl = unit([El[0] - Ol[0], El[1] - Ol[1], El[2] - Ol[2]]);
  return at.places
    .map((p) => {
      const nrm = [p.normal[0], p.normal[1], 0],
        dn = dot(Dl, nrm);
      if (dn > -1e-6) return null; // (pointing out of the face, or along it)
      const t = ((p.at[0] - Ol[0]) * nrm[0] + (p.at[1] - Ol[1]) * nrm[1]) / dn,
        Q = add(Ol, Dl, t);
      return {
        p,
        t,
        across: (Q[0] - p.at[0]) * p.along[0] + (Q[1] - p.at[1]) * p.along[1],
        along: Q[2],
        angle: (Math.acos(Math.min(1, -dn)) * 180) / Math.PI,
      };
    })
    .filter(Boolean)
    .sort((a, b) => Math.abs(a.across) - Math.abs(b.across));
}
// The slot nut under the lips where the screw meets the slot (h, slotHits'), as the far end (slotEnd's); the slot
// noted on sc for slotPlaced and the frame's checks
function slotNutEnd(at, n, { h, pm, fx, sc, item, part, named: placeName, span, play, slot }) {
  // the nut's top seats under the lips, lower where their undersides slope and it is wider than the opening (nutFit's
  // slot_nut.seat): its thread, its tongue's with it, starts there
  const sm = h.p.slotModel,
    seat = n.fits?.find((q) => q.code === 'slot_nut.seat')?.values?.seat ?? sm.lip,
    zFace = h.t,
    zLip = zFace + seat,
    alongW = unit([pm[8], pm[9], pm[10]]);
  sc.slot = {
    item,
    place: h.p.name,
    named: placeName,
    face: at.face,
    slot: h.p.slot,
    distance: r3(h.along),
    span: span.map(r3),
    nut: n.name,
    kind: n.nutKind,
    entry: n.entry,
    thread: fx.thread,
    part,
  };
  sc.slotPlay = play;
  sc.slotSays = slot; // (for the place "into" gives, held over the group: slotPlaced)
  return {
    slot: {
      item,
      place: placeName,
      face: at.face,
      slot: h.p.slot,
      opening: sm.opening,
      lip: sm.lip,
      seat: r3(seat),
      along: alongW,
      distance: r3(h.along),
      part,
    },
    kind: 'nut',
    mouth: zFace,
    depth: sm.cavityDepth,
    floor: zFace + sm.cavityDepth,
    blind: true,
    far: zFace + sm.cavityDepth,
    d: fx.major,
    free: fx.major,
    nut: { kind: n.nutKind, model: n, z: zLip, seated: true },
    zThr: zLip - n.tongueHeight,
    thread: n.height + n.tongueHeight,
  };
}
/**
 * Which way a screw goes along its anchor's axis, from the reach of the first part under its head and of the part it
 * ends in (each [from, to] along the axis): toward the far part, so the axis is turned where the far part lies before
 * the first. A part astride the far part (a saddle's two legs either side of a beam), centred on it, gives no way by
 * where it lies: there the anchor's axis, out toward the head, says it, and the axis is turned. Only that case: a tie
 * any other way (a part within the other's reach, or level with it) keeps the axis as it is.
 * @param {number[]} first @param {number[]} last @returns {boolean} true where the axis is turned
 */
export function screwFlips(first, last) {
  const mid = (r) => (r[0] + r[1]) / 2,
    tie = Math.abs(mid(last) - mid(first)) < 1e-3,
    astride = first[0] < last[0] - 1e-3 && first[1] > last[1] + 1e-3;
  return tie && astride ? true : mid(last) < mid(first);
}
// "into" with a distance (x1.top@150) places the fasten's screws as a group: the middle of their spread along the slot is
// held to it, within the least play their holes give, so a plate's two screws either side of the place both pass
function slotPlaced(rel, at, x) {
  const on = rel.screws.filter((sc) => sc.slot);
  if (!on.length) return;
  const along = on.map((sc) => sc.slot.distance),
    lo = Math.min(...along),
    hi = Math.max(...along),
    mid = (lo + hi) / 2,
    play = Math.min(...on.map((sc) => sc.slotPlay));
  const off = Math.abs(mid - at.distance),
    values = { along: r3(mid), wanted: r3(at.distance), distance: r3(off), play: r3(play) },
    slot = on[0].slotSays,
    part = top(x.through.at(-1));
  const where =
    on.length > 1
      ? `the middle of its ${on.length} screws (${mm(lo)} to ${mm(hi)} mm from ${at.item}'s end a) is ${mm(mid)} mm along ${slot}`
      : `the screw meets ${slot} ${mm(mid)} mm from ${at.item}'s end a`;
  const said =
    off > play + 1e-3
      ? {
          level: 'fail',
          text: `${where}, and into says ${x.into}, ${mm(at.distance)} mm: ${mm(off)} mm apart, where ${on.length > 1 ? 'their holes give' : 'its hole gives'} ${mm(play)} mm. Move ${part} ${mm(off)} mm along ${at.item}, or give the place it is at`,
          values,
        }
      : {
          level: 'pass',
          text: `${where}, where into says ${x.into}${off > 1e-3 ? `, ${mm(off)} mm off it, within the ${mm(play)} mm ${on.length > 1 ? 'their holes give' : 'its hole gives'}` : ''}`,
          values,
        };
  for (const sc of on) (sc.found['fasten.slot'] ||= []).push(said);
}
// A slot nut as a part's shape, made once for each: frames' reference solid, in the slot's frame (z out of the face)
const slotShapes = new Map();
function slotNutShape(n) {
  if (!slotShapes.has(n.name)) {
    const g = slotNut(n, { given: { sets: framesContext().sets } }),
      [p] = named({ body: g }, { body: { label: n.name } });
    slotShapes.set(n.name, {
      geometry: p.geometry,
      polygons: p.polygons,
      triangles: p.triangles,
      model: { name: n.name, title: n.title, mass: n.mass, kind: n.nutKind, length: null },
      hash: `fixing:${crypto
        .createHash('sha256')
        .update(JSON.stringify([n.name, p.polygons]))
        .digest('hex')
        .slice(0, 16)}`,
    });
  }
  return slotShapes.get(n.name);
}
// A thread tapped in a beam's end bore on the screw's axis, from the beam's tap operations: { thread, depth, bore, length }, or null
function beamTap(s, B, O, D) {
  let best = null; // (both ends' bores lie on one line: the end nearest the screw's place is the one it goes in)
  for (const p of B.parts) {
    const b = s.objects.find((o) => o.id === p.leaf)?.beam;
    if (!b || !p.m) continue;
    for (const t of b.ops.filter((x) => x.op === 'tap'))
      for (const bn of t.bores) {
        const bo = b.bores.find((q) => q.name === bn),
          P = vec3.transform([0, 0, 0], [bo.at[0], bo.at[1], bo.end === 'a' ? 0 : b.length], p.m),
          e = vec3.transform([0, 0, 0], [bo.at[0], bo.at[1], bo.end === 'a' ? 1 : b.length - 1], p.m);
        const Z = unit([e[0] - P[0], e[1] - P[1], e[2] - P[2]]),
          off = Math.hypot(...cross(add(P, O, -1), D));
        const near = Math.abs(dot(add(P, O, -1), D));
        if (Math.abs(Math.abs(dot(Z, D)) - 1) < 1e-6 && off <= FASTEN.align.value && (!best || near < best.near))
          best = { thread: t.thread, depth: t.depth, bore: bn, length: b.length, near };
      }
  }
  if (!best) return null;
  const { near, ...out } = best;
  return out;
}

// A printed beam's end the screw goes into, where its line runs up that end's fixing: the thread its insert or
// captive nut takes (the beam's printed ends), so a screw of another thread is refused by name
function printedEnd(s, B, O, D) {
  for (const p of B.parts) {
    const b = s.objects.find((o) => o.id === p.leaf)?.beam;
    if (!b?.printed?.ends || !p.m) continue;
    for (const [e, fix] of Object.entries(b.printed.ends)) {
      const z = e === 'a' ? 0 : b.length,
        P = vec3.transform([0, 0, 0], [fix.at[0], fix.at[1], z], p.m),
        q = vec3.transform([0, 0, 0], [fix.at[0], fix.at[1], e === 'a' ? 1 : b.length - 1], p.m);
      const Z = unit([q[0] - P[0], q[1] - P[1], q[2] - P[2]]),
        off = Math.hypot(...cross(add(P, O, -1), D));
      if (Math.abs(Math.abs(dot(Z, D)) - 1) < 1e-6 && off <= FASTEN.align.value)
        return { end: e, thread: fix.thread, kind: fix.kind };
    }
  }
  return null;
}

// What a part's material name is read as by the screw check, or null where nothing in it is known (issue #857). The
// whole name first ('mild steel', '6061-T6'), as fixings reads it; then each word in it on its own ('aluminium 6061',
// 'PLA+', and each side of a hyphen: 'aluminium-6061'), a word that names a material's set ahead of one that names
// only a class. Words that read as different classes ('aluminium on steel') are not guessed between: null. Gives
// { name, cls }: name is what fixings is handed for it after (the whole name, or the set or class a word read as)
const materialRead = (F, fx, said) => {
  const read = (m) => {
    try {
      const e = F.engagement(fx, { depth: 1, material: m });
      return { name: e.material ?? m, cls: e.class, set: e.material != null };
    } catch {
      return null;
    }
  };
  const whole = read(said);
  if (whole) return { name: said, cls: whole.cls };
  const words = [
      ...new Set(said.split(/[\s,;/()]+/).flatMap((w) => [w, w.replace(/[^a-z0-9]/g, ''), ...w.split('-')])),
    ].filter(Boolean),
    got = words.map(read).filter(Boolean);
  if (!got.length || new Set(got.map((g) => g.cls)).size > 1) return null;
  const best = got.find((g) => g.set) ?? got[0];
  return { name: best.name, cls: best.cls };
};

/**
 * An assembly's fasten relations, worked out from its parts as they stand: each screw followed along its axis, what
 * was measured, what was found, and the hardware to place.
 * @param {{ a: object, project: string, parts: object[], objects: object[], motion: object, num: Function }} s the assembly as built (parts placed; hardware parts among them are passed over)
 * @param {number[][]} worlds each motion item's place (3 × 4 by rows), as placeItems gives it for the pose the parts stand in
 * @param {{ access?: boolean }} [opts] access: follow each screw's key from its head (the build pose)
 * @returns {{ relations: object[], hardware: object[], fits: object[] }} relations: one for each entry of "fasten", with its screws
 *   (each with `access` where asked: its tool, and what stands over its head); hardware: every screw, nut, washer and insert to place;
 *   fits: the "fastens" fits the relations stand for, the screws' lines with their key and tightening
 */
export function fastenOf(s, worlds, opts = {}) {
  const list = s.a.fasten || [];
  if (!list.length) return { relations: [], hardware: [], fits: [] };
  const { F, material, printer } = fixingsOf(s.project),
    parts = s.parts.filter((p) => !p.hardware),
    ids = s.motion.items.map((x) => x[0]);
  const ctx = { s, worlds, opts, F, material, printer, parts, ids };
  const relations = [],
    hardware = [],
    fits = [];
  list.forEach((x, k) => {
    const J = jointOf(ctx, x, k),
      rel = J.rel;
    J.axes.forEach((ax, i) => screwOf(J, ax, i));
    if (J.slotAt?.distance != null) slotPlaced(rel, J.slotAt, x);
    // The pieces of this relation, named, and the fits it stands for
    const own = relationHardware(J),
      lines = relationLines(J, own),
      held = relationFits(J, lines);
    hardware.push(...own);
    fits.push(...held);
    rel.count = J.count;
    rel.torque = J.torque;
    rel.load = loadOf(s, worlds, rel, list, { F, fx: J.fx, ids, material });
    if (rel.load?.tighten != null && J.torque == null)
      for (const ft of held.filter((q) => q.tighten))
        ft.tighten = { torque: rel.load.tighten, given: false, load: true };
    relations.push(rel);
  });
  return { relations, hardware, fits };
}

// ---------- the screw check, stage by stage ----------
// fastenOf reads each entry of "fasten" into a joint (jointOf: the screw, the parts it joins, its hardware, where its
// screws go), then follows each screw of it through SCREW_STAGES, in order (screwOf). A stage takes the joint and what
// the stages before it found for that screw (plain data: the parts along its axis, where the head sits, the holes
// passed, the far end, the length), says its findings under its own codes, and gives back what it found, or
// { stop: true } where the screw's check ends with it.
const HOLE_TOL = 1e-3; // mm: a hole's width read off a mesh, held against a head's or a thread's
// A motion item's place (3 × 4 by rows): a direction turned by it, and the place as a 4 × 4 matrix by columns
const rowsTurn = (W, v) => [0, 1, 2].map((r) => W[4 * r] * v[0] + W[4 * r + 1] * v[1] + W[4 * r + 2] * v[2]);
const rowsToMat4 = (r) => [r[0], r[4], r[8], 0, r[1], r[5], r[9], 0, r[2], r[6], r[10], 0, r[3], r[7], r[11], 1];

// One entry of "fasten", refused by name before anything is measured, then read into the joint its screws are followed
// through: the screw, its parts, its hardware, the part it ends in when that is bought, the screws' axes, the holes
// the thread is held to
function jointOf(ctx, x, k) {
  const { F } = ctx,
    what = entryName(x, 'fasten', k),
    { fx, form } = screwNamed(ctx, x, what),
    entry = entryRead(ctx, x, what, fx, form),
    figures = figuresGiven(ctx, x, what, fx),
    kit = hardwareGiven(ctx, x, what, { fx, form, ...entry });
  const R = Math.max(kit.head?.across ?? fx.major, kit.washer?.diameter ?? 0, fx.major * 2.2) / 2 + 1.5;
  const J = { ...ctx, k, x, what, fx, form, ...entry, ...figures, ...kit, R, ...mountOf(ctx, x) };
  J.axes = axesOf(J);
  const through = entry.through;
  J.label = x.note || (through.length ? `${through.join(' and ')} to ${x.into}` : `in ${x.into}`);
  J.rel = {
    index: k,
    what,
    label: J.label,
    screw: String(x.screw),
    thread: fx.thread,
    form,
    through,
    into: x.into,
    screws: [],
    general: [],
  };
  if (!J.axes.length)
    J.rel.general.push({
      code: 'fasten.holes',
      level: 'fail',
      text: `no holes found in ${x.holes} that lead on to ${[...through, x.into].filter((n) => n !== x.holes).join(' or ') || 'another part'}: draw them with v.fixings, or place each screw with "at"`,
    });
  J.unread = new Set(); // (the members whose own material name was said unknown)
  const drawn = (kind) => holeDrawn(F, fx, kind);
  J.clr = { close: drawn('close'), normal: drawn('clearance'), loose: drawn('loose') };
  J.sizeTol = FASTEN.size.value;
  // the printer's hole_comp, as a printed clearance hole rests on it (null where the printer's is 0)
  J.compRest = (J.clr.normal ?? drawn('tap'))?.rests.find((q) => /hole_comp$/.test(q.name)) ?? null;
  // A circuit board's holes are drilled by its fab, not printed: held to the thread's clearance holes as they stand
  const drilled = (n) =>
    typeof fx.figures[n]?.value === 'number'
      ? { diameter: fx.figures[n].value, nominal: fx.figures[n].value, comp: 0, basis: { rule: `${fx.set}.${n}` } }
      : null;
  J.clrDrilled = { close: drilled('clearance_close'), normal: drilled('clearance'), loose: drilled('clearance_loose') };
  return J;
}
// The hole @rulecad/fixings draws for the screw's thread, of a kind, or null where its rule set has none
function holeDrawn(F, fx, kind) {
  try {
    return F.holeModel(fx, { kind });
  } catch {
    return null;
  }
}
// The screw, by its name: refused where it is no screw, or a printed bolt finer than the printer prints. Its head's form
function screwNamed({ F, material }, x, what) {
  let fx;
  try {
    fx = F.fixingModel(String(x.screw), {}, { anyLength: true });
  } catch (e) {
    throw new Error(`${what}: ${e.message}`);
  }
  if (!['screw', 'thread'].includes(fx.item))
    throw new Error(
      `${what}: "screw" names a screw by its thread and head ("M3 cap", "M4x12 button"): ${x.screw} is ${/^[aeiou]/.test(fx.item) ? 'an' : 'a'} ${fx.item}`,
    );
  // a printed bolt ("M8x20 hex printed"): refused by name where its thread is finer than the printer prints
  if (fx.printed) {
    try {
      F.printedBoltModel(fx, { length: fx.length ?? 20, material });
    } catch (e) {
      throw new Error(`${what}: ${e.message.replace(/^printedBoltModel: /, '')}`);
    }
  }
  return { fx, form: fx.head?.form ?? (fx.made.heads.includes('cap') ? 'cap' : fx.made.heads[0]) };
}
// The parts the screw joins, in order from under its head, refused by name where they are not there or the entry
// contradicts itself: { through, slotAt, members, yoke, wantNut }
function entryRead({ s, ids, parts }, x, what, fx, form) {
  const through = x.through || [];
  if (!Array.isArray(through))
    throw new Error(`${what}: "through" lists the parts the screw passes, in order from under its head (["bracket"])`);
  if (typeof x.into !== 'string' || !x.into) throw new Error(`${what}: "into" names the part the screw ends in`);
  const slotAt = slotInto(s, x.into, what); // (into a slot on a beam: a slot nut under its lips)
  const members = [...through, x.into].map((n, j) => {
    const ps = pickParts(parts, slotAt && j === through.length ? slotAt.item : n);
    if (!ps.length) throw new Error(`${what}: no part "${n}" (items: ${ids.join(', ')})`);
    return { name: n, parts: ps };
  });
  // A yoke (a screw through one cheek, what lies between, into the other) or a split clamp (across its own slot)
  const yoke = through.length > 0 && through[0] === x.into;
  if (yoke && x.holes != null)
    throw new Error(
      `${what}: a screw that ends in ${x.into}, the part under its head, is placed with "at": an anchor on each screw's axis, pointing from the head into the part`,
    );
  if ((x.at == null) === (x.holes == null))
    throw new Error(
      `${what}: give "at" (an anchor for each screw: ["${top(through[0] ?? x.into)}.h1"]) or "holes" (a part whose holes are the screws' places), one of the two`,
    );
  if (slotAt && x.nut != null && x.nut !== true && !NUT_KINDS.includes(x.nut))
    throw new Error(
      `${what}: into a slot, "nut" is the slot nut's kind, ${NUT_KINDS.join(', ')}, or true for the strongest made for the slot (got ${JSON.stringify(x.nut)})`,
    );
  if (!slotAt && x.nut != null && x.nut !== false && x.nut !== true && !NUTS.includes(x.nut))
    throw new Error(
      `${what}: "nut" is true (a hexagon nut) or ${NUTS.join(', ')} (got ${JSON.stringify(x.nut)})${NUT_KINDS.includes(x.nut) ? `: a ${x.nut} nut goes in a beam's slot, so "into" names the slot (x1.top)` : ''}`,
    );
  const wantNut = slotAt ? null : x.nut === true ? 'hex' : x.nut || null;
  if (form === 'set' && (through.length || wantNut || x.washer))
    throw new Error(`${what}: a set screw goes into one part whole: give it "into" alone (no through, nut or washer)`);
  if (form !== 'set' && !through.length)
    throw new Error(
      `${what}: "through" names what the screw holds down, the part under its head: only a set screw has none`,
    );
  return { through, slotAt, members, yoke, wantNut };
}
// The placed parts a name stands for, a support among them passed over
const pickParts = (parts, n) => parts.filter((p) => isNamed(p, n) && p.role !== 'support');
// The length and the torque the entry gives, refused where they are no length or torque: { given, torque }
function figuresGiven({ s, F }, x, what, fx) {
  const given = fx.length ?? (x.length != null ? s.num(x.length) : null);
  if (fx.length != null && x.length != null && Math.abs(s.num(x.length) - fx.length) > 1e-9)
    throw new Error(`${what}: ${x.screw} gives the length, and "length" says ${s.num(x.length)}: give it once`);
  if (given != null && !(given > 0))
    throw new Error(`${what}: "length" is the screw's length, above 0 mm (got ${given})`);
  const torque = x.torque != null ? s.num(x.torque) : null;
  if (torque != null && !(torque > 0))
    throw new Error(`${what}: "torque" is the tightening torque, above 0 N m (got ${torque})`);
  // @rulecad/fixings refuses a tightening under a hundredth of a full one (under 0.0005 N m where the screw has no
  // proof load) as a figure in the wrong unit (issue #493): held to it here, in N m, so the design is told in its own
  // unit, not left with its seat unchecked or a load check stopped by fixings' sentence in N·mm
  if (torque != null) {
    const full = fx.printed || fx.form === 'plastic' ? null : fullOf(F, fx).torque,
      least = Math.max(0.0005, full == null ? 0 : full / 100);
    if (torque < least)
      throw new Error(
        `${what}: "torque" is the tightening torque in N m, and ${torque} N m is under ` +
          (full == null
            ? 'half a thousandth of one (0.0005 N m), too little to tighten anything'
            : `a hundredth of the ${mm(full)} N m that tightens the ${fx.thread} screw fully: even finger tight is more`) +
          `. Give it in N m (a figure in N·mm is a thousand times the N m)`,
      );
  }
  return { given, torque };
}
// The head, the washer, the nut and the slot nut the entry asks for, refused by name where fixings has none:
// { head, washer, nutModel, slotNutM }
function hardwareGiven({ F }, x, what, { fx, form, slotAt, wantNut }) {
  let head = null,
    washer = null;
  if (form !== 'set') {
    const m = F.screwModel(fx, { length: fx.length ?? 10, head: form, anyLength: true });
    head = {
      form,
      across: m.headDiameter,
      height: m.headHeight,
      angle: fx.head?.angle ?? fx.figures.countersunk_angle?.value ?? 90,
    };
  }
  if (x.washer) {
    try {
      washer = F.washerModel(fx.thread);
    } catch (e) {
      throw new Error(`${what}: ${e.message}`);
    }
  }
  const nutModel = (kind) => F.nutModel(fx.thread, { kind });
  if (wantNut) {
    try {
      nutModel(wantNut);
    } catch (e) {
      throw new Error(`${what}: ${e.message}`);
    }
  }
  return { head, washer, nutModel, slotNutM: slotNutAt(x, what, fx, form, slotAt) };
}
// the slot nut: the one made for the slot's family and the thread, of the kind asked (the strongest where none is)
function slotNutAt(x, what, fx, form, slotAt) {
  if (!slotAt) return null;
  if (form === 'set')
    throw new Error(
      `${what}: a set screw goes into one part whole: into a slot, give a screw with a head ("${fx.thread} button")`,
    );
  try {
    return nutFor(slotAt.beam.profile, slotAt.places[0].name, fx.thread, {
      ...(typeof x.nut === 'string' ? { kind: x.nut } : {}),
      given: givenFor(framesContext(), slotAt.beam.profile.name),
    });
  } catch (e) {
    throw new Error(`${what}: ${String(e.message).replace(/^nutFor: /, '')}`);
  }
}
// A motor item ends the screws in its own tapped mounting holes, which its light solid does not draw; so does a bought
// part whose rule set gives tapped mounting holes (a supply's), held to the reach its maker allows:
// { drive, boughtMount, Wm } (Wm: the drive's place, null where the screw goes into neither)
function mountOf({ s, ids, worlds }, x) {
  const o = s.objects.find((q) => q.id === top(x.into) && q.bought?.mount?.thread),
    k2 = o ? ids.indexOf(o.id) : -1;
  const boughtMount =
    o && k2 >= 0
      ? {
          id: o.id,
          item: k2,
          model: {
            name: o.bought.set,
            mount: {
              thread: o.bought.mount.thread,
              holes: o.bought.mount.holes,
              depth: o.bought.mount.reach,
              reach: true,
            },
          },
        }
      : null;
  const drive = (s.motion.drives || []).find((d) => d.id === top(x.into)) ?? boughtMount;
  return { drive, boughtMount, Wm: drive ? worlds[drive.item] : null };
}
// The drive's tapped mounting hole a screw's axis (O, D) goes into, or null
function onMount({ drive, Wm }, O, D) {
  if (!drive?.model.mount?.thread || !drive.model.mount.holes?.length) return null;
  const q = [O[0] - Wm[3], O[1] - Wm[7], O[2] - Wm[11]],
    l = [Wm[0] * q[0] + Wm[4] * q[1] + Wm[8] * q[2], Wm[1] * q[0] + Wm[5] * q[1] + Wm[9] * q[2]];
  if (Math.abs(Math.abs(dot(unit(D), [Wm[2], Wm[6], Wm[10]])) - 1) > 1e-6) return null;
  const h = drive.model.mount.holes.find(([hx, hy]) => Math.hypot(l[0] - hx, l[1] - hy) <= FASTEN.align.value);
  return h
    ? {
        at: h,
        thread: drive.model.mount.thread,
        depth: drive.model.mount.depth,
        model: drive.model.name,
        reach: !!drive.model.mount.reach,
      }
    : null;
}
// The screws' axes: an anchor each, or the holes of a part. Each { name, O, D }: a point on it and its way
function axesOf(J) {
  const { s, x, k, worlds } = J;
  if (x.at)
    return s.motion.fasten[k].map((anchor, i) => {
      const fr = anchor.frame,
        P = [fr[3], fr[7], fr[11]],
        Z = [fr[2], fr[6], fr[10]];
      return {
        name: anchor.name ?? `screw ${i + 1}`,
        O: anchor.item < 0 ? P : rowsAt(worlds[anchor.item], P),
        D: unit(anchor.item < 0 ? Z : rowsTurn(worlds[anchor.item], Z)),
      };
    });
  const ps = pickParts(J.parts, x.holes);
  if (!ps.length) throw new Error(`${J.what}: "holes" names a part: no part "${x.holes}" (items: ${J.ids.join(', ')})`);
  const others = J.members.filter((m) => !m.parts.some((p) => ps.includes(p)));
  return ps.flatMap((p) => holeAxes(J, p, others));
}
// The holes of one part that are screws' places: those whose axis goes on to another part of the joint
function holeAxes(J, p, others) {
  const { s, fx, head, R, drive } = J,
    board = s.objects.find((o) => o.id === p.leaf)?.built?.circuit;
  const local = board
    ? board
        .filter((e) => e.type === 'pcb_hole' && !e.pcb_component_id)
        .map((h) => ({ at: [h.x, h.y, 0], axis: [0, 0, 1], d: h.hole_diameter }))
    : holesIn(p).filter(
        (h) => h.d >= fx.major * 0.6 && h.d <= Math.max((head?.across ?? fx.major * 2) + 1, fx.major * 1.6),
      );
  const axes = [];
  for (const h of local) {
    const O = vec3.transform([0, 0, 0], h.at, p.m),
      e = vec3.transform([0, 0, 0], add(h.at, h.axis), p.m),
      D = unit([e[0] - O[0], e[1] - O[1], e[2] - O[2]]);
    // a hole of this part is a screw's place where its axis goes on to another part of the joint
    if (others.length && !others.some((m) => reach(along(m.parts, O, D, R, false)))) continue;
    if (drive && !onMount(J, O, D)) continue; // (into a motor: only its mounting holes, not the hole its boss sits in)
    axes.push({
      name: `hole at ${mm(h.at[0])}, ${mm(h.at[1])}${Math.abs(h.at[2]) > 1e-6 && !board ? `, ${mm(h.at[2])}` : ''}`,
      O,
      D,
    });
  }
  return axes;
}
// What a member is made of: the project's plastic for a printed part, its own word for a reference
function materialOf(J, m) {
  const { s, F, fx, material } = J,
    p = m.parts[0],
    bm = s.objects.find((o) => o.id === p.leaf)?.beam;
  if (bm) {
    return { name: bm.material?.name ?? null, cls: classOfStock(bm.material), known: false };
  } // (a beam: its alloy, by the class of its modulus)
  const own = s.objects.find((o) => o.id === p.leaf)?.built?.object?.material;
  const name = own ? String(own).trim().toLowerCase() : p.role === 'reference' ? null : material;
  if (!name) return { name: null, cls: null, known: false };
  const got = materialRead(F, fx, name);
  if (got) return { ...got, known: true };
  // (a name nobody can read: a printed part is taken for plastic, a reference for nothing, and an own name is
  // said in the relation's findings, once for each part, rather than judged as plastic without a word)
  if (own && !J.unread.has(m.name)) {
    J.unread.add(m.name);
    J.rel.general.push({
      code: 'fasten.material',
      level: 'warn',
      text: `${m.name} is said to be made of "${own}", which is no material the screw check knows, so ${p.role === 'reference' ? 'its thread and seat are not judged' : 'its thread and seat are judged as plastic'}: name a material the kit has (${MATERIALS.join(', ')}), its class (${MATERIAL_CLASSES.join(', ')}), or a rule set of the workspace's`,
    });
  }
  return { name, cls: p.role === 'reference' ? null : 'plastic', known: false };
}
// A circuit's holes, a bought board's, or any reference's, are drilled, not printed: v.fixings draws a reference's holes
// with no hole compensation (lib/fixings.mjs)
const isBoard = (s, m) =>
  m.parts.some((p) => {
    const o = s.objects.find((q) => q.id === p.leaf);
    return o?.built?.circuit || o?.bought?.part === 'board' || o?.role === 'reference';
  });

// One screw of a joint, along one axis (an anchor's, or a hole's), followed through the stages: what each finds is
// kept for the next, and its findings go in sc.found under their codes
function screwOf(J, ax, i) {
  const sc = { index: i, name: ax.name, found: {}, hardware: [] };
  J.rel.screws.push(sc);
  const S = { sc, ax };
  for (const stage of SCREW_STAGES) {
    const got = stage.run(J, S, stageSay(sc, stage));
    if (got?.stop) return;
    Object.assign(S, got);
  }
}
/**
 * The say a stage is given for one screw: `say(code, level, text, values)` puts a finding in sc.found under its code,
 * which must be one of the stage's own (SCREW_STAGES), so that no finding is said under a code CODES lacks.
 * @param {{ found: object }} sc the screw @param {{ name: string, codes: string[] }} stage
 * @returns {(code: string, level: string, text: string, values?: object) => void}
 */
export function stageSay(sc, stage) {
  return (code, level, text, values) => {
    if (!stage.codes.includes(code))
      throw new Error(`fasten: the ${stage.name} stage says ${code}, which is not among its codes (SCREW_STAGES)`);
    (sc.found[code] ||= []).push({ level, text, ...(values ? { values } : {}) });
  };
}
const STOP = { stop: true };
const onAxis = (S, z) => add(S.O, S.D, z); // (the point z along the screw from O, the way it goes)
// a stretch's hole off the screw's axis, by the distance to its centre, where it is round and that is known
const offAxis = (seg) => (seg.a.loop?.offset != null && seg.a.loop.shape === 'round' ? seg.a.loop.offset : null);
const solidSays = (r, seg) => {
  const o = offAxis(seg);
  return `the axis meets solid ${r.name} ${mm(seg.z1 - seg.z0)} mm deep${o != null ? `: its nearest hole is ${mm(o)} mm from the axis` : ': no hole lies near'}`;
};
// a hole's width in a stretch: a round hole's diameter as drawn, else twice the room round the axis
const holeSize = (seg) =>
  seg.a.loop.shape === 'round' && seg.a.loop.d != null
    ? Math.min(seg.a.loop.d, seg.b.loop?.d ?? Infinity)
    : 2 * Math.min(seg.a.free, seg.b.free);

// Stage "axis": which way the screw goes, from the part under its head towards the part it ends in (a set screw: against
// its anchor). A yoke or a split clamp ends the screw in the part under its head: its first stretch of material from the
// head is that side, the rest the far side, and the anchor's axis says the way (from the head into the part).
// Gives { flip, O, D, runs, A, B }: runs the members in order, each with its stretches along the axis (segs) and its
// reach; A the part under the head (null for a set screw), B the part it ends in
function axisStage(J, S, say) {
  const { members, yoke, x, R } = J,
    { sc, ax } = S;
  const raw = members.map((m, j) => reachOf(J, m, yokeSide(J, j, along(m.parts, ax.O, ax.D, R, false))));
  const missing = members.filter((_, j) => !raw[j]);
  sc.at = ax.O;
  sc.between = [ax.O, ax.O];
  if (missing.length) {
    say(
      'fasten.holes',
      'fail',
      `${missing.map((m) => m.name).join(' and ')} ${missing.length > 1 ? 'are' : 'is'} nowhere on the screw's axis (nothing of ${missing.length > 1 ? 'them' : 'it'} within ${mm(R)} mm of it)${yoke ? `: a screw that ends in ${x.into}, the part under its head, goes through one side of it and into the other, along its anchor's axis` : ': the parts are not where the joint needs them'}`,
    );
    return STOP;
  }
  const mid = (r) => (r[0] + r[1]) / 2,
    flip = yoke ? false : members.length > 1 ? screwFlips(raw[0], raw.at(-1)) : true;
  const D = flip ? ax.D.map((c) => -c) : ax.D,
    O = ax.O;
  const runs = members.map((m, j) => ({ ...m, segs: yokeSide(J, j, along(m.parts, O, ax.D, R, flip)) }));
  for (const r of runs) r.reach = reachOf(J, r, r.segs);
  const order = runs.slice(1).find((r, j) => mid(r.reach) < mid(runs[j].reach));
  if (order) {
    say(
      'fasten.holes',
      'fail',
      `${order.name} lies before ${runs[runs.indexOf(order) - 1].name} along the screw: "through" lists the parts in order from under the head, and "into" comes last`,
    );
    return STOP;
  }
  return { flip, O, D, runs, A: J.through.length ? runs[0] : null, B: runs.at(-1) };
}
// (a yoke's end parts: the first member's side is its first stretch of material from the head, the last's the rest)
function yokeSide({ yoke, members }, j, segs) {
  if (!yoke || (j !== 0 && j !== members.length - 1)) return segs;
  const on = (seg) => seg.solid || seg.hole,
    i = segs.findIndex(on);
  let e = i;
  while (e >= 0 && e < segs.length && on(segs[e])) e++;
  return i < 0 ? segs : j === 0 ? segs.slice(0, e) : segs.slice(e);
}
// (a beam is open along the axis where a slot, its bore and an access hole meet: it is on the axis where any of it lies within R)
const isBeam = (s, m) => m.parts.some((p) => s.objects.find((o) => o.id === p.leaf)?.beam);
function reachOf({ s, R }, m, segs) {
  return isBeam(s, m)
    ? reach(segs.map((g) => (Math.min(g.a.free, g.b.free) < R - 1e-6 ? { ...g, solid: true } : g)))
    : reach(segs);
}

// Stage "stack": the parts held face to face along the screw (stackSays); a yoke holds what lies between its cheeks
function stackStage(J, S, say) {
  const { s, yoke } = J;
  if (!yoke) stackSays(S.runs, J.R, s.a.fits, s.num, say, (z0, z1) => beamAcross(J, S, z0, z1));
}
// The beam that is not one of the members whose material within R runs the whole way from one face (z0) to the next (z1)
function beamAcross({ s, parts, members, R }, { O, ax, flip }, z0, z1) {
  for (const id of new Set(parts.filter((p) => s.objects.find((o) => o.id === p.leaf)?.beam).map((p) => p.item)))
    if (!members.some((m) => m.parts.some((p) => p.item === id))) {
      const segs = along(
        parts.filter((p) => p.item === id),
        O,
        ax.D,
        R,
        flip,
      ).filter((g) => g.solid || Math.min(g.a.free, g.b.free) < R - 1e-6);
      let z = z0 + FASTEN.stack.value;
      for (const g of segs) if (g.z0 <= z + EPS && g.z1 > z) z = g.z1;
      if (z >= z1 - FASTEN.stack.value) return id;
    }
  return null;
}

// Stage "head": where the head sits, the first place the hole comes in under the head's width (on a beam's slot: on or
// under its lips). Gives { lips, zSeat, cone, flat, proud, bore0, zHead }: zSeat where the head (or its washer) bears,
// cone the countersink's stretch, flat whether the seat is square to the axis, proud how far a countersunk head
// stands over a hole too narrow for it, bore0 the stretch of A the seat is on, zHead the underside of the head
function headStage(J, S, say) {
  const { s, x, fx, washer, given } = J,
    { A, B, sc } = S;
  const lips = x.lips ? lipsOf(s, x.lips, fx) : null;
  const seat = !A
    ? { zSeat: B.reach[0], cone: null, flat: true, proud: 0, bore0: 0 }
    : lips
      ? seatOnLips(J, S, say, lips)
      : seatInHole(J, S, say);
  if (!seat) return STOP;
  const wt = washer ? washer.thickness : 0,
    zHead = seat.zSeat - wt;
  sc.at = onAxis(S, zHead);
  sc.between = [onAxis(S, zHead), onAxis(S, zHead + (given ?? fx.major * 3))];
  return { lips, ...seat, zHead };
}
// (a stretch between a slot's lips, narrower than the head: open along the beam, so not a hole)
const narrowFor = (headR) => (seg) => !seg.solid && Math.min(seg.a.free, seg.b.free) < headR - HOLE_TOL;
// A head in or on a beam's slot: { zSeat, cone, flat, proud, bore0 }, or null where the slot has no lips there (said)
function seatOnLips(J, S, say, lips) {
  const { A } = S,
    narrow = narrowFor(J.head.across / 2);
  if (lips.inside) {
    // a head inside a beam's slot (a blind join): it sits under the lips, the last narrow stretch of the part before the far end
    let n = A.segs.length - 1;
    while (n >= 0 && !narrow(A.segs[n])) n--;
    while (n > 0 && narrow(A.segs[n - 1])) n--;
    if (n >= 0) return { zSeat: A.segs[n].z0, cone: null, flat: true, proud: 0, bore0: n };
    say('fasten.holes', 'fail', `${A.name}'s slot has no lips on the screw's axis for its head to sit under`);
    return null;
  }
  // a head on a beam's slot from outside (an end-tap join): it sits on the lips, the first narrow stretch from the head
  const n = A.segs.findIndex(narrow);
  if (n >= 0 && !A.segs.slice(0, n).some((seg) => seg.solid))
    return { zSeat: A.segs[n].z0, cone: null, flat: true, proud: 0, bore0: n };
  say('fasten.holes', 'fail', `${A.name}'s slot has no lips on the screw's axis for its head to sit on`);
  return null;
}
// A head on a part's own hole: { zSeat, cone, flat, proud, bore0 }, or null where the axis meets solid first or no hole
// lies under the head (said)
function seatInHole(J, S, say) {
  const { form, head } = J,
    { A } = S,
    headR = head.across / 2;
  for (const [n, seg] of A.segs.entries()) {
    if (seg.solid) {
      say('fasten.holes', 'fail', solidSays(A, seg));
      return null;
    }
    if (!seg.hole) continue;
    const fa = seg.a.free,
      fb = seg.b.free;
    if (fa >= headR - HOLE_TOL && fb >= headR - HOLE_TOL) continue; // (a counterbore: the head goes down it)
    // (a cone that narrows past the head's width: a countersink)
    if (fa >= headR - HOLE_TOL)
      return {
        zSeat: seg.z0 + ((fa - headR) / (fa - fb)) * (seg.z1 - seg.z0),
        cone: seg,
        flat: false,
        proud: 0,
        bore0: n,
      };
    if (form === 'countersunk') {
      // a countersunk head on a hole narrower than itself: it rides high
      const slope = fa > fb + HOLE_TOL ? (fa - fb) / (seg.z1 - seg.z0) : Math.tan(((head.angle / 2) * Math.PI) / 180),
        proud = (headR - fa) / slope;
      return { zSeat: seg.z0 - proud, cone: fa > fb + HOLE_TOL ? seg : null, flat: false, proud, bore0: n };
    }
    return { zSeat: seg.z0, cone: null, flat: true, proud: 0, bore0: n };
  }
  say('fasten.holes', 'fail', `${A.name} has no hole on the screw's axis for its head to sit on`);
  return null;
}

// Stage "passed": each part passed through has a hole all the way, wide enough for the thread, on the axis. Gives
// { cl, worst, bad }: cl each part's hole (its name, its narrowest width d and the room in it, or the slot's lips),
// worst the farthest any hole lies off the axis, bad whether any part fails
function passedStage(J, S, say) {
  const cl = [];
  let worst = 0,
    bad = false;
  for (const [j, r] of S.runs.slice(0, -1).entries()) {
    const segs = r.segs.filter((seg, n) => (j ? true : n >= S.bore0) && seg !== S.cone && seg.z1 > S.zSeat + HOLE_TOL),
      stop = segs.find((seg) => seg.solid);
    if (stop) {
      say('fasten.holes', 'fail', solidSays(r, stop));
      bad = true;
      continue;
    }
    if (j === 0 && S.lips) {
      cl.push({ name: r.name, d: S.lips.opening, lips: S.lips });
      continue;
    } // (between a slot's lips: open along the beam)
    const holes = segs.filter((seg) => seg.hole);
    if (!holes.length) {
      say('fasten.holes', 'fail', `${r.name} has no hole on the screw's axis`);
      bad = true;
      continue;
    }
    const narrow = holes.reduce((m, seg) => (holeSize(seg) < holeSize(m) ? seg : m), holes[0]),
      d = holeSize(narrow);
    for (const seg of holes) {
      const o = offAxis(seg);
      if (o != null && o > worst) worst = o;
      if (o != null && o > FASTEN.align.value) {
        say('fasten.holes', 'fail', `${r.name}'s hole is ${mm(o)} mm off the screw's axis: the holes do not line up`, {
          distance: r3(o),
        });
        bad = true;
        break;
      }
    }
    cl.push({ name: r.name, d, free: 2 * Math.min(narrow.a.free, narrow.b.free), board: isBoard(J.s, r) });
  }
  return { cl, worst, bad };
}

// Stage "far end": the hole in the part the screw ends in, from its mouth; or, into a slot, the slot nut under its lips
// (slotEnd); or a bought part's own tapped mounting hole. Then the axis is passed where every part was found on it.
// Gives { end, worst, bad, refused }: end what holds the screw there as measured (its mouth, width d, depth, whether it
// is blind, a seat on its far side), or null; refused, where the mounting hole is of another thread, what the end
// stage says of it
function farEndStage(J, S, say) {
  const { x, fx, through, slotAt, drive, boughtMount } = J,
    { B, O, D } = S,
    first = B.segs.find((seg) => seg.solid || seg.hole);
  let { worst, bad } = S,
    end = null,
    refused = null;
  const mh = !slotAt && (first?.solid || (first?.hole && drive && drive === boughtMount)) ? onMount(J, O, D) : null; // (a bought part may draw its tapped holes: a rail's carriage)
  if (slotAt) end = slotEnd(J.s, slotAt, J.slotNutM, { B, O, D, x, fx, cl: S.cl, clr: J.clr, say, sc: S.sc });
  else if (mh) {
    if (mh.thread !== fx.thread) {
      refused = `${x.into}'s mounting holes are ${mh.thread} threads, and the screw is ${fx.thread}: use ${an(mh.thread)} ${mh.thread} screw`;
      bad = true;
    } else
      end = {
        mouth: first.z0,
        d: fx.major,
        free: fx.major,
        depth: mh.depth,
        blind: true,
        far: first.z0 + mh.depth,
        pocket: null,
        main: first,
        motor: mh,
      };
  } else if (first.solid) {
    const o = offAxis(first);
    say(
      'fasten.holes',
      'fail',
      `${solidSays(B, first)}${o != null ? ': the holes do not line up' : ''}`,
      o != null ? { distance: r3(o) } : undefined,
    );
    bad = true;
  } else {
    end = holeEnd(B, first);
    const o = offAxis(end.main);
    if (o != null && o > worst) worst = o;
    if (o != null && o > FASTEN.align.value) {
      say('fasten.holes', 'fail', `${B.name}'s hole is ${mm(o)} mm off the screw's axis: the holes do not line up`, {
        distance: r3(o),
      });
      bad = true;
    }
  }
  if (!bad)
    say(
      'fasten.holes',
      'pass',
      `one axis from under the head ${through.length ? `through ${through.join(', ')} ` : ''}into ${x.into}${worst > 1e-4 ? ` (the holes within ${mm(worst)} mm of it)` : ''}`,
      { distance: r3(worst) },
    );
  return { end, worst, bad, refused };
}
// The far end as a hole in B, from its first stretch with a hole: past a lead-in at its mouth, its main stretch, how deep
// it goes before it narrows or meets solid, and a seat drawn on its far side for a nut (pocket)
function holeEnd(B, first) {
  const n0 = B.segs.indexOf(first),
    mouth = first.z0;
  let n = n0;
  while (B.segs[n]?.hole && B.segs[n].a.free > B.segs[n].b.free + HOLE_TOL) n++; // (a lead-in at the mouth)
  const main = B.segs[n]?.hole ? B.segs[n] : first,
    d = holeSize(main),
    free = Math.min(main.a.free, main.b.free);
  let stop = main.z1,
    pocket = null,
    blind = false,
    m = B.segs.indexOf(main) + 1;
  for (; m < B.segs.length; m++) {
    const seg = B.segs[m];
    if (seg.solid) {
      blind = true;
      break;
    }
    if (!seg.hole) {
      // a slot open to the side across the screw, the hole going on past it: a nut's slot (v.fixings.nutTrap)
      if (!pocket && seg.a.free > free + 0.3 && same(seg.a, seg.b) && B.segs.slice(m + 1).some((s) => s.hole))
        pocket = seg;
      continue;
    }
    if (Math.min(seg.a.free, seg.b.free) < free - HOLE_TOL) {
      blind = true;
      break;
    } // (it narrows: a hole's point, a step)
    if (seg.a.free > free + 0.3 && same(seg.a, seg.b) && !pocket) pocket = seg; // (it widens to a seat on the far side)
    if (!pocket) stop = seg.z1;
  }
  return {
    mouth,
    d,
    free: 2 * free,
    depth: (blind ? B.segs[m].z0 : stop) - mouth,
    blind,
    far: B.reach[1],
    pocket,
    main,
  };
}

// Stage "clearance": what each hole passed measures, against the thread's clearance hole as drawn on this printer (as
// drilled, on a circuit board), or between a slot's lips
function clearanceStage(J, S, say) {
  const { fx, clr } = J,
    { cl } = S;
  if (!cl.length) return;
  if (!clr.normal) {
    say(
      'fasten.clearance',
      'info',
      `${fx.thread} has no clearance hole in its rule set (${fx.set}): the holes it passes are not held to one`,
    );
    return;
  }
  for (const c of cl) {
    if (c.lips) lipsClearanceSays(J, c, say);
    else holeClearanceSays(J, c, say);
  }
}
// a slot's opening: the screw passes between its lips, so it is a slot, not a clearance hole, by design
function lipsClearanceSays({ fx }, c, say) {
  const values = { opening: c.lips.opening, major: fx.major };
  if (c.lips.opening < fx.major)
    say(
      'fasten.clearance',
      'fail',
      `${c.name}'s slot opens ${mm(c.lips.opening)} mm, narrower than ${an(fx.thread)} ${fx.thread} screw (${mm(fx.major)} mm): it does not pass between the lips`,
      values,
    );
  else
    say(
      'fasten.clearance',
      'pass',
      `${an(fx.thread)} ${fx.thread} screw passes between the lips of ${c.name}'s slot, ${mm(c.lips.opening)} mm apart (${c.lips.slot}.opening): it slides along the slot until tightened`,
      values,
    );
}
function holeClearanceSays(J, c, say) {
  const { fx, printer, sizeTol } = J,
    clr = c.board && J.clrDrilled.normal ? J.clrDrilled : J.clr,
    as = c.board && J.clrDrilled.normal ? 'as drilled' : 'as drawn';
  const lo = (clr.close ?? clr.normal).diameter,
    hi = (clr.loose ?? clr.normal).diameter,
    want = clr.normal,
    basis = `${want.basis.rule} ${mm(want.nominal)} mm${want.comp ? ` and ${printer}.hole_comp ${mm(want.comp)} mm` : ''}`;
  const values = { diameter: r3(c.d), wanted: want.diameter, least: lo, most: hi };
  if (c.d < lo - sizeTol)
    say(
      'fasten.clearance',
      'fail',
      `${c.name}'s hole measures ${mm(c.d)} mm where ${an(fx.thread)} ${fx.thread} screw passes through: a clearance hole should be ${mm(want.diameter)} mm ${as} (${basis}), ${mm(lo)} mm at the closest`,
      values,
    );
  else if (c.d > hi + sizeTol)
    say(
      'fasten.clearance',
      'warn',
      `${c.name}'s hole measures ${mm(c.d)} mm, wider than the loosest clearance hole for ${fx.thread}, ${mm(hi)} mm ${as}: the screw does not place the part, and the head has less to sit on (${mm(want.diameter)} mm is the normal hole)`,
      values,
    );
  else
    say(
      'fasten.clearance',
      'pass',
      `${c.name}'s hole measures ${mm(c.d)} mm, ${an(fx.thread)} ${fx.thread} clearance hole ${as} (${Math.abs(c.d - want.diameter) <= sizeTol ? basis : `between the close ${mm(lo)} mm and the loose ${mm(hi)} mm; the normal hole is ${mm(want.diameter)} mm`})`,
      values,
    );
}

// Stage "end": what holds the screw at the far end: a slot nut, a bought part's own thread, a nut given or seated, a
// beam's tapped end, or a hole drawn for the thread (a pilot, a hole to tap, an insert's, a thread drawn to print).
// The far end as found is completed in place (its kind, its nut, its insert, the hole the thread is in); the screw's
// check stops here where nothing is known to hold it, or the far end could not be followed
function endStage(J, S, say) {
  const { end } = S;
  if (S.refused) {
    say('fasten.end', 'fail', S.refused);
    return STOP;
  }
  if (!end) return STOP;
  const kinds = endKinds(J),
    isClearance = isClearanceHole(J, end.d),
    endValues = { diameter: r3(end.d), depth: r3(end.depth) };
  const seatNut = end.pocket && !end.blind ? seatNutOf(J, end) : null;
  if (end.slot) endInSlot(J, end, say);
  else if (end.motor) {
    end.kind = 'tap';
    say(
      'fasten.end',
      'pass',
      end.motor.reach
        ? `ends in ${J.x.into}'s own ${J.fx.thread} thread, which its maker allows a screw ${mm(end.depth)} mm into (${end.motor.model}.mount_hole_reach)`
        : `ends in ${J.x.into}'s own ${J.fx.thread} thread, ${mm(end.depth)} mm deep (${end.motor.model}.mount_hole_depth)`,
      endValues,
    );
  } else if (J.wantNut || seatNut) endOnNut(J, S, say, { seatNut, isClearance, endValues });
  else return endInHole(J, S, say, { kinds, isClearance, endValues });
}
// The holes fixings draws for a screw to end in, each with the words for it
function endKinds({ F, fx }) {
  return [
    ['pilot', 'a pilot the screw forms its own thread in'],
    ['tap', 'a hole to tap'],
    ['insert', "a heat-set insert's hole"],
  ]
    .map(([kind, says]) => ({ kind, says, hole: holeDrawn(F, fx, kind) }))
    .filter((c) => c.hole);
}
// Whether a hole d mm across is the thread's clearance hole, as drawn
const isClearanceHole = ({ clr, sizeTol }, d) =>
  clr.normal && d >= (clr.close ?? clr.normal).diameter - sizeTol && d <= (clr.loose ?? clr.normal).diameter + sizeTol;
// What the far end should be, in words: the holes fixings draws for the screw to end in, and a nut where it has one
const endOptions = (J, kinds) =>
  [
    ...kinds.map((c) => `${c.says} (${mm(c.hole.diameter)} mm)`),
    ...(J.fx.made.nuts.length ? ['a nut\'s seat on a clearance hole, or a clearance hole with "nut"'] : []),
  ].join(', ');
// a seat drawn on the far side: whose nut is it. { kind, model, across }, or null
function seatNutOf({ nutModel, wantNut }, end) {
  const sh = end.pocket.a.loop.shape,
    across = sh === 'hex' || sh === 'square' ? end.pocket.a.loop.flats : 2 * end.pocket.a.free;
  let seatNut = null;
  for (const kind of sh === 'square' ? ['square'] : ['hex', 'lock']) {
    try {
      const n = nutModel(kind);
      if (across >= n.flats - 0.05 && across <= n.flats + 1 && (!seatNut || wantNut === kind))
        seatNut = { kind, model: n, across };
    } catch {
      // (not a nut the fixings know: no nut seat of this kind)
    }
  }
  return seatNut;
}
// A slot nut under a beam's lips (slotEnd): the screw between the lips, and the nut
function endInSlot({ fx }, end, say) {
  const n = end.nut.model,
    warns = n.fits.filter((q) => q.level === 'warn' || q.level === 'fail'),
    notes = n.fits.filter((q) => q.level === 'info'),
    where = `${end.slot.item}'s ${end.slot.place} slot`;
  if (end.slot.opening < fx.major)
    say(
      'fasten.clearance',
      'fail',
      `${where} opens ${mm(end.slot.opening)} mm, narrower than ${an(fx.thread)} ${fx.thread} screw (${mm(fx.major)} mm): it does not pass between the lips`,
      { opening: end.slot.opening, major: fx.major },
    );
  else
    say(
      'fasten.clearance',
      'pass',
      `${an(fx.thread)} ${fx.thread} screw passes between the lips of ${where}, ${mm(end.slot.opening)} mm apart`,
      { opening: end.slot.opening, major: fx.major },
    );
  say(
    'fasten.end',
    warns.length ? 'warn' : 'pass',
    `ends in ${an(n.nutKind)} ${n.nutKind} nut under the lips of ${where}: ${n.name}, ${mm(end.thread)} mm of ${n.thread} thread from ${mm(end.zThr - end.mouth)} to ${mm(end.zThr - end.mouth + end.thread)} mm under the face, the slot's floor at ${mm(end.depth)} mm${n.entry === 'end' ? '. It goes in from an open end of the slot (frame.nut)' : '. It goes in through the opening, anywhere along the slot'}${warns.length || notes.length ? `. ${[...warns, ...notes].map((q) => q.text).join('; ')}` : ''}`,
    { thread: end.thread, floor: end.depth, height: n.height, tongue: n.tongueHeight },
  );
}
// A nut given, or seated in a pocket on the far side: it holds a screw that comes out of a clearance hole
function endOnNut(J, S, say, { seatNut, isClearance, endValues }) {
  const { x, wantNut, nutModel, clr, fx } = J,
    { end } = S,
    kind = wantNut ?? seatNut.kind,
    nm = nutModel(kind);
  if (end.blind)
    say(
      'fasten.end',
      'fail',
      `a nut is given, and ${x.into}'s hole is blind, ${mm(end.depth)} mm deep: a nut holds a screw that comes out of the far side`,
      endValues,
    );
  else if (!isClearance)
    say(
      'fasten.end',
      'fail',
      `a nut holds this screw, so ${x.into} is passed through: its hole measures ${mm(end.d)} mm, and a clearance hole should be ${mm(clr.normal?.diameter ?? fx.major)} mm as drawn`,
      endValues,
    );
  else {
    const zNut = end.pocket && seatNut ? end.pocket.z0 : end.far;
    end.kind = 'nut';
    end.nut = {
      kind,
      model: nm,
      z: zNut,
      seated: !!(end.pocket && seatNut),
      corner:
        end.pocket && seatNut && (end.pocket.a.loop.corner || end.pocket.a.loop.along) ? { seg: end.pocket } : null,
    };
    say(
      'fasten.end',
      'pass',
      `ends in ${an(nm.name)} ${nm.name} ${end.nut.seated ? `in its seat in ${x.into}, ${mm(seatNut.across)} mm across the flats for the nut's ${mm(nm.flats)} mm` : `on the far face of ${x.into}`}, past a ${mm(end.d)} mm clearance hole`,
      { ...endValues, flats: nm.flats },
    );
  }
}
// A hole in the part itself: a beam's tapped end bore, a printed beam's end, or a hole drawn for the thread
function endInHole(J, S, say, { kinds, isClearance, endValues }) {
  const { s, x, fx } = J,
    { end, B, O, D } = S;
  const bt = beamTap(s, B, O, D),
    pe = bt ? null : printedEnd(s, B, O, D);
  if (pe && pe.thread !== fx.thread) {
    say(
      'fasten.end',
      'fail',
      `${x.into}'s end ${pe.end} is printed with ${an(pe.thread)} ${pe.thread} ${pe.kind === 'nut' ? 'captive nut' : 'heat-set insert'} in place of a tap, and the screw is ${fx.thread}: use ${an(pe.thread)} ${pe.thread} screw (a printed foot takes it as "thread": "${pe.thread}")`,
      { thread: pe.thread },
    );
    return STOP;
  }
  if (bt && bt.thread !== fx.thread) {
    say(
      'fasten.end',
      'fail',
      `${x.into}'s bore ${bt.bore} is tapped ${bt.thread}, and the screw is ${fx.thread}: use ${an(bt.thread)} ${bt.thread} screw, or tap it ${fx.thread}`,
    );
    return STOP;
  }
  if (bt) {
    end.kind = 'tap';
    end.blind = bt.depth < bt.length - 1e-6;
    end.depth = Math.min(bt.depth, bt.length);
    end.beamTap = bt;
    say(
      'fasten.end',
      'pass',
      `ends in ${x.into}'s own ${bt.thread} thread, tapped ${mm(end.depth)} mm into its end bore ${bt.bore} (a machined tap, on its cut-and-drill sheet)`,
      { ...endValues, depth: r3(end.depth) },
    );
    return;
  }
  const hit = kinds
    .filter((c) => Math.abs(end.d - c.hole.diameter) <= J.sizeTol)
    .sort((p, q) => Math.abs(end.d - p.hole.diameter) - Math.abs(end.d - q.hole.diameter))[0];
  if (hit) return endInDrawnHole(J, S, say, { hit, endValues });
  const threaded = threadedEnd(J, end);
  if (threaded) return endInThread(J, S, say, endValues);
  if (isClearance)
    say(
      'fasten.end',
      'fail',
      `nothing holds the screw in ${x.into}: its hole measures ${mm(end.d)} mm, a clearance hole. The far end should be ${endOptions(J, kinds)}`,
      endValues,
    );
  else
    say(
      'fasten.end',
      'fail',
      `${x.into}'s hole measures ${mm(end.d)} mm, which is no hole for ${fx.thread}: the far end should be ${endOptions(J, kinds)}`,
      endValues,
    );
}
// A hole that is not round, its tips about the thread's size: a thread drawn to print (fixings' internal thread), or null
function threadedEnd({ F, fx }, end) {
  if (end.main.a.loop.shape === 'round') return null;
  try {
    const t = F.threadModel(fx, { internal: true, length: Math.max(end.depth, fx.pitch * 2) });
    if (end.free > fx.major - 2 * fx.pitch && end.free < fx.major + 1) return t;
  } catch {
    // (no thread the fixings know for it: the hole is read as plain)
  }
  return null;
}
// A hole drawn as fixings draws one for the screw to end in (hit: a pilot, a hole to tap, an insert's hole)
function endInDrawnHole(J, S, say, { hit, endValues }) {
  const { F, x, fx } = J,
    { end, B } = S;
  if (fx.printed && hit.kind === 'pilot') {
    // (a plastic bolt forms no thread in plastic: a pilot is for a bought thread-forming screw)
    say(
      'fasten.end',
      'fail',
      `${x.into}'s hole is ${hit.says} (${mm(end.d)} mm as drawn), and ${fx.name} is a printed bolt: a plastic thread cannot form its own thread in plastic. Print the thread in ${x.into} (v.fixings.hole('${fx.thread}', { kind: 'thread' })), or end it in a nut or a heat-set insert`,
      endValues,
    );
    return STOP;
  }
  end.kind = hit.kind;
  const basis = hit.hole.basis,
    trust =
      basis.kind === 'measured'
        ? 'measured'
        : basis.kind === 'spec'
          ? "a standard's figure"
          : `${/^[aeiou]/.test(basis.kind) ? 'an' : 'a'} ${basis.kind} figure`;
  // (a bought screw's thread in the hole: a printed bolt's strength is its own, printedBoltModel's)
  if (hit.kind !== 'insert' && !fx.printed)
    end.hole = threadHole(F, fx, {
      kind: hit.kind,
      d: end.d,
      drilled: isBoard(J.s, B),
      comp: J.compRest,
      tol: J.sizeTol,
    });
  say(
    'fasten.end',
    'pass',
    `ends in ${x.into}, in ${hit.says}: ${mm(end.d)} mm as drawn (${basis.rule}, ${trust}), ${end.blind ? `${mm(end.depth)} mm deep` : `through its ${mm(end.depth)} mm`}${end.hole ? `. The thread's strength is worked on ${end.hole.says}` : ''}`,
    end.hole ? { ...endValues, hole: end.hole.diameter } : endValues,
  );
  if (hit.kind === 'insert') {
    try {
      end.insert = F.insertModel(fx.thread);
    } catch {
      end.insert = null;
    }
  }
}
// A thread drawn to print: for this screw, or for a larger or a smaller one, whose teeth hold nothing known
function endInThread(J, S, say, endValues) {
  const { F, s, x, fx, sizeTol } = J,
    { end } = S,
    mate = fx.printed ? '' : ", mate: 'bought'";
  if (end.free >= fx.major - 1e-9) {
    // (a thread drawn for a larger screw: its tips stand clear of this one's crests, so its teeth hold nothing,
    // and fixings' stripping refuses the hole: issue #710. A printed bolt's crests are no wider than a bought
    // screw's, so its teeth reach nothing either: issue #749)
    say(
      'fasten.end',
      'fail',
      `${x.into}'s hole is a thread drawn to print whose tips are ${mm(end.free)} mm across, as wide as the ${fx.thread} screw (${mm(fx.major)} mm) or wider: its teeth do not reach the screw's thread, so nothing holds it. Draw the thread for this screw (v.fixings.hole('${fx.thread}', { kind: 'thread'${mate} })), or use the screw the thread is drawn for${seenFor(drawnFor(F, s.project, end.free, sizeTol, fx.thread))}`,
      endValues,
    );
    return STOP;
  }
  if (end.free < Math.min(...printedThreads(F, fx).map((m) => m.drawn.minor)) - sizeTol) {
    // (a thread drawn for a smaller screw: its tips stand in the way of this one's thread, which would cut the
    // plastic away to go in, so the thread is not the one drawn and its strength is not known: issue #749. The
    // narrowest thread drawn for this screw, less FASTEN.size, is the least taken, so a thread drawn for a
    // printed bolt, a little narrower than one for a bought screw, still passes)
    const own = printedThreads(F, fx)
        .map((m) => `${mm(m.drawn.minor)} mm for ${m.mate === 'bought' ? 'a bought screw' : 'a printed bolt'}`)
        .join(', '),
      like = drawnFor(F, s.project, end.free, sizeTol, fx.thread);
    say(
      'fasten.end',
      'fail',
      `${x.into}'s hole is a thread drawn to print whose tips are ${mm(end.free)} mm across, narrower than the ${fx.thread} screw's own thread is drawn (its tips ${own}): the screw would cut the plastic away to go in, so nothing is known of what holds it${seenFor(like)}. ${like.length ? `Use ${an(like[0].thread)} ${like[0].thread} screw, or draw the thread for this one` : 'Draw the thread for this screw'} (v.fixings.hole('${fx.thread}', { kind: 'thread'${mate} }))`,
      endValues,
    );
    return STOP;
  }
  end.kind = 'thread';
  end.hole = fx.printed ? null : threadHole(F, fx, { kind: 'thread', free: end.free, tol: sizeTol });
  say(
    'fasten.end',
    'pass',
    `ends in ${x.into}, in a thread drawn to print, ${mm(end.free)} mm across its crests, ${end.blind ? `${mm(end.depth)} mm deep` : `through its ${mm(end.depth)} mm`}${end.hole ? `. The thread's strength is worked on ${end.hole.says}` : ''}`,
    end.hole ? { ...endValues, hole: end.hole.diameter } : endValues,
  );
}

// Stage "length": the length chosen from what is sold (or printed), or the one given held to the stack as measured,
// and the screw as drawn. Gives { grip, intoMat, pick, none, need, avail, L, model, inEnd, zTip, inThread, threadMost,
// threadIn }: grip the length under the head to where the thread starts to hold, intoMat what B is made of, pick the
// length chosen (null where none fits, `none` saying why), need the thread the far end's rule asks, avail what it
// offers, L the length drawn, inEnd and inThread how far the screw goes into the far end and its thread, threadMost
// the most torque its thread in plastic takes
function lengthStage(J, S, say) {
  const { form, given } = J,
    { end, zHead, zSeat, sc } = S;
  const zGrip = end.kind === 'nut' ? end.nut.z : end.mouth,
    grip = zGrip - zHead,
    stack = zGrip - zSeat,
    intoMat = materialOf(J, S.B);
  sc.grip = r3(grip);
  const chosen = end.slot
    ? slotLength(J, S, grip)
    : end.motor && form !== 'set'
      ? motorLength(J, S, grip)
      : end.kind && form !== 'set' && stack > 1e-6
        ? soldLength(J, S, stack, intoMat)
        : { pick: null, none: null, need: null };
  const { pick, none } = chosen,
    avail = threadOffered(end),
    need = chosen.need ?? (end.kind ? needOf(J, end, intoMat) : null);
  const { L, sold, model } = lengthDrawn(J, S, say, { grip, pick, need });
  const inEnd = L - grip,
    zTip = zHead + L,
    inThread = end.slot ? zTip - end.zThr : inEnd; // (a slot nut's thread starts in its tongue, in the opening)
  screwFacts(J, S, { intoMat, avail, inThread, L, model, zTip });
  const threadMost = threadMostOf(J, sc),
    // (what the thread is in, said with the hole that sets the depth of its tooth: issue #710)
    threadIn = `${sc.intoMaterial}${sc.hole ? `, in ${sc.hole.short},` : ''}`;
  const got = { grip, intoMat, pick, none, need, avail, L, sold, model, inEnd, zTip, inThread, threadMost, threadIn };
  if (given == null) chosenSays(J, { ...S, ...got }, say);
  else givenSays(J, { ...S, ...got }, say);
  return got;
}
// Into a slot nut: the shortest sold length with a hex nut's height of thread in the slot nut, its tip short of the
// slot's floor (a printed bolt is printed to any whole millimetre: every one from the shortest up is "sold")
function slotLength({ F, fx, form, washer }, { end, zHead }, grip) {
  const hexH = fx.figures.nut_height?.value,
    need = r3(hexH ? Math.min(end.thread, hexH) : end.thread);
  const lo = end.zThr + need - zHead,
    hi = end.floor - FASTEN.floor.value - zHead;
  const sold = fx.printed
      ? Array.from(
          { length: Math.max(0, Math.floor(hi + EPS) - Math.ceil(lo - EPS) + 1) },
          (_, i) => Math.ceil(lo - EPS) + i,
        )
      : fx.figures.lengths?.value || [],
    L0 = sold.find((l) => l >= lo - EPS && l <= hi + EPS);
  end.need = need;
  end.window = [r3(lo), r3(hi)];
  if (L0)
    return {
      pick: {
        name: F.screwModel(fx, { length: L0, head: form }).name,
        length: L0,
        engaged: r3(Math.min(end.thread, zHead + L0 - end.zThr)),
        spare: r3(end.floor - zHead - L0),
      },
      none: null,
      need,
    };
  // none fits: the sold lengths either side of the window, and why none is in it
  const gap = {
    lo,
    hi,
    need,
    grip,
    shorter: sold.filter((l) => l < lo - EPS).at(-1) ?? null,
    longer: sold.find((l) => l > hi + EPS) ?? null,
  };
  return { pick: null, none: slotNoneSays({ fx, form, washer }, end.slot, gap), need };
}
// What a screw into a slot nut passes under its head, in words: the part, the washer and the slot's lips
const slotThrough = (washer, slot) => `(${slot.part}${washer ? ', the washer' : ''} and ${lipSays(slot)})`;
/**
 * fasten.length's words where no length into a slot nut is sold (or, for a printed bolt, no whole millimetre) from
 * the shortest that engages the nut to the longest that stops short of the slot's floor.
 * @param {{ fx: object, form: string, washer: object | null }} joint
 * @param {{ part: string }} slot the slot nut's slot (end.slot)
 * @param {{ lo: number, hi: number, need: number, grip: number, shorter: number | null, longer: number | null }} gap
 *   the window of lengths, mm; need: the thread in the nut; shorter, longer: the sold lengths either side of it
 * @returns {string}
 */
export function slotNoneSays({ fx, form, washer }, slot, { lo, hi, need, grip, shorter, longer }) {
  const under = `${mm2(grip)} mm under its head ${slotThrough(washer, slot)}`,
    offFloor = `${mm2(FASTEN.floor.value)} mm kept off the slot's floor`,
    cure = 'A part of another thickness, or a washer under the head';
  if (fx.printed)
    return (
      `no whole millimetre from ${mm2(lo)} to ${mm2(hi)} mm is a length for the printed bolt: ${under} leaves ` +
      `${mm2(hi - lo)} mm between ${mm2(need)} mm in the nut and ${offFloor}. ${cure}`
    );
  const either =
    (shorter != null ? `${fx.thread}x${shorter} engages too little, ` : '') +
    (longer != null ? `${fx.thread}x${longer} reaches the floor` : 'none is that long');
  return (
    `no ${fx.thread} ${form} screw is sold from ${mm2(lo)} to ${mm2(hi)} mm long, what ${under} leaves: ` +
    `${mm2(need)} mm in the nut and ${offFloor} (${either}). ${cure}`
  );
}
// Into a bought part's own thread: the longest sold length that stops short of its thread's end, as motor.mount chooses
function motorLength({ F, fx, form, x }, { end }, grip) {
  const sold = fx.figures.lengths?.value || [],
    tipRoom = DEFAULTS.tip_room.value,
    room = end.depth - (end.motor.reach ? 0 : tipRoom),
    // (a maker's reach is the limit itself: no room kept past it, the mesh's grid allowed)
    L0 = [...sold].reverse().find((l) => l > grip + EPS && l - grip <= room + (end.motor.reach ? READ : EPS));
  if (L0) {
    const pick = {
      name: F.screwModel(fx, { length: L0, head: form }).name,
      length: L0,
      engaged: r3(L0 - grip),
      spare: r3(room - (L0 - grip)),
    };
    return { pick, none: null, need: pick.engaged };
  }
  const none =
    `no ${fx.thread} ${form} screw that is sold goes ${mm2(grip)} mm under its head into ${x.into} and stops ` +
    (end.motor.reach
      ? `within the ${mm2(end.depth)} mm its maker allows`
      : `within its ${mm2(end.depth)} mm of thread, ${mm2(tipRoom)} mm kept at its tip`);
  return { pick: null, none, need: null };
}
// Into anything else: fixings' lengthFor, from the stack under the head and what the far end is
function soldLength({ F, fx, form, washer }, { end }, stack, intoMat) {
  const into = {
    kind: end.kind,
    ...(end.kind === 'nut'
      ? { nut: end.nut.kind }
      : end.blind
        ? end.kind === 'insert'
          ? { room: Math.max(end.depth - DEFAULTS.tip_room.value, end.insert?.length ?? 0) }
          : { depth: end.depth }
        : { through: true }),
    ...(['tap', 'thread'].includes(end.kind) && intoMat.cls
      ? { material: intoMat.known ? intoMat.name : intoMat.cls }
      : {}),
  };
  try {
    const pick = F.lengthFor(r3(stack), fx, { into, head: form, ...(washer ? { washer: true } : {}) });
    return { pick, none: null, need: pick.need };
  } catch (e) {
    return { pick: null, none: e.message.replace(/^lengthFor: /, ''), need: null };
  }
}
// how much thread the far end offers
const threadOffered = (end) =>
  !end.kind
    ? 0
    : end.slot
      ? end.thread
      : end.kind === 'nut'
        ? end.nut.model.height
        : end.kind === 'insert'
          ? Math.min(end.insert?.length ?? end.depth, end.depth)
          : end.depth;
// how much thread the rule for the far end asks, where the length chosen did not say
function needOf({ F, fx }, end, intoMat) {
  if (end.kind === 'nut') return end.nut.model.height;
  if (end.kind === 'insert')
    return Math.min(DEFAULTS.insert_engagement.value * fx.major, end.insert?.length ?? Infinity);
  if (end.kind === 'pilot' && fx.figures.pilot_depth) return fx.figures.pilot_depth.value;
  try {
    return F.engagement(fx, {
      depth: 1,
      material: end.kind === 'pilot' ? 'plastic' : intoMat.known ? intoMat.name : (intoMat.cls ?? 'plastic'),
    }).need;
  } catch {
    return null;
  }
}
// The length drawn: the one given, or chosen; a set screw's from its hole; else the nearest that would do, so the
// picture still shows the joint. { L, sold, model }: sold whether fixings sells it (a length given that is not sold
// fails fasten.length)
function lengthDrawn({ F, fx, form, given }, { end }, say, { grip, pick, need }) {
  let L = given ?? pick?.length ?? null,
    sold = true;
  if (form === 'set' && L == null) L = Math.max(1, Math.floor(end.depth));
  if (L == null) {
    const want = grip + (need ?? fx.major),
      listed = fx.figures.lengths?.value;
    L = (Array.isArray(listed) && listed.find((l) => l >= want - 1e-9)) || Math.ceil(want);
  } // (none fits: drawn at the nearest, so the picture still shows the joint)
  let model;
  try {
    model = F.screwModel(fx, { length: L, head: form });
  } catch (e) {
    sold = false;
    model = F.screwModel(fx, { length: L, head: form, anyLength: true });
    if (given != null) say('fasten.length', 'fail', e.message.replace(/^screw: /, ''));
  }
  return { L, sold, model };
}
// What the screw is, for the checks after (fasten.load, the hardware, the lines): set on sc, in this order
function screwFacts({ fx, head, washer }, S, { intoMat, avail, inThread, L, model, zTip }) {
  const { sc, end, D, zHead } = S;
  sc.dir = D;
  sc.engaged = end.kind ? r3(Math.max(0, Math.min(inThread, avail))) : 0;
  sc.endKind = end.kind ?? null;
  sc.intoMaterial = intoMat.known ? intoMat.name : null;
  sc.hole = end.hole ?? null; // (the hole the thread is in, as fixings' stripping takes it: threadHole)
  sc.bear = (washer ? washer.diameter : (head?.across ?? fx.major * 2)) / 2;
  sc.length = L;
  sc.model = model;
  sc.between = [onAxis(S, zHead), onAxis(S, zTip)];
  sc.end = end.kind ?? null;
}
// a screw into a thread in plastic (a pilot, a tapped or a printed thread): the most torque to tighten it to keeps its
// preload to the thread's stripping load over fixings.load_margin, as screwLoad does. A stripping load is an estimate
// and a torque's clamp scatters by a quarter to a third, so the seat alone may ask more than the thread takes.
// { torque, strip }: rounded down to the hundredth, as screwLoad's; null where the thread is none of those
function threadMostOf({ F, fx }, sc) {
  if (fx.printed || !['pilot', 'tap', 'thread'].includes(sc.endKind) || !sc.intoMaterial || !(sc.engaged > 0))
    return null;
  try {
    const strip = F.stripping(fx, {
      depth: sc.engaged,
      material: sc.intoMaterial,
      ...(sc.hole ? { hole: sc.hole.hole } : {}),
    }).strip;
    return {
      strip,
      torque:
        Math.floor(((DEFAULTS.nut_factor.value * fx.major * strip) / DEFAULTS.load_margin.value / 1000) * 100 + 1e-9) /
        100,
    };
  } catch {
    return null;
  }
}
// (where the thread holds a screw to less than the seat: what it strips at, and the most to tighten to, at torque t)
const threadSays = ({ threadMost, threadIn }, t) =>
  threadMost && threadMost.torque < t
    ? `; its thread in ${threadIn} strips at about ${mm(+threadMost.strip.toFixed(0))} N, an estimate, so tighten ` +
      `to ${mm(threadMost.torque)} N m at most, half that`
    : '';
// the screw's length, its grip and how far it goes into the far end, as values; and its grip in words
const lengthValues = ({ L, grip, inEnd }) => ({ length: L, grip: r3(grip), into: r3(inEnd) });
const underSays = ({ washer }, { grip }) => `${mm2(grip)} mm under its head${washer ? ' (its washer with it)' : ''}`;
// fasten.length where no length was given: the one chosen, or why none was
function chosenSays(J, S, say) {
  const { form } = J,
    { pick, end, none, model } = S,
    lenValues = lengthValues(S);
  if (pick && end.slot) say('fasten.length', 'pass', slotChosenSays(J, S), { ...lenValues, floor: r3(pick.spare) });
  else if (pick) say('fasten.length', 'pass', chosenSaysWhy(J, S), lenValues);
  else if (none) say('fasten.length', 'fail', `no length chosen: ${none}`, lenValues);
  else if (form !== 'set')
    say(
      'fasten.length',
      'info',
      `no length chosen until the far end is one a screw holds in: ${model.name} is drawn`,
      lenValues,
    );
}
// the shortest that fits, as a printed bolt's or a sold screw's is chosen
const shortestSays = (fx) =>
  fx.printed ? 'shortest that fits (a printed bolt is printed to any whole millimetre)' : 'shortest sold that fits';
// a length chosen into a slot nut: its grip, how far it goes into the nut and the slot, and its room to the floor
function slotChosenSays(J, S) {
  const { pick, end, zTip } = S;
  return (
    `${pick.name} chosen, the ${shortestSays(J.fx)}: ${underSays(J, S)} ${slotThrough(J.washer, end.slot)}, ` +
    `${mm2(pick.engaged)} mm into its nut, its tip ${mm2(zTip - end.mouth)} mm into the slot and ` +
    `${mm2(pick.spare)} mm short of its floor`
  );
}
// a length chosen into anything else: why it is that one, its grip and how far it goes in
function chosenSaysWhy(J, S) {
  const { fx, x } = J,
    { pick, end } = S;
  const why = end.motor
    ? end.motor.reach
      ? 'longest sold that goes no further than its maker allows'
      : 'longest sold that stops short of the end of the thread'
    : shortestSays(fx);
  return (
    `${pick.name} chosen, the ${why}: ${underSays(J, S)} and ${mm2(pick.engaged)} mm into ${x.into}` +
    (end.kind === 'nut' ? "'s nut" : '') +
    (pick.spare != null ? `, ${mm2(pick.spare)} mm short of bottoming out` : '')
  );
}
// fasten.length where the length was given: held to the stack, the far end's depth and the slot's floor
function givenSays(J, S, say) {
  const { pick, end, zTip, inEnd, L, sold } = S,
    lenValues = lengthValues(S),
    tipRoom = DEFAULTS.tip_room.value,
    wouldDo = pick && pick.length !== L ? `${pick.name} would do` : null,
    said = { lenValues, under: underSays(J, S), wouldDo };
  // the verdicts, in order: short of the far end, into the slot's floor, within the slot, bottomed out, else through
  const bottoms =
    end.blind &&
    inEnd > end.depth - (end.kind === 'insert' || end.motor?.reach ? 0 : tipRoom) + (end.motor?.reach ? READ : EPS);
  if (inEnd <= EPS) say('fasten.length', 'fail', shortSays(J, S, said), lenValues);
  else if (end.slot && zTip > end.floor - FASTEN.floor.value + EPS)
    say('fasten.length', 'fail', slotFloorSays(S, said), { ...lenValues, floor: r3(end.floor - zTip) });
  else if (end.slot)
    say(
      'fasten.length',
      sold ? 'pass' : 'info',
      `${S.model.name} reaches: ${said.under}, its tip ${mm2(zTip - end.mouth)} mm into the slot, ` +
        `${mm2(end.floor - zTip)} mm short of its floor`,
      lenValues,
    );
  else if (bottoms) say('fasten.length', 'fail', bottomsSays(S, said, tipRoom), { ...lenValues, depth: r3(end.depth) });
  else reachSays(J, S, say, said);
}
// a length given that does not reach the far end
const shortSays = ({ x }, { model, L }, { under, wouldDo }) =>
  `${model.name} does not reach ${x.into}: it is ${mm2(L)} mm long and there is ${under}` +
  (wouldDo ? `. ${wouldDo}` : '');
// a length given whose tip goes into the slot's floor, past what is kept off it
const slotFloorSays = ({ model, end, zTip }, { under, wouldDo }) =>
  `${model.name} reaches the slot's floor: with ${under} its tip goes ${mm2(zTip - end.mouth)} mm into ` +
  `${end.slot.item}'s ${end.slot.place} slot, whose floor is ${mm2(end.depth)} mm under the face, where ` +
  `${mm2(FASTEN.floor.value)} mm is kept: it presses on the beam's core and not on its nut` +
  (wouldDo ? `. ${wouldDo}` : '');
// a length given that bottoms out in a blind hole
const bottomsSays = ({ model, end, inEnd }, { under, wouldDo }, tipRoom) =>
  `${model.name} bottoms out: with ${under} it goes ${mm2(inEnd)} mm into a hole ${mm2(end.depth)} mm deep` +
  (end.kind === 'insert' ? '' : `, where ${mm2(tipRoom)} mm is kept at its tip`) +
  `, so it tightens on its tip and not on its head` +
  (wouldDo ? `. ${wouldDo}` : `. Deepen the hole to ${mm2(inEnd + tipRoom)} mm, or use a shorter screw`);
// a length given that neither falls short nor bottoms out: how far it stands proud of the nut or the far face
function reachSays({ fx, x }, { end, zTip, model, sold, inEnd }, say, { lenValues, under, wouldDo }) {
  const far = end.kind === 'nut' ? end.nut.z + end.nut.model.height : end.far,
    out = end.blind ? 0 : zTip - far,
    most = FASTEN.proud.value * fx.major;
  if (out > most + EPS)
    say(
      'fasten.length',
      'warn',
      `${model.name} stands ${mm2(out)} mm proud of ${end.kind === 'nut' ? 'its nut' : `${x.into}'s far face`}, ` +
        `more than its own diameter${wouldDo ? `: ${wouldDo}` : ''}`,
      { ...lenValues, proud: r3(out) },
    );
  else if (sold)
    say(
      'fasten.length',
      'pass',
      `${model.name} reaches: ${under}, ${mm2(inEnd)} mm into ${x.into}${end.kind === 'nut' ? "'s nut" : ''}` +
        (end.blind
          ? `, ${mm2(end.depth - inEnd)} mm short of the hole's end`
          : out > 1e-6
            ? `, its tip ${mm2(out)} mm proud`
            : ''),
      lenValues,
    );
}

// Stage "wall": the plastic round the far hole (wallSays)
function wallStage(J, S, say) {
  wallSays(S.end, { x: J.x, fx: J.fx, flip: S.flip, R: J.R, intoMat: S.intoMat, say });
}

// Stage "engagement": thread engaged at the far end, against the rule for what it is in
function engagementStage(J, S, say) {
  const { form, x } = J,
    { end, need } = S;
  if (form === 'set' || !end.kind) return;
  if (end.motor) motorEngagementSays(J, S, say);
  else if (need != null) engagementSays(J, S, say);
  else
    say(
      'fasten.engagement',
      'info',
      `nothing says what ${x.into} is made of, so the thread engaged in it is not held to a rule: give its object a "material"`,
    );
}
// a bought part's thread: held to its depth, and to the least engagement any metal is given (engagement.steel), as
// motor.mount is
function motorEngagementSays({ F, fx, x }, { end, inEnd }, say) {
  const e = Math.max(0, Math.min(inEnd, end.depth)),
    least = r3(F.engagement(fx, { depth: 1, material: 'steel' }).need),
    turns = +(e / fx.pitch).toFixed(1),
    values = { engaged: r3(e), depth: end.depth, turns, least };
  // the verdict: as far as a maker allows, or the least any metal is given, passes; less fails
  const atReach = end.motor.reach && e >= Math.min(least, end.depth) - EPS,
    level = atReach || e >= least - EPS ? 'pass' : 'fail';
  const own = `${x.into}'s own thread, ${mm(turns)} turns`,
    of = `of its ${mm(end.depth)} mm`,
    metal = `the ${mm(least)} mm engagement.steel gives any metal`;
  say(
    'fasten.engagement',
    level,
    atReach
      ? `${mm(e)} mm into ${own}: as far as its maker allows (${end.motor.model}.mount_hole_reach, ` +
          `${mm(end.depth)} mm), its thread rated by its maker`
      : level === 'pass'
        ? `${mm(e)} mm of ${own} ${of}: a bought part's thread, held to its depth and to ${metal}`
        : `${mm(e)} mm of ${own} ${of}: less than ${metal}, so the thread strips before the screw holds. A longer ` +
          `screw, or a counterbore to sink its head`,
    values,
  );
}
// (held to the micron it is said in: the length was chosen from the stack rounded to the micron)
function engagementSays(J, S, say) {
  const { fx } = J,
    { need, avail, inThread, model } = S;
  const engaged = Math.max(0, Math.min(inThread, avail)),
    ok = r3(engaged) >= need - EPS,
    values = { engaged: r3(engaged), need: r3(need), turns: +(engaged / fx.pitch).toFixed(1) };
  const what2 = engagedIn(J, S),
    rule = engagementRule(J, S);
  if (ok)
    say(
      'fasten.engagement',
      'pass',
      `${mm(engaged)} mm of thread in ${what2}, ${mm(values.turns)} turns: ${rule}`,
      values,
    );
  else
    say(
      'fasten.engagement',
      'fail',
      `${model.name} engages ${mm(engaged)} mm of thread in ${what2}, ${mm(values.turns)} turns, where ${rule}: ` +
        engagementCure(J, S),
      values,
    );
}
// what the thread is engaged in, in words
function engagedIn({ x }, { end, avail, intoMat }) {
  if (end.kind === 'nut') return `its ${end.nut.model.name}, ${mm(avail)} mm high`;
  if (end.kind === 'insert') return `the insert, ${mm(avail)} mm long`;
  if (!intoMat.name) return end.kind === 'pilot' ? 'plastic' : x.into;
  // (a material the kit knows says its class: pla (a plastic), al6061 (an aluminium))
  const cls = intoMat.cls && intoMat.known ? ` (a${intoMat.cls === 'aluminium' ? 'n' : ''} ${intoMat.cls})` : '';
  return `${intoMat.name}${cls}`;
}
// the rule the engagement is held to, in words
function engagementRule({ fx }, { end, need, intoMat }) {
  return end.slot
    ? `${fx.set}.nut_height asks ${mm(need)} mm, a hexagon nut's height of thread`
    : end.kind === 'nut'
      ? 'a nut wants its whole height engaged'
      : end.kind === 'insert'
        ? `fixings.insert_engagement asks a diameter of thread or the whole insert, ${mm(need)} mm`
        : end.kind === 'pilot' && fx.figures.pilot_depth
          ? `${fx.set}.pilot_depth asks ${mm(need)} mm`
          : `engagement.${end.kind === 'pilot' ? 'plastic' : (intoMat.cls ?? 'plastic')} asks ` +
            `${mm(need / fx.major)} diameters, ${mm(need)} mm`;
}
// what would engage enough thread
function engagementCure({ x }, { end, need, avail, pick, none, L, grip }) {
  return avail < need - EPS
    ? end.kind === 'insert' || end.kind === 'nut'
      ? `there is only ${mm(avail)} mm of it`
      : `the hole offers ${mm(avail)} mm: ` +
        (end.blind
          ? `deepen it to ${mm(need + DEFAULTS.tip_room.value)} mm`
          : `${x.into} wants ${mm(need)} mm of thread on the axis`)
    : pick && pick.length > L
      ? `${pick.name} would do`
      : none
        ? none
        : `a screw ${mm(grip + need)} mm or longer would do`;
}

// Stage "seat": a flat seat under the head, as wide as the head and square to the axis, and what it takes; sets on sc
// the most to tighten the screw to (sc.most) and the force the seat takes (sc.seatForce)
function seatStage(J, S, say) {
  const { form } = J,
    { A, lips } = S;
  if (!A) return;
  if (lips) return lipsSeatSays(J, S, say);
  const seatMat = materialOf(J, A); // (what the head sits on: said unknown, where it is, for any head on a hole)
  if (form === 'countersunk') countersinkSays(J, S, say);
  else flatSeatSays(J, S, say, seatMat);
}
// a head on a slot's lips: held where it spans the opening, and, inside the slot, where it fits in the cavity
function lipsSeatSays(J, S, say) {
  const { form, washer, head } = J,
    { A, lips } = S;
  const across = washer ? washer.diameter : head.across,
    values = {
      across,
      opening: lips.opening,
      ...(lips.inside ? { cavity: lips.cavityWidth, room: lips.room, height: head.height } : {}),
    },
    of = `${A.name}'s slot (${lips.slot})`;
  if (form === 'countersunk' || across <= lips.opening + 1e-9)
    say(
      'fasten.seat',
      'fail',
      `the ${form} head, ${mm(across)} mm across, ${form === 'countersunk' ? 'has no cone to sit in on' : 'pulls through'} ${of}, whose lips are ${mm(lips.opening)} mm apart: a head wider than the opening, a button or a cap, holds`,
      values,
    );
  else if (lips.inside && across > lips.cavityWidth + 1e-9)
    say(
      'fasten.seat',
      'fail',
      `the head, ${mm(across)} mm across, does not go into ${of}, ${mm(lips.cavityWidth)} mm wide under its lips: a smaller head, or a join that puts the head outside the beam`,
      values,
    );
  else if (lips.inside && head.height > lips.room + 1e-9)
    say(
      'fasten.seat',
      'fail',
      `the head, ${mm(head.height)} mm high, does not fit under the lips of ${of}, which has ${mm(lips.room)} mm at its full width: a lower head (a button)`,
      values,
    );
  else lipsTakeSays(J, S, say, { across, values, of });
}
// what the lips take: the head's circle less the strip of the opening across it, against the beam's alloy; the
// tightening is the least of that and a screw tightened fully (three quarters of its proof load)
function lipsTakeSays(J, S, say, { across, values, of }) {
  const { F, s, x, fx, torque, head } = J,
    { sc, lips, threadMost } = S;
  const bt = lipsTake(F, s, x.lips.item, fx, across, lips.opening),
    v2 = bt ? { ...values, area: bt.area, limit: bt.limit, force: bt.force, torque: bt.torque } : values;
  if (bt) {
    sc.most = bt.most;
    sc.seatForce = bt.force;
  }
  // a torque given: its clamp held to what the lips take fixings.load_margin times over, as on a flat seat
  // (issue #639): past half of it a warning naming the most to tighten to, past all of it a failure
  const want = DEFAULTS.load_margin.value,
    clamp = torque != null && bt ? (torque * 1000) / (DEFAULTS.nut_factor.value * fx.major) : null,
    lipsMost = bt ? Math.min(bt.most, threadMost?.torque ?? Infinity) : null,
    level = clamp == null || clamp * want <= bt.force + 1e-9 ? 'pass' : clamp <= bt.force + 1e-9 ? 'warn' : 'fail',
    clampSays =
      clamp == null
        ? ''
        : `. At ${mm(torque)} N m the screw clamps with ${mm(+clamp.toFixed(1))} N${level === 'pass' ? `, ${mm(+(bt.force / clamp).toFixed(2))} times under what the lips take` : level === 'warn' ? `: more than half what the lips take, and a torque's clamp scatters by a quarter to a third (fixings.load_margin), so the head may crush the lips as it is done up. Tighten to ${mm(lipsMost)} N m at most` : `: more than the lips take, so tightening it that far crushes them. Tighten to ${mm(lipsMost)} N m at most`}`;
  say(
    'fasten.seat',
    level,
    `the head, ${mm(across)} mm across, bears on the lips of ${of} ${lips.inside ? `from inside, in its ${mm(lips.cavityWidth)} mm cavity (${mm(head.height)} mm of the ${mm(lips.room)} mm under the lips)` : 'from outside'}, on each side of its ${mm(lips.opening)} mm opening${bt ? `; ${bt.text}${threadSays(S, bt.most)}` : ''}${clampSays}`,
    clamp == null ? v2 : { ...v2, clamp: +clamp.toFixed(1), most: lipsMost },
  );
}
// a countersunk head in its countersink: the cone's angle against the head's, and how far the head stands proud
function countersinkSays({ fx, head }, { A, cone, proud, zSeat }, say) {
  if (!cone) {
    say(
      'fasten.seat',
      'fail',
      `a countersunk head sits in a ${mm(head.angle)}° countersink, and ${A.name}'s hole has a square edge: the head stands ${mm(proud)} mm proud on a line of contact. Draw it with v.fixings.countersink`,
      { proud: r3(proud) },
    );
    return;
  }
  const ang = (2 * Math.atan((cone.a.free - cone.b.free) / (cone.z1 - cone.z0)) * 180) / Math.PI,
    okAngle = Math.abs(ang - head.angle) <= FASTEN.countersink.value;
  if (!okAngle)
    say(
      'fasten.seat',
      'fail',
      `${A.name}'s countersink is ${mm(+ang.toFixed(1))}°, and ${fx.thread}'s countersunk head is ${mm(head.angle)}°: the head bears on a line, not on its cone`,
      { angle: +ang.toFixed(1), wanted: head.angle },
    );
  else if (proud > 0.05)
    say(
      'fasten.seat',
      'warn',
      `${A.name}'s countersink is ${mm(2 * cone.a.free)} mm across at its mouth, and the head is ${mm(head.across)} mm: the head stands ${mm(proud)} mm proud`,
      { proud: r3(proud), angle: +ang.toFixed(1) },
    );
  else
    say(
      'fasten.seat',
      'pass',
      `the countersunk head sits in a ${mm(+ang.toFixed(1))}° countersink in ${A.name}, its top ${zSeat - A.reach[0] > 0.01 ? `${mm(zSeat - A.reach[0])} mm under the face` : 'flush with the face'}`,
      { angle: +ang.toFixed(1), sunk: r3(zSeat - A.reach[0]) },
    );
}
// a flat seat: material all round under the head (or its washer) out to its width, nothing standing over it
function flatSeatSays(J, S, say, seatMat) {
  const { washer, head } = J,
    { A, bore0, flip, zSeat, flat, cone } = S;
  const seatPart = A.segs[bore0],
    near = seatPart.of.near,
    zLocal = (z) => (flip ? -z : z),
    bearR = (washer ? washer.diameter : head.across) / 2,
    boreR = seatPart.a.free; // (boreR: the hole's mouth at the seat, a lead-in with it)
  const e = 0.02;
  const under = Math.min(
      ring(near, zLocal(zSeat + e), boreR + 0.6 * (bearR - boreR), false),
      ring(near, zLocal(zSeat + e), bearR - e, false),
    ),
    over = Math.max(
      ring(near, zLocal(zSeat - e), boreR + 0.6 * (bearR - boreR), false),
      ring(near, zLocal(zSeat - e), bearR - e, false),
    );
  const whole = under > 1 - 1e-9 && over < 1e-9,
    values = { under: r3(under), across: 2 * bearR, hole: r3(2 * boreR) },
    what = washer ? 'washer' : 'head';
  if (flat && whole) return seatTakesSays(J, S, say, { bearR, boreR, values, seatMat });
  say(
    'fasten.seat',
    'fail',
    flat && washer && over > 1e-9 && zSeat - A.reach[0] > 0.01
      ? `the washer, ${mm(2 * bearR)} mm across, does not go down ${A.name}'s counterbore to the seat: the counterbore is drawn for the head alone (${mm(head.across)} mm)`
      : !flat || over > 1e-9
        ? `the ${what} has no flat seat on ${A.name}: the face under it is not square to the screw (${cone ? 'a cone' : `material stands above the seat on ${Math.round(over * 100)}% of the way round`})`
        : `the ${what} overhangs its seat on ${A.name}: there is material under ${Math.round(under * 100)}% of the ring out to its ${mm(2 * bearR)} mm, where a flat seat as wide as the ${what} is asked`,
    values,
  );
}
// what the seat takes: the ring under the head as drawn, against the strength of what it sits on
function seatTakesSays(J, S, say, { bearR, boreR, values, seatMat }) {
  const { F, fx, form, torque, washer } = J,
    { A, zSeat, sc } = S;
  let st = null;
  if (seatMat.name && seatMat.known) {
    try {
      st = F.seating(fx, {
        head: form,
        material: seatMat.name,
        ...(torque != null ? { torque: torque * 1000 } : fx.printed ? { force: 1 } : {}),
      });
    } catch {
      st = null;
    }
  } // (a printed bolt has no proof load to tighten to: only what the seat takes is read)
  const sunk = zSeat - A.reach[0],
    where = `a flat seat on ${A.name}${sunk > 0.01 ? `, ${mm(sunk)} mm down its counterbore` : ''}, whole out to the ${washer ? 'washer' : 'head'}'s ${mm(2 * bearR)} mm`;
  if (!st) {
    say(
      'fasten.seat',
      'pass',
      `${where}${seatMat.name ? ` (no strength is known for ${seatMat.name}, so the pressure under it is not checked)` : ''}`,
      values,
    );
    return;
  }
  const seat = seatFigures(J, S, st, { boreR, values, sunk, where });
  if (!fx.printed) {
    sc.most = seat.seatSafe;
    sc.seatForce = seat.takes;
  } // (a printed bolt is done up by hand: no torque to tighten to)
  if (torque == null && fx.printed)
    say(
      'fasten.seat',
      'pass',
      `${where}; on ${st.material} (${mm(st.limit)} MPa) its ${mm(+seat.mine.toFixed(1))} mm²${seat.faceSays} takes ${mm(+seat.takes.toFixed(0))} N. A printed bolt is done up by hand, with no torque to tighten to`,
      seat.v2,
    );
  else if (torque == null)
    say(
      'fasten.seat',
      'pass',
      `${where}; on ${st.material} (${mm(st.limit)} MPa) its ${mm(+seat.mine.toFixed(1))} mm²${seat.faceSays} ${seat.takesSays}${seat.safeSays}${seat.washerMost != null ? `; the ${fx.thread} washer would raise what it takes to ${mm(+(st.limit * seat.onWasher).toFixed(0))} N, so it could be tightened to ${mm(seat.washerMost)} N m` : ''}${threadSays(S, seat.seatSafe)}`,
      seat.v2,
    );
  else seatTorqueSays(J, S, say, seat);
}
// The figures of a flat seat on a known material (st, fixings' seating): the area under the head (or the washer it
// has, or the one it could have), what that takes, the most to tighten to, and the words for them
function seatFigures(J, S, st, { boreR, values, sunk, where }) {
  const { F, fx, head, washer } = J,
    { threadMost } = S;
  // (the head bears on the flat face under it, its bearing diameter dw, where its rule set gives it: seating says which
  // it took)
  const outline = st.head === 'hex' ? head.across * Math.cos(Math.PI / 6) : head.across,
    D2 = st.bearing ?? outline,
    faceSays = !washer && Math.abs(D2 - outline) > 0.01 ? `, out to the head's ${mm(r3(D2))} mm bearing face,` : '',
    area = (d) => (Math.PI / 4) * (d * d - (2 * boreR) ** 2),
    bare = area(D2),
    onWasher = st.washer ? area(st.washer.diameter) : null,
    mine = washer ? onWasher : bare;
  const takes = st.limit * mine,
    K = DEFAULTS.nut_factor.value,
    torqueOf = (N) => (K * fx.major * N) / 1000,
    v2 = {
      ...values,
      area: +mine.toFixed(2),
      limit: st.limit,
      force: +takes.toFixed(1),
      ...(fx.printed ? {} : { torque: +torqueOf(takes).toFixed(3) }),
    }; // (a printed bolt: no tightening torque)
  // the most to tighten to: half what the seat takes, within a screw tightened fully (seatMost), with a load on the
  // joint or without
  const seatSafe = fx.printed ? null : seatMost(fx, takes, fullOf(F, fx).torque),
    takesSays = `takes ${mm(+takes.toFixed(0))} N, a tightening of ${mm(+torqueOf(takes).toFixed(2))} N m`,
    safeSays =
      seatSafe == null
        ? ''
        : seatSafe < hundredthDown(torqueOf(takes) / DEFAULTS.load_margin.value)
          ? `, more than the screw tightened fully: tighten to ${mm(seatSafe)} N m at most, three quarters of its proof load`
          : `, so tighten to ${mm(seatSafe)} N m at most, ${HALF_THAT}`;
  // a washer, where there is none, would let the screw be tightened further: the most it allows, held to half what a
  // thread in plastic strips at, where that is more than without it
  const onIt =
      !washer && onWasher && sunk <= 0.01 && seatSafe != null
        ? Math.min(seatMost(fx, st.limit * onWasher, fullOf(F, fx).torque), threadMost?.torque ?? Infinity)
        : null,
    washerMost = onIt != null && onIt > Math.min(seatSafe, threadMost?.torque ?? Infinity) ? onIt : null;
  return {
    st,
    where,
    sunk,
    faceSays,
    onWasher,
    mine,
    takes,
    K,
    torqueOf,
    v2,
    seatSafe,
    takesSays,
    safeSays,
    onIt,
    washerMost,
  };
}
// A torque given: its clamp held to what the seat takes fixings.load_margin times over, as a torque into a thread in
// plastic is (fasten.torque, issue #582). Past half of it the seat warns, naming the most to tighten to; past all of
// it, it fails (issue #639)
function seatTorqueSays(J, S, say, seat) {
  const { fx, torque, washer } = J,
    { threadMost } = S,
    { st, onWasher, mine, takes, K, torqueOf, onIt, seatSafe } = seat;
  const p = st.force / mine,
    want = DEFAULTS.load_margin.value,
    pw = onWasher ? st.force / onWasher : null,
    // (where the washer brings a failing seat within, but not under half, following it alone still warns: say so,
    // with the most to tighten to on it)
    washerHint =
      pw == null
        ? ''
        : pw * want <= st.limit + 1e-9
          ? 'under half its strength: give "washer": true'
          : `within its strength but more than half of it, so it still warns: give "washer": true${onIt != null ? ` and tighten to ${mm(onIt)} N m at most` : ''}`,
    // the most to tighten to: the no-torque branch's figure, or for a printed bolt half the seat's take
    most = fx.printed ? hundredthDown(torqueOf(takes) / want) : Math.min(seatSafe, threadMost?.torque ?? Infinity);
  // A printed bolt turned to a torque by hand: the clamp is T = K d F with steel's nut factor, an estimate for a
  // plastic thread, and held against what the bolt itself breaks at, since a printed bolt breaks long before a seat gives
  const turned = fx.printed
    ? `turned by hand to ${mm(torque)} N m, it clamps with about ${mm(st.force)} N (T = K d F, fixings.nut_factor ${mm(K)} for steel threads: an estimate for a printed one)`
    : null;
  if (fx.printed) printedTorqueSays(J, S, say, { st, want, torqueOf, turned });
  const clamps = { ...seat, p, want, pw, washerHint, most, turned, under: washer ? 'washer' : 'head' };
  if (p * want <= st.limit + 1e-9) seatPressureSays(J, S, say, clamps);
  else if (p <= st.limit + 1e-9) seatWarnSays(J, S, say, clamps);
  else seatFailSays(J, S, say, clamps);
}
// a printed bolt turned to a torque: its clamp held to what the bolt breaks at, fixings.load_margin times over
function printedTorqueSays({ F, fx, form, material, torque }, { L, sc }, say, { st, want, torqueOf, turned }) {
  const bolt = F.printedBoltModel(fx, { length: L, head: form, material, nut: boltMate(sc) }),
    ok = st.force * want <= bolt.breaking + 1e-9,
    safe = Math.floor(torqueOf(bolt.breaking / want) * 100 + 1e-9) / 100; // (down to the hundredth: rounded up, the most named would fail its own check)
  say(
    'fasten.torque',
    ok ? 'pass' : st.force <= bolt.breaking ? 'warn' : 'fail',
    `${turned}: ${ok ? `${mm(+(bolt.breaking / st.force).toFixed(2))} times under the ${mm(bolt.breaking)} N it breaks at (${bolt.governs})` : `${st.force <= bolt.breaking ? `under the ${mm(bolt.breaking)} N it breaks at (${bolt.governs}), but not ${mm(want)} times (fixings.load_margin)` : `more than the ${mm(bolt.breaking)} N it breaks at (${bolt.governs}): turning it that far breaks it`}. Turn it to ${mm(safe)} N m at most, or snug by hand with no torque given`}`,
    {
      torque,
      force: st.force,
      breaking: bolt.breaking,
      margin: +(bolt.breaking / st.force).toFixed(2),
      most: safe,
    },
  );
}
// the clamp under half what the seat takes
function seatPressureSays({ torque }, S, say, { where, turned, st, p, under, v2 }) {
  say(
    'fasten.seat',
    'pass',
    `${where}; ${turned ?? `at ${mm(torque)} N m the screw clamps with ${mm(st.force)} N`}, ${mm(+p.toFixed(1))} MPa under the ${under} on ${st.material}, whose strength is ${mm(st.limit)} MPa`,
    { ...v2, pressure: +p.toFixed(1) },
  );
}
// the clamp within what the seat takes but over half of it
function seatWarnSays({ fx, torque, washer }, S, say, c) {
  const { threadMost } = S,
    { where, turned, st, p, under, v2, takes, torqueOf, most, takesSays, safeSays, seatSafe, pw, want, sunk } = c;
  say(
    'fasten.seat',
    'warn',
    `${where}; ${turned ?? `at ${mm(torque)} N m the screw clamps with ${mm(st.force)} N`}, ${mm(+p.toFixed(1))} MPa under the ${under} on ${st.material}, whose strength is ${mm(st.limit)} MPa: more than half of it, and a torque's clamp scatters by a quarter to a third (fixings.load_margin), so the ${under} may crush the plastic under it as it is done up. ${fx.printed ? `The seat takes ${mm(+takes.toFixed(0))} N (${mm(+torqueOf(takes).toFixed(2))} N m): turn it to ${mm(most)} N m at most, half that` : `The seat ${takesSays}${safeSays}${threadSays(S, seatSafe)}`}${!washer && pw != null && pw * want <= st.limit + 1e-9 && sunk <= 0.01 && !(threadMost && threadMost.torque < torque) ? `; or the ${fx.thread} washer, ${mm(st.washer.diameter)} mm across, brings it to ${mm(+pw.toFixed(1))} MPa, under half: give "washer": true` : ''}`,
    { ...v2, pressure: +p.toFixed(1), most, ...(pw != null ? { washer: +pw.toFixed(1) } : {}) },
  );
}
// the clamp past what the seat takes
function seatFailSays({ fx, torque, washer }, S, say, c) {
  const { threadMost, threadIn } = S,
    { turned, st, p, under, v2, takes, torqueOf, takesSays, safeSays, seatSafe, pw, washerHint, sunk } = c;
  say(
    'fasten.seat',
    'fail',
    `${turned ?? `at ${mm(torque)} N m the screw clamps with ${mm(st.force)} N`}: ${mm(+p.toFixed(1))} MPa under the ${under} on ${st.material}, whose strength is ${mm(st.limit)} MPa. ${!washer && pw != null && pw <= st.limit && sunk <= 0.01 && !(threadMost && threadMost.torque < torque) ? `The ${fx.thread} washer, ${mm(st.washer.diameter)} mm across, brings it to ${mm(+pw.toFixed(1))} MPa, ${washerHint}` : threadMost && threadMost.torque < seatSafe ? `The seat takes ${mm(+takes.toFixed(0))} N (${mm(+torqueOf(takes).toFixed(2))} N m), and its thread in ${threadIn} strips at about ${mm(+threadMost.strip.toFixed(0))} N, an estimate: tighten to ${mm(threadMost.torque)} N m at most, half that` : fx.printed ? `The seat takes ${mm(+takes.toFixed(0))} N (${mm(+torqueOf(takes).toFixed(2))} N m): turn it no further than that, or spread the load wider` : `The seat ${takesSays}${safeSays}, or spread the load wider`}`,
    { ...v2, pressure: +p.toFixed(1), ...(pw != null ? { washer: +pw.toFixed(1) } : {}) },
  );
}

// Stage "torque": the torque to tighten to, half the seat's take, held to half what a thread in plastic strips at
// (sc.most, sc.mostBy); and a torque given for a steel screw into a thread in plastic, with a load on the joint or
// without: its clamp held against what the thread is estimated to strip at, fixings.load_margin times over (issue #582)
function torqueStage({ fx, torque }, { sc, threadMost, threadIn }, say) {
  if (sc.most != null && threadMost && threadMost.torque < sc.most) {
    sc.most = threadMost.torque;
    sc.mostBy = 'thread';
  }
  if (torque == null || !threadMost) return;
  const K = DEFAULTS.nut_factor.value,
    want = DEFAULTS.load_margin.value,
    force = (torque * 1000) / (K * fx.major),
    strip = threadMost.strip,
    level = force * want <= strip + 1e-9 ? 'pass' : force <= strip + 1e-9 ? 'warn' : 'fail',
    of = `the ${mm(+strip.toFixed(0))} N its thread in ${threadIn} is estimated to strip at`;
  say(
    'fasten.torque',
    level,
    `at ${mm(torque)} N m the screw clamps with about ${mm(+force.toFixed(1))} N (T = K d F, fixings.nut_factor ${mm(K)}, an estimate)${
      level === 'pass'
        ? `, ${mm(+(strip / force).toFixed(2))} times under ${of}`
        : level === 'warn'
          ? `: more than half ${of}, and a torque's clamp scatters by a quarter to a third (fixings.load_margin), so the thread may strip as it is done up. Tighten to ${mm(threadMost.torque)} N m at most`
          : `: more than ${of}, so tightening it that far strips the thread. Tighten to ${mm(threadMost.torque)} N m at most`
    }`,
    {
      torque,
      force: +force.toFixed(1),
      strip: +strip.toFixed(1),
      margin: +(strip / force).toFixed(2),
      most: threadMost.torque,
    },
  );
}

// Stage "hardware": each piece where it sits (sc.hardware: its own frame, the item it moves with, the way it comes out,
// what it may overlap), and the key that turns the screw (sc.tool) with, where asked, its way to the head along the
// axis with every other part in place (sc.access, said as fasten.access by fastenChecks, with the order of assembly)
function hardwareStage(J, S) {
  const { F, s, x, fx, form, washer, opts, parts } = J,
    { sc, A, B, D, end, L, zHead, zSeat, model } = S;
  const host = (r) => r.parts[0],
    up = D.map((c) => -c),
    piece = (kind, m, o, P, Z, r, lift, allow, X) =>
      sc.hardware.push({ kind, shape: shapeOf(F, kind, m, o), M: standing(P, Z, X), host: host(r), lift, allow });
  const carrierIn = carrierOf(s, x),
    ends = [...new Set([...B.parts.map((p) => p.leaf), ...carrierIn])];
  if (A)
    piece(
      'screw',
      fx,
      { length: L, head: form, anyLength: true },
      onAxis(S, zHead),
      up,
      A,
      up,
      A.parts.some((p) => s.objects.find((o) => o.id === p.leaf)?.beam)
        ? [...ends, ...new Set(A.parts.map((p) => p.leaf))]
        : ends,
    ); // (a screw through a beam, or its head in a slot, is inside the beam's envelope, which the overlap check measures)
  else piece('screw', fx, { length: L, head: form, anyLength: true }, onAxis(S, zSeat), up, B, up, ends);
  if (washer) piece('washer', fx.thread, {}, onAxis(S, zSeat), up, A, up, []);
  if (end.slot)
    sc.hardware.push({
      kind: 'nut',
      shape: slotNutShape(end.nut.model),
      M: standing(onAxis(S, end.mouth), up, end.slot.along),
      host: host(B),
      lift: end.slot.along,
      allow: ends,
    });
  else if (end.kind === 'nut')
    piece('nut', fx.thread, { kind: end.nut.kind }, onAxis(S, end.nut.z), D, B, D, carrierIn, nutCorner(end));
  if (end.kind === 'insert' && end.insert) piece('insert', fx.thread, {}, onAxis(S, end.mouth), up, B, up, ends);
  // fasten.access: the key's way to the head, along its axis, with every other part in place (said by fastenChecks,
  // with the order)
  const tool0 = toolFor(model, form, fx),
    tool = tool0 && fx.printed ? { ...tool0, name: `${tool0.name} turned by hand` } : tool0; // (a printed bolt takes no wrench's torque)
  sc.tool = tool?.name ?? null;
  if (opts.access && tool)
    sc.access = accessOf(parts, tool, add(A ? onAxis(S, zHead) : onAxis(S, zSeat), up, model.top), up);
}
// (a printed nut carrier stands in a beam's slot, inside the beam's envelope, which the overlap check measures: the
// screw and nut in it may overlap that beam)
function carrierOf(s, x) {
  const it = (s.a.items || []).find((q) => q.id === top(x.into));
  if (it?.fitting?.kind !== 'nut-carrier' || typeof it.at !== 'string') return [];
  const b = it.at.split('.')[0];
  return [...new Set(s.parts.filter((p) => p.item === b && !p.hardware).map((p) => p.leaf))];
}
// The way a nut's flats face in its seat, where the seat has a corner or a way along (a nut trap's slot), or null
function nutCorner(end) {
  if (!end.nut.corner) return null;
  const lp = end.nut.corner.seg.a.loop,
    pr = end.nut.corner.seg.of,
    v = lp.corner ? [lp.corner[0] - lp.c[0], lp.corner[1] - lp.c[1]] : lp.along,
    local = add(
      pr.x.map((c) => c * v[0]),
      pr.y,
      v[1],
    ),
    pm = end.nut.corner.seg.part.m;
  return pm ? [0, 1, 2].map((r) => pm[r] * local[0] + pm[4 + r] * local[1] + pm[8 + r] * local[2]) : local;
}

/**
 * The stages a screw is followed through, in order (fastenOf, screwOf): each its name, the codes its findings are said
 * under, and `run(joint, screw, say)`, which takes the joint (the fasten entry read: the screw, its parts and hardware)
 * and what the stages before it found for this screw, says its findings with `say(code, level, text, values)`, and
 * gives back what it found (or `{ stop: true }`, where the screw's check ends with it). A stage may say only its own
 * codes: say refuses any other. fasten.access is said by fastenChecks, from the way to the head the hardware stage
 * finds, with the order of assembly.
 * @type {{ name: string, codes: string[], run: (J: object, S: object, say: Function) => object | void }[]}
 */
export const SCREW_STAGES = [
  { name: 'axis', codes: ['fasten.holes'], run: axisStage },
  { name: 'stack', codes: ['fasten.stack'], run: stackStage },
  { name: 'head', codes: ['fasten.holes'], run: headStage },
  { name: 'passed', codes: ['fasten.holes'], run: passedStage },
  { name: 'far end', codes: ['fasten.holes', 'fasten.slot'], run: farEndStage },
  { name: 'clearance', codes: ['fasten.clearance'], run: clearanceStage },
  { name: 'end', codes: ['fasten.clearance', 'fasten.end'], run: endStage },
  { name: 'length', codes: ['fasten.length'], run: lengthStage },
  { name: 'wall', codes: ['fasten.wall'], run: wallStage },
  { name: 'engagement', codes: ['fasten.engagement'], run: engagementStage },
  { name: 'seat', codes: ['fasten.seat', 'fasten.torque'], run: seatStage },
  { name: 'torque', codes: ['fasten.torque'], run: torqueStage },
  { name: 'hardware', codes: ['fasten.access'], run: hardwareStage },
];
/**
 * Every code a screw's findings are said under, in the order fastenChecks says them: the stages' codes, in the order
 * of the stages (SCREW_STAGES), so that no stage says a code this list lacks.
 * @type {string[]}
 */
export const CODES = [...new Set(SCREW_STAGES.flatMap((st) => st.codes))];

// The hardware of one relation, each piece named and placed in the item it moves with; counted by kind in J.count
function relationHardware(J) {
  const { F, fx, k, material, ids, worlds, rel, label } = J,
    count = { screw: 0, nut: 0, washer: 0, insert: 0 },
    out = [];
  for (const sc of rel.screws)
    for (const h of sc.hardware) {
      const id = `fasten-${k + 1}-${h.kind}-${sc.index + 1}`,
        hostIndex = ids.indexOf(h.host.item),
        hostWorld = rowsToMat4(worlds[hostIndex]);
      count[h.kind]++;
      const others = sc.hardware.filter((o) => o !== h).map((o) => `fasten-${k + 1}-${o.kind}-${sc.index + 1}`); // (a screw in its own nut, washer and insert)
      const hm = h.shape.model,
        bolt =
          h.kind === 'screw' && fx.printed
            ? F.printedBoltModel(fx, { length: hm.length, head: hm.head, material, nut: boltMate(sc) })
            : null; // (a printed bolt: by its name, in plastic)
      out.push({
        id,
        kind: h.kind,
        name: bolt ? bolt.name : hm.name,
        thread: fx.thread,
        fasten: k,
        screw: sc.index,
        grams: bolt ? bolt.grams : hm.mass,
        label,
        ...(bolt ? { printed: true } : {}),
        length: hm.length ?? null,
        head: h.kind === 'screw' ? hm.head : h.kind === 'nut' ? hm.kind : null,
        shape: h.shape,
        host: hostIndex,
        hostItem: h.host.item,
        with: h.host.object || h.host.item,
        local: mat4.multiply(mat4.create(), mat4.invert(mat4.create(), hostWorld), h.M),
        lift: vec3.transform([0, 0, 0], h.lift, mat4.invert(mat4.create(), [...hostWorld.slice(0, 12), 0, 0, 0, 1])),
        allow: [...h.allow, ...others],
      });
    }
  J.count = count;
  return out;
}
// The lines of one relation's hardware, each fastener counted: the screws' lines carry the key that turns them and how
// tight, the torque given or the most the seat under the head takes, held to half what a thread in plastic strips at
function relationLines(J, own) {
  const { fx, torque, rel } = J,
    names = new Map();
  for (const h of own) names.set(h.name, (names.get(h.name) ?? 0) + 1);
  const keys = [...new Set(rel.screws.map((sc) => sc.tool).filter(Boolean))],
    most = rel.screws.map((sc) => sc.most).filter((t) => t != null);
  const least = most.length ? Math.min(...most) : null,
    byThread = least != null && rel.screws.some((sc) => sc.most === least && sc.mostBy === 'thread'); // (the least of the seats' and the threads' takes)
  const tighten =
    torque != null
      ? { torque, given: true, ...(fx.printed ? { hand: true } : {}) }
      : least != null
        ? { torque: least, given: false, ...(byThread ? { thread: true } : {}) }
        : null;
  return [...names].map(([fastener, n]) => ({
    fastener,
    count: n,
    ...(rel.screws.some((sc) => sc.model?.name === fastener)
      ? { ...(keys.length ? { key: keys.join(' or ') } : {}), ...(tighten ? { tighten } : {}) }
      : {}),
  }));
}
// The "fastens" fits one relation stands for, its lines on them
function relationFits(J, lines) {
  const { x, k, through, slotAt, label } = J,
    out = [];
  through.forEach((t, j) =>
    out.push({
      a: t,
      b: slotAt ? slotAt.item : x.into,
      fastens: true,
      silent: true,
      fasten: k,
      note: x.note || `${t} fastened to ${x.into}`,
      ...(j === 0 && lines[0] ? lines[0] : {}),
    }),
  );
  if (!through.length && lines[0])
    out.push({ a: x.into, b: x.into, silent: true, fasten: k, note: label, ...lines[0] });
  for (const l of lines.slice(1))
    out.push({
      a: through[0] ?? x.into,
      b: slotAt ? slotAt.item : x.into,
      silent: true,
      fasten: k,
      note: x.note || `${through[0] ?? x.into} fastened to ${x.into}`,
      ...l,
    });
  return out;
}

// ---------- fasten.load: what a joint carries, shared between its screws ----------
const G = 9.80665; // m/s²
const rowsAt = (W, p) =>
  [0, 1, 2].map((r) => W[4 * r] * p[0] + W[4 * r + 1] * p[1] + W[4 * r + 2] * p[2] + W[4 * r + 3]);
// The items a joint holds up: those left with no way to the ground (the first item) once the joint's own links are cut.
// Links are the motion's joints, fits that fasten and the other fasten relations; null where both sides keep a way.
function beyondOf(s, rel, list, ids) {
  const idx = (n) => ids.indexOf(top(n)),
    members = new Set([...rel.through, rel.into].map(idx)),
    links = [];
  for (const j of s.motion.joints || []) links.push([j.parent, j.child]);
  for (const x of s.a.fits || []) if (x.fastens) links.push([idx(x.a), idx(x.b)]);
  list.forEach((x, k) => {
    if (k !== rel.index) for (const t of x.through || []) links.push([idx(t), idx(x.into)]);
  });
  const cut = links.filter(([p, q]) => p >= -1 && q >= 0 && !(members.has(p) && members.has(q))),
    reach = (from) => {
      const seen = new Set(from);
      for (let grew = true; grew;) {
        grew = false;
        for (const [p, q] of cut) {
          if (seen.has(p) && !seen.has(q)) {
            seen.add(q);
            grew = true;
          }
          if (seen.has(q) && !seen.has(p)) {
            seen.add(p);
            grew = true;
          }
        }
      }
      return seen;
    };
  const ground = reach([-1, 0]),
    loose = [...members].filter((m) => !ground.has(m));
  if (!loose.length || loose.length === members.size) return null;
  return reach(loose);
}
/**
 * The load on one fasten relation and each screw's share of it: the masses of the parts it holds up and the "loads"
 * hung on them, under the assembly's gravity, and the torque of a motor among them whose reaction it takes; each
 * screw against its strength (screwLoad). Null where nothing loads the joint (no "loads", no motor beyond it).
 */
function loadOf(s, worlds, rel, list, { F, fx, ids, material }) {
  const ok = rel.screws.filter((sc) => sc.dir && sc.at),
    loads = (s.motion.loads || []).filter((l) => l.mass != null),
    // (screws whose fasten.end failed: nothing known holds them, so a load shared out to them, and a margin, would
    // have nothing behind it. The load is not worked out until the end is put right: issue #749)
    ended = rel.screws.filter((sc) => sc.found['fasten.end']?.some((q) => q.level === 'fail'));
  const beyond = beyondOf(s, rel, list, ids);
  const drives = (s.motion.drives || []).filter(
    (d) =>
      beyond?.has(d.item) &&
      d.joint &&
      (() => {
        const j = s.motion.joints.find((q) => q.id === d.joint);
        return j && !beyond.has(j.child);
      })(),
  );
  if (!loads.length && !drives.length) return null;
  if (ended.length) return { note: 'ended', ended };
  if (!ok.length || ok.length < rel.screws.length) return null;
  if (!beyond) return { note: 'closed' };
  const u = unit(ok[0].dir);
  if (ok.some((sc) => Math.abs(dot(unit(sc.dir), u) - 1) > 1e-6)) return { note: 'skew' };
  const headSide = rel.through.some((t) => beyond.has(ids.indexOf(top(t)))),
    n = headSide ? u.map((c) => -c) : u; // n: the way the held part comes off
  const g = s.motion.gravity || [0, 0, -1],
    gl = Math.hypot(...g),
    down = g.map((c) => c / gl);
  let Fw = [0, 0, 0],
    Mw = [0, 0, 0],
    kg = 0;
  const hang = (mass, X) => {
    const f = scale(down, mass * G);
    Fw = add(Fw, f);
    Mw = add(Mw, cross(X, f));
    kg += mass;
  };
  const masses = massesOf(s, { placeItems, jointValues });
  for (const m of masses)
    if (beyond.has(m.item)) {
      const d = (s.motion.drives || []).find((q) => q.item === m.item),
        mass = m.kg || (d ? (d.model.mass ?? 0) : 0);
      if (mass > 0) hang(mass, rowsAt(worlds[m.item], m.centre));
    }
  const hung = loads.filter((l) => beyond.has(l.item));
  for (const l of hung) hang(l.mass, rowsAt(worlds[l.item], [l.frame[3], l.frame[7], l.frame[11]]));
  // the joint's frame: e1, e2 across it, n along the screws; places about the screws' centroid
  const c = ok.reduce((t, sc) => add(t, sc.at, 1 / ok.length), [0, 0, 0]),
    seed = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0],
    e1 = unit(cross(seed, n)),
    e2 = cross(n, e1);
  const places = ok.map((sc) => {
      const q = sub(sc.at, c);
      return [dot(q, e1), dot(q, e2)];
    }),
    local = (v) => [dot(v, e1), dot(v, e2), dot(v, n)];
  const Mc = sub(Mw, cross(c, Fw)),
    pivot = Math.min(...ok.map((sc) => sc.bear)); // N mm about the centroid
  const torques = drives.map((d) => {
    const W = worlds[d.item],
      T = mountTorque(d),
      axis = [W[2], W[6], W[10]];
    return { id: d.id, torque: T, about: T * dot(axis, n), M: scale(axis, T * 1000) };
  });
  const Mt = torques.reduce((t, q) => add(t, q.M), [0, 0, 0]);
  // the worst of the motor turning either way; each screw against its strength at its share
  const cases = (torques.length ? [1, -1] : [1]).map((sign) =>
    screwGroup(places, { force: local(Fw), moment: local(add(Mc, Mt, sign)), pivot }),
  );
  const loadOn = (sc, pick, most = sc.seatForce) => {
    const threaded = ['pilot', 'tap', 'thread'].includes(sc.endKind) && sc.intoMaterial && sc.engaged > 0;
    return fx.printed
      ? printedLoad(F, fx, sc, pick, material)
      : inNm(
          F.screwLoad(fx, {
            tension: Math.max(0, pick.tension),
            shear: pick.shear,
            ...(threaded
              ? { depth: sc.engaged, material: sc.intoMaterial, ...(sc.hole ? { hole: sc.hole.hole } : {}) }
              : ['insert', 'nut'].includes(sc.endKind)
                ? { end: sc.endKind }
                : {}),
            ...(rel.torque != null ? { torque: rel.torque * 1000 } : most > 0 ? { most } : {}),
          }),
        );
  };
  let screws = ok.map((sc, i) => {
    const pick = cases
      .map((gp) => gp.screws[i])
      .reduce((a, b) =>
        b.tension > a.tension + 1e-9 || (Math.abs(b.tension - a.tension) <= 1e-9 && b.shear > a.shear) ? b : a,
      );
    return { sc, tension: pick.tension, shear: pick.shear, pick, r: loadOn(sc, pick) };
  });
  // All the screws are tightened to the least torque any of them takes (issue #582), so each is reckoned at that
  // torque's preload, not at its own: a screw that could take more holds less preload than its own figure says.
  // screwLoad tightens to the least of the seat's take over fixings.load_margin and its own limits, so a seat's take of
  // load_margin times the least torque's clamp brings it to that torque, rounded down to the same hundredth
  const least = rel.torque == null && !fx.printed ? Math.min(...screws.map((x) => x.r.preload.torque)) : null;
  if (least != null)
    screws = screws.map((x) =>
      x.r.preload.torque > least
        ? {
            ...x,
            r: loadOn(
              x.sc,
              x.pick,
              Math.max(((least * 1000) / (DEFAULTS.nut_factor.value * fx.major)) * DEFAULTS.load_margin.value, 1e-9),
            ), // (at least a whisker: a thread that a neighbour's pull strips leaves them all at no torque)
          }
        : x,
    );
  const share = torques.length
    ? Math.max(
        ...screwGroup(places, { moment: [0, 0, torques.reduce((t, q) => t + q.about, 0) * 1000] }).screws.map(
          (x) => x.shear,
        ),
      )
    : null;
  // (worst: at the same margin, the screw pulled harder, since a thread's margin counts its preload and an unloaded screw
  // can tie; alike: every screw at the worst's margin, to the hundredth, which share the most between them)
  const worst = screws.reduce((a, b) =>
      b.r.margin < a.r.margin || (b.r.margin === a.r.margin && b.tension > a.tension) ? b : a,
    ),
    alike = screws.filter((x) => x.r.margin === worst.r.margin),
    slip = screws
      .filter((x) => x.r.margins.slip != null)
      .reduce((a, b) => (!a || b.r.margins.slip < a.r.margins.slip ? b : a), null);
  const tighten = least; // (a printed bolt is done up by hand)
  const rests = [
    ...new Map(
      screws
        .flatMap((x) => x.r.rests)
        .filter((q) => q.kind === 'estimate' || q.kind === 'community')
        .map((q) => [q.name, q]),
    ).values(),
  ].map((q) => q.name);
  return {
    beyond: [...beyond].filter((k) => k >= 0).map((k) => ids[k]),
    kg,
    hung: hung.length,
    force: Fw,
    torques,
    share,
    screws,
    worst,
    alike,
    slip,
    tighten,
    rests,
    line: cases[0].line,
    turns: cases.map((gp) => (gp.turns == null ? null : gp.turns / 1000)).find((t) => t != null) ?? null, // (N m)
  };
}

// A printed bolt under its share of a load, in screwLoad's shape: its breaking load along it (printedBoltModel: the
// root in tension, the teeth in the nut, the head), and across it its root's section at the plastic's shear strength.
// It is done up by hand, so it has no preload and nothing to slip by
// What a printed bolt's thread mates with: a thread printed in the part takes half the gap (printed); a nut, a heat-set
// insert or a tapped hole is a standard thread, so the bolt takes the whole gap (steel)
const boltMate = (sc) => (sc.endKind == null || sc.endKind === 'thread' ? 'printed' : 'steel');
// screwLoad's answer with its preload's torque in cad's N m, as cad says every torque (@rulecad/fixings gives N·mm)
const inNm = (r) => ({ ...r, preload: { ...r.preload, torque: r.preload.torque / 1000 } });
function printedLoad(F, fx, sc, pick, material) {
  const T = Math.max(0, pick.tension),
    S = pick.shear,
    b = F.printedBoltModel(fx, {
      length: sc.length,
      head: sc.model?.head,
      material,
      nut: boltMate(sc),
      ...(sc.engaged > 0 ? { depth: sc.engaged } : {}),
    });
  const across = b.rootArea * b.strip.shear,
    kT = T > 0 ? b.breaking / T : Infinity,
    kS = S > 0 ? across / S : Infinity,
    margin = Math.min(kT, kS),
    want = DEFAULTS.load_margin.value,
    k2 = (x) => (x === Infinity ? 'any number of' : mm(+x.toFixed(2)));
  const level = margin < 1 ? 'fail' : margin < want ? 'warn' : 'pass',
    governs =
      kS < kT
        ? 'shear across its root'
        : b.governs === 'tension'
          ? 'its root in tension'
          : b.governs === 'strip'
            ? 'its teeth in the nut'
            : 'its head';
  const text = `${b.name} in ${b.material}, done up by hand, with ${mm(+T.toFixed(1))} N of pull and ${mm(+S.toFixed(1))} N of shear: it breaks along at about ${mm(b.breaking)} N (${b.governs}) and across at ${mm(+across.toFixed(1))} N (its ${mm(b.rootArea)} mm² root at ${mm(b.strip.shear)} MPa), estimates. ${margin === Infinity ? 'Nothing pulls on it' : `It holds ${k2(margin)} times the load, ${governs} first`}${level === 'pass' ? '' : `, where the kit asks ${want} times`}`;
  const r2 = (x) => (x === Infinity ? Infinity : +x.toFixed(2));
  return {
    thread: fx.thread,
    tension: T,
    shear: S,
    preload: { force: 0, torque: 0, given: false },
    proof: null,
    strip: b.strip.load,
    margins: { screw: r2(kT), thread: null, slip: null },
    margin: r2(margin),
    governs: 'screw',
    rests: [...b.rests, { name: 'fixings.load_margin', ...DEFAULTS.load_margin }],
    findings: [
      {
        level,
        text,
        code: 'screwLoad.margin',
        values: {
          tension: +T.toFixed(1),
          shear: +S.toFixed(1),
          breaking: b.breaking,
          across: +across.toFixed(1),
          margin: margin === Infinity ? null : r2(margin),
        },
      },
    ],
  };
}

/**
 * A piece of hardware as a placed part, where its item stands.
 * @param {object} h a piece from fastenOf's hardware @param {number[]} hostWorld its item's place (a JSCAD mat4)
 * @returns {object} a part as buildAssembly makes them: a reference, with `hardware` ({ kind, fasten, screw }), `moves` (the
 *   item it moves with), `lift` (the way it comes out, for an exploded view) and `allow` (the leaves it may overlap: what it is threaded into)
 */
export function hardwarePart(h, hostWorld) {
  const m = mat4.multiply(mat4.create(), hostWorld, h.local),
    move = (polys) => polys.map((poly) => poly.map((v) => vec3.transform([0, 0, 0], v, m)));
  const lift = vec3.transform([0, 0, 0], h.lift, [...hostWorld.slice(0, 12), 0, 0, 0, 1]);
  return {
    name: `${h.id}.body`,
    item: h.id,
    leaf: h.id,
    object: h.name,
    role: 'reference',
    label: `${h.id}: ${h.name}`,
    part: 'body',
    geometry: jscad.transforms.transform(m, h.shape.geometry),
    polygons: move(h.shape.polygons),
    triangles: move(h.shape.triangles),
    shape: `${h.shape.hash}:body`,
    hash: `${h.shape.hash}:body`,
    local: h.shape.polygons,
    localTriangles: h.shape.triangles,
    m,
    hardware: {
      kind: h.kind,
      name: h.name,
      fasten: h.fasten,
      screw: h.screw,
      thread: h.thread,
      grams: h.grams,
      from: h.label,
      length: h.length,
      head: h.head,
      ...(h.printed ? { printed: true } : {}),
    },
    moves: h.hostItem,
    with: h.with,
    lift,
    allow: h.allow,
  };
}

// fasten.access for one screw, with the order of assembly: a part over the head that goes on later is no trouble
function accessSays(sc, rel, order, numbered = null) {
  const acc = sc.access,
    t = acc.tool,
    values = { key: t.size, radius: t.radius, reach: t.reach };
  if (!acc.blockers.length)
    return {
      level: 'pass',
      text: `${an(t.name)} ${t.name} reaches the head along its axis: nothing within ${mm(t.radius)} mm of it for ${mm(t.reach)} mm over the head (${t.rests[0]}, ${t.rests[1]})`,
      values,
    };
  const names = (list) => list.map((b) => `${b.item} (${mm(b.z)} mm over the head)`).join(' and ');
  const ballEnd = () =>
    t.size && acc.tilt == null && /hex key/.test(t.name)
      ? `, and a ball-end key tilted ${mm(peekRuleSet('hexkey').rules.ball_end_tilt.value)}° does not clear it either`
      : '';
  // A part the screw itself joins (a blind join's post, whose slot the head sits in) is in place before the screw is
  // done up, so it can never go on after the key: what stands over the head there blocks it, in any order (issue
  // #640). Said here for every screw, not only the one the order check names first (it stops at the first it cannot
  // place, and gives no steps then, which once let the rest pass as "before <the post> goes on over it")
  const own = new Set([...rel.through, rel.into].map(top)),
    member = acc.blockers.find((b) => own.has(b.item));
  if (member && acc.tilt == null)
    return {
      level: 'fail',
      text: `${an(t.name)} ${t.name} cannot reach the head: ${member.item} stands over it, ${mm(member.z)} mm up the screw's axis, and it is one of the parts the screw joins, so it is in place before the screw is done up${ballEnd()}. Move the screw, or open a way through ${member.item} to the head`,
      values: { ...values, distance: member.z },
      wall: member.item,
    };
  const stuck = order?.stuck?.fasten === rel.index && order.stuck.screws?.includes(sc.index) ? order.stuck : null;
  if (stuck) {
    const b = acc.blockers.find((x) => x.item === stuck.wall) ?? acc.blockers[0],
      tail = stuck.text.split(`${stuck.wall} stands over it`)[1] ?? '';
    return {
      level: 'fail',
      text: `${an(t.name)} ${t.name} cannot reach the head: ${b.item} stands over it, ${mm(b.z)} mm up the screw's axis${tail}${ballEnd()}. Move the screw, open a way through ${b.item}, or fit ${b.item} after`,
      values: { ...values, distance: b.z },
      wall: b.item,
    };
  }
  const step = (id) => order?.steps?.find((st) => st.items.includes(id))?.n,
    last = Math.max(...[...rel.through, rel.into].map((n) => step(top(n)) ?? Infinity));
  const after = order && !order.stuck && acc.blockers.every((b) => step(b.item) > last);
  if (acc.tilt != null && (!after || member))
    return {
      level: 'warn',
      text: `only a ball-end ${t.name} reaches the head, tilted up to ${mm(acc.tilt)}° (hexkey.ball_end_tilt): ${names(acc.blockers)} stand${acc.blockers.length > 1 ? '' : 's'} on the straight line, and a ball end takes less torque than a straight key`,
      values: { ...values, tilt: acc.tilt },
    };
  // The order check stopped at another screw it cannot reach, so it gives no steps: whether what stands over this head
  // goes on after the screw is done up is not known, and is not passed as if it were
  if (order?.stuck) {
    const one = acc.blockers.length === 1;
    return {
      level: 'info',
      text: `${names(acc.blockers)} stand${one ? 's' : ''} over the head, in the way of ${an(t.name)} ${t.name}: whether ${one ? 'it goes' : 'they go'} on after the screw is done up is not known until the order of assembly is found (put right what assembly.order says first)`,
      values: { ...values, distance: acc.blockers[0].z },
    };
  }
  const said = numbered ?? step;
  return {
    level: 'pass',
    text: `${an(t.name)} ${t.name} reaches the head before ${acc.blockers.map((b) => `${b.item}${said(b.item) ? ` (step ${said(b.item)})` : ''}`).join(' and ')} goes on over it`,
    values: { ...values, distance: acc.blockers[0].z },
  };
}
const RANK = { fail: 0, warn: 1, info: 2, pass: 3 };
// fasten.load where the load is not shared out to the screws, as a note (loadOf's `note`): the joint's parts are held
// to the ground by other ways too ('closed'); the screws do not stand parallel ('skew'); or fasten.end fails for some of
// them ('ended', issue #749), which are named, so that no pass stands beside an end that nothing known holds
function noteSays(f, rel, lead, L, refs) {
  if (L.note === 'closed')
    return f(
      'info',
      `${lead}: ${[...rel.through, rel.into].join(' and ')} are held to the ground by other ways too, so what this joint carries is not shared out to its screws`,
      null,
      { code: 'fasten.load', refs },
    );
  if (L.note === 'skew')
    return f('info', `${lead}: the screws do not stand parallel, so the load is not shared out between them`, null, {
      code: 'fasten.load',
      refs,
    });
  const one = L.ended.length === 1,
    which =
      rel.screws.length === 1
        ? 'the screw'
        : L.ended.length === rel.screws.length
          ? 'the screws'
          : `screw${one ? '' : 's'} ${L.ended.map((sc) => `${sc.index + 1} (${sc.name})`).join(', ')}`;
  return f(
    'info',
    `${lead}: what the joint carries is not worked out: fasten.end fails for ${which}, so nothing known holds ${one ? 'it' : 'them'}. Put the end right first`,
    null,
    { code: 'fasten.load', refs: { ...refs, ended: L.ended.map((sc) => sc.name) } },
  );
}
// fasten.load for one relation: what it carries, the screw that takes the most against its strength, and slipping
function loadSays(s, f, rel, lead) {
  const L = rel.load;
  if (!L) return;
  const refs = {
    fasten: rel.index,
    screw: rel.screw,
    through: rel.through,
    into: rel.into,
    screws: rel.screws.map((sc) => sc.name),
    ...(s.pose ? { pose: s.pose } : {}),
  };
  if (L.note) return noteSays(f, rel, lead, L, refs);
  const n = rel.screws.length,
    w = L.worst,
    who = (x) => (n > 1 ? `screw ${x.sc.index + 1} (${x.sc.name})` : 'the screw'),
    r1 = (x) => +x.toFixed(1);
  const equal = L.torques.length && L.screws.every((x) => Math.abs(x.shear - L.screws[0].shear) < 1e-6);
  const motor = L.torques
    .map(
      (q) =>
        `${q.id}'s ${mm(+q.torque.toFixed(3))} N m about its shaft (what it gives at its working speed), ${mm(r1(L.share))} N ${n > 1 ? 'on each screw' : 'on the screw'} from that alone`,
    )
    .join(' and ');
  const carries = `${L.beyond.join(', ')}, ${mm(+L.kg.toFixed(3))} kg${L.hung ? ` with the load${L.hung > 1 ? 's' : ''} hung on ${L.beyond.length > 1 ? 'them' : 'it'}` : ''}${motor ? `, and ${motor}` : ''}`;
  const x0 = w.r.findings[0],
    rests = L.rests.length ? ` It rests on estimates: ${L.rests.join(', ')}` : '',
    // (the hole its thread is in, whose size sets the depth of the tooth: issue #710)
    holeSays =
      w.sc.hole && w.r.proof != null && w.r.strip != null
        ? `. Its thread's strength is worked on ${w.sc.hole.short}`
        : '';
  // the screw that takes the most, or, where several hold the same margin to the hundredth, all of them alike: the one
  // whose figures follow is the one pulled harder
  const tied = L.alike.length > 1 ? L.alike : null,
    names = (xs) =>
      xs
        .map(who)
        .join(', ')
        .replace(/, ([^,]*)$/, ' and $1'),
    most = tied
      ? `${names(tied)} take the most alike${tied.some((x) => r1(Math.max(0, x.tension)) !== r1(Math.max(0, w.tension))) ? `, ${who(w)} pulled the harder` : ''}`
      : `${who(w)} takes the most`;
  const values = {
    margin: w.r.margin === Infinity ? null : w.r.margin,
    tension: r1(Math.max(0, w.tension)),
    shear: r1(w.shear),
    preload: w.r.preload.force,
    torque: w.r.preload.torque,
    ...(w.sc.hole && w.r.proof != null && w.r.strip != null ? { strip: w.r.strip, hole: w.sc.hole.diameter } : {}),
    kg: +L.kg.toFixed(4),
    ...(L.share != null ? { share: L.share } : {}),
    screws: L.screws.map((x) => ({
      screw: x.sc.name,
      tension: r1(Math.max(0, x.tension)),
      shear: r1(x.shear),
      margin: x.r.margin === Infinity ? null : x.r.margin,
    })),
  };
  f(
    x0.level,
    `${lead} carry ${carries}: ${most}: ${x0.text}${holeSays}${L.tighten != null && rel.torque == null ? `. Tighten to ${mm(L.tighten)} N m` : ''}.${rests}`,
    x0.level === 'pass' ? null : `${rel.label}: load`,
    {
      code: 'fasten.load',
      at: w.sc.at.map(r3),
      between: w.sc.between.map((p) => p.map(r3)),
      values,
      refs: {
        ...refs,
        rests: L.rests,
        ...(equal ? { each: true } : {}),
        ...(tied ? { alike: tied.map((x) => x.sc.name) } : {}),
      },
    },
  );
  if (L.slip) {
    // (by its code: a hole that leaves shallow teeth comes before it, issue #710)
    const y = L.slip.r.findings.find((q) => q.code === 'screwLoad.slip');
    f(y.level, `${lead}: ${who(L.slip)}: ${y.text}`, y.level === 'pass' ? null : `${rel.label}: slips`, {
      code: 'fasten.load',
      at: L.slip.sc.at.map(r3),
      values: y.values,
      refs,
    });
  }
  if (L.turns != null)
    f(
      'warn',
      `${lead}: a twist of ${mm(L.turns)} N m about the one screw is held by friction alone: a second screw would hold it by shear`,
      `${rel.label}: turns`,
      { code: 'fasten.load', values: { turns: L.turns }, refs },
    );
}
/**
 * The fasten findings of an assembly, in its findings shape: each relation's screws said together where they agree,
 * one by one where they do not, each with `at` (under the head) and `between` (head to tip) so a viewer points at the screw.
 * @param {object} s a built assembly (or one of its poses) @param {Function} f the check's f(level, text, card, extra)
 * @param {{ placeItems: Function }} helpers
 */
export function fastenChecks(s, f, { placeItems }) {
  if (!s.a.fasten?.length) return;
  const r = s.fastened ?? fastenOf(s, placeItems(s.motion, s.jointValues));
  // the key's way, in the build pose: with the order, which places a part that covers a head after the screw
  const built = s.pose == null || s.pose === s.motion.pose,
    wanted = built && r.relations.some((rel) => rel.screws.some((sc) => sc.access?.blockers.length));
  const order = wanted && isBuilt(s) ? orderOf(s) : null,
    access = new Map();
  // the step numbers said are cad order's: a frame's build where the assembly has joins (none where that build is refused)
  const numbered = wanted && s.joins?.length ? frameStepOf(frameBuild(s)) : null;
  if (built)
    for (const rel of r.relations)
      for (const sc of rel.screws) if (sc.access) access.set(sc, [accessSays(sc, rel, order, numbered)]);
  for (const rel of r.relations) {
    const n = rel.screws.length,
      lead = `${rel.label}, ${n === 1 ? `${an(rel.screw)} ${rel.screw} screw` : `${n} ${rel.screw} screws`}`;
    for (const g of rel.general)
      f(g.level, `${rel.label}: ${g.text}`, `${rel.label}: no screws`, {
        code: g.code,
        refs: { fasten: rel.index, through: rel.through, into: rel.into },
      });
    // (each code in CODES' order; a code a screw was found under that CODES lacks is said after them, never dropped)
    const codes = [...new Set([...CODES, ...rel.screws.flatMap((sc) => Object.keys(sc.found))])];
    for (const code of codes) {
      const groups = new Map();
      for (const sc of rel.screws)
        for (const x of (code === 'fasten.access' ? access.get(sc) : sc.found[code]) || []) {
          const key = `${x.level}|${x.text}`;
          if (!groups.has(key)) groups.set(key, { ...x, screws: [] });
          groups.get(key).screws.push(sc);
        }
      for (const g of [...groups.values()].sort((a, b) => RANK[a.level] - RANK[b.level])) {
        const all = g.screws.length === n,
          first = g.screws[0],
          who = all ? lead : `${rel.label}, ${g.screws.map((sc) => `screw ${sc.index + 1} (${sc.name})`).join(', ')}`;
        f(
          g.level,
          `${who}: ${g.text}`,
          g.level === 'pass' || g.level === 'info' ? null : `${rel.label}: ${code.split('.')[1]}`,
          {
            code,
            at: first.at.map(r3),
            between: first.between.map((p) => p.map(r3)),
            ...(g.values ? { values: g.values } : {}),
            refs: {
              ...(g.wall ? { wall: g.wall } : {}),
              fasten: rel.index,
              screw: rel.screw,
              through: rel.through,
              into: rel.into,
              screws: g.screws.map((sc) => sc.name),
              ...(g.screws.length > 1 ? { places: g.screws.map((sc) => sc.at.map(r3)) } : {}),
              ...(s.pose ? { pose: s.pose } : {}),
            },
          },
        );
      }
    }
    loadSays(s, f, rel, lead);
  }
}

// ---------- the older forms, said as one fasten ----------
// A holes fit and a fit that fastens the same two items say apart what a fasten says at once. The screw is read from the
// fit's fastener ("M2x6"), else a thread set the holes fit's depth names (m2.insert_length), else the board's mounting
// holes as drawn: the largest metric thread narrower than the narrowest of them.
const metric = (t) => {
  const m = /^M(\d+(?:\.\d+)?)$/.exec(t);
  return m ? Number(m[1]) : null;
};
function screwFrom(h, fit, s) {
  try {
    const n = fit.fastener && parseName(String(fit.fastener));
    if (n && (n.item === 'screw' || n.item === 'thread'))
      return `${n.thread}${n.length != null ? `x${n.length}` : ''} ${n.head ?? 'cap'}`;
  } catch {
    // (a fastener in words, "Two push pins", names no thread)
  }
  let sets = {};
  try {
    sets = fixingsContext({ project: s.project, dir: paths.project(s.project) }).context.sets;
  } catch {
    // (the project's fixings can't be read: only the kit's own threads are known)
  }
  const known = threads({ sets }),
    set = /\b[mM](\d+(?:_\d+)?)\.\w/.exec([h.depth, h.ring].filter((x) => typeof x === 'string').join(' '));
  if (set) {
    const t = `M${set[1].replace('_', '.')}`;
    if (known.includes(t)) return `${t} cap`;
  }
  const board = s.objects.find((o) => o.id === top(h.holes))?.built,
    ds = (board?.circuit || [])
      .filter((e) => e.type === 'pcb_hole' && !e.pcb_component_id)
      .map((e) => e.hole_diameter)
      .filter((d) => d > 0);
  if (!ds.length) return null;
  const d = Math.min(...ds),
    fit1 = known.filter((t) => metric(t) != null && metric(t) < d).sort((a, b) => metric(b) - metric(a))[0];
  return fit1 ? `${fit1} cap` : null;
}

/**
 * The fasten that would stand for each holes fit whose two items a fit that fastens also joins, and that no fasten
 * names yet: the entry to paste, and where the two fits are in "fits".
 * @param {{ a: object, project: string, objects: object[] }} s a built assembly
 * @returns {{ fasten: object, holes: number, fastens: number, pair: string[], label: string, screw: string | null }[]}
 */
export function fastenFromFits(s) {
  const fits = s.a.fits || [],
    out = [],
    named = new Set((s.a.fasten || []).flatMap((x) => [...(x.through || []), x.into].map(top)));
  fits.forEach((h, i) => {
    if (!h.holes || !h.into || h.direction === 'up') return; // (screws from below: through and into the other way round, said by hand)
    const pair = [top(h.holes), top(h.into)],
      same = (x) =>
        typeof x.a === 'string' &&
        typeof x.b === 'string' &&
        [top(x.a), top(x.b)].sort().join() === [...pair].sort().join();
    const k = fits.findIndex((x) => x.fastens && !x.holes && same(x));
    if (k < 0 || pair.every((n) => named.has(n))) return;
    const screw = screwFrom(h, fits[k], s),
      note = h.label || h.note || fits[k].note;
    out.push({
      fasten: { screw: screw ?? 'M3 cap', through: [h.holes], into: h.into, holes: h.holes, ...(note ? { note } : {}) },
      holes: i,
      fastens: k,
      pair,
      label: h.label || `${h.holes} into ${h.into}`,
      screw,
    });
  });
  return out;
}
