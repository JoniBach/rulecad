// Printed bolts: a screw printed with its thread, standing on its head, as a fixing with a strength of its own. Its
// thread is threadModel's (refused below the smallest pitch the printer resolves, naming the smallest that prints), and
// its strength is the plastic's: the bolt breaks in tension across its root, or its teeth shear off in the nut, or its
// head shears off its shank, whichever comes first. A printed bolt goes in a printed nut (or a thread printed in the
// part), each taking half the printer's thread_gap, or in a bought steel nut, the bolt then taking the whole gap. It is
// named as a screw with the word printed: 'M8x20 hex printed'. Units: mm, N, MPa, grams.
import jscad from '@jscad/modeling';
import { DEFAULTS, fixingOf, nutOf, cite, rest, finding, positive, oneOf, mm, r3, a } from './model.mjs';
import { optionsOf } from './holes.mjs';
import { materialOf, weakest } from './strength.mjs';
import { n1, n2, refuse, shown, materialClass } from './util.mjs';
import { threadModel } from './threads.mjs';
import { screwModel, screw } from './hardware.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3)
 */

const { translate, rotateX } = jscad.transforms;

// (a plain word's article: model's a() is for thread names)
const an = (w) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;
/** What a printed bolt can go in: a printed nut or a thread printed in the part (half the gap each), or a standard
 * thread, 'steel': a bought nut, a heat-set insert or a tapped hole (the bolt takes the whole gap). */
export const BOLT_NUTS = ['printed', 'steel'];

// The area of a circle of radius r less the segment past a chord f from its centre (a bolt lying on its side, on its
// flat)
const segmentless = (r, f) =>
  f == null || f >= r ? Math.PI * r * r : Math.PI * r * r - (r * r * Math.acos(f / r) - f * Math.sqrt(r * r - f * f));

/**
 * @typedef {{ kind: 'printed-bolt', name: string, thread: string, head: string, length: number,
 * nut: 'printed' | 'steel', axis: 'x' | 'y' | 'z', material: string,
 *   root: number, rootArea: number, engaged: number, tension: { strength: number, load: number, rule: string }, strip:
 *   { area: number, shear: number, load: number, boltArea: number, nutArea: number | null, teeth: 'bolt' | 'nut',
 *   boltShear: number, nutMaterial: string | null },
 *   headShear: number | null, breaking: number,
 *   governs: 'tension' | 'strip' | 'head', load: number | null, margin: number | null, grams: number, threaded: object,
 *   rests: object[], findings: object[] }} PrintedBolt root: the bolt's root diameter as drawn, mm; rootArea: its
 *   section there (less its flat, lying), mm²; engaged: thread in the nut, mm; tension: the plastic's strength the root
 *   is pulled at (across its layers standing, along them lying) and the load it breaks at, N; strip: the shear area of
 *   the weaker teeth (area: the bolt's, boltArea, or a printed nut's own, nutArea, each from the teeth as drawn and
 *   how far they overlap; teeth: which), the shear strength and the load they shear at; boltShear: the bolt's own shear
 *   strength; nutMaterial: what a printed nut's teeth are in where it is not the bolt's plastic, else null; headShear:
 *   the load that shears the head off the shank; breaking: the least of the three, N, governs: which
 */

/**
 * A printed bolt's strength: the load along it that breaks it, from the plastic's strength by how it prints, and that
 * load against the one it carries. Standing on its head (axis z, the way it prints with no support), the pull goes
 * across its layers; lying on a flat (axis x or y), along them.
 * @param {string | object} m a screw's name or model ('M8x20 hex printed', or 'M8x20 hex'), or a thread with
 * { length, head }
 * @param {{ material?: string | object, printer?: object, nut?: 'printed' | 'steel', nutMaterial?: string | object,
 * depth?: number,
 * axis?: 'x' | 'y' | 'z', load?: number, length?: number, head?: string,
 *   gap?: number, sets?: object }} [o]
 *   material: the plastic (default PLA); nut: printed (a printed nut or a thread printed in the part, the default) or
 *   steel (a standard thread: a bought nut, a heat-set insert or a tapped hole); nutMaterial: what a printed nut, or
 *   the part its thread is printed in, is made of (default the bolt's plastic): each side's teeth shear at their own
 *   strength, and a metal's outlast the bolt's; depth: thread engaged in the nut, mm
 *   (default the thread's hex nut height); axis: how it prints, z standing on its head (the default), or x or y lying
 *   on a flat; load: the pull along it, N, held to fixings.load_margin; gap: in place of the printer's thread_gap
 * @returns {PrintedBolt}
 */
export function printedBoltModel(m, o = {}) {
  const what = 'printedBoltModel';
  optionsOf(what, o, "{ material: 'pla', load: 100 }");
  const fx = fixingOf(what, m, { ...o, anyLength: true });
  if (!['screw', 'thread'].includes(fx.item))
    refuse(
      'fixings.kind',
      `${what}: ${fx.name} is ${an(fx.item)}, not a bolt: name a screw ('${fx.thread}x20 hex printed')`,
      { field: 'input' },
    );
  const nut = oneOf(what, 'nut', o.nut ?? 'printed', BOLT_NUTS),
    axis = oneOf(what, 'axis', o.axis ?? 'z', ['x', 'y', 'z']),
    mat = materialOf(what, o.material ?? 'pla', o.sets);
  if (mat.cls !== 'plastic')
    refuse(
      'fixings.kind',
      `${what}: ${mat.name} is ${an(mat.cls)}, not a plastic: a printed bolt is printed in a plastic (pla, ` +
        `petg, or a plastic's rule set)`,
      { field: 'input' },
    );
  if (o.nutMaterial != null && nut !== 'printed')
    refuse(
      'fixings.input',
      `${what}: nutMaterial is what a printed nut's teeth are in: a standard thread (nut 'steel') outlasts the bolt's`,
      { field: 'nutMaterial', got: shown(o.nutMaterial) },
    );
  // (the class alone, plastic, names no other plastic than the bolt's)
  const nutRead = o.nutMaterial == null ? null : materialClass(what, o.nutMaterial, o.sets),
    nutPlastic =
      nutRead?.cls === 'plastic' && nutRead.name
        ? materialOf(what, typeof o.nutMaterial === 'string' ? nutRead.name : o.nutMaterial, o.sets)
        : null,
    nutMetal = nutRead != null && nutRead.cls !== 'plastic';
  const form = o.head ?? fx.head?.form ?? (fx.made.heads.includes('hex') ? 'hex' : fx.made.heads[0]),
    sc = screwModel(fx, {
      length: o.length ?? fx.length ?? undefined,
      head: form,
      anyLength: true,
      ...(fx.printed ? { material: o.material ?? 'pla', sets: o.sets } : {}),
    }); // (a printed name is weighed in its plastic by screwModel)
  const out = [],
    rests = [];
  // Its thread, as it prints: refused where the printer cannot resolve the pitch, naming the smallest thread that
  // prints
  const shank = r3(sc.length - sc.sink),
    t = threadModel(fx, {
      what,
      length: shank,
      printer: o.printer,
      sets: o.sets,
      mate: nut === 'printed' ? 'printed' : 'bought',
      gap: o.gap,
      top: '-z',
      axis,
      flat: axis !== 'z' ? true : undefined,
    });
  rests.push(...t.rests);
  out.push(...t.findings); // (its overlap with the nut too: a shallow overlap is warned of, and strips the teeth first)
  const depth =
    o.depth != null ? positive(what, 'depth (thread engaged in the nut)', o.depth) : nutOf(what, fx, 'hex').height;
  if (o.depth == null) rests.push(rest(cite(fx, 'nut_height'), fx.figures.nut_height));
  // Tension across the root as drawn: standing, the pull goes across the layers; lying, along them
  const root = t.drawn.minor,
    rootArea = segmentless(root / 2, t.flat),
    w = weakest(mat),
    sTension = axis === 'z' ? w.f : mat.strength,
    tensionLoad = sTension.value * rootArea;
  rests.push(rest(sTension.name, sTension));
  // The teeth in the nut, as drawn: the bolt's shear along the cylinder through the nut's tips, the nut's along the
  // one through the bolt's tips, each over the width a tooth has there (threadModel's shear). A printed pair overlaps
  // well under the standard's full tooth, so this is far less than the handbook's 0.75 π D1 Le. With no overlap the
  // teeth hold nothing (threadModel fails the pair)
  const P = fx.pitch,
    d = fx.major,
    ratio = DEFAULTS.shear_ratio.value,
    tau = w.f.value * ratio,
    sh = t.shear ?? { plane: 0, width: 0, matePlane: 0, mateWidth: 0 };
  const boltArea = (Math.PI * sh.plane * depth * sh.width) / P,
    nutArea = nut === 'printed' ? (Math.PI * sh.matePlane * depth * sh.mateWidth) / P : null,
    // (each side at its own shear strength; a metal's teeth outlast any plastic's)
    nutWeak = nutPlastic ? weakest(nutPlastic).f : null,
    nutTau = nutMetal ? Infinity : nutWeak ? nutWeak.value * ratio : tau,
    teeth = nutArea != null && nutTau * nutArea < tau * boltArea ? 'nut' : 'bolt',
    stripArea = teeth === 'nut' ? /** @type {number} */ (nutArea) : boltArea,
    stripTau = teeth === 'nut' ? nutTau : tau,
    stripLoad = stripTau * stripArea;
  if (nutWeak) rests.push(rest(nutWeak.name, nutWeak));
  rests.push(rest(w.f.name, w.f), rest('fixings.shear_ratio', DEFAULTS.shear_ratio));
  // The head off its shank: a cylinder the bolt's diameter, the head's height tall, across the layers
  const headShear = form === 'set' ? null : tau * Math.PI * d * Math.max(sc.headHeight, 1e-9);
  const caps = { tension: tensionLoad, strip: stripLoad, ...(headShear != null ? { head: headShear } : {}) };
  const governs = /** @type {'tension' | 'strip' | 'head'} */ (Object.entries(caps).sort((x, y) => x[1] - y[1])[0][0]),
    breaking = caps[governs];
  // (the numbers the sentence reads: the verdict, governs, is chosen above)
  const nutMaterial =
      nutRead && (nutPlastic ? nutPlastic.name !== mat.name : nutMetal) ? (nutRead.name ?? nutRead.cls) : null,
    sums = {
      fx,
      mat,
      axis,
      w,
      root,
      rootArea,
      sTension,
      tensionLoad,
      depth,
      nut,
      nutMaterial,
      sh,
      t,
      teeth,
      stripArea,
    };
  Object.assign(sums, { tau: stripTau, stripLoad, headShear, headHeight: sc.headHeight, governs, breaking });
  out.push(
    finding('info', boltStrengthSays(sums), 'bolt.strength', {
      values: {
        breaking: n1(breaking),
        tension: n1(tensionLoad),
        strip: n1(stripLoad),
        head: headShear != null ? n1(headShear) : null,
        governs,
        stripArea: n2(stripArea),
        boltArea: n2(boltArea),
        nutArea: nutArea != null ? n2(nutArea) : null,
        overlap: t.overlap,
        width: sh.width,
        plane: sh.plane,
        area: 'π D Le w / P on the drawn teeth',
      },
      refs: {
        thread: fx.thread,
        material: mat.name,
        nut,
        ...(nutMaterial ? { nutMaterial } : {}),
        axis,
        kind: 'estimate',
      },
    }),
  );
  const load = o.load != null ? positive(what, 'load (the pull along the bolt, in N)', o.load) : null,
    want = DEFAULTS.load_margin.value;
  let margin = null;
  if (load != null) {
    margin = n2(breaking / load);
    rests.push(rest('fixings.load_margin', DEFAULTS.load_margin));
    out.push(
      finding(
        margin >= want ? 'pass' : margin >= 1 ? 'warn' : 'fail',
        boltLoadSays({ load, margin, want, governs }),
        'bolt.load',
        { values: { load, margin, breaking: n1(breaking) } },
      ),
    );
  }
  if (nut === 'steel')
    out.push(
      finding(
        'info',
        `in a standard thread (a bought steel nut, a heat-set insert or a tapped hole), the printed bolt ` +
          `takes the whole of the thread's gap and the nut's teeth hold: the bolt's teeth shear first`,
        'bolt.nut',
        { values: { nut } },
      ),
    );
  // Its mass: the outline screwModel weighs, at the plastic's density
  if (!mat.density)
    refuse('fixings.rule', `${what}: ${mat.name} has no density in its rule set, so the bolt cannot be weighed`, {
      field: 'rules',
    });
  const grams = fx.printed ? sc.mass : r3((sc.mass / DEFAULTS.steel_density.value) * mat.density.value);
  rests.push(rest(mat.density.name, mat.density));
  const name = fx.printed ? sc.name : `${sc.name} printed`;
  out.push(
    finding('info', `${name} weighs ${mm(grams)} g of ${mat.name}, an estimate from its outline`, 'bolt.mass', {
      values: { grams },
    }),
  );
  return {
    kind: 'printed-bolt',
    name,
    thread: fx.thread,
    head: form,
    length: sc.length,
    nut,
    axis,
    material: mat.name,
    root,
    rootArea: n2(rootArea),
    engaged: depth,
    tension: { strength: sTension.value, load: n1(tensionLoad), rule: sTension.name },
    strip: {
      area: n2(stripArea),
      shear: n2(stripTau),
      load: n1(stripLoad),
      boltArea: n2(boltArea),
      nutArea: nutArea != null ? n2(nutArea) : null,
      teeth,
      boltShear: n2(tau),
      nutMaterial,
    },
    headShear: headShear != null ? n1(headShear) : null,
    breaking: n1(breaking),
    governs,
    load,
    margin,
    grams,
    threaded: t,
    rests,
    findings: out,
  };
}

/**
 * A printed bolt's solid: the screw with its thread drawn (screw's display: 'thread'), turned over to stand on its head
 * as it prints: the head's top on the bed at z = 0, its tip up.
 * @param {string | object} m as printedBoltModel @param {object} [o] as
 * printedBoltModel @param {{ union: Function, subtract: Function }} [ops]
 * @returns {Solid & { model: ReturnType<typeof printedBoltModel> }}
 *   a JSCAD geom3 with .model holding printedBoltModel's numbers
 */
export function printedBolt(m, o = {}, ops) {
  const b = printedBoltModel(m, o),
    fx = fixingOf('printedBolt', m, { ...o, anyLength: true });
  if (b.axis !== 'z')
    refuse(
      'fixings.input',
      'printedBolt: the solid is drawn standing on its head (axis z); a bolt lying on its flat is ' +
        'thread(..., { axis, flat: true }) with a head of your own',
      { field: 'sizes' },
    );
  const g = screw(
    fx,
    {
      length: b.length,
      head: b.head,
      anyLength: true,
      display: 'thread',
      printer: o.printer,
      sets: o.sets,
      mate: b.nut === 'printed' ? 'printed' : 'bought',
      gap: o.gap,
    },
    ...(ops ? [ops] : []),
  );
  // (turned over onto its head, the head's top on the bed at z = 0 and its tip up)
  return Object.assign(translate([0, 0, g.model.top], rotateX(Math.PI, g)), { model: b, screw: g.model });
}

// printedBoltModel's findings in words
// What breaks the bolt first, and the three loads it is the least of: its root pulled apart, its teeth sheared off in
// the nut, its head sheared off
function boltStrengthSays(sums) {
  const { fx, mat, axis, w, root, rootArea, sTension, tensionLoad, depth, nut, nutMaterial, sh, t, teeth } = sums,
    { stripArea, tau, stripLoad, headShear, headHeight, governs, breaking } = sums;
  const first =
    governs === 'tension'
      ? 'pulled apart across its root'
      : governs === 'strip'
        ? teeth === 'nut' && nutMaterial
          ? "the nut's teeth sheared off"
          : 'its teeth sheared off in the nut'
        : 'its head sheared off';
  const across =
    axis === 'z'
      ? `across its layers (it prints standing on its head)${w.note}`
      : 'along its layers (it prints lying on a flat)';
  const tooth =
    teeth === 'bolt'
      ? `the bolt's ${mm(sh.width)} mm wide on the ${mm(sh.plane)} mm cylinder through the nut's tips`
      : `the nut's ${mm(sh.mateWidth)} mm wide on the ${mm(sh.matePlane)} mm cylinder through the bolt's tips`;
  return (
    `${a(fx.thread)} printed bolt in ${mat.name} breaks at about ${mm(n1(breaking))} N, ${first}: ` +
    `its ${mm(root)} mm root, ${mm(n2(rootArea))} mm², pulled ${across} at ${sTension.name} ` +
    `${mm(sTension.value)} MPa, ${mm(n1(tensionLoad))} N; ${mm(depth)} mm of thread in a ${nut} nut` +
    (nutMaterial ? ` of ${nutMaterial}` : '') +
    ` shears ` +
    `its ${nut === 'printed' ? 'weaker teeth' : 'teeth'} over ${mm(n2(stripArea))} mm² (π D Le w / P, the teeth ` +
    `as drawn: ${tooth}, where the flanks overlap ${mm(t.overlap)} mm) at ${mm(n2(tau))} MPa, ` +
    `${mm(n1(stripLoad))} N` +
    (headShear != null ? `; its ${mm(headHeight)} mm head shears off at ${mm(n1(headShear))} N` : '') +
    `. Every strength is an estimate: test one that matters`
  );
}
// A pull on the bolt, against fixings.load_margin
function boltLoadSays({ load, margin, want, governs }) {
  return (
    `a pull of ${mm(load)} N on the printed bolt is held ${mm(margin)} times over` +
    (margin >= want ? '' : margin >= 1 ? `, under the ${mm(want)} times fixings.load_margin asks` : ': it breaks') +
    ` (${governs} first). Do it up by hand: a printed thread takes no wrench's torque`
  );
}
