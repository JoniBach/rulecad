// Model links: a design or an assembly as the model page's data (@rulecad/model-link): its parts (each on its filament
// slot), the rules card and sheet, a board's 2D views, an assembly's joints. Used by cad link and cad show.
import path from 'node:path';
import { fromParts, fromShapes, encode } from '@rulecad/model-link';
import { fmt, peekRuleSet } from './rules.mjs';
import { paths, config, DEFAULT_VIEW, printerOf } from './workspace.mjs';
import { readJson } from './host.mjs';
import { pcbEngine } from './design.mjs';
import { shapes, motionData, checkAssembly, wireRoutesOf } from './assembly.mjs';
import { slotOf } from './threemf.mjs';
import { taskData, stepsData, buildData, ledgerRows } from './buildpage.mjs';
import { beamSheet } from '@rulecad/frames';
import { cutListOf } from './beams.mjs';

/** The project's filaments: { base: { slot: 1, … }, legend: { slot: 2, … } } in project.json. @param {string} project */
export const filaments = (project) => readJson(path.join(paths.project(project), 'project.json')).filaments || {};
/**
 * The material a print file names (written into the 3MF for the slicer): the object's own ("material": "PETG"), else
 * the project's (project.json's "material"), else none.
 * @param {string} project @param {string} [own] the object's material, or a plate's
 * @returns {string | null}
 */
export function printMaterial(project, own) {
  const text = (m) => (typeof m === 'string' && m.trim() ? m.trim() : null); // (a material is a name: anything else names none)
  if (text(own)) return text(own);
  try {
    return text(readJson(path.join(paths.project(project), 'project.json')).material);
  } catch {
    return null; // (no project.json to read: no material named)
  }
}
/**
 * The bed a print file lays its objects out on: the project's printer's "bed" rule (a size in mm, or [x, y, z]), as cad
 * check and cad plates read it; 256 mm (Bambu Lab's X1 and P1) where it gives none.
 * @param {string} project
 * @returns {number | number[]}
 */
export function printBed(project) {
  let bed = null;
  try {
    bed = peekRuleSet(printerOf(project)).rules?.bed?.value;
  } catch {
    bed = null; // (no printer's rules to read: the usual bed)
  }
  const ok = (x) => typeof x === 'number' && x > 0;
  return ok(bed) || (Array.isArray(bed) && bed.length >= 2 && bed.slice(0, 2).every(ok)) ? bed : 256;
}

export const VIEW = process.env.CAD_VIEW_URL || config.viewUrl;
/**
 * A line to print with links when they open a model page other than the kit's own: a workspace from elsewhere can
 * name any site in its cad.config.json, and the person sharing a link should see where it leads. Null for the kit's.
 * @param {string} [view] the page the links open
 * @returns {string | null}
 */
export function viewNote(view = VIEW) {
  if (view === DEFAULT_VIEW) return null;
  const from = view === process.env.CAD_VIEW_URL ? 'CAD_VIEW_URL' : `"viewUrl" in cad.config.json`;
  return `note: these links open ${view}, the model page ${from} names, not the kit's own (${DEFAULT_VIEW})`;
}
/**
 * A link to the model page; one the page would turn away is an error here, not when someone opens it.
 * @param {any} model
 * @param {{ target?: 'address' | 'gist', shortenable?: boolean }} [options] target: where the data will go, 'address' (the link itself, which a
 * browser opens only up to about 2,000,000 characters) or 'gist' (a short link's Gist, which holds the largest model);
 * shortenable: false when the workspace names no shorten target, so a link too long for a browser says how to set one
 * up (cad link --short alone would make the same long link again)
 * @returns {Promise<string>}
 */
export async function linkTo(model, { target = 'address', shortenable = true } = {}) {
  let token;
  try {
    token = await encode(model, { target }); // (encode() checks the model as the page will)
  } catch (e) {
    const setUp =
      !shortenable && /longer than a browser can open/.test(e.message)
        ? `. Short links need a place to keep the data: add "shorten": "gist" to "targets" in cad.config.json (it uses the gh command, signed in to GitHub), then run cad link --short`
        : '';
    throw new Error(`no link: ${e.message}${setUp}`);
  }
  return `${VIEW}#m=${token}`;
}

// The rules sheet: each object's variables, then the rules they use (once each)
export function sheet(objects, { noRules = false } = {}) {
  if (noRules) return {};
  const rows = [],
    seen = new Set(),
    trim = (r) => {
      while (r.length && (r[r.length - 1] === '' || r[r.length - 1] == null)) r.pop();
      return r;
    };
  for (const [obj, entries] of objects)
    for (const e of entries) {
      if (!e.name.includes('.'))
        rows.push(trim([obj, e.label || e.name, fmt(e.value), e.unit || '', e.rule || '', e.expr || '']));
    }
  for (const [, entries] of objects)
    for (const e of entries) {
      if (!e.name.includes('.') || !e.used || e.private || seen.has(e.name)) continue;
      seen.add(e.name);
      const [set, name] = e.name.split('.');
      rows.push(
        trim([
          set,
          name,
          fmt(e.value),
          e.unit || '',
          e.rule || '',
          e.expr || '',
          e.kind || '',
          e.source || '',
          e.checked || '',
        ]),
      );
    }
  return rows.length ? { sheet: rows } : {};
}

const triangles = (polys) => polys.flatMap((t) => t.slice(1, -1).map((_, i) => [t[0], t[i + 1], t[i + 2]]));

/** A built design as a model: full print precision (triangles), the rules card and sheet, exactly which version it is. */
export async function objectModel(b, { title, version, src, set, filaments: fil = {}, noRules = false }) {
  return {
    title,
    version,
    src,
    ...(set ? { set } : {}),
    material: b.object.material,
    orientation: b.object.orientation,
    rules: b.entries.filter((e) => e.show).map((e) => [e.label || e.name, fmt(e.value), e.unit || '']),
    ...sheet([[b.object.name, b.entries]], { noRules }),
    ...(b.circuit ? { views: await (await pcbEngine()).views(b.circuit) } : {}), // boards: the 2D board and schematic
    ...(b.circuit ? await fabOf([[b.object.name, version, b]]) : {}), // and the zip to order it with
    ...fromParts(
      b.parts.map((p) => ({
        name: p.name,
        role: p.role,
        label: p.label,
        slot: slotOf(fil, p.filament),
        triangles: triangles(p.triangles),
      })),
    ),
  };
}

// Each board's fab zip (cad export's: Gerbers, drill files, BOM, placement), for the page to offer as a download. A
// board whose files can't be made here (one that needs KiCad, without it) goes without, and says why
async function fabOf(boards) {
  const pcb = await pcbEngine(),
    { zip, fabName } = await import('@rulecad/model-link'),
    fab = [];
  for (const [name, version, b] of boards) {
    try {
      const files = await pcb.fabFiles(b.circuit, name, { source: b.source });
      fab.push({
        name: fabName(`${name}${version ? `@${version}` : ''}-fab`),
        zip: Buffer.from(await zip(Object.entries(files))).toString('base64'),
      });
    } catch (e) {
      console.error(`  ${name}: no fab zip in the link (${String(e.message || e).split('\n')[0]})`);
    }
  }
  return fab.length ? { fab } : {};
}

/** A built assembly as a model: each shape once and placed (nine keys cost one keycap), its boards' views, its joints. */
export async function assemblyModel(s, { title, versions, filaments: fil = {}, noRules = false, steps }) {
  // a beam is labelled by its mark (beams that are the same share one, as the cut list and the sheets name them), so the
  // parts list groups them and a beam picked shows its mark
  const marks = new Map(s.objects.filter((o) => o.mark).map((o) => [o.id, o.mark])),
    labelOf = (q, p) =>
      marks.has(q.item)
        ? `mark ${marks.get(q.item)}: ${String(q.label).replace(/^[^:]*: mark \w+, /, '')}`
        : p.object || p.label;
  const placed = shapes(s.parts),
    list = placed.shapes.length
      ? placed.place.map(([i, ...m], n) => {
          const p = placed.shapes[i].part;
          return {
            shape: i,
            role: p.role,
            label: labelOf(s.parts[n], p),
            slot: slotOf(fil, p.filament),
            triangles: triangles(placed.shapes[i].triangles),
            matrix: m,
            name: s.parts[n].name,
          };
        })
      : [];
  // A pose that sets items' variables draws some parts differently (a flexure bent): each such part's shape in that
  // pose goes in the link as a "pose" part, placed as the part is, to be swapped in when the page shows the pose
  const alts = [];
  if (list.length)
    for (const pose of Object.keys(s.motion?.poses || {})) {
      const t = s.at(pose);
      t.parts.forEach((q, n) => {
        const p = s.parts[n];
        if (!p || !q || q.name !== p.name || q.hash === p.hash) return;
        alts.push({ of: n, pose });
        list.push({
          shape: `${q.hash}@pose`,
          role: 'pose',
          label: list[n].label,
          triangles: triangles(q.localTriangles),
          matrix: list[n].matrix,
          name: `${p.name}@${pose}`,
        });
      });
    }
  const model = {
    title,
    version: versions,
    src: `${s.project}/${s.name}`, // object versions are in version: the file name stays short
    ...(s.a?.show === 'built' ? { show: 'built' } : {}), // its references drawn solid on the page
    rules: [],
    ...sheet(
      [...new Map(s.objects.filter((o) => o.built?.entries).map((o) => [o.objName, o.built.entries])).entries()],
      { noRules },
    ),
    // Its boards' 2D views (copper, schematic), so one link holds the whole build: tabs over the 3D model
    ...(await (async () => {
      const boards = [...new Map(s.objects.filter((o) => o.built?.circuit).map((o) => [o.objName, o])).values()];
      if (!boards.length) return {};
      const pcb = await pcbEngine(),
        views = [];
      for (const o of boards)
        for (const [n, svg] of await pcb.views(o.built.circuit))
          views.push([boards.length > 1 ? `${o.objName} ${n}` : n, svg]);
      return { views, ...(await fabOf(boards.map((o) => [o.objName, o.version || o.built.object?.version, o.built]))) };
    })()),
    ...fromShapes(list),
  };
  // each mark's cut-and-drill sheet, as a 2D view (Beams: A, B ..): a beam picked in the model opens its own
  const cut = marks.size ? cutListOf(s) : null;
  if (cut)
    model.views = [
      ...(model.views ?? []),
      ...cut.marks.map((m) => [
        `Beams: ${m.mark}`,
        beamSheet(m.beam, { mark: m.mark, items: m.items, grams: m.grams }).svg,
      ]),
    ];
  // (an assembly with poses that redraw parts but no joints still gets its motion: the poses and the swap need it, #652)
  Object.assign(model, motionData(s, { poses: alts.length > 0 }));
  if (alts.length) {
    // the shapes parts take in other poses, on the same items, and which pose shows which
    model.motion.part.push(...alts.map((x) => model.motion.part[x.of]));
    model.motion.swap = {};
    alts.forEach((x, i) => (model.motion.swap[x.pose] ||= []).push([x.of, list.length - alts.length + i]));
  }
  // A machine's link carries the rest of the project: its task, a drawing to play, its wires' routes, the build page
  // (an assembly with screws has one too: its shopping list and its steps, each with its screws and key)
  if (s.wires?.length) model.wires = wireRoutesOf(s);
  if (s.task || s.wires?.length || s.a.fasten?.length || s.objects.some((o) => o.bought || o.motor)) {
    const findings = s.task ? checkAssembly(s) : [];
    if (s.task && model.motion) {
      model.task = taskData(s, findings);
      const carried = stepsData(s, steps);
      if (carried) model.steps = carried;
    }
    Object.assign(model, await buildData(s));
    if (!noRules && s.task) {
      const rows = ledgerRows(s, findings);
      if (rows.length) model.sheet = [...rows, ...(model.sheet ?? [])];
    }
  }
  return model;
}
