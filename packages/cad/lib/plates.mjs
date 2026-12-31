// A machine's printed parts on beds: each object in its print orientation (as it's drawn, Z up, on the bed), grouped by
// filament, spaced by the first-layer rule, and written as plate assemblies, so check and export treat them as prints.
// Each plate remembers what each part on it was ("packed", plate-record.mjs): a changed part re-packs only its plate. A
// plate edited by hand stands through anything else, and one that has to be packed again is kept first (issue #1106).
import fs from '#fs';
import path from '#path';
import { bounds } from '@rulecad/printcheck';
import { locateIn, build } from './design.mjs';
import { paths, printerOf } from './workspace.mjs';
import { readOwnText } from './host.mjs';
import { peekRuleSet } from './rules.mjs';
import { CadError } from './errors.mjs';
import { mm2 as mm } from './helpers.mjs';
import { assemblyPath, buildAssembly, checkAssembly } from './assembly.mjs';
import { printedParts, printedBolts } from './list.mjs';
import { partMaterials, projectMaterial } from './materials.mjs';
import { fittingBuilt, plasticOf, companions } from './fittings.mjs';
import { framesContext, beamBuilt, beamContext, laidSpec } from './beams.mjs';
import { checkDesign, writeDesign, removeDesign } from './own-files.mjs';
import { openFails } from './check.mjs';
import { newNameClash } from './name-clash.mjs';
import { setAt } from './jsonedit.mjs';
import { shapeOf, isShape, namedAs, madeOf, OFF } from './plate-record.mjs';
import { facesBy, plateFindings, tooNear } from './plate-near.mjs';

const n3 = (x) => +x.toFixed(3);

// The gap between parts on a plate: what two parts need to print apart at the first layer (print_gap, plus the first
// layer's spread each side), up to whole lines of the nozzle
function rulesOf(project, gap) {
  const r = peekRuleSet(printerOf(project)).rules,
    num = (k, f) => {
      const v = r[k]?.value;
      return typeof v === 'number' ? v : f;
    },
    bed = num('bed', 256),
    line = num('line', 0.42),
    need = num('print_gap', 0.3) + 2 * num('foot', 0.15);
  return { bed, gap: gap ?? n3(Math.ceil((need - 1e-6) / line) * line), need };
}

// The name each part has on its plate, one of its own: a part of an assembly inside another is named by the way to it
// (clip-1 of the item kit is kit_clip-1, as an item's name holds no dot). Two that come to one name (an item kit_clip-1
// beside that one) are told apart by a number: the assembly's own item keeps the name, and the order the items are
// written in moves none
function plateNames(ids) {
  const names = ids.map((id) => id.replace(/\./g, '_')),
    used = new Set(),
    again = [];
  const order = ids
    .map((id, i) => ({ id, i, inside: id.includes('.') ? 1 : 0 }))
    .sort((a, b) => a.inside - b.inside || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.i - b.i));
  for (const { i } of order)
    if (used.has(names[i])) again.push(i);
    else used.add(names[i]);
  for (const i of again) {
    let n = 2;
    while (used.has(`${names[i]}-${n}`)) n++;
    names[i] = `${names[i]}-${n}`;
    used.add(names[i]);
  }
  return names;
}

// What a plate of this bed takes, the gap left at each edge: the longest side a part on it may have, and in words. A
// size is held to it as it is said, to 0.01 mm, so that none is refused for a figure that reads as what the bed takes
const roomOf = ({ bed, gap }) => bed - 2 * gap;
const biggerThan = (laid) =>
  `bigger than the ${laid.bed} mm bed takes with ${laid.gap} mm left at each edge (${mm(roomOf(laid))} mm)`;

// Every printed thing to go on a plate: built as printed, its filaments, how big, and its id in the assembly (`from`)
// (a printed fitting, a join's, a guide's or an item's own, goes on as its item's fitting laid as it prints: "pose": "print")
// (a fitting's or a beam's item is the one the assembly it stands in has, writtenAs in lib/assembly.mjs: of a repeat's
// copy the item it repeats, of a part of an assembly inside this one that assembly's own, with that one's numbers)
// (each with its material, lib/materials.mjs: its own where it names one, else the project's, so a plate is one plastic;
// a part of a metal is no print, and goes on none)
async function plateParts(s) {
  const out = [],
    materials = partMaterials(s);
  for (const o of s.objects) {
    if (o.unplaced || o.role !== 'part' || !o.objName) continue;
    const mat = materials(o.id);
    if (!mat.printed) continue;
    if (o.beam?.printed) {
      // a printed beam, laid as it prints (lib/beams.mjs)
      // (its item as written: the built one holds the beam's model)
      const { item, num } = o.writtenAs,
        beamSpec = laidSpec(item, num, o.beam.length),
        b = beamBuilt({ id: o.id, beam: beamSpec }, num, o.id, beamContext(s.printer)).b,
        tris = b.parts.flatMap((p) => p.triangles),
        { lo, hi } = bounds(tris);
      out.push({
        from: o.id,
        object: o.objName,
        beam: beamSpec,
        set: {},
        filament: 'base',
        material: mat.name,
        bodies: b.parts,
        lo,
        size: [hi[0] - lo[0], hi[1] - lo[1]],
        height: hi[2] - lo[2],
      });
      continue;
    }
    const it = o.fitting ? o.writtenAs.item : null;
    const fitting = it ? { ...it.fitting, pose: 'print' } : null;
    const b = fitting
      ? (await fittingBuilt({ ...it, fitting }, o.id, framesContext(), plasticOf(s.project))).b
      : await build({ ...locateIn(s.project, o.objName), ...(o.variant ? { variant: o.variant } : {}) }, o.set || {});
    const tris = b.parts.flatMap((p) => p.triangles),
      { lo, hi } = bounds(tris);
    const fil =
      [...new Set(b.parts.filter((p) => p.role !== 'support').map((p) => p.filament || 'base'))].sort().join('+') ||
      'base';
    out.push({
      from: o.id,
      object: o.objName,
      ...(fitting ? { fitting } : {}),
      variant: o.variant,
      set: o.set || {},
      filament: fil,
      material: mat.name,
      bodies: b.parts,
      lo,
      size: [hi[0] - lo[0], hi[1] - lo[1]],
      height: hi[2] - lo[2],
    });
  }
  // what comes with a placed part and is printed beside it (a levelling foot's pad: lib/fittings.mjs companions)
  for (const c of companions(s)) {
    const fitting = { ...c.fitting, pose: 'print' },
      b = (await fittingBuilt({ id: c.id, fitting }, c.id, framesContext(), plasticOf(s.project))).b,
      tris = b.parts.flatMap((p) => p.triangles),
      { lo, hi } = bounds(tris);
    out.push({
      from: c.id,
      object: b.object.name,
      fitting,
      set: {},
      filament: 'base',
      material: materials(c.of).name,
      bodies: b.parts,
      lo,
      size: [hi[0] - lo[0], hi[1] - lo[1]],
      height: hi[2] - lo[2],
    });
  }
  const names = plateNames(out.map((p) => p.from));
  return out.map(({ bodies, ...p }, i) => ({ id: names[i], ...p, shape: shapeOf(p, bodies) }));
}

// The printed parts cad list counts that go on no plate, each with why, in words: one bigger than the bed, a printed
// bolt, and any other there is no way to lay out, so that none is missing without a word (issue #1158)
function leftOff(s, parts, big, laid) {
  const known = new Set(parts.map((p) => p.from));
  return [
    ...big.map((p) => ({ part: p.from, why: `it is ${biggerThan(laid)}` })),
    ...printedParts(s)
      .filter((x) => !known.has(x.id))
      .map((x) => ({ part: x.id, why: 'cad plates has no way to lay it out: print it from its own object' })),
    ...printedBolts(s).map((b) => ({
      part: b.id,
      count: b.count,
      why: 'it is a printed bolt, and a plate takes none: draw it in an object of its own, with printedBolt of @rulecad/fixings, and print that standing on its head',
    })),
  ];
}

// Shelves on a bed, largest first: as many plates as it takes
function pack(parts, { bed, gap }) {
  const sorted = [...parts].sort((a, b) => b.size[1] - a.size[1] || b.size[0] - a.size[0] || a.id.localeCompare(b.id)),
    beds = [];
  const room = roomOf({ bed, gap });
  for (const p of sorted) {
    let done = false;
    for (const b of beds) {
      const shelf = b.shelves.at(-1);
      if (shelf.x + p.size[0] <= room && p.size[1] <= shelf.h) {
        b.items.push({ p, x: shelf.x, y: shelf.y });
        shelf.x += p.size[0] + gap;
        done = true;
        break;
      }
      const y = shelf.y + shelf.h + gap;
      if (y + p.size[1] <= room && p.size[0] <= room) {
        b.shelves.push({ y, h: p.size[1], x: p.size[0] + gap });
        b.items.push({ p, x: 0, y });
        done = true;
        break;
      }
    }
    if (!done) beds.push({ shelves: [{ y: 0, h: p.size[1], x: p.size[0] + gap }], items: [{ p, x: 0, y: 0 }] });
  }
  return beds;
}

const plateFile = (project, name) => assemblyPath(`${project}/${name}`);
// A plate's name: <assembly>-<filament>-<n>; one in another material than the project's has it in its name too
const nameOf = (s, filament, k, material, own) =>
  `${s.name}-${material && material !== own ? `${material}-` : ''}${filament.replace(/\+/g, '-')}-${k}`;
// Whether a file of the assemblies folder is a plate cad wrote for the assembly (issue #998): its "packed" says so, and
// it has a name cad gives (with its material or without, as the project's material may have changed since; a plate from
// before materials names none). A plate a person copied or moved to a name of their own is theirs: no run replaces it
// or takes it away
function isPlateOf(s, name, packed) {
  if (packed?.of !== s.name || typeof packed.filament !== 'string') return false;
  const n = /-(\d+)$/.exec(name)?.[1];
  return [undefined, packed.material].some((m) => name === nameOf(s, packed.filament, n, m));
}
// How a name is told from another: a disc may hold Box.json and box.json as one file (macOS's and Windows's do), so
// names that differ only in their capitals are taken as one
const sameName = (name) => name.toLowerCase();
// The plates already written for the assembly, and the names of every file there (`taken`), whoever made it. With `write` (cad plates, cad kit), a file of the assemblies folder that
// is a link (or the folder itself) is refused aloud (own-files.mjs, issue #707): it can't be read, so it can't be told
// whether it is one of this assembly's plates, and passing it over would have its name used again and written through
function existing(s, { write = false } = {}) {
  const dir = path.join(paths.project(s.project), 'assemblies'),
    taken = new Set(),
    had = [];
  if (write) checkDesign(dir, { folder: true });
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (/\.json$/i.test(f)) taken.add(sameName(f.slice(0, -5)));
    if (!f.endsWith('.json')) continue;
    if (write) checkDesign(path.join(dir, f));
    let a, text;
    try {
      text = readOwnText(path.join(dir, f));
      a = JSON.parse(text);
    } catch {
      continue; // (one that can't be read is no plate cad knows as its own: its name is taken, and it is left as it is)
    }
    const name = f.slice(0, -5);
    if (isPlateOf(s, name, a?.packed)) had.push({ name, a, text });
  }
  return { had: had.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), taken };
}

const originOf = (laid) => roomOf(laid) / 2;
const itemsOf = (items, on) =>
  items.map(({ p, x, y }) => ({
    id: p.id,
    ...(p.fitting ? { fitting: p.fitting } : p.beam ? { beam: p.beam } : { object: p.object }),
    ...(p.variant ? { variant: p.variant } : {}),
    ...(Object.keys(p.set).length ? { set: p.set } : {}),
    at: [n3(x - originOf(on) - p.lo[0]), n3(y - originOf(on) - p.lo[1]), n3(-p.lo[2])],
  }));
const titleOf = (s, filament, n) => `${s.a.title || s.name}: ${filament}, plate ${n}`;

function plateJson(s, plate, { bed, gap }) {
  const { packed, ...said } = {
    title: titleOf(s, plate.filament, plate.n),
    kind: 'plate',
    note: `Generated by cad plates from ${s.name}. Edit it as you like: cad plates packs it again only when a part on it changes or it no longer fits the printer, and then keeps yours in assemblies/${KEPT}.`,
    packed: {
      of: s.name,
      filament: plate.filament,
      material: plate.material,
      gap,
      bed,
      printer: printerOf(s.project),
      parts: Object.fromEntries(plate.items.map(({ p }) => [p.id, p.shape])),
    },
    items: itemsOf(plate.items, { bed, gap }),
  };
  return { ...said, packed: { ...packed, made: madeOf(said) } };
}

// ---------- the plates already there (issue #1106) ----------
// Where an edited plate that has to be packed again is kept: a folder of its own in the project's assemblies/, so that
// it is no assembly of the project (cad check and cad list name one directly in assemblies/), and nothing on it is
// counted beside the plate that takes its place
const KEPT = 'edited';
// (how far a part may lie off where it should before it is said to: far finer than a print)
const NEAR = 0.01;

// Whether an item of a plate's file is a part of the assembly, by how each names what it prints
const isPart = (it, p) => (p.fitting ? !!it.fitting : p.beam ? !!it.beam : it.object === p.object);

// What a plate's parts are, read from its file: every plate's record of each (`shapes`, by id: a part moved by hand
// from one plate to another is known by the plate it came from), the items of this one that are parts, and the parts
// it has a record of that are on another plate now (`moved`)
function readPlates(had, by) {
  const shapes = new Map();
  for (const e of had) {
    e.packed = { ...e.a.packed, parts: Object(e.a.packed.parts) };
    e.items = Array.isArray(e.a.items) ? e.a.items.filter((it) => it && typeof it === 'object') : [];
    e.old = !Object.values(e.packed.parts).every((h) => isShape(h) || h === OFF);
    for (const [id, h] of Object.entries(e.packed.parts)) shapes.set(id, [...(shapes.get(id) ?? []), h]);
  }
  for (const e of had) e.on = e.items.filter((it) => shapes.has(it.id) || (by.has(it.id) && isPart(it, by.get(it.id))));
  const on = (e, id) => e.on.some((it) => it.id === id);
  for (const e of had)
    e.moved = Object.keys(e.packed.parts).filter((id) => !on(e, id) && had.some((other) => on(other, id)));
  return shapes;
}

// Why the parts on a plate are not as it has them, in words; null where they all are. An added item that is none of the
// assembly's parts is the person's own, and is not asked about
function changedOn(e, s, { by, big, shapes, own }) {
  for (const it of e.on) {
    // (the plate's own record of the part, where it has one: another plate may hold an older one of it)
    const p = by.get(it.id),
      noted = e.packed.parts[it.id],
      mine = noted !== OFF ? noted : null,
      known = (mine != null ? [mine] : (shapes.get(it.id) ?? [])).filter(isShape);
    if (big.some((x) => x.id === it.id)) return `${it.id} is now bigger than the bed takes`;
    if (!p) return `${it.id} is no longer a printed part of ${s.name}`;
    if (p.material !== (e.packed.material ?? own)) return `${it.id} is now in ${p.material}`;
    if (p.filament !== e.packed.filament) return `${it.id} is now in the filament ${p.filament}`;
    // (a part a person put there, and one on a plate from an earlier cad, has no record of its shape there: what the
    // item itself names is held to the assembly)
    if ((e.old || mine == null) && namedAs(it) !== namedAs(p)) return `${it.id} is not as ${s.name} has it now`;
    if (!e.old && known.length && !known.includes(p.shape)) return `${it.id} has changed`;
  }
  return null;
}

// Whether a plate an earlier cad wrote, which says nothing of what was written, is as cad would pack its parts today
function asPacked(s, e, by, { bed }) {
  const parts = Object.keys(e.packed.parts).map((id) => by.get(id)),
    gap = e.packed.gap;
  if (!parts.length || parts.some((p) => !p) || typeof gap !== 'number') return false;
  const [first, ...more] = pack(parts, { bed, gap });
  return (
    !more.length &&
    JSON.stringify(e.a.items) === JSON.stringify(itemsOf(first.items, { bed, gap })) &&
    e.a.title === titleOf(s, e.packed.filament, Number(/-(\d+)$/.exec(e.name)[1]))
  );
}

// Why a plate cannot be printed as it is laid out, in words; null where it can: something on it past the bed's edge.
// With `whole`, also a part that does not lie on the bed, or parts that overlap or stand too near each other: asked of
// a plate that has no record of what its parts were
async function misfit(ref, bed, { whole = false } = {}) {
  let s;
  try {
    s = await buildAssembly(ref);
  } catch (e) {
    return `it can no longer be built (${e.message})`;
  }
  const tris = facesBy(s, 'item');
  for (const [id, t] of tris) {
    const { lo, hi } = bounds(t);
    if (Math.max(-lo[0], -lo[1], hi[0], hi[1]) > bed / 2 + NEAR) return `${id} is off the ${bed} mm bed`;
    if (whole && Math.abs(lo[2]) > NEAR) return `${id} no longer lies on the bed`;
  }
  if (!whole) return null;
  const near =
    tooNear(s, { all: true }).length > 0 || checkAssembly(s).some((f) => f.code === 'overlap' && f.level === 'fail');
  return near ? 'its parts are now too near each other' : null;
}

/**
 * Whether a plate already there stands, and if not why, in words.
 *
 * - A plate as cad wrote it stands while cad would write it so again: its parts, the gap and the bed are the same.
 * - An edited one stands while the parts on it are the same and the bed takes it: another printer, or another gap that
 *   nobody asked for, does not undo the edit, and the plate is checked again for the printer there is now.
 * - One from before this record: cad can tell it was not edited where it is as cad would pack it today. Else it stands
 *   while its parts are named as the assembly names them and it can be printed.
 *
 * `packed` is given where the plate stands but its record lacks something: the record as it should be.
 * @returns {Promise<{ why: string | null, edited: boolean | null, recheck?: boolean, packed?: object }>} edited: null
 *   where it cannot be told
 */
async function judge(s, e, known) {
  const { by, bed, gap, asked, own } = known,
    printer = printerOf(s.project),
    changed = changedOn(e, s, known),
    otherGap = e.packed.gap !== gap;
  const edited = e.old
    ? asPacked(s, e, by, known)
      ? false
      : null
    : e.packed.made == null
      ? null
      : madeOf(e.a) !== e.packed.made;
  if (changed) return { why: changed, edited };
  if (!e.items.length) return { why: 'nothing is on it', edited: false }; // (all of it taken off by hand: nothing to keep)
  if (otherGap && (edited === false || asked != null)) return { why: `the gap is now ${gap} mm`, edited };
  const otherBed = !e.old && e.packed.bed !== bed;
  if (otherBed && edited === false) return { why: `the bed is now ${bed} mm`, edited };
  const unsure = e.old && edited === null;
  if (unsure || otherBed) {
    const why = await misfit(`${s.project}/${e.name}`, bed, { whole: unsure });
    if (why) return { why, edited };
  }
  // (a part put on it by hand, moved from another plate or new to the assembly, is noted with the rest; one that is on
  // another plate now is that plate's to know; and one taken off is noted as that, not by the shape it had: put back,
  // it is held to the assembly as it is then)
  const parts = Object.fromEntries([
    ...Object.keys(e.packed.parts)
      .filter((id) => !e.moved.includes(id))
      .map((id) => [id, OFF]),
    ...e.on.map((it) => [it.id, by.get(it.id).shape]),
  ]);
  if (!e.old) {
    const ids = Object.keys(parts),
      same = ids.length === Object.keys(e.packed.parts).length && ids.every((id) => parts[id] === e.packed.parts[id]);
    return {
      why: null,
      edited,
      recheck: otherBed || otherGap || e.packed.printer !== printer,
      ...(same ? {} : { packed: { ...e.packed, parts } }),
    };
  }
  return {
    why: null,
    edited,
    recheck: true, // (which printer it was last checked for, an earlier cad did not note)
    packed: {
      ...e.packed,
      material: e.packed.material ?? own,
      gap: e.packed.gap ?? gap, // (the one it was laid out with, as it stands)
      bed,
      printer,
      parts,
      ...(edited === false ? { made: madeOf(e.a) } : {}),
    },
  };
}

// The name an edited plate is kept under: <plate>-edited-<n>, the first no file has, there or in assemblies/ itself (so
// it can be moved back as it is), capitals aside as sameName has it. A file there that already holds the same plate is
// used as it is: a run that could not write the new plate has kept the old one
function keptNames(s, taken) {
  const dir = path.join(paths.project(s.project), 'assemblies', KEPT);
  let used = null;
  const holds = (file, text) => {
    try {
      return readOwnText(file) === text;
    } catch {
      return false;
    }
  };
  return (plate, text) => {
    // (looked at only once there is a plate to keep, and refused by name where it is a link or a file: own-files.mjs)
    if (!used) {
      checkDesign(dir, { folder: true });
      used = new Set([
        ...taken,
        ...(fs.existsSync(dir) ? fs.readdirSync(dir) : []).map((f) => sameName(f.replace(/\.json$/i, ''))),
      ]);
    }
    for (let n = 1; ; n++) {
      const name = `${plate}-edited-${n}`,
        file = path.join(dir, `${name}.json`);
      if (used.has(sameName(name)) && !holds(file, text)) continue;
      used.add(sameName(name));
      return file;
    }
  };
}

const tooBig = (p, laid) => ({
  level: 'fail',
  text: `${p.from} (${p.object}) is ${mm(p.size[0])} × ${mm(p.size[1])} mm: ${biggerThan(laid)}, so it has no plate: split it or turn it`,
  code: 'plate.bed',
  refs: { item: p.from }, // (as cad list has it: it is on no plate to have a name there)
  values: { size: p.size, bed: laid.bed },
});

// The parts taken off a plate that stands by hand, and put on no other: [{ part, plate }]
function takenOff(standing, had, by) {
  const somewhere = new Set(had.flatMap((e) => e.on.map((it) => it.id))),
    off = new Map();
  for (const e of standing)
    for (const id of Object.keys(e.packed.parts))
      if (by.has(id) && !somewhere.has(id) && !off.has(id)) off.set(id, e.name);
  return [...off].map(([part, plate]) => ({ part, plate }));
}

// A plate that stands, under the name it has or the one it is moved to
function stoodPlate(e, name, material, by, laid) {
  const { packed, recheck, edited } = e.judged,
    origin = originOf(laid);
  return {
    name,
    filament: e.packed.filament,
    material,
    // (an item added to the plate by hand is none of the assembly's parts: it stays in the file, and is not counted)
    items: e.on.map((it) => {
      const p = by.get(it.id),
        at = (k) => (typeof it.at?.[k] === 'number' ? it.at[k] : 0);
      return { p, x: at(0) + p.lo[0] + origin, y: at(1) + p.lo[1] + origin };
    }),
    // (a plate is given what its record lacks, and nothing else of its file is touched)
    text: packed ? setAt(e.text, ['packed'], packed) : name !== e.name ? e.text : null,
    edited: edited === true,
    stood: name === e.name,
    recheck,
    ...(e.packed.gap !== laid.gap ? { gap: e.packed.gap } : {}),
  };
}

// A part of an assembly inside this one, named on a plate by the way to it: its id as cad list has it
const withFrom = (p) => (p.from !== p.id ? { from: p.from } : {});

/**
 * A part's name on a plate in words, a numbered one (a_b_c-3) with its id in cad list: nothing in the name says it.
 * @param {{ id: string, from?: string }} p a plate's part, as platesOf gives it @returns {string}
 */
export const nameSaid = ({ id, from }) =>
  from && from.replace(/\./g, '_') !== id ? `${id} (${from} in cad list)` : id;

// The plates as platesOf answers them: each part's place on the bed, and what the plate weighs and takes to print
function shownPlates(s, plates, gap) {
  const made = new Map(printedParts(s).map((x) => [x.id, x])),
    sum = (p, what) => p.items.reduce((t, { p: q }) => t + (made.get(q.from)?.[what] ?? 0), 0);
  return plates.map((p) => ({
    name: p.name,
    filament: p.filament,
    material: p.material,
    parts: p.items.map(({ p: q, x, y }) => ({
      id: q.id,
      ...withFrom(q),
      object: q.object,
      x: n3(x + gap),
      y: n3(y + gap),
      w: n3(q.size[0]),
      d: n3(q.size[1]),
    })),
    grams: n3(sum(p, 'grams')),
    minutes: sum(p, 'minutes'),
    stood: !!p.stood,
    ...(p.edited ? { edited: true } : {}),
    ...(p.recheck ? { recheck: true } : {}),
    // (the gap it was laid out with, where that is not this run's)
    ...(p.gap != null ? { gap: p.gap } : {}),
  }));
}

/**
 * The plates of an assembly: a stale plate (a part on it changed or gone) and any new part packed again, every other
 * plate left alone. A plate edited by hand stands while the parts on it are the same and it fits the bed; one that has
 * to be packed again is kept as it was in assemblies/edited/ (`kept`: the plate, the file, and why). `off`: the parts
 * taken off a plate by hand, which are on none. `left`: every other printed part that is on no plate, and why.
 * @param {object} s a built assembly @param {{ write?: boolean, gap?: number }} [options]
 * @returns {Promise<{ plates: object[], touched: string[], removed: string[], renamed: { from: string, to: string }[],
 *   kept: { plate: string, file: string, why: string, edited: true | null }[], off: { part: string, from?: string, plate: string }[],
 *   left: { part: string, why: string, count?: number }[], gap: number, bed: number, findings: object[] }>}
 */
export async function platesOf(s, { write = false, gap: asked } = {}) {
  const parts = await plateParts(s),
    { bed, gap } = rulesOf(s.project, asked),
    plates = [],
    touched = [],
    removed = [],
    renamed = [],
    kept = [],
    own = projectMaterial(s.project).name;
  if (!parts.length) {
    const left = leftOff(s, parts, [], { bed, gap });
    throw Object.assign(
      new CadError(
        'plates.empty',
        `${s.project}/${s.name} has nothing printed to put on a plate${left.map((x) => `; ${x.part}: ${x.why}`).join('')}`,
      ),
      { left }, // (for cad kit, which goes on without a plate)
    );
  }
  const big = parts.filter((p) => Number(mm(Math.max(p.size[0], p.size[1]))) > Number(mm(roomOf({ bed, gap })))),
    findings = big.map((p) => tooBig(p, { bed, gap }));
  const by = new Map(parts.filter((p) => !big.includes(p)).map((p) => [p.id, p])),
    { had, taken } = existing(s, { write }),
    shapes = readPlates(had, by);
  // A name an object of the project has is never a plate's: cad reads a name as an assembly first, so the plate would
  // hide the object, and every command given the name refuses it (name.clash). The next free number is taken, and a
  // plate already written under such a name is packed again under a free one, whether or not a part on it changed
  // (issue #868); one edited by hand is moved to the free one as it is
  const objectHas = (name) => !!newNameClash(s.project, name, 'assembly');
  // Which plates stand
  const standing = [];
  for (const e of had) {
    e.judged = await judge(s, e, { by, big, shapes, own, bed, gap, asked });
    if (!e.judged.why && !(objectHas(e.name) && e.judged.edited === false)) standing.push(e);
  }
  const goingNames = had.filter((e) => !standing.includes(e)).map((e) => e.name);
  // Whether a new plate may not have a name: it is a plate's of this run, an object's, or that of any file in the
  // assemblies folder but a plate of this assembly's own that is going (issue #998)
  const isTaken = (name) =>
    plates.some((x) => x.name === name) || objectHas(name) || (taken.has(sameName(name)) && !goingNames.includes(name));
  // The parts on a plate that stands are not packed again; nor is one taken off it by hand, and on no plate since
  const off = takenOff(standing, had, by),
    used = new Set([...standing.flatMap((e) => e.on.map((it) => it.id)), ...off.map((x) => x.part)]);
  for (const e of standing) {
    const material = e.packed.material ?? own;
    let name = e.name;
    // (one that is moved takes no name a file has, a plate's that is going among them)
    for (let k = 1; objectHas(name) || (name !== e.name && (isTaken(name) || taken.has(sameName(name)))); k++)
      name = nameOf(s, e.packed.filament, k, material, own);
    if (name !== e.name) {
      renamed.push({ from: e.name, to: name });
      removed.push(e.name);
    }
    plates.push(stoodPlate(e, name, material, by, { bed, gap }));
  }
  // Everything else, packed by material and filament; names reused from the plates that are going, so a changed part keeps its name
  const free = [...by.values()].filter((p) => !used.has(p.id)),
    byFilament = new Map();
  for (const p of free) {
    const key = `${p.material}|${p.filament}`;
    if (!byFilament.has(key)) byFilament.set(key, []);
    byFilament.get(key).push(p);
  }
  const keptAs = keptNames(s, taken),
    keeping = new Map();
  for (const e of had)
    if (goingNames.includes(e.name) && e.judged.edited !== false) {
      const file = keptAs(e.name, e.text);
      keeping.set(file, e.text);
      kept.push({ plate: e.name, file, why: e.judged.why, edited: e.judged.edited });
    }
  for (const [key, list] of byFilament) {
    const [material, filament] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)],
      beds = pack(list, { bed, gap });
    let k = 0;
    const next = () => {
      const reuse = goingNames.find((n) => {
        const e = had.find((x) => x.name === n);
        return e?.packed.filament === filament && (e.packed.material ?? own) === material && !objectHas(n);
      });
      let name = reuse;
      while (!name || isTaken(name)) name = nameOf(s, filament, ++k, material, own);
      // (a going plate whose name is used again is written over, not removed)
      if (goingNames.includes(name)) goingNames.splice(goingNames.indexOf(name), 1);
      return name;
    };
    for (const b of beds) {
      const name = next(),
        n = Number(name.match(/-(\d+)$/)?.[1]) || 1,
        plate = { name, filament, material, n, items: b.items };
      plate.text = `${JSON.stringify(plateJson(s, plate, { bed, gap }), null, 2)}\n`;
      plates.push(plate);
      touched.push(name);
    }
  }
  removed.push(...goingNames);
  plates.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (write) {
    // never through a link (own-files.mjs): every plate written or removed held to the guard before the first is
    const fresh = plates.filter((p) => p.text != null);
    for (const f of [...keeping.keys(), ...fresh.map((p) => plateFile(s.project, p.name))]) checkDesign(f);
    for (const n of removed) checkDesign(plateFile(s.project, n));
    // (an edited plate is kept before anything is written in its place, so a run cut short loses none)
    for (const [f, text] of keeping) writeDesign(f, text);
    for (const p of fresh) writeDesign(plateFile(s.project, p.name), p.text);
    for (const n of removed) removeDesign(plateFile(s.project, n));
  }
  return {
    bed,
    gap,
    touched,
    removed,
    renamed,
    kept,
    off: off.map((x) => ({ ...x, ...withFrom(by.get(x.part)) })),
    left: leftOff(s, parts, big, { bed, gap }),
    findings,
    plates: shownPlates(s, plates, gap),
  };
}

/**
 * Each plate's checks: what check says of a plate, the print check over the whole bed included (a surface with holes
 * failing, as cad check fails it: check.mjs openFails, issue #526), and where two of its parts stand too near each other.
 */
export async function checkPlate(ref) {
  const s = await buildAssembly(ref);
  return [...checkAssembly(s), ...plateFindings(s).map(openFails)];
}
