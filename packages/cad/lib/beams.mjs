// Beams in assemblies (@rulecad/frames).
//
// A beam item is a length of a profile: { "id": "x1", "beam": { "profile": "2020-misumi-hfs5", "length": 300 },
// "from": [0, 0, 0], "to": [300, 0, 0], "roll": 0 }, or placed with at and rotate as any item is. It is bought, so it is
// drawn faint (a reference), goes on cad list by profile and length, and is in the overlap check by its envelope.
// Its frame is the beam's own: end a at z = 0, end b at z = length, top +y, front -x. Placed by its ends, its z runs
// from to to, and at roll 0 its top faces up (+z), or +y when it stands upright (within 0.1° of z); roll turns it
// about its own axis, a toward b, right-handed.
// Its addresses are anchors (lib/assembly.mjs reads them through beamAnchor): x1.a, x1.b, x1.a.1, x1.top, x1.top@120,
// x1.top@-20, x1.top@50%, x1.top.2@120.
// "printed": true (or { pose, walls, infill, end, pull }) makes it a printed part (@rulecad/frames printed beams): drawn
// solid, weighed by the plastic its walls and infill lay, on a plate laid as it prints ("laid": true, which cad plates
// writes), off the cut list; its findings say how it prints and what stops it.
// Its operations ("ops": cut, mitre, tap, access, drill, counterbore, pocket, notch, deburr) are @rulecad/frames': each
// is cut into its preview, a mitre into its envelope too, and their findings (beam.op) are the beam's.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import * as frames from '@rulecad/frames';
import crypto from '#crypto';
import {
  beamModel,
  beam,
  beamAnchor,
  cutList,
  beamMarks,
  beamSheet,
  printedBeam,
  printedInPlace,
} from '@rulecad/frames';
import { frameMatrix as frame, placeItems } from '@rulecad/model-link';
import { paths } from './workspace.mjs';
import { named } from './parts.mjs';
import { referenceBuilt } from './bought.mjs';
import { givenFor } from './frames.mjs';
import { framesContext } from './frames-context.mjs';
import { writeOutput, removeOutputsNamed } from './own-files.mjs';
import { mm2 as mm, passOn, reason } from './helpers.mjs';

const KEYS = ['profile', 'length', 'printed', 'material', 'ops', 'laid'];
const OP_NUMBERS = ['angle', 'depth', 'diameter', 'length', 'radius'];
const shown = (v) => (v === undefined ? 'nothing' : JSON.stringify(v));
const strip = (e) => reason(e, 'beamModel', 'beamAnchor', 'profileModel', 'beam');
/**
 * A refusal of an address on a beam (beamAnchor's), said of the assembly's item: an address past the end named with the
 * item's id and the item before its profile, "x3.top.1@400" is past the end of x3 (profile-2020-misumi-hfs5 x 300),
 * rather than the profile alone, which every beam of a frame shares (issue #524).
 * @param {unknown} e the refusal @param {string} id the beam item's id @returns {string}
 */
export function onItem(e, id) {
  const past = /** @type {any} */ (e)?.past; // (what beamAnchor refused, as figures: the address, the beam, its length)
  if (!past) return strip(e);
  const L = mm(past.length);
  return (
    `"${id}.${past.address}" is past the end of ${id} (${past.beam}): it is ${L} mm long, so a distance is from 0 to ` +
    `${L} mm, -${L} to -0 from end b, or 0% to 100%`
  );
}
// This workspace's frames sets: lib/frames-context.mjs's framesContext, passed on for the modules that read beams from here
export { framesContext };

/**
 * framesContext's sets with the printer a printed beam is worked out for: its size, its bed, its line width and the nut
 * its end takes (issue #1095). The printer's set is read only for a beam that is printed, so one that cannot be read
 * stops no assembly of bought beams.
 * @param {import('./printer.mjs').ProjectPrinter} printer the project's
 * @returns {ReturnType<typeof framesContext> & { printer: object | null }}
 */
export const beamContext = (printer) => ({
  ...framesContext(),
  get printer() {
    return printer.whole();
  },
});

// How a beam prints, as beamModel takes it, on the printer the context has (beamContext); with none, frames reads the
// kit's X1C
const printedFor = (printed, printer) => (printer ? { printer, ...(printed === true ? {} : printed) } : printed);

/**
 * The beam an item names, its length worked out: { model, length }. A length may be an expression; left out, it is the
 * distance from from to to. Refused by name: an unknown key, no profile, printed neither true, false nor its options, a
 * length that disagrees with its ends, ends and at both given.
 * @param {object} it the item @param {(x: any) => number} num the assembly's expressions @param {object} [context] framesContext()'s
 * @returns {{ model: ReturnType<typeof import('@rulecad/frames').beamModel>, length: number }}
 */
export function beamOf(it, num, context = framesContext()) {
  const what = `item ${it.id}`,
    b = it.beam;
  if (!b || typeof b !== 'object' || Array.isArray(b))
    throw new Error(`${what}: beam is { "profile", "length", "material" } (got ${shown(b)})`);
  for (const k of Object.keys(b))
    if (!KEYS.includes(k)) throw new Error(`${what}: a beam has no "${k}": it takes ${KEYS.join(', ')}`);
  if (typeof b.profile !== 'string' || !b.profile)
    throw new Error(`${what}: beam.profile names a profile, such as 2020-misumi-hfs5 (got ${shown(b.profile)})`);
  if (
    b.printed != null &&
    typeof b.printed !== 'boolean' &&
    (typeof b.printed !== 'object' || Array.isArray(b.printed))
  )
    throw new Error(
      `${what}: beam.printed is true, false, or how it prints: { "pose": "lying", "walls": 3, "infill": 0.4, "end": "insert" } (got ${shown(b.printed)})`,
    );
  if (b.laid != null && (typeof b.laid !== 'boolean' || (b.laid && !b.printed)))
    throw new Error(
      `${what}: beam.laid draws a printed beam as it prints: true or false, with printed (got ${shown(b.laid)}${b.printed ? '' : ' on a bought beam'})`,
    );
  if (b.ops != null && !Array.isArray(b.ops))
    throw new Error(`${what}: beam.ops is a list of operations, [{ "op": "tap", "at": "a" }] (got ${shown(b.ops)})`);
  // an operation's numbers may be expressions, as a length is
  const ops = (b.ops ?? []).map((o) =>
    o && typeof o === 'object' && !Array.isArray(o)
      ? Object.fromEntries(
          Object.entries(o).map(([k, v]) => [
            k,
            OP_NUMBERS.includes(k) && v != null ? num(v) : k === 'size' && Array.isArray(v) ? v.map(num) : v,
          ]),
        )
      : o,
  );
  if (b.material != null && typeof b.material !== 'string')
    throw new Error(`${what}: beam.material is a material set's name, such as al6063-t5 (got ${shown(b.material)})`);
  const ends = it.from != null || it.to != null;
  if (ends && (it.from == null || it.to == null))
    throw new Error(`${what}: a beam placed by its ends gives both: from (end a) and to (end b)`);
  if (ends && (it.at != null || it.rotate != null))
    throw new Error(`${what}: a beam is placed by its ends (from, to, roll) or by at and rotate, not both`);
  if (!ends && it.roll != null)
    throw new Error(`${what}: roll turns a beam placed by its ends: give from and to, or turn it with rotate`);
  if (ends && it.repeat)
    throw new Error(
      `${what}: a beam placed by its ends is one beam: give each its own item, or place it with at and repeat`,
    );
  for (const k of ['from', 'to'])
    if (ends && !(Array.isArray(it[k]) && it[k].length === 3))
      throw new Error(`${what}: ${k} is a point, [x, y, z] (got ${shown(it[k])})`);
  const span = ends ? Math.hypot(...[0, 1, 2].map((i) => num(it.to[i]) - num(it.from[i]))) : null;
  if (b.length == null && span == null)
    throw new Error(`${what}: give the beam a length, or place it by its ends (from and to) so the length is theirs`);
  const length = b.length != null ? num(b.length) : span;
  if (!(Number.isFinite(length) && length > 0))
    throw new Error(
      `${what}: a beam's length is above 0 mm (got ${shown(b.length ?? length)}${b.length == null ? ': its ends are at one point' : ''})`,
    );
  if (span != null && Math.abs(span - length) > 1e-3)
    throw new Error(
      `${what}: its length is ${mm(length)} mm, and its ends are ${mm(span)} mm apart: leave the length out, or move an end`,
    );
  const given = givenFor(context, b.profile);
  let model;
  try {
    model = beamModel(frames.profileModel(b.profile, {}, given), {
      length,
      ...(b.material ? { material: b.material } : {}),
      ...(ops.length ? { ops } : {}),
      ...(b.printed ? { printed: printedFor(b.printed, context.printer) } : {}),
      given,
    });
  } catch (e) {
    passOn(e, `${what}: ${strip(e)}`);
  }
  return { model, length };
}

/**
 * Where a beam placed by its ends goes: its frame as 12 numbers by rows (z from end a to end b, top up, turned by roll),
 * or null for a beam placed by at and rotate.
 * @param {object} it @param {(x: any) => number} num @returns {number[] | null}
 */
export function beamPlace(it, num) {
  if (it.from == null) return null;
  const a = it.from.map(num),
    b = it.to.map(num),
    z = b.map((v, k) => v - a[k]),
    l = Math.hypot(...z),
    u = z.map((v) => v / l);
  const up = Math.abs(u[2]) > Math.cos((0.1 * Math.PI) / 180) ? [0, 1, 0] : [0, 0, 1],
    d = up[0] * u[0] + up[1] * u[1] + up[2] * u[2];
  const yl = up.map((v, k) => v - d * u[k]),
    n = Math.hypot(...yl),
    y = yl.map((v) => v / n);
  const x = [y[1] * u[2] - y[2] * u[1], y[2] * u[0] - y[0] * u[2], y[0] * u[1] - y[1] * u[0]]; // y × z
  const r = ((it.roll != null ? num(it.roll) : 0) * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return frame(
    a,
    u,
    x.map((v, k) => c * v + s * y[k]),
  );
}

/**
 * An item with "beam", built as a bought reference: its preview solid as the part, its envelope for the overlap check,
 * its named anchors (ends, end bores, faces at mid-length) for joints and fits, and its figures as values (x1.length).
 * @param {object} it @param {(x: any) => number} num @param {string} id
 */
export function beamBuilt(it, num, id, context = framesContext()) {
  const { model: m, length } = beamOf(it, num, context);
  if (m.printed) return printedBuilt(it, m, id);
  const meta = { body: { label: `${m.profile.name} x ${mm(length)} mm` } };
  const parts = named({ body: beam(m) }, meta),
    link = named({ body: beam(m, { display: 'link', tracks: true }) }, meta)[0];
  parts[0].collide = link.geometry; // (the overlap check measures the envelope, light, less any V tracks: a V-wheel's rim runs in them, and a rim out of them hits the beam)
  const anchors = Object.fromEntries(
    Object.entries(m.anchors).map(([k, a]) => [k, { at: a.origin, axis: a.axis, ref: a.ref }]),
  );
  const values = {
    length,
    width: m.profile.width,
    height: m.profile.height,
    area: m.area,
    ...(m.mass != null ? { mass: m.mass } : {}),
  };
  const entries = Object.entries(m.profile.figures)
    .filter(([, f]) => typeof f?.value === 'number')
    .map(([k, f]) => ({
      name: `${m.profile.name}.${k}`,
      value: f.value,
      unit: f.unit,
      rule: f.rule,
      kind: f.kind,
      source: f.source,
      checked: f.checked,
      set: m.profile.name,
    }));
  const grams = m.weight.sheet ?? m.mass; // (weighed by the sheet where it gives a mass per metre: a light section's drawn outline can be 10 to 20% heavy)
  return referenceBuilt({
    id,
    key: 'beam',
    objName: `beam:${m.profile.name}`,
    name: m.profile.name,
    parts,
    anchors,
    entries,
    values,
    extra: {
      beam: m,
      bought: { set: m.profile.name, variant: null, part: 'beam', mass: grams != null ? grams / 1000 : null, length },
    },
  });
}

// A printed beam, built: a printed part, solid, in its place (or laid as it prints, for a plate), its part's fill the share
// of its section the walls and infill lay (cad list weighs it by that), its anchors and figures as a bought beam's
function printedBuilt(it, m, id) {
  const sec = m.printed.section,
    laid = !!it.beam.laid,
    label = `${m.profile.name} x ${mm(m.length)} mm, printed ${m.printed.pose === 'lying' ? 'lying down' : 'standing up'}`;
  const parts = named({ body: laid ? printedBeam(m) : printedInPlace(m) }, { body: { label } }); // (in its place, its ends' inserts or nuts cut in, as a screw into them is checked)
  parts[0].fill = +(sec.plastic / sec.solid.area).toFixed(4);
  if (!laid)
    parts[0].collide = named({ body: printedInPlace(m, { display: 'link' }) }, { body: { label } })[0].geometry;
  const anchors = laid
    ? {}
    : Object.fromEntries(Object.entries(m.anchors).map(([k, a]) => [k, { at: a.origin, axis: a.axis, ref: a.ref }]));
  const values = {
    length: m.length,
    width: m.profile.width,
    height: m.profile.height,
    grams: m.mass,
    design: m.printed.design,
  };
  const entries = Object.entries(m.figures)
    .filter(([, f]) => typeof f?.value === 'number')
    .map(([k, f]) => ({
      name: `${m.profile.name}.printed.${k}`,
      value: f.value,
      unit: f.unit,
      rule: `The printed beam's ${k}, from its walls and infill`,
      kind: f.kind,
      source: f.source,
      checked: '2026-11-17',
      set: m.profile.name,
    }));
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify([it.beam, m.name, m.mass, laid]))
    .digest('hex')
    .slice(0, 16);
  const b = {
    object: { name: m.name, title: label, role: 'part', version: '0.0.0', anchors },
    values,
    entries,
    deps: [],
    units: {},
    parts,
    polygons: parts.flatMap((p) => p.polygons),
    triangles: parts.flatMap((p) => p.triangles),
    hash,
  };
  return {
    key: `beam:${id}:${hash}`,
    objName: `beam:${m.profile.name}:printed`,
    b,
    version: '0.0.0',
    role: 'part',
    beam: m,
  };
}

/**
 * A printed beam's item as a plate takes it: its numbers worked out (the plate has none of the assembly's values), its
 * length given (the plate places it by at), and laid as it prints.
 * @param {object} it the assembly's item @param {(x: any) => number} num @param {number} length @returns {object} the plate item's beam
 */
export function laidSpec(it, num, length) {
  const { profile, printed, material, ops } = it.beam;
  return {
    profile,
    length,
    printed,
    ...(material ? { material } : {}),
    ...(ops?.length
      ? {
          ops: ops.map((o) =>
            Object.fromEntries(
              Object.entries(o).map(([k, v]) => [
                k,
                OP_NUMBERS.includes(k) && v != null ? num(v) : k === 'size' && Array.isArray(v) ? v.map(num) : v,
              ]),
            ),
          ),
        }
      : {}),
    laid: true,
  };
}

/**
 * An anchor on a beam by its address (a, b, a.1, top, top@120, top@-20, top@50%, top.2@120), as a frame of 12 numbers in
 * the beam's own frame. Past the beam's end, or a name it does not have: refused by name, with its length.
 * @param {object} m the beam's model @param {string} address what follows the item's id @param {string} what who asks
 * @param {string} [id] the beam item's id, for a refusal to name it
 */
export function beamAddress(m, address, what, id) {
  let a;
  try {
    a = beamAnchor(m, address);
  } catch (e) {
    passOn(e, `${what}: ${id ? onItem(e, id) : strip(e)}`);
  }
  return frame(a.origin, a.axis, a.ref);
}

/** The assembly's bought beams, nested ones too, as { id, beam } for @rulecad/frames' cut list. @param {object} s a built assembly */
export const beamsIn = (s) =>
  s.objects.filter((o) => o.beam && !o.beam.printed && !o.unplaced).map((o) => ({ id: o.id, beam: o.beam })); // (a printed beam is printed, not cut)

/** Each beam's mark: beams that are the same share one (A, B, ...), as the cut list and the sheets name them. @returns {Map<string, string>} item to mark */
export function marksOf(objects) {
  const list = objects.filter((o) => o.beam && !o.beam.printed && !o.unplaced),
    out = new Map();
  if (list.length)
    for (const m of beamMarks(list.map((o) => ({ id: o.id, beam: o.beam }))))
      for (const id of m.items) out.set(id, m.mark);
  return out;
}

/**
 * The frames inside an assembly: each assembly in it, at any depth, that has joins of its own, the deepest first (the
 * order they are built in). Joins are between beams of one assembly, so each is built by itself and goes on whole.
 * @param {object} s a built assembly @param {(s: object) => boolean} [isOne] which assemblies count (those with joins)
 * @returns {{ id: string, ref: string, set: boolean, s: object, places: number[][] }[]} id: the way to it (cell.box); ref:
 *   its assembly; set: whether an assembly it is in sets values in it; places: where each assembly on that way stands in
 *   the one it is in, the outermost first, as 12 numbers by rows
 */
export function framesInside(s, isOne = (sub) => !!sub.joins?.length) {
  // (what sets a value in an assembly used as an item: its repeat's layout, by key)
  const sets = (r) =>
    !!r?.layout && (r.width != null || [r.each, r.per, r.rows].some((x) => Object.keys(x ?? {}).length));
  const out = [],
    walk = (at, way, set, places) => {
      const placed = at.items?.some((it) => it.sub) ? placeItems(at.motion, at.jointValues) : [];
      for (const it of at.items ?? []) {
        if (!it.sub) continue;
        const x = {
          id: way + it.id,
          ref: `${it.sub.project}/${it.sub.name}`,
          set: set || sets(it.repeat),
          s: it.sub,
          places: [...places, placed[at.motion.items.findIndex((m) => m[0] === it.id)]],
        };
        walk(it.sub, `${x.id}.`, x.set, x.places);
        if (isOne(it.sub)) out.push(x);
      }
    };
  walk(s, '', false, []);
  return out;
}

/** The cut list's marks of one frame inside, its own beams by their own names. @param {object[]} marks cutListOf's @param {string} id the way to it */
export const marksInside = (marks, id) =>
  marks
    .map((m) => ({
      ...m,
      items: m.items
        .filter((x) => x.startsWith(`${id}.`))
        .map((x) => x.slice(id.length + 1))
        .filter((x) => !x.includes('.')),
    }))
    .filter((m) => m.items.length)
    .map((m) => ({ ...m, count: m.items.length }));

/** The cut list of an assembly's beams (frames' cutList), or null where it has none. @param {object} s a built assembly */
export function cutListOf(s) {
  const b = beamsIn(s),
    t = s.a?.frame?.cut?.tolerance;
  return b.length
    ? cutList(b, t != null && Number.isFinite(s.num(t)) && s.num(t) >= 0 ? { tolerance: s.num(t) } : {})
    : null; // (the workshop's own tolerance, frame.cut; refused by name in frame.square)
}

/** The cut list as the list and the build page keep it: no beam models, the numbers and words only. */
export const cutListData = (c) =>
  c && {
    marks: c.marks.map(({ beam, ...m }) => m),
    stock: c.stock,
    totals: c.totals,
    rules: Object.fromEntries(
      Object.entries(c.rules).map(([k, r]) => [k, { value: r.value, unit: r.unit, kind: r.kind }]),
    ),
  };

/** The sheet files cad beams writes for an assembly, by mark: exports/<project>/<assembly>.beam-<mark>.svg */
export const sheetFile = (s, mark) => paths.exports(s.project, `${s.name}.beam-${mark}.svg`);

/**
 * One cut-and-drill sheet per mark, written to exports/<project>/<assembly>.beam-<mark>.svg, old sheets of this
 * assembly removed. @param {object} s a built assembly @returns {{ mark: string, file: string, items: string[], scale: number }[]}
 */
export function writeBeamSheets(s) {
  const c = cutListOf(s),
    dir = paths.exports(s.project),
    base = `${s.name}.beam-`;
  removeOutputsNamed(dir, base, '.svg'); // (never through a link: own-files.mjs)
  if (!c) return [];
  return c.marks.map((m) => {
    const sh = beamSheet(m.beam, { mark: m.mark, items: m.items, grams: m.grams }),
      file = sheetFile(s, m.mark);
    writeOutput(file, sh.svg);
    return { mark: m.mark, file, items: m.items, scale: sh.scale };
  });
}

/** Each beam's own findings (its mass beside the sheet's, its length beside the stock's), named by item; and the cut list's (frame.cut). */
export function beamFindings(s, f) {
  for (const o of s.objects)
    if (o.beam && !o.unplaced)
      for (const x of o.beam.findings)
        f(x.level, `${o.id}: ${x.text}`, null, {
          code: x.code,
          ...(x.values ? { values: x.values } : {}),
          refs: {
            item: o.id,
            profile: o.beam.profile.name,
            length: o.beam.length,
            ...(x.rule ? { rule: x.rule } : {}),
          },
        });
  const c = cutListOf(s);
  if (c)
    for (const x of c.findings)
      f(x.level, x.text, null, { code: x.code, ...(x.values ? { values: x.values } : {}), refs: x.refs });
}
