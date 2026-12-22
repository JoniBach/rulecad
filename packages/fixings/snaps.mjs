// Annular snaps: a lid that clicks on. A bead runs round the outside of a round box's wall near its rim; the lid's
// skirt has a groove inside it the bead's shape plus a clearance. Pushed on, the bead's lead face spreads the skirt and
// squeezes the box's wall; past it, both spring back and the bead sits in the groove with no stress left in either.
// Pulled, the bead's return face has to spread the skirt again. annularSnapModel gives the forces and the hoop strain
// in each part from the Bayer snap-fit design guide's annular joint (a beam on an elastic foundation: P = y d Es X,
// with X from the tube's proportions), the two parts as springs in series where both give, and the strain held to the
// plastic's limit by the guide's rule for a brief snap. annularBead is the bead to add to the box's wall, annularGroove
// the groove (and the skirt's lead-in) to cut from the lid. A whole skirt on a stiff box takes a hard push; slotted
// into fingers (slots), each finger bends as a cantilever and the push falls many times over: snapSlots cuts the slots.
// Units: mm, N, MPa, degrees.
import { DEFAULTS, printerOf, rest, finding, positive, oneOf, isNum, shown, mm, r3 } from './model.mjs';
import jscad from '@jscad/modeling';
import { lathe, OUT } from './draw.mjs';
import { optionsOf } from './holes.mjs';
import { materialOf } from './strength.mjs';
import { n1, n2, refuse } from './util.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3)
 */

const { polygon } = jscad.primitives,
  { extrudeLinear } = jscad.extrusions,
  { translate, rotateY, rotateZ } = jscad.transforms,
  { geom3 } = jscad.geometries;
const n4 = (x) => +x.toFixed(4),
  pc = (x) => `${mm(n2(x * 100))}%`;
const tan = (deg) => Math.tan((deg * Math.PI) / 180);
/** The uses an annular snap is sized for: opened often (a lid, the guide's 60% of the brief-snap strain) or snapped
 * once. */
export const SNAP_USES = ['often', 'once'];

/**
 * The strain a printed plastic may take as a snap closes and springs back: the guide's share of its yield strain
 * (fixings.snap_brief), the yield strain taken as strength over modulus (a straight line to the strength, so below the
 * real yield strain: on the safe side), and 60% of that (fixings.snap_often) if opened often. For annular snaps; a snap
 * pin's halves are held to fixings.snap_pin_brief, the strain the kit's printed pins have taken.
 * @param {{ strength: { value: number }, modulus: { value: number } }} m a material, as materialOf reads it
 * @param {'often' | 'once'} [uses] 'once' (the default) for a single brief snap, 'often' for one opened often
 * @returns {number} the strain, a share (0.01 is 1%)
 */
export const permissibleStrain = (m, uses = 'once') =>
  (DEFAULTS.snap_brief.value * (uses === 'often' ? DEFAULTS.snap_often.value : 1) * m.strength.value) / m.modulus.value;

/**
 * The geometric factor of the Bayer guide's annular snap joint for the outer part, a tube (the hub, here the lid's
 * skirt) spread over a rigid shaft: X_N = 0.62 √((k − 1)/(k + 1)) / ((k² + 1)/(k² − 1) + ν), k = d0 / d.
 * @param {number} k the tube's outside diameter over its inside diameter at the joint @param {number} nu Poisson's
 * ratio
 * @returns {number}
 */
export const hubFactor = (k, nu) => (0.62 * Math.sqrt((k - 1) / (k + 1))) / ((k * k + 1) / (k * k - 1) + nu);
/**
 * The same for the inner part, a hollow shaft (here the box's wall) squeezed in a rigid tube:
 * X_W = 0.62 √((k − 1)/(k + 1)) / ((k² + 1)/(k² − 1) − ν), k = d / di.
 * @param {number} k the shaft's outside diameter at the joint over its inside diameter @param {number} nu Poisson's
 * ratio
 * @returns {number}
 */
export const shaftFactor = (k, nu) => (0.62 * Math.sqrt((k - 1) / (k + 1))) / ((k * k + 1) / (k * k - 1) - nu);

// The force along the push to make a transverse force P over a face at deg from the axis, with friction mu: the
// guide's W = P (μ + tan α) / (1 − μ tan α). A square face, or one friction locks, never lets go
const along = (P, deg, mu) =>
  deg >= 90 || mu * tan(deg) >= 1 ? Infinity : (P * (mu + tan(deg))) / (1 - mu * tan(deg));
const per = (deg, mu) => along(1, deg, mu);
// How much stiffer a joint is for lying away from its tube's free end: 1 at the end, the guide's 3 once it is at least
// 1.8 √(d t) in, and straight between (the guide gives only the ends; the line between is an estimate)
const remote = (end, d, t) => {
  const far = 1.8 * Math.sqrt(d * t),
    k = DEFAULTS.snap_remote.value;
  return { far: n2(far), factor: 1 + (k - 1) * Math.min(1, end / far) };
};

// e^(s u) (A cos u + B sin u) and its n-th derivative in u, at u
const wave = (s, A, B, u, n) => {
  for (let i = 0; i < n; i++) [A, B] = [s * A + B, s * B - A];
  return Math.exp(s * u) * (A * Math.cos(u) + B * Math.sin(u));
};
const LONG = 12; // a tube this many 1/β long is long: e^-12 of the load is left at its far end
/**
 * A ring load on a thin tube, as Hetényi's beam on an elastic foundation (the theory the Bayer guide's annular joint is
 * built on): the tube's wall in ξ = βx, with β⁴ = 3 (1 − ν²) / (R² t²), bends as w'''' + 4 w = 0, and a ring load q
 * per mm round it puts a step of q / (D β³) in w''' (D = E t³ / (12 (1 − ν²))). The load is a from one end and b from
 * the other (each in 1/β), and each end is 'free' (no moment, no shear), 'closed' (held by an end wall: no deflection,
 * no slope, the stiffest an end can be) or 'long' (far enough off not to count). Gives the deflection under the load
 * and the curvature w'' at each end, both per q / (D β³). The free-standing checks: a long tube both ways gives w =
 * 1/8, a free end at the load gives 1/2 (Hetényi, Beams on Elastic Foundation, 1946: w = Pβ / 2k and 2Pβ / k).
 * @param {number} a the load's distance from end A, in 1/β @param {number} b from end B
 * @param {{ A?: 'free' | 'closed' | 'long', B?: 'free' | 'closed' | 'long' }} [ends] (default both long)
 * @returns {{ w: number, bendA: number, bendB: number }}
 */
export function tubeRing(a, b, ends = {}) {
  const what = 'tubeRing',
    kinds = ['free', 'closed', 'long'];
  for (const [k, v] of [
    ['a', a],
    ['b', b],
  ])
    if (!(isNum(v) && v >= 0))
      refuse('fixings.input', `${what}: ${k} is the load's distance from an end, in 1/β, 0 or more (got ${shown(v)})`, {
        field: k,
        got: v,
      });
  if (ends == null || typeof ends !== 'object' || Array.isArray(ends))
    refuse('fixings.input', `${what}: ends is { A, B }, each free, closed or long (got ${shown(ends)})`, {
      field: 'ends',
      got: ends,
    });
  // An end more than twice LONG away is long whatever it is: e^-24 of the load reaches it, and its e^u waves would
  // overflow a double past about 709/β (its curvature there is then 0 to that precision)
  const A0 = oneOf(what, 'ends.A', ends.A ?? 'long', kinds),
    B0 = oneOf(what, 'ends.B', ends.B ?? 'long', kinds);
  const A = a > 2 * LONG ? 'long' : A0,
    B = b > 2 * LONG ? 'long' : B0,
    la = A === 'long' ? LONG : a,
    lb = B === 'long' ? LONG : b;
  // Each side of the load has its own four waves, from its start: e^-u cos u, e^-u sin u, e^u cos u, e^u sin u
  const row = (side, u, n, sign = 1) => {
    const r = Array(8).fill(0);
    [
      [-1, 1, 0],
      [-1, 0, 1],
      [1, 1, 0],
      [1, 0, 1],
    ].forEach(([s, c, si], i) => {
      r[side * 4 + i] = sign * wave(s, c, si, u, n);
    });
    return r;
  };
  const end = (side, u, kind) => (kind === 'closed' ? [0, 1] : [2, 3]).map((n) => [row(side, u, n), 0]);
  const eqs = [...end(0, 0, A), ...end(1, lb, B)];
  for (const n of [0, 1, 2, 3]) {
    const l = row(0, la, n, -1),
      r = row(1, 0, n);
    eqs.push([l.map((x, i) => x + r[i]), n === 3 ? 1 : 0]);
  }
  // Gauss with partial pivoting
  const M = eqs.map(([r, v]) => [...r, v]);
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < 8; r++)
      if (r !== c) {
        const k = M[r][c] / M[c][c];
        for (let j = c; j < 9; j++) M[r][j] -= k * M[c][j];
      }
  }
  const x = M.map((r, i) => r[8] / r[i]),
    at = (side, u, n) => row(side, u, n).reduce((t, v, i) => t + v * x[i], 0);
  return { w: at(1, 0, 0), bendA: A === A0 ? at(0, 0, 2) : 0, bendB: B === B0 ? at(1, lb, 2) : 0 };
}
// A closed end near the joint: how much stiffer it makes the part (the beam's deflection with the end open over that
// with it closed, the rest of the tube as it is) and the bending strain at the closed end's root per N of P
const closedEnd = (free, shut, Rm, t, d, E, nu) => {
  const beta = Math.pow((3 * (1 - nu * nu)) / (Rm * Rm * t * t), 0.25),
    a = free * beta,
    b = shut * beta;
  const open = tubeRing(a, LONG, { A: 'free' }),
    closed = tubeRing(a, b, { A: 'free', B: 'closed' });
  // q = P / (π d) per mm round; M = D w''(x) = w''(ξ) q / β; the strain at the face is 6 M (1 − ν²) / (E t²)
  const perP = (6 * Math.abs(closed.bendB) * (1 - nu * nu)) / (Math.PI * d * beta * E * t * t);
  return { beta, stiffer: open.w / closed.w, perP };
};

/**
 * One finger of a slotted skirt as a cantilever, clamped at the slots' closed end and pushed out at reach from it: its
 * section is a ring's sector between ri and ro, its sides taken as radial, 2φ round where φ = π / n − w / (2 rm) leaves
 * the slot w at the mean radius rm. Its second moment about the axis it bends on (the sector's own centroid, square to
 * its line of symmetry): ∫x² dA − A x̄², with ∫x² dA = (ro⁴ − ri⁴)(φ + sin φ cos φ) / 4, A = φ (ro² − ri²) and
 * A x̄ = 2 (ro³ − ri³) sin φ / 3. Pushed out by y at reach L it takes k y, k = 3 E I / L³, and its root strains
 * 3 y c / L², c the farthest fibre from that axis (the ends of the beam formulas for a cantilever with an end load:
 * deflection P L³ / 3 E I, root stress P L c / I). Thin and narrow, it is the rectangle's w t³ / 12, k = E w t³ / 4 L³.
 * @param {{ count: number, width: number, reach: number, inside: number, outside: number }} f the finger count, slot
 *   width, reach (from the root to where the finger is pushed, its arm L) and the skirt's radii, mm
 * @param {number} E the plastic's modulus, MPa
 * @returns {{ angle: number, width: number, area: number, inertia: number, fibre: number, stiffness: number,
 * strainPerY: number }}
 *   angle: the finger's whole angle, degrees; width: its arc at the mean radius; inertia, mm⁴; fibre: c; stiffness: N
 *   per mm of radial push at reach; strainPerY: the root strain per mm of that push
 */
export function skirtFinger(f, E) {
  const what = 'skirtFinger';
  if (f === null || typeof f !== 'object' || Array.isArray(f))
    refuse('fixings.input', `${what}: give the finger as { count, width, reach, inside, outside }, not ${shown(f)}`, {
      field: 'finger',
      got: f,
    });
  for (const k of ['count', 'width', 'reach', 'inside', 'outside', 'E']) {
    const v = k === 'E' ? E : f[k];
    if (!(isNum(v) && v > 0))
      refuse('fixings.input', `${what}: ${k} is a number above 0 (got ${shown(v)})`, { field: k, got: v });
  }
  const { count: n, width: w, reach: L, inside: ri, outside: ro } = f;
  const rm = (ri + ro) / 2,
    phi = Math.PI / n - w / (2 * rm);
  const A = phi * (ro * ro - ri * ri),
    Ax = (2 * (ro ** 3 - ri ** 3) * Math.sin(phi)) / 3,
    xbar = Ax / A;
  const I = ((ro ** 4 - ri ** 4) * (phi + Math.sin(phi) * Math.cos(phi))) / 4 - A * xbar * xbar;
  const c = Math.max(ro - xbar, xbar - ri * Math.cos(phi));
  return {
    angle: (2 * phi * 180) / Math.PI,
    width: 2 * phi * rm,
    area: A,
    inertia: I,
    fibre: c,
    stiffness: (3 * E * I) / L ** 3,
    strainPerY: (3 * c) / (L * L),
  };
}

/**
 * @typedef {{ diameter: number, inside: number, outside: number, wall: number, end: number, far: number,
 * factor: number,
 *   remote: number, X: number, stiffness: number, deflection: number, strain: number, closed: number | null, stiffer?:
 *   number, decay?: number, root?: number }} SnapPart one part of the joint: its diameters at the joint, wall, how far
 *   the joint is from its free end and the guide's "remote" distance, the stiffening that gives (remote), and with a
 *   closed end's too (factor), the geometric factor, its stiffness (N per mm of diameter), how much of the interference
 *   it takes (on the diameter) and the hoop strain that leaves in it; with a closed end (closed, its distance from the
 *   joint), how much stiffer that end makes it, the length 1/β over which its wall bends, and the bending strain at the
 *   end's root
 */
/**
 * @typedef {{ kind: 'annular snap', diameter: number, wall: number, skirt: number, clearance: number, bead: number,
 * length: number, undercut: number,
 *   interference: number, lead: number, back: number, land: number, sized: boolean, uses: 'often' | 'once', material:
 *   string, lidMaterial: string, friction: number, permissible: number, box: SnapPart, lid: SnapPart, force: number,
 *   insertion: number, removal: number, holds: boolean, pull: number | null, margin: number | null, most:
 *   { undercut: number, removal: number }, groove: { inner: number, outer: number, depth: number }, rests: object[],
 *   findings: object[] }} AnnularSnap diameter: the box's wall outside at the joint; bead: how far the bead stands off
 *   it (radial); length: the bead's height along the axis, return face, land and lead face; undercut: the
 *   bead less the clearance, the radial overlap the skirt is spread by; interference: the same on the diameter, shared
 *   between the parts; force: the transverse force P that takes; insertion and removal: along the push, N;
 *   permissible: the hoop strain each part may see; most: the largest undercut that strain allows and the removal
 *   force it would give; groove: the groove's radii and depth in the skirt
 */

// A slotted skirt's figures, refused by name: 3 fingers or more, each at least as wide as the skirt is thick, a slot
// that prints apart, and a reach that stays in the skirt (no further than the lid's top) and is a beam, twice the skirt
const slotsOf = (what, v, s, lidTop, pr, d) => {
  if (v == null) return null;
  if (typeof v !== 'object' || Array.isArray(v))
    refuse(
      'fixings.input',
      `${what}: slots is { count, reach, width }: the fingers, how far the groove is from the slots' closed ` +
        `end and the slots' width (got ${shown(v)})`,
      { field: 'slots', got: v },
    );
  for (const key of Object.keys(v))
    if (!['count', 'reach', 'width'].includes(key))
      refuse('fixings.input', `${what}: slots has no ${key}: it takes count, reach and width`, { field: 'slots' });
  if (!(Number.isInteger(v.count) && v.count >= 3))
    refuse(
      'fixings.input',
      `${what}: slots.count is how many fingers the skirt is slotted into, a whole number, 3 or more (got ` +
        `${shown(v.count)})`,
      { field: 'slots.count' },
    );
  const gap = pr.n('print_gap'),
    width = v.width ?? DEFAULTS.snap_slot.value;
  if (!(isNum(width) && width >= gap - 1e-9))
    refuse(
      'fixings.input',
      `${what}: slots.width is the slots' width, at least the ${pr.cite('print_gap')} ${mm(gap)} mm that ` +
        `prints apart (got ${shown(v.width)})`,
      { field: 'slots.width', got: v.width },
    );
  const reach = positive(what, 'slots.reach', v.reach);
  if (reach < 2 * s - 1e-9)
    refuse(
      'fixings.fit',
      `${what}: slots.reach of ${mm(reach)} mm is under twice the ${mm(s)} mm skirt, too short to bend as a ` +
        `finger: give ${mm(r3(2 * s))} mm or more`,
      { field: 'input' },
    );
  if (lidTop != null && reach > lidTop + 1e-9)
    refuse(
      'fixings.fit',
      `${what}: slots.reach of ${mm(reach)} mm runs past the lid's top, ${mm(lidTop)} mm from the groove ` +
        `(lidTop): the slots end in the skirt, so give ${mm(lidTop)} mm or less`,
      { field: 'input' },
    );
  const rm = (d + 2 * pr.n('fit') + s) / 2,
    arc = (2 * Math.PI * rm) / v.count - width;
  if (arc < s - 1e-9)
    refuse(
      'fixings.fit',
      `${what}: ${v.count} fingers with ${mm(width)} mm slots leave each ${mm(r3(arc))} mm wide, under the ` +
        `${mm(s)} mm skirt: give fewer, at most ${Math.floor((2 * Math.PI * rm) / (s + width))}`,
      { field: 'sizes' },
    );
  return { count: v.count, width, reach, given: v.width != null };
};

/**
 * An annular snap: a lid with a skirt that clicks over a bead round a round box's rim. Each part is a tube; the
 * interference (the bead less the clearance, on the diameter) is shared between them as two springs in series, each
 * P = y d Es X (Bayer, Snap-Fit Joints for Plastics, the annular snap joint), with Es taken as the material's modulus.
 * The hoop strain in each is its share over its diameter, held to the plastic's limit: about 70% of its yield strain
 * for a brief snap in an amorphous plastic, and 60% of that for a joint opened often (the same guide). Without a bead
 * height, the bead is sized: the smallest the print can hold (fixings.snap_least), or more where pull asks it, up to
 * what the strain allows. Refused by name: a bead no taller than the clearance (it never catches), walls that leave no
 * tube, angles outside 0° to 90°, a lead friction locks, a groove deeper than the skirt. A closed end near the joint
 * (the box's floor, the lid's top) is a beam on an elastic foundation held round there (Hetényi): the part is stiffer,
 * so its mate takes more of the interference, and the bending at that end's root is held to the same limit.
 * @param {{ diameter: number, wall: number, skirt: number, bead?: number, lead?: number, back?: number, land?: number,
 * boxEnd?: number, lidEnd?: number, boxFloor?: number, lidTop?: number, slots?: { count: number, reach: number,
 * width?: number } }} p
 *   diameter: the box's wall outside, at the joint, mm; wall: the box's wall thickness there; skirt: the lid's skirt
 *   thickness; bead: how far the bead stands off the wall (default sized); lead: the face the lid pushes over, its
 *   angle from the axis (default 30); back: the return face's (default 45: the steepest the box prints without support,
 *   as it is the underside of the bead); land: the bead's flat top, along the axis (default two layers); boxEnd: from
 *   the bead to the box's rim, its free end; lidEnd: from the groove to the skirt's mouth (each default 0, at the end);
 *   boxFloor: from the bead to the box's floor, its closed end; lidTop: from the groove to the underside of the lid's
 *   top (each default none: far enough off not to count; each at least its part's wall, the box's wall or the skirt);
 *   slots: the skirt slotted into fingers, count of them (3 or more), each reach mm from the slots' closed end to the
 *   groove's top edge (no further than lidTop), the slots width mm wide (default fixings.snap_slot, at least the
 *   printer's print_gap). Each finger is then a cantilever (skirtFinger) and the lid's top no longer holds the skirt
 *   round at the groove. The bead bears on each finger at the groove's bottom edge, both going on (the lip below the
 *   groove rides over the bead's crest) and coming off (the groove's lower face rides up the return face), so the
 *   finger's arm is reach + the bead's length + twice the clearance (slots.arm in the model)
 * @param {{ material?: string | object, lidMaterial?: string | object, printer?: object, sets?: object,
 * uses?: 'often' | 'once', friction?: number, pull?: number, push?: number }} [o]
 *   material: the box's plastic (default PLA); lidMaterial: the lid's (default the box's); printer: the printer's rule
 *   set or values (default the X1C: its fit is the clearance, its overhang the steepest return face); uses: often (the
 *   default, a lid) or once; friction: μ between the parts (default fixings.snap_friction); pull: the force along the
 *   axis the lid must stay on against, N, held to fixings.load_margin; push: the force it is pushed on with, N (warns
 *   where pushing it on square takes more)
 * @returns {AnnularSnap}
 */
export function annularSnapModel(p, o = {}) {
  const what = 'annularSnapModel';
  if (p == null || typeof p !== 'object' || Array.isArray(p))
    refuse(
      'fixings.input',
      `${what}: give the joint's figures ({ diameter: 60, wall: 1.68, skirt: 1.26 }), not ${shown(p)}`,
      { field: 'sizes', got: p },
    );
  optionsOf(what, o, "{ material: 'pla', pull: 10 }");
  const d = positive(what, 'diameter', p.diameter),
    t = positive(what, 'wall', p.wall),
    s = positive(what, 'skirt', p.skirt);
  if (t >= d / 2)
    refuse(
      'fixings.fit',
      `${what}: a wall of ${mm(t)} mm fills a ${mm(d)} mm box: the box's wall is under half its diameter, so ` +
        `it is a tube that gives`,
      { field: 'sizes' },
    );
  const pr = printerOf(what, o.printer),
    c = pr.n('fit'),
    layer = pr.n('layer'),
    overhang = pr.n('overhang');
  const angle = (k, v, dflt) => {
    const x = v ?? dflt;
    if (!(isNum(x) && x > 0 && x <= 90))
      refuse(
        'fixings.input',
        `${what}: ${k} is an angle from the axis above 0° and at most 90°, in degrees (got ${shown(v)})`,
        { field: k, got: v },
      );
    return x;
  };
  const lead = angle('lead', p.lead, 30),
    back = angle('back', p.back, 45);
  if (lead >= 90)
    refuse(
      'fixings.input',
      `${what}: a lead of 90° is a square face the lid cannot be pushed over: give a lead under 90°, 30° to ` +
        `45° is usual`,
      { field: 'input' },
    );
  const land = p.land != null ? positive(what, 'land', p.land) : r3(2 * layer);
  const end = (k) => {
    const v = p[k] ?? 0;
    if (!(isNum(v) && v >= 0))
      refuse(
        'fixings.input',
        `${what}: ${k} is how far the joint is from that part's free end, 0 mm or more (got ${shown(p[k])})`,
        { field: k },
      );
    return v;
  };
  // A closed end at the joint itself (0 mm) holds the wall rigid there, so it cannot give at all; one nearer than the
  // wall is thick is a solid corner, not a tube's wall that bends, which the beam on an elastic foundation (a
  // thin-shell theory) does not model, and its sums lose their sign to rounding as the distance goes to 0. Both refused
  const shut = (k, what2, wall, wallName) => {
    if (p[k] == null) return null;
    const v = p[k];
    if (!(isNum(v) && v >= wall - 1e-9))
      refuse(
        'fixings.input',
        `${what}: ${k} is how far the joint is from ${what2}, its closed end, at least the ${mm(wall)} mm ` +
          `${wallName} (got ${shown(v)}): a joint nearer its closed end than that is a solid corner that ` +
          `cannot give, so move it further off`,
        { field: k, got: v },
      );
    return v;
  };
  const boxFloor = shut('boxFloor', "the box's floor", t, 'wall'),
    lidTop = shut('lidTop', "the lid's top", s, 'skirt');
  const boxEnd = end('boxEnd'),
    lidEnd = end('lidEnd'),
    uses = oneOf(what, 'uses', o.uses ?? 'often', SNAP_USES);
  const slots = slotsOf(what, p.slots, s, lidTop, printerOf(what, o.printer), d);
  const mu = o.friction ?? DEFAULTS.snap_friction.value;
  if (!(isNum(mu) && mu >= 0 && mu < 1))
    refuse(
      'fixings.input',
      `${what}: friction is μ between the parts, 0 or more and under 1 (got ${shown(o.friction)})`,
      { field: 'friction', got: o.friction },
    );
  if (mu * tan(lead) >= 1 - 1e-9)
    refuse(
      'fixings.fit',
      `${what}: a ${mm(lead)}° lead at friction ${mm(mu)} locks: μ tan α is ${mm(n2(mu * tan(lead)))}, 1 or ` +
        `more, so no push slides the skirt over it. Give a lead under ` +
        `${mm(n1((Math.atan(1 / mu) * 180) / Math.PI))}° at that friction, 30° to 45° is usual`,
      { field: 'sizes' },
    );
  const pull = o.pull != null ? positive(what, 'pull (along the axis, in N)', o.pull) : null,
    push = o.push != null ? positive(what, 'push (along the axis, in N)', o.push) : null;
  if (p.bead != null && !(isNum(p.bead) && p.bead > c + 1e-9))
    refuse(
      'fixings.fit',
      `${what}: a bead of ${shown(p.bead)} mm is no taller than the ${pr.cite('fit')} clearance of ${mm(c)} ` +
        `mm round the skirt, so it never catches: give a bead over ${mm(c)} mm, or leave it out to have it ` +
        `sized`,
      { field: 'input' },
    );
  if (p.bead != null && p.bead >= s - 1e-9)
    refuse(
      'fixings.fit',
      `${what}: a bead of ${mm(p.bead)} mm needs a groove as deep in the ${mm(s)} mm skirt, which cuts right ` +
        `through it: give a skirt thicker than the bead, by a print line or more`,
      { field: 'input' },
    );
  const box = materialOf(what, o.material ?? 'pla', o.sets),
    lidMat = materialOf(what, o.lidMaterial ?? o.material ?? 'pla', o.sets);
  for (const m of [box, lidMat])
    if (!m.poisson)
      refuse(
        'fixings.rule',
        `${what}: ${m.name} has no poisson in its rule set, which the guide's geometric factor needs`,
        { field: 'rules' },
      );
  if (box.cls !== 'plastic' || lidMat.cls !== 'plastic')
    refuse(
      'fixings.kind',
      `${what}: an annular snap is two printed plastic parts; ` +
        `${box.cls !== 'plastic' ? box.name : lidMat.name} is a ${box.cls !== 'plastic' ? box.cls : lidMat.cls}`,
      { field: 'sizes' },
    );

  // The permissible hoop strain: the guide's share of the yield strain, the yield strain taken as strength over modulus
  // (a straight line to the strength, so below the real yield strain: on the safe side), and 60% of that if opened
  // often
  const permissible = Math.min(permissibleStrain(box, uses), permissibleStrain(lidMat, uses));

  // Each part as a spring on the diameter: P = y d Es X, stiffened where the joint lies away from its free end
  const di = d - 2 * t,
    dh = d + 2 * c,
    d0 = dh + 2 * s;
  // A closed end (the box's floor, the lid's top) near the joint holds the tube round there: Hetényi's beam on an
  // elastic foundation gives how much stiffer that makes it than the same tube open, and the bending at the closed
  // end's root
  const part = (diameter, inside, outside, wall, endAt, closedAt, X, m) => {
    const r = remote(endAt, diameter, wall),
      E = m.modulus.value,
      nu = m.poisson.value;
    const ce = closedAt == null ? null : closedEnd(endAt, closedAt, (inside + outside) / 4, wall, diameter, E, nu),
      factor = r.factor * (ce ? ce.stiffer : 1);
    return {
      diameter: r3(diameter),
      inside: r3(inside),
      outside: r3(outside),
      wall,
      end: endAt,
      far: r.far,
      remote: n2(r.factor),
      factor: n2(factor),
      X,
      stiffness: factor * diameter * E * X,
      closed: closedAt,
      ...(ce ? { stiffer: n2(ce.stiffer), decay: n2(1 / ce.beta), rootPerP: ce.perP } : {}),
    };
  };
  const B = part(d, di, d, t, boxEnd, boxFloor, shaftFactor(d / di, box.poisson.value), box),
    whole = part(dh, dh, d0, s, lidEnd, lidTop, hubFactor(d0 / dh, lidMat.poisson.value), lidMat);
  // The strain per N of P: a tube's hoop strain is its share over its diameter
  B.perP = 1 / (B.stiffness * B.diameter);
  whole.perP = 1 / (whole.stiffness * whole.diameter);
  // Slotted, the lid is its fingers side by side: P = n k y for a radial push y, so n k / 2 per mm of diameter, and
  // each root strains 3 c y / L² (skirtFinger), the lid's top no longer holding the groove round. The bead bears on a
  // finger at the groove's bottom edge, not at its top (reach's end): going on, the lip below the groove rides over the
  // bead's crest, and is pushed out the whole undercut until the crest reaches that edge; coming off, the groove's
  // lower face rides up the bead's return face, and is pushed out the whole undercut as that edge reaches the crest. So
  // the arm is reach + the groove's height (the bead's length and the clearance at each end), and as that grows with
  // the bead, the springs are worked for a given bead (a longer arm is softer: k goes as 1 / L³)
  const lengthOf = (b) => r3(b / tan(back) + land + b / tan(lead)),
    armOf = (u) => slots.reach + lengthOf(r3(u + c)) + 2 * c;
  const springs = (u) => {
    if (!slots) return { L: whole, finger: null, arm: null };
    const arm = armOf(u),
      finger = skirtFinger({ ...slots, reach: arm, inside: dh / 2, outside: d0 / 2 }, lidMat.modulus.value);
    return {
      arm,
      finger,
      L: {
        diameter: r3(dh),
        inside: r3(dh),
        outside: r3(d0),
        wall: s,
        end: lidEnd,
        far: null,
        remote: 1,
        factor: 1,
        X: null,
        closed: null,
        stiffness: (slots.count * finger.stiffness) / 2,
        perP: finger.strainPerY / (slots.count * finger.stiffness),
      },
    };
  };
  // The most force (and so interference) the strain allows: P = ε k_i d_i in each part, and at a closed end's root P =
  // ε / (strain per N)
  const limits = (L) => {
    const k = 1 / (1 / B.stiffness + 1 / L.stiffness),
      Pmost = Math.min(
        permissible / B.perP,
        permissible / L.perP,
        ...[B, L].filter((q) => q.rootPerP).map((q) => permissible / q.rootPerP),
      );
    return { k, Pmost, mostUndercut: Pmost / k / 2 };
  };
  // to the thousandth: the sized bead is rounded up to what the pull needs and down to what the strain allows
  const up = (x) => Math.ceil(x * 1000 - 1e-6) / 1000,
    down = (x) => Math.floor(x * 1000 + 1e-6) / 1000;
  const least = DEFAULTS.snap_least.value,
    back1 = per(back, mu),
    want = DEFAULTS.load_margin.value;
  let undercut,
    sized = false,
    sizeSays = null,
    sp,
    lim;
  if (p.bead != null) {
    undercut = p.bead - c;
    sp = springs(undercut);
    lim = limits(sp.L);
  } else {
    sized = true;
    // Sized against the springs of the bead it sizes: each pass works the arm from the last bead, and a bigger bead
    // only lengthens the arm (softer fingers, so a bigger bead again), so the beads rise to one that gives itself back
    let need = 0;
    undercut = least;
    for (let i = 0; i < 50; i++) {
      sp = springs(undercut);
      lim = limits(sp.L);
      need = pull != null && Number.isFinite(back1) ? (want * pull) / back1 / lim.k / 2 : 0;
      let next = Math.max(least, up(need));
      if (next > lim.mostUndercut) next = Math.max(down(lim.mostUndercut), 0);
      next = r3(next);
      if (!slots || next === undercut) {
        undercut = next;
        break;
      }
      undercut = next;
    }
    sp = springs(undercut);
    lim = limits(sp.L);
    sizeSays =
      need > least
        ? `sized from the ${mm(pull)} N pull: ${mm(want)} times it over the ${mm(back)}° return face`
        : `sized as the smallest the print holds, fixings.snap_least ${mm(least)} mm` +
          (pull != null ? `, which already holds the ${mm(pull)} N pull ${mm(want)} times over` : '');
    if (Math.max(least, up(need)) > lim.mostUndercut)
      sizeSays += `, more than the ${mm(r3(lim.mostUndercut))} mm the strain allows, so held to that`;
  }
  const { L, finger, arm } = sp,
    { k, Pmost, mostUndercut } = lim;
  // The most undercut the strain allows, worked at its own arm: slotted, the arm (and so the fingers' stiffness and
  // root strain per mm) follows the bead, and the box's share of the stiffness keeps the limit from simply falling or
  // rising with it, so the thousandths are searched over the whole range the skirt allows (a bead under the skirt's
  // thickness) for the largest undercut that passes at its own arm, whatever bead was given; it holds what that bead
  // holds
  const mostAtOwnArm = () => {
    if (!slots) return { undercut: down(mostUndercut), removal: Number.isFinite(back1) ? n1(back1 * Pmost) : Infinity };
    const passes = (u) => {
      const l = limits(springs(u).L);
      return { ok: 2 * u * l.k <= l.Pmost * (1 + 1e-9), l };
    };
    let best = { u: 0, l: limits(springs(0).L) };
    for (let m = 1; m / 1000 + c < s - 1e-9; m++) {
      const u = m / 1000,
        r = passes(u);
      if (r.ok) best = { u, l: r.l };
    }
    return { undercut: best.u, removal: Number.isFinite(back1) ? n1(back1 * 2 * best.u * best.l.k) : Infinity };
  };
  // (worked before the parts' figures are rounded for show below)
  const mostOwn = mostAtOwnArm();
  const bead = r3(undercut + c),
    Y = 2 * undercut,
    P = k * Y,
    length = lengthOf(bead);
  // The strains are judged unrounded (exact, below), and shown to 4 places: a bead held to the strain's limit could
  // round over it
  const exact = new Map();
  // What a whole skirt would take for the same bead, to say what the slots save
  const Pwhole = Y / (1 / B.stiffness + 1 / whole.stiffness);
  for (const q of [B, L]) {
    const e = { strain: P * q.perP, root: q.rootPerP != null ? P * q.rootPerP : null };
    exact.set(q, e);
    q.deflection = r3(P / q.stiffness);
    q.strain = n4(e.strain);
    if (q.rootPerP != null) {
      q.root = n4(e.root);
      delete q.rootPerP;
    }
    delete q.perP;
    if (q.X != null) q.X = +q.X.toPrecision(3);
    q.stiffness = n1(q.stiffness);
  }
  const insertion = along(P, lead, mu),
    removal = along(P, back, mu),
    holds = !Number.isFinite(removal),
    most = mostOwn;

  const out = [],
    rests = [],
    cited = (m) => `${m.strength.name} ${mm(m.strength.value)} MPa over ${m.modulus.name} ${mm(m.modulus.value)} MPa`;
  rests.push(
    pr.rest('fit'),
    pr.rest('overhang'),
    rest(box.modulus.name, box.modulus),
    rest(box.strength.name, box.strength),
    rest(box.poisson.name, box.poisson),
    rest('fixings.snap_brief', DEFAULTS.snap_brief),
    ...(uses === 'often' ? [rest('fixings.snap_often', DEFAULTS.snap_often)] : []),
    rest('fixings.snap_remote', DEFAULTS.snap_remote),
    pr.rest('line'),
  );
  if (lidMat !== box && lidMat.name !== box.name)
    rests.push(
      rest(lidMat.modulus.name, lidMat.modulus),
      rest(lidMat.strength.name, lidMat.strength),
      rest(lidMat.poisson.name, lidMat.poisson),
    );
  if (o.friction == null) rests.push(rest('fixings.snap_friction', DEFAULTS.snap_friction));
  if (sized) rests.push(rest('fixings.snap_least', DEFAULTS.snap_least));
  if (slots && !slots.given) rests.push(rest('fixings.snap_slot', DEFAULTS.snap_slot));
  if (pull != null) rests.push(rest('fixings.load_margin', DEFAULTS.load_margin));
  out.push(
    finding(
      'info',
      `a ${mm(bead)} mm bead round the ${mm(d)} mm box, in a skirt ${mm(c)} mm clear of the wall (` +
        `${pr.cite('fit')}): ${mm(undercut)} mm of undercut, ${mm(r3(Y))} mm on the diameter, shared by the ` +
        `box's wall (${mm(B.deflection)} mm) and the lid's skirt (${mm(L.deflection)} mm)` +
        `${sized ? `, ${sizeSays}` : ''}`,
      'snap.undercut',
      { values: { bead, undercut, interference: r3(Y), box: B.deflection, lid: L.deflection } },
    ),
  );
  for (const [q, name, m] of [
    [B, "the box's wall", box],
    [L, slots ? "the lid's fingers" : "the lid's skirt", lidMat],
  ]) {
    const ok = exact.get(q).strain <= permissible * (1 + 1e-9),
      bent = q === L && slots;
    out.push(
      finding(
        ok ? 'pass' : 'fail',
        `${name} ${bent ? 'are' : 'is'} ${ok ? '' : 'over its limit: '}${pc(q.strain)} ` +
          (bent
            ? `bending strain at their root (each pushed out ${mm(r3(q.deflection / 2))} mm at ${mm(r3(arm))} mm ` +
              `from it, where the bead bears)`
            : `hoop strain (${mm(q.deflection)} mm over ${mm(q.diameter)} mm)`) +
          ` where ${m.name} may see ${pc(permissible)}: ${mm(DEFAULTS.snap_brief.value)} of its yield strain, ` +
          `${cited(m)}` +
          (uses === 'often' ? `, and ${mm(DEFAULTS.snap_often.value)} of that since it is opened often` : '') +
          (ok
            ? ''
            : `. The most undercut the strain allows is ${mm(most.undercut)} mm: a smaller bead, a thinner ` +
              `${q === B ? 'wall' : 'skirt'}, ` +
              (bent ? 'longer fingers' : 'or a bigger box')),
        'snap.strain',
        {
          values: { strain: q.strain, permissible: n4(permissible), deflection: q.deflection, diameter: q.diameter },
          refs: { part: q === B ? 'box' : 'lid', material: m.name },
        },
      ),
    );
  }
  for (const [q, name, m, endName] of [
    [B, "the box's wall", box, 'floor'],
    [L, "the lid's skirt", lidMat, 'top'],
  ]) {
    if (q.closed == null) continue;
    out.push(
      finding(
        'info',
        `${name} meets its ${endName} ${mm(n2(q.closed))} mm from the joint, where a tube's wall bends over ` +
          `about 1/β = ${mm(q.decay)} mm: ` +
          (q.stiffer >= 1.01
            ? `held round there, it is ${mm(q.stiffer)} times as stiff as the same tube open`
            : 'far enough off to make no difference to its stiffness') +
          ` (Hetényi's beam on an elastic foundation, the ${endName} taken as fully closed, the stiffest it ` +
          `can be)`,
        'snap.closed',
        { values: { closed: q.closed, decay: q.decay, stiffer: q.stiffer }, refs: { part: q === B ? 'box' : 'lid' } },
      ),
    );
    const ok = exact.get(q).root <= permissible * (1 + 1e-9);
    out.push(
      finding(
        ok ? 'pass' : 'fail',
        `${name} bends where it meets its ${endName}: ${pc(q.root)} strain at the root where ${m.name} may ` +
          `see ${pc(permissible)}` +
          (ok
            ? ''
            : `. Move the joint further from the ${endName} (the wall bends over about 1/β, ${mm(q.decay)} mm), or ` +
              `a smaller bead: the most undercut the strain allows is ${mm(most.undercut)} mm`),
        'snap.root',
        {
          values: { strain: q.root, permissible: n4(permissible), closed: q.closed },
          refs: { part: q === B ? 'box' : 'lid', material: m.name },
        },
      ),
    );
  }
  // The groove is cut the bead's depth into the skirt: what is left behind it must print as a wall of at least one line
  const line = pr.n('line'),
    left = r3(s - bead),
    thick = left >= line - 1e-9;
  out.push(
    finding(
      thick ? 'pass' : 'fail',
      `the groove leaves ${mm(left)} mm of the ${mm(s)} mm skirt behind it` +
        (thick
          ? `, at least the ${pr.cite('line')} ${mm(line)} mm line`
          : `, under the ${pr.cite('line')} ${mm(line)} mm line, so it prints thin or not at all: a thicker skirt, ` +
            `or a smaller bead`),
      'snap.skirt',
      { values: { left, skirt: s, line } },
    ),
  );
  if (undercut < least - 1e-9)
    out.push(
      finding(
        'warn',
        `an undercut of ${mm(undercut)} mm is under fixings.snap_least, ${mm(least)} mm: the print's own ` +
          `error is that size, so the lid may not catch, or catch only in places`,
        'snap.least',
        { values: { undercut, least } },
      ),
    );
  if (slots)
    out.push(
      finding(
        'info',
        `the skirt is slotted into ${slots.count} fingers by ${mm(slots.width)} mm slots` +
          (slots.given ? '' : ' (fixings.snap_slot)') +
          `, each ${mm(n2(finger.width))} mm wide and ${mm(slots.reach)} mm from the slots' closed end to the ` +
          `groove, and borne on by the bead at the groove's bottom edge, ${mm(r3(arm))} mm from it: ` +
          `${mm(n1(finger.stiffness))} N per mm pushed out there, a cantilever (3 E I / L³, I ` +
          `${mm(n2(finger.inertia))} mm⁴). A whole skirt would take ${mm(n1(Pwhole))} N of transverse force ` +
          `for this bead, the fingers ${mm(n1(P))} N, ${mm(n1(Pwhole / P))} times less`,
        'snap.fingers',
        {
          values: {
            count: slots.count,
            width: slots.width,
            reach: slots.reach,
            arm: r3(arm),
            finger: n2(finger.width),
            stiffness: n1(finger.stiffness),
            force: n1(P),
            whole: n1(Pwhole),
            less: n2(Pwhole / P),
          },
        },
      ),
    );
  out.push(
    finding(
      'info',
      `${mm(n1(insertion))} N to push the lid on square and ` +
        (holds ? 'it holds for good (a square return face)' : `${mm(n1(removal))} N to pull it off square`) +
        `: a transverse force of ${mm(n1(P))} N (` +
        (slots
          ? `the wall as Bayer's annular snap joint, P = y d Es X with X ${mm(B.X)}, and the skirt as ` +
            `${slots.count} cantilever fingers`
          : `P = y d Es X, Bayer's annular snap joint, X ${mm(B.X)} for the wall and ${mm(L.X)} for the skirt`) +
        `) through the ${mm(lead)}° lead and ${mm(back)}° return faces at μ ${mm(mu)}. Pressed on at a tilt, a ` +
        `part of the bead at a time, it takes much less, as the guide says of a lid put on by hand`,
      'snap.forces',
      {
        values: {
          force: n1(P),
          insertion: n1(insertion),
          removal: Number.isFinite(removal) ? n1(removal) : null,
          friction: mu,
        },
      },
    ),
  );
  if (B.remote > 1 || L.remote > 1)
    out.push(
      finding(
        'info',
        `the joint lies in from a free end (box ${mm(boxEnd)} mm of ${mm(B.far)}` +
          (slots ? '' : `, lid ${mm(lidEnd)} mm of ${mm(L.far)}`) +
          `, where 1.8 √(d t) counts as remote), so it is stiffer by ` +
          (slots
            ? `${mm(B.remote)} times (the fingers are cantilevers, which have no remote joint)`
            : `${mm(B.remote)} and ${mm(L.remote)} times`) +
          `: the guide gives 3 at a remote joint, and the line between is an estimate`,
        'snap.remote',
        { values: { box: B.remote, lid: L.remote } },
      ),
    );
  if (push != null) {
    const ok = insertion <= push;
    out.push(
      finding(
        ok ? 'pass' : 'warn',
        `pushed with ${mm(push)} N, the lid goes on ` +
          (ok
            ? `square, ${mm(n1(insertion))} N`
            : `only at a tilt: square it takes ${mm(n1(insertion))} N. A shallower lead or a smaller bead lowers it`),
        'snap.push',
        { values: { push, insertion: n1(insertion) } },
      ),
    );
  }
  const margin = pull != null ? (holds ? Infinity : n2(removal / pull)) : null;
  if (pull != null)
    out.push(
      finding(
        margin >= want ? 'pass' : margin >= 1 ? 'warn' : 'fail',
        `pulled with ${mm(pull)} N, the lid stays on ` +
          (holds ? 'for good' : `${mm(margin)} times over (${mm(n1(removal))} N)`) +
          (margin >= want
            ? ''
            : margin >= 1
              ? `, under the ${mm(want)} times fixings.load_margin asks`
              : ': it comes off') +
          (margin >= want
            ? ''
            : `. The strain allows up to ${mm(most.undercut)} mm of undercut, which would hold ${mm(most.removal)} ` +
              `N`),
        'snap.hold',
        {
          values: {
            pull,
            removal: Number.isFinite(removal) ? n1(removal) : null,
            margin: Number.isFinite(margin) ? margin : null,
            want,
          },
        },
      ),
    );
  else
    out.push(
      finding('info', `give pull, the force the lid must stay on against, to have its hold checked`, 'snap.hold'),
    );
  // Printing: the box stands on its floor, so the bead's return face is an overhang; the lid is printed on its top, so
  // the groove's face nearest the mouth, the return face's mate, is a ceiling at the same angle. The lead face and the
  // skirt's lead-in lean the other way and always print
  const prints = back <= overhang + 1e-9;
  out.push(
    finding(
      prints ? 'pass' : 'fail',
      prints
        ? `the box printed standing on its floor and the lid on its top print with no support: the bead's ` +
            `${mm(back)}° return face and the groove's mating face are within ${pr.cite('overhang')} ` +
            `${mm(overhang)}°, and the ${mm(lead)}° lead face leans the way that always prints`
        : `the ${mm(back)}° return face is past ${pr.cite('overhang')} ${mm(overhang)}°: under the box's bead ` +
            `and over the lid's groove it needs support. Give back ${mm(overhang)}° or less; a steeper face ` +
            `holds harder, so let the bead be taller instead`,
      'snap.printable',
      { values: { back, overhang } },
    ),
  );
  const groove = { inner: r3(dh / 2), outer: r3(dh / 2 + bead), depth: bead };
  return {
    kind: 'annular snap',
    diameter: d,
    wall: t,
    skirt: s,
    clearance: c,
    bead,
    length,
    undercut,
    interference: r3(Y),
    lead,
    back,
    land,
    sized,
    uses,
    material: box.name,
    lidMaterial: lidMat.name,
    friction: mu,
    permissible: n4(permissible),
    box: B,
    lid: L,
    ...(slots
      ? {
          slots: {
            count: slots.count,
            width: slots.width,
            reach: slots.reach,
            arm: r3(arm),
            finger: {
              angle: n2(finger.angle),
              width: n2(finger.width),
              inertia: n4(finger.inertia),
              fibre: n4(finger.fibre),
              stiffness: n1(finger.stiffness),
            },
            whole: n1(Pwhole),
          },
        }
      : {}),
    force: n1(P),
    insertion: Number.isFinite(insertion) ? n1(insertion) : Infinity,
    removal: Number.isFinite(removal) ? n1(removal) : Infinity,
    holds,
    pull,
    margin,
    most,
    groove,
    rests,
    findings: out,
  };
}

// The bead's outline in [radius, z] from its foot on the wall at z: up the return face, along the land, down the lead
// face, sunk into the wall by a little so it joins it
const beadOutline = (m, z, grow = 0) => {
  const R = m.diameter / 2 + grow,
    h = m.bead,
    rise = h / tan(m.back),
    fall = h / tan(m.lead),
    sink = Math.min(m.wall / 2, 0.3);
  const z0 = z - grow,
    top = z0 + rise + m.land + 2 * grow + fall;
  return [
    [R - sink - grow, z0],
    [R, z0],
    [R + h, z0 + rise],
    [R + h, z0 + rise + m.land + 2 * grow],
    [R, top],
    [R - sink - grow, top],
  ];
};
/**
 * The bead to add to the box: a ring round the wall's outside, its foot (the bottom of the return face) at z = at.
 * Union it with a box whose wall's outside is the model's diameter about the z axis.
 * @param {object | AnnularSnap} p the joint's figures, as annularSnapModel takes them, or its model
 * @param {object} [o] as annularSnapModel, and at: the bead's foot, mm up z (default 0); segments: faces round (default
 * 96)
 * @returns {Solid & { model: Record<string, any> }} a JSCAD geom3 with .model
 */
export function annularBead(p, o = {}) {
  const m = p?.kind === 'annular snap' ? p : annularSnapModel(p, o),
    at = o.at ?? 0,
    n = o.segments ?? 96;
  if (!isNum(at))
    refuse('fixings.input', `annularBead: at is the bead's foot up z, in mm (got ${shown(o.at)})`, {
      field: 'at',
      got: o.at,
    });
  return Object.assign(lathe(beadOutline(m, at), n), { model: m });
}
/**
 * The groove to cut from the lid's skirt, in the same place as the bead it takes (at, as annularBead's): the bead's
 * outline grown by the clearance all round, so the seated bead touches nothing, and with mouth, the skirt's mouth's z,
 * a lead-in cone there at the lead angle, as wide as the bead, so the skirt's edge starts over it.
 * @param {object | AnnularSnap} p the joint's figures or its model
 * @param {object} [o] as annularSnapModel, and at: the bead's foot (default 0); mouth: the z of the skirt's open end,
 *   below at (default none: no lead-in); segments: faces round (default 96)
 * @returns {Solid & { model: Record<string, any> }} a JSCAD geom3 to subtract, with .model
 */
export function annularGroove(p, o = {}) {
  const what = 'annularGroove',
    m = p?.kind === 'annular snap' ? p : annularSnapModel(p, o),
    at = o.at ?? 0,
    n = o.segments ?? 96,
    c = m.clearance;
  if (!isNum(at))
    refuse('fixings.input', `${what}: at is the bead's foot up z, in mm (got ${shown(o.at)})`, {
      field: 'at',
      got: o.at,
    });
  const ring = beadOutline(m, at, c);
  if (o.mouth == null) return Object.assign(lathe(ring, n), { model: m });
  if (!(isNum(o.mouth) && o.mouth < at - c - 1e-9))
    refuse(
      'fixings.input',
      `${what}: mouth is the z of the skirt's open end, below the groove's foot at ${mm(at - c)} mm (got ` +
        `${shown(o.mouth)})`,
      { field: 'mouth' },
    );
  // The lead-in: from the groove's full radius at the mouth up to the skirt's inside, joined to the groove by a band at
  // the skirt's inside so the two are one cutter
  const R = m.diameter / 2 + c,
    h = m.bead,
    rise = h / tan(m.lead),
    z = o.mouth - 0.1,
    sink = Math.min(m.wall / 2, 0.3) + c;
  const top = Math.min(o.mouth + rise, ring[1][1]);
  return Object.assign(
    lathe(
      [
        [R - sink, z],
        [R + h, z],
        [R + h, o.mouth],
        [R + h - (top - o.mouth) * tan(m.lead), top],
        ...(top < ring[1][1]
          ? [
              [R, top],
              [R, ring[1][1]],
            ]
          : []),
        ...ring.slice(1, -1),
        [R - sink, ring.at(-1)[1]],
      ],
      n,
    ),
    { model: m },
  );
}

/**
 * The slots to cut from a slotted skirt (a model with slots), in the same frame as annularBead and annularGroove: each
 * runs radially through the skirt from below the mouth (mouth, as annularGroove's) up to the slots' closed end, the
 * model's reach above the groove's top edge, and ends in a full round half the slot wide, so the root that takes each
 * finger's bending has no square corner. The first slot is centred on +x.
 * @param {AnnularSnap} m a model from annularSnapModel with slots
 * @param {{ at?: number, mouth: number, segments?: number }} o at: the bead's foot (default 0); mouth: the z of the
 * skirt's
 *   open end; segments: faces round the slot's end (default 24)
 * @returns {Solid & { model: Record<string, any> }} a JSCAD geom3 to subtract, the slots together, with .model
 */
export function snapSlots(m, o = {}) {
  const what = 'snapSlots';
  if (m?.kind !== 'annular snap' || !m.slots)
    refuse(
      'fixings.kind',
      `${what}: give an annular snap's model with slots (annularSnapModel({ ..., slots: { count, reach } ` +
        `})), not ${shown(m?.kind ?? m)}`,
      { field: 'input' },
    );
  const at = o.at ?? 0,
    n = o.segments ?? 24,
    { count, width: w, reach } = m.slots;
  if (!isNum(at))
    refuse('fixings.input', `${what}: at is the bead's foot up z, in mm (got ${shown(o.at)})`, {
      field: 'at',
      got: o.at,
    });
  const root = at + m.length + m.clearance + reach;
  if (!(isNum(o.mouth) && o.mouth < root - w))
    refuse(
      'fixings.input',
      `${what}: mouth is the z of the skirt's open end, below the slots' closed end at ${mm(r3(root))} mm ` +
        `(got ${shown(o.mouth)})`,
      { field: 'mouth', got: o.mouth },
    );
  // The slot's outline in (z, across): up from below the mouth to its round end, drawn in the xy plane and stood up
  const r = w / 2,
    z0 = o.mouth - OUT,
    zc = root - r;
  const outline = [
    [z0, -r],
    ...Array.from({ length: n + 1 }, (_, i) => {
      const a = -Math.PI / 2 + (Math.PI * i) / n;
      return [zc + r * Math.cos(a), r * Math.sin(a)];
    }),
    [z0, r],
  ];
  const ri = m.diameter / 2 + m.clearance - OUT,
    ro = m.diameter / 2 + m.clearance + m.skirt + OUT;
  // extruded along z from -ro to -ri, then turned so its x is up z and its extrusion runs out along +x
  const one = rotateY(
    -Math.PI / 2,
    translate([0, 0, -ro], extrudeLinear({ height: ro - ri }, polygon({ points: outline }))),
  );
  const polys = Array.from({ length: count }, (_, i) =>
    geom3.toPolygons(rotateZ((2 * Math.PI * i) / count, one)),
  ).flat();
  return Object.assign(geom3.create(polys), { model: m });
}
