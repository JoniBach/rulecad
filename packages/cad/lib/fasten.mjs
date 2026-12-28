// Screwed joints in assemblies: "fasten": [{ "screw": "M3 cap", "through": ["bracket"], "into": "base",
//   "at": ["bracket.h1", "bracket.h2"] | "holes": "bracket.body", "nut", "washer", "length", "torque", "note" }]
// One relation for what a "fastens" fit and a holes fit said apart, and it knows the screw. The check itself is
// @rulecad/fixings/check's (issue #506): it follows each screw from under its head through the parts, measured from
// their meshes, and says what it finds (fasten.holes, stack, slot, clearance, end, length, wall, engagement, seat,
// torque). This file is its adapter: it reads an assembly into the plain joint that check takes (the parts placed, each
// screw's axis from an anchor or a part's holes, a beam's slot and the slot nut from @rulecad/frames, a motor's or a
// bought part's tapped holes, the workspace's rule sets and the project's printer, as v.fixings has them), then says
// the findings with what only the assembly knows: the key's way to each head with the order of assembly
// (fasten.access) and what a joint carries (fasten.load). The screws, nuts, washers and inserts are placed as reference
// parts (hardware, below): faint, checked for overlap, and carried into previews and links.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import crypto from '#crypto';
import { fixingsFor, DEFAULTS, screwGroup, parseName, threads } from '@rulecad/fixings';
import {
  jointOf as jointRead,
  screwOf,
  slotPlaced,
  jointFindings,
  screwNamed,
  setScrewRefusals,
  figuresGiven,
  hardwareGiven,
  screwRadius,
  onMount,
  holesIn,
  partsOnAxis,
  boltMate,
} from '@rulecad/fixings/check';
import { placeItems, jointValues } from '@rulecad/model-link';
import { massesOf } from './loads.mjs';
import { mountTorque } from './motors.mjs';
import { jscad, fixingsContext } from './design.mjs';
import { named } from './parts.mjs';
import { paths } from './workspace.mjs';
import { readMaterial } from './materials.mjs';
import { peekRuleSet } from './rules.mjs';
import { orderOf, isBuilt } from './order.mjs';
import { frameBuild, frameStepOf } from './framebuild.mjs';
import { nutFor, slotNut, beamAnchor, NUT_KINDS } from '@rulecad/frames';
import { framesContext, onItem } from './beams.mjs';
import { givenFor } from './frames.mjs';
import { entryName } from './origin.mjs';
import { mm, dot, sub, add, scale, cross, unit, top, isNamed, passOn, reason } from './helpers.mjs';

// The screw check's working figures, its stages and its mesh reading are @rulecad/fixings/check's: given on from here
// for cad's own modules (pins, magnets) and tests
export {
  FASTEN,
  profile,
  holesIn,
  screwFlips,
  slotNoneSays,
  SCREW_STAGES,
  CODES,
  stageSay,
} from '@rulecad/fixings/check';

const { mat4, vec3 } = jscad.maths;
const r3 = (x) => +x.toFixed(3);
const an = (t) => (/^(?:[aeiou8]|M\d)/i.test(String(t)) ? 'an' : 'a'); // (an M3 screw, a 6-32 screw)

// ---------- the project's fixings ----------
const bound = new Map(); // (by the project's folder: two workspaces open in one process may each have a project of a name)
/**
 * @rulecad/fixings bound to a project's printer and rule sets, with a part's material beside it: `own`, the name the
 * part gives itself, where it gives one the kit reads, else the project's (design.mjs fixingsContext).
 * @param {string} project @param {string | null} [own]
 */
export function fixingsOf(project, own = null) {
  const dir = paths.project(project),
    { context, hash, unread } = fixingsContext({ project, dir }, own),
    key = JSON.stringify([dir, own]);
  if (bound.get(key)?.hash !== hash)
    bound.set(key, {
      hash,
      F: fixingsFor({
        ...(Object.keys(context.sets).length ? { sets: context.sets } : {}),
        ...(context.printer ? { printer: context.printer } : {}),
      }),
      material: context.material,
      unread,
      printer: context.printer?.name ?? 'x1c',
      sets: context.sets,
    });
  return bound.get(key);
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
// lipsOf, or the Error it refuses with, which the check throws where it would have read the lips
function lipsRead(s, l, fx) {
  try {
    return lipsOf(s, l, fx);
  } catch (e) {
    return e;
  }
}
// The alloy of the beam a head sits on: its name and its rule set's rules (null where the workspace cannot read it)
function alloyOf(s, item) {
  const name = s.objects.find((o) => o.id === item)?.beam?.material?.name;
  if (!name) return null;
  let rules = null;
  try {
    rules = peekRuleSet(name).rules;
  } catch {
    rules = null;
  }
  return { name, rules };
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
      passOn(e, `${what}: ${onItem(e, id)}`);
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
  const { F, material, printer, sets } = fixingsOf(s.project),
    parts = s.parts.filter((p) => !p.hardware),
    ids = s.motion.items.map((x) => x[0]);
  const ctx = { s, worlds, opts, F, material, printer, sets, parts, ids, ...aroundOf(s) };
  const relations = [],
    hardware = [],
    fits = [];
  list.forEach((x, k) => {
    const J = jointOf(ctx, x, k),
      rel = J.rel;
    J.axes.forEach((ax, i) => screwOf(J, ax, i));
    if (J.slotAt?.distance != null) slotPlaced(rel, J.slotAt, x);
    for (const sc of rel.screws) sc.hardware = sc.hardware.map((h) => shaped(F, h));
    // The pieces of this relation, named, and the fits it stands for
    const own = relationHardware(ctx, J),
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
// What the assembly gives every joint of it alike: its beams by their object's id (their slots, tapped ends, printed
// ends and alloy), the gaps its fits declare between two parts (a range that does not read is left to the fit's own
// check), and the hexkey rule set the keys are sized from (none where the workspace cannot read it)
function aroundOf(s) {
  const beams = Object.create(null);
  for (const o of s.objects) if (o.beam) beams[o.id] = o.beam;
  const fits = (s.a.fits || []).flatMap((x) => {
    if (x.fastens || x.holes || typeof x.a !== 'string' || typeof x.b !== 'string') return [];
    try {
      return [
        {
          a: x.a,
          b: x.b,
          min: x.min == null ? null : s.num(x.min),
          max: x.max == null ? null : s.num(x.max),
          note: x.note,
        },
      ];
    } catch {
      return []; // (a range that does not read is no declared gap: said by the fit's own check)
    }
  });
  let hexkey = null;
  try {
    hexkey = peekRuleSet('hexkey').rules;
  } catch {
    hexkey = null; // (no hexkey set: no key is named, and no key's way is followed)
  }
  return { beams, fits, hexkey };
}
// A piece of hardware the check placed ({ kind, make, M, host, lift, allow }), with its shape
const shaped = (F, { kind, make, M, host, lift, allow }) => ({
  kind,
  shape: make.slotNut ? slotNutShape(make.slotNut) : shapeOf(F, make.kind, make.m, make.o),
  M,
  host,
  lift,
  allow,
});

// A motion item's place (3 × 4 by rows): a direction turned by it, and the place as a 4 × 4 matrix by columns
const rowsTurn = (W, v) => [0, 1, 2].map((r) => W[4 * r] * v[0] + W[4 * r + 1] * v[1] + W[4 * r + 2] * v[2]);
const rowsToMat4 = (r) => [r[0], r[4], r[8], 0, r[1], r[5], r[9], 0, r[2], r[6], r[10], 0, r[3], r[7], r[11], 1];

// One entry of "fasten", refused by name before anything is measured, then read into the plain joint
// @rulecad/fixings/check follows its screws through: the screw, its parts, its hardware, the slot nut, the part it ends
// in when that is bought, the screws' axes
function jointOf(ctx, x, k) {
  const { s, F, material } = ctx,
    what = entryName(x, 'fasten', k),
    { fx, form } = screwNamed({ F, material }, x, what),
    entry = entryRead(ctx, x, what, fx, form),
    figures = figuresGiven({ F, num: (v) => s.num(v) }, x, what, fx),
    kit = hardwareGiven({ F }, x, what, { fx, form, wantNut: entry.wantNut }),
    slotNutM = slotNutAt(x, what, fx, form, entry.slotAt);
  const R = screwRadius(fx, kit),
    mount = mountOf(ctx, x),
    axes = axesOf(ctx, { x, k, what, fx, head: kit.head, R, mount, members: entry.members });
  return jointRead({
    F,
    material,
    printer: ctx.printer,
    sets: ctx.sets,
    parts: ctx.parts,
    entry: x,
    what,
    index: k,
    fx,
    form,
    figures,
    kit,
    R,
    wantNut: entry.wantNut,
    members: entry.members,
    axes,
    slot: entry.slotAt,
    slotNut: slotNutM,
    mount,
    beams: ctx.beams,
    fits: ctx.fits,
    hexkey: ctx.hexkey,
    ...(x.lips ? { lips: lipsRead(s, x.lips, fx), alloy: alloyOf(s, x.lips.item) } : {}),
    carrier: carrierOf(s, x),
    access: !!ctx.opts.access,
  });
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
    // (what it says it is made of, and whether its holes are drilled as drawn, not printed)
    return {
      name: n,
      parts: ps,
      material: s.objects.find((o) => o.id === ps[0].leaf)?.built?.object?.material,
      board: !!isBoard(s, { parts: ps }),
    };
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
  setScrewRefusals(x, what, { form, through, wantNut });
  return { through, slotAt, members, yoke, wantNut };
}
// The placed parts a name stands for, a support among them passed over
const pickParts = (parts, n) => parts.filter((p) => isNamed(p, n) && p.role !== 'support');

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
    passOn(e, `${what}: ${reason(e, 'nutFor')}`);
  }
}
// A motor item ends the screws in its own tapped mounting holes, which its light solid does not draw; so does a bought
// part whose rule set gives tapped mounting holes (a supply's), held to the reach its maker allows: its holes as the
// check takes them ({ model, thread, holes, depth, reach, bought, at }: at its place, 3 × 4 by rows), or null where the
// screw goes into neither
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
  if (!drive) return null;
  const mt = drive.model.mount;
  return {
    model: drive.model.name,
    thread: mt?.thread,
    holes: mt?.holes,
    depth: mt?.depth,
    reach: mt?.reach,
    bought: drive === boughtMount,
    at: worlds[drive.item],
  };
}

// The screws' axes: an anchor each, or the holes of a part. Each { name, O, D }: a point on it and its way.
// J: the joint as far as it is read ({ x, k, what, fx, head, R, mount, members })
function axesOf(ctx, J) {
  const { s, worlds } = ctx,
    { x, k } = J;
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
  const ps = pickParts(ctx.parts, x.holes);
  if (!ps.length)
    throw new Error(`${J.what}: "holes" names a part: no part "${x.holes}" (items: ${ctx.ids.join(', ')})`);
  const others = J.members.filter((m) => !m.parts.some((p) => ps.includes(p)));
  return ps.flatMap((p) => holeAxes(s, J, p, others));
}
// The holes of one part that are screws' places: those whose axis goes on to another part of the joint
function holeAxes(s, J, p, others) {
  const { fx, head, R, mount } = J,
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
    if (others.length && !others.some((m) => partsOnAxis(m.parts, O, D, R))) continue;
    if (mount && !onMount(J, O, D)) continue; // (into a motor: only its mounting holes, not the hole its boss sits in)
    axes.push({
      name: `hole at ${mm(h.at[0])}, ${mm(h.at[1])}${Math.abs(h.at[2]) > 1e-6 && !board ? `, ${mm(h.at[2])}` : ''}`,
      O,
      D,
    });
  }
  return axes;
}

// A circuit's holes, a bought board's, or any reference's, are drilled, not printed: v.fixings draws a reference's holes
// with no hole compensation (lib/fixings.mjs)
const isBoard = (s, m) =>
  m.parts.some((p) => {
    const o = s.objects.find((q) => q.id === p.leaf);
    return o?.built?.circuit || o?.bought?.part === 'board' || o?.role === 'reference';
  });

// (a printed nut carrier stands in a beam's slot, inside the beam's envelope, which the overlap check measures: the
// screw and nut in it may overlap that beam)
function carrierOf(s, x) {
  const it = (s.a.items || []).find((q) => q.id === top(x.into));
  if (it?.fitting?.kind !== 'nut-carrier' || typeof it.at !== 'string') return [];
  const b = it.at.split('.')[0];
  return [...new Set(s.parts.filter((p) => p.item === b && !p.hardware).map((p) => p.leaf))];
}

// The castor plate whose castor a relation bolts on, by its object's id, or null: the plate is one of the parts joined, and
// its castor another, wherever the screws are said to be (the plate's anchors, the castor's, or "holes"); or the screws
// are at the plate's own c1 .. c4, their far part a castor the person has drawn. cad list then counts the bolts, nuts and
// washers the relation places, and not again as the plate's own hardware (lib/list.mjs)
function castorPlateOf(s, x) {
  const drawn = s.objects.filter((o) => o.fitting?.fitting === 'castor-plate'),
    onIt = (n, o) => n === o.id || n.startsWith(`${o.id}.`),
    at = (x.at ?? []).filter((q) => typeof q === 'string'),
    names = [...(x.through ?? []), x.into, ...at];
  const joined = drawn.filter((o) => names.some((n) => onIt(n, o))),
    plate = joined.find((o) => o.role !== 'reference');
  if (!plate) return null;
  const toCastor = joined.some((o) => o.role === 'reference'),
    atPlate = at.some((q) => onIt(q, plate) && /^c[1-4]$/.test(q.slice(plate.id.length + 1)));
  return toCastor || atPlate ? plate.id : null;
}

// The hardware of one relation, each piece named and placed in the item it moves with; counted by kind in J.count
function relationHardware({ s, ids, worlds }, J) {
  const { F, fx, k, material, rel, label } = J,
    castorPlate = castorPlateOf(s, J.x),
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
        ...(castorPlate ? { castorPlate } : {}),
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

// Where a printed bolt turns in a thread printed in the part itself, the part's teeth are in the part's own material and
// the bolt's in the bolt's (the project's plastic, as a bolt names none): each strips at its own shear strength, and the
// weaker goes first. Alike, or in a thread that is no part's (a nut, an insert), the model's own figures stand.
// { breaking, governs, strip: { load, by } }: by is the part's material where it is the part's teeth that go
function boltInPart(F, fx, sc, b) {
  const asIs = { breaking: b.breaking, governs: b.governs, strip: { load: b.strip.load, by: null } };
  if (boltMate(sc) !== 'printed' || b.strip.nutArea == null || !sc.intoMaterial) return asIs;
  const part = readMaterial(sc.intoMaterial);
  if (!part.known || part.name === b.material || part.name === 'plastic') return asIs;
  // (a metal's thread outlasts any plastic's: the bolt's own teeth go)
  const shear = part.printed
      ? F.printedBoltModel(fx, { length: sc.length, head: sc.model?.head, material: part.name, nut: 'printed' }).strip
          .shear
      : Infinity,
    bolt = b.strip.boltArea * b.strip.shear,
    nut = b.strip.nutArea * shear,
    load = +Math.min(bolt, nut).toFixed(1),
    caps = { tension: b.tension.load, strip: load, ...(b.headShear != null ? { head: b.headShear } : {}) },
    [governs, breaking] = Object.entries(caps).sort((p, q) => p[1] - q[1])[0];
  return { breaking, governs, strip: { load, by: nut < bolt ? part.name : null } };
}

// screwLoad's answer with its preload's torque in cad's N m, as cad says every torque (@rulecad/fixings gives N·mm)
const inNm = (r) => ({ ...r, preload: { ...r.preload, torque: r.preload.torque / 1000 } });
// A printed bolt under its share of a load, in screwLoad's shape: its breaking load along it (printedBoltModel: the
// root in tension, the teeth in the nut, the head), and across it its root's section at the plastic's shear strength.
// It is done up by hand, so it has no preload and nothing to slip by
function printedLoad(F, fx, sc, pick, material) {
  const T = Math.max(0, pick.tension),
    S = pick.shear,
    b = F.printedBoltModel(fx, {
      length: sc.length,
      head: sc.model?.head,
      material,
      nut: boltMate(sc),
      ...(sc.engaged > 0 ? { depth: sc.engaged } : {}),
    }),
    { breaking, governs: along, strip } = boltInPart(F, fx, sc, b);
  const across = b.rootArea * b.strip.shear,
    kT = T > 0 ? breaking / T : Infinity,
    kS = S > 0 ? across / S : Infinity,
    margin = Math.min(kT, kS),
    want = DEFAULTS.load_margin.value,
    k2 = (x) => (x === Infinity ? 'any number of' : mm(+x.toFixed(2)));
  const level = margin < 1 ? 'fail' : margin < want ? 'warn' : 'pass',
    governs =
      kS < kT
        ? 'shear across its root'
        : along === 'tension'
          ? 'its root in tension'
          : along === 'strip'
            ? 'its teeth in the nut'
            : 'its head';
  const text = `${b.name} in ${b.material}, done up by hand, with ${mm(+T.toFixed(1))} N of pull and ${mm(+S.toFixed(1))} N of shear: it breaks along at about ${mm(breaking)} N (${along}${strip.by ? `, the part's teeth in ${strip.by}` : ''}) and across at ${mm(+across.toFixed(1))} N (its ${mm(b.rootArea)} mm² root at ${mm(b.strip.shear)} MPa), estimates. ${margin === Infinity ? 'Nothing pulls on it' : `It holds ${k2(margin)} times the load, ${governs} first`}${level === 'pass' ? '' : `, where the kit asks ${want} times`}`;
  const r2 = (x) => (x === Infinity ? Infinity : +x.toFixed(2));
  return {
    thread: fx.thread,
    tension: T,
    shear: S,
    preload: { force: 0, torque: 0, given: false },
    proof: null,
    strip: strip.load,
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
          breaking,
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
      ...(h.castorPlate ? { castorPlate: h.castorPlate } : {}),
    },
    moves: h.hostItem,
    with: h.with,
    lift,
    allow: h.allow,
  };
}

// fasten.access for one screw: its verdict (accessVerdict), and, where the hexkey rule set lists no key of the screw's
// size (a small key, an inch one), words saying that its reach is a larger key's and its width worked out, with that key
// in the values (issue #550: the check ran on such a key without a word)
function accessSays(sc, rel, order, numbered = null) {
  const said = accessVerdict(sc, rel, order, numbered),
    t = sc.access.tool;
  if (t.reachKey == null) return said;
  return {
    ...said,
    text: `${said.text}. The hexkey rule set lists no ${mm(t.size)} mm key, so its reach is taken as the ${mm(t.reachKey)} mm key's long arm and its width is worked out from its flats: near figures, not that key's own`,
    values: { ...said.values, reach_key: t.reachKey },
  };
}
// The verdict, with the order of assembly: a part over the head that goes on later is no trouble
function accessVerdict(sc, rel, order, numbered = null) {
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
    // (what @rulecad/fixings/check found, in its order, with the key's way to each head said here)
    for (const { level, text, card, ...extra } of jointFindings(rel, { access, pose: s.pose }))
      f(level, text, card, extra);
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
