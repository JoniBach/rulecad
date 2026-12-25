// Strength and length: whether enough thread is engaged, the load that strips it, the clamp force a tightening torque
// gives, the pressure under a head, and the sold length that fits a stack of parts. Each returns its numbers, what
// they rest on, and findings in the kit's one shape. The strengths of materials come from the kit's material rule
// sets (pla, petg, abs, asa, pa_cf, al6061, al7075, s275, ss304), or one handed in. These are first sums for a printed
// joint, with their estimates named: a joint that matters is tested. Units: mm, N, N·mm (torque, as in every design
// library of the kit; the findings give N·m beside it), MPa.
import {
  DEFAULTS,
  ENGAGEMENT,
  fixingOf,
  fixingModel,
  headOf,
  nutOf,
  screwName,
  figure,
  cite,
  HEAD_FACES,
  rest,
  finding,
  positive,
  oneOf,
  isNum,
  shown,
  mm,
  r3,
  a,
} from './model.mjs';
import { holeModel, HOLE_KINDS } from './holes.mjs';
import { materialOf, materialClass, MATERIAL_SETS, MATERIAL_CLASSES, n1, n2, refuse } from './util.mjs';

/**
 * @typedef {import('./model.mjs').Fixing} Fixing a fixing's model, as fixingModel gives it
 */

/** The materials there are rule sets for in the kit, by name. */
export const MATERIALS = Object.keys(MATERIAL_SETS);
/** The classes of material the engagement rules know. */
export { MATERIAL_CLASSES };
// a torque to the whole N·mm (the thousandth of a N·m it was rounded to when it was given in N·m)
const n0 = (x) => +x.toFixed(0);
// A tightening torque as the findings say it: in N·mm, the unit of every torque in the kit's design libraries (issue
// #493), with N·m beside it, the unit on a torque wrench's scale
const saysTorque = (T) => `${mm(n0(T))} N·mm (${mm(r3(T / 1000))} N·m)`,
  // the same said within brackets of its own
  bracketTorque = (T) => `${mm(n0(T))} N·mm, ${mm(r3(T / 1000))} N·m`;
// A tightening torque given, in N·mm. One under a hundredth of what tightens the screw fully (three quarters of its
// proof load: 1,360 N·mm on an M3 of class 8.8), or under half a N·mm, which shows as 0 N·m, is far more often a
// figure in N·m given by mistake (an M3's 0.33 N·m read as 0.33 N·mm) than a tightening: even finger tight is a tenth
// or more of it. It is refused, saying the unit, rather than giving a clamp a thousand times low
const TORQUE_SHARE_LEAST = 0.01;
// The torque that tightens a screw fully, N·mm, for torqueGiven: none for one with no proof load (a printed bolt, a
// thread-forming screw for plastic), held to half a N·mm alone
function fullTorque(what, fx, o, K) {
  if (fx.printed || fx.form === 'plastic') return null;
  return K * fx.major * DEFAULTS.preload_share.value * proofOf(what, fx, o).load;
}
function torqueGiven(what, v, full) {
  positive(what, 'torque (the tightening torque, in N·mm)', v);
  const least = Math.max(0.5, full == null ? 0 : TORQUE_SHARE_LEAST * full);
  if (v < least)
    refuse(
      'fixings.input',
      `${what}: torque is in N·mm (newton millimetres): ${mm(v)} N·mm is ` +
        (full == null
          ? 'under half a N·mm, which shows as 0 N·m'
          : `under a hundredth of the ${mm(n0(full))} N·mm that tightens the screw fully`) +
        `. A figure in N·m (a torque wrench's) is a thousand times this: give ${mm(n1(v * 1000))}`,
      { field: 'torque' },
    );
  return v;
}
const options = (what, o, example) => {
  if (o == null || typeof o !== 'object' || Array.isArray(o))
    refuse('fixings.input', `${what}: the second argument is its options (${example}), not ${shown(o)}`, {
      field: 'options',
      got: o,
    });
  return o;
};

// A material from what a function was handed (materialOf, in util.mjs, which frames shares with its own kit and
// figures): here read among the kit's every material, and with a modulus, which tells a plastic from a metal
export { materialOf };
// The weaker of a printed material's two strengths, with what it says about itself. Every kit plastic gives its
// strength across the layers (strength_z; @rulecad/rules' printed-plastics test holds them to it): the note on the
// strength along them is for a set of the user's own, or a workspace's copy of pla.json from before it had one
export function weakest(mat) {
  const f = mat.across && mat.across.value < mat.strength.value ? mat.across : mat.strength;
  const note =
    mat.cls !== 'plastic'
      ? ''
      : mat.across
        ? ` (${f.name}, the weaker way of the print)`
        : ` (${mat.name} has no strength across its layers, strength_z: the strength along them is used, and a ` +
          `screw standing across the layers may hold less)`;
  return { f, note };
}

// A screw's own strength: its tensile stress area, and its proof load from its property class
// A printed bolt (a screw named with the word printed) is refused by name: it has no property class, so no proof load,
// preload or torque. A printed nut is let through: the screw in it is a bought one
function notPrinted(what, fx) {
  if (fx.printed && fx.item !== 'nut')
    refuse(
      'fixings.kind',
      `${what}: ${fx.name} is a printed bolt, with no property class and no proof load: it is plastic, done ` +
        `up by hand, and breaks at its plastic's strength. Its breaking load and the margin on a pull are ` +
        `printedBoltModel('${fx.name}', { material, load })` +
        (what === 'seating' ? '; the pressure under its head is seating with a force (N) given' : ''),
      { field: 'sizes' },
    );
  return fx;
}
function proofOf(what, fx, o) {
  notPrinted(what, fx);
  if (fx.form === 'plastic')
    refuse(
      'fixings.rule',
      `${what}: ${fx.thread} is a thread-forming screw for plastic, with no property class in its rule set (` +
        `${fx.set}): its maker's sheet gives what it holds`,
      { field: 'rules' },
    );
  const kind = oneOf(what, 'screw', o.screw ?? 'steel', ['steel', 'stainless']),
    name = kind === 'steel' ? 'proof_stress' : 'stainless_proof_stress';
  if (o.proof != null) positive(what, "proof (the screw's proof stress, in MPa)", o.proof);
  const k = fx.form === 'unified' ? 0.9743 : 0.9382,
    area = (Math.PI / 4) * (fx.major - k * fx.pitch) ** 2,
    stress = o.proof ?? figure(what, fx, name);
  const cls =
    o.proof != null
      ? 'the proof stress given'
      : kind === 'steel'
        ? fx.figures.property_class
          ? `class ${fx.figures.property_class.value}`
          : 'alloy steel'
        : String(fx.figures.stainless_class?.value ?? 'stainless');
  return {
    area,
    stress,
    load: area * stress,
    says: cls,
    rests: [
      rest(cite(fx, 'major_diameter'), fx.figures.major_diameter),
      rest(cite(fx, 'pitch'), fx.figures.pitch),
      ...(o.proof != null ? [] : [rest(cite(fx, name), fx.figures[name])]),
    ],
  };
}

/**
 * Whether enough thread is engaged, against the engagement rule for what the thread is in: 1 diameter in steel, 2 in
 * aluminium, 2.5 in plastic (the engagement rule set of @rulecad/rules).
 * @param {Fixing | string} m a fixing's model or
 * name @param {{ depth: number, material: string | object, sets?: object }} o
 *   depth: the length of thread engaged, in mm; material: a class (plastic, aluminium, steel), a material of the kit
 *   (pla, petg, abs, asa, pa_cf, al6061, al7075, s275, ss304) or a material's rule set
 * @returns {{ thread: string, depth: number, need: number, turns: number, diameters: number, class: string,
 * material: string | null, enough: boolean, rests: object[], findings: object[] }}
 *   need: the depth that would do; turns: threads engaged; diameters: the depth in diameters of the screw
 */
export function engagement(m, o = {}) {
  const what = 'engagement';
  options(what, o, "{ depth: 6, material: 'pla' }");
  const fx = fixingOf(what, m, o),
    depth = positive(what, 'depth', o.depth),
    mat = materialClass(what, o.material, o.sets),
    rule = ENGAGEMENT[mat.cls];
  const need = r3(rule.value * fx.major),
    turns = n1(depth / fx.pitch),
    enough = depth >= need - 1e-9,
    into = mat.name ? `${mat.name} (a${mat.cls === 'aluminium' ? 'n' : ''} ${mat.cls})` : mat.cls;
  return {
    thread: fx.thread,
    depth,
    need,
    turns,
    diameters: n2(depth / fx.major),
    class: mat.cls,
    material: mat.name,
    enough,
    rests: [
      rest(`engagement.${mat.cls}`, rule),
      rest(cite(fx, 'major_diameter'), fx.figures.major_diameter),
      rest(cite(fx, 'pitch'), fx.figures.pitch),
    ],
    findings: [
      finding(
        enough ? 'pass' : 'warn',
        `${a(fx.thread)} screw ${mm(depth)} mm into ${into} engages ${mm(turns)} threads, ` +
          `${mm(n2(depth / fx.major))} diameters: engagement.${mat.cls} asks ${mm(rule.value)} (${mm(need)} mm)` +
          (enough ? '' : `, so ${mm(need)} mm would do`),
        'engagement.depth',
        { values: { depth, need, turns }, refs: { thread: fx.thread, rule: `engagement.${mat.cls}`, kind: rule.kind } },
      ),
    ],
  };
}

// The hole a screw's thread is formed or cut in, as the depth of tooth it leaves against the standard's: a diameter
// (the hole as it is in the part, as printed or drilled), a hole model (a pilot's or a tapped hole's nominal size, a
// threaded hole's modelled thread) or a thread model of the internal thread. The standard's tooth stands from the
// screw's major diameter d to the basic minor D1 = d - 1.0825 P; a wider hole leaves a shallower tooth. Null: no hole
// given
function holeOf(what, fx, hole) {
  if (hole == null) return null;
  const standard = (5 / 8) * (Math.sqrt(3) / 2) * fx.pitch,
    d = fx.major;
  const sized = (D, says) => {
    if (D >= d - 1e-9)
      refuse(
        'fixings.fit',
        `${what}: ${says} is as wide as the ${fx.thread} screw (${mm(d)} mm) or wider: no thread forms in it.` +
          ` Use the thread's pilot or tap drill (holeModel('${fx.thread}', { kind: 'pilot' }))`,
        { field: 'sizes' },
      );
    return { diameter: r3(D), engaged: r3((d - D) / 2), standard: r3(standard), says };
  };
  let h;
  if (isNum(hole)) h = sized(positive(what, 'hole (its diameter, in mm)', hole), `the ${mm(hole)} mm hole`);
  else if (hole && typeof hole === 'object' && (hole.kind === 'thread' || HOLE_KINDS.includes(hole.kind))) {
    const t = hole.kind === 'thread' && hole.threaded ? hole.threaded : hole;
    if (hole.thread != null && hole.thread !== fx.thread)
      refuse(
        'fixings.fit',
        `${what}: the hole is for ${a(hole.thread)} thread, not ${a(fx.thread)}: give the screw's own`,
        { field: 'sizes' },
      );
    if (t.kind === 'thread' && isNum(t.drawn?.minor) && isNum(t.standardOverlap)) {
      if (!t.internal)
        refuse(
          'fixings.kind',
          `${what}: hole is the internal thread the screw goes in, not an external one (internal: true)`,
          { field: 'hole' },
        );
      if (isNum(t.pitch) && Math.abs(t.pitch - fx.pitch) > 1e-9)
        refuse(
          'fixings.fit',
          `${what}: the hole's thread is ${mm(t.pitch)} mm in pitch, the ${fx.thread} screw's ${mm(fx.pitch)} mm: ` +
            "give the screw's own",
          { field: 'sizes' },
        );
      // The screw here is a bought one at its basic size, its crests on its major diameter: the hole's teeth reach in
      // from that to the hole's drawn tips, whatever mate the thread was drawn for (one drawn for a printed bolt
      // overlaps that bolt by less than it does a steel screw)
      const engaged = r3((fx.major - t.drawn.minor) / 2);
      if (!(engaged > 0))
        refuse(
          'fixings.fit',
          `${what}: the ${t.thread} thread's tips, ${mm(t.drawn.minor)} mm across, do not reach the screw's crests ` +
            `(${mm(fx.major)} mm): it holds nothing`,
          { field: 'sizes' },
        );
      h = {
        diameter: null,
        engaged,
        standard: t.standardOverlap,
        says: `the ${t.thread} thread as drawn`,
      };
    } else if (hole.kind === 'pilot' || hole.kind === 'tap')
      h = sized(hole.nominal, `the ${mm(hole.nominal)} mm ${hole.kind === 'pilot' ? 'pilot' : 'hole to tap'}`);
    else
      refuse(
        'fixings.kind',
        `${what}: a screw forms no thread in ${a(hole.kind)} hole: give the pilot, the hole to tap or the ` +
          `threaded hole the screw goes in`,
        { field: 'input' },
      );
  } else
    refuse(
      'fixings.input',
      `${what}: hole is the hole the thread is in: its diameter in mm (2.5), a pilot or tapped hole ` +
        `(holeModel('${fx.thread}', { kind: 'pilot' })) or a threaded hole's thread (got ${shown(hole)})`,
      { field: 'hole', got: hole },
    );
  return { ...h, share: Math.min(1, h.engaged / h.standard) };
}

/**
 * The load that strips an internal thread, from its shear area and the strength of what it is cut or formed in,
 * against the screw's own proof load. The shear area is the handbook's for a 60° thread at its basic sizes,
 * 0.875 π d Le, taken in the share of the standard's tooth depth the hole leaves (all of it when no hole is given, as
 * the handbook does); the shear strength is the material's strength over √3, an estimate.
 * @param {Fixing | string} m @param {{ depth: number, material: string | object, hole?: number | object,
 * screw?: 'steel' | 'stainless', proof?: number, load?: number, sets?: object }} o
 *   depth: the length of thread engaged; material: what the internal thread is in; hole: the hole the thread is in, its
 *   diameter in mm as it is in the part, or a pilot's or tapped hole's model (holeModel; its nominal size is taken:
 *   a printed pilot's figure is the size drawn, and it prints a little smaller, so this is on the safe side),
 *   or a threaded hole's or an internal thread's model (how far its drawn tips reach into a bought screw's crests
 *   is taken); a hole wider than the
 *   basic minor diameter leaves a shallower tooth, and the area is scaled by the depth of tooth it leaves; screw: steel
 *   (its property class, the default) or stainless; proof: another screw's proof stress in MPa (830 for class 10.9);
 *   load: the load the joint carries along the screw, in N, to hold with twice the margin
 * @returns {{ thread: string, depth: number, material: string, area: number, shear: number, strip: number,
 * stressArea: number, proof: number, margin: number, depthFor: number, load: number | null, hole: { diameter: number |
 * null, engaged: number, standard: number, share: number } | null, rests: object[], findings: object[] }}
 *   area: the internal thread's shear area, mm²; shear: the shear strength taken, MPa; strip: the load that strips the
 *   thread, N; proof: the screw's proof load, N; margin: strip over proof (under 1: the thread goes first); depthFor:
 *   the depth at which the thread is as strong as the screw; hole: the hole's diameter (null for a thread model), the
 *   tooth depth it leaves and the standard's, on the radius, mm, and its share (at most 1), or null where no hole was
 *   given
 */
export function stripping(m, o = {}) {
  const what = 'stripping';
  options(what, o, "{ depth: 6, material: 'pla' }");
  const fx = fixingOf(what, m, o),
    depth = positive(what, 'depth', o.depth),
    mat = materialOf(what, o.material, o.sets),
    screw = proofOf(what, fx, o),
    hole = holeOf(what, fx, o.hole);
  if (o.load != null) positive(what, 'load (in N)', o.load);
  // the numbers
  const { f, note } = weakest(mat),
    ratio = DEFAULTS.shear_ratio,
    line = DEFAULTS.thread_overlap,
    shear = ratio.value * f.value,
    area = 0.875 * Math.PI * fx.major * depth * (hole ? hole.share : 1),
    strip = shear * area,
    margin = strip / screw.load,
    depthFor = depth / margin;
  const sums = { fx, depth, mat, screw, hole, f, note, line, shear, area, strip, margin, depthFor };
  // the verdicts, then the findings in words
  const out = [
    finding('info', strippingLoadSays(sums), 'stripping.load', {
      values: { strip: n1(strip), area: n2(area), shear: n2(shear), share: hole ? n2(hole.share) : null },
      refs: { thread: fx.thread, material: mat.name, kind: 'estimate', hole: hole ? 'given' : 'not given' },
    }),
  ];
  if (hole && hole.share < line.value - 1e-9)
    out.push(
      finding('warn', strippingHoleSays(sums), 'stripping.hole', {
        values: { diameter: hole.diameter, engaged: hole.engaged, standard: hole.standard, share: n2(hole.share) },
        refs: { rule: 'fixings.thread_overlap', kind: line.kind },
      }),
    );
  out.push(
    finding(margin >= 1 ? 'pass' : 'info', strippingMarginSays(sums), 'stripping.margin', {
      values: { strip: n1(strip), proof: n1(screw.load), margin: n2(margin), depthFor: n1(depthFor) },
    }),
  );
  if (o.load != null) {
    const held = { load: o.load, k: strip / o.load, want: DEFAULTS.load_margin.value, depth };
    out.push(
      finding(held.k >= held.want ? 'pass' : held.k >= 1 ? 'warn' : 'fail', strippingHeldSays(held), 'stripping.held', {
        values: { load: o.load, margin: n2(held.k), want: held.want },
      }),
    );
  }
  return {
    thread: fx.thread,
    depth,
    material: mat.name,
    area: n2(area),
    shear: n2(shear),
    strip: n1(strip),
    stressArea: n2(screw.area),
    proof: n1(screw.load),
    margin: n2(margin),
    depthFor: n1(depthFor),
    load: o.load ?? null,
    hole: hole
      ? { diameter: hole.diameter, engaged: hole.engaged, standard: hole.standard, share: n2(hole.share) }
      : null,
    rests: [
      rest(f.name, f),
      rest('fixings.shear_ratio', ratio),
      ...(hole ? [rest('fixings.thread_overlap', line)] : []),
      ...screw.rests,
    ],
    findings: out,
  };
}
// stripping's findings in words, each from the sums it reads (stripping's `sums`)
// The load that strips the thread, and what it rests on
function strippingLoadSays({ fx, depth, mat, hole, f, note, shear, area, strip }) {
  const tooth = !hole
    ? ''
    : hole.share < 1
      ? `, times ${mm(n2(hole.share))} for the tooth ${hole.says} leaves`
      : `: ${hole.says} leaves the standard's full tooth`;
  const noHole = hole
    ? ''
    : `No hole was given, so the standard's full tooth is taken: a wider hole leaves a shallower one, which ` +
      `strips sooner (give { hole }). `;
  return (
    `${a(fx.thread)} screw ${mm(depth)} mm into ${mat.name} strips its thread at about ${mm(n1(strip))} N: ` +
    `a shear area of ${mm(n2(area))} mm² (0.875 π d Le${tooth}) at ${mm(n2(shear))} MPa, ${mm(f.value)} MPa over ` +
    `√3${note}. ${noHole}The shear strength is an estimate from the tensile strength, so halve it for a load that ` +
    `matters, or test it`
  );
}
// A hole that leaves teeth shallower than fixings.thread_overlap asks
function strippingHoleSays({ hole, line, strip }) {
  const cure =
    hole.diameter != null
      ? `A smaller hole holds more, so long as the screw still goes in straight without splitting the part`
      : `A thread drawn for a bought screw ({ mate: 'bought' }) or with the standard's flanks ` +
        `({ flanks: 'standard' }) holds more`;
  return (
    `${hole.says} leaves teeth ${mm(hole.engaged)} mm deep on the radius, ${mm(n1(hole.share * 100))}% of ` +
    `the standard's ${mm(hole.standard)} mm, under the ${mm(line.value * 100)}% fixings.thread_overlap asks ` +
    `(an estimate): the thread strips at about ${mm(n1(strip))} N and may skip. ${cure}; test one that matters`
  );
}
// The thread against the screw: which goes first
function strippingMarginSays({ screw, strip, margin, depthFor }) {
  const proof = `${mm(n1(screw.load))} N (${screw.says}, ${mm(n2(screw.area))} mm² at ${mm(screw.stress)} MPa)`;
  return margin >= 1
    ? `the thread outlasts the screw: its ${mm(n1(strip))} N is ${mm(n2(margin))} times the screw's proof ` +
        `load of ${proof}`
    : `the thread strips before the screw yields: ${mm(n1(strip))} N is ${mm(n2(margin))} of the screw's ` +
        `proof load, ${proof}. ${mm(n1(depthFor))} mm of thread would match the screw`;
}
// A load given, against fixings.load_margin
function strippingHeldSays({ load, k, want, depth }) {
  return (
    `a load of ${mm(load)} N is held ${mm(n2(k))} times over by the thread, where the kit asks ${want} times` +
    (k >= want ? '' : `: ${mm(n1(depth * (want / k)))} mm of thread would do`)
  );
}

/**
 * The clamp force a tightening torque gives, or the torque for a clamp force: T = K d F, with the nut factor K an
 * estimate (0.2 unless given). Give torque or force.
 * @param {Fixing | string} m @param {{ torque?: number, force?: number, K?: number, screw?: 'steel' | 'stainless',
 * proof?: number, sets?: object }} o
 *   torque: in N·mm (a torque wrench's N·m times 1000; under a hundredth of what tightens the screw fully is refused
 *   as a figure in N·m given by mistake); force: the clamp force (preload) wanted, in N; K: another nut factor (a
 *   lubricated thread's is lower)
 * @returns {{ thread: string, torque: number, force: number, K: number, proof: number, share: number,
 * full: { force: number, torque: number }, rests: object[], findings: object[] }}
 *   torque: N·mm, to the whole N·mm; share: the force as a share of the screw's proof load; full: the force and
 *   torque (N·mm) of a screw tightened to three quarters of its proof load
 */
export function preload(m, o = {}) {
  const what = 'preload';
  options(what, o, '{ torque: 500 }');
  const fx = fixingOf(what, m, o),
    rule = DEFAULTS.nut_factor,
    K = o.K ?? rule.value;
  if ((o.torque == null) === (o.force == null))
    refuse(
      'fixings.input',
      `${what}: give torque (N·mm), to get the clamp force, or force (N), to get the torque for it: one of ` +
        `the two (got ${shown({ torque: o.torque, force: o.force })})`,
      { field: 'input' },
    );
  if (!(isNum(K) && K > 0))
    refuse(
      'fixings.input',
      `${what}: K is the nut factor, a number above 0 (0.2 for plain steel threads) (got ${shown(o.K)})`,
      { field: 'K', got: o.K },
    );
  const screw = proofOf(what, fx, o),
    d = fx.major,
    full = DEFAULTS.preload_share.value * screw.load,
    torque =
      o.torque != null ? torqueGiven(what, o.torque, K * d * full) : K * d * positive(what, 'force (in N)', o.force),
    force = o.force ?? torque / (K * d),
    share = force / screw.load;
  // the verdict: within 90% of proof, a permanent joint's most; to all of it, warned of; past it, the screw yields
  const level = share <= 0.9 + 1e-9 ? 'pass' : share <= 1 + 1e-9 ? 'warn' : 'fail';
  const out = [
    finding('info', preloadForceSays({ fx, torque, force, K, givenK: o.K != null }), 'preload.force', {
      values: { torque: n0(torque), force: n1(force), K },
      refs: { thread: fx.thread, kind: o.K == null ? 'estimate' : 'given' },
    }),
    finding(level, preloadProofSays({ screw, share, full, fullTorque: K * d * full }), 'preload.proof', {
      values: { share: r3(share), proof: n1(screw.load) },
    }),
  ];
  return {
    thread: fx.thread,
    torque: n0(torque),
    force: n1(force),
    K,
    proof: n1(screw.load),
    share: r3(share),
    full: { force: n1(full), torque: n0(K * d * full) },
    rests: [
      ...(o.K == null ? [rest('fixings.nut_factor', rule)] : []),
      rest('fixings.preload_share', DEFAULTS.preload_share),
      ...screw.rests,
    ],
    findings: out,
  };
}
// preload's findings in words
// The clamp force a torque gives, by T = K d F
function preloadForceSays({ fx, torque, force, K, givenK }) {
  return (
    `${saysTorque(torque)} on ${a(fx.thread)} screw gives a clamp force of about ${mm(n1(force))} N (T = ` +
    `K d F, K = ${mm(K)}` +
    (givenK ? ', as given' : ', an estimate: a torque wrench scatters the force by a quarter to a third') +
    `)`
  );
}
// The clamp force as a share of the screw's proof load, and a screw tightened fully
function preloadProofSays({ screw, share, full, fullTorque: T }) {
  return (
    `that is ${mm(n1(share * 100))}% of the screw's proof load, ${mm(n1(screw.load))} N (${screw.says})` +
    (share > 1 ? ': the screw yields first' : share > 0.9 ? ': past the 90% a permanent joint is taken to' : '') +
    `. A screw tightened fully, to ${mm(DEFAULTS.preload_share.value * 100)}% of proof, carries ` +
    `${mm(n1(full))} N at ${saysTorque(T)}`
  );
}
/**
 * The tightening torque for a clamp force: preload the other way round.
 * @param {Fixing | string} m @param {{ force: number, K?: number, screw?: 'steel' | 'stainless', proof?: number,
 * sets?: object }} o
 * @returns {{ thread: string, torque: number, force: number, K: number, proof: number, share: number,
 * full: { force: number, torque: number }, rests: object[], findings: object[] }}
 */
export function torqueFor(m, o = {}) {
  options('torqueFor', o, '{ force: 500 }');
  if (o.torque != null)
    refuse(
      'fixings.input',
      'torqueFor: give force (N), the clamp force wanted: for the force a torque gives, use preload',
      { field: 'sizes' },
    );
  notPrinted('torqueFor', fixingOf('torqueFor', m, o));
  return preload(m, o);
}

/**
 * The pressure under a screw's head against what it sits on, and the washer that would bring it within. The head
 * bears on the ring between the flat face under it and the clearance hole as drawn (VDI 2230's A_p): the face is its
 * bearing diameter dw, at least, from the thread's rule set (m3.hex_head_face, ISO 4017), narrower than its outline
 * since a hexagon head's corners are chamfered off underneath and a socket head's rim is rounded. Where the rule set
 * gives no dw, the head's outline (its diameter, or across its flats) is taken, with a warning naming the figure. A
 * countersunk head bears on its cone, seen from above (dw does not apply to it); a printed bolt's head on its whole
 * face as drawn. The limit is the material's strength, an estimate; and a torque's clamp scatters by a quarter to a
 * third, so the pressure is held to fixings.load_margin as cad's seat check holds it: at or under half the strength
 * it passes, between half and all of it it warns, over all of it it fails (the washer, where the bare head is over,
 * is named as the way to bring it under half).
 * @param {Fixing | string} m @param {{ head?: string, material: string | object, force?: number, torque?: number,
 * K?: number, hole?: string, printer?: object, screw?: 'steel' | 'stainless', proof?: number, sets?: object }} o
 *   head: cap, button, hex, countersunk or pan (default the model's, else cap); material: what the head sits on;
 *   force: the clamp force in N, or torque: the tightening torque in N·mm (default a screw tightened fully, to three
 *   quarters of its proof load); hole: clearance (the default), close or loose
 * @returns {{ thread: string, head: string, material: string, force: number, area: number, pressure: number,
 * limit: number, within: boolean, bearing: number,
 *   washer: { diameter: number, area: number, pressure: number, within: boolean } | null, most:
 *   { force: number, torque: number, washerForce: number | null, washerTorque: number | null }, rests: object[],
 *   findings: object[] }} area: the bearing ring under the head, mm²; bearing: the diameter its outside is taken
 *   at, mm; pressure and limit in MPa; within: the pressure at or under the limit over fixings.load_margin (half the
 *   strength); washer: the same under the thread's plain washer; most: the greatest clamp force the seat takes at
 *   the material's full strength, and the torque for it (N·mm), bare and on the washer. limit and most carry no
 *   margin: a caller that tightens to them divides by fixings.load_margin itself, as frames and cad do
 */
export function seating(m, o = {}) {
  const what = 'seating';
  options(what, o, "{ head: 'cap', material: 'pla' }");
  const fx = fixingOf(what, m, o),
    form = o.head ?? fx.head?.form ?? (fx.made.heads.includes('cap') ? 'cap' : fx.made.heads[0]);
  if (form === 'set')
    refuse('fixings.kind', `${what}: a set screw has no head to bear on anything: it presses with its point`, {
      field: 'sizes',
    });
  const head = headOf(what, fx, form),
    mat = materialOf(what, o.material, o.sets),
    kind = oneOf(what, 'hole', o.hole ?? 'clearance', ['clearance', 'close', 'loose']),
    h = holeModel(fx, { kind, printer: o.printer });
  if (o.force != null && o.torque != null)
    refuse('fixings.input', `${what}: give force (N) or torque (N·mm), not both`, { field: 'input' });
  const K = o.K ?? DEFAULTS.nut_factor.value,
    given = o.force != null || o.torque != null,
    screw = given ? null : proofOf(what, fx, o); // (the screw's proof load sets the force only when none is given)
  if (!(isNum(K) && K > 0))
    refuse('fixings.input', `${what}: K is the nut factor, a number above 0 (got ${shown(o.K)})`, {
      field: 'K',
      got: o.K,
    });
  const force =
    o.force != null
      ? positive(what, 'force (in N)', o.force)
      : o.torque != null
        ? torqueGiven(what, o.torque, fullTorque(what, fx, o, K)) / (K * fx.major)
        : DEFAULTS.preload_share.value * screw.load;
  // What the head bears on: its flat face (dw) where the rule set gives it; a countersunk head its cone, and a printed
  // head its whole face, as drawn; else its outline, warned of
  const onFace = form !== 'countersunk' && !fx.printed && head.face != null,
    across = onFace ? head.face : (head.flats ?? head.diameter),
    ring = (D) => (Math.PI / 4) * (D * D - h.diameter ** 2),
    area = ring(across),
    { f } = weakest(mat),
    limit = f.value,
    want = DEFAULTS.load_margin.value,
    pressure = force / area,
    // at or under half the strength (fixings.load_margin) passes; under all of it holds, but warns
    within = pressure * want <= limit + 1e-9,
    holds = pressure <= limit + 1e-9;
  if (!(area > 0))
    refuse(
      'fixings.fit',
      `${what}: ${a(fx.thread)} ${form} head ${mm(across)} mm across has no seat round a ${mm(h.diameter)} mm hole`,
      { field: 'sizes' },
    );
  const torqueOf = (F) => n0(K * fx.major * F),
    w = fx.made.washer ? { diameter: figure(what, fx, 'washer_diameter') } : null;
  if (w) {
    w.area = n2(ring(w.diameter));
    w.pressure = n1(force / ring(w.diameter));
    w.within = (force / ring(w.diameter)) * want <= limit + 1e-9;
  }
  const most = {
    force: n1(limit * area),
    torque: torqueOf(limit * area),
    washerForce: w ? n1(limit * ring(w.diameter)) : null,
    washerTorque: w ? torqueOf(limit * ring(w.diameter)) : null,
  };
  // the most to tighten to: half what the seat takes, rounded down to the N·mm (rounded up, it would warn of itself)
  const safe = Math.floor((K * fx.major * limit * area) / want + 1e-9),
    values = {
      pressure: n1(pressure),
      limit,
      force: n1(force),
      area: n2(area),
      ...(w ? { washer: w.pressure } : {}),
    };
  const sums = { fx, form, head, mat, h, f, onFace, across, area, force, given, pressure, limit, w, most, safe };
  // the verdict: at or under half the strength passes, under all of it warns, over it fails
  const level = within ? 'pass' : holds ? 'warn' : 'fail';
  const out = [
    finding(level, seatingPressureSays(level, sums), 'seating.pressure', {
      values: within ? { pressure: n1(pressure), limit, force: n1(force), area: n2(area) } : values,
    }),
  ];
  const faceName = HEAD_FACES[form];
  if (!onFace && faceName && !fx.printed)
    out.push(
      finding('warn', seatingFaceSays({ fx, form, head, across, faceName }), 'seating.face', {
        values: { across },
        refs: { missing: `${fx.set}.${faceName}` },
      }),
    );
  return {
    thread: fx.thread,
    head: form,
    material: mat.name,
    force: n1(force),
    area: n2(area),
    bearing: r3(across),
    pressure: n1(pressure),
    limit,
    within,
    washer: w,
    most,
    rests: [
      ...head.figures.map((k) => rest(cite(fx, k), fx.figures[k])),
      ...(onFace ? [rest(cite(fx, head.faceFigure), fx.figures[head.faceFigure])] : []),
      ...h.rests,
      rest(f.name, f),
      ...(w ? [rest(cite(fx, 'washer_diameter'), fx.figures.washer_diameter)] : []),
      ...(given ? [] : [rest('fixings.preload_share', DEFAULTS.preload_share), ...screw.rests]),
      ...(o.torque != null && o.K == null ? [rest('fixings.nut_factor', DEFAULTS.nut_factor)] : []),
    ],
    findings: out,
  };
}

// seating's findings in words, each from the sums it reads (seating's `sums`)
// The head, what it bears on and the pressure there, then the verdict's words: within, more than half, or too much
function seatingPressureSays(level, sums) {
  const { fx, form, head, mat, h, f, onFace, across, area, force, given, pressure, limit } = sums;
  const bears = onFace
    ? `its bearing face ${mm(across)} mm across (${cite(fx, head.faceFigure)}, dw),`
    : form === 'countersunk'
      ? `${mm(across)} mm across its cone (a countersunk head bears on its cone: a bearing face, dw, does not apply)`
      : `${mm(across)} mm across${head.flats ? ' its flats' : ''}${fx.printed ? ' as printed' : ''}`;
  const load = given
    ? `${mm(n1(force))} N`
    : `${mm(n1(force))} N, a screw tightened fully (${mm(DEFAULTS.preload_share.value * 100)}% of its proof load)`;
  const text =
    `${a(fx.thread)} ${form} head, ${bears} on a ${mm(h.diameter)} mm hole, bears on ${mm(n2(area))} mm²: at ` +
    `${load}, ${mm(n1(pressure))} MPa on ${mat.name}, whose strength is ${mm(limit)} MPa (${f.name}, taken as what ` +
    `it bears: an estimate)`;
  if (level === 'pass') return `${text}: within, at most half of it (fixings.load_margin)`;
  const { w } = sums,
    takes = seatTakesSays(sums),
    washer = seatWasherSays(sums);
  return level === 'warn'
    ? `${text}: more than half of it, and a torque's clamp scatters by a quarter to a third ` +
        `(fixings.load_margin), so the head may crush the part under it as it is done up. ${takes}` +
        (w?.within ? `; or ${washer}` : '')
    : `${text}: too much, ${w?.within ? 'but' : 'and'} ${washer}. ${takes}, or spread the load wider`;
}
// The most the seat takes, bare and on the washer, and the torque to tighten to
function seatTakesSays({ w, most, safe }) {
  return (
    `The seat takes ${mm(most.force)} N bare (${bracketTorque(most.torque)})` +
    (w ? ` and ${mm(most.washerForce)} N on the washer (${bracketTorque(most.washerTorque)})` : '') +
    `: tighten to ${saysTorque(safe)} at most, half what it takes bare`
  );
}
// What the thread's washer brings the pressure to, or that it has none
function seatWasherSays({ fx, w, limit }) {
  if (!w) return 'the thread has no washer in its rule set';
  return (
    `the ${fx.thread} washer, ${mm(w.diameter)} mm across, ` +
    (w.within
      ? `brings it to ${mm(w.pressure)} MPa, under half`
      : `only brings it to ${mm(w.pressure)} MPa, ${w.pressure <= limit ? 'more than half of it' : 'too much'}`)
  );
}
// A rule set with no bearing face for the head, so its outline is taken
function seatingFaceSays({ fx, form, head, across, faceName }) {
  return (
    `${fx.set} gives no ${faceName}, the flat face under ${a(fx.thread)} ${form} head that bears on the part ` +
    `(its bearing diameter, dw, from the head's standard), so the load is spread across the head's ` +
    `${mm(across)} mm ${head.flats ? 'flats' : 'outline'}: that takes the seat as wider than it is, so the ` +
    `pressure under it may be half as much again as shown here, or twice it under a small hexagon head. ` +
    `Add the standard's dw (at least) to the rule set as ${faceName}`
  );
}

/** What a screw can end in, for lengthFor. */
export const ENDS = ['pilot', 'tap', 'thread', 'insert', 'nut'];
// The far end of a joint: how much thread the screw must engage there, and how much room it has before it bottoms out
function endOf(what, fx, into, o) {
  const e = typeof into === 'string' ? { kind: into } : into;
  if (!e || typeof e !== 'object' || Array.isArray(e))
    refuse(
      'fixings.input',
      `${what}: into is what the screw ends in: ${ENDS.map((k) => `'${k}'`).join(', ')}, or { kind, depth, ` +
        `material } (got ${shown(into)})`,
      { field: 'into', got: into },
    );
  const kind = oneOf(what, 'into', e.kind, ENDS),
    through = e.through ?? false,
    rests = [];
  if (typeof through !== 'boolean')
    refuse('fixings.input', `${what}: into.through is true or false (got ${shown(e.through)})`, {
      field: 'into.through',
      got: e.through,
    });
  if (e.depth != null) positive(what, 'into.depth', e.depth);
  if (e.room != null) positive(what, 'into.room', e.room);
  const use = (m, n) => {
    rests.push(rest(cite(m, n), m.figures[n]));
    return figure(what, m, n);
  };
  if (kind === 'insert') {
    const ins = fixingModel(
        `${fx.thread} ${e.length != null ? `x ${positive(what, 'into.length', e.length)} mm ` : ''}insert`,
        {},
        { sets: o.sets },
      ),
      long = use(ins, 'insert_length'),
      rule = DEFAULTS.insert_engagement;
    rests.push(rest('fixings.insert_engagement', rule));
    return {
      kind,
      says: `${a(fx.thread)} insert ${mm(long)} mm long`,
      need: r3(Math.min(rule.value * fx.major, long)),
      room: through ? Infinity : (e.room ?? long),
      tip: 0,
      ends: 'bottom out',
      why:
        `the insert's ${mm(long)} mm: the hole's extra millimetre under it is left for the plastic the insert ` +
        `pushes ahead`,
      rests,
    };
  }
  if (kind === 'nut') {
    const nut = nutOf(what, fx, e.nut ?? 'hex');
    rests.push(...nut.figures.map((n) => rest(cite(fx, n), fx.figures[n])));
    return {
      kind,
      says: `${a(fx.thread)} ${nut.kind === 'hex' ? '' : `${nut.kind} `}nut ${mm(nut.height)} mm high`,
      need: nut.height,
      room: e.room ?? Infinity,
      tip: 0,
      ends: 'stand proud',
      why: "the room given past the nut's seat",
      rests,
    };
  }
  const tip = through ? 0 : DEFAULTS.tip_room.value;
  let need;
  if (kind === 'pilot' && fx.figures.pilot_depth) need = use(fx, 'pilot_depth');
  else {
    const cls = kind === 'pilot' ? 'plastic' : materialClass(what, e.material ?? 'plastic', o.sets).cls;
    rests.push(rest(`engagement.${cls}`, ENGAGEMENT[cls]));
    need = r3(ENGAGEMENT[cls].value * fx.major);
  }
  if (!through) rests.push(rest('fixings.tip_room', DEFAULTS.tip_room));
  const says =
    kind === 'pilot' ? 'a pilot it forms its own thread in' : kind === 'tap' ? 'a tapped hole' : 'a printed thread';
  return {
    kind,
    says: `${says}${e.depth != null ? ` ${mm(e.depth)} mm deep` : ''}`,
    need,
    room: through ? Infinity : (e.depth ?? Infinity),
    tip,
    ends: 'bottom out',
    why: `the hole's ${mm(e.depth ?? 0)} mm less ${mm(tip)} mm at its tip`,
    rests,
  };
}

// A length written in the screw's name ('M3x20 cap'), judged against the joint as each sold length is. The screw
// lengthFor gives back is the shortest sold that fits, so a name that asks another length is told so, in a finding.
// listed: the rule that lists the lengths sold, where the length named is not in it (else null)
function namedLength(l, pick, need, says, listed) {
  const same = Math.abs(l.length - pick.length) < 1e-3,
    fits = l.fits === 'fits';
  const text = !fits
    ? `the length named does not fit: ${l.fits === 'short' ? says.short(l) : says.long(l)}. ${pick.name} is the ` +
      `sold length that fits`
    : same
      ? `${l.name}, the length named, is the shortest sold that fits`
      : listed
        ? `${l.name}, the length named, would fit, but it is not a length sold (${listed}). ${pick.name} is the ` +
          `shortest sold that fits, and is the one given here`
        : `${l.name}, the length named, fits too: it engages ${mm(l.engaged)} mm where ${mm(need)} mm is asked. ` +
          `${pick.name} is the shortest sold that fits, and is the one given here`;
  return finding(fits && !listed ? 'pass' : 'warn', text, 'lengthFor.named', {
    values: { length: l.length, engaged: l.engaged, need, chosen: pick.length },
    refs: { screw: l.name, fits: l.fits, chosen: pick.name, ...(listed ? { sold: false } : {}) },
  });
}

/**
 * The sold length of screw that passes through a stack of parts and engages enough at the far end, without bottoming
 * out or standing proud: the shortest that does. Refused by name where no sold length fits, with the nearest. A screw
 * named with a length ('M3x20 cap') has that length judged too, in a finding (lengthFor.named: it fits, or is short,
 * long or not a length sold, a warning), and the screw given back is still the shortest sold that fits. Into a nut the
 * thread asked is the nut's height and no more, so the shortest screw may end flush with the nut's far face.
 * @param {number | number[]} stack the thicknesses the screw passes through under its head, in order, in mm (a
 * countersunk
 *   screw's length includes its head, so its stack does too)
 * @param {Fixing | string} m a thread or a screw ('M3', 'M3 button'): its head form is the model's, else cap
 * @param {{ into: string | { kind: string, depth?: number, room?: number, through?: boolean, material?: string,
 * nut?: string, length?: number }, head?: string, washer?: boolean, sunk?: number, sets?: object }} o
 *   into: what the screw ends in: 'pilot', 'tap', 'thread' (a printed one), 'insert' or 'nut', or the same with its
 *   depth (a blind hole's), room (how far the screw may go past where its thread starts), through (it may come out
 *   the far side), material (a tapped or printed thread's), nut (hex, square, lock) or length (another insert's);
 *   washer: a plain washer under the head; sunk: how far the head's seat lies under the first face (a counterbore's
 *   depth)
 * @returns {{ name: string, thread: string, head: string, length: number, grip: number, engaged: number, need: number,
 * room: number | null, spare: number | null, depth: number | null, into: string,
 *   lengths: { length: number, name: string, engaged: number, fits: 'short' | 'fits' | 'long' }[], rests: object[],
 *   findings: object[] }} grip: what the screw passes before its thread engages; engaged: thread in the far end; room:
 *   how far it may go (null: no limit); spare: room left past its tip; depth: for a blind hole not given a depth, the
 *   depth to draw; lengths: every sold length with its verdict
 */
export function lengthFor(stack, m, o = {}) {
  const what = 'lengthFor';
  options(what, o, "{ into: 'insert' }");
  const parts = Array.isArray(stack) ? stack : [stack];
  if (!parts.length || !parts.every((t) => isNum(t) && t > 0))
    refuse(
      'fixings.input',
      `${what}: the stack is the thicknesses the screw passes through, each above 0 mm: 6 or [3, 6] (got ` +
        `${shown(stack)})`,
      { field: 'input' },
    );
  const fx = fixingOf(what, m, { ...o, anyLength: true });
  if (!['thread', 'screw'].includes(fx.item))
    refuse(
      'fixings.kind',
      `${what}: ${fx.name} is ${a(fx.item)}, not a screw: give the thread or the screw ('${fx.thread}', '` +
        `${fx.thread} button')`,
      { field: 'input' },
    );
  const form = o.head ?? fx.head?.form ?? (fx.made.heads.includes('cap') ? 'cap' : fx.made.heads[0]);
  if (form === 'set')
    refuse(
      'fixings.kind',
      `${what}: a set screw clamps nothing between a head and a thread: its length is the hole's`,
      {
        field: 'sizes',
      },
    );
  headOf(what, fx, form);
  if (o.into == null)
    refuse(
      'fixings.input',
      `${what}: give into, what the screw ends in: ${ENDS.map((k) => `'${k}'`).join(', ')}, or { kind, ` +
        `depth, material }`,
      { field: 'sizes' },
    );
  const end = endOf(what, fx, o.into, o),
    rests = [...end.rests];
  if (o.sunk != null && !(isNum(o.sunk) && o.sunk >= 0))
    refuse(
      'fixings.input',
      `${what}: sunk is how far the head's seat lies under the first face, 0 mm or more (got ${shown(o.sunk)})`,
      { field: 'sunk', got: o.sunk },
    );
  if (o.washer != null && typeof o.washer !== 'boolean')
    refuse('fixings.input', `${what}: washer is true or false (got ${shown(o.washer)})`, {
      field: 'washer',
      got: o.washer,
    });
  let washer = 0;
  if (o.washer) {
    if (!fx.made.washer)
      refuse('fixings.rule', `${what}: ${fx.thread} has no washer in its rule set (${fx.set})`, { field: 'rules' });
    washer = figure(what, fx, 'washer_thickness');
    rests.push(rest(cite(fx, 'washer_thickness'), fx.figures.washer_thickness));
  }
  const total = parts.reduce((s, t) => s + t, 0),
    grip = r3(total + washer - (o.sunk ?? 0));
  if (!(grip > 0))
    refuse(
      'fixings.fit',
      `${what}: a seat sunk ${mm(o.sunk)} mm is deeper than the ${mm(total)} mm stack it is in: nothing is ` +
        `left under the head`,
      { field: 'sizes' },
    );
  // (a printed screw is printed to any whole millimetre)
  const sold = fx.printed ? Array.from({ length: 300 }, (_, i) => i + 1) : fx.figures.lengths?.value;
  if (!Array.isArray(sold) || !sold.every(isNum))
    refuse(
      'fixings.rule',
      `${what}: ${fx.thread} lists no lengths in its rule set (${fx.set}), so none can be chosen: the length ` +
        `wanted is between ${mm(r3(grip + end.need))} mm` +
        (Number.isFinite(end.room) ? ` and ${mm(r3(grip + end.room - end.tip))} mm` : ' and as long as you like'),
      { field: 'rules' },
    );
  if (!fx.printed) rests.push(rest(cite(fx, 'lengths'), fx.figures.lengths));
  const most = end.room - end.tip,
    verdict = (L) => (L - grip < end.need - 1e-9 ? 'short' : L - grip > most + 1e-9 ? 'long' : 'fits'),
    name = (L) => `${screwName(fx, L, form)}${fx.printed ? ' printed' : ''}`;
  const lengths = sold.map((L) => ({ length: L, name: name(L), engaged: r3(Math.max(L - grip, 0)), fits: verdict(L) })),
    pick = lengths.find((l) => l.fits === 'fits'),
    below = lengths.filter((l) => l.fits === 'short').at(-1),
    above = lengths.find((l) => l.fits === 'long');
  if (most < end.need - 1e-9)
    refuse(
      'fixings.fit',
      `${what}: ${end.says} leaves ${mm(r3(most))} mm of room for the screw (${end.why}) where ` +
        `${mm(end.need)} mm of thread is asked: no length can do both. Deepen the far end to ` +
        `${mm(r3(end.need + end.tip))} mm or more`,
      { field: 'sizes' },
    );
  const short = (l) =>
      l.length <= grip
        ? `${l.name} does not reach through the ${mm(grip)} mm stack`
        : `${l.name} would engage ${mm(l.engaged)} mm where ${mm(end.need)} mm is asked`,
    long = (l) => `${l.name} would ${end.ends}: ${mm(l.engaged)} mm into ${mm(r3(most))} mm of room (${end.why})`;
  const job = `${mm(grip)} mm of stack into ${end.says}`;
  if (!pick) {
    const miss = (l) => r3(l === below ? grip + end.need - l.length : l.length - grip - most),
      nearest = !below ? above : !above ? below : miss(below) <= miss(above) ? below : above;
    refuse(
      'fixings.fit',
      `${what}: no ${fx.thread} ${form} screw that is sold fits ${job}: ` +
        `${[below && short(below), above && long(above)].filter(Boolean).join(', and ')}. The nearest is ` +
        `${nearest.name}: change the stack or the far end by ${mm(miss(nearest))} mm, or use a length of ` +
        `${mm(r3(grip + end.need))} mm` +
        (Number.isFinite(most) ? ` to ${mm(r3(grip + most))} mm` : ' or more') +
        ` from another list (fixingModel's { anyLength: true })`,
      { field: 'sizes' },
    );
  }
  const out = [
    finding(
      'pass',
      `${pick.name} fits ${job}: it engages ${mm(pick.engaged)} mm where ${mm(end.need)} mm is asked` +
        (Number.isFinite(most) ? `, with ${mm(r3(most - pick.engaged))} mm to spare before it would ${end.ends}` : ''),
      'lengthFor.chosen',
      {
        values: { length: pick.length, grip, engaged: pick.engaged, need: end.need },
        refs: { thread: fx.thread, screw: pick.name, into: end.kind },
      },
    ),
  ];
  if (fx.item === 'screw' && isNum(fx.length)) {
    const L = fx.length,
      named = { length: L, name: name(L), engaged: r3(Math.max(L - grip, 0)), fits: verdict(L) },
      isSold = sold.some((x) => Math.abs(x - L) < 1e-3);
    // (a printed screw is printed at any length, so none of its lengths is one that is not sold)
    out.push(namedLength(named, pick, end.need, { short, long }, isSold || fx.printed ? null : cite(fx, 'lengths')));
  }
  if (above)
    out.push(
      finding('info', long(above), 'lengthFor.longer', {
        values: { length: above.length, engaged: above.engaged, room: r3(most) },
      }),
    );
  if (below)
    out.push(
      finding('info', short(below), 'lengthFor.shorter', {
        values: { length: below.length, engaged: below.engaged, need: end.need },
      }),
    );
  const blind =
      ['pilot', 'tap', 'thread'].includes(end.kind) &&
      !Number.isFinite(end.room) &&
      !(typeof o.into === 'object' && o.into.through),
    depth = blind ? r3(pick.engaged + DEFAULTS.tip_room.value) : null;
  if (blind)
    out.push(
      finding(
        'info',
        `draw its blind hole ${mm(depth)} mm deep or more: the ${mm(pick.engaged)} mm the screw goes in and ` +
          `${mm(DEFAULTS.tip_room.value)} mm at its tip`,
        'lengthFor.depth',
        { values: { depth } },
      ),
    );
  return {
    name: pick.name,
    thread: fx.thread,
    head: form,
    length: pick.length,
    grip,
    engaged: pick.engaged,
    need: end.need,
    room: Number.isFinite(most) ? r3(most) : null,
    spare: Number.isFinite(most) ? r3(most - pick.engaged) : null,
    depth,
    into: end.kind,
    lengths,
    rests,
    findings: out,
  };
}

// ---------- screws as a group, under a load ----------
const xyz = (what, k, v, n) => {
  if (!(Array.isArray(v) && v.length >= 2 && v.length <= n && v.every(isNum)))
    refuse('fixings.input', `${what}: ${k} is ${n === 3 ? '[x, y, z]' : '[x, y]'} in numbers (got ${shown(v)})`, {
      field: k,
      got: v,
    });
  return [v[0], v[1], v[2] ?? 0];
};
const crossed = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];

/**
 * A load shared between a group of screws that stand side by side, by the elastic method about the group's centroid:
 * the force across the joint shared equally, a twist about the screws' axis shared in proportion to each screw's
 * distance from the centroid, the pull along the screws shared equally, and a moment that tips the joint by tension
 * growing with the distance from the centroid. Screws in one line (or one alone) cannot share a moment about that line
 * by tension: the part tips about the edge of the face it is clamped by, `pivot` from the line, and the screws hold it.
 * @param {number[][]} places each screw's place across the joint, [x, y] in mm; the screws stand along z
 * @param {{ force?: number[], moment?: number[], at?: number[], pivot?: number }} [o]
 *   force: [x, y, z] in N on the part the screws hold, z along the screws, positive pulling it off the joint;
 *   moment: [x, y, z] in N·mm on that part, about `at`; at: where the force acts, [x, y] or [x, y, z] in mm, z the
 *   height off the joint's face (default the centroid); pivot: for screws in a line, how far the clamped face
 *   reaches past the line, in mm
 * @returns {{ count: number, centroid: number[], polar: number, line: boolean, screws: { at: number[], shear: number,
 * tension: number, across: number[] }[], turns: number | null, rests: object[] }}
 *   polar: the sum of the squared distances from the centroid, mm²; screws: each one's shear (N, across the joint) and
 *   tension (N, along it: under 0, the load presses that screw's parts together); turns: a twist one screw alone
 *   cannot hold by shear, in N·mm (it holds by friction only), null when it rounds to 0 at the whole N·mm
 */
export function screwGroup(places, o = {}) {
  const what = 'screwGroup';
  if (!Array.isArray(places) || !places.length)
    refuse(
      'fixings.input',
      `${what}: places lists each screw's [x, y] across the joint, in mm (got ${shown(places)})`,
      { field: 'places', got: places },
    );
  options(what, o, '{ force: [0, 0, 20], at: [12, 0] }');
  const P = places.map((p, i) => xyz(what, `places[${i}]`, p, 2)),
    n = P.length,
    c = [P.reduce((t, p) => t + p[0], 0) / n, P.reduce((t, p) => t + p[1], 0) / n, 0];
  const F = o.force != null ? xyz(what, 'force', o.force, 3) : [0, 0, 0],
    M0 = o.moment != null ? xyz(what, 'moment', o.moment, 3) : [0, 0, 0],
    A = o.at != null ? xyz(what, 'at', o.at, 3) : c;
  if (o.pivot != null)
    positive(what, 'pivot (how far the clamped face reaches past the line of screws, in mm)', o.pivot);
  const M = crossed([A[0] - c[0], A[1] - c[1], A[2]], F).map((m, k) => m + M0[k]); // N mm about the centroid
  const r = P.map((p) => [p[0] - c[0], p[1] - c[1]]),
    Sxx = r.reduce((t, q) => t + q[0] * q[0], 0),
    Syy = r.reduce((t, q) => t + q[1] * q[1], 0),
    Sxy = r.reduce((t, q) => t + q[0] * q[1], 0),
    polar = Sxx + Syy;
  const det = Sxx * Syy - Sxy * Sxy,
    line = det <= 1e-9 * Math.max(polar * polar, 1);
  // tension: the pull shared, and Σ P (y, -x) = (Mx, My) taken by a plane of tension through the centroid
  let tension;
  if (!line) {
    const b = (-M[1] * Syy - M[0] * Sxy) / det,
      cc = (M[0] * Sxx + M[1] * Sxy) / det;
    tension = r.map(([x, y]) => F[2] / n + b * x + cc * y);
  } else {
    const far = r.reduce((m, q) => (Math.hypot(...q) > Math.hypot(...m) ? q : m), [0, 0]),
      l = Math.hypot(...far),
      u = l > 1e-9 ? [far[0] / l, far[1] / l] : [1, 0],
      w = [u[1], -u[0]];
    const s = r.map((q) => q[0] * u[0] + q[1] * u[1]),
      S2 = s.reduce((t, x) => t + x * x, 0),
      along = M[0] * w[0] + M[1] * w[1],
      about = l > 1e-9 ? M[0] * u[0] + M[1] * u[1] : Math.hypot(M[0], M[1]);
    if (Math.abs(about) > 1e-9 && o.pivot == null)
      refuse(
        'fixings.fit',
        `${what}: the screws stand in one line${n === 1 ? ' (there is one)' : ''}, and ` +
          `${saysTorque(Math.abs(about))} tips the part about it: give pivot, how far the clamped face ` +
          `reaches past the line in mm`,
        { field: 'sizes' },
      );
    tension = s.map(
      (x) =>
        F[2] / n + (S2 > 1e-9 ? (along * x) / S2 : 0) + (Math.abs(about) > 1e-9 ? Math.abs(about) / (n * o.pivot) : 0),
    );
  }
  const screws = r.map(([x, y], i) => {
    const across = polar > 1e-9 ? [F[0] / n - (M[2] * y) / polar, F[1] / n + (M[2] * x) / polar] : [F[0] / n, F[1] / n];
    return { at: [P[i][0], P[i][1]], shear: Math.hypot(...across), tension: tension[i], across };
  }); // (not rounded: a check rounds what it prints)
  const twist = n0(Math.abs(M[2])); // N·mm, as said: a twist that rounds to nothing is none
  return {
    count: n,
    centroid: [r3(c[0]), r3(c[1])],
    polar: r3(polar),
    line,
    screws,
    turns: polar > 1e-9 || !twist ? null : twist,
    rests: [
      {
        name: 'the elastic method, in shear',
        value: 'P/n and M d / Σd² about the centroid',
        kind: 'spec',
        source:
          'Eccentrically loaded bolt groups, the elastic method: ' +
          'https://steelcalculator.pages.dev/reference/bolt-group-capacity/ (read 2026-11-15)',
      },
      {
        name: 'the elastic method, in tension',
        value: 'a plane of tension through the centroid',
        kind: 'estimate',
        source:
          "No source read: a moment shared as the shear is, each screw's pull growing with its distance from " +
          'the centroid, which holds while the clamped parts stay pressed together. A joint that opens tips ' +
          'about its edge and loads its far screws more',
      },
    ],
  };
}

/**
 * One screw of a joint under its share of a load: how many times that load it holds before the screw yields, the
 * internal thread strips, and the clamped parts slip, at its preload. The screw takes its preload and the whole pull
 * on it (a printed part is far softer than a steel screw, so little of the pull goes into easing the clamp), with
 * its shear, against its proof load; the thread takes the same pull and preload against its stripping load; the clamp
 * is eased by the whole pull for slipping, the safe side each time. The thread's margin is its stripping load over the
 * preload and the pull together. With no torque given, the preload is the most that leaves the thread
 * fixings.load_margin times the preload and the pull, within the seat's take over fixings.load_margin and three
 * quarters of the proof load, and the torque for it is said: a stripping load is an estimate, and the clamp a torque
 * gives scatters by a quarter to a third, so the preload is held to at most half the stripping load.
 * @param {Fixing | string} m @param {{ tension?: number, shear?: number, depth?: number, material?: string | object,
 * hole?: number | object, end?: string, torque?: number, most?: number, K?: number, friction?: number,
 * screw?: 'steel' | 'stainless', proof?: number, sets?: object }} o
 *   tension, shear: the screw's share, in N; depth and material: the thread engaged and what it is in (a pilot, tap or
 *   printed thread), and hole: the hole it is in, as stripping takes it; or end: 'insert' or 'nut' where the thread is
 *   metal; torque: the tightening torque given, N·mm;
 *   most: the most clamp force the seat under the head takes, N; friction: between the clamped parts (default
 *   fixings.clamp_friction)
 * @returns {{ thread: string, tension: number, shear: number, preload: { force: number, torque: number,
 * given: boolean }, proof: number, strip: number | null,
 *   margins: { screw: number, thread: number | null, slip: number | null }, margin: number, governs: string, rests:
 *   object[], findings: object[] }} margins: how many times the load each holds, the thread's counting the preload with
 *   the pull (null: not checked); margin: the least of the screw's and the thread's
 */
export function screwLoad(m, o = {}) {
  const what = 'screwLoad';
  options(what, o, "{ tension: 20, depth: 5, material: 'pla' }");
  const fx = notPrinted(what, fixingOf(what, m, o)),
    num = (k, v) => {
      if (v != null && !(isNum(v) && v >= 0))
        refuse('fixings.input', `${what}: ${k} is a number of N, 0 or more (got ${shown(v)})`, { field: k, got: v });
      return v ?? 0;
    };
  const T = Math.max(0, isNum(o.tension) ? o.tension : num('tension', o.tension)),
    S = num('shear', o.shear),
    mu = o.friction ?? DEFAULTS.clamp_friction.value;
  if (!(isNum(mu) && mu > 0))
    refuse('fixings.input', `${what}: friction is a number above 0 (got ${shown(o.friction)})`, {
      field: 'friction',
      got: o.friction,
    });
  if (o.most != null) positive(what, 'most (the clamp force the seat takes, in N)', o.most);
  const threaded = o.material != null,
    st = threaded
      ? stripping(fx, {
          depth: o.depth,
          material: o.material,
          hole: o.hole,
          sets: o.sets,
          screw: o.screw,
          proof: o.proof,
        })
      : null;
  if (!threaded && o.hole != null)
    refuse(
      'fixings.input',
      `${what}: a hole is for a thread in a material: give the material too ({ material: 'pla' })`,
      { field: 'sizes' },
    );
  if (!threaded && o.end != null) oneOf(what, 'end', o.end, ['insert', 'nut']);
  const pr0 = preload(fx, { force: 1, K: o.K, screw: o.screw, proof: o.proof, sets: o.sets }),
    P = pr0.proof,
    K = pr0.K,
    d = fx.major,
    want = DEFAULTS.load_margin.value;
  let pre;
  if (o.torque != null) {
    const p = preload(fx, {
      torque: o.torque,
      K: o.K,
      screw: o.screw,
      proof: o.proof,
      sets: o.sets,
    });
    pre = { force: p.force, torque: p.torque, given: true };
  } else {
    const F = Math.max(
        0,
        Math.min((o.most ?? Infinity) / want, DEFAULTS.preload_share.value * P, st ? st.strip / want - T : Infinity),
      ),
      // (the thread left want times the preload and the pull: at most half its stripping load; the torque rounded down
      // to ten N·mm, a hundredth of a N·m)
      t = Math.floor((K * d * F) / 10 + 1e-9) * 10;
    pre = { force: n1(t / (K * d)), torque: t, given: false };
  }
  const Fp = pre.force,
    a2 = T * T + 3 * S * S,
    b2 = 2 * Fp * T,
    c2 = Fp * Fp - P * P;
  const screwK = Fp >= P ? 0 : a2 > 0 ? (-b2 + Math.sqrt(b2 * b2 - 4 * a2 * c2)) / (2 * a2) : Infinity;
  const threadK = !st ? null : Fp + T > 0 ? st.strip / (Fp + T) : Infinity,
    slipK = S > 0 ? (mu * Fp) / (S + mu * T) : null;
  const margin = Math.min(screwK, threadK ?? Infinity),
    governs = threadK != null && threadK <= screwK ? 'thread' : 'screw';
  // the verdicts: under 1 the joint fails, under fixings.load_margin it warns; the slip by friction likewise
  const level = margin < 1 ? 'fail' : margin < want ? 'warn' : 'pass',
    slipLevel = slipK != null && slipK >= want ? 'pass' : 'warn';
  const sums = { fx, o, T, S, K, P, pre, st, screwK, threadK, margin, governs, want, level };
  const out = [
    finding(level, screwLoadSays(sums), 'screwLoad.margin', {
      values: {
        tension: n1(T),
        shear: n1(S),
        preload: pre.force,
        torque: pre.torque,
        proof: P,
        strip: st?.strip ?? null,
        screw: screwK === Infinity ? null : n2(screwK),
        thread: threadK == null || threadK === Infinity ? null : n2(threadK),
        margin: margin === Infinity ? null : n2(margin),
      },
    }),
  ];
  // (a hole that leaves shallow teeth, as stripping says)
  if (st) out.push(...st.findings.filter((f) => f.code === 'stripping.hole'));
  if (slipK != null)
    out.push(
      finding(slipLevel, screwSlipSays({ Fp: pre.force, S, slipK, mu, want }), 'screwLoad.slip', {
        values: { slip: n2(slipK), friction: mu },
      }),
    );
  return {
    thread: fx.thread,
    tension: n1(T),
    shear: n1(S),
    preload: pre,
    proof: P,
    strip: st?.strip ?? null,
    margins: {
      screw: screwK === Infinity ? Infinity : n2(screwK),
      thread: threadK == null ? null : threadK === Infinity ? Infinity : n2(threadK),
      slip: slipK == null ? null : n2(slipK),
    },
    margin: margin === Infinity ? Infinity : n2(margin),
    governs,
    rests: [
      ...(st ? st.rests : []),
      ...pr0.rests,
      ...(slipK != null && o.friction == null ? [rest('fixings.clamp_friction', DEFAULTS.clamp_friction)] : []),
      rest('fixings.load_margin', DEFAULTS.load_margin),
    ],
    findings: out,
  };
}

// screwLoad's findings in words, each from the sums it reads (screwLoad's `sums`)
// A margin as said: a number, or "any number of" where nothing loads it
const timesSays = (x) => (x === Infinity ? 'any number of' : mm(n2(x)));
// The joint's load, its clamp, its thread and its screw, and how many times over it holds
function screwLoadSays(sums) {
  const { fx, T, S, P, screwK, margin, governs, want, level } = sums;
  const holds =
    margin === Infinity
      ? 'Nothing pulls on it'
      : `It holds ${timesSays(margin)} times ` +
        (governs === 'thread' ? 'the preload and the load' : 'the load') +
        `, the ${governs} first`;
  return (
    `${a(fx.thread)} screw with ${mm(n1(T))} N of pull and ${mm(n1(S))} N of shear, ${screwClampSays(sums)}: ` +
    `${screwThreadSays(sums)}; the screw yields at ${timesSays(screwK)} times it (proof load ${mm(P)} N). ` +
    holds +
    (level === 'pass' ? '' : `, where the kit asks ${want} times`)
  );
}
// The clamp force, the torque for it and what it rests on
function screwClampSays({ o, K, pre, st }) {
  return (
    `clamped with ${mm(pre.force)} N (${bracketTorque(pre.torque)}` +
    (pre.given ? '' : ', the torque to tighten to') +
    `, T = K d F with K = ${mm(K)}${o.K == null ? ', an estimate' : ''}; the clamp a torque gives scatters by ` +
    `a quarter to a third` +
    (pre.given || !st
      ? ''
      : ", so the preload is held to at most the thread's stripping load over fixings.load_margin") +
    `)`
  );
}
// What the thread is in, and how many times over it holds the preload and the pull
function screwThreadSays({ o, pre, st, threadK }) {
  if (st)
    return (
      `its thread in ${st.material} strips at about ${mm(st.strip)} N (an estimate: ${st.shear} MPa in shear` +
      (st.hole ? '' : ", over the standard's full tooth as no hole was given") +
      `), ` +
      (pre.force >= st.strip
        ? 'under the preload alone'
        : `${timesSays(threadK)} times the preload and this pull together`)
    );
  if (o.end === 'insert')
    return "its thread is in a brass insert, whose hold in the plastic is its maker's figure and not checked here";
  if (o.end === 'nut') return "its thread is in a steel nut, not checked here: the screw's proof load stands for it";
  return 'nothing says what its thread is in, so the thread is not checked';
}
// The clamp against the shear, by friction
function screwSlipSays({ Fp, S, slipK, mu, want }) {
  return (
    `the clamp of ${mm(Fp)} N, eased by the pull, holds the ${mm(n1(S))} N of shear by friction ` +
    `${mm(n2(slipK))} times over (fixings.clamp_friction ${mm(mu)}, an estimate)` +
    (slipK >= want ? '' : `: under ${want} times the parts may slip until the screw bears on its hole`)
  );
}
