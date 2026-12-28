// What the machine's own weight and its payload do to it: the force and tipping moment each joint's bearing or printed
// location takes, how far the links bend, how fast the arm rings, and what acceleration the motors can give it. Masses come
// from the parts as drawn (volume and density), the bought parts' rules, the loads the assembly declares with a mass and
// the task's payload: one list (lib/carried.mjs pointMasses) that every check here, the motor checks and the guides'
// carriage checks read. Findings in the assembly's shape.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { grid as makeGrid, analyse, positions } from '@rulecad/fea';
import { env } from './env.mjs';
import { jacobian } from '@rulecad/robots';
import { performance } from '@rulecad/motors';
import { writeCacheFile, readCacheJson } from './cache-file.mjs';
import { feKey } from './fe-key.mjs';
import { slowSolve } from './fe-note.mjs';
import { paths } from './workspace.mjs';
import { solidFill } from './optimise.mjs';
import { partMaterials, judgedIn } from './materials.mjs';
import { trainFrom, workingSpeed, atCurrent } from './motors.mjs';
import { axisOf, beyond, partMasses, pointMasses, loadAt, driveLoadAt, countedFor, massesCounted } from './carried.mjs';
import { sample, chainOf } from './task.mjs';
import { carriageChecks } from './guides.mjs';
import { loadsOn } from './belts.mjs';
import * as modelLink from '@rulecad/model-link';
import { mul as matrixMul } from '@rulecad/model-link/matrix';
import { sub, dot, scale, cross, norm } from './helpers.mjs';
import { jointDriven, jointMoves, jointSlides } from './joint-kinds.mjs';

const G = 9.80665;
/** What a part is judged by where neither its material nor the project's gives a strength: a weak plastic's figures. */
const NO_FIGURES = { name: 'plastic', strength: 30, modulus: 2500, poisson: 0.36 };
const n3 = (x, d = 2) => String(Number(x.toFixed(d)));
const rowsAt = (W, p) =>
  [0, 1, 2].map((k) => W[4 * k] * p[0] + W[4 * k + 1] * p[1] + W[4 * k + 2] * p[2] + W[4 * k + 3]);
const invAt = (W, p) => {
  const q = [p[0] - W[3], p[1] - W[7], p[2] - W[11]];
  return [
    W[0] * q[0] + W[4] * q[1] + W[8] * q[2],
    W[1] * q[0] + W[5] * q[1] + W[9] * q[2],
    W[2] * q[0] + W[6] * q[1] + W[10] * q[2],
  ];
};

/**
 * The working figures of the load checks and of the acceleration a task is planned at, each with what it rests on, in
 * fasten.mjs's FASTEN shape. A finding that rests on one names it in its refs (`figures: ['LOAD_CHECK.planned']`).
 */
export const LOAD_CHECK = {
  planned: {
    value: 0.7,
    unit: '× the limit',
    rule: "Where the task gives no accel, it is planned at this share of the worst acceleration its motors give at the tool: the rest is kept for what the figures leave out (the drivers' losses, a supply that sags, friction in the joints), so the motors do not run at the edge of skipping a step",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
  accel: {
    value: 500,
    unit: 'mm/s²',
    rule: "The acceleration cad machine writes where the task gives no accel and its motors give no figure to plan on (a motor's rule set with no rotor inertia): a gentle figure for a small printed machine. FRAME_CHECK.ramp is the same figure",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
  speed: {
    value: 50,
    unit: 'mm/s',
    rule: "The tool's speed a drawing is planned and timed at where the task gives no speed",
    kind: 'default',
    source: 'A working figure of @rulecad/cad: a pen plotter drawing steadily',
    checked: '2026-12-11',
  },
  margin: {
    value: 2,
    unit: '× the load',
    rule: "A joint's bearings or printed clips pass joint.moment when they take this many times the load the joint puts on them (the bearings' static rating, the clips' strength): under it, a warning; under 1, a failure",
    kind: 'default',
    source:
      'A working figure of @rulecad/cad: the factor of two the kit puts on parts under a known load (MOTOR_CHECK.mount)',
    checked: '2026-12-11',
  },
};

/** Each moving thing's mass in kg and its centre in its item's frame (lib/carried.mjs partMasses). */
export function massesOf(s, { placeItems, jointValues }) {
  const W = placeItems(s.motion, jointValues(s.motion, s.motion.pose ?? undefined));
  return partMasses(s, W, partMaterials(s));
}

// A joint's value set through its leader when it follows a motor off the chain (a gearbox's output): the model moves by its leader
const chainSet = (motion, names, q) =>
  Object.fromEntries(
    names.map((n, i) => {
      const j = motion.joints.find((x) => x.id === n),
        lead = j?.follow && !names.includes(j.follow[0]) ? j.follow : null;
      return lead ? [lead[0], [(q[i] - (lead[2] ?? 0)) / (lead[1] ?? 1)]] : [n, [q[i]]];
    }),
  );
// A mesh's bounding box, as lo and hi: a loop, as a large part's triangles overflow Math.min(...spread)
function extent(tris) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const t of tris)
    for (const p of t)
      for (let k = 0; k < 3; k++) {
        if (p[k] < lo[k]) lo[k] = p[k];
        if (p[k] > hi[k]) hi[k] = p[k];
      }
  return { lo, hi };
}
export { beyond };

// The poses the machine will be in: the task's samples, the named poses, or each joint at its ends
/** The poses the machine will be in: the task's samples, the named poses, or each joint at its ends; and as drawn. */
export function posesOf(s, jointValues) {
  const motion = s.motion,
    base = jointValues(motion, motion.pose ?? undefined),
    leads = Object.fromEntries(Object.entries(base).filter(([id]) => !motion.joints.find((x) => x.id === id)?.follow)),
    out = [];
  for (const p of Object.keys(motion.poses || {})) out.push({ label: `pose ${p}`, values: jointValues(motion, p) });
  if (s.task) {
    const { c, r } = sample(s),
      every = Math.max(1, Math.ceil(r.samples.length / 40));
    r.samples
      .filter((x, i) => x.reachable && !(i % every))
      .forEach((x) =>
        out.push({
          label: 'on the task',
          point: x.point,
          values: jointValues(motion, { ...leads, ...chainSet(motion, c.names, x.q) }),
        }),
      );
  }
  if (!out.length)
    for (const j of motion.joints.filter((x) => !x.follow && x.dofs.length === 1))
      for (const v of j.dofs[0].slice(0, 2))
        out.push({ label: `${j.id} at ${n3(v, 1)}`, values: jointValues(motion, { ...leads, [j.id]: [v] }) });
  out.push({ label: 'as drawn', values: base });
  return out;
}

const X0 = 0.6,
  Y0 = 0.5; // ISO 76, a single deep-groove ball bearing's static factors
function bearingMargin(rows, loads) {
  const [first] = rows,
    pair = rows.length >= 2;
  const span = pair ? Math.abs(rows[1].along - rows[0].along) : (first.bore + first.outer) / 2; // mm: a pair's spacing, or the balls' pitch circle
  // (nothing tipping it puts nothing on them, also where the two stand at one place: 0 / 0 is no number, and passed)
  const tipped = loads.tipping > 0 ? (loads.tipping * 1000) / span : 0,
    radial = pair ? loads.radial / rows.length + tipped : loads.radial + 2 * tipped;
  const P0 = Math.max(radial, X0 * radial + Y0 * (loads.axial / (pair ? 2 : 1)));
  return { P0, C0: first.C0, margin: first.C0 / P0, span };
}

/**
 * A printed location's weakest clip, from FE on the part as drawn: fixed at its foot, the load at its head. Kept in
 * .cache under a hash of every triangle and the material (fe-key.mjs). Exported for its tests.
 * @param {number[][][]} tris the clip's triangles, in mm
 * @param {number[]} force the load at its head, N
 * @param {number} modulus its material's stiffness, MPa
 * @param {number} nu its material's Poisson's ratio
 * @param {number} cell the FE cells' size, mm
 * @returns {{ stress: number, deflection?: number, thin?: boolean, slow?: string }} slow: the FE solver's warning, where
 *   it took the slow way
 */
export function clipStress(tris, force, modulus, nu, cell) {
  const file = paths.cache('clip', feKey('clip', [tris, force, modulus, nu, cell])),
    kept = !env.CAD_NO_CACHE && readCacheJson(file);
  if (kept) return kept;
  const { lo, hi } = extent(tris),
    n = hi.map((h, k) => Math.max(1, Math.ceil((h - lo[k]) / cell)));
  const gr = { nx: n[0], ny: n[1], nz: n[2], h: cell },
    density = solidFill(tris, gr, lo),
    g = makeGrid(gr),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs);
  // nodes at the foot (the lowest two layers) are held, and the load shared over the top two layers
  const at = positions(g),
    nodeZ = (id) => Math.round(at[id][2] / cell),
    onPart = new Uint8Array(g.nodes);
  for (let e = 0; e < density.length; e++)
    if (density[e] >= 0.5) for (let k = 0; k < 8; k++) onPart[g.edof[e * 24 + 3 * k] / 3] = 1;
  const tops = [];
  for (let id = 0; id < g.nodes; id++) {
    if (!onPart[id]) continue;
    const z = nodeZ(id);
    if (z <= 1) for (let k = 0; k < 3; k++) fixed[3 * id + k] = 1;
    if (z >= n[2] - 1) tops.push(id);
  }
  if (!tops.length) return { stress: 0, thin: true };
  for (const id of tops) for (let k = 0; k < 3; k++) f[3 * id + k] = force[k] / tops.length;
  const a = analyse({ grid: g, density, material: { E: modulus, nu }, fixed, loads: [f] });
  // the stress at the clip's surface (fea's analyse().surface): its cells' centres, half a cell inside, read a bent
  // clip 10 to 30% low on cells this size
  let most = 0;
  for (let e = 0; e < density.length; e++) if (density[e] >= 0.5 && a.surface[0][e] > most) most = a.surface[0][e];
  const out = { stress: most, deflection: a.deflection[0].most, ...(a.warning ? { slow: a.warning } : {}) };
  writeCacheFile(file, JSON.stringify(out));
  return out;
}

/**
 * joint.moment: what each joint's bearings or printed clips take, at its worst pose, from the weight of every mass
 * beyond it (lib/carried.mjs pointMasses: the parts, the declared loads with a mass, the task's payload), each finding
 * saying what it counted. A guide's carriage is carriageChecks' (lib/guides.mjs). @param {object} s a built assembly
 * @param {Function} f the findings' sink @param {{ placeItems: Function, mul: Function, jointValues: Function }} helpers
 * @param {{ item: number, kg: number, point: number[], kind: string }[]} masses pointMasses' list
 * @returns {Record<string, object>} each joint's loads at its worst pose
 */
export function momentChecks(s, f, helpers, masses) {
  const motion = s.motion,
    { placeItems, mul, jointValues } = helpers,
    specs = new Map((s.a.joints || []).map((j) => [j.id, j])),
    poses = posesOf(s, jointValues),
    out = {};
  const materials = partMaterials(s);
  for (const j of motion.joints) {
    if (!jointDriven(j)) continue;
    if (specs.get(j.id)?._guide) continue; // (a guide's carriage: carriageChecks holds it to its ratings)
    let worst = null;
    for (const p of poses) {
      const w = placeItems(motion, p.values),
        L = loadAt(motion, masses, w, j, mul);
      if (!worst || L.tipping + L.radial / 50 > worst.L.tipping + worst.L.radial / 50) worst = { L, p, w };
    }
    if (!worst || !worst.L.carried) continue;
    const { L, p } = worst,
      spec = specs.get(j.id) ?? {},
      at = L.O,
      refs = { joint: j.id },
      counted = massesCounted(masses.filter((m) => beyond(motion, j, m.item))),
      say = `${n3(L.carried * 1000, 0)} g carried: ${n3(L.tipping, 3)} N m tipping, ${n3(L.radial, 2)} N across and ${n3(L.axial, 2)} N along it, worst ${p.label} (${counted.text})`,
      values = { axial: L.axial, radial: L.radial, tipping: L.tipping, carried: L.carried, counted: counted.values };
    out[j.id] = { ...values, pose: p.label };
    if (spec.support?.bearings?.length) {
      const rows = spec.support.bearings.map((id) => {
        const o = s.objects.find((x) => x.id === id);
        if (!o || !['bearing', 'linear_bearing'].includes(o.bought?.part))
          throw new Error(`joint ${j.id}: support names "${id}", which isn't a bought bearing`);
        const v = o.built.values,
          W = worst.w[motion.items.findIndex((x) => x[0] === id)];
        return {
          id,
          bore: v.bore,
          outer: v.outer_diameter,
          C0: v.static_rating,
          along: dot(sub([W[3], W[7], W[11]], L.O), L.Z),
        };
      });
      const m = bearingMargin(rows, L),
        level = m.margin < 1 ? 'fail' : m.margin < LOAD_CHECK.margin.value ? 'warn' : 'pass';
      f(
        level,
        `${j.id}: ${say}. ${rows.map((r) => r.id).join(' and ')} take ${n3(m.P0, 1)} N equivalent against ${n3(m.C0, 0)} N static, ${n3(m.margin, 1)} times over`,
        level === 'pass' ? null : `${j.id}: bearing ${n3(m.margin, 1)}×`,
        {
          code: 'joint.moment',
          at,
          refs: { ...refs, bearings: rows.map((r) => r.id), figures: ['LOAD_CHECK.margin'] },
          values: { ...values, equivalent: m.P0, rating: m.C0, margin: m.margin },
        },
      );
    } else if (spec.support?.clips?.length) {
      const clips = spec.support.clips,
        D = s.num(spec.support.pitch ?? 40) / 2,
        share = L.axial / clips.length + (L.tipping * 1000 * 2) / (clips.length * D),
        cell = s.num(spec.support.cell ?? 0.8);
      let worstClip = null;
      for (const id of clips) {
        const parts = s.parts.filter((x) => x.item === id || x.leaf === id);
        if (!parts.length) throw new Error(`joint ${j.id}: support names a clip "${id}", which isn't a part`);
        // (each clip in its own material: the worst is the one nearest its own strength)
        const { figures: mat, unknown } = judgedIn(parts, materials, NO_FIGURES);
        if (!mat) {
          f('info', `${j.id}: ${say}. The clip ${id} is not judged: ${unknown}`, null, {
            code: 'joint.moment',
            at,
            refs: { ...refs, clip: id },
            values,
          });
          continue;
        }
        const tris = parts.flatMap((x) => x.triangles),
          r = clipStress(tris, scale(L.Z, -share), mat.modulus, mat.poisson ?? 0.36, cell),
          margin = mat.strength / r.stress;
        if (!worstClip || margin < worstClip.margin) worstClip = { id, ...r, margin, strength: mat.strength };
        slowSolve(f, `${j.id}: clip ${id}`, r.slow, `"cell" on the joint's support (${cell} mm)`, {
          ...refs,
          clip: id,
        });
      }
      if (!worstClip) continue; // (every clip a metal of no alloy named: said above)
      const { strength, margin } = worstClip,
        level = margin < 1 ? 'fail' : margin < LOAD_CHECK.margin.value ? 'warn' : 'pass';
      f(
        level,
        `${j.id}: ${say}. ${clips.length} printed clips, the worst (${worstClip.id}) at ${n3(worstClip.stress, 2)} MPa against ${strength} MPa (FE on ${cell} mm cells, an estimate), ${n3(margin, 1)} times over`,
        level === 'pass' ? null : `${j.id}: clip ${n3(margin, 1)}×`,
        {
          code: 'joint.moment',
          at,
          refs: { ...refs, clips, figures: ['LOAD_CHECK.margin'] },
          values: { ...values, stress: worstClip.stress, strength, margin },
        },
      );
    } else
      f(
        s.task && (s.a.gravity || s.task.payload != null) ? 'warn' : 'info',
        `${j.id}: ${say}, and nothing named takes it: give the joint a "support" (bearings, or printed clips)`,
        `${j.id}: no support named`,
        { code: 'joint.moment', at, refs, values },
      );
  }
  return out;
}

/**
 * A link bent: held at its parent joint, the carried weight at its far end. δ from the FE, the tilt from a cantilever's
 * relation (1.5 δ / L), carried on to the tool. Kept in .cache, as this is the slow part, under a hash of every
 * triangle and the material (fe-key.mjs). Exported for its tests.
 * @param {number[][][]} tris the link's triangles, in mm
 * @param {number[]} O where it is held (its parent joint), mm
 * @param {number[]} far where the load is put on it, mm
 * @param {number[]} force the load, N
 * @param {number} E its material's stiffness, MPa
 * @param {number} nu its material's Poisson's ratio
 * @param {number} cell the FE cells' size, mm
 * @param {{ count: number, E: number }[]} [stiff] where the link is bolted up of parts of several materials: how many of
 *   the triangles each part has, in order, and its stiffness; E is then the stiffest's, and each cell bends as stiffly
 *   as what fills it
 * @returns {{ deflection: number, stress?: number, cell: number, missing?: boolean, slow?: string }} slow: the FE
 *   solver's warning, where it took the slow way
 */
export function linkFE(tris, O, far, force, E, nu, cell, stiff) {
  const file = paths.cache('link', feKey('link', [tris, O, far, force, E, nu, cell, ...(stiff ? [stiff] : [])])),
    kept = !env.CAD_NO_CACHE && readCacheJson(file);
  if (kept) return kept;
  const { lo, hi } = extent(tris),
    n = hi.map((h, k) => Math.max(1, Math.ceil((h - lo[k]) / cell)));
  const gr = { nx: n[0], ny: n[1], nz: n[2], h: cell },
    density = solidFill(tris, gr, lo),
    g = makeGrid(gr),
    fixed = new Uint8Array(g.dofs),
    f = new Float64Array(g.dofs),
    onPart = new Uint8Array(g.nodes);
  for (let e = 0; e < density.length; e++)
    if (density[e] >= 0.5) for (let k = 0; k < 8; k++) onPart[g.edof[e * 24 + 3 * k] / 3] = 1;
  const nodeAt = positions(g),
    pos = (id) => [lo[0] + nodeAt[id][0], lo[1] + nodeAt[id][1], lo[2] + nodeAt[id][2]];
  const R = 3 * cell,
    held = [],
    near = [];
  for (let id = 0; id < g.nodes; id++)
    if (onPart[id]) {
      const p = pos(id);
      if (norm(sub(p, O)) <= R + 4) held.push(id);
      if (norm(sub(p, far)) <= R + 4) near.push(id);
    }
  if (!held.length || !near.length) return { deflection: 0, cell, missing: true };
  for (const id of held) for (let k = 0; k < 3; k++) fixed[3 * id + k] = 1;
  for (const id of near) for (let k = 0; k < 3; k++) f[3 * id + k] = force[k] / near.length;
  // (a cell's stiffness is its share of the stiffest material's: how full it is, times the mean of what fills it)
  const bends = Float64Array.from(density);
  if (stiff) {
    const filled = new Float64Array(density.length),
      stiffness = new Float64Array(density.length);
    let from = 0;
    for (const part of stiff) {
      const own = solidFill(tris.slice(from, (from += part.count)), gr, lo);
      for (let e = 0; e < own.length; e++) {
        filled[e] += own[e];
        stiffness[e] += own[e] * part.E;
      }
    }
    for (let e = 0; e < bends.length; e++) if (filled[e] > 0) bends[e] *= Math.min(1, stiffness[e] / filled[e] / E);
  }
  const size = norm(force),
    a = analyse({ grid: g, density: bends, material: { E, nu }, fixed, loads: [f] }),
    out = {
      deflection: size ? a.compliance[0] / size : 0,
      // its peak stress at the surface (fea's analyse().surface), not at the cells' centres, which read it low
      stress: Array.from(a.surface[0]).reduce((m, x, e) => (density[e] >= 0.5 && x > m ? x : m), 0),
      cell,
      ...(a.warning ? { slow: a.warning } : {}),
    };
  writeCacheFile(file, JSON.stringify(out));
  return out;
}

/**
 * link.deflection and assembly.frequency: each link of the task's chain bent by FE under the weight of every mass beyond
 * its joint (pointMasses' list, as momentChecks), at full stretch and folded; the drop at the tool, and the lowest mode
 * from it. @param {object} s a built assembly with a task @param {Function} f the findings' sink
 * @param {{ placeItems: Function, mul: Function, jointValues: Function }} helpers
 * @param {{ item: number, kg: number, point: number[], kind: string }[]} masses pointMasses' list
 * @returns {number} the drop at the tool, mm (0 where nothing was bent)
 */
export function deflectionChecks(s, f, helpers, masses) {
  if (!s.task) return 0;
  const motion = s.motion,
    { placeItems, mul, jointValues } = helpers,
    { c, r } = sample(s),
    ids = motion.items.map((x) => x[0]),
    materials = partMaterials(s),
    // (how stiff a part is: by its own material, a metal named only by its class included; else as it is judged)
    stiffnessOf = (p) => {
      const { figures } = materials(p.leaf ?? p.item);
      return figures.modulus > 0 ? figures : judgedIn([p], materials, NO_FIGURES).figures;
    };
  const reached = r.samples.filter((x) => x.reachable);
  if (!reached.length) return 0;
  const lever = (x) =>
    norm(
      sub(
        x.point,
        rowsAt(
          placeItems(motion, jointValues(motion, motion.pose ?? undefined))[0] || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
          [0, 0, 0],
        ),
      ),
    );
  const far = reached.reduce((a, b) => (lever(b) > lever(a) ? b : a)),
    near = reached.reduce((a, b) => (lever(b) < lever(a) ? b : a));
  const links = motion.joints.filter((j) => c.names.includes(j.id));
  const slowSaid = new Set(); // links whose FE solver said it took the slow way, said once each
  const at = (x, label) => {
    const v = jointValues(motion, chainSet(motion, c.names, x.q)),
      W = placeItems(motion, v),
      rows = [];
    let total = 0,
      carried = 0,
      counted = null,
      tool = x.point,
      dir = (() => {
        const g = motion.gravity || [0, 0, -1],
          l = norm(g);
        return g.map((q) => q / l);
      })();
    links.forEach((j, i) => {
      const group = new Set([j.child]);
      for (let more = true; more;) {
        more = false;
        for (const x of motion.joints)
          if (!jointMoves(x) && group.has(x.parent) && !group.has(x.child)) {
            group.add(x.child);
            more = true;
          }
      } // the link is everything bolted to the joint's child
      const parts = s.parts.filter(
        (p) => group.has(ids.indexOf(p.item)) && p.role !== 'support' && p.role !== 'reference',
      );
      if (!parts.length) return;
      const on = masses.filter((q) => beyond(motion, j, q.item)),
        m = on.reduce((t, q) => t + q.kg, 0);
      if (!m) return;
      const O = axisOf(motion, W, j, mul).O,
        nextJ = links[i + 1],
        end = nextJ ? axisOf(motion, W, nextJ, mul).O : tool,
        Wc = W[j.child];
      const each = parts.map((p) => {
          const Wp = W[ids.indexOf(p.item)];
          return p.localTriangles && Wp
            ? p.localTriangles.map((t) => t.map((q) => invAt(Wc, rowsAt(Wp, q))))
            : p.triangles.map((t) => t.map((q) => invAt(Wc, q)));
        }),
        local = each.flat(),
        stiffness = parts.map(stiffnessOf),
        most = stiffness.reduce((a, b) => (b.modulus > a.modulus ? b : a)),
        mixed = stiffness.some((part) => part.modulus !== most.modulus),
        Lo = invAt(Wc, O),
        Le = invAt(Wc, end),
        F = [
          dir[0] * Wc[0] + dir[1] * Wc[4] + dir[2] * Wc[8],
          dir[0] * Wc[1] + dir[1] * Wc[5] + dir[2] * Wc[9],
          dir[0] * Wc[2] + dir[1] * Wc[6] + dir[2] * Wc[10],
        ].map((q) => q * m * G);
      // the link's own cell: a clip's "cell" (a 2 mm clip at 0.5 mm) on a 170 mm link was 130 000 cells, 3 GB and ten minutes
      const e = extent(local),
        box = [0, 1, 2].map((k) => e.hi[k] - e.lo[k]),
        sup = s.a.joints?.find((x) => x.id === j.id)?.support,
        cell = sup?.linkCell != null ? s.num(sup.linkCell) : Math.max(1, Math.min(4, Math.min(...box) / 3)),
        fe = linkFE(
          local,
          Lo,
          Le,
          F,
          most.modulus,
          most.poisson ?? 0.36,
          cell,
          mixed ? each.map((tris, k) => ({ count: tris.length, E: stiffness[k].modulus })) : undefined,
        ),
        L = norm(sub(Lo, Le)) || 1,
        beyondLength = norm(sub(tool, end)),
        drop = fe.deflection + (1.5 * fe.deflection * beyondLength) / L;
      total += drop;
      if (fe.slow && !slowSaid.has(j.id)) {
        slowSaid.add(j.id); // (once a link, though it is bent at full stretch and folded)
        slowSolve(f, `link ${ids[j.child]}`, fe.slow, `"linkCell" on ${j.id}'s support (${n3(fe.cell, 2)} mm)`, {
          joint: j.id,
        });
      }
      if (m > carried) [carried, counted] = [m, massesCounted(on)]; // (the first link's: it carries all the rest)
      rows.push({ link: ids[j.child], deflection: fe.deflection, at_tool: drop, cell: fe.cell, stress: fe.stress });
    });
    return { label, total, carried, counted, rows };
  };
  const stretch = at(far, 'at full stretch'),
    folded = at(near, 'folded'),
    worst = stretch.total >= folded.total ? stretch : folded;
  if (!worst.rows.length) return 0;
  f(
    'info',
    `the tool drops ${n3(worst.total, 3)} mm ${worst.label}: ${worst.rows.map((x) => `${x.link} ${n3(x.at_tool, 3)} mm`).join(', ')} (FE from the parts as drawn, cells ${worst.rows.map((x) => n3(x.cell, 1)).join(', ')} mm: a person can refine with "linkCell" on the joint's support; ${worst.counted.text})`,
    null,
    {
      code: 'link.deflection',
      predict: { name: 'link.deflection', figure: `drop at ${s.task.tool}`, value: worst.total, unit: 'mm' },
      values: { total: worst.total, rows: worst.rows, label: worst.label, counted: worst.counted.values },
    },
  );
  const finds = [stretch, folded]
      .filter((x) => x.rows.length)
      .map((x) => {
        const k = (x.carried * G) / (x.total || 1e-9),
          Hz = Math.sqrt((k * 1000) / x.carried) / (2 * Math.PI);
        return { ...x, Hz };
      }),
    low = finds.reduce((a, b) => (b.Hz < a.Hz ? b : a));
  const rings =
    s.task.speed != null ? ` Expect visible ringing past about ${n3(Math.max(20, low.Hz * 3), 0)} mm/s.` : '';
  f(
    'info',
    `the lowest mode is about ${n3(low.Hz, 0)} Hz ${low.label}, from the tool's stiffness and the mass it carries.${rings}`,
    null,
    { code: 'assembly.frequency', values: { Hz: low.Hz, label: low.label } },
  );
  return worst.total;
}

// The gravity a joint of a motor's train holds, at the joint that leads it: N m, or on a slide the force along it through
// its lever (mm per radian of its lead). It reads every mass beyond the joint, as motor.torque does: a weight beyond two
// joints of one train loads the motor through both
function gravityAt(motion, loads, j, { poses, slide, lever, placeItems, mul, all }) {
  let gravity = 0;
  for (const p of poses) {
    // the weight along the slide, or its moment about the axis, with what is declared on the joint (lib/carried.mjs)
    const q = Math.abs(driveLoadAt(motion, all, loads, placeItems(motion, p.values), j, mul));
    gravity = Math.max(gravity, slide ? (q * lever) / 1000 : q);
  }
  return gravity;
}

// How far a joint of a motor's train moves for one radian of the joint that leads the train, signed: radians on a
// revolute, mm on a slide (a lead screw's mm a turn over 2π; a rack's first stage is in mm a degree of its gear)
function rateOf(motion, x) {
  if (x.slide) return x.slide.mmPerTurn / (2 * Math.PI);
  // a slide's own or its first stage's figure is mm a degree, as trainFrom reads it: so 180 / π for mm a radian
  let k = jointSlides(x) ? 180 / Math.PI : 1,
    j = x;
  while (j.follow) {
    const [lead, r] = j.follow;
    k *= r;
    j = motion.joints.find((y) => y.id === lead);
  }
  return k;
}

// The inertia a motor turns, at its shaft (kg mm²): each mass by how fast it moves for each radian of the shaft, from
// every joint of the train it is beyond (a forearm swings round the elbow and round the shoulder too, when one motor
// turns both: its speeds about the two add, as vectors). Each joint's share is over its train's efficiency, so a mass
// beyond one joint reads m (r / ratio)² / efficiency, and on a slide m (lever / ratio)² / efficiency, the usual figures
function inertiaAtMotor(motion, carried, train, { base, mul }) {
  const each = train.map((x) => ({
    x,
    axis: axisOf(motion, base, x, mul),
    k: rateOf(motion, x) / Math.sqrt(trainFrom(motion, x.id).efficiency),
  }));
  let I = 0;
  for (const m of carried) {
    const P = rowsAt(base[m.item], m.point);
    let v = [0, 0, 0];
    for (const { x, axis, k } of each)
      if (beyond(motion, x, m.item)) {
        const r = sub(P, axis.O),
          dv = jointSlides(x) ? axis.Z : cross(axis.Z, r);
        v = v.map((q, i) => q + k * dv[i]);
      }
    I += m.kg * dot(v, v);
  }
  return I;
}

// Below this much inertia at the shaft (kg mm², 1 g cm²), a motor's rotor may be most of what it turns, so with no rotor
// figure there is no honest bound on its acceleration
const NEAR_NONE = 0.1;

// One joint's motor.accel: the acceleration its motor can give it (°/s², or mm/s² on a slide), 0 where it stalls, null
// where no motor leads it or its motor's rule set gives no rotor inertia (a warning says so)
function jointAccel(s, f, { placeItems, mul }, carried, { id, base, poses, loads }) {
  const motion = s.motion,
    j = motion.joints.find((x) => x.id === id),
    t = trainFrom(motion, id),
    d = motion.drives.find((x) => x.joint === t.root);
  if (!d) return null;
  // a slide moves t.slide mm for each degree of the joint that leads it: its lever, in mm per radian
  const leverOf = (x, tx) => (jointSlides(x) && tx.slide != null ? (tx.slide * 180) / Math.PI : null);
  const slide = leverOf(j, t) != null,
    lever = leverOf(j, t),
    at = axisOf(motion, base, j, mul).O;
  // Everything the motor turns: each joint of its train (the gears it drives and what they drive, as motor.torque sums
  // them), each mass's inertia from every joint of the train it is beyond, and its weight at every joint of the train it
  // is beyond, as motor.torque counts it. Summed at the motor's shaft, then given at this joint (through its own ratio),
  // so a single joint reads as it did
  const train = motion.joints.filter((x) => x === j || trainFrom(motion, x.id).root === t.root),
    atMotorI = inertiaAtMotor(motion, carried, train, { base, mul });
  let atMotorG = 0;
  for (const x of train) {
    const tx = x === j ? t : trainFrom(motion, x.id),
      lx = leverOf(x, tx);
    atMotorG +=
      gravityAt(motion, loads, x, { poses, slide: lx != null, lever: lx, placeItems, mul, all: carried }) /
      (tx.ratio * tx.efficiency);
  }
  const m = d.model,
    speed = workingSpeed(m, d.spec, d.supply),
    ratio = t.ratio,
    eff = t.efficiency,
    I = atMotorI * ratio * ratio * eff, // kg mm² at this joint
    gravity = atMotorG * ratio * eff, // N m at the joint that leads it
    // the rotor's own inertia, g cm² in the rule set: kg mm². A rule set that gives none leaves it unknown, not 0
    rotorGiven = m.figures.rotor_inertia?.value,
    rotor = rotorGiven != null ? rotorGiven * 0.1 : null,
    kgmm2 = atMotorI + (rotor ?? 0); // kg mm² at the motor (the load alone where the rotor is unknown)
  const avail = atCurrent(m, d.spec, performance(m, { speed, supply: d.supply }).motor.torque),
    left = avail - atMotorG,
    counted = countedFor(s, carried, loads, j),
    refs = { joint: id, item: d.id, ...(t.figures?.length ? { figures: t.figures } : {}) };
  if (left <= 0) {
    f(
      'fail',
      `${id} stalls: ${d.id} gives ${n3(avail, 3)} N m at ${n3(speed, 0)} rpm, and the load takes ${n3(atMotorG, 3)} N m of it through ${slide ? `${n3(t.slide * 360, 2)} mm a turn` : `${n3(ratio, 1)}:1`} (${counted.text})`,
      `${id}: stalls`,
      { code: 'motor.accel', at, refs, values: { available: avail, gravity, counted: counted.values } },
    );
    return 0;
  }
  const alphaLead = (left * 1e6) / kgmm2 / ratio, // rad/s² at the joint that leads (the motor's, over the ratio)
    alpha = slide ? alphaLead * lever : alphaLead * (180 / Math.PI), // mm/s² along a slide, °/s² about a revolute
    unit = slide ? 'mm/s²' : '°/s²';
  if (rotor == null) {
    // no rotor figure: the load's own inertia gives a ceiling, as the rotor only adds to it; next to no load, none at all.
    // Nothing downstream (task.time) plans on it
    const bound = atMotorI >= NEAR_NONE ? alpha : null,
      named = `${d.id} (${m.name})`;
    f(
      'warn',
      bound != null
        ? `${id} can accelerate at most ${n3(bound, 0)} ${unit}: ${named}'s rule set gives no rotor_inertia, so its rotor is left out of the ${n3(atMotorI, 1)} kg mm² it turns (${n3(left, 3)} N m left after the load; ${counted.text}). Give the motor's rotor inertia (g cm², from its data sheet) for a figure`
        : `${id}: no acceleration figure, as ${named}'s rule set gives no rotor_inertia and the load is only ${n3(atMotorI, 4)} kg mm² at its shaft, so the rotor may be most of what it turns (${n3(left, 3)} N m left after the load; ${counted.text}). Give the motor's rotor inertia (g cm², from its data sheet) for a figure`,
      `${id}: rotor inertia unknown`,
      {
        code: 'motor.accel',
        at,
        refs,
        values: {
          alpha: null,
          atMost: bound,
          unit,
          missing: 'rotor_inertia',
          available: avail,
          inertia: atMotorI,
          load: I,
          rotor: null,
          torque: left,
          gravity,
          counted: counted.values,
        },
      },
    );
    return null;
  }
  f(
    'info',
    `${id} can accelerate at ${n3(alpha, 0)} ${unit} (reflected inertia ${n3(kgmm2, 1)} kg mm², ${n3(left, 3)} N m left after the load; ${counted.text})`,
    null,
    {
      code: 'motor.accel',
      at,
      refs,
      values: {
        alpha,
        unit,
        available: avail,
        inertia: kgmm2,
        load: I,
        rotor,
        torque: left,
        gravity,
        counted: counted.values,
      },
    },
  );
  return alpha;
}

// The plans worked out, one for each built assembly: plannedAccel depends only on the assembly as built
const plans = new WeakMap();
const MODEL_LINK = { placeItems: modelLink.placeItems, jointValues: modelLink.jointValues, mul: matrixMul };

/**
 * The acceleration a task is planned at, and what the motors can give each joint: the one figure cad check says
 * (task.time) and cad machine writes. Pure: it reads the built assembly and writes nothing on it (issue #471), and the
 * same object comes back for the same assembly whichever caller asks first, so treat it as read only.
 *
 * The masses are everything the motors lift (lib/carried.mjs pointMasses), at the pose the parts were built at; the
 * loads are those declared on joints and each belt's push (lib/belts.mjs loadsOn). The order rule: a belt's push is at
 * the guide's or the task's own acceleration (or the belt default), never at the planned one, so the plan counts the
 * push and the push never counts the plan.
 *
 * `given` is the task's own "accel"; `planned` LOAD_CHECK.planned (0.7) of the worst acceleration the motors give at the tool over the
 * task's samples (0 where a motor stalls), or null where there is no task or a joint has no figure (a motor whose rule
 * set gives no rotor inertia); `accel` is the given figure, else the planned one. `stalls` names each joint whose motor
 * cannot hold its load. `findings` are motor.accel's, as accelChecks gives them.
 * @param {object} s a built assembly
 * @param {{ placeItems: Function, jointValues: Function, mul: Function }} [helpers] @rulecad/model-link's, the default
 * @returns {{ given: number | null, planned: number | null, accel: number | null, limit: number | null,
 *   joints: { joint: string, alpha: number | null }[], stalls: string[], findings: any[][],
 *   move: { length: number, time: number } | null }}
 */
export function plannedAccel(s, helpers = MODEL_LINK) {
  if (!plans.has(s)) plans.set(s, planOf(s, helpers));
  return plans.get(s);
}

// The names of the joints whose motors are checked: the task's chain, or with no task one a motor, named for the far
// end of its train (the joint that turns slowest, the reel or the output of its gears), as jointAccel sums the train
function namesOf(s, motion) {
  if (s.task) return chainOf(s).names;
  return motion.drives
    .map((d) => motion.joints.filter((j) => j.id === d.joint || trainFrom(motion, j.id).root === d.joint))
    .filter((t) => t.length)
    .map((t) => t.reduce((a, b) => (trainFrom(motion, b.id).ratio > trainFrom(motion, a.id).ratio + 1e-9 ? b : a)).id);
}

// The worst acceleration at the tool over the task's samples, in every direction in the plane, from each joint's limit
function toolLimit(s, names, limits) {
  const c = chainOf(s),
    { r } = sample(s);
  let worst = Infinity;
  for (const x of r.samples)
    if (x.reachable) {
      const J = jacobian(c, x.q),
        N = names.length,
        rows = J.map((row) => row.slice(0, N));
      for (let d = 0; d < 12; d++) {
        const th = (d * Math.PI) / 6,
          v = [Math.cos(th), Math.sin(th), 0],
          lam = pinv2(rows, v);
        if (!lam) continue;
        let k = Infinity;
        for (let i = 0; i < N; i++) if (Math.abs(lam[i]) > 1e-12) k = Math.min(k, limits[i] / Math.abs(lam[i]));
        worst = Math.min(worst, k);
      }
    }
  return { worst, r };
}

function planOf(s, helpers) {
  const motion = s.motion,
    given = s.task?.accel ?? null,
    none = { given, planned: null, accel: given, limit: null, joints: [], stalls: [], findings: [], move: null };
  if (!motion?.drives?.length || !motion.joints?.length) return none;
  const { placeItems: place, jointValues: values } = helpers,
    base = place(motion, s.jointValues ?? values(motion, motion.pose ?? undefined)),
    carried = pointMasses(s, partMasses(s, base, partMaterials(s))),
    poses = posesOf(s, values).slice(0, 30),
    loads = loadsOn(s),
    names = namesOf(s, motion),
    findings = [],
    note = (...x) => findings.push(x),
    limits = names.map((id) => jointAccel(s, note, helpers, carried, { id, base, poses, loads })),
    joints = names.map((joint, i) => ({ joint, alpha: limits[i] })),
    stalls = names.filter((_, i) => limits[i] === 0),
    plan = { ...none, joints, stalls, findings };
  if (!s.task || limits.some((x) => x == null)) return plan;
  const { worst, r } = toolLimit(s, names, limits);
  if (worst === Infinity) return plan;
  const planned = LOAD_CHECK.planned.value * worst,
    accel = given ?? planned;
  let move = null;
  if (s.task.speed != null) {
    // a move across the sheet's diagonal (or 100 mm), speeding up and slowing down at the planned acceleration
    const c0 = r.summary.corners,
      L = s.task.sheet ? Math.hypot(...sub(c0[0].point, c0[2].point)) : 100,
      v = s.task.speed;
    move = { length: L, time: L > (v * v) / accel ? v / accel + L / v : 2 * Math.sqrt(L / accel) };
  }
  return { ...plan, planned, accel, limit: worst, move };
}

// What the motors can do to the arm's inertia: what each joint's motor can accelerate it at (motor.accel), and the time
// a move across the task takes (task.time). The figures are plannedAccel's: the masses are everything the motors lift
// (lib/carried.mjs pointMasses: the parts, the bought parts, the declared masses, the task's payload), the list
// motor.torque reads too. A revolute's limit is in °/s², a slide's in mm/s².
export function accelChecks(s, f, helpers) {
  if (!s.motion?.drives?.length) return null;
  const plan = plannedAccel(s, helpers);
  for (const x of plan.findings) f(...x);
  if (plan.move)
    f(
      'info',
      `a move across the task (${n3(plan.move.length, 0)} mm) takes ${n3(plan.move.time, 2)} s, at up to ${n3(plan.limit, 0)} mm/s² at the tool, planned at ${n3(plan.accel, 0)}`,
      null,
      {
        code: 'task.time',
        ...(plan.given == null ? { refs: { figures: ['LOAD_CHECK.planned'] } } : {}),
        values: { time: plan.move.time, accel: plan.accel, limit: plan.limit },
      },
    );
  return plan;
}
function pinv2(J, v) {
  // Minimum-norm joint rates for a tool velocity, from a 2-row or 3-row Jacobian
  const R = J.map((r) => r),
    M = R.map((a) => R.map((b) => a.reduce((t, x, i) => t + x * b[i], 0)));
  const y = solveN(M.map((row, i) => [...row, v[i]]));
  return y && J[0].map((_, i) => R.reduce((t, r, k) => t + r[i] * y[k], 0));
  function solveN(A) {
    const m = A.length;
    for (let c = 0; c < m; c++) {
      let p = c;
      for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      if (Math.abs(A[c][c]) < 1e-9) {
        A[c][c] = 1e-9;
      }
      for (let r = 0; r < m; r++)
        if (r !== c) {
          const f = A[r][c] / A[c][c];
          for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k];
        }
    }
    return A.map((r, i) => r[m] / r[i]);
  }
}

/**
 * The load checks of an assembly with joints: each guide's carriages against their ratings, each joint's bearings or
 * clips (joint.moment), the links' bending (link.deflection) and what the motors can accelerate (motor.accel). Every one
 * reads the same list of masses, made once here at the pose the parts were built at (lib/carried.mjs pointMasses: the
 * parts, the bought parts, the loads declared with a mass and the task's payload), the list the motor checks read too.
 * They write nothing on the assembly: what they work out comes back, for the checks after them to be handed.
 * @param {object} s a built assembly @param {Function} f the findings' sink
 * @param {{ placeItems: Function, mul: Function, jointValues: Function }} helpers
 * @returns {{ jointLoads: Record<string, object> | null, deflection: number | null, plan: ReturnType<typeof plannedAccel> | null } | undefined}
 *   each joint's loads at its worst pose, the drop at the tool the accuracy budget counts (the task's own "deflection"
 *   where it gives one, else the links' bending worked out here, else null) and the acceleration plan
 */
export function loadChecks(s, f, helpers) {
  const motion = s.motion;
  if (!motion?.joints?.length) return;
  // (the masses' centres read against the frames of the pose the parts were built at, as the motor checks read them)
  const worlds = helpers.placeItems(motion, s.jointValues ?? helpers.jointValues(motion, motion.pose ?? undefined)),
    parts = partMasses(s, worlds, partMaterials(s)),
    masses = pointMasses(s, parts);
  // a guide's carriages are held to their ratings whether or not the machine has a task: they carry what is on them
  if (s.guides?.length) carriageChecks(s, f, helpers, { masses, beyond, poses: posesOf(s, helpers.jointValues) });
  // a driven joint is checked for what its motor can accelerate whether or not the assembly gives a task or gravity:
  // the parts weigh what they weigh, and gravity is down (-Z) unless the assembly says otherwise
  const driven = motion.drives?.length;
  if (!(s.task || s.a.gravity))
    return { jointLoads: null, deflection: null, plan: driven ? accelChecks(s, f, helpers) : null };
  const unknown = parts.filter((m) => !m.known).map((m) => m.id);
  if (unknown.length && s.task)
    f(
      'warn',
      `no mass known for ${unknown.join(', ')}: their rule sets give none, so they weigh nothing here`,
      'masses unknown',
      { code: 'joint.moment.mass', refs: { items: unknown } },
    );
  const jointLoads = momentChecks(s, f, helpers, masses);
  let deflection = null;
  if (s.task?.payload != null || s.a.gravity) {
    const d = deflectionChecks(s, f, helpers, masses);
    if (d && s.a.task?.deflection == null) deflection = d;
  }
  return { jointLoads, deflection, plan: driven ? accelChecks(s, f, helpers) : null };
}
