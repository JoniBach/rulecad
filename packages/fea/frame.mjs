// Frames of beams joined at nodes: how far a frame moves under load, what each beam carries, the load at which it
// buckles and the frequencies it rings at. Three-dimensional beam elements with six freedoms a node (three movements,
// three rotations) and shear deformation (Timoshenko's beam, which becomes Euler-Bernoulli's when shear is stiff).
// Plain numbers in typed arrays, no dependencies: it runs in browsers and Node alike.
//
// Units: millimetres, newtons, MPa (N/mm²), radians for rotations, N·mm for moments, N/mm and N·mm/rad for springs.
// Masses are in kg, densities in g/cm³ (as the kit's material rule sets give them) and gravity in N/kg (the same
// number as m/s²: [0, 0, -9.81]), so a mass times gravity is newtons with no factor. In the modal solve stiffness is
// N/mm and mass kg, and N/mm ÷ kg = 1000 s⁻² (a newton is a kg·m/s² and the lengths are mm), so the angular
// frequency squared is 1000 times the eigenvalue of K against M in kg: frequency = √(1000 λ) / 2π, in Hz.
//
// An element's local axes: x runs from its node `a` to its node `b`; z is the part of `up` square to x (`up` is
// global +Z, or global +X for an element along Z, unless the element gives one); y = z × x. `roll` then turns y and z
// about x, right-handed, in degrees. Iy is the second moment about local y (it resists bending that moves the beam
// along z) and Iz about local z.
//
// Matrices (sources in the README): the stiffness with the shear parameter Φ = 12 E I / (G As L²) is
// Przemieniecki's (1968, eq. 5.116); the geometric stiffness and the consistent mass are integrals of the same
// element's shape functions (Friedman and Kosmatka 1993), which for Φ = 0 are the familiar 6/5, L/10, 2L²/15 and
// 156, 22L, 4L² tables. An end's rotational spring or release is condensed out of the element, K − K_s (K_ss + k)⁻¹
// K_sᵀ, which is exact for the stiffness and the loads; the mass and geometric stiffness are carried through the same
// reduction (Guyan's), so buckling and modes want each member cut into several elements (`subdivide`).

import { material as asMaterial } from './material.mjs';
import { refuse, isVec3, said, onlyKeys, options } from './frame-refuse.mjs';
import { invert } from './geom.mjs'; // (Gauss-Jordan with pivoting; null where there is no inverse)
import { readSizing, sizingDesigns, searchEvery, searchSteps, explainSizing } from './sizing.mjs';

/** @typedef {[number, number, number]} Vec3 */
/**
 * @typedef {object} FrameSection A beam's cross-section, in its local axes
 * @property {number} A area, mm²
 * @property {number} Iy second moment about local y, mm⁴ (bending that moves the beam along local z)
 * @property {number} Iz second moment about local z, mm⁴ (bending that moves the beam along local y)
 * @property {number} J torsion constant, mm⁴
 * @property {number} [Asy] shear area for shear along local y, mm² (left out: no shear deformation that way)
 * @property {number} [Asz] shear area for shear along local z, mm²
 * @property {number} [cy] distance from the centroid to the furthest fibre along local y, mm (for stress)
 * @property {number} [cz] distance to the furthest fibre along local z, mm
 * @property {number} [Wy] section modulus for bending about y, mm³ (Iy / cz, if cz is not given)
 * @property {number} [Wz] section modulus for bending about z, mm³ (Iz / cy)
 */
/**
 * @typedef {object} FrameMaterial
 * @property {number} E Young's modulus, MPa
 * @property {number} [G] shear modulus, MPa (or give nu)
 * @property {number} [nu] Poisson's ratio, for G = E / 2(1 + nu)
 * @property {number} [density] g/cm³ (for gravity and modes; left out: weightless)
 * @property {number} [strength] MPa, what sizing's stress limit holds each member's peak stress to (a member whose
 *   material has none is not held to it; a choice a group may take needs one, its own or the member's)
 */
/**
 * @typedef {'rigid' | 'free' | number} Fixity how one rotation at an element's end is joined to its node: rigidly, not
 *   at all (a hinge), or through a spring of that many N·mm/rad
 */
/**
 * @typedef {'rigid' | 'pinned' | 'ball' | { rx?: Fixity, ry?: Fixity, rz?: Fixity }} EndJoin 'pinned' frees both
 *   bending rotations (ry, rz) and carries twist; 'ball' frees all three; or say each, about the element's local axes
 */
/**
 * @typedef {object} FrameElement
 * @property {string | number} [id] its name in the results (its place in the list if left out)
 * @property {string | number} a the node it starts at
 * @property {string | number} b the node it ends at
 * @property {FrameSection | string} section the section, or its name in the model's `sections`
 * @property {FrameMaterial | string} material the material, or its name in the model's `materials`
 * @property {number} [roll] degrees about its own axis, turning local y towards local z
 * @property {Vec3} [up] the direction local z leans towards (global +Z, or +X for an element along Z)
 * @property {{ a?: EndJoin, b?: EndJoin }} [ends] how each end is joined to its node ('rigid' if left out)
 * @property {string | number} [of] the member this is a piece of (set by `subdivide`, handed back in the results)
 * @property {(string | number)[]} [cutFrom] the elements it was cut from, by name (set by `subdivide`): a spread load
 *   that names one of them lies on every piece of it. None of them may still be an element of the frame
 * @property {boolean} [whole] true for an element that `subdivide` leaves in one piece: a short rigid link does not bow,
 *   and cut it is stiffer still, until a soft sway of the frame is lost in the rounding beside it
 */
/**
 * @typedef {boolean | number | 'fixed' | 'free'} Hold one freedom of a support: held (true), free, or a spring to
 *   ground of that many N/mm (movements) or N·mm/rad (rotations)
 */
/**
 * @typedef {'fixed' | 'pinned' | { x?: Hold, y?: Hold, z?: Hold, rx?: Hold, ry?: Hold, rz?: Hold }} FrameSupport
 *   'fixed' holds all six freedoms, 'pinned' the three movements
 */
/**
 * @typedef
 *   {{ node: string | number, force?: Vec3, moment?: Vec3 } |
 *   { element: string | number, spread: Vec3, axes?: 'global' | 'local' }} FrameLoad a force (N) and moment (N·mm) at a
 *   node, in global axes; or a load spread evenly along an element, N per mm of its length, in global axes or its own
 *   (an element `subdivide` cut may still be named: the load lies on all its pieces)
 */
/**
 * @typedef {object} FrameModel
 * @property {Record<string, Vec3> | Vec3[]} nodes each node's position in mm, by name
 *   (or a list, named by place: 0, 1, ...)
 * @property {FrameElement[]} elements
 * @property {Record<string, FrameSection>} [sections] sections by name
 * @property {Record<string, FrameMaterial>} [materials] materials by name
 * @property {Record<string, FrameSupport>} supports by node
 * @property {FrameLoad[]} [loads]
 * @property {Vec3} [gravity] N/kg (m/s²), acting on every element's mass and every lumped mass: [0, 0, -9.81]
 * @property {Record<string, number>} [masses] lumped masses by node, kg (weight under gravity, and inertia in modes)
 * @property {'refuse' | 'hold'} [loose] what a mechanism does: 'refuse' (left out) refuses the model; 'hold' holds
 *   each freedom nothing resists and solves on, so long as the loads of each solve do no work moving it that way (a
 *   frame in one plane on pinned feet, free to sway out of it, under loads in its plane): the frame's `loose` names
 *   them, and a solve whose loads would move one is refused
 */
/** @typedef {[number, number, number, number, number, number]} Six x, y, z, then about x, y, z */
/**
 * @typedef {object} ElementResult
 * @property {string | number} id
 * @property {string | number} [of] the member it is a piece of, when the model came from `subdivide`
 * @property {number} length mm
 * @property {[Vec3, Vec3, Vec3]} axes its local x, y and z in global axes
 * @property {{ a: Six, b: Six }} ends the forces (N) and moments (N·mm) its nodes put on each end, in local axes
 * @property
 *   {{ x: number[], N: number[], Vy: number[], Vz: number[], T: number[], My: number[], Mz: number[], d: Vec3[] }}
 *   along
 *   at each station x (mm from a): axial force (tension positive), shear along local y and z, torque, bending moments
 *   about local y and z (each as the part of the beam beyond x acts on the part before it, so at b they are the end
 *   forces), and the movement there in global axes (mm). The stations are evenly spaced, plus where each moment peaks.
 * @property {{ N: Peak, Vy: Peak, Vz: Peak, T: Peak, My: Peak, Mz: Peak }} peak each one's largest value by size,
 *   signed, and where
 * @property {number} axial the mean axial force, N (tension positive): what buckling reads
 * @property {{ peak: number, bending: number, axial: number, x: number }} [stress] MPa, when the section has cy and cz
 *   (or Wy and Wz): the largest |N|/A + |My|/Wy + |Mz|/Wz along the element and where; the largest bending part alone;
 *   and N/A at the peak
 */
/** @typedef {{ value: number, x: number }} Peak */
/**
 * @typedef {object} StaticResult
 * @property {Record<string, Six>} displacements each node's movement (mm) and rotation (rad), in global axes
 * @property {Record<string, Six>} reactions at each supported node: the force (N) and moment (N·mm) its support gives
 *   the frame
 * @property {ElementResult[]} elements in the model's order
 * @property {{ most: number, node: string }} deflection the largest movement of any node, and which
 */
/**
 * @typedef {{ factor: number, shape: Record<string, Six> }} BucklingMode the loads times `factor` buckle the frame into
 *   `shape` (largest movement 1)
 */
/**
 * @typedef {{ frequency: number, shape: Record<string, Six>, free?: true }} VibrationMode Hz, and the shape
 *   (largest movement 1); free: a mode of 0 Hz, the frame moving where nothing holds it (loose: 'hold')
 */

const FREEDOMS = ['x', 'y', 'z', 'rx', 'ry', 'rz'];
const MODEL_KEYS = ['nodes', 'elements', 'sections', 'materials', 'supports', 'loads', 'gravity', 'masses', 'loose'];
const ELEMENT_KEYS = ['id', 'a', 'b', 'section', 'material', 'roll', 'up', 'ends', 'of', 'cutFrom', 'whole'];
const NODE_LOAD_KEYS = ['node', 'force', 'moment'],
  SPREAD_LOAD_KEYS = ['element', 'spread', 'axes'];
const FRAME_OPTIONS = ['shear'];
const STATICS_OPTIONS = ['loads', 'gravity', 'masses', 'samples'],
  BUCKLING_OPTIONS = ['count', 'loads', 'gravity', 'masses'],
  MODES_OPTIONS = ['count', 'masses'],
  PART_OPTIONS = ['loads', 'gravity', 'masses'];
// two buckling factors this close (as a share) are the same one
const SAME = 1e-9;
// what rounding leaves of a load in a force it does not reach, as a share of the load (a few billionths, through the
// stiffest springs a frame's joins have)
const ROUNDING = 1e-8;

// ---- one element, in its own axes: [u, v, w, θx, θy, θz] at a, then the same at b ----

// 4-point Gauss on 0..1: exact to degree 7 (the mass matrix's integrand is degree 6)
const GAUSS = [
  [0.5 - 0.4305681557970263, 0.1739274225687269],
  [0.5 - 0.16999052179242816, 0.3260725774312731],
  [0.5 + 0.16999052179242816, 0.3260725774312731],
  [0.5 + 0.4305681557970263, 0.1739274225687269],
];
const XY = [1, 5, 7, 11],
  XZ = [2, 4, 8, 10],
  FLIP = [1, -1, 1, -1]; // bending in the x-y plane (v, θz) and in x-z (w, θy = −dw/dx: its rotations change sign)

// The Timoshenko element's shape functions in one bending plane at ξ = x / L, for [v1, θ1, v2, θ2]: the deflection N,
// and with `all` its slope D and the section's rotation R (Friedman and Kosmatka 1993). Φ = 0 gives the Hermite cubics.
function shape(xi, L, phi, all) {
  const f = 1 / (1 + phi),
    x2 = xi * xi,
    x3 = x2 * xi;
  const N = [
    f * (2 * x3 - 3 * x2 - phi * xi + 1 + phi),
    f * L * (x3 - (2 + phi / 2) * x2 + (1 + phi / 2) * xi),
    -f * (2 * x3 - 3 * x2 - phi * xi),
    f * L * (x3 - (1 - phi / 2) * x2 - (phi / 2) * xi),
  ];
  if (!all) return { N };
  const D = [
    (f * (6 * x2 - 6 * xi - phi)) / L,
    f * (3 * x2 - (4 + phi) * xi + 1 + phi / 2),
    (-f * (6 * x2 - 6 * xi - phi)) / L,
    f * (3 * x2 - (2 - phi) * xi - phi / 2),
  ];
  const R = [
    (f * 6 * (x2 - xi)) / L,
    f * (3 * x2 - (4 + phi) * xi + 1 + phi),
    (-f * 6 * (x2 - xi)) / L,
    f * (3 * x2 - (2 - phi) * xi),
  ];
  return { N, D, R };
}
// ∫ DᵀD (geometric stiffness for a tension of 1), ∫ NᵀN (mass, for 1 a length) and ∫ RᵀR (rotary inertia), each 4 × 4
function planeForms(L, phi) {
  const g = new Float64Array(16),
    m = new Float64Array(16),
    r = new Float64Array(16);
  for (const [xi, wt] of GAUSS) {
    const { N, D, R } = shape(xi, L, phi, true),
      w = wt * L;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        g[4 * i + j] += w * D[i] * D[j];
        m[4 * i + j] += w * N[i] * N[j];
        r[4 * i + j] += w * R[i] * R[j];
      }
  }
  return { g, m, r };
}
// One bending plane's stiffness for [v1, θ1, v2, θ2]: Przemieniecki (1968) eq. 5.116
function planeStiffness(EI, L, phi) {
  const c = EI / ((1 + phi) * L ** 3),
    a = 12 * c,
    b = 6 * L * c,
    d = (4 + phi) * L * L * c,
    e = (2 - phi) * L * L * c;
  return [a, b, -a, b, b, d, -b, e, -a, -b, a, -b, b, e, -b, d];
}
const put = (K, m4, idx, flip, scale) => {
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) K[idx[i] * 12 + idx[j]] += scale * m4[4 * i + j] * (flip ? FLIP[i] * FLIP[j] : 1);
};
const bar = (K, i, j, s, t = -s) => {
  K[i * 12 + i] += s;
  K[j * 12 + j] += s;
  K[i * 12 + j] += t;
  K[j * 12 + i] += t;
};
const shearModulus = (material) => material.G ?? material.E / (2 * (1 + material.nu));

/**
 * One beam element's matrices in its own axes, both ends rigid: 12 × 12, row by row, for [u, v, w, θx, θy, θz] at its
 * start then its end. `k` is its stiffness (N/mm, N, N·mm), `kg` its geometric stiffness for a tension of 1 N, and
 * `m` its consistent mass in kg (kg·mm for the cross terms, kg·mm² for rotations), with rotary inertia.
 * @param {FrameSection} section @param {FrameMaterial} material @param {number} L length, mm
 * @param {{ shear?: boolean }} [o] shear: false ignores the shear areas (Euler-Bernoulli)
 * @returns {{ k: Float64Array, kg: Float64Array, m: Float64Array, phi: [number, number] }} phi: the shear parameters
 *   12 E Iz / (G Asy L²) and 12 E Iy / (G Asz L²)
 */
export function elementMatrices(section, material, L, { shear = true } = {}) {
  if (!section || typeof section !== 'object')
    refuse('section', `elementMatrices needs a section, { A, Iy, Iz, J } in mm² and mm⁴ (got ${said(section)})`, {
      field: 'section',
      got: section,
    });
  if (!material || typeof material !== 'object')
    refuse('material', `elementMatrices needs a material, { E, nu or G } in MPa (got ${said(material)})`, {
      field: 'material',
      got: material,
    });
  if (!(L > 0) || !Number.isFinite(L))
    refuse('length', `elementMatrices needs the element's length L in mm, above 0 (got ${said(L)})`, {
      field: 'L',
      got: L,
    });
  const { A, Iy, Iz, J } = section,
    { E } = material,
    G = shearModulus(material),
    rho = (material.density || 0) * 1e-6; // kg/mm³
  const phiY = shear && section.Asy ? (12 * E * Iz) / (G * section.Asy * L * L) : 0,
    phiZ = shear && section.Asz ? (12 * E * Iy) / (G * section.Asz * L * L) : 0;
  const k = new Float64Array(144),
    kg = new Float64Array(144),
    m = new Float64Array(144),
    fy = planeForms(L, phiY),
    fz = planeForms(L, phiZ);
  bar(k, 0, 6, (E * A) / L);
  bar(k, 3, 9, (G * J) / L);
  put(k, planeStiffness(E * Iz, L, phiY), XY, false, 1);
  put(k, planeStiffness(E * Iy, L, phiZ), XZ, true, 1);
  put(kg, fy.g, XY, false, 1);
  put(kg, fz.g, XZ, true, 1);
  bar(m, 0, 6, (rho * A * L) / 3, (rho * A * L) / 6);
  bar(m, 3, 9, (rho * (Iy + Iz) * L) / 3, (rho * (Iy + Iz) * L) / 6);
  put(m, fy.m, XY, false, rho * A);
  put(m, fy.r, XY, false, rho * Iz);
  put(m, fz.m, XZ, true, rho * A);
  put(m, fz.r, XZ, true, rho * Iy);
  return { k, kg, m, phi: [phiY, phiZ] };
}

const mul12 = (A, B) => {
  const C = new Float64Array(144);
  for (let i = 0; i < 12; i++)
    for (let k = 0; k < 12; k++) {
      const a = A[i * 12 + k];
      if (a) for (let j = 0; j < 12; j++) C[i * 12 + j] += a * B[k * 12 + j];
    }
  return C;
};
const transpose12 = (A) => {
  const C = new Float64Array(144);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) C[j * 12 + i] = A[i * 12 + j];
  return C;
};
const symmetric12 = (A) => {
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < i; j++) A[i * 12 + j] = A[j * 12 + i] = (A[i * 12 + j] + A[j * 12 + i]) / 2;
  return A;
};

// Springs and releases at an element's ends, condensed out. `springs` has a stiffness for each of the 12 freedoms:
// Infinity where the end is rigid, 0 where it is released. With s the sprung freedoms and H = (K_ss + k)⁻¹, the
// beam's own end freedoms follow its nodes' as d_beam = T d + H f_s, with T = I − E_s H K[s, :], and the condensed
// stiffness is K T = K − K_s H K_sᵀ: nothing is subtracted from a large number however stiff the spring.
function condense({ k, kg, m }, springs) {
  const s = [];
  for (let i = 0; i < 12; i++) if (springs[i] !== Infinity) s.push(i);
  if (!s.length) return { k, kg, m, T: null, H: null, s };
  const n = s.length,
    A = new Float64Array(n * n);
  for (let p = 0; p < n; p++)
    for (let q = 0; q < n; q++) A[p * n + q] = k[s[p] * 12 + s[q]] + (p === q ? springs[s[p]] : 0);
  const H = invert(A, n);
  if (!H) return null;
  const T = new Float64Array(144);
  for (let i = 0; i < 12; i++) T[i * 13] = 1;
  for (let p = 0; p < n; p++)
    for (let j = 0; j < 12; j++) {
      let sum = 0;
      for (let q = 0; q < n; q++) sum += H[p * n + q] * k[s[q] * 12 + j];
      T[s[p] * 12 + j] -= sum;
    }
  const Tt = transpose12(T);
  return {
    k: symmetric12(mul12(k, T)),
    kg: symmetric12(mul12(Tt, mul12(kg, T))),
    m: symmetric12(mul12(Tt, mul12(m, T))),
    T,
    H,
    s,
  };
}

// Λᵀ K Λ: a 12 × 12 matrix from local to global axes, R's rows being the local axes
function toGlobal(K, R) {
  const t = new Float64Array(144),
    out = new Float64Array(144);
  for (let i = 0; i < 12; i++)
    for (let q = 0; q < 12; q += 3)
      for (let c = 0; c < 3; c++)
        t[i * 12 + q + c] = K[i * 12 + q] * R[c] + K[i * 12 + q + 1] * R[3 + c] + K[i * 12 + q + 2] * R[6 + c];
  for (let p = 0; p < 12; p += 3)
    for (let r = 0; r < 3; r++)
      for (let j = 0; j < 12; j++)
        out[(p + r) * 12 + j] = R[r] * t[p * 12 + j] + R[3 + r] * t[(p + 1) * 12 + j] + R[6 + r] * t[(p + 2) * 12 + j];
  return out;
}
const toLocal3 = (R, v, o = 0) => [
  R[0] * v[o] + R[1] * v[o + 1] + R[2] * v[o + 2],
  R[3] * v[o] + R[4] * v[o + 1] + R[5] * v[o + 2],
  R[6] * v[o] + R[7] * v[o + 1] + R[8] * v[o + 2],
];
const toGlobal3 = (R, v, o = 0) => [
  R[0] * v[o] + R[3] * v[o + 1] + R[6] * v[o + 2],
  R[1] * v[o] + R[4] * v[o + 1] + R[7] * v[o + 2],
  R[2] * v[o] + R[5] * v[o + 1] + R[8] * v[o + 2],
];

// ---- the frame's matrix: symmetric, each row kept from its first non-zero column to the diagonal ----

// Nodes in an order that keeps joined nodes close (reverse Cuthill-McKee), so rows are short
function ordering(n, pairs) {
  const adj = Array.from({ length: n }, () => []);
  for (const [a, b] of pairs) {
    adj[a].push(b);
    adj[b].push(a);
  }
  const seen = new Uint8Array(n),
    out = [];
  const sweep = (start, mark) => {
    const q = [start];
    mark[start] = 1;
    for (let h = 0; h < q.length; h++)
      for (const m of adj[q[h]].filter((v) => !mark[v]).sort((a, b) => adj[a].length - adj[b].length)) {
        mark[m] = 1;
        q.push(m);
      }
    return q;
  };
  for (const s of [...adj.keys()].sort((a, b) => adj[a].length - adj[b].length)) {
    if (seen[s]) continue;
    const far = sweep(s, new Uint8Array(n)).at(-1); // start from an end of the frame, not its middle
    out.push(...sweep(far, seen));
  }
  return out.reverse();
}
function profile(first) {
  const n = first.length,
    start = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) start[i + 1] = start[i] + i - first[i] + 1;
  return { n, first, start, v: new Float64Array(start[n]) };
}
const multiply = (P, x, y = new Float64Array(P.n)) => {
  const { n, first, start, v } = P;
  y.fill(0);
  for (let i = 0; i < n; i++) {
    const o = start[i] - first[i],
      xi = x[i];
    let s = 0;
    for (let j = first[i]; j < i; j++) {
      s += v[o + j] * x[j];
      y[j] += v[o + j] * xi;
    }
    y[i] += s + v[o + i] * xi;
  }
  return y;
};
// Cholesky, L Lᵀ, in the same rows. A pivot that all but vanishes is a freedom nothing holds: it is noted, held,
// and the factorisation goes on, so every loose freedom is found in one pass; `faint` are the pivots small enough to be
// one that rounding hides. The freedoms given as `held` are held whatever their pivots come to. With `strict` it stops,
// and gives null, at any other that vanishes: the matrix, held there, is not positive definite.
function factorise(P, { held = [], strict = false } = {}) {
  const { n, first, start } = P,
    v = Float64Array.from(P.v),
    loose = [],
    faint = [];
  for (let i = 0; i < n; i++) {
    const fi = first[i],
      ri = start[i] - fi;
    for (let j = fi; j < i; j++) {
      const fj = first[j],
        rj = start[j] - fj;
      let s = v[ri + j];
      for (let k = fi > fj ? fi : fj; k < j; k++) s -= v[ri + k] * v[rj + k];
      v[ri + j] = s / v[rj + j];
    }
    const a = v[ri + i];
    let d = a;
    for (let k = fi; k < i; k++) d -= v[ri + k] * v[ri + k];
    const kept = held.includes(i);
    if (kept || !(d > 1e-11 * a)) {
      if (strict && !kept) return null;
      loose.push(i);
      d = Math.max(a, 1) * 1e20;
    } else if (d < 1e-7 * a) faint.push(i);
    v[ri + i] = Math.sqrt(d);
  }
  const solve = (b, x = new Float64Array(n)) => {
    for (let i = 0; i < n; i++) {
      const fi = first[i],
        ri = start[i] - fi;
      let s = b[i];
      for (let k = fi; k < i; k++) s -= v[ri + k] * x[k];
      x[i] = s / v[ri + i];
    }
    for (let i = n - 1; i >= 0; i--) {
      const fi = first[i],
        ri = start[i] - fi,
        xi = (x[i] /= v[ri + i]);
      for (let k = fi; k < i; k++) x[k] -= v[ri + k] * xi;
    }
    return x;
  };
  return { solve, loose, faint };
}

// The factorisation of a frame's stiffness with every freedom held that nothing resists. A loose freedom's pivot is
// rounding's, a share of the terms that cancel in it: where the frame turns about a far point those are far larger than
// the pivot's own row tells, so it can pass for a weak spring. The way the frame moves there tells it: its energy is
// under NOTHING of the terms that add up to it, where any true stiffness, of the most slender frame, is far above that
const NOTHING = 1e-14;
function heldWhereLoose(K) {
  let factor = factorise(K);
  const costs = (i) => {
    const { n, first, start, v } = K,
      e = new Float64Array(n);
    e[i] = 1;
    const x = factor.solve(e);
    let energy = 0,
      terms = 0;
    for (let q = 0; q < n; q++)
      for (let j = first[q]; j <= q; j++) {
        const t = (j < q ? 2 : 1) * v[start[q] + j - first[q]] * x[q] * x[j];
        energy += t;
        terms += Math.abs(t);
      }
    return energy > NOTHING * terms;
  };
  for (let at; (at = factor.faint.find((i) => !costs(i))) !== undefined;)
    factor = factorise(K, { held: [...factor.loose, at] });
  return factor;
}

// How the ways a frame moves unresisted are judged under its loads (leanedOn), in figures without a unit, the largest
// axial force 1: a way that feels less than ALONE of it is left alone by it, and one it holds up by less than TIPS of it
// is not held up
const ALONE = 1e-6,
  TIPS = 1e-9,
  TIPS_WHOLE = 1e-6, // (as the shears tell it too: no finer than they are found)
  HELD_UP = 0.95,
  STANDS = 1e-3;

// Eigenvalues and vectors of a small symmetric matrix by Jacobi rotations (A is used up): values[i] goes with
// column i of V
function jacobi(A, n) {
  const V = new Float64Array(n * n);
  for (let i = 0; i < n; i++) V[i * n + i] = 1;
  for (let sweep = 0; sweep < 80; sweep++) {
    let off = 0,
      all = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const a = A[i * n + j] * A[i * n + j];
        all += a;
        if (i !== j) off += a;
      }
    if (!(off > 1e-26 * all)) break; // (the off-diagonal part is under 1e-13 of the whole)
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        const apq = A[p * n + q];
        if (apq === 0) continue;
        const theta = (A[q * n + q] - A[p * n + p]) / (2 * apq),
          t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1)),
          c = 1 / Math.sqrt(t * t + 1),
          s = t * c;
        for (let k = 0; k < n; k++) {
          const kp = A[k * n + p],
            kq = A[k * n + q];
          A[k * n + p] = c * kp - s * kq;
          A[k * n + q] = s * kp + c * kq;
        }
        for (let k = 0; k < n; k++) {
          const pk = A[p * n + k],
            qk = A[q * n + k];
          A[p * n + k] = c * pk - s * qk;
          A[q * n + k] = s * pk + c * qk;
        }
        for (let k = 0; k < n; k++) {
          const kp = V[k * n + p],
            kq = V[k * n + q];
          V[k * n + p] = c * kp - s * kq;
          V[k * n + q] = s * kp + c * kq;
        }
      }
  }
  return { values: Float64Array.from({ length: n }, (_, i) => A[i * n + i]), V };
}

// The largest μ of B x = μ K x (K positive definite and factorised, B symmetric: the mass, or minus the geometric
// stiffness) and their vectors, by subspace iteration (Bathe 2014, chapter 11): a block of vectors is put through
// K⁻¹ B again and again, and the small problem in the block (Rayleigh-Ritz) is solved by Jacobi rotations. The block
// is made orthonormal in K, not in B, so a B of low rank (one lumped mass, one beam in compression) is no trouble:
// vectors the block cannot tell apart are dropped. Only positive μ are wanted, `want` of them; if the block settles
// with fewer (negative ones crowd it: the frame would buckle more readily with its loads reversed), or has not
// settled in 30 steps, it doubles, up to the whole problem, where one step is exact. Buckling starts with a wider
// block than modes do: a frame's columns buckle at loads close together, and close values settle slowly in a
// block that holds only some of them. B is a matrix in rows, or anything of n freedoms that gives its product (`times`).
function lowest(solveK, B, want, block = Math.max(2 * want, want + 8), tol = 1e-9, limit = 400) {
  const n = B.n,
    times = B.times ?? ((x) => multiply(B, x));
  let seed = 12345;
  const random = () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
  const fresh = () => times(Float64Array.from({ length: n }, random));
  let q = Math.min(n, block),
    Y = Array.from({ length: q }, fresh),
    last = null,
    exhausted = false;
  for (let step = 0, since = 1; ; step++, since++) {
    const offered = Y.length;
    let Z = Y.map((y) => solveK(y)),
      BZ = Z.map(times);
    // each vector's size in K (zᵀ K z = zᵀ y): scaled to 1, or dropped if B gave it nothing
    const keep = [];
    Z.forEach((z, i) => {
      let e = 0;
      for (let k = 0; k < n; k++) e += z[k] * Y[i][k];
      if (e > 0 && Number.isFinite(e)) {
        const s = 1 / Math.sqrt(e);
        for (let k = 0; k < n; k++) {
          z[k] *= s;
          BZ[i][k] *= s;
          Y[i][k] *= s;
        }
        keep.push(i);
      }
    });
    Z = keep.map((i) => Z[i]);
    BZ = keep.map((i) => BZ[i]);
    Y = keep.map((i) => Y[i]);
    const m = Z.length;
    if (!m) return { values: [], vectors: [] };
    const Kr = new Float64Array(m * m),
      Br = new Float64Array(m * m);
    for (let i = 0; i < m; i++)
      for (let j = i; j < m; j++) {
        let a = 0,
          b = 0;
        const zi = Z[i],
          yj = Y[j],
          bj = BZ[j];
        for (let k = 0; k < n; k++) {
          a += zi[k] * yj[k];
          b += zi[k] * bj[k];
        }
        Kr[i * m + j] = Kr[j * m + i] = a;
        Br[i * m + j] = Br[j * m + i] = b;
      }
    // an orthonormal basis of the block in K: Kr = V Λ Vᵀ, W = V Λ^-½, leaving out directions the block repeats
    const kr = jacobi(Kr, m),
      top = Math.max(...kr.values),
      cols = [...kr.values.keys()].filter((i) => kr.values[i] > 1e-12 * top),
      r = cols.length;
    const W = new Float64Array(m * r),
      BW = new Float64Array(m * r),
      C = new Float64Array(r * r);
    cols.forEach((c, j) => {
      const s = 1 / Math.sqrt(kr.values[c]);
      for (let i = 0; i < m; i++) W[i * r + j] = kr.V[i * m + c] * s;
    });
    for (let i = 0; i < m; i++)
      for (let j = 0; j < r; j++) {
        let s = 0;
        for (let k = 0; k < m; k++) s += Br[i * m + k] * W[k * r + j];
        BW[i * r + j] = s;
      }
    for (let i = 0; i < r; i++)
      for (let j = 0; j < r; j++) {
        let s = 0;
        for (let k = 0; k < m; k++) s += W[k * r + i] * BW[k * r + j];
        C[i * r + j] = s;
      }
    const ritz = jacobi(C, r),
      by = [...ritz.values.keys()].sort((a, b) => ritz.values[b] - ritz.values[a]);
    // the Ritz vectors (or their B products) from the block: column c = Σ_i S_i (W U)[i][c]
    const mix = (S, count = r) =>
      by.slice(0, count).map((c) => {
        const x = new Float64Array(n);
        for (let i = 0; i < m; i++) {
          let w = 0;
          for (let j = 0; j < r; j++) w += W[i * r + j] * ritz.V[j * r + c];
          if (w) {
            const si = S[i];
            for (let k = 0; k < n; k++) x[k] += w * si[k];
          }
        }
        return x;
      });
    const values = by.map((c) => ritz.values[c]),
      size = Math.max(Math.abs(values[0]), Math.abs(values[r - 1])),
      wanted = values.filter((v) => v > 1e-12 * size).slice(0, want);
    // fresh vectors added nothing new: the block already holds all B can reach
    if (since === 1 && r < offered) exhausted = true;
    const settled = !!last && last.length === wanted.length && wanted.every((v, i) => Math.abs(v - last[i]) <= tol * v);
    if (r >= n || (settled && (wanted.length >= want || exhausted || q >= n)) || step + 1 >= limit)
      return { values: wanted, vectors: mix(Z, wanted.length) };
    last = wanted;
    Y = mix(BZ);
    if ((settled || since >= 30) && q < n) {
      const more = Math.min(n, 2 * q) - q;
      for (let i = 0; i < more; i++) Y.push(fresh());
      q += more;
      since = 0;
      last = null;
    }
  }
}

// ---- the model, read and refused by name ----

function read(model, { shear = true } = {}) {
  if (!model || typeof model !== 'object')
    refuse('input', 'a frame is { nodes, elements, supports, loads }: got ' + said(model), {
      field: 'model',
      got: model,
    });
  onlyKeys(model, MODEL_KEYS, 'a frame');
  const { nodes, elements } = model;
  if (!nodes || typeof nodes !== 'object')
    refuse(
      'input',
      'a frame needs nodes: positions in mm by name, { a: [0, 0, 0], b: [0, 0, 300] }, or a list of positions',
      { field: 'nodes', got: nodes },
    );
  const ids = Array.isArray(nodes) ? nodes.map((_, i) => String(i)) : Object.keys(nodes),
    at = Array.isArray(nodes) ? nodes : Object.values(nodes),
    index = new Map(ids.map((id, i) => [id, i]));
  if (!ids.length)
    refuse(
      'input',
      'a frame needs nodes: positions in mm by name, { a: [0, 0, 0], b: [0, 0, 300] }, or a list of positions',
      { field: 'nodes', got: nodes },
    );
  at.forEach((p, i) => {
    if (!isVec3(p))
      refuse('node', `node ${said(ids[i])} is at ${said(p)}: a node needs a position [x, y, z] in mm`, {
        field: `nodes.${ids[i]}`,
        got: p,
        node: ids[i],
      });
  });
  if (!Array.isArray(elements) || !elements.length)
    refuse('input', 'a frame needs elements: a list of { a, b, section, material }, each between two nodes', {
      field: 'elements',
      got: elements,
    });
  const nodeOf = (name, what) =>
    index.get(String(name)) ??
    refuse(
      'node',
      `${what} names node ${said(name)}, which is not in nodes (there ${ids.length === 1 ? 'is' : 'are'} ` +
        `${ids.slice(0, 12).join(', ')}${ids.length > 12 ? ', ...' : ''})`,
      { field: 'nodes', got: name, node: name },
    );
  const named = (v, table, what, whose) =>
    typeof v === 'string'
      ? (table?.[v] ??
        refuse(
          what,
          `${whose} names ${what} "${v}", which is not in the model's ${what}s` +
            (table
              ? ` (there ${Object.keys(table).length === 1 ? 'is' : 'are'} ${Object.keys(table).join(', ')})`
              : ''),
          { field: `${what}s`, got: v },
        ))
      : v;
  const N = ids.length,
    elementIds = new Map();
  const els = elements.map((e, i) => {
    const id = e?.id ?? i,
      whose = `element ${said(id)}`;
    if (!e || typeof e !== 'object')
      refuse('input', `element ${i} is ${said(e)}: an element is { a, b, section, material }`, {
        field: `elements[${i}]`,
        got: e,
      });
    onlyKeys(e, ELEMENT_KEYS, whose);
    if (elementIds.has(String(id)))
      refuse('input', `two elements are called ${said(id)}: each needs its own id`, {
        field: `elements[${i}].id`,
        got: id,
      });
    elementIds.set(String(id), i);
    const a = nodeOf(e.a, whose),
      b = nodeOf(e.b, whose),
      pa = at[a],
      pb = at[b],
      dx = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]],
      L = Math.hypot(...dx);
    if (a === b || !(L > 1e-9))
      refuse(
        'length',
        `${whose} has no length: it runs from node ${said(e.a)} to node ` +
          `${said(e.b)}${a === b ? '' : ', which are at the same place'}. An element joins two nodes some way apart`,
        { field: `elements[${i}]`, got: [e.a, e.b], element: id },
      );
    const section = named(e.section, model.sections, 'section', whose),
      material = asMaterial(named(e.material, model.materials, 'material', whose));
    if (!section || typeof section !== 'object')
      refuse('section', `${whose} needs a section: { A, Iy, Iz, J } in mm² and mm⁴`, {
        field: `elements[${i}].section`,
        got: section,
        element: id,
      });
    for (const key of ['A', 'Iy', 'Iz', 'J'])
      if (!(section[key] > 0) || !Number.isFinite(section[key]))
        refuse(
          'section',
          `${whose}'s section has ${key} = ${said(section[key])}: it needs ${key} above 0 (A in mm²; Iy, Iz and ` +
            'J in mm⁴)',
          { field: `elements[${i}].section.${key}`, got: section[key], element: id, property: key },
        );
    for (const key of ['Asy', 'Asz', 'cy', 'cz', 'Wy', 'Wz'])
      if (section[key] !== undefined && (!(section[key] > 0) || !Number.isFinite(section[key])))
        refuse('section', `${whose}'s section has ${key} = ${said(section[key])}: leave it out, or give it above 0`, {
          field: `elements[${i}].section.${key}`,
          got: section[key],
          element: id,
          property: key,
        });
    if (!material || typeof material !== 'object')
      refuse('material', `${whose} needs a material: { E, nu or G, density }`, {
        field: `elements[${i}].material`,
        got: material,
        element: id,
      });
    if (!(material.E > 0) || !Number.isFinite(material.E))
      refuse(
        'material',
        `${whose}'s material has E = ${said(material.E)}: it needs a Young's modulus above 0, in MPa`,
        { field: `elements[${i}].material.E`, got: material.E, element: id, property: 'E' },
      );
    if (
      material.G !== undefined
        ? !(material.G > 0 && Number.isFinite(material.G))
        : !(material.nu > -1 && material.nu < 0.5)
    )
      refuse(
        'material',
        `${whose}'s material has G = ${said(material.G)} and nu = ${said(material.nu)}: it needs a shear modulus ` +
          `G above 0 in MPa, or a Poisson's ratio nu between -1 and 0.5`,
        {
          field: `elements[${i}].material.${material.G !== undefined ? 'G' : 'nu'}`,
          got: material.G ?? material.nu,
          element: id,
          property: 'G',
        },
      );
    if (material.density !== undefined && !(material.density >= 0 && Number.isFinite(material.density)))
      refuse(
        'material',
        `${whose}'s material has density = ${said(material.density)}: leave it out (weightless), or give it in ` +
          'g/cm³, 0 or more',
        { field: `elements[${i}].material.density`, got: material.density, element: id, property: 'density' },
      );
    // local axes
    const x = dx.map((c) => c / L);
    if (e.up !== undefined && !isVec3(e.up))
      refuse('axes', `${whose}'s up is ${said(e.up)}: it is a direction [x, y, z] that local z leans towards`, {
        field: `elements[${i}].up`,
        got: e.up,
        element: id,
      });
    if (e.roll !== undefined && !Number.isFinite(e.roll))
      refuse('axes', `${whose}'s roll is ${said(e.roll)}: it is an angle in degrees about the element's own axis`, {
        field: `elements[${i}].roll`,
        got: e.roll,
        element: id,
      });
    const up = e.up ?? (Math.abs(x[2]) > 0.999 ? [1, 0, 0] : [0, 0, 1]),
      along = up[0] * x[0] + up[1] * x[1] + up[2] * x[2];
    let z = [up[0] - along * x[0], up[1] - along * x[1], up[2] - along * x[2]];
    const zl = Math.hypot(...z);
    if (!(zl > 1e-6 * Math.hypot(...up)))
      refuse(
        'axes',
        `${whose}'s up, ${said(Array.from(up))}, runs along the element, so it does not say which way local z ` +
          'points: give a direction across it',
        { field: `elements[${i}].up`, got: e.up ?? up, element: id },
      );
    z = z.map((c) => c / zl);
    let y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    if (e.roll) {
      const c = Math.cos((e.roll * Math.PI) / 180),
        s = Math.sin((e.roll * Math.PI) / 180),
        y0 = y,
        z0 = z;
      y = y0.map((v, k) => c * v + s * z0[k]);
      z = z0.map((v, k) => c * z0[k] - s * y0[k]);
    }
    // how each end is joined
    const springs = new Float64Array(12).fill(Infinity);
    for (const [end, o] of [
      ['a', 3],
      ['b', 9],
    ]) {
      const j = e.ends?.[end] ?? 'rigid',
        each =
          j === 'rigid'
            ? {}
            : j === 'pinned'
              ? { ry: 'free', rz: 'free' }
              : j === 'ball'
                ? { rx: 'free', ry: 'free', rz: 'free' }
                : j;
      if (!each || typeof each !== 'object')
        refuse(
          'join',
          `${whose}'s end ${end} is joined ${said(j)}: 'rigid', 'pinned' (both bending rotations free), 'ball' ` +
            `(all three free), or { rx, ry, rz } each 'rigid', 'free' or a spring in N·mm/rad`,
          { field: `elements[${i}].ends.${end}`, got: j, element: id },
        );
      for (const [key, f] of Object.entries(each)) {
        const d = ['rx', 'ry', 'rz'].indexOf(key);
        if (d < 0)
          refuse(
            'join',
            `${whose}'s end ${end} has "${key}": an end's rotations are rx (twist), ry and rz, about the ` +
              `element's own axes`,
            { field: `elements[${i}].ends.${end}.${key}`, got: f, element: id },
          );
        if (f === 'rigid' || f === Infinity || f === undefined) continue;
        if (f !== 'free' && !(f >= 0))
          refuse(
            'join',
            `${whose}'s end ${end} has ${key} = ${said(f)}: 'rigid', 'free', or a spring's stiffness in ` +
              'N·mm/rad, 0 or more',
            { field: `elements[${i}].ends.${end}.${key}`, got: f, element: id },
          );
        springs[o + d] = f === 'free' ? 0 : f;
      }
    }
    const R = Float64Array.of(...x, ...y, ...z),
      raw = elementMatrices(section, material, L, { shear });
    // free to twist at both ends (a strut on two ball joints): it carries no torque, and its own spin is nobody's
    // business
    if (springs[3] === 0 && springs[9] === 0) {
      springs[3] = springs[9] = Infinity;
      for (const i of [3, 9]) for (const j of [3, 9]) raw.k[i * 12 + j] = raw.m[i * 12 + j] = 0;
    }
    const c = condense(raw, springs);
    if (!c)
      refuse('join', `${whose}'s end joints leave it loose: carry more of its rotations`, {
        field: `elements[${i}].ends`,
        got: e.ends,
        element: id,
      });
    const spins = springs[3] === 0 ? 9 : 3, // (the end it turns with about its own axis: one it is not free to spin at)
      G = shearModulus(material),
      Wy = section.Wy ?? (section.cz ? section.Iy / section.cz : undefined),
      Wz = section.Wz ?? (section.cy ? section.Iz / section.cy : undefined);
    return {
      id,
      of: e.of,
      a,
      b,
      L,
      R,
      raw,
      spins,
      ...c,
      phi: raw.phi,
      EA: material.E * section.A,
      EIy: material.E * section.Iy,
      EIz: material.E * section.Iz,
      GAy: shear && section.Asy ? G * section.Asy : 0,
      GAz: shear && section.Asz ? G * section.Asz : 0,
      A: section.A,
      Wy,
      Wz,
      perLength: (material.density || 0) * 1e-6 * section.A,
      K: toGlobal(c.k, R),
    };
  });
  // supports
  const held = new Uint8Array(6 * N),
    ground = new Float64Array(6 * N),
    supported = [];
  if (model.supports !== undefined && (typeof model.supports !== 'object' || !model.supports))
    refuse(
      'support',
      `supports is ${said(model.supports)}: give each supported node 'fixed', 'pinned' or { x, y, z, rx, ry, rz }`,
      { field: 'supports', got: model.supports },
    );
  for (const [name, s] of Object.entries(model.supports || {})) {
    const n = nodeOf(name, 'a support'),
      each =
        s === 'fixed'
          ? Object.fromEntries(FREEDOMS.map((f) => [f, true]))
          : s === 'pinned'
            ? { x: true, y: true, z: true }
            : s;
    if (!each || typeof each !== 'object')
      refuse(
        'support',
        `node ${said(name)}'s support is ${said(s)}: 'fixed' (all six freedoms), 'pinned' (its three movements), ` +
          'or { x, y, z, rx, ry, rz } each true (held), false, or a spring to ground in N/mm or N·mm/rad',
        { field: `supports.${name}`, got: s, node: name },
      );
    let any = false;
    for (const [key, h] of Object.entries(each)) {
      const d = FREEDOMS.indexOf(key);
      if (d < 0)
        refuse('support', `node ${said(name)}'s support has "${key}": a node's freedoms are ${FREEDOMS.join(', ')}`, {
          field: `supports.${name}.${key}`,
          got: h,
          node: name,
        });
      if (h === true || h === 'fixed' || h === Infinity) {
        held[6 * n + d] = 1;
        any = true;
      } else if (typeof h === 'number' && h > 0) {
        ground[6 * n + d] = h;
        any = true;
      } else if (!(h === false || h === 'free' || h === 0 || h === undefined))
        refuse(
          'support',
          `node ${said(name)}'s support has ${key} = ${said(h)}: true (held), false (free), or a spring to ` +
            'ground of 0 or more',
          { field: `supports.${name}.${key}`, got: h, node: name },
        );
    }
    if (any) supported.push(n);
  }
  if (!supported.length)
    refuse(
      'unheld',
      "nothing is held: give at least one node a support (supports: { a: 'fixed' }), or the frame just moves",
      { field: 'supports', got: model.supports },
    );
  const span = Math.max(...[0, 1, 2].map((c) => Math.max(...at.map((p) => p[c])) - Math.min(...at.map((p) => p[c]))));
  const piecesOf = piecesByName(elements, elementIds);
  // the elements a name stands for: the one of that name, or every piece of the one that was cut
  const elementsOf = (id) => (elementIds.has(id) ? [elementIds.get(id)] : piecesOf.get(id));
  return { ids, at, index, N, els, elementsOf, held, ground, supported, nodeOf, span };
}

// Each element that was cut, by its name, and its pieces' places in the list, from what each piece says it was cut from
// (`cutFrom`). One name stands for one thing: an element still in the frame is not also what others were cut from, or a
// load that names it would lie on a part of what it was meant for
function piecesByName(elements, elementIds) {
  const piecesOf = new Map();
  elements.forEach((e, i) => {
    if (e?.cutFrom === undefined) return;
    const wrong = (why) =>
      refuse('input', `element ${said(e.id ?? i)}'s cutFrom ${why}`, {
        field: `elements[${i}].cutFrom`,
        got: e.cutFrom,
      });
    const isName = (x) => typeof x === 'string' || Number.isFinite(x);
    if (!Array.isArray(e.cutFrom) || !e.cutFrom.every(isName))
      wrong(`is ${said(e.cutFrom)}: a list of the elements it was cut from, by name`);
    for (const from of new Set(e.cutFrom.map(String))) {
      if (elementIds.has(from))
        wrong(`names ${said(from)}, which is still an element: give the piece or that element another name`);
      if (!piecesOf.has(from)) piecesOf.set(from, []);
      piecesOf.get(from).push(i);
    }
  });
  return piecesOf;
}

// The loads of one case: forces on every freedom, and each element's spread load in its own axes
function loadCase(f, { loads = [], gravity, masses = {} }) {
  const { N, els, elementsOf, nodeOf } = f,
    nodal = new Float64Array(6 * N),
    spread = new Float64Array(3 * els.length),
    lumped = new Float64Array(N);
  if (!Array.isArray(loads))
    refuse('load', `loads is ${said(loads)}: a list of { node, force, moment } and { element, spread }`, {
      field: 'loads',
      got: loads,
    });
  if (gravity !== undefined && !isVec3(gravity))
    refuse(
      'load',
      `gravity is ${said(gravity)}: a direction and size [x, y, z] in N/kg (m/s²), [0, 0, -9.81] for down`,
      { field: 'gravity', got: gravity },
    );
  if (!masses || typeof masses !== 'object')
    refuse('mass', `masses is ${said(masses)}: lumped masses in kg by node, { head: 0.4 }`, {
      field: 'masses',
      got: masses,
    });
  for (const [name, kg] of Object.entries(masses)) {
    const n = nodeOf(name, 'a lumped mass');
    if (!(kg >= 0) || !Number.isFinite(kg))
      refuse('mass', `the lumped mass at node ${said(name)} is ${said(kg)}: a mass in kg, 0 or more`, {
        field: `masses.${name}`,
        got: kg,
        node: name,
      });
    lumped[n] += kg;
    if (gravity) for (let c = 0; c < 3; c++) nodal[6 * n + c] += kg * gravity[c];
  }
  loads.forEach((l, i) => {
    if (l && typeof l === 'object')
      onlyKeys(
        l,
        l.node !== undefined
          ? NODE_LOAD_KEYS
          : l.element !== undefined
            ? SPREAD_LOAD_KEYS
            : [...NODE_LOAD_KEYS, ...SPREAD_LOAD_KEYS],
        `load ${i + 1}`,
      );
    if (l && l.node !== undefined) {
      const n = nodeOf(l.node, `load ${i + 1}`);
      for (const [key, o] of [
        ['force', 0],
        ['moment', 3],
      ])
        if (l[key] !== undefined) {
          if (!isVec3(l[key]))
            refuse(
              'load',
              `load ${i + 1}'s ${key} is ${said(l[key])}: [x, y, z] in ${o ? 'N·mm' : 'N'}, in global axes`,
              { field: `loads[${i}].${key}`, got: l[key] },
            );
          for (let c = 0; c < 3; c++) nodal[6 * n + o + c] += l[key][c];
        }
      if (l.force === undefined && l.moment === undefined)
        refuse('load', `load ${i + 1}, at node ${said(l.node)}, has neither a force nor a moment`, {
          field: `loads[${i}]`,
          got: l,
        });
    } else if (l && l.element !== undefined) {
      const named =
        elementsOf(String(l.element)) ??
        refuse('load', `load ${i + 1} names element ${said(l.element)}, which is not in elements`, {
          field: `loads[${i}].element`,
          got: l.element,
        });
      if (!isVec3(l.spread))
        refuse('load', `load ${i + 1}'s spread is ${said(l.spread)}: [x, y, z] in N per mm of the element's length`, {
          field: `loads[${i}].spread`,
          got: l.spread,
        });
      if (l.axes !== undefined && l.axes !== 'global' && l.axes !== 'local')
        refuse('load', `load ${i + 1}'s axes is ${said(l.axes)}: 'global' or 'local' (the element's own)`, {
          field: `loads[${i}].axes`,
          got: l.axes,
        });
      for (const e of named) {
        const w = l.axes === 'local' ? l.spread : toLocal3(els[e].R, l.spread);
        for (let c = 0; c < 3; c++) spread[3 * e + c] += w[c];
      }
    } else
      refuse('load', `load ${i + 1} is ${said(l)}: { node, force, moment } or { element, spread }`, {
        field: `loads[${i}]`,
        got: l,
      });
  });
  if (gravity)
    els.forEach((el, e) => {
      const w = toLocal3(el.R, gravity);
      for (let c = 0; c < 3; c++) spread[3 * e + c] += el.perLength * w[c];
    });
  return { nodal, spread, lumped };
}
// A spread load's forces at the element's (rigid) ends, in its own axes: w L / 2 each, and moments of w L² / 12
function spreadEnds(L, wx, wy, wz) {
  const fb = new Float64Array(12),
    h = L / 2,
    m = (L * L) / 12;
  fb[0] = fb[6] = wx * h;
  fb[1] = fb[7] = wy * h;
  fb[2] = fb[8] = wz * h;
  fb[5] = wy * m;
  fb[11] = -wy * m;
  fb[4] = -wz * m;
  fb[10] = wz * m;
  return fb;
}
const condensedLoad = (el, fb) => {
  if (!el.T) return fb;
  const fc = new Float64Array(12);
  for (let i = 0; i < 12; i++) {
    const v = fb[i];
    if (v) for (let j = 0; j < 12; j++) fc[j] += el.T[i * 12 + j] * v;
  }
  return fc;
};

/**
 * @typedef {object} FramePart loads solved once, to be added up with others (`combine`)
 * @property {FrameLoad[]} [loads] none if left out: nothing is taken from the model
 * @property {Vec3} [gravity] none if left out @property {Record<string, number>} [masses] none if left out
 */
/**
 * @typedef {object} CombinedLoads load cases that are sums of parts, each sum as how many times it takes each part by
 *   name: { weights: 1, push: -1 }
 * @property {(sum: Record<string, number>, o?: { samples?: number }) => StaticResult} statics a sum's statics, from the
 *   parts' solves added up: every figure is linear in the loads but the stress, which is read from the added forces.
 *   Each figure is worked out when it is first read
 * @property {(sums: Record<string, number>[], o?: { from?: number }) => null | { at: number, factors: number[],
 *   modes: BucklingMode[], tipped?: { node: string, freedom: string }[], rests?: { node: string, freedom: string }[],
 *   tipping?: number[], resting?: number[], solves: number, tests: number }} soonest the sum that buckles the frame soonest (`at`, its
 *   place in the list; the first of those that come to the same), and its first factor, what buckling() gives for its
 *   loads; null where no sum squeezes anything. tipping: where a sum tips the frame over (a factor of 0), the places of
 *   all that do, one for each way they squeeze it. resting: where a sum's loads alone hold the frame up one way, as it
 *   hangs from its pins, the places of all that do (one for each way they squeeze it): the true factor of each may be
 *   lower than its own solve gives (`rests`), so it may be under the soonest given here. solves: how many sums were
 *   solved for their factor; tests: how many tests of many at once showed that the rest come to no less. from: the sum
 *   to try first (0), a good guess saving work
 * @property {(sums: Record<string, number>[], limit: number, o?: { most?: number }) => { found: { at: number,
 *   factor: number }[], tipping: number[], whole: boolean, solves: number, tests: number }} under every sum that buckles
 *   the frame at a factor under `limit`, in the order of the list, one for each way they squeeze it: its place and its
 *   factor. tipping: those that tip it over, which are not among `found`. most: stop after so many solves (no bound),
 *   `whole` then false: some that were not looked at may be under it too
 */
/**
 * A frame, read, checked and factorised once, ready for its solves. What is wrong with the model is said here, by
 * name, before any solve: each refusal is an Error with a `code` ("fea.frame." then node, length, section, material,
 * axes, join, support, load, mass, input, unheld or mechanism; buckling adds compression, and sizing fit). A key the
 * model, an element, a load, these options or a solve's options do not have is refused as input, with the nearest
 * key it has: `load` for `loads` would otherwise leave the frame unloaded, and read as perfectly stiff.
 * @param {FrameModel} model
 * @param {{ shear?: boolean }} [o] shear: false ignores the sections' shear areas (Euler-Bernoulli beams)
 * @returns {{
 *   statics: (o?: { loads?: FrameLoad[], gravity?: Vec3, masses?: Record<string, number>, samples?: number }) =>
 *   StaticResult,
 *   buckling: (o?: { count?: number, loads?: FrameLoad[], gravity?: Vec3, masses?: Record<string, number> }) => {
 *   factors: number[], modes: BucklingMode[], statics: StaticResult, tipped?: { node: string, freedom: string }[],
 *   rests?: { node: string, freedom: string }[] },
 *   modes: (o?: { count?: number, masses?: Record<string, number> }) => { frequencies: number[], modes: VibrationMode[]
 *   },
 *   combine: (parts: Record<string, FramePart>) => CombinedLoads,
 *   freedoms: number, nodes: string[], loose: { node: string, freedom: string }[], mechanisms:
 *   { node: string, freedom: string, shape: Record<string, Six> }[] }}
 *   statics, buckling and modes use the model's own loads, gravity and masses unless given others (another load case on
 *   the same factorisation). samples: stations along each element (11). count: how many modes (1 for buckling, 6 for
 *   vibration; fewer come back if the frame has fewer). combine: loads in parts, each solved once, for the many load
 *   cases that are sums of them. freedoms: how many unknowns were solved for. loose: the
 *   freedoms held where nothing resists them (the model's loose: 'hold'), by node; none otherwise. The statics stand
 *   with them held, as the loads do no work there. mechanisms: for each held freedom, the way the frame moves there
 *   with nothing resisting, as each node's six (its largest movement 1, or its largest turn 1 where nothing moves): a
 *   frame in one plane on pinned feet leans over out of it, a strut pinned at both ends spins. The modes count them
 *   free: each way that moves mass unresisted is a mode of 0 Hz (marked free), and the rest are the frame's own,
 *   whatever freedom was held. Buckling where the loads lean the frame that way (its squeezed members turning with it)
 *   gives a factor of 0, the frame tipping over before anything buckles, with the ways named as `tipped`; where the
 *   loads pull it back (a frame hanging from its pins), the factors are of the frame held there, so at most the true
 *   ones, and the ways are named as `rests`; where the loads leave it alone (a strut spinning on its axis), the factors
 *   are exact.
 */
export function frame(model, o = {}) {
  const f = read(model, options(o, FRAME_OPTIONS, 'frame()')),
    { ids, N, els, held, ground } = f;
  // free freedoms, numbered node by node in an order that keeps the matrix's rows short
  const free = new Int32Array(6 * N).fill(-1),
    back = [];
  for (const n of ordering(
    N,
    els.map((e) => [e.a, e.b]),
  ))
    for (let d = 0; d < 6; d++)
      if (!held[6 * n + d]) {
        free[6 * n + d] = back.length;
        back.push(6 * n + d);
      }
  const n = back.length,
    first = Int32Array.from({ length: n }, (_, i) => i);
  for (const el of els) {
    el.dofs = Int32Array.from({ length: 12 }, (_, i) => free[6 * (i < 6 ? el.a : el.b) + (i % 6)]);
    let lo = n;
    for (const d of el.dofs) if (d >= 0 && d < lo) lo = d;
    for (const d of el.dofs) if (d >= 0 && lo < first[d]) first[d] = lo;
  }
  const assemble = (matrix, scale) => {
    const P = profile(first),
      { start, v } = P;
    els.forEach((el, e) => {
      const s = scale ? scale[e] : 1,
        G = matrix(el),
        dofs = el.dofs;
      if (s)
        for (let i = 0; i < 12; i++) {
          const di = dofs[i];
          if (di >= 0)
            for (let j = 0; j < 12; j++) {
              const dj = dofs[j];
              if (dj >= 0 && dj <= di) v[start[di] + dj - first[di]] += s * G[i * 12 + j];
            }
        }
    });
    return P;
  };
  const diagonal = (P, i) => P.start[i] + i - P.first[i];
  const K = assemble((el) => el.K);
  for (let i = 0; i < n; i++) K.v[diagonal(K, i)] += ground[back[i]];
  // A rotation of a node that no element end there carries (every end at it pinned that way) leaves the matrix
  // singular though nothing is wrong with the frame: nothing turns the node, and nothing depends on it. Such a
  // rotation is held still (and reported as 0); a moment put on it is refused, as nothing would carry it.
  const idle = [],
    turn = new Float64Array(9 * N),
    stiff = new Float64Array(N);
  for (const el of els)
    for (const [p, o] of [
      [el.a, 3],
      [el.b, 9],
    ])
      for (let i = 0; i < 3; i++) {
        stiff[p] = Math.max(stiff[p], el.raw.k[(o + i) * 13]);
        for (let j = 0; j < 3; j++) turn[9 * p + 3 * i + j] += el.K[(o + i) * 12 + o + j];
      }
  for (let p = 0; p < N; p++) {
    const fr = [3, 4, 5].filter((d) => !held[6 * p + d]),
      m = fr.length;
    if (!m || !(stiff[p] > 0)) continue;
    const S = Float64Array.from({ length: m * m }, (_, q) => {
        const i = Math.floor(q / m),
          j = q % m;
        return turn[9 * p + 3 * (fr[i] - 3) + fr[j] - 3] + (i === j ? ground[6 * p + fr[i]] : 0);
      }),
      { values, V } = jacobi(S, m);
    for (let c = 0; c < m; c++)
      if (values[c] < 1e-9 * stiff[p]) {
        const v = [0, 0, 0];
        fr.forEach((d, i) => {
          v[d - 3] = V[i * m + c];
        });
        idle.push({ node: p, v });
        for (const di of fr)
          for (const dj of fr) {
            const a = free[6 * p + di],
              b = free[6 * p + dj];
            if (b <= a) K.v[K.start[a] + b - first[a]] += stiff[p] * v[di - 3] * v[dj - 3];
          }
      }
  }
  const factor = n ? heldWhereLoose(K) : { solve: () => new Float64Array(0), loose: [] };
  if (model.loose !== undefined && model.loose !== 'refuse' && model.loose !== 'hold')
    refuse(
      'input',
      `loose is ${said(model.loose)}: 'refuse' (a mechanism refuses the model) or 'hold' (each freedom nothing ` +
        'resists is held, while the loads do not move it)',
      { field: 'loose', got: model.loose },
    );
  const loose = factor.loose.map((i) => ({ node: ids[Math.floor(back[i] / 6)], freedom: FREEDOMS[back[i] % 6] }));
  const listOf = (ls) => {
    const by = new Map();
    for (const l of ls) by.set(l.node, [...(by.get(l.node) || []), l.freedom]);
    return `${[...by]
      .slice(0, 8)
      .map(([node, fr]) => `node ${said(node)} (${fr.join(', ')})`)
      .join('; ')}${by.size > 8 ? `, and ${by.size - 8} more nodes` : ''}`;
  };
  if (loose.length && model.loose !== 'hold')
    refuse(
      'mechanism',
      `the frame is a mechanism: it can still move with nothing resisting, at ${listOf(loose)}. Hold those ` +
        'freedoms with a support, or join the elements there more stiffly (a pinned end frees its bending ' +
        `rotations and still carries twist, so a strut pinned at both ends can spin: make one end 'ball')`,
      { field: 'supports', got: model.supports, loose },
    );
  // Each loose freedom i was held by a pivot many orders stiffer than the frame, which is K + D eᵢ eᵢᵀ; then
  // (K + D eᵢ eᵢᵀ)⁻¹ eᵢ is the way the frame moves unresisted (K's null vector v, over D vᵢ). Scaled so it moves
  // 1 mm at most (or turns 1 / span where nothing moves), a load p does p · v of work moving it: none, and the hold
  // carries nothing, so the solve stands as the frame's own.
  const span0 = f.span || 1;
  const ways = factor.loose.map((i, k) => {
    const e = new Float64Array(n);
    e[i] = 1;
    const v = factor.solve(e);
    let most = 0,
      turn = 0;
    for (let q = 0; q < n; q++) {
      const a = Math.abs(v[q]);
      if (back[q] % 6 < 3) most = Math.max(most, a);
      else turn = Math.max(turn, a);
    }
    const s = most > 1e-9 * turn * span0 ? 1 / most : 1 / (turn * span0);
    for (let q = 0; q < n; q++) v[q] *= s;
    return { ...loose[k], v, pivot: i };
  });
  // the loads (as the free freedoms' forces) that move the frame where it is held only by the hold: refused by name
  const driven = (p) => {
    let size = 0;
    for (let q = 0; q < n; q++) size += Math.abs(p[q]) * (back[q] % 6 < 3 ? 1 : 1 / span0);
    return ways.filter((w) => {
      let work = 0;
      for (let q = 0; q < n; q++) work += p[q] * w.v[q];
      return Math.abs(work) > 1e-6 * size;
    });
  };
  const refuseDriven = (p) => {
    const d = driven(p);
    if (d.length)
      refuse(
        'mechanism',
        `the loads move the frame where nothing holds it, at ${listOf(d)}: it would move with nothing resisting. ` +
          'Hold those freedoms with a support, or join the elements there more stiffly',
        { field: 'loads', got: undefined, loose: d.map(({ node, freedom }) => ({ node, freedom })), driven: true },
      );
  };
  const shapeOf = (x) => {
    // a vector over the free freedoms as each node's six: its largest movement 1, and that one positive
    const u = new Float64Array(6 * N);
    for (let i = 0; i < n; i++) u[back[i]] = x[i];
    let most = 0,
      lead = 0;
    for (let p = 0; p < N; p++) most = Math.max(most, Math.hypot(u[6 * p], u[6 * p + 1], u[6 * p + 2]));
    const moves = most > 0; // (a shape that only turns, such as a shaft's twist, is scaled by its largest rotation)
    for (let i = 0; i < 6 * N; i++)
      if ((!moves || i % 6 < 3) && Math.abs(u[i]) > Math.abs(lead) * (1 + 1e-9)) lead = u[i];
    const scale = (lead < 0 ? -1 : 1) / ((moves ? most : Math.abs(lead)) || 1);
    return Object.fromEntries(
      ids.map((id, p) => [id, /** @type {Six} */ (Array.from(u.subarray(6 * p, 6 * p + 6), (v) => v * scale))]),
    );
  };
  const caseOf = (c = {}) => ({
    loads: c.loads ?? model.loads,
    gravity: c.gravity ?? model.gravity,
    masses: c.masses ?? model.masses,
  });

  // each solve refuses an option it does not know (statics({ load }) would solve the model's own loads instead)
  const statics = (c) => solveStatics(options(c, STATICS_OPTIONS, 'statics'));
  const buckling = (c) => solveBuckling(options(c, BUCKLING_OPTIONS, 'buckling'));
  const modes = (c) => solveModes(options(c, MODES_OPTIONS, 'modes'));

  const samplesOf = (c) => {
    const samples = c.samples ?? 11;
    if (!(Number.isInteger(samples) && samples >= 2))
      refuse('input', `samples is ${said(samples)}: a whole number of stations along each element, 2 or more`, {
        field: 'samples',
        got: samples,
      });
    return samples;
  };

  // The statics in three steps. `solved` gives every figure that is linear in the loads (the movements, the end forces,
  // what the supports give), so that the solves of several parts can be added up (combine); `refuseUnheld` refuses what
  // nothing holds, and `readStatics` reads the results, both of one solve or of a sum
  const solveStatics = (c) => {
    const samples = samplesOf(c);
    return readStatics(refuseUnheld(solved(caseOf(c))), samples);
  };

  function refuseUnheld(r) {
    const u = r.u;
    for (const { node, v } of idle) {
      const nodal = r.nodal;
      const m = [nodal[6 * node + 3], nodal[6 * node + 4], nodal[6 * node + 5]];
      if (Math.abs(m[0] * v[0] + m[1] * v[1] + m[2] * v[2]) > 1e-9 * Math.hypot(...m))
        refuse(
          'load',
          `a moment is put on node ${said(ids[node])} about a direction no element there carries (every end at ` +
            'it is pinned that way): join an end to it rigidly or through a spring, or hold that rotation with a ' +
            'support',
          { field: 'loads', got: undefined, node: ids[node] },
        );
    }
    if (ways.length) refuseDriven(r.pf);
    let most = 0;
    for (let q = 0; q < N; q++) most = Math.max(most, Math.hypot(u[6 * q], u[6 * q + 1], u[6 * q + 2]));
    if (!r.finite || most > 1e6 * (f.span || 1))
      refuse(
        'mechanism',
        'the frame is barely held: under this load it moves many times its own size. Add supports, or join its ' +
          'elements more stiffly',
        { field: 'supports', got: undefined, loose: [] },
      );
    return r;
  }

  const solved = (c) => solvedUnder(loadCase(f, c));
  function solvedUnder({ nodal, spread }) {
    const p = Float64Array.from(nodal);
    const ends = els.map((el, e) => {
      const fb = spreadEnds(el.L, spread[3 * e], spread[3 * e + 1], spread[3 * e + 2]),
        fc = condensedLoad(el, fb);
      for (let q = 0; q < 4; q++) {
        const g = toGlobal3(el.R, fc, 3 * q),
          at = 6 * (q < 2 ? el.a : el.b) + 3 * (q % 2);
        for (let k = 0; k < 3; k++) p[at + k] += g[k];
      }
      return { fb, fc };
    });
    const pf = Float64Array.from(back, (d) => p[d]);
    const x = factor.solve(pf),
      u = new Float64Array(6 * N),
      residual = Float64Array.from(nodal, (v) => -v);
    for (let i = 0; i < n; i++) u[back[i]] = x[i];
    for (const { node, v } of idle) {
      const o = 6 * node + 3,
        along = u[o] * v[0] + u[o + 1] * v[1] + u[o + 2] * v[2];
      for (let c = 0; c < 3; c++) u[o + c] = held[o + c] || Math.abs(v[c]) === 1 ? 0 : u[o + c] - along * v[c];
    }
    // each element's end forces, and its beam's own end freedoms (behind any springs), in its own axes
    const force = new Float64Array(12 * els.length),
      beam = new Float64Array(12 * els.length);
    els.forEach((el, e) => {
      const { R } = el,
        { fb, fc } = ends[e],
        d = new Float64Array(12),
        F = force.subarray(12 * e, 12 * e + 12);
      for (let q = 0; q < 4; q++) d.set(toLocal3(R, u, 6 * (q < 2 ? el.a : el.b) + 3 * (q % 2)), 3 * q);
      for (let i = 0; i < 12; i++) {
        let s = -fc[i];
        for (let j = 0; j < 12; j++) s += el.k[i * 12 + j] * d[j];
        F[i] = s;
      }
      for (let q = 0; q < 4; q++) {
        const g = toGlobal3(R, F, 3 * q),
          at = 6 * (q < 2 ? el.a : el.b) + 3 * (q % 2);
        for (let k = 0; k < 3; k++) residual[at + k] += g[k];
      }
      // the beam's own end freedoms, behind any springs: d_beam = T d + H f_s
      let db = d;
      if (el.T) {
        db = new Float64Array(12);
        for (let i = 0; i < 12; i++) {
          let s = 0;
          for (let j = 0; j < 12; j++) s += el.T[i * 12 + j] * d[j];
          db[i] = s;
        }
        el.s.forEach((sp, a) => {
          el.s.forEach((sq, b) => {
            db[sp] += el.H[a * el.s.length + b] * fb[sq];
          });
        });
      }
      beam.set(db, 12 * e);
    });
    return { nodal, spread, pf, finite: x.every(Number.isFinite), u, residual, force, beam };
  }

  // One element's results, from its end forces, its beam's end freedoms and its spread load, in pieces: a solve reads
  // them all, a sum of parts each when it is asked for (readWhenAsked)
  const value = (c, s) => c[0] + s * (c[1] + s * c[2]);
  const insideOf = (L) => (s) => s > 1e-9 * L && s < L * (1 - 1e-9);
  // N, V and M as polynomials in x, from the forces on end a and the spread load between
  function polynomials({ spread, force }, e) {
    const w = spread.subarray(3 * e, 3 * e + 3),
      F = force.subarray(12 * e, 12 * e + 6);
    return {
      N: [-F[0], -w[0], 0],
      Vy: [-F[1], -w[1], 0],
      Vz: [-F[2], -w[2], 0],
      T: [-F[3], 0, 0],
      My: [-F[4], -F[2], -w[2] / 2],
      Mz: [-F[5], F[1], w[1] / 2],
    };
  }
  // where each bending moment peaks between the ends
  const momentPeaks = (poly, L) =>
    [poly.My, poly.Mz]
      .filter((c) => c[2] !== 0)
      .map((c) => -c[1] / (2 * c[2]))
      .filter(insideOf(L));
  const shapesAt = (el, s) => el.phi.map((phi) => shape(s / el.L, el.L, phi).N);
  // the stations along an element, evenly spaced and where a moment peaks, each with its shape functions (those of the
  // even ones are the same in every solve, so they are kept)
  function stationsOf(el, poly, samples) {
    if (el.even?.length !== samples)
      el.even = Array.from({ length: samples }, (_, i) => {
        const x = (el.L * i) / (samples - 1);
        return { x, by: shapesAt(el, x) };
      });
    const more = momentPeaks(poly, el.L);
    return more.length
      ? [...el.even, ...more.map((x) => ({ x, by: shapesAt(el, x) }))].sort((a, b) => a.x - b.x)
      : el.even;
  }
  // how the element moves at a station, in global axes
  function movementAt({ spread, beam }, el, e, { x: s, by: [ny, nz] }) {
    const { L, R } = el,
      w = spread.subarray(3 * e, 3 * e + 3),
      db = beam.subarray(12 * e, 12 * e + 12),
      xi = s / L,
      bend = (s * s * (L - s) * (L - s)) / 24,
      sh = (s * (L - s)) / 2;
    const local = [
      (1 - xi) * db[0] + xi * db[6] + (w[0] * sh) / el.EA,
      ny[0] * db[1] +
        ny[1] * db[5] +
        ny[2] * db[7] +
        ny[3] * db[11] +
        (w[1] * bend) / el.EIz +
        (el.GAy ? (w[1] * sh) / el.GAy : 0),
      nz[0] * db[2] -
        nz[1] * db[4] +
        nz[2] * db[8] -
        nz[3] * db[10] +
        (w[2] * bend) / el.EIy +
        (el.GAz ? (w[2] * sh) / el.GAz : 0),
    ];
    return /** @type {Vec3} */ (toGlobal3(R, local));
  }
  // The largest stress along the element. |N|/A + |My|/Wy + |Mz|/Wz is a quadratic wherever no term changes sign: its
  // peak is at an end, where a moment peaks (both among `stations`), or where one of the signed sums is level
  function stressOf(el, poly, stations) {
    const terms = [
        [poly.N, 1 / el.A],
        [poly.My, 1 / el.Wy],
        [poly.Mz, 1 / el.Wz],
      ],
      at = (s) => terms.reduce((sum, [c, k]) => sum + Math.abs(value(c, s)) * k, 0),
      inside = insideOf(el.L),
      tries = [...stations];
    for (const sy of [1, -1])
      for (const sz of [1, -1]) {
        const c1 = poly.N[1] / el.A + (sy * poly.My[1]) / el.Wy + (sz * poly.Mz[1]) / el.Wz,
          c2 = (sy * poly.My[2]) / el.Wy + (sz * poly.Mz[2]) / el.Wz;
        if (c2 !== 0 && inside(-c1 / (2 * c2))) tries.push(-c1 / (2 * c2));
      }
    let best = 0,
      bending = 0;
    for (const s of tries) {
      if (at(s) > at(best)) best = s;
      bending = Math.max(bending, Math.abs(value(poly.My, s)) / el.Wy + Math.abs(value(poly.Mz, s)) / el.Wz);
    }
    return { peak: at(best), bending, axial: value(poly.N, best) / el.A, x: best };
  }
  const axesOf = ({ R }) => /** @type {[Vec3, Vec3, Vec3]} */ ([0, 3, 6].map((o) => Array.from(R.subarray(o, o + 3))));
  const endsOf = ({ force }, e) => ({
    a: /** @type {Six} */ (Array.from(force.subarray(12 * e, 12 * e + 6))),
    b: /** @type {Six} */ (Array.from(force.subarray(12 * e + 6, 12 * e + 12))),
  });

  function readElement(r, samples, el, e) {
    const poly = polynomials(r, e),
      stations = stationsOf(el, poly, samples),
      xs = stations.map((q) => q.x),
      along = { x: xs, N: [], Vy: [], Vz: [], T: [], My: [], Mz: [], d: [] },
      peak = {};
    for (const key of ['N', 'Vy', 'Vz', 'T', 'My', 'Mz']) {
      along[key] = xs.map((s) => value(poly[key], s));
      let b = 0;
      along[key].forEach((v, i) => {
        if (Math.abs(v) > Math.abs(along[key][b])) b = i;
      });
      peak[key] = { value: along[key][b], x: xs[b] };
    }
    along.d = stations.map((q) => movementAt(r, el, e, q));
    return {
      id: el.id,
      ...(el.of !== undefined ? { of: el.of } : {}),
      length: el.L,
      axes: axesOf(el),
      ends: endsOf(r, e),
      along,
      peak: /** @type {ElementResult['peak']} */ (peak),
      axial: value(poly.N, el.L / 2),
      ...(el.Wy && el.Wz ? { stress: stressOf(el, poly, xs) } : {}),
    };
  }

  // The same figures, each worked out only when it is asked for: a frame is judged under many sums, and few of what
  // each gives are read
  function readWhenAsked(r, samples, el, e) {
    let all = null,
      poly = null,
      along = null;
    const whole = () => (all ??= readElement(r, samples, el, e)),
      polys = () => (poly ??= polynomials(r, e));
    const alongOf = () => {
      const stations = stationsOf(el, polys(), samples);
      return {
        x: stations.map((q) => q.x),
        d: stations.map((q) => movementAt(r, el, e, q)),
        get N() {
          return whole().along.N;
        },
        get Vy() {
          return whole().along.Vy;
        },
        get Vz() {
          return whole().along.Vz;
        },
        get T() {
          return whole().along.T;
        },
        get My() {
          return whole().along.My;
        },
        get Mz() {
          return whole().along.Mz;
        },
      };
    };
    return {
      id: el.id,
      ...(el.of !== undefined ? { of: el.of } : {}),
      length: el.L,
      axial: axialAt(r, el, e),
      get axes() {
        return axesOf(el);
      },
      get ends() {
        return endsOf(r, e);
      },
      get along() {
        return (along ??= alongOf());
      },
      get peak() {
        return whole().peak;
      },
      // (stressOf tries every point between the ends where the stress peaks, so the ends and the moments' peaks are
      // stations enough; where the axial force varies too, bending alone peaks elsewhere, and every station is read)
      get stress() {
        if (!el.Wy || !el.Wz) return undefined;
        const p = polys(),
          sloped = p.N[1] !== 0 && (p.My[2] !== 0 || p.Mz[2] !== 0);
        return stressOf(el, p, sloped ? alongOf().x : [0, ...momentPeaks(p, el.L), el.L]);
      },
    };
  }

  const six = (v, q) => /** @type {Six} */ (Array.from(v.subarray(6 * q, 6 * q + 6)));
  const displacementsOf = ({ u }) => Object.fromEntries(ids.map((id, q) => [id, six(u, q)]));
  const reactionsOf = ({ residual }) =>
    Object.fromEntries(
      f.supported.map((q) => [ids[q], six(residual, q).map((v, d) => (held[6 * q + d] || ground[6 * q + d] ? v : 0))]),
    );
  function deflectionOf({ u }) {
    let most = 0,
      mostAt = 0;
    for (let q = 0; q < N; q++) {
      const d = Math.hypot(u[6 * q], u[6 * q + 1], u[6 * q + 2]);
      if (d > most) {
        most = d;
        mostAt = q;
      }
    }
    return { most, node: ids[mostAt] };
  }
  const readStatics = (r, samples) => ({
    displacements: displacementsOf(r),
    reactions: reactionsOf(r),
    elements: els.map((el, e) => readElement(r, samples, el, e)),
    deflection: deflectionOf(r),
  });
  function readSum(r, samples) {
    let moved = null;
    return {
      get displacements() {
        return (moved ??= displacementsOf(r));
      },
      get reactions() {
        return reactionsOf(r);
      },
      elements: els.map((el, e) => readWhenAsked(r, samples, el, e)),
      get deflection() {
        return deflectionOf(r);
      },
    };
  }

  // each element's mean axial force in a solve or a sum, and minus the geometric stiffness it gives
  const axialAt = ({ force, spread }, el, e) => -force[12 * e] - (el.L / 2) * spread[3 * e],
    axialOf = (r) => Float64Array.from(els, (el, e) => axialAt(r, el, e)),
    // (and its two mean shears, along its y and z)
    shearsOf = ({ force, spread }) =>
      els.map((el, e) => [1, 2].map((c) => -force[12 * e + c] - (el.L / 2) * spread[3 * e + c]));
  const squeezes = (axial) => {
    const size = axial.reduce((t, a) => Math.max(t, Math.abs(a)), 0);
    return axial.some((a) => a < -1e-9 * Math.max(size, 1e-300));
  };
  const geometric = (el) => (el.Kg ??= toGlobal(el.kg, el.R));
  const leaning = (axial) =>
    assemble(
      geometric,
      axial.map((a) => -a),
    );
  // Where the frame is held only by the hold (loose: 'hold'), K v = 0 along every way v it moves unresisted, and along
  // every sum of them. What the loads do to those ways decides the factor, B = −Kg being what they take from the
  // stiffness:
  // - Where they lean on one (vᵀ B v > 0, as a frame on pinned feet with its posts squeezed leans over), K − λ B loses
  //   its positive definiteness at any λ above 0: the frame tips over under any share of its loads, before anything
  //   buckles, and the factor is 0. So too where vᵀ B v = 0 and B v is not. Two ways that the loads each hold up by
  //   itself can lean over together, so the ways are judged as a space, by the largest value of the small matrix Vᵀ B V.
  // - Where they leave one alone (B v = 0, a strut spinning on its axis) it changes no factor: each shape has one copy
  //   with the held freedom at 0, of the same energies, so the hold is exact.
  // - Where they hold them up (Vᵀ B V < 0, a frame hanging from its pins), the frame gives along the ways as it buckles:
  //   a shape z with the held freedoms at 0 takes with it the sum V c of them that costs least, c = −(Vᵀ B V)⁻¹ Vᵀ B z.
  //   Put back in, that is the frame held at those freedoms, and B with −B V (Vᵀ B V)⁻¹ Vᵀ B added to it. That is never
  //   below 0: the frame held there buckles no sooner than the frame that hangs. The factors found so are the hanging
  //   frame's own, which those of the frame on ever weaker springs there tend to. Those ways are named as `rests`.
  // B is of the axial forces alone, and so are the factors of any frame (README, Limits). Along a way the frame moves
  // unresisted the whole is known, as every element moves as a stiff body there: one that turns by ω under the force f it
  // carries (its shear too) and has d from end to end is held up by f·d ω·ω − f·ω ω·d. Where that tells that the frame
  // tips, it does; where it holds the frame up by less than its axial forces tell, the factor is found with it
  // (swungBy), and the lower of the two is given.
  const summed = (vectors, times) => {
    const y = new Float64Array(n);
    vectors.forEach((v, k) => {
      if (times[k]) for (let q = 0; q < n; q++) y[q] += times[k] * v[q];
    });
    return y;
  };
  const square = (m, of) => Float64Array.from({ length: m * m }, (_, k) => of((k / m) | 0, k % m)),
    // aᵀ A b, for a small square matrix A
    across = (A, a, b) => a.reduce((t, x, j) => t + x * b.reduce((u, y, k) => u + A[j * b.length + k] * y, 0), 0);
  // The ways as a space, worked out once. Movements and turns are weighed together by the lengths of the elements they
  // are ends of, so that no figure here has a unit: `base` spans the ways, each 1 long and square to the others in those
  // weights, and `as` is each way in it. Of each element, for a force of 1 in it: `gives`, what its geometric stiffness
  // gives of each, and `shears`, what its two shears take along each pair (B is the elements' sum, and a frame is asked
  // about its ways under many load cases)
  let space = null;
  function spaceOf() {
    const m = ways.length,
      weight = new Float64Array(n);
    for (const el of els)
      el.dofs.forEach((d, i) => {
        if (d >= 0) weight[d] += i % 6 < 3 ? 1 / el.L : el.L;
      });
    for (let q = 0; q < n; q++) weight[q] ||= 1;
    const weighed = (a, b) => a.reduce((t, x, q) => t + x * b[q] * weight[q], 0),
      unit = ways.map(({ v }) => {
        const size = Math.sqrt(weighed(v, v));
        return v.map((x) => x / size);
      }),
      { values, V } = jacobi(
        square(m, (i, j) => weighed(unit[i], unit[j])),
        m,
      ),
      root = values.map(Math.sqrt),
      base = unit.map((_, j) =>
        summed(
          unit,
          unit.map((u, k) => V[k * m + j] / root[j]),
        ),
      );
    return {
      m,
      weight,
      base,
      as: unit.map((_, k) => Array.from(root, (r, j) => r * V[k * m + j])),
      // (an element's turn about its own x, y and z, and what each of its two shears takes along a pair of ways)
      ofEach: els.map((el) => {
        const G = geometric(el),
          own = base.map((v) => Float64Array.from(el.dofs, (d) => (d < 0 ? 0 : v[d]))),
          turned = own.map((u) => {
            const at = (i) => toLocal3(el.R, u.subarray(i, i + 3)),
              [from, to] = [at(0), at(6)];
            return [at(el.spins)[0], (from[2] - to[2]) / el.L, (to[1] - from[1]) / el.L];
          }),
          shear = (c) => square(m, (i, j) => (el.L / 2) * (turned[i][0] * turned[j][c] + turned[j][0] * turned[i][c]));
        return {
          gives: own.map((u) =>
            Float64Array.from(el.dofs, (d, i) => (d < 0 ? 0 : u.reduce((t, x, j) => t + G[12 * i + j] * x, 0))),
          ),
          turned,
          shears: [shear(1), shear(2)],
        };
      }),
    };
  }
  // What a case's loads do to the ways, from its axial forces and its shears (`null` for several cases at once, which
  // have none of their own): { tipped: the freedoms where the frame tips over, over: the way it goes at each, rests: the
  // freedoms its loads hold up, pulled: for those, the vectors p whose p pᵀ add up to what B is given (above), swung: for
  // each, the way that goes with it, as many times as pᵀ z, turns: how the elements turn in each of those, where the whole
  // force holds them up by less than the axial forces tell }
  const LEFT = { tipped: [], over: [], rests: [], pulled: [], swung: [], turns: null };
  function leanedOn(axial, sheared) {
    if (!ways.length) return LEFT;
    const { m, weight, base, as, ofEach } = (space ??= spaceOf()),
      most = axial.reduce((t, a) => Math.max(t, Math.abs(a)), 0) || 1,
      Bv = base.map((_, j) => {
        const y = new Float64Array(n);
        els.forEach((el, e) => {
          const g = ofEach[e].gives[j];
          if (axial[e]) for (let i = 0; i < 12; i++) if (el.dofs[i] >= 0) y[el.dofs[i]] -= axial[e] * g[i];
        });
        return y;
      }),
      // (how much of B is felt along the ways, squared, and what they take of it, both for a largest force of 1)
      felt = square(m, (j, k) => Bv[j].reduce((t, x, q) => t + (x * Bv[k][q]) / weight[q], 0) / most ** 2),
      half = square(m, (j, k) => inner(base[j], Bv[k]) / most),
      taken = square(m, (j, k) => (half[j * m + k] + half[k * m + j]) / 2),
      feels = as.map((a) => across(felt, a, a) > ALONE ** 2),
      over = ways.filter((_, k) => feels[k] && across(taken, as[k], as[k]) > -TIPS);
    if (over.length) return { ...LEFT, tipped: over.map(nameOf), over: over.map(({ v }) => v) };
    // the directions of the part of the space that feels the loads, and what each takes
    const whole = (A, by = null) => {
        const r = by ? by.length : m,
          { values, V } = jacobi(by ? square(r, (a, b) => across(A, by[a], by[b])) : A.slice(), r);
        return Array.from(values, (value, c) => ({
          value,
          by: Array.from({ length: m }, (_, j) =>
            by ? by.reduce((t, x, k) => t + x[j] * V[k * r + c], 0) : V[j * m + c],
          ),
        })).sort((a, b) => b.value - a.value);
      },
      part = whole(felt).filter((d) => d.value > ALONE ** 2),
      held = part.length
        ? whole(
            taken,
            part.map((d) => d.by),
          )
        : [],
      // what they take with the shears too
      all =
        sheared && taken.map((t, k) => t + els.reduce((s, _, e) => s + ofShears(sheared[e], ofEach[e], k), 0) / most),
      full = all ? whole(all) : [],
      tips = [held[0]?.value > -TIPS && held[0], full[0]?.value > TIPS_WHOLE && full[0]].find(Boolean);
    if (tips) {
      // (named by the ways it is made of: those that move most in it)
      const shares = as.map((a) => Math.abs(a.reduce((s, x, j) => s + x * tips.by[j], 0))),
        top = Math.max(...shares);
      return {
        ...LEFT,
        tipped: ways.filter((_, k) => shares[k] > 0.1 * top).map(nameOf),
        over: [summed(base, tips.by)],
      };
    }
    // (each direction in the size that takes 1 N·mm)
    const unit = held.map(({ value, by }) => by.map((x) => x / Math.sqrt(-value))),
      sized = unit.map((by) => by.map((x) => x / Math.sqrt(most))),
      less = all && unit.length > 0 && whole(all, unit)[0].value > -HELD_UP;
    return {
      ...LEFT,
      rests: ways.filter((_, k) => feels[k]).map(nameOf),
      pulled: sized.map((by) => summed(Bv, by)),
      swung: sized.map((by) => summed(base, by)),
      turns: less
        ? sized.map((by) =>
            ofEach.map(({ turned }) => [0, 1, 2].map((c) => by.reduce((t, x, j) => t + x * turned[j][c], 0))),
          )
        : null,
    };
  }
  const nameOf = ({ node, freedom }) => ({ node, freedom }),
    ofShears = ([v, w], { shears: [V, W] }, k) => v * V[k] + w * W[k];
  const inner = (a, b) => {
    let s = 0;
    for (let q = 0; q < n; q++) s += a[q] * b[q];
    return s;
  };
  // K − σ B under the loads that lean so, factorised with the ways held: its solve, or null where it is not positive
  // definite, which is where the first factor is under σ. With P the vectors `pulled`, it is M − σ P Pᵀ (M: K − σ B held),
  // positive definite where M is and 1 − σ Pᵀ M⁻¹ P is too, and its inverse is
  // M⁻¹ + σ M⁻¹ P (1 − σ Pᵀ M⁻¹ P)⁻¹ Pᵀ M⁻¹ (Woodbury's)
  function shiftedBy(B, sigma, { pulled }) {
    const A = profile(first);
    for (let i = 0; i < A.v.length; i++) A.v[i] = K.v[i] - sigma * B.v[i];
    const M = factorise(A, { held: factor.loose, strict: true }),
      r = pulled.length;
    if (!M || !r) return M;
    const given = pulled.map((p) => M.solve(p)),
      { values, V } = jacobi(
        Float64Array.from({ length: r * r }, (_, k) => {
          const [i, j] = [(k / r) | 0, k % r];
          return (i === j ? 1 : 0) - (sigma * (inner(pulled[i], given[j]) + inner(pulled[j], given[i]))) / 2;
        }),
        r,
      );
    if (!values.every((v) => v > 1e-11)) return null;
    const own = Array.from(values, (_, c) =>
      summed(
        given,
        given.map((_, k) => V[k * r + c]),
      ),
    );
    return {
      solve: (b) => {
        const x = M.solve(b);
        own.forEach((g, c) => {
          const s = (sigma * inner(g, b)) / values[c];
          for (let q = 0; q < n; q++) x[q] += s * g[q];
        });
        return x;
      },
    };
  }

  // The first factor by the whole of what its loads do to a frame as it swings along the ways that hold it up, or null
  // where it is no lower than `upTo`. Turned by ω, each element takes its forces with it, while the loads stay as they
  // are: the swing c pushes the frame aside by λ C c, C the forces at its ends turned (ω × F), and the frame as it has
  // moved under its loads, λ z, is held up by λ (S + λ S′), S from the elements as drawn and S′ from their movement
  // (f·d ω·ω − f·ω ω·d, above). So it stands at λ where K − λ B, held, is positive definite and S + λ S′ − λ Cᵀ (K − λ B)⁻¹ C
  // is not under 0. That never turns up again once it has fallen, so one search finds where it stops standing. A frame
  // squeezed between the pins it hangs from has S = 0, and what its swing pushes aside comes back as S′: it stands as if
  // held, and STANDS is how near to 0 counts as that, where the axial forces alone give 1
  function swungBy(r, B, { turns, swung }, upTo) {
    const m = turns.length,
      axial = axialOf(r),
      shears = shearsOf(r),
      over = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      aside = turns.map(() => new Float64Array(n)),
      [drawn, moved] = [new Float64Array(m * m), new Float64Array(m * m)];
    els.forEach((el, e) => {
      const f = [axial[e], ...shears[e]],
        at = [el.a, el.b].flatMap((p) => [0, 3].map((c) => toLocal3(el.R, r.u, 6 * p + c))),
        d = at[2].map((x, c) => x - at[0][c]),
        ends = [0, 3, 6, 9].map((c) =>
          [0, 1, 2].map((i) => at.reduce((t, x, q) => t + dot(el.k.subarray(12 * (c + i) + 3 * q), x), 0)),
        ),
        up = (w, v, by) => dot(f, by) * dot(w, v) - (dot(f, w) * dot(v, by) + dot(f, v) * dot(w, by)) / 2;
      turns.forEach((w, i) => {
        ends.forEach((F, q) =>
          toGlobal3(el.R, over(w[e], F)).forEach((x, c) => {
            const to = el.dofs[3 * q + c];
            if (to >= 0) aside[i][to] -= x;
          }),
        );
        turns.forEach((v, j) => {
          drawn[i * m + j] += up(w[e], v[e], [el.L, 0, 0]);
          moved[i * m + j] += up(w[e], v[e], d);
        });
      });
    });
    const at = (sigma) => {
      const M = shiftedBy(B, sigma, LEFT);
      if (!M) return null;
      const given = aside.map((c) => M.solve(c)),
        { values, V } = jacobi(
          square(
            m,
            (i, j) =>
              drawn[i * m + j] +
              sigma * (moved[i * m + j] - (inner(aside[i], given[j]) + inner(aside[j], given[i])) / 2),
          ),
          m,
        ),
        least = values.indexOf(Math.min(...values));
      return values[least] < -STANDS ? null : { given, by: turns.map((_, i) => V[i * m + least]) };
    };
    if (at(upTo)) return null;
    let [low, high, last] = [0, upTo, at(0)];
    while (high - low > 1e-7 * high) {
      const sigma = (low + high) / 2,
        stands = at(sigma);
      if (stands) [low, last] = [sigma, stands];
      else high = sigma;
    }
    const along = last?.by ?? turns.map((_, i) => (i ? 0 : 1));
    return {
      factors: [low],
      vectors: [summed([...swung, ...(last?.given ?? [])], [...along, ...(last ? along.map((x) => low * x) : [])])],
    };
  }

  // K φ = λ B φ, B = −Kg, for the smallest λ above 0. B is indefinite: with the loads reversed, whatever is in
  // tension would buckle, and those (negative) factors can be far smaller in size and crowd the iteration. So it
  // is shifted to just under the first factor: K − σ B has a Cholesky factor exactly when σ is under it (and over
  // the first negative one), which brackets it between a σ that factorises and one that does not, and the
  // iteration on (K − σ B)⁻¹ B then finds 1 / (λ − σ), where the first factor leads every negative one at least
  // fourfold. (Factors more than about twice the first still have to outlast the negative ones, by a wider block:
  // the first is always quick, the rest only when little is in tension.)
  function firstFactors(axial, lean, count) {
    const B = leaning(axial),
      { pulled, swung } = lean,
      block = 2 * count + 16,
      felt = {
        n,
        times: (x) => {
          const y = multiply(B, x);
          for (const p of pulled) {
            const s = inner(p, x);
            for (let q = 0; q < n; q++) y[q] += s * p[q];
          }
          return y;
        },
      };
    let high = Infinity,
      low = 0,
      shifted = factor;
    for (let i = 0; i < n; i++) {
      const b = B.v[diagonal(B, i)];
      if (b > 0) high = Math.min(high, K.v[diagonal(K, i)] / b);
    } // one freedom moved alone: no frame buckles later than that
    const rough = lowest(factor.solve, felt, 1, block, 1e-3, 4);
    if (rough.values.length) high = Math.min(high, 1 / rough.values[0]); // (a Ritz value is never under the true one)
    if (Number.isFinite(high))
      for (
        let tries = 0, sigma = 0.9 * high;
        tries < 60 && low < 0.8 * high;
        tries++, sigma = low ? (low + high) / 2 : high / 2
      ) {
        const fa = shiftedBy(B, sigma, lean);
        if (!fa) high = sigma;
        else {
          low = sigma;
          shifted = fa;
        }
      }
    const { values, vectors } = lowest(shifted.solve, felt, count, block);
    return {
      factors: values.map((mu) => low + 1 / mu),
      vectors: swung.length
        ? vectors.map((z) => summed([z, ...swung], [1, ...pulled.map((p) => inner(p, z))]))
        : vectors,
    };
  }

  // the first `count` factors under these axial forces and their shapes, each vector over the free freedoms too
  function buckled(r, count) {
    const axial = axialOf(r),
      lean = leanedOn(axial, ways.length ? shearsOf(r) : null),
      { tipped, rests, turns } = lean,
      over = lean.over.slice(0, count);
    let found = tipped.length ? { factors: over.map(() => 0), vectors: over } : firstFactors(axial, lean, count);
    if (turns && found.factors.length) {
      const sooner = swungBy(r, leaning(axial), lean, found.factors[0]);
      if (sooner)
        found = {
          factors: [...sooner.factors, ...found.factors].slice(0, count),
          vectors: [...sooner.vectors, ...found.vectors].slice(0, count),
        };
    }
    return {
      factors: found.factors,
      modes: found.factors.map((k, i) => ({ factor: k, shape: shapeOf(found.vectors[i]) })),
      vectors: found.vectors,
      more: tipped.length ? { tipped } : rests.length ? { rests } : {},
    };
  }

  function solveBuckling(c) {
    const count = c.count ?? 1;
    if (!(Number.isInteger(count) && count >= 1))
      refuse('input', `count is ${said(count)}: how many buckling modes, a whole number from 1`, {
        field: 'count',
        got: count,
      });
    const samples = samplesOf(c),
      r = refuseUnheld(solved(caseOf(c))),
      axial = axialOf(r);
    if (!squeezes(axial))
      refuse(
        'compression',
        'no element is in compression under these loads, so nothing can buckle: buckling needs a load that ' +
          'squeezes at least one element along its length',
        { field: 'loads', got: undefined },
      );
    const { factors, modes, more } = buckled(r, count);
    return { factors, modes, statics: readStatics(r, samples), ...more };
  }

  // Loads solved in parts, each once, and any sum of them read from those solves (`combine`, below). Every figure
  // `solved` gives is linear in the loads, so a sum's are the parts' added up, each as many times as the sum takes it
  function combine(parts) {
    if (!parts || typeof parts !== 'object' || Array.isArray(parts))
      refuse(
        'input',
        `combine takes loads in parts, by name: { weights: { gravity }, push: { loads } } (got ${said(parts)})`,
        { field: 'parts', got: parts },
      );
    const each = new Map(
      Object.entries(parts).map(([name, c]) => {
        const { loads = [], gravity, masses = {} } = options(c, PART_OPTIONS, `the part ${said(name)}`);
        return [name, solved({ loads, gravity, masses })];
      }),
    );
    const none = solved({ loads: [], masses: {} });
    const added = (sum) => {
      if (!sum || typeof sum !== 'object' || Array.isArray(sum))
        refuse('input', `a sum is how many times it takes each part, { weights: 1, push: -1 } (got ${said(sum)})`, {
          field: 'sum',
          got: sum,
        });
      const taken = Object.entries(sum).map(([name, k]) => {
        if (!each.has(name))
          refuse('input', `a sum takes ${said(name)}, which is not a part (parts: ${[...each.keys()].join(', ')})`, {
            field: `sum.${name}`,
            got: k,
          });
        if (!Number.isFinite(k))
          refuse('input', `a sum takes ${said(name)} ${said(k)} times: a number`, { field: `sum.${name}`, got: k });
        return { part: each.get(name), k };
      });
      // (each figure is added up when it is first read, as few of them are read of most sums)
      const kept = {},
        of = (key) => {
          if (kept[key]) return kept[key];
          const out = new Float64Array(none[key].length);
          for (const { part, k } of taken) {
            const one = part[key];
            if (k) for (let i = 0; i < out.length; i++) out[i] += k * one[i];
          }
          return (kept[key] = out);
        };
      return {
        finite: taken.every(({ part }) => part.finite),
        get nodal() {
          return of('nodal');
        },
        get spread() {
          return of('spread');
        },
        get pf() {
          return of('pf');
        },
        get u() {
          return of('u');
        },
        get residual() {
          return of('residual');
        },
        get force() {
          return of('force');
        },
        get beam() {
          return of('beam');
        },
      };
    };
    return {
      statics: (sum, c) => {
        const samples = samplesOf(options(c, ['samples'], "a sum's statics"));
        return readSum(refuseUnheld(added(sum)), samples);
      },
      soonest: (sums, c) => judging(sums, added).soonest(options(c, ['from'], 'soonest').from ?? 0),
      under: (sums, limit, c) => {
        if (!(Number.isFinite(limit) && limit > 0))
          refuse('input', `under takes the factor to be under, a number above 0 (got ${said(limit)})`, {
            field: 'limit',
            got: limit,
          });
        return judging(sums, added).under(limit, options(c, ['most'], 'under').most ?? Infinity);
      },
    };
  }

  // The one of several sums whose loads buckle the frame soonest. Its factor is no sum of the parts' factors, so every
  // sum is judged, and in one of two ways: solved in full, or ruled out by a test that proves it buckles later.
  // - The test is one factorisation: K − λ B is positive definite exactly when the first factor is over λ
  //   (firstFactors). λ is the least factor found so far.
  // - One test can rule out many sums. B is the elements' squeezes, each times a matrix that takes no energy below 0 (its
  //   shape's slope, squared), so more squeeze in any element never makes a frame buckle later. So the test is put to the
  //   most any of them squeezes each element: where that passes, each of them does. Where it does not, they are split in
  //   two by the element that tells them most apart, down to a sum by itself, which is then solved in full.
  // - Where the frame is held only by the hold (leanedOn), what the most of them all does to the ways it moves unresisted
  //   is read first: where it leans the frame over, they are split; where it holds it up, the test lets the frame give
  //   along those ways (shiftedBy), as a frame that hangs from its pins swings as it buckles.
  // - To have a small λ from the start, it climbs first. In the shape x the frame has just been found to buckle into, a
  //   sum's factor is no more than xᵀ K x / xᵀ B x, which is read for every sum at once: the sum with the least is solved
  //   next, for as long as that comes under the least factor so far.
  // `under`, every sum whose factor is under a limit, is found by the same tests, put at that limit.
  // The sums to judge: those that squeeze something, and of those that squeeze every element alike (loads that only bend
  // the frame, or push where nothing passes them on) the first, as the rest buckle at the same factor. Alike is to a
  // share of the largest force there is, as what a load leaves by rounding is a share of the load
  function apart(axials, shears) {
    const grain = ROUNDING * axials.reduce((t, a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), t), 0),
      seen = new Set();
    return new Set(
      axials.keys().filter((i) => {
        if (!squeezes(axials[i])) return false;
        const key = [...axials[i], ...(shears?.[i] ?? []).flat()].map((v) => Math.round(v / grain)).join();
        return !seen.has(key) && !!seen.add(key);
      }),
    );
  }
  function judging(sums, added) {
    const solves = sums.map((sum) => refuseUnheld(added(sum))),
      axials = solves.map(axialOf),
      left = apart(axials),
      shears = ways.length ? solves.map(shearsOf) : [],
      leaned = ways.length ? [...apart(axials, shears)].map((i) => ({ i, ...leanedOn(axials[i], shears[i]) })) : [],
      tipping = leaned.filter((x) => x.tipped.length).map((x) => x.i),
      resting = leaned.filter((x) => x.rests.length).map((x) => x.i),
      // (sums whose factor the tests, which are of axial forces alone, may put too high: each is solved in full)
      unsure = leaned.filter((x) => x.turns).map((x) => x.i),
      telling = new Float64Array(els.length), // (how much each element's squeeze counts, in the shapes found so far)
      counted = { solves: 0, tests: 0 };
    // a sum solved in full (its statics solved afresh from its loads, so that its factor is to the last digit what
    // buckling() gives); null where nothing it squeezes ever buckles
    const solve = (i) => {
      left.delete(i);
      counted.solves++;
      const r = buckled(solvedUnder(added(sums[i])), 1);
      if (r.factors[0] === undefined) return null;
      const squeeze = squeezeWork(r.vectors[0]);
      squeeze.forEach((w, e) => (telling[e] = Math.max(telling[e], w)));
      return { at: i, ...r, squeeze };
    };
    // whether a test shows that each of these buckles over this factor
    const allOver = (list, sigma) => {
      const worst = axials[list[0]].slice();
      for (const i of list) for (let e = 0; e < worst.length; e++) worst[e] = Math.min(worst[e], axials[i][e]);
      const lean = leanedOn(worst, null);
      if (lean.tipped.length) return false;
      counted.tests++;
      return !!shiftedBy(leaning(worst), sigma, lean);
    };
    const split = (list) => {
      let by = { wide: -1, at: 0, e: 0 };
      for (let e = 0; e < els.length; e++) {
        let [lo, hi] = [Infinity, -Infinity];
        for (const i of list) {
          lo = Math.min(lo, axials[i][e]);
          hi = Math.max(hi, axials[i][e]);
        }
        const wide = (hi - lo) * telling[e];
        if (wide > by.wide) by = { wide, at: (lo + hi) / 2, e };
      }
      const less = list.filter((i) => axials[i][by.e] < by.at),
        more = list.filter((i) => !(axials[i][by.e] < by.at));
      return less.length && more.length
        ? [more, less]
        : [list.slice(0, list.length >> 1), list.slice(list.length >> 1)];
    };
    function soonest(from) {
      if (tipping.length) {
        const { factors, modes, more } = buckled(solves[tipping[0]], 1);
        return { at: tipping[0], factors, modes, ...more, tipping, solves: 1, tests: 0 };
      }
      let best = null;
      // solve a sum in full; whether it is the soonest so far
      const sooner = (i) => {
        const r = solve(i);
        if (!r) return false;
        const [least] = r.factors,
          so = best?.factors[0] ?? Infinity;
        // (of two that come to the same, the first in the list)
        if (!(least < so * (1 - SAME) || (least <= so * (1 + SAME) && i < best.at))) return false;
        best = r;
        return true;
      };
      // the sum left that comes to the most (1 over its factor) in the shape of the best so far, and what it comes to
      const reaches = () => {
        let top = null;
        for (const i of left) {
          const most = best.squeeze.reduce((t, w, e) => t - w * axials[i][e], 0);
          if (!top || most > top.most * (1 + SAME)) top = { i, most };
        }
        return top;
      };
      if (left.has(from)) sooner(from);
      for (const i of unsure) if (i !== best?.at) sooner(i);
      while (left.size) {
        const top = best ? reaches() : { i: left.values().next().value, most: Infinity };
        if (!best || top.most > (1 + SAME) / best.factors[0]) {
          sooner(top.i);
          continue;
        }
        const open = [[...left]];
        while (open.length) {
          const list = open.pop();
          if (allOver(list, best.factors[0] * (1 - SAME))) for (const i of list) left.delete(i);
          else if (list.length > 1) open.push(...split(list));
          else if (sooner(list[0])) break; // (a smaller factor to rule the rest out with: from the top)
        }
      }
      if (!best) return null;
      const { at, factors, modes, more } = best;
      return { at, factors, modes, ...more, ...(resting.length ? { resting } : {}), ...counted };
    }
    // every sum that buckles the frame under `limit`, found the same way: lists that a test shows to be over it are left,
    // the others split down to a sum by itself, solved in full
    function under(limit, most) {
      for (const i of tipping) left.delete(i);
      const found = [],
        alone = new Set(unsure),
        open = [...(left.size ? [[...left].filter((i) => !alone.has(i))] : []), ...unsure.map((i) => [i])];
      while (open.length && counted.solves < most) {
        const list = open.pop();
        if (!list.length || (!alone.has(list[0]) && allOver(list, limit))) continue;
        // (the first is solved before any list is split, as its shape tells which elements count)
        if (list.length === 1 || !counted.solves) {
          const r = solve(list[0]);
          if (r && r.factors[0] < limit) found.push({ at: r.at, factor: r.factors[0] });
          if (list.length > 1) open.push(list.slice(1));
        } else open.push(...split(list));
      }
      found.sort((a, b) => a.at - b.at);
      return { found, tipping, whole: !open.length, ...counted };
    }
    return { soonest, under };
  }
  // for a shape: what each element's squeeze, for each newton of it, gives of the energy the frame's stiffness takes
  function squeezeWork(x) {
    const KX = multiply(K, x);
    let taken = 0;
    for (let q = 0; q < n; q++) taken += x[q] * KX[q];
    return Float64Array.from(els, (el) => {
      const G = geometric(el),
        own = Array.from(el.dofs, (d) => (d >= 0 ? x[d] : 0));
      return own.reduce((t, v, i) => t + v * own.reduce((u, w, j) => u + G[12 * i + j] * w, 0), 0) / taken;
    });
  }

  function solveModes(c) {
    const count = c.count ?? 6;
    if (!(Number.isInteger(count) && count >= 1))
      refuse('input', `count is ${said(count)}: how many modes, a whole number from 1`, { field: 'count', got: count });
    const { lumped } = loadCase(f, { masses: c.masses ?? model.masses });
    if (!els.some((el) => el.perLength > 0) && !lumped.some((m) => m > 0))
      refuse(
        'mass',
        'nothing in the frame has mass, so it has no frequencies: give the materials a density (g/cm³), or lump ' +
          'masses (kg) at nodes',
        { field: 'masses', got: undefined },
      );
    const M = assemble((el) => toGlobal(el.m, el.R));
    for (let i = 0; i < n; i++) if (back[i] % 6 < 3) M.v[diagonal(M, i)] += lumped[Math.floor(back[i] / 6)];
    // Where the frame is held only by the hold (loose: 'hold'), the hold would stand in for a support that is not
    // there and lift every frequency (by how much depends on where it lands). So the modes are those of K + s M
    // instead, positive definite wherever the free way moves mass, with s the held frame's lowest λ (ω² / 1000):
    // K x = λ M x exactly when (K + s M) x = (λ + s) M x, so each way that moves mass unresisted comes back as a
    // mode of λ = 0 (0 Hz, marked free) and the rest are the frame's own, with nothing held. A way that moves no
    // mass is still held in K + s M, which changes nothing (K v = M v = 0: each shape has a copy with it at 0).
    let solveM = factor.solve,
      shift = 0;
    if (factor.loose.length) {
      const rough = lowest(factor.solve, M, 1, undefined, 1e-3, 60);
      shift = rough.values.length ? 1 / rough.values[0] : 1;
      const A = profile(first);
      for (let i = 0; i < A.v.length; i++) A.v[i] = K.v[i] + shift * M.v[i];
      solveM = factorise(A).solve;
    }
    const { values, vectors } = lowest(solveM, M, count);
    // K in N/mm against M in kg: ω² = 1000 λ, λ = 1 / μ − s (a newton is a kg·m/s², and the lengths are mm)
    const found = values.map((mu, i) => {
      const lambda = 1 / mu - shift,
        free = shift > 0 && lambda < 1e-6 * shift;
      return {
        frequency: free ? 0 : Math.sqrt(1000 * lambda) / (2 * Math.PI),
        shape: shapeOf(vectors[i]),
        ...(free ? { free: true } : {}),
      };
    });
    return { frequencies: found.map((m) => m.frequency), modes: found };
  }

  // each way the frame moves unresisted, as each node's six (its largest movement 1): what a caller reads to say
  // how it moves
  const mechanisms = ways.map((w) => ({ node: w.node, freedom: w.freedom, shape: shapeOf(w.v) }));
  return { statics, buckling, modes, combine, freedoms: n, nodes: ids, loose, mechanisms };
}

// statics, buckling and modes as one call take frame()'s options and the solve's: split here, each refused by
// the call's name
const oneCall = (o, own, what) => {
  const { shear, ...rest } = options(o, [...FRAME_OPTIONS, ...own], what);
  return [shear === undefined ? {} : { shear }, rest];
};

/**
 * How far a frame moves under its loads, and what each element carries. The same as `frame(model).statics()`.
 * @param {FrameModel} model @param
 *   {{ shear?: boolean, loads?: FrameLoad[], gravity?: Vec3, masses?: Record<string, number>, samples?: number }} [o]
 *   frame()'s option and statics'; any other key is refused (`fea.frame.input`)
 * @returns {StaticResult}
 */
export const statics = (model, o = {}) => {
  const [fo, so] = oneCall(o, STATICS_OPTIONS, 'statics');
  return frame(model, fo).statics(so);
};
/**
 * The factors by which a frame's loads must grow to buckle it, lowest first, and the shapes it buckles into: linear
 * buckling, from the geometric stiffness of each element's axial force in the static solve. The first factor is
 * always quick to find; asking for more costs more where slender members are in tension.
 * @param {FrameModel} model @param
 *   {{ shear?: boolean, count?: number, loads?: FrameLoad[], gravity?: Vec3, masses?: Record<string, number> }} [o]
 *   count: how many modes (1); any other key is refused (`fea.frame.input`)
 * @returns
 *   {{ factors: number[], modes: BucklingMode[], statics: StaticResult, tipped?: { node: string, freedom: string }[],
 *   rests?: { node: string, freedom: string }[] }}
 *   tipped and rests: with loose: 'hold', as `frame` says
 */
export const buckling = (model, o = {}) => {
  const [fo, bo] = oneCall(o, BUCKLING_OPTIONS, 'buckling');
  return frame(model, fo).buckling(bo);
};
/**
 * A frame's lowest natural frequencies, in Hz, and their shapes, from the elements' consistent mass and the lumped
 * masses.
 * @param {FrameModel} model @param {{ shear?: boolean, count?: number, masses?: Record<string, number> }} [o] count:
 *   how many modes (6); any other key is refused (`fea.frame.input`)
 * @returns {{ frequencies: number[], modes: VibrationMode[] }}
 */
export const modes = (model, o = {}) => {
  const [fo, mo] = oneCall(o, MODES_OPTIONS, 'modes');
  return frame(model, fo).modes(mo);
};

// The names a frame's elements have, and had before they were cut; two elements of one name are refused, as frame() does
function namesIn(elements) {
  const ids = new Map();
  elements.forEach((e, i) => {
    const id = e?.id ?? i;
    if (ids.has(String(id)))
      refuse('input', `two elements are called ${said(id)}: each needs its own id`, {
        field: `elements[${i}].id`,
        got: id,
      });
    ids.set(String(id), i);
  });
  return new Set([...ids.keys(), ...piecesByName(elements, ids).keys()]);
}
// `count` names for what an element is cut into, "<element>/1" and on, with a slash more where one of them is taken: a
// load, a support or a mass that names what was there before then still finds it. The names given are taken from then on
function freshNames(id, count, taken) {
  for (let stem = `${id}/`; ; stem += '/') {
    const names = Array.from({ length: count }, (_, k) => `${stem}${k + 1}`);
    if (names.some((x) => taken.has(x))) continue;
    for (const x of names) taken.add(x);
    return names;
  }
}

/**
 * The same frame with every element cut into `pieces` equal lengths, for buckling and modes: one element cannot bow
 * between its own ends, so a column's Euler load is 22% out with one element, 0.8% with two and 0.05% with four. New
 * nodes are named "<element>/<k>" (or added to the end of a list of nodes), new elements "<element>/<k>" with `of`
 * naming the element they came from (where the frame has one of those names already, all of that element's take a slash
 * more, "<element>//<k>": no name is given twice); end joints stay at the member's own ends, and spread loads follow their pieces:
 * the model's own, and any given to a solve of it by the name of an element as it was before (`cutFrom`). An element with
 * `whole` is left as it is.
 * @param {FrameModel} model @param {number} [pieces] 4
 * @returns {FrameModel}
 */
export function subdivide(model, pieces = 4) {
  if (!(Number.isInteger(pieces) && pieces >= 1))
    refuse('input', `pieces is ${said(pieces)}: a whole number of pieces for each element, 1 or more`, {
      field: 'pieces',
      got: pieces,
    });
  if (!model || typeof model !== 'object' || !model.nodes || !Array.isArray(model.elements))
    refuse('input', 'a frame is { nodes, elements, supports, loads }', { field: 'model', got: model });
  const list = Array.isArray(model.nodes),
    nodes = list ? [...model.nodes] : { ...model.nodes },
    parts = new Map();
  const names = namesIn(model.elements),
    nodeNames = new Set(Object.keys(nodes));
  const elements = model.elements.flatMap((e, i) => {
    const id = e.id ?? i,
      pa = model.nodes[e.a],
      pb = model.nodes[e.b];
    for (const [end, p] of [
      [e.a, pa],
      [e.b, pb],
    ])
      if (!isVec3(p))
        refuse('node', `element ${said(id)} names node ${said(end)}, which is not in nodes`, {
          field: `elements[${i}]`,
          got: end,
          node: end,
        });
    if (e.whole !== undefined && typeof e.whole !== 'boolean')
      refuse('input', `element ${said(id)}'s whole is ${said(e.whole)}: true (never cut) or false`, {
        field: `elements[${i}].whole`,
        got: e.whole,
        element: id,
      });
    if (e.whole) return [e];
    const called = pieces === 1 ? [id] : freshNames(id, pieces, names),
      nodesCalled = list ? [] : freshNames(id, pieces - 1, nodeNames);
    const mid = Array.from({ length: pieces - 1 }, (_, k) => {
      const t = (k + 1) / pieces,
        p = /** @type {Vec3} */ (pa.map((v, c) => v + t * (pb[c] - v)));
      if (list) return nodes.push(p) - 1;
      nodes[nodesCalled[k]] = p;
      return nodesCalled[k];
    });
    const made = Array.from({ length: pieces }, (_, k) => ({
      ...e,
      id: called[k],
      of: e.of ?? id,
      ...(pieces === 1 ? {} : { cutFrom: [...(e.cutFrom ?? []), id] }),
      a: k ? mid[k - 1] : e.a,
      b: k < pieces - 1 ? mid[k] : e.b,
      ends: { a: k ? 'rigid' : (e.ends?.a ?? 'rigid'), b: k < pieces - 1 ? 'rigid' : (e.ends?.b ?? 'rigid') },
    }));
    parts.set(
      String(id),
      made.map((m) => m.id),
    );
    return made;
  });
  const loads = (model.loads || []).flatMap((l) =>
    l && 'element' in l && parts.has(String(l.element))
      ? parts.get(String(l.element)).map((element) => ({ ...l, element }))
      : [l],
  );
  return { ...model, nodes, elements, ...(model.loads ? { loads } : {}) };
}

// ---- sizing: the lightest section for each group of members that meets the limits ----

/**
 * @typedef {object} SizingChoice One section a group of members may be given
 * @property {string} name its name in the results (a profile's, a tube's size)
 * @property {FrameSection} section in the member's own axes, as drawn
 * @property {FrameMaterial & { strength?: number }} [material] its own material (the member's if left out); strength
 *   in MPa, for the stress limit
 * @property {number} [mass] kg per metre (else the section's area times the material's density)
 * @property {number} [cost] per metre, in any one currency, for sizing by cost
 * @property {number} [roll] degrees added to the member's roll: the same section turned about its length (a 20 x 40
 *   standing on edge in place of lying flat)
 * @property {string} [profile] carried along for the caller, not read (profileChoices gives the profile's name)
 * @property {string} [title] carried along for the caller, not read; any key not listed here is refused by name
 */
/**
 * @typedef {object} SizingLimits What every design must meet; leave one out and it sets nothing
 * @property
 *   {({ node: string | number, limit: number, along?: Vec3 } |
 *   { member: string | number, limit: number, from?: number, to?: number, along?: Vec3, held?: number[] })[]}
 *   [deflection]
 *   a node, or a member between two distances from its start (mm, its whole length if left out), moves no more than
 *   limit mm along `along` (gravity's direction, else the whole movement); with held (distances from the member's start
 *   where it is held), a member's movement is measured from the line through its movement at the first and last of
 *   them (at the one, where there is one): its own bending, not the movement of what carries it
 * @property {{ margin: number }} [stress] each member's peak stress times margin stays under its material's strength:
 *   every choice a group may take needs a strength and a section modulus, or sizing is refused
 * @property {{ factor: number, euler?: number }} [buckling] the whole frame's first buckling factor is at least
 *   factor; with euler (the effective length factor K), each member in compression also carries factor times its
 *   force under Euler's load π² E I / (K L)², I the lesser second moment (the grouped members only)
 * @property {{ Hz: number }} [frequency] the lowest mode is at least this
 */
/**
 * @typedef {object} SizingCheck one limit's figure in one design
 * @property {'deflection' | 'stress' | 'buckling' | 'frequency'} limit
 * @property {string} where the node, member or 'frame' it is about
 * @property {number} value the figure: mm, MPa, a factor or Hz
 * @property {number} allowed what the limit allows of it
 * @property {number} ratio how much of the limit it uses (1 is at the limit; over 1 fails)
 * @property {string} [case] the load case it is worst in
 */

/**
 * The lightest section for each group of members that meets the limits: each group (members that must match, a pair
 * of rails, four posts) is given one of the choices, and the frame is solved under each load case for every design
 * tried. With few designs (every, 512) every one is ranked by mass and the first that meets the limits is the
 * lightest; with more, the lightest is found by steps (each group up to its lightest heavier choice that helps, the
 * one that helps most for its mass, until the limits are met, then each down as far as the limits allow), which is
 * near the lightest but not proven so (sizing.mjs says what each search passes over, and why). Each
 * group's result names the limit that set it: the one its next lighter choice would break, with the other groups as
 * chosen. The geometry stays as drawn: only sections, materials and rolls change, and members outside every group
 * keep theirs; with ends, each design's element end springs are its own too (a join's spring follows the size of the
 * beams it joins). Refused by name: unknown options (and unknown keys in a choice, a load case or a limit; a choice
 * may also carry profile and title, which sizing does not read), a member in no element
 * or in two groups, a choice with no section, a limit that is not above 0, sizing by cost where a choice has none,
 * and, under a stress limit, a choice a group may take with no strength (its material's, or the member's where it
 * has none: fea.frame.material) or no section modulus (cy and cz, or Wy and Wz: fea.frame.section). A member outside
 * every group with either missing is not refused but cannot be held to the stress limit: it is named in `unchecked`.
 * @param {FrameModel | FrameModel[]} model the frame; or a list, the first the frame and the rest the same frame
 *   joined other ways (its joins rigid), whose stress is checked too, as a join's moment grows as it stiffens
 * @param {{ groups: Record<string, (string | number)[]>, choices: SizingChoice[], only?: Record<string, string[]>,
 *   fits?: (design: Record<string, string>) => { where: string, why: string }[],
 *   ends?: (design: Record<string, string>) => Record<string, { a?: EndJoin, b?: EndJoin }>,
 *   limits: SizingLimits, cases?:
 *   { label?: string, loads?: FrameLoad[], masses?: Record<string, number>, inertia?: Record<string, number>, gravity?:
 *   Vec3, limits?: string[], sum?: Record<string, number> }[],
 *   parts?: Record<string, { loads?: FrameLoad[], gravity?: Vec3 }>,
 *   by?: 'mass' | 'cost', pieces?: number, search?: 'every' | 'steps', every?: number }} o
 *   groups: members by group name, each an element's id or the member its pieces came from (`of`); only: the
 *   choices a group may take, by name (all of them if left out); fits: whether a design's choices go together, given
 *   each group's choice by name: what does not (a join between two groups that one's choice cannot make with the
 *   other's), each { where, why }, none where it fits; a design that does not fit is never solved, and a group
 *   whose next lighter choice does not fit says so as the limit that set it (limit 'fit'); ends: each design's own
 *   end springs, given each group's choice by name: the ends that change with the design, by element id, each end
 *   given in place of the frame's own and the rest kept; asked once a design, for the frame alone (the others,
 *   joined other ways, keep theirs); cases: load cases (the
 *   model's own if left out), loads and masses as statics takes them, inertia: masses whose weight is already in
 *   loads, which ring in the modes only, gravity: the case's own (a side push alone: [0, 0, 0]), and limits: the
 *   limits it is held to, by name (every limit where left out; a deflection limit's own cases narrow it further);
 *   parts: loads by name, each solved once a design, for cases that are sums of them: a case's sum is how many times it
 *   takes each part, in place of loads and gravity of its own (loads that may each act either way make many cases of
 *   few parts);
 *   by: what is least (mass); pieces: each member cut into this many for buckling and modes (4)
 * @returns {{ ok: boolean, by: 'mass' | 'cost', search: 'every' | 'steps', tried: number,
 *   solves: { loads: number, buckling: number, tests: number }, total: number,
 *   groups:
 *   { name: string, members: (string | number)[], choice: string, length: number, mass: number, cost: number | null,
 *     lighter: string | null, governs: (SizingCheck & { lighter: string, broken: number }) |
 *     { limit: 'fit', where: string, why: string, lighter: string, broken: null } | null, margin: number | null }[],
 *   checks: SizingCheck[], unchecked:
 *   { member: string, why: 'no strength' | 'no section modulus' | 'no strength and no section modulus' }[],
 *   worst: SizingCheck | null, model: FrameModel }}
 *   ok: the limits are met (else the design that came nearest, and its checks say by how much); total: kg (or cost) of
 *   the grouped members; tried: designs solved; solves: what they took: loads solved, cases solved for their buckling
 *   factor, and tests that ruled out many cases at once; each group's length (mm), mass (kg) and cost; lighter: the next choice
 *   that weighs (or costs) less; governs: the limit that lighter choice breaks, its ratio there as `broken`; margin:
 *   how many times inside that limit the design is, as chosen; unchecked: under a stress limit, the members outside
 *   every group whose stress it could not check, each once (by the member its pieces came from) with why: its material
 *   has no strength, or its section no section modulus, so no stress is read in it (a join's rigid link, a panel);
 *   empty with no stress limit; model: the frame with the chosen sections
 */
export function sizing(model, o = {}) {
  // read the request (refusing what is wrong with it), solve designs as the search asks, and say what was chosen
  const request = readSizing(model, o),
    designs = sizingDesigns(request, { frame, subdivide }),
    found = request.search === 'every' ? searchEvery(request, designs) : searchSteps(request, designs);
  return explainSizing(request, designs, found);
}
