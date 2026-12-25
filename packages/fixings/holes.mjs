// Holes by purpose: a design says what a hole is for (a screw passes through it, a screw forms its thread in it, it
// is tapped, an insert melts into it) and the thread's rules and the printer's size it. holeModel gives the numbers
// with what they rest on; hole gives the solid to subtract, which starts at a point on a face (at) and goes into the
// part along a direction (into), as the features of @rulecad/shapes do.
import { teardropHole } from '@rulecad/shapes';
import {
  fixingOf,
  printerOf,
  figure,
  cite,
  rest,
  finding,
  positive,
  oneOf,
  closestOf,
  isNum,
  shown,
  mm,
  r3,
  a,
  ENGAGEMENT,
} from './model.mjs';
import { along, bore, OUT, DIRECTIONS } from './draw.mjs';
import { materialClass, refuse } from './util.mjs';
import { threadedHoleModel, threadedHole } from './threads.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3)
 */

/**
 * @typedef {import('./model.mjs').Fixing} Fixing a fixing's model, as fixingModel gives it
 */

// What each kind of hole is drawn to. printed: the figure is the size the hole must come out, so the printer's hole
// compensation is added once across the diameter; where it is false the rule's own text says the figure is as drawn
// (already sized for printing), and nothing is added. blind: the hole ends in the part unless told it goes through.
const HOLES = {
  clearance: { figure: 'clearance', printed: true, blind: false, says: 'clearance hole' },
  close: { figure: 'clearance_close', printed: true, blind: false, says: 'close clearance hole' },
  loose: { figure: 'clearance_loose', printed: true, blind: false, says: 'loose clearance hole' },
  tap: { figure: 'tap_drill', printed: true, blind: true, says: 'hole to tap' },
  pilot: { figure: 'pilot', printed: false, blind: true, says: 'pilot' },
  insert: { figure: 'insert_hole', printed: false, blind: true, says: 'insert hole' },
};
/** The kinds of hole: what each is for. `thread` is a thread modelled to print (threadModel), for a screw of about M6
 * or more. */
export const HOLE_KINDS = [...Object.keys(HOLES), 'thread'];

/**
 * Which way a cutter goes, from `into` (a direction) or `axis` (a hole standing up, z, or lying along x or y).
 * @param {string} what @param {{ into?: string, axis?: string }} o @param {string} [fallback]
 * @returns {{ into: string, axis: 'x' | 'y' | 'z', across: boolean }} across: it lies on its side
 */
export function directionOf(what, { into, axis } = {}, fallback = '-z') {
  if (into != null) oneOf(what, 'into', into, DIRECTIONS);
  if (axis != null) oneOf(what, 'axis', axis, ['x', 'y', 'z']);
  if (into != null && axis != null && into[1] !== axis)
    refuse(
      'fixings.input',
      `${what}: into ${into} runs along ${into[1]} and axis says ${axis}: give one, or make them agree`,
      { field: 'input' },
    );
  const dir = into ?? (axis == null ? fallback : axis === 'z' ? '-z' : `+${axis}`);
  return { into: dir, axis: /** @type {'x' | 'y' | 'z'} */ (dir[1]), across: dir[1] !== 'z' };
}
/** A point [x, y, z] in mm, refused by name where it is not one. */
export function pointOf(what, at = [0, 0, 0]) {
  if (!Array.isArray(at) || at.length !== 3 || !at.every(isNum))
    refuse('fixings.input', `${what}: at is a point on the part's face, [x, y, z] in mm (got ${shown(at)})`, {
      field: 'at',
      got: at,
    });
  return at;
}
/** The options object every function here takes, refused where it is not one. */
export function optionsOf(what, o, example) {
  if (o == null || typeof o !== 'object' || Array.isArray(o))
    refuse('fixings.input', `${what}: the second argument is its options (${example}), not ${shown(o)}`, {
      field: 'options',
      got: o,
    });
  return o;
}
/**
 * A hole or a seat held to the part it is in: refused by name where it is deeper than the part is thick there.
 * @param {string} what @param {{ thickness?: number }} o thickness: the part's, along the hole, in
 * mm @param {number} deep how deep the cut goes @param {string} says what the cut is
 * @returns {number | null} the thickness, where one was given
 */
export function inPart(what, o, deep, says) {
  if (o.thickness == null) return null;
  positive(what, 'thickness', o.thickness);
  if (deep > o.thickness - 1e-9)
    refuse(
      'fixings.fit',
      `${what}: ${says} goes ${mm(deep)} mm into a part ${mm(o.thickness)} mm thick there: it is deeper than ` +
        `the part, and would break out of its far face. Make it shallower, or the part thicker`,
      { field: 'sizes' },
    );
  return o.thickness;
}
const HOW = {
  '-z': 'going down from a top face',
  '+z': 'going up from the bed',
  '+x': 'lying along x',
  '-x': 'lying along x',
  '+y': 'lying along y',
  '-y': 'lying along y',
};
/** How a direction is said in a finding. */
export const said = (into) => HOW[into];

/**
 * @typedef {{ thread: string, kind: string, diameter: number, nominal: number, comp: number, depth: number | null,
 * through: boolean, into: string, beyond: boolean,
 *   axis: 'x' | 'y' | 'z', teardrop: boolean, lead: number, point: number, basis:
 *   { rule: string, kind: string, source: string }, rests: object[], findings: object[] }} Hole
 *   diameter: as drawn; nominal: the rule's figure; comp: the hole compensation added across it (0 where the figure is
 *   as drawn); depth: null for a clearance hole not told the thickness it passes; teardrop: it lies on its side and
 *   gets a 45° roof; lead: the lead-in chamfer at its mouth; point: the height of the 45° point a hole going up from
 *   the bed ends in (a blind one, a through one that stops short of the thickness given, and one given no thickness);
 *   beyond: the point lies past the far face the depth names (a through hole given no thickness); basis: the rule
 *   the diameter rests on, and how far to trust it; rests: every figure used
 */

/**
 * A hole for a fixing, as numbers, sized by what it is for.
 * @param {Fixing | string} m a fixing's model, or its name ('M3')
 * @param {{ kind?: string, depth?: number, through?: boolean, thickness?: number, printer?: object, material?: string,
 * axis?: 'x' | 'y' | 'z', into?: string, lead?: number, sets?: object, printed?: boolean,
 *   mate?: 'printed' | 'bought', gap?: number, flanks?: 'printed' | 'standard', hand?: 'right' | 'left', starts?:
 *   number, pitch?: number, segments?: number, display?: 'thread' | 'plain', flat?: boolean }} [o] kind: clearance (the
 *   normal hole a screw passes through, the default), close, loose, pilot (the screw forms its own thread in the
 *   plastic), tap (the tap drill), insert (a heat-set insert; a pilot and an insert read the printer's measured
 *   pilot_<set> or insert_<set>, as x1c.pilot_m3, before the thread's starting figure), or thread (a thread modelled to
 *   print, which also takes threadModel's mate, gap, flanks, hand, starts, pitch, segments, display and flat); mate:
 *   what a threaded hole's screw is, printed (the default: the hole takes half the printer's thread_gap, the screw
 *   the other half) or bought (the hole takes all of it: say so for a bought screw); depth:
 *   how deep, or the thickness passed through; through: out of the far face (the default for the clearances);
 *   thickness: the part's, along the hole: a hole through it is that deep, and a blind one deeper than it is refused;
 *   printer: the printer's rule set, or its values (default the kit's X1C); material: the plastic, for a pilot ('PLA',
 *   'PETG'), or what a tapped hole or a printed thread is in (plastic unless told): a class ('aluminium'), a material
 *   set ('al6061') or another name of one ('6061-T6'), as materialClass reads it, a name it does not know refused;
 *   axis: z for a hole standing up, x or y for one on its side (or into, a direction: '+x', '-z'); lead: the lead-in
 *   chamfer; sets: the workspace's rule sets, where m is a name (and where its material is);
 *   printed: false for a part that is not printed (a reference, such as a bought circuit board): the hole is the rule's
 *   figure as it stands, with no hole compensation
 * @returns {Hole}
 */
export function holeModel(m, o = {}) {
  const what = 'hole';
  optionsOf(what, o, "{ kind: 'pilot', depth: 8 }");
  const fx = fixingOf(what, m, o),
    kind = oneOf(what, 'kind', o.kind ?? 'clearance', HOLE_KINDS);
  if (kind === 'thread') return threadedHoleModel(what, fx, o, directionOf(what, o));
  const spec = HOLES[kind],
    pr = printerOf(what, o.printer),
    dir = directionOf(what, o),
    out = [],
    rests = [];
  // The figure the diameter rests on: for a pilot or an insert, the printer's measured rule for this thread (and
  // plastic) before the thread's starting figure
  let basis = null;
  const plastic =
    o.material == null
      ? null
      : String(o.material)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
  if (kind === 'pilot' || kind === 'insert')
    basis =
      [plastic && `${kind}_${fx.set}_${plastic}`, `${kind}_${fx.set}`]
        .filter(Boolean)
        .map((k) => pr.figure(k))
        .find(Boolean) ?? null;
  const own = !!basis;
  if (!basis) {
    if (!fx.figures[spec.figure])
      refuse(
        'fixings.rule',
        `${what}: ${fx.thread} has no ${spec.figure} in its rule set (${fx.set}), so no ${kind} hole: it has ` +
          `figures for ` +
          `${
            Object.keys(HOLES)
              .filter((k) => fx.figures[HOLES[k].figure])
              .join(', ') || 'none'
          }`,
        { field: 'rules' },
      );
    basis = { ...fx.figures[spec.figure], name: cite(fx, spec.figure) };
  }
  if (!(isNum(basis.value) && basis.value > 0))
    refuse('fixings.input', `${what}: ${basis.name} is a diameter above 0 mm (got ${shown(basis.value)})`, {
      field: basis.name,
      got: basis.value,
    });
  // printed: false, a part that is not printed (a reference: a bought board, drilled by its maker): its holes are as
  // the figure says, with nothing added for a printer
  if (o.printed != null && typeof o.printed !== 'boolean')
    refuse(
      'fixings.input',
      `${what}: printed is true or false, whether the part is printed (got ${shown(o.printed)})`,
      { field: 'printed', got: o.printed },
    );
  const notPrinted = o.printed === false,
    nominal = basis.value,
    comp = spec.printed && !notPrinted ? pr.n('hole_comp') : 0,
    diameter = r3(nominal + comp);
  rests.push(rest(basis.name, basis));
  if (comp) rests.push(pr.rest('hole_comp'));
  const trust =
    {
      measured: 'a measured rule',
      spec: "a standard's figure",
      community: 'a community figure',
      estimate: 'an estimate',
      given: 'a figure given by hand',
      default: 'a default',
      derived: 'a derived figure',
    }[basis.kind] ?? `a ${basis.kind} figure`;
  let text =
    `${a(fx.thread)} ${spec.says} drawn ${mm(diameter)} mm: it rests on ${basis.name} (${mm(nominal)} mm), ` +
    `${trust}`;
  text += notPrinted
    ? spec.printed
      ? ', as it stands: the part is not printed, so nothing is added for a printer'
      : ', as drawn: the part is not printed'
    : spec.printed
      ? `, plus ${pr.cite('hole_comp')} ${mm(comp)} mm across, since a printed hole comes out small`
      : ', as drawn (the figure is already sized for printing, so no hole compensation is added)';
  if ((kind === 'pilot' || kind === 'insert') && !own)
    text +=
      `. That is the thread's starting figure: ${pr.name} has no measured ${kind}_${fx.set}, so measure it on ` +
      `this printer`;
  out.push(
    finding('info', text, 'hole.drawn', {
      values: { diameter, nominal, comp },
      refs: { thread: fx.thread, set: fx.set, rule: basis.name, kind: basis.kind },
    }),
  );
  if (comp && pr.rest('hole_comp').borrowed)
    out.push(
      finding('info', `${pr.name} has no hole_comp: the X1C's ${mm(comp)} mm is used`, 'hole.printer', {
        values: { comp },
      }),
    );
  if (comp) out.push(...pr.odd('hole_comp'));
  // a figure that names one plastic, asked for another
  if (
    kind === 'pilot' &&
    plastic &&
    typeof basis.rule === 'string' &&
    !new RegExp(`\\b${plastic}\\b`, 'i').test(basis.rule) &&
    !basis.name.endsWith(`_${plastic}`)
  )
    out.push(
      finding(
        'warn',
        `${basis.name} does not name ${o.material}: the pilot was sized in another plastic, so try it before ` +
          `trusting it`,
        'hole.material',
        { refs: { rule: basis.name, material: o.material } },
      ),
    );

  const through = o.through ?? !spec.blind;
  if (typeof through !== 'boolean')
    refuse('fixings.input', `${what}: through is true or false (got ${shown(o.through)})`, {
      field: 'through',
      got: o.through,
    });
  let depth = o.depth ?? null,
    need = null;
  const depthFrom = (n) => {
    rests.push(rest(cite(fx, n), fx.figures[n]));
    return figure(what, fx, n);
  };
  if (kind === 'insert') need = depthFrom(through ? 'insert_length' : 'insert_depth');
  else if (kind === 'pilot' && fx.figures.pilot_depth) need = depthFrom('pilot_depth');
  else if (kind === 'pilot' || kind === 'tap') {
    const e = kind === 'pilot' ? 'plastic' : materialClass(what, o.material ?? 'plastic', o.sets).cls;
    rests.push(rest(`engagement.${e}`, ENGAGEMENT[e]));
    need = r3(ENGAGEMENT[e].value * fx.major);
  }
  if (depth != null) positive(what, 'depth', depth);
  else depth = through && o.thickness != null ? positive(what, 'thickness', o.thickness) : need;
  if (need != null && depth < need - 1e-9)
    out.push(
      finding(
        'warn',
        `${a(fx.thread)} ${spec.says} ${mm(depth)} mm deep is short: ${rests.at(-1).name} asks ${mm(need)} mm` +
          (kind === 'insert' && !through ? ' of blind hole' : ' of thread'),
        'hole.depth',
        { values: { depth, need } },
      ),
    );

  if (o.lead != null && !(isNum(o.lead) && o.lead >= 0))
    refuse('fixings.input', `${what}: lead is the lead-in chamfer, 0 mm or more (got ${shown(o.lead)})`, {
      field: 'lead',
      got: o.lead,
    });
  if (o.lead > 0 && dir.across)
    refuse(
      'fixings.fit',
      `${what}: a lead-in on a hole lying on its side would overhang at its top: leave lead out (into ${dir.into})`,
      { field: 'sizes' },
    );
  let lead = o.lead ?? (spec.blind && !dir.across ? pr.n('chamfer') : 0);
  if (lead && depth != null) lead = Math.min(lead, depth / 2);
  // Going up from the bed, a hole that ends inside the part ends in a 45° point: a blind one, and a through one that
  // stops short of the thickness given. A through one given no thickness runs out of the far face if the part is as
  // thick as its depth; past it the cutter still ends in a point (beyond), so a thicker part gets no flat roof either
  if (o.thickness != null) positive(what, 'thickness', o.thickness);
  const up = dir.into === '+z' && depth != null,
    short = through && up && o.thickness != null && depth < o.thickness - 1e-9,
    beyond = through && up && o.thickness == null,
    point = up && (!through || short || beyond) ? r3(diameter / 2) : 0;
  if (!through && depth != null)
    inPart(
      what,
      o,
      depth + point,
      `a blind ${spec.says} ${mm(depth)} mm deep${point ? ` with its ${mm(point)} mm point` : ''}`,
    );
  out.push(
    finding(
      'pass',
      dir.across
        ? `${said(dir.into)}, the hole is a teardrop: a 45° roof, so it prints with no support`
        : short
          ? `${said(dir.into)}, the hole stops ${mm(depth)} mm into a part ${mm(o.thickness)} mm thick, short of ` +
            `its far face, so it ends in a 45° point ${mm(point)} mm high: its end needs no bridge`
          : beyond
            ? `${said(dir.into)}, the hole runs ${mm(depth)} mm, out of the far face where the part is that thick; ` +
              `past it the hole ends in a 45° point ${mm(point)} mm high, so where the part is thicker its end ` +
              `needs no bridge (give thickness to have it run out of the far face and no further)`
            : point
              ? `${said(dir.into)}, the hole ends in a 45° point ${mm(point)} mm high, so its end needs no bridge`
              : `${said(dir.into)}, a round hole prints as drawn`,
      'hole.printable',
      { values: { into: dir.into, point } },
    ),
  );
  if (kind === 'pilot' && dir.across)
    out.push(
      finding(
        'warn',
        `a pilot lying on its side has a teardrop's roof, and ${basis.name} is for a hole standing upright: ` +
          `the screw has less to bite, so try it`,
        'hole.side',
      ),
    );
  return {
    thread: fx.thread,
    kind,
    diameter,
    nominal,
    comp,
    depth,
    through,
    into: dir.into,
    axis: dir.axis,
    teardrop: dir.across,
    lead: r3(lead),
    point,
    beyond,
    basis: { rule: basis.name, kind: basis.kind, source: basis.source },
    rests,
    findings: out,
  };
}

/**
 * A hole for a fixing, to subtract: round standing up, a teardrop lying on its side (through @rulecad/shapes'
 * teardropHole), with its lead-in where it has one, and a 45° point where it ends going up from the bed.
 * @param {Fixing | string} m
 * @param {{ kind?: string, depth?: number, through?: boolean, thickness?: number, printer?: object, material?: string,
 * axis?: 'x' | 'y' | 'z', into?: string, lead?: number, sets?: object, at?: number[],
 *   mate?: 'printed' | 'bought', gap?: number, flanks?: 'printed' | 'standard', hand?: 'right' | 'left', starts?:
 *   number, pitch?: number, segments?: number, display?: 'thread' | 'plain', flat?: boolean }} [o] as holeModel, and
 *   at: the point on the face where the hole starts. A clearance hole needs depth: the thickness it passes
 * @returns {Solid & { model: Hole }} a JSCAD geom3 to subtract, with .model holding holeModel's numbers
 */
export function hole(m, o = {}) {
  const h = holeModel(m, o),
    at = pointOf('hole', o.at);
  if (h.kind === 'thread') return threadedHole(h, at);
  if (h.depth == null) {
    // (a key one or two letters from depth is the depth mistyped: said, as it is the reason there is none)
    const typed = Object.keys(o).find((k) => k !== 'depth' && closestOf(k, ['depth']));
    refuse(
      'fixings.input',
      `hole: ${a(h.thread)} ${h.kind} hole needs depth, the thickness it passes through, in mm` +
        (typed ? ` (it was given ${shown(typed)}: did you mean depth?)` : ''),
      { field: 'input' },
    );
  }
  if (h.teardrop)
    return Object.assign(teardropHole({ d: h.diameter, length: h.depth, at, into: h.into, through: h.through }), {
      model: h,
    });
  const r = h.diameter / 2,
    steps = [
      ...(h.lead
        ? [
            [r + h.lead, 0],
            [r, h.lead],
          ]
        : []),
      // (beyond: the point starts past the far face the depth names, as a through hole runs on past it)
      [r, h.depth + (h.beyond ? OUT : 0)],
      ...(h.point ? [[0, h.depth + (h.beyond ? OUT : 0) + h.point]] : []),
    ];
  return Object.assign(along(bore(steps, { through: h.through && !h.point }), h.into, at), { model: h });
}
