// How far a guide's rods bend under its carriage, and whether its lead screw buckles under the motor's thrust or whips
// at its speed: three textbook formulas on a round steel bar, each held to a named limit. A rod is a beam between its
// two holders with the carriage's load at the middle of the span, its worst place (Roark); a screw is a column on its
// root diameter, pushed end to end (Euler), and a shaft turning between its supports (its first critical speed).
// Units: mm, N, N m, rpm.
import { SETS } from './catalogue.mjs';
import { guideLoad } from './guide-loads.mjs';
import { isNum, shown, ruleAt } from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';

const CHECKED = '2026-12-06';
const sig = (x) => String(+Number(x).toPrecision(3));
const rule = ruleAt(CHECKED);
const ROARK =
  "Roark's Formulas for Stress and Strain (Young and Budynas, 7th edition), table 8.1, case 1e (a point load on a beam whose ends are simply supported, at the middle: y = P L³ / 48 E I) and case 1d (both ends fixed: y = P L³ / 192 E I)";

/**
 * The working figures of a rod's sag and a lead screw's buckling and whip, each with what it rests on.
 * @type {Record<string, import('@rulecad/fixings/internal').Rule>}
 */
export const SPAN_DEFAULTS = {
  sag: rule(
    0.1,
    'mm',
    "The most a guide rod may bend under its carriage's load, at the middle of its span: what a carriage may drop from its line and still be called straight",
    'default',
    "A working figure of @rulecad/frames, a tenth of a millimetre: about a 3D printer's layer and the straightness a ground rod is sold to over its length. Give sag for a looser or tighter axis",
  ),
  fixity: rule(
    'pinned',
    '',
    "How a guide rod's ends are held where nothing says: 'pinned' (each end free to tilt in its holder, the beam simply supported) or 'clamped' (each end held square, as a rod clamped by a screw)",
    'estimate',
    "A cautious working figure of @rulecad/frames: a rod pressed into a printed holder is held somewhere between the two, and pinned gives four times the sag of clamped, so it is never under-said. Measure the sag, or give fixity 'clamped' for rods clamped in metal",
  ),
  modulus: rule(
    210000,
    'N/mm²',
    "Young's modulus of a steel rod or lead screw: how stiff the steel is",
    'community',
    'Carbon and alloy steels, the steel a hardened rod or a rolled screw is made of, are 200 to 210 GPa in any engineering handbook (MatWeb, AISI 1045: 206 GPa); the top of that range, as the rod and screw sets give no figure of their own',
  ),
  density: rule(
    7850,
    'kg/m³',
    'The density of a steel rod or lead screw, for its own weight and its whip',
    'community',
    'Carbon steel, 7850 kg/m³, as any engineering handbook gives it (MatWeb, AISI 1045: 7.85 g/cm³)',
  ),
  share: rule(
    0.8,
    '× critical',
    "The share of a lead screw's critical speed it may turn at, and of its buckling load it may be pushed with: a warning past it, a failure past the whole",
    'estimate',
    "Thomson's lead screw selection guide: run a screw at no more than 80% of its critical speed. The same share of Euler's buckling load is a working figure of @rulecad/frames, as a screw is never quite straight",
  ),
};

// a rod's ends: the factor k in y = P L³ / (k E I)
const ROD_ENDS = { pinned: 48, clamped: 192 };
// a screw's ends: Euler's effective length factor K (P = π² E I / (K L)²) and the first critical speed's λ
// (n = λ² / (2π L²) × √(E I / ρ A)), for each way it can be held
const SCREW_ENDS = {
  'pinned-pinned': { K: 1, lambda: Math.PI, says: 'a bearing at each end, free to tilt' },
  'fixed-pinned': { K: 0.699, lambda: 3.9266, says: 'held square at one end, a bearing at the other' },
  'fixed-fixed': { K: 0.5, lambda: 4.73, says: 'held square at both ends' },
  'fixed-free': { K: 2, lambda: 1.8751, says: 'held at one end only, the other free' },
};
const EULER =
  "Euler's buckling load P = π² E I / (K L)², K from the ends' fixity (1 pinned-pinned, 0.699 fixed-pinned, 0.5 fixed-fixed, 2 fixed-free): Roark's Formulas for Stress and Strain, 7th edition, chapter 15 (elastic stability), on the screw's root diameter";
const WHIP =
  "A shaft's first critical speed n = λ² / (2π L²) × √(E I / ρ A), λ from its ends (π pinned-pinned, 3.927 fixed-pinned, 4.730 fixed-fixed, 1.875 fixed-free): Blevins, Formulas for Natural Frequency and Mode Shape, chapter 8 (a uniform single-span beam's first mode), on the screw's root diameter; the critical speed charts of Thomson's lead screw guide follow it";

const levelOf = (ratio, share) => (ratio > 1 ? 'fail' : ratio > share ? 'warn' : 'pass');

function spanOptions(what, o, keys) {
  if (o == null || typeof o !== 'object')
    refuse('frames.input', `${what}: options are { ${keys.join(', ')} } (got ${shown(o)})`, {
      field: 'options',
      got: o,
    });
  for (const k of Object.keys(o))
    if (!keys.includes(k))
      refuse('frames.input', `${what}: there is no option ${k}: it takes ${keys.join(', ')}`, { field: k });
}
const positive = (what, k, v, says) => {
  if (!(isNum(v) && v > 0))
    refuse('frames.input', `${what}: ${k} is ${says}, above 0 (got ${shown(v)})`, { field: k, got: v });
  return v;
};

/**
 * How far each guide rod bends under a carriage's load, at the middle of its span (its worst place), held to a sag
 * limit: the rod a beam between its holders, simply supported ('pinned', y = P L³ / 48 E I) or with both ends held
 * square ('clamped', y = P L³ / 192 E I), Roark's table 8.1 cases 1e and 1d. The load is shared between the two rods as
 * rodMargin shares it: the force across the rods half each, a roll about their line as a couple across their spacing.
 * A pitch or yaw is a couple along a bush and bends the rod nothing at the middle. The rod's own weight is added only
 * where `weight` says how much of it lies across the rod (none by default: an upright rod's weight runs along it).
 * Its finding is rods.span: a pass at or under the limit, a failure over it.
 * @param {object} layout rodsLayout's (its rods and their spacing)
 * @param {number | { force: number[], moment: number[] }} load N across the rods, both together, or a carriage's load in
 *   its frame as rodMargin takes it (N and N m)
 * @param {{ span: number, fixity?: 'pinned' | 'clamped', limit?: number, weight?: number }} o span: the rods' length
 *   between their holders, mm; fixity: how their ends are held (SPAN_DEFAULTS.fixity, pinned); limit: the most sag
 *   allowed, mm (SPAN_DEFAULTS.sag, 0.1); weight: the share of a rod's own weight that lies across it, 0 to 1 (0)
 * @returns {{ sag: number, limit: number, span: number, fixity: string, load: number, level: import('./finding-type.mjs').Level, findings: import('./finding-type.mjs').Finding[] }}
 *   sag: the most loaded rod's, mm; load: the force on that rod, N
 */
export function rodSag(layout, load, o = {}) {
  const what = 'rodSag';
  if (layout?.kind !== 'rods-layout' || !isNum(layout.rod?.d) || !isNum(layout.spacing))
    refuse('frames.kind', `${what}: give a rod guide's layout (rodsLayout), not ${shown(layout)}`, {
      field: 'layout',
      got: layout,
    });
  spanOptions(what, o, ['span', 'fixity', 'limit', 'weight']);
  const span = positive(what, 'span', o.span, "the rods' length between their holders, in mm"),
    fixity = o.fixity ?? SPAN_DEFAULTS.fixity.value,
    limit = o.limit == null ? SPAN_DEFAULTS.sag.value : positive(what, 'limit', o.limit, 'the most sag allowed, in mm'),
    weight = o.weight ?? 0;
  if (!(fixity in ROD_ENDS))
    refuse(
      'frames.input',
      `${what}: fixity is how the rods' ends are held, ${Object.keys(ROD_ENDS).join(' or ')} (got ${shown(o.fixity)})`,
      { field: 'fixity', got: o.fixity },
    );
  if (!(isNum(weight) && weight >= 0 && weight <= 1))
    refuse(
      'frames.input',
      `${what}: weight is the share of a rod's own weight across it, 0 to 1 (got ${shown(o.weight)})`,
      { field: 'weight', got: o.weight },
    );
  let P;
  if (typeof load === 'number') P = positive(what, 'load', load, 'the force across the rods, both together, in N') / 2;
  else {
    guideLoad(what, load);
    const [, Fy, Fz] = load.force,
      Mx = load.moment[0],
      s = layout.spacing / 1000;
    P = Math.max(...[-1, 1].map((sg) => Math.hypot(Fy / 2, Fz / 2 + (sg * Mx) / s)));
  }
  const d = layout.rod.d,
    E = SPAN_DEFAULTS.modulus.value,
    I = (Math.PI * d ** 4) / 64,
    k = ROD_ENDS[fixity],
    w = ((weight * SPAN_DEFAULTS.density.value * 9.80665 * Math.PI * d * d) / 4) * 1e-9, // N/mm
    own = w > 0 ? ((fixity === 'pinned' ? 5 : 1) * w * span ** 4) / (384 * E * I) : 0,
    sag = (P * span ** 3) / (k * E * I) + own;
  const level = sag > limit + 1e-12 ? 'fail' : 'pass',
    rod = `${layout.rod.set}${layout.own?.includes(layout.rod.set) ? ' (your own set)' : ''} rod`,
    held = fixity === 'pinned' ? 'its ends free to tilt in their holders' : 'its ends held square';
  const text =
    level === 'pass'
      ? `each ${rod} sags ${sig(sag)} mm at the middle of its ${sig(span)} mm span under ${sig(P)} N (${held}), within the ${sig(limit)} mm allowed`
      : `each ${rod} sags ${sig(sag)} mm at the middle of its ${sig(span)} mm span under ${sig(P)} N (${held}), past the ${sig(limit)} mm allowed: a shorter span, thicker rods, a lighter carriage, or a rail`;
  return {
    sag: +sag.toPrecision(6),
    limit,
    span,
    fixity,
    load: +P.toPrecision(6),
    level,
    findings: [
      {
        level,
        code: 'rods.span',
        text,
        values: { sag, limit, span, fixity, load: P, diameter: d, modulus: E, own },
        kind: 'estimate',
        source: ROARK,
      },
    ],
  };
}

// a lead screw's set (one's own given first, then the kit's) and its root diameter
function screwOf(what, screw, given) {
  const s =
    screw && typeof screw === 'object'
      ? screw
      : (given?.sets?.[screw] ?? given?.load?.(screw) ?? SETS[String(screw ?? '').toLowerCase()]);
  if (!s?.rules || s.part !== 'leadscrew')
    refuse(
      'frames.input',
      `${what}: screw is a lead screw's rule set, by name or as the set (got ${shown(typeof screw === 'string' ? screw : (screw?.name ?? screw))})`,
      { field: 'screw' },
    );
  const d = s.rules.root_diameter?.value;
  if (!(isNum(d) && d > 0))
    refuse(
      'frames.rule',
      `${what}: ${s.name} has no root_diameter in its rule set, and a screw bends on its root: give it`,
      { field: 'rules' },
    );
  return { set: s, d };
}
function screwInputs(what, screw, o, k, says) {
  spanOptions(what, o, ['length', k, 'fixity', 'given']);
  const { set, d } = screwOf(what, screw, o.given),
    L = positive(what, 'length', o.length, "the screw's length between its supports, in mm"),
    x = positive(what, k, o[k], says),
    fixity = o.fixity ?? 'pinned-pinned';
  if (!(fixity in SCREW_ENDS))
    refuse(
      'frames.input',
      `${what}: fixity is how the screw's ends are held, ${Object.keys(SCREW_ENDS).join(', ')} (got ${shown(o.fixity)})`,
      { field: 'fixity', got: o.fixity },
    );
  return { set, d, L, x, fixity, ends: SCREW_ENDS[fixity], I: (Math.PI * d ** 4) / 64 };
}

/**
 * Whether a lead screw buckles under a thrust along it: Euler's load π² E I / (K L)² on its root diameter, K from how
 * its ends are held, against the thrust (the most the motor pushes, at its holding torque). Its finding is
 * screw.buckling: a failure where the thrust is over Euler's load, a warning over SPAN_DEFAULTS.share of it.
 * @param {string | object} screw a lead screw's set, by name or as the set (its root_diameter read)
 * @param {{ length: number, thrust: number, fixity?: 'pinned-pinned' | 'fixed-pinned' | 'fixed-fixed' | 'fixed-free', given?: object }} o
 *   length: between its supports, mm; thrust: N; fixity: its ends (pinned-pinned, a bearing at each); given: sets of
 *   one's own ({ sets: { name: set } })
 * @returns {{ critical: number, thrust: number, margin: number, fixity: string, level: import('./finding-type.mjs').Level, findings: import('./finding-type.mjs').Finding[] }}
 *   critical: Euler's load, N; margin: critical over thrust
 */
export function screwBuckling(screw, o = {}) {
  const what = 'screwBuckling';
  const { set, d, L, x, fixity, ends, I } = screwInputs(what, screw, o, 'thrust', 'the force along the screw, in N');
  const E = SPAN_DEFAULTS.modulus.value,
    critical = (Math.PI ** 2 * E * I) / (ends.K * L) ** 2,
    share = SPAN_DEFAULTS.share.value,
    level = levelOf(x / critical, share);
  const head = `${set.name} (${sig(L)} mm, ${fixity}: ${ends.says}) buckles at ${sig(critical)} N on its ${sig(d)} mm root`;
  const text =
    level === 'fail'
      ? `${head}, under the ${sig(x)} N pushing it: it bows. A shorter screw, a larger one, a longer lead (less thrust), or its ends held square`
      : level === 'warn'
        ? `${head}: the ${sig(x)} N pushing it is over ${share * 100}% of that, too near to trust a screw that is never quite straight`
        : `${head}, ${sig(critical / x)} times the ${sig(x)} N pushing it`;
  return {
    critical: +critical.toPrecision(6),
    thrust: x,
    margin: +(critical / x).toPrecision(6),
    fixity,
    level,
    findings: [
      {
        level,
        code: 'screw.buckling',
        text,
        values: { critical, thrust: x, length: L, root: d, fixity, modulus: E, share },
        kind: 'estimate',
        source: EULER,
      },
    ],
  };
}

/**
 * Whether a lead screw whips at a speed: its first critical speed λ² / (2π L²) × √(E I / ρ A) on its root diameter, λ
 * from how its ends are held, against the speed it turns at (the motor's top speed, where it drives the screw directly).
 * Its finding is screw.whip: a failure past the critical speed, a warning past SPAN_DEFAULTS.share of it.
 * @param {string | object} screw a lead screw's set, by name or as the set (its root_diameter read)
 * @param {{ length: number, rpm: number, fixity?: 'pinned-pinned' | 'fixed-pinned' | 'fixed-fixed' | 'fixed-free', given?: object }} o
 *   length: between its supports, mm; rpm: the speed it turns at; fixity: its ends (pinned-pinned); given: sets of
 *   one's own
 * @returns {{ critical: number, rpm: number, margin: number, fixity: string, level: import('./finding-type.mjs').Level, findings: import('./finding-type.mjs').Finding[] }}
 *   critical: its first critical speed, rpm; margin: critical over rpm
 */
export function screwWhip(screw, o = {}) {
  const what = 'screwWhip';
  const { set, d, L, x, fixity, ends } = screwInputs(what, screw, o, 'rpm', 'the speed it turns at, in rpm');
  const E = SPAN_DEFAULTS.modulus.value * 1e6, // Pa
    rho = SPAN_DEFAULTS.density.value,
    Lm = L / 1000,
    critical = (ends.lambda ** 2 / (2 * Math.PI * Lm ** 2)) * (d / 1000 / 4) * Math.sqrt(E / rho) * 60, // (√(I / A) = d / 4)
    share = SPAN_DEFAULTS.share.value,
    level = levelOf(x / critical, share);
  const head = `${set.name} (${sig(L)} mm, ${fixity}: ${ends.says}) whips at ${sig(critical)} rpm on its ${sig(d)} mm root`;
  const text =
    level === 'fail'
      ? `${head}, and it turns at up to ${sig(x)} rpm: it whips. A shorter or larger screw, a longer lead (fewer turns), or a slower top speed`
      : level === 'warn'
        ? `${head}: ${sig(x)} rpm is over ${share * 100}% of that, where a screw is not run`
        : `${head}, ${sig(critical / x)} times the ${sig(x)} rpm it turns at`;
  return {
    critical: +critical.toPrecision(6),
    rpm: x,
    margin: +(critical / x).toPrecision(6),
    fixity,
    level,
    findings: [
      {
        level,
        code: 'screw.whip',
        text,
        values: {
          critical,
          rpm: x,
          length: L,
          root: d,
          fixity,
          modulus: SPAN_DEFAULTS.modulus.value,
          density: rho,
          share,
        },
        kind: 'estimate',
        source: WHIP,
      },
    ],
  };
}
