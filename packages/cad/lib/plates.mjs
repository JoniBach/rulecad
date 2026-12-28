// A machine's printed parts on beds: each object in its print orientation (as it's drawn, Z up, on the bed), grouped by
// filament, spaced by the first-layer rule, and written as plate assemblies, so check and export treat them as prints.
// Each plate remembers what's on it by the build's hash ("packed"): a changed part re-packs only its plate.
import fs from '#fs';
import path from '#path';
import { bounds, check as printCheck } from '@rulecad/printcheck';
import { locateIn, build } from './design.mjs';
import { paths, printerOf } from './workspace.mjs';
import { readJson } from './host.mjs';
import { peekRuleSet } from './rules.mjs';
import { CadError } from './errors.mjs';
import { assemblyPath, buildAssembly, checkAssembly } from './assembly.mjs';
import { printedParts } from './list.mjs';
import { partMaterials, projectMaterial } from './materials.mjs';
import { fittingBuilt, plasticOf, companions } from './fittings.mjs';
import { framesContext, beamBuilt, beamContext, laidSpec } from './beams.mjs';
import { checkDesign, writeDesign, removeDesign } from './own-files.mjs';
import { openFails } from './check.mjs';
import { newNameClash } from './name-clash.mjs';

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

// Every printed thing to go on a plate: built as printed, its filaments, how big
// (a printed fitting, a join's, a guide's or an item's own, goes on as its item's fitting laid as it prints: "pose": "print")
// (each with its material, lib/materials.mjs: its own where it names one, else the project's, so a plate is one plastic;
// a part of a metal is no print, and goes on none)
async function plateParts(s) {
  const out = [],
    items = new Map((s.items ?? []).map((it) => [it.id, it])),
    materials = partMaterials(s);
  for (const o of s.objects) {
    if (o.unplaced || o.role !== 'part' || !o.objName) continue;
    const mat = materials(o.id);
    if (!mat.printed) continue;
    if (o.beam?.printed) {
      // a printed beam, laid as it prints (lib/beams.mjs)
      const bi = (s.a.items || []).find((x) => x.id === o.id); // (the item as written: the built one holds the beam's model)
      if (!bi?.beam?.profile) continue;
      const beamSpec = laidSpec(bi, s.num, o.beam.length),
        b = beamBuilt({ id: o.id, beam: beamSpec }, s.num, o.id, beamContext(s.printer)).b,
        tris = b.parts.flatMap((p) => p.triangles),
        { lo, hi } = bounds(tris);
      out.push({
        id: o.id.replace(/\./g, '_'),
        source: o.id,
        object: o.objName,
        beam: beamSpec,
        set: {},
        filament: 'base',
        material: mat.name,
        hash: b.hash,
        lo,
        size: [hi[0] - lo[0], hi[1] - lo[1]],
        height: hi[2] - lo[2],
      });
      continue;
    }
    const it = o.fitting ? items.get(o.id) : null;
    if (o.fitting && !it?.fitting) continue;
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
      id: o.id.replace(/\./g, '_'),
      source: o.id,
      object: o.objName,
      ...(fitting ? { fitting } : {}),
      variant: o.variant,
      set: o.set || {},
      filament: fil,
      material: mat.name,
      hash: b.hash,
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
      id: c.id.replace(/\./g, '_'),
      source: c.of,
      object: b.object.name,
      fitting,
      set: {},
      filament: 'base',
      material: materials(c.of).name,
      hash: b.hash,
      lo,
      size: [hi[0] - lo[0], hi[1] - lo[1]],
      height: hi[2] - lo[2],
    });
  }
  return out;
}

// Shelves on a bed, largest first: as many plates as it takes
function pack(parts, { bed, gap }) {
  const sorted = [...parts].sort((a, b) => b.size[1] - a.size[1] || b.size[0] - a.size[0] || a.id.localeCompare(b.id)),
    beds = [];
  const room = bed - 2 * gap;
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
    let a;
    try {
      a = readJson(path.join(dir, f));
    } catch {
      continue; // (one that can't be read is no plate cad knows as its own: its name is taken, and it is left as it is)
    }
    const name = f.slice(0, -5);
    if (isPlateOf(s, name, a?.packed)) had.push({ name, a });
  }
  return { had: had.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), taken };
}

function plateJson(s, plate, { bed, gap }) {
  const origin = (bed - 2 * gap) / 2;
  return {
    title: `${s.a.title || s.name}: ${plate.filament}, plate ${plate.n}`,
    kind: 'plate',
    note: `Generated by cad plates from ${s.name}. Hand edits are replaced when a part on it changes.`,
    packed: {
      of: s.name,
      filament: plate.filament,
      material: plate.material,
      gap,
      parts: Object.fromEntries(plate.items.map(({ p }) => [p.id, p.hash])),
    },
    items: plate.items.map(({ p, x, y }) => ({
      id: p.id,
      ...(p.fitting ? { fitting: p.fitting } : p.beam ? { beam: p.beam } : { object: p.object }),
      ...(p.variant ? { variant: p.variant } : {}),
      ...(Object.keys(p.set).length ? { set: p.set } : {}),
      at: [n3(x - origin - p.lo[0]), n3(y - origin - p.lo[1]), n3(-p.lo[2])],
    })),
  };
}

/**
 * The plates of an assembly: a stale plate (a part on it changed or gone) and any new part packed again, every other plate left alone.
 * @param {object} s a built assembly @param {{ write?: boolean, gap?: number }} [options]
 * @returns {Promise<{ plates: object[], touched: string[], removed: string[], gap: number, bed: number, findings: object[] }>}
 */
export async function platesOf(s, { write = false, gap: asked } = {}) {
  const parts = await plateParts(s),
    { bed, gap } = rulesOf(s.project, asked),
    findings = [],
    plates = [],
    touched = [],
    removed = [],
    own = projectMaterial(s.project).name;
  if (!parts.length) throw new CadError('plates.empty', `${s.project}/${s.name} has nothing printed to put on a plate`);
  const big = parts.filter((p) => p.size[0] > bed - 2 * gap || p.size[1] > bed - 2 * gap);
  for (const p of big)
    findings.push({
      level: 'fail',
      text: `${p.id} (${p.object}) is ${Number(p.size[0].toFixed(1))} × ${Number(p.size[1].toFixed(1))} mm: bigger than the ${bed} mm bed, so it has no plate: split it or turn it`,
      code: 'plate.bed',
      refs: { item: p.id },
      values: { size: p.size, bed },
    });
  const by = new Map(parts.filter((p) => !big.includes(p)).map((p) => [p.id, p])),
    { had, taken } = existing(s, { write }),
    kept = new Set(),
    used = new Set();
  // A name an object of the project has is never a plate's: cad reads a name as an assembly first, so the plate would
  // hide the object, and every command given the name refuses it (name.clash). The next free number is taken, and a
  // plate already written under such a name is packed again under a free one, whether or not a part on it changed
  // (issue #868)
  const objectHas = (name) => !!newNameClash(s.project, name, 'assembly');
  // A plate stands if everything on it is still there and unchanged, and no object has taken its name
  for (const e of had) {
    const on = Object.entries(e.a.packed.parts || {}),
      // (its material too: a part whose json names another keeps its shape, and so its hash)
      plastic = e.a.packed.material ?? own,
      same = ([id, h]) => by.get(id)?.hash === h && by.get(id)?.material === plastic,
      ok = on.length && on.every(same) && e.a.packed.gap === gap && !objectHas(e.name);
    if (!ok) continue;
    kept.add(e.name);
    on.forEach(([id]) => used.add(id));
    plates.push({
      name: e.name,
      filament: e.a.packed.filament,
      material: plastic,
      a: e.a,
      // (an item added to the plate by hand is none of the assembly's parts: it stays in the file, and is not counted)
      items: e.a.items
        .filter((it) => by.has(it.id))
        .map((it) => {
          const p = by.get(it.id),
            origin = (bed - 2 * gap) / 2;
          return { p, x: it.at[0] + p.lo[0] + origin, y: it.at[1] + p.lo[1] + origin };
        }),
      stood: true,
    });
  }
  // Everything else, packed by material and filament; names reused from the plates that are going, so a changed part keeps its name
  const free = [...by.values()].filter((p) => !used.has(p.id)),
    byFilament = new Map();
  for (const p of free) {
    const key = `${p.material}|${p.filament}`;
    if (!byFilament.has(key)) byFilament.set(key, []);
    byFilament.get(key).push(p);
  }
  const goingNames = had.filter((e) => !kept.has(e.name)).map((e) => e.name);
  // Whether a new plate may not have a name: it is a plate's of this run, an object's, or that of any file in the
  // assemblies folder but a plate of this assembly's own that is going (issue #998)
  const isTaken = (name) =>
    plates.some((x) => x.name === name) || objectHas(name) || (taken.has(sameName(name)) && !goingNames.includes(name));
  for (const [key, list] of byFilament) {
    const [material, filament] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)],
      beds = pack(list, { bed, gap });
    let k = 0;
    const next = () => {
      const reuse = goingNames.find((n) => {
        const e = had.find((x) => x.name === n);
        return e?.a.packed.filament === filament && (e.a.packed.material ?? own) === material && !objectHas(n);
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
      plate.a = plateJson(s, plate, { bed, gap });
      plates.push(plate);
      touched.push(name);
    }
  }
  for (const n of goingNames) removed.push(n);
  plates.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (write) {
    // never through a link (own-files.mjs): every plate written or removed held to the guard before the first is
    const fresh = plates.filter((p) => !p.stood).map((p) => p.name);
    for (const n of [...fresh, ...removed]) checkDesign(plateFile(s.project, n));
    for (const p of plates)
      if (!p.stood) writeDesign(plateFile(s.project, p.name), `${JSON.stringify(p.a, null, 2)}\n`);
    for (const n of removed) removeDesign(plateFile(s.project, n));
  }
  const grams = new Map(printedParts(s).map((x) => [x.id.replace(/\./g, '_'), x]));
  return {
    bed,
    gap,
    touched,
    removed,
    findings,
    plates: plates.map((p) => ({
      name: p.name,
      filament: p.filament,
      material: p.material,
      parts: p.items.map(({ p: q, x, y }) => ({
        id: q.id,
        object: q.object,
        x: n3(x + gap),
        y: n3(y + gap),
        w: n3(q.size[0]),
        d: n3(q.size[1]),
      })),
      grams: n3(p.items.reduce((t, { p: q }) => t + (grams.get(q.id)?.grams ?? 0), 0)),
      minutes: p.items.reduce((t, { p: q }) => t + (grams.get(q.id)?.minutes ?? 0), 0),
      stood: !!p.stood,
    })),
  };
}

/**
 * Each plate's checks: what check says of a plate, the print check over the whole bed included (a surface with holes
 * failing, as cad check fails it: check.mjs openFails, issue #526).
 */
export async function checkPlate(ref) {
  const s = await buildAssembly(ref),
    printer = printerOf(s.project),
    rules = Object.fromEntries(Object.keys(peekRuleSet(printer).rules).map((k) => [k, s.num(`${printer}.${k}`)])),
    printed = s.parts.filter((p) => p.role !== 'reference');
  return [
    ...checkAssembly(s),
    ...printCheck(
      printed.flatMap((p) => p.triangles),
      rules,
      { parts: printed },
    ).map(openFails),
  ];
}
