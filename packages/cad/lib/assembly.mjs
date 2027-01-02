// Assemblies: objects placed together, in projects/<project>/assemblies/<name>.json.
//   kind "fit":   to check how parts go together (references allowed: the switch a keycap fits on). Supports are
//                 left out: they're removed before parts go together.
//   kind "plate": a print plate, everything laid out on the bed and exported as one 3MF
// {
//   "title": "Keycap on a switch", "kind": "fit", "uses": ["mx"],
//   "requires": { "keycap": "^0.2.0" },                      versions each object must be (^ same major, ~ same minor)
//   "items": [ { "id": "switch", "object": "mx-switch" },
//              { "id": "cap", "object": "keycap", "at": [0, 0, "switch.housing_top - cap.lift"], "rotate": [0, 0, 90] } ],
//   "fits": [ { "a": "cap.cap", "b": "switch.stem", "min": 0, "max": "x1c.fit", "note": "slot over the stem" } ]
// }
// Positions are expressions over rules (mx.pitch) and items' variables (cap.lift); rotate is degrees about x, y, z,
// applied before at (a repeated item turns as a whole, its copies with it). An item can pin a release: "object": "keycap@0.2.1". fits measure the closest gap between two
// items or item.parts; a negative min is a press fit, the two into each other no deeper than that (mm), and
// "overlap": "allowed" lets them overlap by any amount.
// A holes fit follows each of a board's mounting holes down its screw's path into another part:
//   { "holes": "pcb.board", "into": "case.body", "depth": "m2.insert_length", "label": "Screws find their inserts" }
// The path must be clear for depth mm (it lands in a hole) and solid within "ring" mm of it (default: the hole's
// diameter) half way down, so the screw has something to grip. "direction": "up" for screws from below.
// A screwed joint is a fasten (lib/fasten.mjs): { "screw": "M3 cap", "through": ["bracket"], "into": "base", "at": ["bracket.h1"] }.
// Its holes are read from the parts as drawn, its screws placed as reference parts, and it holds as a fit that fastens does.
// Beams are held to each other by joins (lib/joins.mjs): { "kind": "blind", "a": "y1.a", "b": "x1.back@120" }. Each puts
// its operations on both beams and its screws into fasten before anything is built, and is checked once it is.
import { host, readJson, kitFile } from './host.mjs';
import { env } from './env.mjs';
import { writeCacheFile, readCacheJson } from './cache-file.mjs';
import crypto from '#crypto';
import path from '#path';
import { loadRuleSet } from './rules.mjs';
import { evaluateNamed } from './expressions.mjs';
import { estimatesFinding } from './estimates.mjs';
import { wsRoot, workspace, withWorkspace, paths, printerOf, ruleSetOf } from './workspace.mjs';
import { plainName, isPlainName } from './names.mjs';
import { refuseMalformed } from './schema.mjs';
import {
  IN_FROM,
  byItem,
  insideValues,
  kindSaid,
  refusePoses,
  refuseUnread,
  refuseValue,
  variableInside,
} from './inside.mjs';
import { locateIn, build, readObject, jscad } from './design.mjs';
import { materialise } from './versions.mjs';
import { satisfies } from '@rulecad/versions';
import { bounds } from '@rulecad/printcheck';
import { closest, closestAt, inside, distanceToFace, overlapAt } from '@rulecad/fit';
import { keys as keyCentres, readLayout } from './layout.mjs';
import { jointDriven, jointMoves, jointSlides, jointTurns } from './joint-kinds.mjs';
import { ITEM_CARRIES, OBJECT_CARRIES, builderOf, carried, kindsOf, oneKind } from './items.mjs';
import { JOINTS, jointType, frameMatrix as frame, jointValues, placeItems, jointMatrix } from '@rulecad/model-link';
import { turn, mul, inv } from '@rulecad/model-link/matrix';
import {
  gearModel,
  internalModel,
  rackModel,
  mesh as meshOf,
  phase,
  rackPhase,
  contact,
  wormModel,
  wormMesh,
  bevelModel,
  bevelMesh,
  compoundEfficiency,
} from '@rulecad/gears';
import { ops as booleans } from '@rulecad/shapes';
import { motorDrives, shaftFits, loadsOf, motorChecks, shaftFit, axisOf } from './motors.mjs';
import { runningChecks, seatFit } from './seats.mjs';
import { projectPrinter } from './printer.mjs';
import { seatSize } from '@rulecad/shapes';
import { wiresOf, wireChecks } from './wires.mjs';
import { madeParts } from './list.mjs';
import { assumedAmong } from './materials.mjs';
import { taskOf, taskChecks } from './task.mjs';
import { powerChecks } from './power.mjs';
import { loadChecks, beyond, plannedAccel } from './loads.mjs';
import { gripChecks } from './grip.mjs';
import { gaitOf, gaitChecks, gaitSequence } from './gait.mjs';
import { boughtFindings, boughtSets } from './bought.mjs';
import { orderChecks } from './order.mjs';
import { beamPlace, beamAddress, beamContext, beamFindings, marksOf, framesContext } from './beams.mjs';
import { fittingFindings, footFindings, plasticOf } from './fittings.mjs';
import { expandJoins, joinChecks, joinDropChecks } from './joins.mjs';
import { expandFrame, frameText } from './framegen.mjs';
import { frameChecks } from './framecheck.mjs';
import { sizeChecks } from './framesize.mjs';
import { frameHeatChecks } from './frameheat.mjs';
import { expandPanels, panelFindings, PANEL_CHECK } from './panels.mjs';
import { expandServices, serviceFindings } from './services.mjs';
import { expandGuides, guideFindings, guideBudgetFindings } from './guides.mjs';
import { beltLoads } from './belts.mjs';
import { slotNutChecks } from './slotnuts.mjs';
import { frameSquareChecks, frameBuild } from './framebuild.mjs';
import { entryName } from './origin.mjs';
import { madeName } from './made-names.mjs';
import { mm, mm2, isNamed, top, dot, sub, add, scale, cross, norm, unit } from './helpers.mjs';
let pinning = null; // lib/pins.mjs, loaded with the first assembly whose fits name pins
let fastening = null; // lib/fasten.mjs, loaded with the first assembly that has a fasten: the rest start as fast as before

/**
 * The names a repeated item's copies get: an ending after the item's id (lib/made-names.mjs), its place along x
 * (key-0, key-1), or along x and y (key-0-3), or a layout's row and column (key-0-3). Edit validation (lib/edit.mjs
 * madeBy) reads it to know them.
 */
export const REPEAT_NAMES = { items: { copy: '#', grid: '#-#' } };

/**
 * The file an assembly is kept in, from its project/name: projects/<project>/assemblies/<name>.json.
 */
export const assemblyPath = (ref) => {
  const [project, name] = String(ref).split('/');
  return path.join(paths.project(project), 'assemblies', `${plainName(name, 'assembly name')}.json`);
};
/**
 * Whether project/name (with or without @version) names an assembly the workspace has; a path or a name that climbs
 * out is not one.
 */
export const isAssembly = (ref) => {
  const [project, name] = String(ref).split('@')[0].split('/');
  return isPlainName(project) && isPlainName(name) && host.exists(assemblyPath(`${project}/${name}`));
}; // (a path or a name that climbs is not an assembly: locate() says what it is)

/**
 * The command line's --set on an assembly, { "hook.reach": "60" }, as the overrides buildAssembly takes,
 * { hook: { reach: "60" } }: each name is an item of the assembly's own and one of that item's object's variables, or,
 * on through an item that is an assembly, a variable of an object inside it (arm.hook.reach). Anything else is refused by
 * name, never passed over: a bought part, a beam or a motor takes no --set. The values stay as typed: the build reads
 * each by its variable's kind, and holds it to the variable's tweak range, as it does for an object's --set.
 * @param {string} ref project/assembly @param {Record<string, string | undefined>} set @returns {Record<string, Record<string, string>>}
 */
export function assemblyOverrides(ref, set) {
  const names = Object.keys(set);
  if (!names.length) return {};
  const [project] = ref.split('/'),
    file = path.relative(wsRoot(), assemblyPath(ref)),
    a = readJson(assemblyPath(ref));
  // (the file against its schema first, as the build reads it: a malformed list is refused by file and field)
  refuseMalformed(a, 'assembly', file, duplicateIds(a, file));
  const items = (a.items || []).filter((it) => it && typeof it.id === 'string'),
    out = {};
  for (const [k, v] of Object.entries(set)) {
    const said = `--set ${k}${v === undefined ? '' : `=${v}`}`,
      at = k.indexOf('.');
    if (at < 0)
      throw new Error(
        `${said}: on an assembly, name an item's variable as <item>.<variable> (items: ${items.map((it) => it.id).join(', ') || 'none'})`,
      );
    if (v === undefined || v === '') throw new Error(`${said}: give the value after an =, as ${k}=…`);
    const id = k.slice(0, at),
      name = k.slice(at + 1),
      it = items.find((x) => x.id === id);
    if (!it)
      throw new Error(`${said}: ${ref} has no item "${id}" (items: ${items.map((x) => x.id).join(', ') || 'none'})`);
    if (it.assembly) {
      if (!name.includes('.'))
        throw new Error(
          `${said}: item ${id} is the assembly ${it.assembly}: go on to an item of it, as ${id}.<item>.<variable>`,
        );
      variableInside(project, String(it.assembly), name, said);
      (out[id] ||= {})[name] = v;
      continue;
    }
    if (!it.object)
      throw new Error(
        `${said}: item ${id} is ${kindSaid(it)}, and --set reaches the variables of objects only: change it in ${ref}'s file`,
      );
    const objName = String(it.object).split(/[:@]/)[0],
      vars = readObject(locateIn(project, objName, `${assemblyPath(ref)}, item ${id}'s "object"`)).variables || {};
    if (!Object.hasOwn(vars, name))
      throw new Error(
        `${said}: item ${id} (${objName}) has no variable "${name}" (variables: ${Object.keys(vars).join(', ') || 'none'})`,
      );
    (out[id] ||= {})[name] = v;
  }
  return out;
}

export { satisfies }; // from @rulecad/versions

/**
 * Items, joints and wires that share an id in an assembly as written, as failing findings naming both entries: a pose
 * would turn two joints of one name together, and a joint to an item of a doubled name would find the wrong one. cad add
 * refuses a second; a file written by hand or by an agent is held to the same here (issue #523).
 * @param {any} a the assembly as read @param {string} file as said @returns {import('../finding-type.mjs').Finding[]}
 */
export function duplicateIds(a, file) {
  const out = [];
  for (const list of ['items', 'joints', 'wires']) {
    const first = new Map();
    (Array.isArray(a?.[list]) ? a[list] : []).forEach((x, i) => {
      if (typeof x?.id !== 'string') return;
      if (!first.has(x.id)) first.set(x.id, i);
      else
        out.push({
          level: 'fail',
          text: `${file}: ${list}[${first.get(x.id)}] and ${list}[${i}] are both "${x.id}": give each its own id`,
          code: 'assembly.ids',
          refs: { file, path: `${list}[${i}]`, id: x.id },
        });
    });
  }
  return out;
}

// A part's faces moved to where it stands, made when first read: a pose that only some checks look at (a gait's
// frames, a sweep's steps) moves only the faces they read, and none it never reads
function pushMoved(out, p, move, part) {
  facesWhenRead(part, (key) => move(p[key]));
  out.push(part);
}
// An object's polygons and triangles, made by make(key) when first read and kept; set, they keep what is set, as a
// plain field would
function facesWhenRead(o, make) {
  const keep = (key, value) =>
    Object.defineProperty(o, key, { value, writable: true, enumerable: true, configurable: true });
  for (const key of ['polygons', 'triangles'])
    Object.defineProperty(o, key, {
      get() {
        const v = make(key);
        keep(key, v);
        return v;
      },
      set(v) {
        keep(key, v);
      },
      enumerable: true,
      configurable: true,
    });
}

// buildAssembly('keyboard/keycap-on-switch') -> { a, project, name, items, parts, objects, fits, requires, values, num }
//   parts: [{ name: 'cap.cap', item, leaf, role, label, geometry, polygons, triangles, shape, m }], placed. item: the
//   top-level item it belongs to; leaf: the object instance (key-0-0.cap), for overlap checks inside components too;
//   shape: which built object part it is (the same for every copy), with its faces unmoved in local and localTriangles
//   (snapped, for pictures and prints) and its solid in localGeometry (as built, which overlaps are measured on), and m
//   its placement (a JSCAD mat4), so repeated shapes can be sent once and placed (shapes()).
//   objects: every object instance, nested ones included; fits and requires: this assembly's and its components'.
// An item is an object ("object": "keycap") or another assembly ("assembly": "keycap-on-switch"), placed by at and
// rotate. "repeat": { "x": { "count": "plate.cols", "step": "mx.pitch" }, "y": { … } } makes a grid of copies, with
// ids like key-0-2 (column, row) and at as the first copy's place.
// "repeat": { "layout": "plate/staggered-54", "step": "mx.pitch", "width": "cap.units" } places a copy at each key of
// an object's layout (layouts in plate.json), centred on at, with ids like key-0-11 (row, key; row 0 at the back).
// width names a variable set to each key's width in units: in a component, <item>.<variable>. "rows": { "cap.row":
// ["R1", "R2", …] } sets a variable to one value per row, and "each": { "cap.profile": "oem" } one value for every copy.
// With a layout file ("layout": "staggered", in projects/<project>/layouts/), "per": { "cap.legend": "legend",
// "cap.row": "row" } sets inputs from each key's own properties: the layout says what each key is.
// "place": false builds an item only for its values (what other items' from and positions read): nothing of it is placed,
// checked or printed.
// An object item can be a variant: "object": "keycap:oem-r3" (or "variant": "oem-r3"), and pin a release: "keycap@0.4.0".
// An item that is an assembly takes "set" and "from" too, each name the item inside and its variable ("foot.w", or
// "knee.pin.d" two deep: lib/inside.mjs); a pose sets them as "leg.foot.w".
// Where several give one variable, on an object and on an assembly alike, each wins over the ones before it: the object's
// own value, the item's "set", its "from", the pose's setting, --set (or what an assembly outside gives), and the
// values of the item's own layout.
// overrides: { itemId: { variable: value } }, set on this assembly's items by the assembly that uses it.
// opts.bent: { itemId: { variable: value } }, set on them by a pose of the assembly that uses it: drawn so, and printed
// without (an object's `set`, which cad plates lays it by, leaves a pose's out).
// opts: { mirror: true } builds each object with its mirror settings (cad show); { assembly } builds that assembly, as
// read, in place of the file's (cad frame --size --write checks what it would write before writing it).
// opts.workspace: the workspace to build in (workspace.mjs openWorkspace), else the one the call runs in.
export function buildAssembly(ref, stack = [], overrides = {}, opts = {}) {
  return withWorkspace(opts.workspace, () => buildAssemblyHere(ref, stack, overrides, opts));
}
async function buildAssemblyHere(ref, stack, overrides, opts) {
  await measurer();
  const outer = overrides;
  const [project, name] = ref.split('/');
  if (stack.includes(ref)) throw new Error(`assembly ${ref} contains itself (${[...stack, ref].join(' → ')})`);
  let a = opts.assembly ? structuredClone(opts.assembly) : readJson(assemblyPath(ref));
  // The file against its schema first, and each id in it once: a mistake is named by its file and field, never met later
  // as a JavaScript error naming neither (issue #523)
  const file = `${path.relative(wsRoot(), assemblyPath(ref))}${opts.assembly ? ' (as it would be written)' : ''}`;
  refuseMalformed(a, 'assembly', file, duplicateIds(a, file));
  // A pose may set items' variables as well as joints ("cocked": { "run": -30, "action.travel": 25 }): a flexure bent
  // as the pose bends it, while the part itself is printed as drawn. The pose being built sets them on its items.
  const itemSets = (name) => {
    const out = {};
    for (const [k, v] of Object.entries(a.poses?.[name] || {}))
      if (k.includes('.')) {
        const [item, ...rest] = k.split('.');
        (out[item] ||= {})[rest.join('.')] = v;
      }
    return out;
  };
  const builtPose = opts.pose ?? a.pose ?? Object.keys(a.poses || {})[0];
  const ownSets = typeof builtPose === 'string' ? itemSets(builtPose) : {};
  overrides = { ...overrides };
  const bentBy = opts.bent || {}; // (what a pose of the assembly outside sets on this one's items)
  // Each item as the file has it, for a refusal to name its place
  const places = new Map((a.items || []).map((it, i) => [it?.id, `items[${i}]`]));
  const placeOf = (id, more = '') => ({ file, ...(places.has(id) ? { path: `${places.get(id)}${more}` } : {}) });
  const printer = printerOf(project),
    prints = projectPrinter(project); // (its figures, for the checks: every item is of this project, so one printer)
  if (a.kind === 'plate' && !(a.uses || []).includes(printer)) a.uses = [...(a.uses || []), printer]; // a plate is checked as a print
  const values = Object.fromEntries(
    (a.uses || []).map((u) => {
      const s = loadRuleSet(ruleSetOf(u, project)); // ("printer": the project's, read as printer.<rule>)
      return [u, Object.fromEntries(Object.entries(s.rules).map(([k, r]) => [k, r.value]))];
    }),
  );

  // Names in positions: rule sets (mx.pitch), items' variables (cap.lift), or into components (key-0-0.cap.lift).
  // Rule values may still be expressions (rules referring to rules): resolved on demand.
  const seen = new Set(),
    ids = [];
  // What a name in an expression may start with: a rule set, an item, built already or not yet, or a repeated one's copy
  const names = () => [
    ...new Set([...Object.keys(values), ...(a.items || []).map((it) => it?.id).filter((id) => typeof id === 'string')]),
  ];
  const lookup = (n) => {
    const path = n.split('.');
    if ((a.uses || []).includes(path[0])) seen.add(n);
    if (!(path[0] in values))
      throw new Error(
        `"${n}": no item or rule set "${path[0]}" (items: ${ids.join(', ') || 'none yet'}; uses: ${(a.uses || []).join(', ') || 'none'})`,
      );
    let v = values;
    for (const k of path) v = v?.[k];
    if (typeof v === 'string')
      v = evaluateNamed(v, (k) => lookup(k.includes('.') ? k : `${path.slice(0, -1).join('.')}.${k}`), names());
    if (typeof v !== 'number') throw new Error(`"${n}" isn't a number`);
    return v;
  };
  // An expression's value; where it fails, the field it was read from (at) is named, or else the expression itself
  const num = (x, at) => {
    try {
      return evaluateNamed(x, lookup, typeof x === 'string' ? names() : []);
    } catch (e) {
      e.message = at ? `${at}: ${e.message}` : /^is not/.test(e.message) ? `"${x}" ${e.message}` : e.message;
      throw e;
    }
  };
  // A generated frame (lib/framegen.mjs): "frame": { "kind": "box", "inside": [..] } into beams, joins and their ends, first
  let generated = null;
  if (a.frame && typeof a.frame === 'object' && !Array.isArray(a.frame))
    ({ a, frame: generated } = expandFrame(a, num, framesContext()));
  const beside = beamContext(prints); // (the steps below work out the beams they join and hold as the build then does)
  // Joins between beams (lib/joins.mjs): their operations go on the beams and their screws into fasten before anything is built
  let joins = [];
  if (a.joins != null) ({ a, joins } = expandJoins(a, num, beside, plasticOf(project)));
  // Panels (lib/panels.mjs): each placed on its bay, its clips or a door's hinges, handle and catch added with their fastens
  let panels = [];
  if ((a.items || []).some((it) => it?.panel)) ({ a, panels } = expandPanels(a, num, beside, plasticOf(project)));
  // Services (lib/services.mjs): a bought board or supply on its printed mount, a wire's run along a slot held by clips
  let mounts = [],
    runs = [];
  if (
    (a.items || []).some((it) => it?.mount != null) ||
    (a.wires || []).some((w) => (w?.via ?? []).some((v) => v && typeof v === 'object'))
  )
    ({ a, mounts, runs } = expandServices(a, num, beside, plasticOf(project)));
  // Guides (lib/guides.mjs): a rail on a beam's face, its screws into the slot, each carriage on its own sliding joint
  let guides = [];
  if (a.guides != null) ({ a, guides } = expandGuides(a, num, beside, plasticOf(project)));
  const { transform } = jscad.transforms;

  const items = [],
    parts = [],
    objects = [],
    fits = [],
    requires = [];
  for (const [k, r] of Object.entries(a.requires || {})) requires.push({ object: k, range: r, from: ref });
  const built = new Map(); // each object or component is built once per set of values, however many copies are placed
  // The component an item is, built with the values its items are given (made: { "foot.w": 16 }) and the ones a pose
  // sets on them (bent). A pose names the outer assembly's joints, and an assembly given in place of a file is this one:
  // neither goes on to its items
  const component = (it, made, bent, more = {}) =>
    buildAssembly(`${project}/${it.assembly}`, [...stack, ref], byItem(made), {
      ...opts,
      pose: undefined,
      assembly: undefined,
      bent: byItem(bent),
      ...more,
    });
  // The values an item that is an assembly is given, each held to the variable it names inside: values by whole name,
  // and says(name) the field that gives it, with its place in the file
  const insideOf = new Map();
  const held = (it, given, says) => {
    for (const [n, v] of Object.entries(given)) {
      const [said, where, hint] = says(n),
        k = `${it.assembly}/${n}`;
      if (!insideOf.has(k)) insideOf.set(k, variableInside(project, String(it.assembly), n, said, where));
      refuseValue(n, insideOf.get(k), v, said, where, hint);
    }
  };
  refusePoses(a, project, file);
  const source = async (it, extra, by = {}) => {
    // a motor, a bought part, a beam, a fitting, a panel or a guide's part: built as its kind says (lib/items.mjs)
    const kind = builderOf(it);
    if (kind?.key) {
      const key = kind.key(it);
      if (!built.has(key)) built.set(key, kind.build(it, { num, project, printer: prints }));
      return built.get(key);
    }
    if (kind) {
      const b = await kind.build(it, { num, project, printer: prints });
      if (!built.has(b.key)) built.set(b.key, b);
      return built.get(b.key);
    }
    // from: inputs worked out from items built before this one ({ "usb_y": "board.pcb.pico_y" }): numbers, in this
    // assembly's names, so a part can take a value only another part knows once it's built
    // (on an item that is an assembly, each value by its whole name, "foot.w": lib/inside.mjs)
    const whole = (x, field) =>
      it.assembly ? insideValues(x, `item ${it.id}: ${field}`, placeOf(it.id, `.${field}`)) : x || {};
    const own = whole(it.set, 'set'),
      from = Object.fromEntries(
        Object.entries(whole(it.from, 'from')).map(([k, x]) => [k, num(x, `item ${it.id}: from.${k}`)]),
      ),
      over = whole(overrides[it.id], 'the values given it'),
      last = it.assembly
        ? Object.assign(
            {},
            ...Object.entries(extra).map(([n, v]) =>
              insideValues({ [n]: v }, `item ${it.id}: repeat.${by[n]}`, placeOf(it.id, `.repeat.${by[n]}`)),
            ),
          )
        : extra,
      bentIn = whole(bentBy[it.id], 'the values given it');
    // What it is made with: at rest, whatever the pose
    const base = { ...own, ...from, ...over, ...last };
    if (it.assembly) {
      // (a name written item by item, { foot: { w: 16 } }, has its place so)
      const place = (field, holds, n) => [
        `item ${it.id}: ${field} ${n}`,
        placeOf(it.id, `.${field}${Object.hasOwn(holds || {}, n) ? `["${n}"]` : `.${n}`}`),
      ];
      held(it, base, (n) => {
        if (Object.hasOwn(last, n)) {
          const f = by[n] ?? by[n.split('.')[0]];
          return place(`repeat.${f}`, f === 'width' ? {} : it.repeat[f], n);
        }
        if (Object.hasOwn(over, n)) return [`--set ${it.id}.${n}`, placeOf(it.id)];
        return Object.hasOwn(from, n) ? place('from', it.from, n) : [...place('set', it.set, n), IN_FROM];
      });
    }
    // The pose's settings for this item: expressions in the assembly's names (launcher.travel), which may name the item's
    // own variables (magazine.preload: the item is built once as drawn to read them), or a choice as it is
    let drawn = null;
    const ownValue = async (x) => {
      if (typeof x !== 'string') return x;
      // (its own variables are read as it is drawn at rest, for every copy: once built, its values are the pose's)
      if (!new RegExp(`\\b${it.id}\\.`).test(x))
        try {
          return num(x);
        } catch {
          return x; // (not a number: a choice)
        }
      if (!drawn && it.assembly) drawn = (await component(it, base, {}, { onePose: true })).values;
      if (!drawn) {
        const [r, named] = String(it.object).split(':'),
          [objName, pin] = r.split('@'),
          d = locateIn(project, objName, `projects/${project}/assemblies/${name}.json, item ${it.id}'s "object"`);
        drawn = (
          await build(
            { ...(pin ? materialise(d, pin) : d), ...(named || it.variant ? { variant: named || it.variant } : {}) },
            base,
            opts,
          )
        ).values;
      }
      const ownFirst = (n) => {
        if (n.startsWith(`${it.id}.`)) {
          const v = n
            .split('.')
            .slice(1)
            .reduce((o, k) => o?.[k], drawn);
          if (typeof v === 'number') return v;
        }
        return lookup(n);
      };
      return evaluateNamed(x, ownFirst, names());
    };
    const posed = {};
    for (const [k, x] of Object.entries(ownSets[it.id] || {})) posed[k] = await ownValue(x);
    if (it.assembly) {
      // What a pose sets goes in apart from what the items are made with, so a part is printed as it is drawn at rest
      const without = (x, y) => Object.fromEntries(Object.entries(x).filter(([k]) => !Object.hasOwn(y, k)));
      const bent = without({ ...without(posed, over), ...bentIn }, last);
      const key = JSON.stringify([it.assembly, base, bent]);
      if (!built.has(key)) {
        held(it, bent, (n) => [
          `pose ${builtPose}: ${it.id}.${n}`,
          { file, path: `poses.${builtPose}["${it.id}.${n}"]` },
        ]);
        built.set(key, {
          key,
          sub: await component(it, base, bent),
          // (whether what is in it is given values its own file does not have: a kit says so, lib/kit.mjs)
          setInside: Object.keys({ ...base, ...bent }).length > 0,
        });
      }
      return built.get(key);
    }
    const set = { ...own, ...from, ...posed, ...over, ...bentIn, ...last };
    // Built for the mirror, an object's mirror settings win (no legends), so copies that differ only there are one shape
    if (opts.mirror && it.object)
      for (const k of Object.keys(
        readObject(
          locateIn(
            project,
            String(it.object).split(/[:@]/)[0],
            `projects/${project}/assemblies/${name}.json, item ${it.id}'s "object"`,
          ),
        ).mirror || {},
      ))
        delete set[k];
    const key = JSON.stringify([it.object, it.variant, set]);
    if (!built.has(key)) {
      const [ref, named] = String(it.object).split(':'),
        [objName, pin] = ref.split('@'),
        variant = named || it.variant;
      const d = locateIn(project, objName, `projects/${project}/assemblies/${name}.json, item ${it.id}'s "object"`),
        at = { ...(pin ? materialise(d, pin) : d), ...(variant ? { variant } : {}) };
      const b = await build(at, set, opts);
      built.set(key, {
        key,
        objName,
        b,
        version: pin || b.object.version,
        variant,
        role: ['reference', 'board'].includes(b.object.role) ? 'reference' : 'part',
        set: base,
      }); // a board is made by a fab: checked, never printed. set: what it's made with, as printed (not bent by a pose)
    }
    return built.get(key);
  };
  const placing = [];
  let builtCount = 0;
  for (const it of a.items || []) {
    if (!/^[a-z][\w-]*$/.test(it.id || ''))
      throw new Error(`each item needs an id (letters, digits, - or _): got ${JSON.stringify(it.id)}`);
    if (kindsOf(it).length !== 1) throw new Error(oneKind(it.id));
    refuseUnread(it, placeOf(it.id), (x) => boughtSets().get(x.bought) === 'motor');
    if (!it.beam && (it.to != null || it.roll != null))
      throw new Error(
        `item ${it.id}: to and roll place a beam by its ends: place ${it.object || it.assembly || it.motor?.model || it.bought} with at and rotate`,
      );
    // Copies: one, a grid from repeat x/y, or a layout's keys. Each: { id, offset (from at), extra (values to set) }
    const rx = it.repeat?.x,
      ry = it.repeat?.y,
      rl = it.repeat?.layout,
      copies = [];
    if (rl) {
      // A layout file in the project's layouts/, or (older assemblies) object/name: a layout kept in an object's .json
      const [lp, ln] = String(rl).includes('/') ? String(rl).split('/') : [null, rl];
      const data = lp
        ? readObject(
            locateIn(project, lp, `projects/${project}/assemblies/${name}.json, item ${it.id}'s "repeat" layout`),
          ).layouts?.[ln]
        : readLayout(project, ln);
      if (!data) throw new Error(`item ${it.id}: no layout "${ln}" in ${lp}.json`);
      const step = num(it.repeat.step, `item ${it.id}: repeat.step`);
      // Values each copy sets: its width, a value for its row (rows: { "cap.row": ["R1", …] }) and constants (each)
      // per: { "cap.legend": "legend" } sets an input from each key's own property (skipped where the key has none)
      const per = (k) =>
        Object.fromEntries(
          Object.entries(it.repeat.per || {})
            .filter(([, f]) => k[f] != null)
            .map(([n, f]) => [n, k[f]]),
        );
      const values = (k) => ({
        ...(it.repeat.width ? { [it.repeat.width]: k.units } : {}),
        ...(it.repeat.each || {}),
        ...per(k),
        ...Object.fromEntries(
          Object.entries(it.repeat.rows || {}).map(([n, list]) => {
            if (k.index >= list.length)
              throw new Error(
                `item ${it.id}: repeat.rows ${n} has ${list.length} values, the layout ${rows(data)} rows`,
              );
            return [n, list[k.index]];
          }),
        ),
      });
      const rows = (l) => (l.rows || []).length;
      for (const k of keyCentres(data)) {
        copies.push({
          id: madeName(it.id, REPEAT_NAMES.items.grid, k.index, k.col),
          offset: [k.x * step, k.y * step],
          extra: values(k), // (in a component each is <item>.<variable>)
          label: k.label,
        });
      }
    } else {
      const count = (r, axis) => {
        const n = Math.round(num(r.count, `item ${it.id}: repeat.${axis}.count`));
        if (n < 1)
          throw new Error(
            `item ${it.id}: repeat.${axis}.count comes to ${n}: give 1 or more (or leave the repeat out)`,
          );
        return n;
      };
      const nx = rx ? count(rx, 'x') : 1,
        ny = ry ? count(ry, 'y') : 1;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
          copies.push({
            id: !it.repeat
              ? it.id
              : ry
                ? madeName(it.id, REPEAT_NAMES.items.grid, i, j)
                : madeName(it.id, REPEAT_NAMES.items.copy, i),
            offset: [
              rx ? i * num(rx.step, `item ${it.id}: repeat.x.step`) : 0,
              ry ? j * num(ry.step, `item ${it.id}: repeat.y.step`) : 0,
            ],
            extra: {},
          });
        }
    }
    // (which of the layout's fields gives each value, the last that does)
    const by = Object.fromEntries([
      ...(it.repeat?.width ? [[it.repeat.width, 'width']] : []),
      ...['each', 'per', 'rows'].flatMap((f) => Object.keys(it.repeat?.[f] || {}).map((n) => [n, f])),
    ]);
    const first = await source(it, copies[0].extra, by);
    values[it.id] = first.sub ? first.sub.values : first.b.values; // a repeated item's own name works too: cap.base, not only cap-0-0
    for (const c of copies) {
      c.src = await source(it, c.extra, by);
      values[c.id] = c.src.sub ? c.src.sub.values : c.src.b.values;
      opts.progress?.({ stage: 'build', assembly: ref, item: c.id, done: ++builtCount }); // progress: for a caller to show (cad --progress)
    }
    placing.push([it, copies]);
  }
  // Then place them: every item is built by now, so a position can refer to any item, before or after it (a board
  // placed under the case's top, the case built with the board's Pico position). Each copy is an item of the motion:
  // placed by at and rotate, or by the joint whose child it is.
  const placed = []; // [it, copy], each a motion item, in order
  for (const [it, copies] of placing) {
    if (it.have != null && !it.bought && !it.motor)
      throw new Error(
        `item ${it.id}: "have" marks a bought part or a motor as in hand, and ${it.id} is ${it.object ? `printed (object ${it.object})` : it.beam ? 'a beam, cut from the bar on the cut list' : 'neither'}`,
      );
    if (it.place === false) {
      // built only for its values ("place": false): a board a print plate's case is sized from
      for (const c of copies)
        if (!c.src.sub)
          objects.push({
            id: c.id,
            objName: c.src.objName,
            version: c.src.version,
            built: c.src.b,
            role: c.src.role,
            unplaced: true,
          });
      continue;
    }
    for (const c of copies) {
      placed.push([it, c]);
      ids.push(c.id);
    }
  }
  const motion = motionOf(a, placed, num, ref, file),
    wires = wiresOf(a, placed, motion.joints, file),
    task = taskOf(a, motion, num),
    gait = gaitOf(a, motion, num);
  // (items printed together in place, which the assembly order never takes apart: each by its id)
  for (const id of a.printInPlace || [])
    if (!motion.items.some((x) => x[0] === id))
      throw new Error(`printInPlace names "${id}", which isn't an item (${motion.items.map((x) => x[0]).join(', ')})`);
  fits.push(
    ...shaftFits(
      motion.drives,
      motion.joints,
      placed.map(([, c]) => c.id),
    ).map((x) => ({ ...x, num })),
  );
  for (const [it, c] of placed) {
    const src = c.src,
      id = c.id;
    if (src.sub) {
      const inner = src.sub;
      for (const o of inner.objects) objects.push({ ...o, id: `${id}.${o.id}` });
      // (fasten: which of the inner assembly's own fastens a fit is of, so never the number of one of this assembly's)
      for (const x of inner.fits)
        fits.push({
          ...x,
          a: `${id}.${x.a}`,
          b: `${id}.${x.b}`,
          label: x.label && `${x.label} (${id})`,
          ...(x.fasten != null ? { fasten: `${id}.${x.fasten}` } : {}),
        });
      requires.push(...inner.requires);
      for (const n of inner.seen) seen.add(n);
      // (setInside: values are given to what is in it: by set, from, a layout or a pose)
      items.push({
        ...it,
        id,
        sub: inner,
        role: 'part',
        ...(src.setInside ? { setInside: true } : {}),
      });
    } else {
      objects.push({
        id,
        objName: src.objName,
        version: src.version,
        built: src.b,
        role: src.role,
        ...carried(src, OBJECT_CARRIES),
        ...(it.have === true ? { have: true } : {}),
        // (a printed fitting's or beam's item as this assembly has it, and what its numbers read: cad plates lays it by
        // them, a repeat's copy and a part of an assembly inside another too, whose own items the outer one does not hold)
        ...(src.role === 'part' && (it.fitting || it.beam) ? { writtenAs: { item: it, num } } : {}),
      }); // ("have" on the object: a repeat's copies and a component's parts keep it)
      items.push({
        ...it,
        id,
        objName: src.objName,
        built: src.b,
        version: src.version,
        role: src.role,
        ...carried(src, ITEM_CARRIES),
      });
    }
  }
  // Every part, with its item where the joints put it at these values (jointValues); then the hardware of its fasten
  // relations (lib/fasten.mjs), each piece with the item it sits in
  let hardware = [];
  const partsAt = (worlds) => {
    const out = [];
    placed.forEach(([, c], k) => {
      const src = c.src,
        id = c.id,
        key = src.key,
        m = toMat4(worlds[k]);
      items[k].m = m;
      // Faces are moved as they are, not re-triangulated in place: triangulating again after a move rounds differently
      const move = (polys) => polys.map((poly) => poly.map((v) => jscad.maths.vec3.transform([0, 0, 0], v, m)));
      if (src.sub) {
        for (const p of src.sub.parts) {
          if (p.role === 'support' && a.kind !== 'plate') continue;
          pushMoved(out, p, move, {
            ...p,
            name: `${id}.${p.name}`,
            item: id,
            leaf: `${id}.${p.leaf}`,
            label: `${id} ${p.label}`,
            geometry: transform(m, p.geometry),
            ...(p.collide ? { collide: transform(m, p.collide) } : {}),
            m: jscad.maths.mat4.multiply(jscad.maths.mat4.create(), m, p.m),
            ...(p.hardware
              ? {
                  moves: id,
                  ...(p.hardware.castorPlate
                    ? { hardware: { ...p.hardware, castorPlate: `${id}.${p.hardware.castorPlate}` } }
                    : {}),
                  allow: p.allow.map((l) => `${id}.${l}`),
                  lift: jscad.maths.vec3.transform([0, 0, 0], p.lift, [...m.slice(0, 12), 0, 0, 0, 1]),
                }
              : {}),
          }); // (a component's screws move with it)
        }
      } else {
        for (const p of src.b.parts) {
          if (p.role === 'support' && a.kind !== 'plate') continue; // supports are snipped off before parts go together
          pushMoved(out, p, move, {
            name: `${id}.${p.name}`,
            item: id,
            leaf: id,
            object: src.objName,
            role: src.role === 'reference' ? 'reference' : p.role,
            label: `${id}: ${marks.has(id) ? `mark ${marks.get(id)}, ` : ''}${p.label}`,
            ...(p.filament ? { filament: p.filament } : {}),
            ...(p.mirror === false ? { mirror: false } : {}),
            ...(p.fill != null ? { fill: p.fill } : {}),
            part: p.name,
            geometry: transform(m, p.geometry),
            ...(p.collide ? { collide: transform(m, p.collide) } : {}),
            shape: `${key}:${p.name}`,
            hash: `${src.b.hash}:${p.name}`,
            local: p.polygons,
            localTriangles: p.triangles,
            localGeometry: p.geometry,
            m,
          });
        }
      }
    });
    for (const h of hardware) out.push(fastening.hardwarePart(h, toMat4(worlds[h.host])));
    return out;
  };
  for (const x of a.fits || [])
    for (const p of x.poses || [])
      if (!motion.poses[p])
        throw new Error(
          `fit ${x.note || x.label || `${x.a} / ${x.b}`}: no pose "${p}" (poses: ${Object.keys(motion.poses).join(', ') || 'none'})`,
        );
  // each beam's mark on the cut list and its sheet (beams that are the same share one), shown in its label
  const marks = marksOf(objects);
  for (const o of objects) if (marks.has(o.id)) o.mark = marks.get(o.id);
  const pose = opts.pose ?? motion.pose;
  const jv = jointValues(motion, pose);
  const worlds0 = placeItems(motion, jv);
  parts.push(...partsAt(worlds0));
  // Screwed joints: each screw followed through the parts as they stand, its hardware placed, and the joint counted as a
  // fit that fastens (what holds a part, what the order of assembly and the list read)
  let fastened = null;
  if (a.fits?.some((x) => x.holes)) fastening ||= await import('./fasten.mjs'); // (a holes fit with a fit that fastens: the fasten that says both is suggested)
  if (a.fasten?.length && a.kind !== 'plate') {
    fastening ||= await import('./fasten.mjs');
    fastened = fastening.fastenOf({ a, project, parts, objects, motion, num }, worlds0, {
      access: pose === motion.pose,
    });
    hardware = fastened.hardware;
    parts.push(...hardware.map((h) => fastening.hardwarePart(h, toMat4(worlds0[h.host]))));
    fits.push(...fastened.fits.map((x) => ({ ...x, num })));
  }
  // A fit with * applies to every copy: "key-*.switch.bottom" becomes one fit for key-0-0, key-0-1, …
  // With * on both sides, each copy is checked against all the others: { "a": "key-*.cap", "b": "key-*.cap" }
  // A beam's address in a fit or an access is read now, so one past the beam's end is refused by name when it is built
  const beamIds = new Set(placed.filter(([it]) => it.beam).map(([, c]) => c.id));
  for (const x of a.fits || [])
    for (const n of [x.a, x.b, x.access].flat()) {
      if (typeof n === 'string' && beamIds.has(n.split('.')[0]) && n.includes('.') && !/\.body$/.test(n))
        motion.address(n, `fit ${x.note || x.label || `${x.a} / ${x.b}`}`);
    }
  if (a.fits?.some((x) => x.fastener && typeof x.fastener === 'object')) pinning ||= await import('./pins.mjs');
  for (let x of a.fits || []) {
    if (x.fastener && typeof x.fastener === 'object') x = pinning.pinOfFit(x, project); // (pins or magnets by the schema's form: the fit's pin or magnet, and the fastener's name)
    if (x.seat != null && x.min == null && x.overlap == null) x = { ...x, overlap: 'allowed' }; // a seat presses, so the pair may overlap (its own check holds the seat: fit.seat)
    if (x.holes) x = { ...x, a: x.holes, b: x.into }; // a holes fit: a board's holes (a) over what its screws go into (b)
    const star = [x.a, x.b].find((n) => n.includes('*'));
    if (!star) {
      fits.push({ ...x, num });
      continue;
    }
    const match = (n) => {
      const re = new RegExp(`^${n.split('.')[0].replace(/[-]/g, '\\-').replace('*', '([\\w-]+)')}$`);
      return ids.filter((id) => re.test(id));
    };
    const copies = match(star),
      at = (id, n) => [id, ...n.split('.').slice(1)].join('.');
    if (!copies.length) throw new Error(`fit ${x.a} / ${x.b}: nothing matches ${star}`);
    if (x.a.includes('*') && x.b.includes('*')) {
      const others = match(x.b);
      for (const id of copies)
        fits.push({ ...x, a: at(id, x.a), b: others.filter((o) => o !== id).map((o) => at(o, x.b)), num });
      continue;
    }
    for (const id of copies) {
      const swap = (n) => (n === star ? at(id, n) : n);
      fits.push({ ...x, a: swap(x.a), b: swap(x.b), num });
    }
  }
  // at(pose): the same assembly in another pose (a name, or { joint: values }), nothing built again
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const others = {};
  if (!opts.onePose)
    for (const n of Object.keys(a.poses || {}))
      if (n !== builtPose && !same(itemSets(n), ownSets))
        others[n] = await buildAssembly(ref, stack, outer, { ...opts, pose: n, onePose: true });
  const at = (p) => {
    if (typeof p === 'string' && others[p]) return others[p];
    const v = jointValues(motion, p),
      moved = partsAt(placeItems(motion, v));
    const posed = { ...s, parts: moved, fastened: null, pose: typeof p === 'string' ? p : null, jointValues: v };
    // (the whole assembly's faces in that pose, gathered when first read: a gait's frame reads its parts alone)
    facesWhenRead(posed, (key) => moved.flatMap((x) => x[key]));
    return posed;
  };
  // A stepper's torque at speed follows its driver's supply: the bought supply's volts, where the assembly has one
  // (power.mjs holds the same supply against the draw); with none, @rulecad/motors' default
  const psu = objects.find((o) => o.bought?.part === 'supply' && !o.unplaced)?.built.values.output_voltage;
  if (psu > 0) for (const d of motion?.drives ?? []) if (d.model?.type === 'stepper') d.supply = psu;
  const s = {
    a,
    project,
    printer: prints,
    name,
    file,
    items,
    parts,
    objects,
    fits,
    requires,
    values,
    num,
    seen,
    motion,
    wires,
    task,
    gait,
    fastened,
    hardware,
    joins,
    generated,
    panels,
    mounts,
    runs,
    guides,
    pose: typeof pose === 'string' ? pose : null,
    jointValues: jv,
    at,
    polygons: parts.flatMap((p) => p.polygons),
    triangles: parts.flatMap((p) => p.triangles),
  };
  return s;
}

// ---------- joints ----------
// "joints" move items against each other: a joint ties an anchor on its child item to one on its parent, and its
// values (an angle, a distance) move the child from there. A joint's child has no at or rotate: the joint places it.
//   "joints": [{ "id": "hinge", "type": "revolute", "parent": "case.pivot", "child": "lid.pivot", "min": 0, "max": 180,
//                "value": 90, "label": "Lid" }]
// Anchors are named in the object's .json ("anchors": { "pivot": { "at": ["width / 2", 0, "h"], "axis": [1, 0, 0] } },
// expressions over its own variables) and found as <item>.<anchor>, or <item>.<component item>.<anchor> into a
// component. Or written in place, in the assembly's names: { "item": "case", "at": […], "axis": […] } (no item: the
// world). An anchor is a point with axes: z along axis, x towards ref (optional), or turned by rotate as items are.
// At value 0 the two anchors lie together. Types, and what they take (angles in degrees, distances in mm, on z):
//   fixed; revolute (angle); prismatic (distance: a straight rail); cylindrical ([angle, distance]: a pin in a slot);
//   ball ([x, y, z] turns; "cone": how far z may tip); path (distance along "path": [[x, y, z], …], a polyline in the
//   parent anchor's frame: a curved rail, the child's z along it).
// min, max and value are numbers or expressions, one per value ([…] for two or three). "follow": "hinge" gives a joint
// another's values (times "ratio", plus "offset"): the second hinge of a pair, gears. Items joined in a ring (two links
// between the same two parts) can't all be joints: join the ring's last pair with "loops" instead, which the check
// measures in every pose: [{ "a": "link_l.top", "b": "mount_l.axis", "label": "Left pivot lines up" }].
// "poses": { "open": { "hinge": 90 } } names sets of values, "pose" the one shown (default: the first); a pose can set an
// item's variables too ("cocked": { "run": -30, "action.travel": 25 }), so a flexure is drawn bent in that pose and
// straight as printed (each such pose is built on its own; at(pose) returns it); check checks
// every pose, and --sweep moves each joint through its range, looking for parts that collide.
const rows = (m) => [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]]; // JSCAD's mat4 is column-major
const toMat4 = (r) => [r[0], r[4], r[8], 0, r[1], r[5], r[9], 0, r[2], r[6], r[10], 0, r[3], r[7], r[11], 1];
/**
 * The range a joint's angle takes when its type gives none, in degrees: -180 to 180.
 */
export const LIMITS = { angle: [-180, 180] };
function motionOf(a, placed, num, ref, file) {
  const { translate, rotate } = jscad.transforms,
    deg = Math.PI / 180;
  const index = new Map(placed.map(([, c], k) => [c.id, k]));
  const where = (n, what) => {
    if (!index.has(n)) throw new Error(`${what}: no item "${n}" (items: ${[...index.keys()].join(', ')})`);
    return index.get(n);
  };
  const evalIn = (values, label) => {
    const lookup = (n) => {
      let v = values;
      for (const k of n.split('.')) v = v?.[k];
      if (typeof v !== 'number') throw new Error(`${label}: "${n}" isn't one of its numbers`);
      return v;
    };
    return (x) => evaluateNamed(x, lookup, Object.keys(values));
  };
  const frameOf = (spec, ev) => {
    const at = (spec.at || [0, 0, 0]).map(ev);
    if (spec.rotate) {
      const m = turn(spec.rotate.map(ev));
      m[3] = at[0];
      m[7] = at[1];
      m[11] = at[2];
      return m;
    }
    return frame(at, (spec.axis || [0, 0, 1]).map(ev), spec.ref && spec.ref.map(ev));
  };
  // An anchor: { item (index, -1 the world), frame (12 numbers, in the item's own frame) }
  const anchor = (spec, what) => {
    if (spec && typeof spec === 'object')
      return { item: spec.item ? where(spec.item, what) : -1, frame: frameOf(spec, num) };
    const bits = String(spec).split('.'),
      id = bits[0];
    if (bits.length < 2 || !id || !bits.at(-1))
      throw new Error(`${what}: name an anchor as <item>.<anchor> (got "${spec}")`);
    const k = where(id, what);
    let src = placed[k][1].src,
      pre = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
      i = 1;
    for (; i < bits.length - 1 && !src.beam; i++) {
      // into a component: its item's place there
      const n = bits[i],
        child = src.sub?.items.find((x) => x.id === n);
      if (!child) throw new Error(`${what}: ${bits.slice(0, i).join('.')} has no item "${n}"`);
      pre = mul(pre, rows(child.m));
      src = child.sub ? { sub: child.sub } : { b: child.built, objName: child.objName, beam: child.beam };
    }
    // A beam's address, the rest of the name: an end (a, b), an end's bore (a.1), a face with a distance (top.2@120)
    if (src.beam)
      return {
        item: k,
        frame: mul(
          pre,
          beamAddress(
            src.beam,
            bits.slice(i).join('.'),
            `${what}: ${bits.slice(0, i).join('.')}`,
            bits.slice(0, i).join('.'),
          ),
        ),
      };
    const name = bits[i];
    const anchors = src.b?.object.anchors || {};
    if (!anchors[name])
      throw new Error(
        `${what}: ${src.objName || id} has no anchor "${name}" (anchors: ${Object.keys(anchors).join(', ') || 'none'})`,
      );
    return { item: k, frame: mul(pre, frameOf(anchors[name], evalIn(src.b.values, `${src.objName} anchor ${name}`))) };
  };
  const joints = [],
    children = new Set();
  // An item at an address ("at": "x1.top@50%") is held there as by a fixed joint: its own origin on the anchor, its z
  // out of the face and its x along the beam toward end b, turned by its rotate in that frame; it moves with the beam
  const atAddress = placed
    .map(([it]) => it)
    .filter((it, k, all) => typeof it.at === 'string' && all.indexOf(it) === k)
    .map((it) => {
      if (it.repeat)
        throw new Error(
          `item ${it.id}: an item at an address ("${it.at}") is one copy: place a repeat with at [x, y, z]`,
        );
      if (it.beam)
        throw new Error(
          `item ${it.id}: a beam is placed by its ends (from, to) or at a point [x, y, z], not at an address`,
        );
      return {
        id: `${it.id}@`,
        type: 'fixed',
        parent: it.at,
        child: { item: it.id, at: [0, 0, 0], ...(it.rotate ? { rotate: it.rotate } : {}) },
        at: true,
      };
    });
  for (const j of [...atAddress, ...(a.joints || [])]) {
    const what = `joint ${j.id}`;
    if (!j.at && !/^[a-z][\w-]*$/.test(j.id || ''))
      throw new Error(`each joint needs an id (letters, digits, - or _): got ${JSON.stringify(j.id)}`);
    const type = jointType(j.type); // (the joint types' table, @rulecad/model-link's JOINTS: an own entry, by name)
    if (!type)
      throw new Error(`${what}: type is one of ${Object.keys(JOINTS).join(', ')} (got ${JSON.stringify(j.type)})`);
    const p =
        j.parent == null
          ? { item: -1, frame: frame([0, 0, 0]) }
          : anchor(j.parent, j.at ? `item ${j.child.item}: at` : what),
      c = anchor(j.child, what);
    if (j.at) c.frame = inv(c.frame); // (the item turned by its rotate in the anchor's frame: the joint's child anchor is that turn undone)
    if (c.item < 0) throw new Error(`${what}: its child must be an item`);
    if (j.at && p.item === c.item) throw new Error(`item ${j.child.item}: at "${j.parent}" is on the item itself`);
    if (children.has(c.item))
      throw new Error(
        `${what}: ${placed[c.item][1].id} is already placed by ${joints.find((x) => x.child === c.item)?.at ? `its at (${placed[c.item][0].at})` : 'another joint'} (two joints to one item make a ring: use loops)`,
      );
    const [it] = placed[c.item];
    if (!j.at && (it.at || it.rotate || it.repeat || (it.from != null && it.beam)))
      throw new Error(
        `${what}: ${it.id} is placed by the joint, so it can't have at, rotate, repeat${it.beam ? ', or from and to' : ''}`,
      );
    children.add(c.item);
    const path = type.needs?.includes('path') ? (j.path || []).map((pt) => pt.map(num)) : undefined;
    if (path && path.length < 2) throw new Error(`${what}: a ${j.type} joint needs "path": two points or more`);
    const kinds = type.dofs,
      list = (x) => (x == null ? [] : [].concat(x));
    const lo = list(j.min),
      hi = list(j.max),
      val = list(j.value);
    const dofs = kinds.map((kind, i) => {
      const range = type.range ? type.range({ path }) : kind === 'angle' ? LIMITS.angle : null;
      const mn = lo[i] != null ? num(lo[i], `${what}: min`) : range?.[0],
        mx = hi[i] != null ? num(hi[i], `${what}: max`) : range?.[1];
      if (mn == null || mx == null) throw new Error(`${what}: give its ${kind} a min and max`);
      if (mn > mx) throw new Error(`${what}: min ${mn} is above max ${mx}`);
      return [mn, mx, val[i] != null ? num(val[i], `${what}: value`) : Math.min(mx, Math.max(mn, 0))];
    });
    joints.push({
      id: j.id,
      type: j.type,
      parent: p.item,
      child: c.item,
      a: p.frame,
      b: c.frame,
      dofs,
      ...(j.at ? { at: true } : {}),
      ...(j.label ? { label: j.label } : {}),
      ...(path ? { path } : {}),
      ...(j.cone != null ? { cone: num(j.cone) } : {}),
      ...(j.follow
        ? { follow: [j.follow, j.ratio != null ? num(j.ratio) : 1, j.offset != null ? num(j.offset) : 0] }
        : {}),
      ...(j.mesh ? { meshSpec: j.mesh } : {}),
      ...(j.brake ? { brake: j.brake } : {}),
    });
  }
  for (const j of joints)
    if (j.follow) {
      const l = joints.find((x) => x.id === j.follow[0]);
      if (!l)
        throw new Error(
          `joint ${j.id}: follows "${j.follow[0]}", which isn't a joint (${joints.map((x) => x.id).join(', ')})`,
        );
      if (l.dofs.length !== j.dofs.length)
        throw new Error(
          `joint ${j.id} (${j.type}) takes ${j.dofs.length} values, but follows ${l.id} (${l.type}), which takes ${l.dofs.length}`,
        );
    }
  const items = placed.map(([it, c], k) => {
    if (children.has(k)) return [c.id];
    const ends = it.beam ? beamPlace(it, num) : null; // a beam by its ends (lib/beams.mjs)
    if (ends) return [c.id, ...ends];
    const base = (it.at || [0, 0, 0]).map((x, i) => num(x, `item ${it.id}: at[${i}]`)),
      rot = (it.rotate || [0, 0, 0]).map((r, i) => num(r, `item ${it.id}: rotate[${i}]`) * deg);
    // A repeated item turns as a whole about its at: each copy's offset turns with it (keys on a tilted plate)
    return [
      c.id,
      ...rows(
        translate(base, rotate(rot, translate([c.offset[0], c.offset[1], 0], jscad.geometries.geom3.create())))
          .transforms,
      ),
    ];
  });
  const meshes = [...gearMeshes(joints, items, num), ...planetaries(a.planetary || [], joints, items, num)];
  const drives = motorDrives(a, placed, joints, num, file),
    loads = loadsOf(a, anchor, num, joints, file);
  const poses = Object.fromEntries(
    Object.entries(a.poses || {}).map(([n, set]) => [
      n,
      Object.fromEntries(
        Object.entries(set)
          .filter(([id]) => !id.includes('.'))
          .map(([id, v]) => {
            if (!joints.some((j) => j.id === id)) throw new Error(`pose ${n}: no joint "${id}"`);
            return [id, Array.isArray(v) ? v.map(num) : num(v)];
          }),
      ),
    ]),
  );
  if (a.pose && !poses[a.pose])
    throw new Error(`pose "${a.pose}" isn't one of the poses (${Object.keys(poses).join(', ') || 'none'})`);
  const loops = (a.loops || []).map((l, i) => ({
    label: l.label || `${typeof l.a === 'string' ? l.a : 'anchor'} meets ${typeof l.b === 'string' ? l.b : 'anchor'}`,
    a: anchor(l.a, `loop ${i + 1}`),
    b: anchor(l.b, `loop ${i + 1}`),
    tolerance: l.tolerance != null ? num(l.tolerance, `loop ${i + 1}: tolerance`) : 0.01,
  }));
  // Every object item's anchors, to say where things are: a finding near one names it (keyboard@pivot)
  const marks = placed
    .flatMap(([, c], k) =>
      Object.entries(c.src?.b?.object.anchors || {}).map(([name, spec]) => {
        try {
          return {
            item: k,
            id: c.id,
            name,
            frame: frameOf(spec, evalIn(c.src.b.values, `${c.src.objName} anchor ${name}`)),
          };
        } catch {
          return null;
        }
      }),
    )
    .filter(Boolean);
  // address(name): any anchor by name, a beam's addresses too (x1.top@120), as { item, frame }: for fits and the build order
  // Where each screw of a fasten goes, where it says so with anchors: a point on its axis, the anchor's z along it
  const fasten = (a.fasten || []).map((x, i) =>
    (Array.isArray(x.at) ? x.at : []).map((n) => ({
      ...anchor(n, entryName(x, 'fasten', i)),
      name: typeof n === 'string' ? n : null,
    })),
  );
  return {
    items,
    joints,
    poses,
    pose: a.pose || Object.keys(poses)[0],
    loops,
    ref,
    marks,
    meshes,
    drives,
    loads,
    fasten,
    gravity: gravityOf(a, num, file),
    address: (n, what = 'address') => anchor(n, what),
  };
}

// The way gravity pulls, as the assembly gives it (down, -Z, where it gives none): a direction, so all three naught
// is refused by file and field rather than worked into a tipping moment of NaN N m (issue #524)
function gravityOf(a, num, file) {
  if (a.gravity == null) return [0, 0, -1];
  const g = a.gravity.map((x, i) => num(x, `${file}: gravity[${i}]`));
  if (!g.every(Number.isFinite) || !(Math.hypot(...g) > 0))
    throw new Error(
      `${file}: "gravity" is the way gravity pulls, a direction such as [0, 0, -1] (down), not all naught (got [${g.join(', ')}])`,
    );
  return g;
}

// A pair measured from its drawn teeth (@rulecad/gears contact: backlash, transmission error, interference), kept in
// .cache/gears/ by the pair, the centre distance and the gears package's code, as it takes half a second
let gearsCode = null;
function measured(a, b, centre) {
  gearsCode ||= (() => {
    // (where the host finds the kit's gears, and read through it, as design.mjs reads the helper packages' sources)
    const dir = path.dirname(kitFile('@rulecad/gears'));
    return host
      .list(dir)
      .filter((f) => f.endsWith('.mjs') && f !== 'test.mjs' && !f.startsWith('.'))
      .sort()
      .map((f) => host.readText(path.join(dir, f)))
      .join('');
  })();
  const file = paths.cache(
    'gears',
    `${crypto
      .createHash('sha256')
      .update(JSON.stringify([gearsCode, a, b, +centre.toFixed(6)]))
      .digest('hex')}.json`,
  );
  const kept = !env.CAD_NO_CACHE && readCacheJson(file);
  if (kept) return kept;
  const r = contact(a, b, { centre, steps: 12 }),
    keep = { findings: r.findings, backlash: r.backlash, error: r.error };
  writeCacheFile(file, JSON.stringify(keep)); // (one that can't be written is only slower)
  return keep;
}

// A planetary gearbox: "planetary": [{ "sun", "carrier", "ring", "planets": [items], "drive": "sun" | "carrier" | "ring",
// "module", "teeth": [sun, planet, ring] }]. One of the sun, carrier and ring is held (no joint, or a fixed one); the
// one named by drive turns on its joint, and every other moving part (the third, and each planet on the carrier)
// follows it. With one held, each turns in proportion to the driver (Willis), so each is a follow: its ratio from the
// teeth, its offset from where the parts are with their joints at 0, so a tooth sits in a gap everywhere.
function planetaries(list, joints, items, num) {
  const out = [],
    DEG = Math.PI / 180;
  const col = (W, k) => [W[k], W[4 + k], W[8 + k]],
    org = (W) => [W[3], W[7], W[11]];
  const flat = (v, z) =>
    sub(
      v,
      z.map((x) => x * dot(v, z)),
    );
  const ang = (v, x0, z) => Math.atan2(dot(cross(x0, v), z), dot(x0, v)); // radians
  list.forEach((g, n) => {
    const what = `planetary ${n + 1}`,
      index = (id, role) => {
        const k = items.findIndex((x) => x[0] === id);
        if (k < 0) throw new Error(`${what}: ${role} "${id}" isn't an item (${items.map((x) => x[0]).join(', ')})`);
        return k;
      };
    const idx = { sun: index(g.sun, 'sun'), carrier: index(g.carrier, 'carrier'), ring: index(g.ring, 'ring') };
    const planets = [].concat(g.planets || []).map((id) => index(id, 'planet'));
    if (!planets.length) throw new Error(`${what}: planets names the planet items`);
    const jointOf = (k) => joints.find((j) => j.child === k),
      moving = (k) => {
        const j = jointOf(k);
        return j && jointMoves(j) ? j : null;
      };
    const held = ['sun', 'carrier', 'ring'].filter((m) => !moving(idx[m]));
    if (held.length !== 1)
      throw new Error(
        `${what}: hold one of the sun, carrier and ring (no joint, or a fixed one), and turn the other two on revolutes (held now: ${held.join(', ') || 'none'})`,
      );
    const drive = g.drive ?? ['carrier', 'sun', 'ring'].find((m) => m !== held[0]);
    if (!['sun', 'carrier', 'ring'].includes(drive) || drive === held[0])
      throw new Error(`${what}: drive is the sun, the carrier or the ring, and not the one held (${held[0]})`);
    const third = ['sun', 'carrier', 'ring'].find((m) => m !== held[0] && m !== drive),
      lead = moving(idx[drive]),
      follower = moving(idx[third]);
    for (const [m, j] of [
      [drive, lead],
      [third, follower],
    ])
      if (!jointTurns(j)) throw new Error(`${what}: the ${m} turns on a revolute (its joint ${j.id} is a ${j.type})`);
    if (follower.follow || follower.meshSpec)
      throw new Error(
        `${what}: ${follower.id} turns the ${third}, which follows the ${drive} here: give it no follow or mesh of its own`,
      );
    const planetJoints = planets.map((k) => {
      const j = jointOf(k);
      if (!j || !jointTurns(j) || j.parent !== idx.carrier)
        throw new Error(`${what}: planet ${items[k][0]} turns on a revolute on the carrier (${items[idx.carrier][0]})`);
      return j;
    });
    const teeth = [].concat(g.teeth || []).map(num);
    if (teeth.length !== 3) throw new Error(`${what}: teeth is [sun, planet, ring] (got ${JSON.stringify(g.teeth)})`);
    const [S, P, R] = teeth,
      common = {
        module: num(g.module),
        ...(g.pressureAngle != null ? { pressureAngle: num(g.pressureAngle) } : {}),
        ...(g.backlash != null ? { backlash: num(g.backlash) } : {}),
      };
    let sun, planet;
    try {
      sun = gearModel({ ...common, teeth: S });
      planet = gearModel({ ...common, teeth: P });
      internalModel({ ...common, teeth: R }); // (made only to refuse a ring that can't be cut: its figures aren't needed here)
    } catch (e) {
      throw new Error(`${what}: ${e.message}`);
    }
    if (R !== S + 2 * P)
      throw new Error(`${what}: a ring of ${R} isn't the sun and two planets across (${S} + 2 × ${P} = ${S + 2 * P})`);
    // Every part where it is with these joints at 0
    const v = jointValues({ joints, poses: {} }, {});
    for (const j of [lead, follower, ...planetJoints]) v[j.id] = [0];
    if (g.output) {
      const j2 = moving(index(g.output.ring, 'output ring'));
      if (j2) v[j2.id] = [0];
    } // (a range that leaves out 0 would put the ring where the phase isn't reckoned)
    const worlds = placeItems({ items, joints }, v),
      W = (k) => worlds[k];
    const O = org(W(idx.sun)),
      Z = col(W(idx.sun), 2),
      X0 = col(W(idx.sun), 0);
    const sign = (j) =>
      Math.sign(
        dot(
          mul(j.parent < 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : worlds[j.parent], j.a).filter((_, i) =>
            [2, 6, 10].includes(i),
          ),
          Z,
        ),
      );
    for (const m of ['carrier', 'ring']) {
      const c = org(W(idx[m])),
        z = col(W(idx[m]), 2);
      if (norm(flat(sub(c, O), Z)) > 1e-4 || Math.abs(Math.abs(dot(z, Z)) - 1) > 1e-6)
        throw new Error(`${what}: the ${m} turns about the sun's axis: centre it there`);
    }
    const gr = ang(flat(col(W(idx.ring), 0), Z), X0, Z) * (dot(col(W(idx.ring), 2), Z) > 0 ? 1 : -1);
    // planet k: where it sits (its centre's angle round the sun) and which way its first tooth points
    const pl = planets.map((k, i) => {
      const c = flat(sub(org(W(k)), O), Z);
      return {
        id: items[k][0],
        joint: planetJoints[i],
        r: norm(c),
        beta: ang(c, X0, Z),
        gamma: ang(flat(col(W(k), 0), Z), X0, Z),
        s: sign(planetJoints[i]),
      };
    });
    // One configuration that meshes, everything at its zero: planet 0 in phase with the ring, the sun with planet 0
    const b0 = pl[0].beta,
      pi0 = (R / P) * (gr - b0 * (1 - P / R) + Math.PI / R),
      sigma0 = (P / S) * (b0 * (1 + S / P) + Math.PI - Math.PI / P - pi0);
    // Willis on rotations from the zero (sun σ, carrier κ, ring ρ): σ − κ + (R/S)(ρ − κ) = σ0
    const coef = { sun: 1, carrier: -(1 + R / S), ring: R / S };
    const sg = { [drive]: sign(lead), [third]: sign(follower) };
    // the third's rotation for the driver's: from the relation, with the held one still
    const rot = (d) => {
      const r = { [held[0]]: 0, [drive]: sg[drive] * d };
      r[third] = (sigma0 - coef[drive] * r[drive]) / coef[third];
      return r;
    };
    // a straight line in the driver's value (f: degrees in, radians out): [ratio, offset in degrees]
    const lin = (f) => {
      const a = f(0),
        b = f(1),
        o = a / DEG;
      return [(b - a) / DEG, ((((o + 180) % 360) + 360) % 360) - 180];
    }; // (the offset a part-turn: a whole turn is the same place)
    const free = (j) => {
      j.limits = j.dofs[0].slice(0, 2);
      j.dofs[0] = [-1e6, 1e6, j.dofs[0][2]];
    }; // what follows a sun can turn past a turn
    const [k3, o3] = lin((d) => sg[third] * rot(d * DEG)[third]);
    follower.follow = [lead.id, k3, o3];
    free(follower);
    const findings = [],
      f = (level, text, code, between) => findings.push({ level, text, code, ...(between ? { between } : {}) });
    pl.forEach((p, i) => {
      // the planet's first tooth from the sun's mesh: π = −(S/P) σ + β (1 + S/P) + π − π/P, β the planet's place
      const tooth = (d) => {
        const r = rot(d * DEG),
          beta = p.beta + r.carrier;
        return -(S / P) * r.sun + beta * (1 + S / P) + Math.PI - Math.PI / P;
      };
      const [kp, op] = lin((d) => p.s * (tooth(d) - p.gamma - rot(d * DEG).carrier));
      p.joint.follow = [lead.id, kp, op];
      free(p.joint);
      // and with the ring: in phase with it too, or it can't go there
      const ringTooth = (P / R) * tooth(0) + p.beta * (1 - P / R) - Math.PI / R,
        miss = toothMiss(ringTooth - gr, (2 * Math.PI) / R);
      const centre = org(W(planets[i]));
      if (Math.abs(miss) > 1e-6)
        f('fail', planetPhaseSays(p.id, p.beta / DEG, planets.length, S + R), 'planetary.phase', [O, centre]);
      const m = meshOf(sun, planet, { centre: p.r });
      for (const x of m.findings) f(x.level, `sun and ${p.id}: ${x.text}`, x.code, [O, centre]);
      if (i === 0) {
        for (const x of measured({ ...common, teeth: S }, { ...common, teeth: P }, p.r).findings)
          f(x.level, `sun and ${p.id}: ${x.text}`, x.code, [O, centre]);
        for (const x of measured({ ...common, teeth: P }, { ...common, teeth: R, kind: 'internal' }, p.r).findings)
          f(x.level, `${p.id} and the ring: ${x.text}`, x.code, [O, centre]);
      }
    });
    const ratioText = planetaryRatioSays({
      drive,
      third,
      held: held[0],
      k: k3,
      opposite: k3 * sg[drive] * sg[third] < 0,
    });
    out.push({
      joint: follower.id,
      with: lead.id,
      kind: 'planetary',
      text: ratioText,
      findings,
      between: [O, O],
      planetary: true,
      members: [follower.id, ...planetJoints.map((j) => j.id)],
    });
    // A second ring, on the planets' second step: it follows the planets' turning as the first ring would
    if (g.output) {
      const k2 = index(g.output.ring, 'output ring'),
        j2 = moving(k2),
        P2 = num(g.output.planet),
        R2 = num(g.output.teeth),
        oc = { ...common };
      if (!j2 || !jointTurns(j2)) throw new Error(`${what}: the output ring ${g.output.ring} turns on a revolute`);
      if (j2.follow || j2.meshSpec)
        throw new Error(`${what}: ${j2.id} follows the planets here: give it no follow or mesh of its own`);
      if (R2 - P2 !== R - P)
        throw new Error(
          `${what}: the output ring and the planets' second step must differ as the first do: ${R2} - ${P2} isn't ${R} - ${P}, so one centre distance can't serve both`,
        );
      let p2, r2;
      try {
        p2 = gearModel({ ...oc, teeth: P2 });
        r2 = internalModel({ ...oc, teeth: R2 });
      } catch (e) {
        throw new Error(`${what}: ${e.message}`);
      }
      const g2 = ang(flat(col(W(k2), 0), Z), X0, Z),
        s2 = sign(j2),
        p0 = pl[0],
        ps = Math.PI / R2;
      const toothAt = (d) => {
        const r = rot(d * DEG);
        return -(S / P) * r.sun + (p0.beta + r.carrier) * (1 + S / P) + Math.PI - Math.PI / P;
      };
      const ring2 = (d) => {
        const r = rot(d * DEG);
        return (P2 / R2) * toothAt(d) + (p0.beta + r.carrier) * (1 - P2 / R2) - ps - g2;
      };
      const [k, o] = lin((d) => s2 * ring2(d));
      j2.follow = [lead.id, k, o];
      free(j2);
      const eff = compoundEfficiency({ planet: P, planet2: P2, ring: R, ring2: R2 }),
        fails = [],
        ff = (level, text, code) => fails.push({ level, text, code, between: [O, O] });
      for (const x of meshOf(p2, r2, { centre: pl[0].r }).findings)
        ff(x.level, `${pl[0].id} and the output ring: ${x.text}`, x.code);
      // Each planet's second step in phase with the output ring. A planet meshes the sun as well a whole tooth of its
      // first step on (2π/P), and that turns its second step too: the first of those turns that puts it in phase with
      // the ring is the one it takes (none, where every planet is in phase as it stands, as chapter 11's are)
      // (planet 0's second step, where the output ring is set in phase with it)
      const t20 = (P2 / R2) * (-(S / P) * sigma0 + p0.beta * (1 + S / P) + Math.PI - Math.PI / P);
      pl.forEach((p, i) => {
        // planet p's second step with its first m teeth on from the sun's mesh, against planet 0's
        const missAt = (m) => {
          const t2 =
            (P2 / R2) * (-(S / P) * sigma0 + p.beta * (1 + S / P) + Math.PI - Math.PI / P + (2 * Math.PI * m) / P) +
            p.beta * (1 - P2 / R2) -
            ps;
          return toothMiss(t2 - t20 - p0.beta * (1 - P2 / R2) + ps, (2 * Math.PI) / R2);
        };
        const m = i === 0 ? 0 : Array.from({ length: P }, (_, k) => k).find((k) => Math.abs(missAt(k)) <= 1e-6);
        if (m == null)
          ff(
            'fail',
            `planet ${p.id} can't mesh with the output ring where it is, whichever tooth of its first step meets the ` +
              `sun: every tooth count a multiple of the planets puts them all in phase`,
            'planetary.phase',
          );
        else if (m)
          p.joint.follow = [
            p.joint.follow[0],
            p.joint.follow[1],
            ((((p.joint.follow[2] + (p.s * 360 * m) / P + 180) % 360) + 360) % 360) - 180,
          ];
      });
      out.push({
        joint: j2.id,
        with: lead.id,
        kind: 'planetary',
        efficiency: eff,
        text: secondRingSays({ drive, k, opposite: k * s2 * sg[drive] < 0, efficiency: eff }),
        findings: fails,
        between: [O, O],
        planetary: true,
      });
    }
  });
  return out;
}

// How far a tooth is out of phase with the space it meets, an angle wrapped into a half pitch either side: 0 in phase
const toothMiss = (angle, pitch) => (((angle % pitch) + pitch * 1.5) % pitch) - pitch / 2;
/**
 * planetary.phase's words where a planet cannot mesh with the sun and the ring at once where it stands.
 * @param {string} id the planet @param {number} at its place round the sun, degrees @param {number} count planets
 * @param {number} sum the sun's and the ring's teeth (S + R) @returns {string}
 */
export const planetPhaseSays = (id, at, count, sum) =>
  `planet ${id} can't mesh with the sun and the ring at once where it is (${at.toFixed(2)}° round the sun): ` +
  `planets go every ${(360 / count).toFixed(2)}°, and (S + R) / planets must be whole (${sum} / ${count})`;
/**
 * A planetary's ratio in words: what drives what, with one held, and which ways they turn.
 * @param {{ drive: string, third: string, held: string, k: number, opposite: boolean }} r k: the third's turns for
 *   each of the driver's @returns {string}
 */
export const planetaryRatioSays = ({ drive, third, held, k, opposite }) =>
  `the ${drive} drives the ${third}${held === 'carrier' ? '' : ' and the planets'} (the ${held} held): ` +
  `${Number(Math.abs(k).toFixed(4))} turns of the ${third} for each turn of the ${drive}, ` +
  (opposite ? 'opposite ways' : 'the same way');
/**
 * A second ring's turning in words: its share of the driver's turn, which way, the ratio and its efficiency.
 * @param {{ drive: string, k: number, opposite: boolean, efficiency: number }} r @returns {string}
 */
export const secondRingSays = ({ drive, k, opposite, efficiency }) =>
  `the second ring turns ${Number(Math.abs(k).toFixed(5))} of the ${drive}'s turn, ` +
  `${opposite ? 'the other way' : 'the same way'} (${Number((1 / Math.abs(k)).toFixed(2))}:1, about ` +
  `${Math.round(efficiency * 100)}% efficient, an estimate)`;

// A fit's findings in words (checkAssembly's fits), from its copies' gaps and overlaps, measured
// One copy's gap or overlap: a press fit only within the depth its fit allows; deeper, or where no overlap is allowed,
// an overlap
function fitGapSays(r, allowed) {
  if (r.depth == null) return r.gap === Infinity ? 'not near each other' : `closest gap ${mm(r.gap)} mm`;
  if (allowed) return `overlap ${mm(r.depth)} mm deep, allowed`;
  const amount = `${mm(r.depth)} mm deep (${r.rough ? 'about ' : ''}${mm(r.volume)} mm³)`;
  return r.ok ? `press fit, ${amount}` : `${r.doubt ? 'may overlap' : 'overlap'} ${amount}`;
}
// The range a fit asks, and how deep into each other that lets the two go where they overlap
function fitWantedSays(lo, hi, worst) {
  const into =
    worst.depth == null
      ? ''
      : Number.isFinite(lo) && lo < 0
        ? hi < 0
          ? ` (into each other ${mm(-hi)} to ${mm(-lo)} mm deep)`
          : ` (into each other no deeper than ${mm(-lo)} mm)`
        : ' (no overlap)';
  return `wanted ${lo === -Infinity ? '' : `${mm(lo)} `}to ${hi === Infinity ? 'any' : mm(hi)} mm${into}`;
}
/**
 * A fit's finding in words: its worst copy, how many are in range, and, out of range, what was wanted, which copies,
 * where to look and, for overlaps in doubt, why and what to do (advice: seamAdvice's words).
 * @param {{ key: string, worst: object, results: object[], off: object[], lo: number, hi: number, allowed: boolean,
 *   doubted: boolean, where: { near?: string, distance?: number }, advice: string }} fit
 * @returns {string}
 */
export function fitSays({ key, worst, results, off, lo, hi, allowed, doubted, where, advice }) {
  const n = results.length > 1 ? ` (${results.filter((r) => r.ok).length} of ${results.length} in range)` : '';
  if (worst.ok) return `${key}: ${fitGapSays(worst, allowed)}${n}`;
  return (
    `${key}: ${fitGapSays(worst, allowed)}${n}, ${fitWantedSays(lo, hi, worst)} (${off.map((r) => r.id).join(', ')})` +
    (where.near ? `, ${where.distance} mm from ${where.near}` : '') +
    (doubted
      ? `. "May overlap": under ${SEAM_SMALL} mm³, measured by JSCAD, which can read the seams its unions and cuts ` +
        `leave as that much overlap. ${advice}`
      : '')
  );
}
// A fit's card, the short line beside the picture: its label, its worst copy's gap or overlap, out of range or not
function fitCard(label, worst, allowed) {
  const got =
    worst.depth != null
      ? `${worst.ok && !allowed ? 'press fit' : 'overlap'} ${Number(worst.depth.toFixed(2))} mm deep`
      : worst.gap === Infinity
        ? 'apart'
        : `gap ${Number(worst.gap.toFixed(2))} mm`;
  return `${label}: ${got}${worst.ok ? '' : ' (out of range)'}`;
}

// Bevel gears: "mesh": { "with": <the other's joint>, "module", "teeth": [its, this one's], "bevel": true } on revolutes
// whose axes meet at the shaft angle, each gear drawn as @rulecad/gears draws one (back end at z = 0, apex up z). The
// cones must share their apex. The ratio is the surface speeds' where the pitch cones touch; the phase puts a tooth
// of one against a space of the other along that line.
function bevelDrive(j, lead, spec, teeth, common, joints, items) {
  const what = `joint ${j.id}: mesh`,
    DEG = Math.PI / 180;
  const col = (W, k) => [W[k], W[4 + k], W[8 + k]],
    org = (W) => [W[3], W[7], W[11]];
  const ang = (v, x0, z) => Math.atan2(dot(cross(x0, v), z), dot(x0, v));
  const v = jointValues({ joints, poses: {} }, {});
  v[lead.id] = [0];
  v[j.id] = [0];
  const worlds = placeItems({ items, joints }, v),
    W1 = worlds[lead.child],
    W2 = worlds[j.child];
  const O1 = org(W1),
    Z1 = col(W1, 2),
    X1 = col(W1, 0),
    O2 = org(W2),
    Z2 = col(W2, 2),
    X2 = col(W2, 0);
  const shaft = Math.acos(Math.max(-1, Math.min(1, dot(Z1, Z2)))) / DEG;
  let g1, g2;
  try {
    g1 = bevelModel({ ...common, teeth: teeth[0], mate: teeth[1], shaftAngle: shaft });
    g2 = bevelModel({ ...common, teeth: teeth[1], mate: teeth[0], shaftAngle: shaft });
  } catch (e) {
    throw new Error(`${what}: ${e.message}`);
  }
  // each cone's apex: along its axis, its cone distance × cos δ from its back end
  const A1 = add(O1, scale(Z1, g1.coneDistance * Math.cos(g1.pitchAngle * DEG))),
    A2 = add(O2, scale(Z2, g2.coneDistance * Math.cos(g2.pitchAngle * DEG)));
  const findings = [];
  const apart = norm(sub(A1, A2));
  if (apart > 0.01)
    findings.push({
      level: 'fail',
      text: `the cones' apexes are ${Number(apart.toFixed(3))} mm apart: bevel gears mesh only when their cones meet at one point (move one along its axis)`,
      code: 'mesh.bevel',
    });
  // where the pitch cones touch: from the apex, δ1 from the first's axis toward the second's (both pointing away)
  const out1 = scale(Z1, -1),
    out2 = scale(Z2, -1),
    across = unit(sub(out2, scale(out1, dot(out1, out2))));
  const g = add(scale(out1, Math.cos(g1.pitchAngle * DEG)), scale(across, Math.sin(g1.pitchAngle * DEG))),
    P = add(A1, scale(g, g1.coneDistance));
  const radial = (Z, X) => {
    const r = sub(g, scale(Z, dot(g, Z)));
    return ang(r, X, Z);
  };
  const b1 = radial(Z1, X1),
    b2 = radial(Z2, X2);
  // the second turns so the surface speeds match where they touch: ω2 = ω1 (Z1 × P)·(Z2 × P) / |Z2 × P|², P from the apex
  const p = sub(P, A1),
    r = dot(cross(Z1, p), cross(Z2, p)) / dot(cross(Z2, p), cross(Z2, p));
  const sgn = (jt, Z) =>
    Math.sign(dot(col(mul(jt.parent < 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : worlds[jt.parent], jt.a), 2), Z));
  const s1 = sgn(lead, Z1),
    s2 = sgn(j, Z2),
    z2 = teeth[1];
  const phi = b2 - Math.PI / z2 - r * b1;
  j.follow = [lead.id, s2 * r * s1, (s2 * phi) / DEG];
  const m = bevelMesh(
    { ...common, teeth: teeth[0], shaftAngle: shaft },
    { ...common, teeth: teeth[1], shaftAngle: shaft },
  );
  findings.push(...m.findings);
  return {
    joint: j.id,
    with: lead.id,
    kind: 'bevel',
    findings,
    between: [O1, O2],
    text: `bevel gears at ${Number(shaft.toFixed(2))}°, ${Number((teeth[0] / teeth[1]).toFixed(4))} turns of the second for each of the first (cones of ${Number(g1.pitchAngle.toFixed(2))}° and ${Number(g2.pitchAngle.toFixed(2))}°)`,
  };
}

// A worm and its wheel: "mesh": { "with": <the worm's joint>, "module", "teeth": [starts, wheel's teeth], "worm": {
// "diameter"?, "hand"?, "flanks"?, "overhang"? } } on the wheel's revolute, the axes crossed. In the wheel's middle
// plane the worm's thread is a rack along the worm's axis, moving a lead a turn: the wheel follows it as a pinion does
// a rack, its helix's turn at that plane taken into account. The worm is drawn as @rulecad/gears draws it (axis up its
// z, from z = 0); "flanks" and "overhang" are its thread's as the object draws it (worm()'s own, 'printed' and 45°
// unless said), so that what is said of the flank that drives (worm.flanks) is said of the worm as drawn.
function wormDrive(j, lead, spec, teeth, common, joints, items, num) {
  const what = `joint ${j.id}: mesh`,
    DEG = Math.PI / 180;
  const col = (W, k) => [W[k], W[4 + k], W[8 + k]],
    org = (W) => [W[3], W[7], W[11]];
  const ang = (v, x0, z) => Math.atan2(dot(cross(x0, v), z), dot(x0, v));
  const ws = spec.worm === true ? {} : spec.worm,
    wormSpec = {
      ...common,
      starts: teeth[0],
      ...(ws.diameter != null ? { diameter: num(ws.diameter) } : {}),
      ...(ws.hand ? { hand: ws.hand } : {}),
      ...(ws.flanks ? { flanks: ws.flanks } : {}),
      ...(ws.overhang != null ? { overhang: num(ws.overhang) } : {}),
    };
  let w, wheel;
  try {
    w = wormModel(wormSpec);
    wheel = gearModel({ ...common, teeth: teeth[1], helix: w.leadAngle, hand: w.hand });
  } catch (e) {
    throw new Error(`${what}: ${e.message}`);
  }
  const v = jointValues({ joints, poses: {} }, {});
  v[lead.id] = [0];
  v[j.id] = [0];
  const worlds = placeItems({ items, joints }, v),
    Ww = worlds[lead.child],
    W2 = worlds[j.child];
  const Ow = org(Ww),
    U = col(Ww, 2),
    Xw = col(Ww, 0),
    O2 = org(W2),
    Z2 = col(W2, 2),
    X2 = col(W2, 0);
  if (Math.abs(dot(U, Z2)) > 1e-6) throw new Error(`${what}: a worm's axis and its wheel's cross at right angles`);
  // the line between the axes: across both (the worm's along U, the wheel's along Z2)
  const rel = sub(O2, Ow),
    at = dot(rel, U),
    toWheel = sub(
      sub(
        rel,
        U.map((x) => x * at),
      ),
      Z2.map((x) => x * dot(rel, Z2)),
    ),
    dist = norm(toWheel),
    Y = toWheel.map((x) => x / dist),
    Zr = cross(U, Y);
  const sense = w.hand === 'left' ? -1 : 1,
    sw = Math.sign(
      dot(col(mul(lead.parent < 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : worlds[lead.parent], lead.a), 2), U),
    );
  const s2 = Math.sign(dot(Z2, Zr)),
    tw = ang(Y, Xw, U),
    g2 = ang(X2, U, Zr) * 1,
    r2 = wheel.pitch / 2;
  // the wheel's helix: its tooth 0 at the worm's plane is turned by k z there
  const zMid = dot(sub(Ow, O2), Z2),
    k = (sense * Math.tan(w.leadAngle * DEG)) / r2;
  const phr = rackPhase(wheel, at),
    L = w.lead;
  // space centres of the thread, at the wheel, sit at z0 = sense L (tw − θw) / 2π along the worm; the wheel turns as on a rack
  const theta = (dw) => {
    const z0 = (sense * L * (tw - sw * dw * DEG)) / (2 * Math.PI);
    return s2 * ((z0 - phr) / r2 - g2) - k * zMid;
  };
  const a0 = theta(0),
    a1 = theta(1);
  j.follow = [lead.id, (a1 - a0) / DEG, a0 / DEG];
  const m = wormMesh(wormSpec, { teeth: teeth[1] });
  const c = meshOf(wheel, rackModel({ ...common, teeth: 4 }), { centre: dist - w.pitch / 2 });
  const findings = [
    ...m.findings,
    ...c.findings
      .filter((x) => x.code === 'mesh.centre')
      .map((x) => ({
        ...x,
        text: x.text.replace("centre to the rack's pitch line", "the wheel's centre to the worm's pitch cylinder"),
      })),
  ];
  return {
    joint: j.id,
    with: lead.id,
    kind: 'worm',
    worm: m,
    findings,
    between: [Ow.map((x, i) => x + U[i] * at), O2],
    text: `a worm of ${teeth[0]} start${teeth[0] > 1 ? 's' : ''}, ${Number((teeth[1] / teeth[0]).toFixed(3))} turns of the worm for one of the wheel`,
  };
}

// A mesh's own tip heights: "addendum": [the driver's, this one's], in modules, as gearModel takes them (issue #591:
// mesh.tipClearance advises shorter tips for a shifted pair). null where none is given, so each gear keeps the usual
// one; what range a gear takes is @rulecad/gears' to say. Worms and bevels are drawn with tips of their own.
function addendaOf(spec, kind, what, num) {
  if (spec.addendum == null) return [null, null];
  if (kind === 'worm' || kind === 'bevel')
    throw new Error(
      `${what}: addendum is for spur gears, a ring and its pinion, or a rack: leave it out of a ${kind}'s`,
    );
  const addendum = [].concat(spec.addendum).map(num);
  if (addendum.length !== 2)
    throw new Error(
      `${what}: addendum is [the driver's, this one's], in modules (got ${JSON.stringify(spec.addendum)})`,
    );
  return addendum;
}

// Gears that mesh: "mesh": { "with": <the driving joint>, "module", "teeth": [its, this one's], "shift"?, "addendum"?,
// "ring"? } on a revolute (a gear, or a ring with "ring": true) or a prismatic (a rack). It becomes a follow: the ratio
// from the teeth, and the offset that puts a tooth in a gap, read from where the two gears are with their joints at 0. Each
// gear is drawn as @rulecad/gears draws it (its axis up its own z, its first tooth on +x; a rack along its x, teeth up
// +y, its first space at x = 0), and its joint turns it about its own axis. The centre distance is checked here, the
// rest of the meshing by --sweep. Each spur, internal and rack mesh also keeps its gears' items and tip circles (a rack's
// tip line) in faces, for checkAssembly to find their teeth in the drawn parts and measure how much of the faces meet.
function gearMeshes(joints, items, num) {
  const out = [],
    list = (x) => (x == null ? [] : [].concat(x));
  const col = (W, k) => [W[k], W[4 + k], W[8 + k]],
    org = (W) => [W[3], W[7], W[11]];
  const along = (v, axis) =>
    sub(
      v,
      axis.map((x) => x * dot(v, axis)),
    );
  const angleIn = (v, x0, z) => Math.atan2(dot(cross(x0, v), z), dot(x0, v)) / (Math.PI / 180); // v's angle from x0 about z, degrees
  // Is an item held still relative to another: every joint between it and the world fixed (or no joint at all)?
  const byChild = new Map(joints.map((j) => [j.child, j]));
  const still = (i) => {
    for (let k = i, n = 0; k >= 0 && n < 99; n++) {
      const j = byChild.get(k);
      if (!j) return true;
      if (jointMoves(j)) return false;
      k = j.parent;
    }
    return true;
  };
  for (const j of joints) {
    if (!j.meshSpec) continue;
    const spec = j.meshSpec,
      what = `joint ${j.id}: mesh`;
    delete j.meshSpec;
    if (j.follow) throw new Error(`${what}: a meshed joint follows its mate already: give mesh or follow, not both`);
    const lead = joints.find((x) => x.id === spec.with);
    if (!lead)
      throw new Error(
        `${what}: "with" names the driving joint (${joints
          .filter((x) => x !== j)
          .map((x) => x.id)
          .join(', ')}; got ${JSON.stringify(spec.with)})`,
      );
    if (!jointTurns(lead))
      throw new Error(`${what}: ${lead.id} is a ${lead.type}; the driver is a gear turning on a revolute`);
    if (!jointDriven(j))
      throw new Error(`${what}: a gear turns on a revolute, a rack slides on a prismatic (this is a ${j.type})`);
    const kind = spec.bevel
      ? 'bevel'
      : spec.worm
        ? 'worm'
        : jointSlides(j)
          ? 'rack'
          : spec.ring
            ? 'internal'
            : 'external';
    if (!(lead.parent === j.parent || (still(lead.parent) && still(j.parent))))
      throw new Error(
        `${what}: ${lead.id} and ${j.id} turn on parts that move apart (a planet on a carrier): a mesh needs both on one part, or both on parts held still`,
      );
    const teeth = list(spec.teeth).map(num),
      shift = list(spec.shift ?? [0, 0]).map(num);
    if (teeth.length !== 2)
      throw new Error(`${what}: teeth is [the driver's, this one's] (got ${JSON.stringify(spec.teeth)})`);
    const common = {
      module: num(spec.module),
      ...(spec.pressureAngle != null ? { pressureAngle: num(spec.pressureAngle) } : {}),
      ...(spec.backlash != null ? { backlash: num(spec.backlash) } : {}),
    };
    const addendum = addendaOf(spec, kind, what, num);
    if (kind === 'worm') {
      out.push(wormDrive(j, lead, spec, teeth, common, joints, items, num));
      continue;
    }
    if (kind === 'bevel') {
      out.push(bevelDrive(j, lead, spec, teeth, common, joints, items));
      continue;
    }
    // each gear as its model and the measured check take it
    const tips = addendum.map((x) => (x == null ? {} : { addendum: x })),
      driver = { ...common, teeth: teeth[0], shift: shift[0], ...tips[0] },
      driven = { ...common, teeth: teeth[1], ...(kind === 'rack' ? {} : { shift: shift[1] ?? 0 }), ...tips[1] };
    let A, B;
    try {
      A = gearModel(driver);
      B = (kind === 'rack' ? rackModel : kind === 'internal' ? internalModel : gearModel)(driven);
    } catch (e) {
      throw new Error(`${what}: ${e.message}`);
    }
    // Where the two gears are with their own joints at 0 (everything else as it stands by default)
    const v = jointValues(
      { joints: joints.map((x) => (x.meshSpec ? { ...x, meshSpec: undefined } : x)), poses: {} },
      {},
    );
    v[lead.id] = [0];
    v[j.id] = [0];
    const worlds = placeItems({ items, joints }, v),
      W1 = worlds[lead.child],
      W2 = worlds[j.child];
    const axisOf = (jt) => {
      const P = mul(jt.parent < 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : worlds[jt.parent], jt.a);
      return { at: org(P), dir: col(P, 2) };
    };
    const O1 = org(W1),
      X1 = col(W1, 0),
      Z1 = col(W1, 2),
      ax1 = axisOf(lead);
    // the driver turns about its own centre and axis, or its teeth wander
    if (Math.abs(Math.abs(dot(ax1.dir, Z1)) - 1) > 1e-6 || norm(along(sub(O1, ax1.at), ax1.dir)) > 1e-4)
      throw new Error(
        `${what}: ${lead.id} doesn't turn its gear about the gear's own centre and axis: anchor the gear's joint at its centre, along its axis`,
      );
    const result = { joint: j.id, with: lead.id, kind, findings: [], between: null };
    if (kind === 'rack') {
      const R0 = org(W2),
        U = col(W2, 0),
        Y = col(W2, 1),
        Zr = col(W2, 2),
        ax2 = axisOf(j);
      const sTravel = Math.sign(dot(ax2.dir, U));
      if (Math.abs(Math.abs(dot(ax2.dir, U)) - 1) > 1e-6)
        throw new Error(`${what}: ${j.id} doesn't slide the rack along its length (the rack's x)`);
      if (Math.abs(Math.abs(dot(Z1, Zr)) - 1) > 1e-6)
        throw new Error(`${what}: the pinion's axis isn't across the rack (along the rack's z)`);
      const s1 = Math.sign(dot(Z1, Zr)),
        rel = sub(O1, R0),
        at = dot(rel, U),
        height = dot(rel, Y);
      const k = (Math.PI * A.pitch) / 360,
        g1 = angleIn(along(X1, Zr), U, Zr);
      j.follow = [lead.id, sTravel * s1 * k, sTravel * (k * g1 + rackPhase(A, at))];
      const m = meshOf(A, B, { centre: height });
      result.findings = [...m.findings, ...measured(driver, { ...driven, kind: 'rack' }, height).findings];
      result.between = [O1, [R0[0] + at * U[0], R0[1] + at * U[1], R0[2] + at * U[2]]];
      result.text = m.text;
      result.faces = {
        module: A.module,
        a: { item: lead.child, tip: A.tip / 2 },
        b: { item: j.child, tipLine: B.tipLine },
      };
    } else {
      const O2 = org(W2),
        X2 = col(W2, 0),
        Z2 = col(W2, 2),
        ax2 = axisOf(j);
      if (Math.abs(Math.abs(dot(ax2.dir, Z2)) - 1) > 1e-6 || norm(along(sub(O2, ax2.at), ax2.dir)) > 1e-4)
        throw new Error(
          `${what}: ${j.id} doesn't turn its gear about the gear's own centre and axis: anchor the gear's joint at its centre, along its axis`,
        );
      if (Math.abs(Math.abs(dot(Z1, Z2)) - 1) > 1e-6)
        throw new Error(
          `${what}: ${lead.id} and ${j.id} turn about axes that aren't parallel (spur gears need parallel axes)`,
        );
      const s = Math.sign(dot(Z1, Z2)),
        d = along(sub(O2, O1), Z1),
        beta = angleIn(d, X1, Z1),
        g2 = angleIn(along(X2, Z1), X1, Z1);
      const m = meshOf(A, B, { centre: norm(d) });
      m.findings.push(...measured(driver, { ...driven, kind }, norm(d)).findings);
      // b's angle in the driver's frame is ratio × a's + phase; its joint measures about its own z (the other way when flipped)
      j.follow = [lead.id, s * m.ratio, s * (phase(A, B, beta) - g2)];
      result.findings = m.findings;
      result.between = [O1, O2];
      result.text = m.text;
      result.faces = {
        module: A.module,
        a: { item: lead.child, tip: A.tip / 2 },
        b: { item: j.child, tip: B.tip / 2 },
      };
    }
    out.push(result);
  }
  return out;
}

/**
 * How much of two meshed gears' faces meet along an axis (the driver's). Each gear's teeth are found in its drawn
 * triangles as the corners on its tip circle, within a quarter of a module (a rack's on its tip line, y = tipLine in its
 * frame), and their stretch along the axis measured: the two stretches should share most of the narrower face. A
 * gear's frame is its origin and axes in the world (its own axis up Z; a rack along X, teeth up Y). The share of the
 * narrower face passes from 80 %, warns from 50 % and fails below; a gear with no corners found has no stretch (null).
 * @param {{ module: number, along: { O: number[], Z: number[] }, a: FaceGear, b: FaceGear }} o
 * @returns {{ a: number[] | null, b: number[] | null, overlap: number, narrower: number, share: number, level: import('../finding-type.mjs').Level }}
 * @typedef {{ triangles: number[][][], frame: { O: number[], X: number[], Y: number[] }, tip?: number, tipLine?: number }} FaceGear
 */
export function meshFaces({ module, along, a, b }) {
  const tol = module / 4;
  const span = (gear) => {
    const F = gear.frame;
    let lo = Infinity,
      hi = -Infinity;
    for (const t of gear.triangles)
      for (const v of t) {
        const d = [v[0] - F.O[0], v[1] - F.O[1], v[2] - F.O[2]];
        const off = gear.tipLine != null ? dot(d, F.Y) - gear.tipLine : Math.hypot(dot(d, F.X), dot(d, F.Y)) - gear.tip;
        if (Math.abs(off) > tol) continue;
        const at = dot([v[0] - along.O[0], v[1] - along.O[1], v[2] - along.O[2]], along.Z);
        lo = Math.min(lo, at);
        hi = Math.max(hi, at);
      }
    return hi >= lo ? [lo, hi] : null;
  };
  const sa = span(a),
    sb = span(b);
  if (!sa || !sb) return { a: sa, b: sb, overlap: 0, narrower: 0, share: 0, level: 'fail' };
  const narrower = Math.min(sa[1] - sa[0], sb[1] - sb[0]),
    shared = Math.max(0, Math.min(sa[1], sb[1]) - Math.max(sa[0], sb[0])),
    share = narrower > 0 ? shared / narrower : 0;
  return {
    a: sa,
    b: sb,
    overlap: shared,
    narrower,
    share,
    level: share >= 0.8 - 1e-9 ? 'pass' : share >= 0.5 - 1e-9 ? 'warn' : 'fail',
  };
}

/**
 * Where an address is in the world, at these joint values: { id (its item), at, frame }, or null where it is not an
 * address on a beam (x1.top@120, x1.a.1). A beam's address it does not have is refused by name.
 */
export function addressAt(s, n, values = s.jointValues) {
  const id = String(n).split('.')[0],
    it = s.items.find((x) => x.id === id);
  if (!it?.beam || !String(n).includes('.') || !s.motion?.address) return null;
  const r = s.motion.address(n),
    W = mul(placeItems(s.motion, values)[r.item], r.frame);
  return { id, at: [W[3], W[7], W[11]], frame: W };
}
/**
 * Where each item's anchors are in a pose: [{ id: 'keyboard@pivot', item, at: [x, y, z] }].
 */
export function anchorsAt(s, values = s.jointValues) {
  const worlds = placeItems(s.motion, values);
  return (s.motion.marks || []).map((m) => {
    const w = mul(worlds[m.item], m.frame);
    return { id: `${m.id}@${m.name}`, item: m.id, at: [w[3], w[7], w[11]] };
  });
}

// keyCentres(layout): each key's centre, from lib/layout.mjs (kept under this name for older callers)
export { keyCentres };
export { wiresFor, wireTubesOf, wireRoutesOf } from './wires.mjs'; // (there, so list.mjs needn't import this module back: #278)

// ---------- checks ----------
export { closest };

// How much two parts overlap (mm³): Manifold's intersection where it's installed and can read both, else JSCAD's.
export function overlap(ga, gb) {
  return measureOverlap(ga, gb).volume;
}
// A JSCAD-only overlap smaller than this (mm³) is a warning, not a failure: JSCAD can misread seams by about as much,
// and Manifold, which doesn't, settles it
const SEAM_SMALL = 0.5;
// What to do about an overlap JSCAD measured and can't be sure of (checkAssembly, sweep, gaitChecks): measure it with
// Manifold, which reads closed solids exactly
const seamAdvice = () =>
  solid
    ? 'Manifold couldn\'t read one part of each such pair as a closed solid (JSCAD\'s unions and cuts leave seams): "engine": "manifold" in that part\'s .json, or in cad.config.json, builds it with Manifold'
    : 'To measure exactly, install Manifold (npm install manifold-3d@4) and set "engine": "manifold" in cad.config.json';
// Where an overlap is: the box round the solid two parts share, { lo, hi } in mm (rounded to the µm), or null where
// it has no faces. The box comes from the shared solid itself (Manifold's, or JSCAD's), so it is the overlap's, not the
// parts'; fit's overlapAt says only that, and at one point where, the surfaces cross (issue #526).
// moved: how far its low sides were moved, taken off before the rounding, so nothing is rounded twice
const um = (x) => Math.round(x * 1000) / 1000;
function boxOf(common, moved = 0) {
  const polys = jscad.geometries.geom3.toPolygons(common);
  if (!polys.length) return null;
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const q of polys)
    for (const v of q.vertices)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], v[k]);
        hi[k] = Math.max(hi[k], v[k]);
      }
  return { lo: lo.map((x) => um(x - moved)), hi: hi.map(um) };
}
// What two parts share, less what of it has next to no thickness: where a nut stands on a face and in a pad beside it,
// they share the pad's block and, all over the face, a sheet as thin as rounding, in one piece with it (issue #1096).
// The shared solid is cut by itself moved under a thousandth of a millimetre along x, along y and along z, all eight
// solids at once. No sheet lies along all three moves, so one thinner than they are has nothing left of it whichever way
// it faces: one move alone left in a sheet that lay nearly along it, as a face turned 40 degrees did. What is thicker
// stays, short of itself by the move on its low sides, which boxOf puts back. Only Manifold is asked: JSCAD's
// intersection of the same parts has no such sheet
const THIN = 0.0006; // mm (rounding makes a sheet a tenth of this on a part 400 mm across)
const MOVES = [
  [THIN, 0, 0],
  [0, THIN, 0],
  [0, 0, THIN],
];
function thickBoxOf(ga, gb) {
  const moved = MOVES.flatMap((by) => [ga, gb].map((g) => jscad.transforms.translate(by, g)));
  return boxOf(solid.intersect(ga, gb, ...moved), THIN);
}
// measureOverlap(ga, gb) -> { volume, seam, rough?, box? }. Where JSCAD measured it (no Manifold, or a shape Manifold
// couldn't read): seam is 'small' for an overlap under SEAM_SMALL, which is in doubt (a warning, not a failure), else
// false; rough is set where what JSCAD found doesn't close into a solid, so its volume is about right at best. box is
// where the overlap is (boxOf), wherever there is one.
function measureOverlap(ga, gb) {
  const fell = solid?.stats.fallbacks ?? 0;
  const common = (solid ? solid.intersect : jscad.booleans.intersect)(ga, gb);
  if (solid && solid.stats.fallbacks === fell) {
    const v = Math.abs(jscad.measurements.measureVolume(common)); // (Manifold's: a closed solid)
    if (v < 1e-6) return { volume: 0, seam: false };
    // (one thin all over, or too small to be said, by all of it)
    const box = (v > 0.01 && thickBoxOf(ga, gb)) || boxOf(common);
    return { volume: v, seam: false, ...(box ? { box } : {}) };
  }
  // JSCAD's answer. A union in JSCAD can leave a seam open: a face of no thickness across a bore where two solids met
  // (a gear's top and the drum on it). Its intersection with a shaft in the bore is that face clipped to the shaft, and
  // JSCAD measures a volume to the world's origin, which a flat face has as surely as a solid does (39 mm³ for a 5 mm
  // shaft's disc 6 mm up). So the volume here is what the faces found enclose, flat strays left out (enclosed): a film
  // by itself is nothing, and a film across a shaft too wide for its bore is that overlap, to the same figure as
  // without the film.
  const { volume, rough } = enclosed(common);
  if (volume < 1e-6) return { volume: 0, seam: false };
  // only if fit says they really run into each other (their surfaces cross, one is inside the other, or they share
  // volume beside a face plane they share: slower, so only here)
  const faces = (g) => jscad.geometries.geom3.toPolygons(g).map((q) => q.vertices);
  if (!overlapAt(faces(ga), faces(gb))) return { volume: 0, seam: false };
  const box = boxOf(common);
  return { volume, seam: volume < SEAM_SMALL ? 'small' : false, ...(rough ? { rough } : {}), ...(box ? { box } : {}) };
}
// The volume a mesh encloses (mm³), with flat faces of no thickness that lie in it left out: { volume, rough }.
// Each face counts by where it is and the way it looks. Summed over a closed solid, (where a face is) × (its area,
// along the way it looks) comes to the solid's volume along each axis and to nothing across them (the divergence
// theorem), wherever "where" is measured from. A flat stray face (the film a union left across a bore, by itself or
// in a real overlap), or a flat face gone missing, adds one term of its own to that sum, and whatever the term, it
// moves the greatest and the least of the sum's three principal values and never the middle one. So the middle one is
// the volume of what is closed: nothing for a film alone, however far from the origin it lies, and the overlap for a
// film across a shaft too wide for its bore. Flat strays that look the same way, or straight back, add up to one
// such term (the films two unions leave across one bore do). Strays that look different ways leave a second term
// (rough): the middle value is then right only to within about that term's size, which is added twice over, so that
// faces which can't be measured are never read as nothing.
function enclosed(g) {
  const polys = jscad.geometries.geom3.toPolygons(g).map((q) => q.vertices);
  const n = polys.reduce((t, p) => t + p.length, 0);
  if (!n) return { volume: 0, rough: false };
  // (from the middle of its corners: the sums stay small, so nothing is lost to rounding far from the origin)
  const c = [0, 1, 2].map((k) => polys.reduce((t, p) => t + p.reduce((u, v) => u + v[k], 0), 0) / n);
  const sum = [0, 1, 2].map(() => [0, 0, 0]);
  for (const p of polys) {
    const a = p[0].map((x, k) => x - c[k]);
    for (let i = 1; i + 1 < p.length; i++) {
      const b = p[i].map((x, k) => x - c[k]),
        d = p[i + 1].map((x, k) => x - c[k]);
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        h = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
        m = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]]; // twice the triangle, facing out
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) sum[r][k] += ((a[r] + b[r] + d[r]) / 3) * (m[k] / 2);
    }
  }
  const mid = principal(sum.map((row, r) => row.map((x, k) => (x + sum[k][r]) / 2)))[1];
  // What is left once the solid is taken out: one stray term alone has no second stretch (each of its 2 × 2 corners
  // comes to nothing), and the size of the second is how far the middle value can be out
  const left = sum.map((row, r) => row.map((x, k) => x - (r === k ? mid : 0))),
    corner = (r, k) =>
      left[(r + 1) % 3][(k + 1) % 3] * left[(r + 2) % 3][(k + 2) % 3] -
      left[(r + 1) % 3][(k + 2) % 3] * left[(r + 2) % 3][(k + 1) % 3],
    size = Math.hypot(...left.flat()),
    second = size ? Math.hypot(...[0, 1, 2].flatMap((r) => [0, 1, 2].map((k) => corner(r, k)))) / size : 0,
    rough = second > Math.max(0.01, 0.01 * Math.abs(mid));
  return { volume: Math.abs(mid) + (rough ? 2 * second : 0), rough };
}
// The three principal values of a symmetric 3 × 3, least first (Jacobi's turns, each of which clears one pair of
// off-diagonal entries: exact to rounding, also where two of the values are the same, as a closed solid's all are)
function principal(sym) {
  const a = sym.map((row) => [...row]);
  for (let round = 0; round < 50; round++) {
    const off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]);
    if (off <= 1e-15 * (Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]))) break;
    for (const [p, q, r] of [
      [0, 1, 2],
      [0, 2, 1],
      [1, 2, 0],
    ]) {
      if (!a[p][q]) continue;
      const lean = (a[q][q] - a[p][p]) / (2 * a[p][q]),
        t = (lean < 0 ? -1 : 1) / (Math.abs(lean) + Math.hypot(lean, 1)),
        cos = 1 / Math.hypot(t, 1),
        sin = t * cos,
        pr = a[p][r],
        qr = a[q][r];
      a[p][p] -= t * a[p][q];
      a[q][q] += t * a[p][q];
      a[p][q] = a[q][p] = 0;
      a[p][r] = a[r][p] = cos * pr - sin * qr;
      a[q][r] = a[r][q] = sin * pr + cos * qr;
    }
  }
  return [a[0][0], a[1][1], a[2][2]].sort((x, y) => x - y);
}
// How deep two parts run into each other (mm), where they overlap: the volume they share over the area where they meet.
// The shared solid's surface is part a's surface that lies inside b and part b's that lies inside a; of the two, the
// smaller is where they meet (a block's top under a knob pressed into it, a hole's wall inside the pin pressed in it),
// and the volume over that area is how thick the overlap is, as deep along the way they meet as it is: 1 mm for a
// knob 1 mm into a block, whatever its width, and 0.1 mm for a pin 0.1 mm too big for its hole, however long. a's
// surface inside b is half of (a's area + the shared solid's - the area of a less b), each face being on one side or
// the other. No deeper than the shared solid is thin, and where one lies wholly inside the other (no area where they
// meet), that thickness. 0 where they don't overlap. (Hardening 2.26, #383)
/**
 * How deep two solids run into each other (mm), 0 where they don't.
 * @param {object} ga a JSCAD solid (geom3) @param {object} gb another
 * @returns {number}
 */
export function overlapDepth(ga, gb) {
  const fell = solid?.stats.fallbacks ?? 0;
  const both = (solid ? solid.intersect : jscad.booleans.intersect)(ga, gb),
    exact = !!solid && solid.stats.fallbacks === fell,
    // (the volume as measureOverlap reads it: Manifold's of a closed solid, else what JSCAD's faces enclose)
    v = exact ? Math.abs(jscad.measurements.measureVolume(both)) : enclosed(both).volume;
  if (v < 1e-6) return 0;
  if (!exact) {
    // (JSCAD's answer: only if fit says they really run into each other, as measureOverlap has it)
    const faces = (g) => jscad.geometries.geom3.toPolygons(g).map((q) => q.vertices);
    if (!overlapAt(faces(ga), faces(gb))) return 0;
  }
  const { measureArea, measureBoundingBox } = jscad.measurements,
    [lo, hi] = measureBoundingBox(both),
    thin = Math.min(...[0, 1, 2].map((k) => hi[k] - lo[k]));
  const less = solid ? solid.subtract : jscad.booleans.subtract,
    shared = measureArea(both);
  // (how deep, from how much of one part's surface lies inside the other)
  const by = (one, other) => {
    const within = Math.max(0, (measureArea(one) + shared - measureArea(less(one, other))) / 2),
      meet = Math.min(within, Math.max(0, shared - within));
    return meet > 1e-9 ? Math.min(v / meet, thin) : thin;
  };
  const deep = by(ga, gb);
  // No overlap reads shallower than its volume over half its surface, and a thin one reads about that. One that reads
  // deeper is measured from the other part's side too, and the shallower kept: they agree, but where a less b keeps a
  // film with no thickness (over the mouth of a pocket whose part ends flush with it), whose area makes it read deeper
  return deep > (1.1 * 2 * v) / shared ? Math.min(deep, by(gb, ga)) : deep;
}
// How overlaps are measured: whether the surfaces cross, exactly (fit), and then how much, with Manifold where it's
// installed. JSCAD's intersection misreads faces that come near without touching: two gears 0.07 mm apart (their
// backlash) read as 2.7 mm³ into each other at one angle in twenty, and a planet 0.4 mm over a case as 1.3 mm³.
// Manifold is exact; a shape it can't read as a closed solid falls back to JSCAD's for that pair.
let solid = null,
  tried = false;
async function measurer() {
  if (tried) return;
  tried = true;
  try {
    solid = await booleans('manifold');
  } catch {
    solid = null;
  } // (without manifold-3d, JSCAD's, as before)
}

// Overlaps between placed parts, remembered across runs (.cache/overlaps.json): a part is its build (the build cache's
// hash: everything it's made from) and where it's placed, so after an edit only the pairs it touches are measured again
// (each workspace's own, kept on it while it is open: workspace.mjs Workspace kept)
const OVERLAPS = () => paths.cache('overlaps.json');
const memo = () => {
  const k = workspace().kept;
  if (!k.has('overlaps')) k.set('overlaps', { remembered: null, fresh: 0 });
  return k.get('overlaps');
};
const solidOf = (p) => p.collide ?? p.geometry; // (a beam by its envelope: lib/beams.mjs)
// What was measured of two placed parts, remembered under the measure's words: measured again where nothing good is kept
function recalled(pa, pb, words, good, measure) {
  if (!pa.hash || !pb.hash) return measure(solidOf(pa), solidOf(pb));
  const m = memo();
  const remembered = (m.remembered ||= (() => {
    const kept = readCacheJson(OVERLAPS()); // (one cut short or spoiled: nothing remembered)
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
  })());
  const at = (p) =>
    `${p.hash}@${Array.from(p.m || [])
      .map((x) => Math.round(x * 1e6) / 1e6)
      .join(',')}`;
  const [x, y] = [at(pa), at(pb)].sort(),
    k = crypto
      .createHash('sha1')
      .update(`${words}+${solid ? 'manifold' : 'jscad'}|${x}|${y}`)
      .digest('hex');
  if (!good(remembered[k])) {
    remembered[k] = measure(solidOf(pa), solidOf(pb));
    m.fresh++;
  }
  return remembered[k];
}
// (the words in front change whenever the measure does, so an answer remembered from before is measured again: flush
// overlaps, which fit once read as touching and were remembered as 0, came with #371; a JSCAD answer in doubt or
// rough, and its volume as what the faces found enclose, films left out, with #411; a corner lying on the other part's
// surface, which fit once read as inside, with #516; where the overlap is, its box beside its volume, with #526, and
// that box without what has next to no thickness with #1096)
const MEASURED = 'flush+crossing+tracks+films+on-surface+thick-box';
// pairOverlap(pa, pb) -> { volume, seam, rough?, box? } (measureOverlap). A kept answer is used only where it has a
// volume, and a box wherever it is an overlap: one kept before boxes were (under other words, so never read) would be
// measured again all the same
function pairOverlap(pa, pb) {
  const { volume, seam, rough, box } = recalled(
    pa,
    pb,
    MEASURED,
    (kept) => typeof kept?.volume === 'number' && (!(kept.volume > 0) || !!kept.box),
    measureOverlap,
  );
  return { volume, seam: seam || false, ...(rough ? { rough: true } : {}), ...(box ? { box } : {}) };
}
// How deep two placed parts run into each other (mm: overlapDepth), remembered as their overlap is
// (under words of its own: they change when the way a depth is measured does. From both sides: #1049)
const pairDepth = (pa, pb) =>
  recalled(
    pa,
    pb,
    'flush+crossing+tracks+films+on-surface+depth-from-both-sides',
    (kept) => typeof kept === 'number',
    overlapDepth,
  );
function saveOverlaps() {
  const m = memo();
  if (!m.fresh) return;
  if (writeCacheFile(OVERLAPS(), JSON.stringify(m.remembered))) m.fresh = 0; // (one that can't be written is only slower)
}

// A screw and what it is threaded into (its part, its nut, its insert) share space by design: fasten's hardware says which
const threaded = (a, b) => !!(a.allow?.includes(b.leaf) || b.allow?.includes(a.leaf));

// What a fit lets two parts do (Hardening 2.26, #383). A fit's range is a gap from min to max (mm); a negative min lets
// the two run into each other no deeper than -min (a press fit), measured as a depth (overlapDepth). A pair that may
// overlap by any amount says so: "overlap": "allowed". Bounds are held within FIT_NEAR, so a gap a design sets exactly
// isn't lost to rounding; a min below -PRESS_DEEPEST without "overlap": "allowed" is refused (fit.range): it is no press
// fit, and was once the way to let two parts overlap.
const FIT_NEAR = 1e-3, // mm: 1 µm
  PRESS_DEEPEST = 1; // mm
/**
 * Whether a fit holds (Hardening 2.26, #383): an overlap no deeper than -lo (a press fit; none where lo is 0 or more,
 * or not given) and, where hi is negative, at least -hi deep (a press fit that must grip), or any where the fit says
 * "overlap": "allowed"; else a gap from lo to hi. Each bound is held within 1 µm.
 * @param {{ lo: number, hi: number, allowed?: boolean, depth?: number | null, gap?: number }} r lo and hi the fit's
 *   range (mm; -Infinity and Infinity where not given), depth how deep the two run into each other (mm; null where they
 *   don't), gap the closest gap between them where they don't (mm)
 * @returns {boolean}
 */
export function fitHolds({ lo, hi, allowed = false, depth = null, gap = Infinity }) {
  if (depth != null)
    return (
      allowed ||
      (depth <= (Number.isFinite(lo) ? Math.max(0, -lo) : 0) + FIT_NEAR && // (no min: no overlap)
        depth >= -hi - FIT_NEAR) // (a negative max: at least that deep)
    );
  return gap >= lo - FIT_NEAR && gap <= hi + FIT_NEAR;
}
// How deep a fit lets its two parts run into each other (mm): any depth where it says "overlap": "allowed" (or where
// its min is refused as too deep, so that the refusal is said once, by the fit), -min where min is negative, else none
function fitDepth(x) {
  if (x.overlap === 'allowed') return Infinity;
  const lo = x.min != null ? x.num(x.min) : 0;
  return lo < -PRESS_DEEPEST ? Infinity : Math.max(0, -lo);
}
// allowanceOf(s, named)(a, b): how deep parts a and b may run into each other (mm), by the fits naming both
function allowanceOf(s, named) {
  return (a, b) =>
    threaded(a, b)
      ? Infinity
      : s.fits.reduce(
          (most, x) =>
            (named(a, x.a) && named(b, x.b)) || (named(a, x.b) && named(b, x.a)) ? Math.max(most, fitDepth(x)) : most,
          0,
        );
}
// Whether two placed parts overlap more than they may (mm deep): { volume, seam, rough?, depth? } (volume, seam and
// rough as measureOverlap's; depth where they may overlap some), or null where they don't
function overlapBeyond(pa, pb, may) {
  if (may === Infinity) return null;
  const o = pairOverlap(pa, pb);
  if (!(o.volume > 0.01)) return null;
  if (may <= 0) return o;
  const depth = pairDepth(pa, pb);
  return depth <= may + FIT_NEAR ? null : { ...o, depth };
}

// checkAssembly(built) -> findings, as @rulecad/printcheck: { level, text, card? } (card: a short line for the mirror)
// What's printed and how much it weighs, so "design small" is seen on every change; and what a metal part weighs beside
// them, each part in its own material, saying any density that had to be assumed
function massFinding(s, f) {
  if (!s.parts.some((p) => p.role === 'reference') && !s.motion?.joints.length) return; // a machine, not a keyboard plate
  const made = madeParts(s),
    sorted = made.filter((p) => p.printed).sort((a, b) => b.grams - a.grams),
    others = made.filter((p) => !p.printed),
    assumed = assumedAmong(made);
  if (!made.length) return;
  const total = sorted.reduce((t, p) => t + p.grams, 0),
    more = [
      ...(others.length
        ? [`not printed: ${others.map((p) => `${p.id} ${p.grams} g of ${p.material}`).join(', ')}`]
        : []),
      ...assumed,
    ];
  f(
    'info',
    `${Number(total.toFixed(1))} g printed in ${sorted.length} parts${
      sorted.length
        ? `; heaviest ${sorted
            .slice(0, 3)
            .map((p) => `${p.id} ${p.grams} g`)
            .join(', ')}`
        : ''
    }${more.map((x) => `; ${x}`).join('')}`,
    null,
    {
      code: 'mass.parts',
      values: {
        grams: total,
        parts: Object.fromEntries(sorted.map((p) => [p.id, p.grams])),
        ...(others.length ? { unprinted: Object.fromEntries(others.map((p) => [p.id, p.grams])) } : {}),
      },
    },
  );
}

/**
 * An assembly's own checks in the pose it stands in: versions, overlaps, fits, joints, fasteners, loads, motors, the
 * frame, the gait, the task and the order of assembly.
 * @param {any} s the assembly built (buildAssembly), or one pose of it (s.at)
 * @param {{ progress?: (e: any) => void }} [options] `progress`: told how far the checks have got, for a progress
 *   line (lib/progress.mjs): each part's overlaps, each fit, each group of checks begun
 * @returns {any[]} its findings
 */
export function checkAssembly(s, { progress } = {}) {
  // the screws found in this pose (at(pose) leaves them to be found again): the fasten and slot nut checks read the same
  if (!s.fastened && s.a.fasten?.length && fastening)
    s = { ...s, fastened: fastening.fastenOf(s, placeItems(s.motion, s.jointValues)) };
  const out = [],
    f = (level, text, card, extra) => out.push({ level, text, ...(card && { card }), ...extra });
  // Versions: every pin, from this assembly and its components, against every copy of that object
  const pins = new Map();
  for (const r of s.requires) pins.set(`${r.object} ${r.range}`, r);
  for (const { object, range } of pins.values()) {
    const copies = s.objects.filter((o) => o.objName === object);
    if (!copies.length) {
      f('fail', `requires ${object} ${range}, but nothing uses it`, null, {
        code: 'requires.unused',
        refs: { object, range },
      });
      continue;
    }
    const bad = copies.filter((o) => !satisfies(o.version, range));
    f(
      bad.length ? 'fail' : 'pass',
      bad.length
        ? `${object} ${bad[0].version} doesn't meet ${range} (${bad.map((o) => o.id).join(', ')})`
        : `${object} ${copies[0].version} meets ${range}${copies.length > 1 ? ` (${copies.length} copies)` : ''}`,
      null,
      { code: 'requires.version', refs: { object, range, items: bad.map((o) => o.id) } },
    );
  }
  // Overlaps between object instances, inside components too. Bounding boxes first: most pairs can't touch.
  // A pair a fit lets overlap is held to the depth it allows (a press fit no deeper than -min), or not at all where it
  // says "overlap": "allowed"
  const named = (p, n) => p.name === n || p.leaf === n || p.item === n || p.name.startsWith(`${n}.`);
  const allowance = allowanceOf(s, named);
  const box = new Map(),
    bx = (p) => box.get(p) || (box.set(p, bounds(p.triangles)), box.get(p));
  const touch = (a, b) =>
    [0, 1, 2].every((k) => bx(a).lo[k] <= bx(b).hi[k] + 1e-6 && bx(b).lo[k] <= bx(a).hi[k] + 1e-6);
  const clashes = [],
    doubts = []; // (JSCAD's measure, in doubt: measureOverlap)
  for (let i = 0; i < s.parts.length; i++) {
    progress?.({ stage: 'overlaps', done: i + 1, of: s.parts.length });
    for (let j = i + 1; j < s.parts.length; j++) {
      const pa = s.parts[i],
        pb = s.parts[j];
      if (pa.leaf === pb.leaf || !touch(pa, pb)) continue;
      const may = allowance(pa, pb),
        o = overlapBeyond(pa, pb, may);
      if (!o) continue;
      const { volume: v, seam, rough, depth, box: b } = o,
        // (a pair whose fit lets it press some, and which runs deeper)
        deep = depth != null ? `, ${mm(depth)} mm deep where their fit allows ${mm(may)} mm` : '',
        // where: the middle of the overlap's box, and the box's size (issue #526)
        centre = b ? [0, 1, 2].map((k) => Math.round(((b.lo[k] + b.hi[k]) / 2) * 1000) / 1000) : null,
        where = b
          ? `, centred at [${centre.map(mm).join(', ')}] in a space ${[0, 1, 2].map((k) => mm(b.hi[k] - b.lo[k])).join(' × ')} mm`
          : '',
        place = b ? { box: b, centre } : {};
      if (seam)
        doubts.push({
          text: `${pa.name} and ${pb.name} may overlap by ${mm(v)} mm³${deep}${where}`,
          a: pa.name,
          b: pb.name,
          volume: v,
          seam,
          ...place,
        });
      else
        clashes.push({
          text: `${pa.name} and ${pb.name} overlap by ${rough ? 'about ' : ''}${mm(v)} mm³${deep}${where}`,
          a: pa.name,
          b: pb.name,
          volume: v,
          ...(rough ? { rough } : {}),
          ...(depth != null ? { depth } : {}),
          ...place,
        });
    }
  }
  // A finding of overlaps is where the largest of them is: its centre (at) and its box (issue #526)
  const largest = (xs) => {
    const most = xs.filter((c) => c.box).sort((x, y) => y.volume - x.volume)[0];
    return most ? { at: most.centre, box: most.box } : {};
  };
  const listed = (xs) =>
    xs
      .slice(0, 5)
      .map((c) => c.text)
      .join('; ') + (xs.length > 5 ? `; and ${xs.length - 5} more` : '');
  if (clashes.length)
    f(
      'fail',
      // (a rough one still fails: faces that don't close may hide a real overlap as easily as stand for none)
      `${listed(clashes)}${
        clashes.some((c) => c.rough)
          ? `. "About": JSCAD measured faces there that don't close into a solid, so the figure is rough. ${seamAdvice()}`
          : ''
      }`,
      `${clashes.length} overlaps`,
      {
        code: 'overlap',
        ...largest(clashes),
        values: { count: clashes.length },
        refs: {
          overlaps: clashes.map(({ a, b, volume, rough, depth, box: space, centre }) => ({
            a,
            b,
            volume,
            ...(rough ? { rough } : {}),
            ...(depth != null ? { depth } : {}),
            ...(space ? { box: space, centre } : {}),
          })),
        },
      },
    );
  else if (!doubts.length)
    f('pass', `no parts overlap (${new Set(s.parts.map((p) => p.leaf)).size} object instances)`, 'No parts overlap', {
      code: 'overlap',
      values: { count: 0 },
    });
  // JSCAD measured these, each under SEAM_SMALL, and JSCAD can read the seams its booleans leave as about that much:
  // Manifold, which reads them exactly, settles it. Not a failure on JSCAD's word alone, nor passed over
  if (doubts.length)
    f(
      'warn',
      `${listed(doubts)}: under ${SEAM_SMALL} mm³, measured by JSCAD, which can read the seams its unions and cuts leave as that much overlap. ${seamAdvice()}`,
      `${doubts.length} possible overlaps`,
      {
        code: 'overlap',
        ...largest(doubts),
        values: { count: doubts.length },
        refs: {
          overlaps: doubts.map(({ a, b, volume, seam, box: space, centre }) => ({
            a,
            b,
            volume,
            seam,
            ...(space ? { box: space, centre } : {}),
          })),
        },
      },
    );
  // Fits: the closest gap between two named things, against a range. Copies of one fit are reported together, worst first.
  // A fit names parts (keyboard, key-0-0.cap), or the faces of an item near one of its anchors (keyboard@pivot, within
  // "within" mm, 10 by default): the pocket round a pivot, not the whole case
  const marks = anchorsAt(s),
    within = (x) => (x.within != null ? x.num(x.within) : 10);
  // A beam's address in a fit (x1.top@120): the faces near that point, as near an anchor
  const addressMark = (n) => {
    const r = addressAt(s, n);
    return r && { id: n, item: r.id, at: r.at };
  };
  const near = (p, mark, r) => ({ ...p, polygons: p.polygons.filter((f) => distanceToFace(mark.at, f) <= r) });
  const pickIn = (n, x) => {
    if (Array.isArray(n)) return n.flatMap((m) => pickIn(m, x));
    if (!n.includes('@')) {
      const ps = s.parts.filter((p) => named(p, n));
      if (ps.length) return ps;
    } // (else a beam's end or face: x1.a, x1.top)
    const mark = marks.find((m) => m.id === n) ?? addressMark(n);
    if (!mark) return [];
    return s.parts
      .filter((p) => named(p, mark.item))
      .map((p) => near(p, mark, within(x)))
      .filter((p) => p.polygons.length);
  };
  const pick = (n) => pickIn(n, {});
  // A range that can't hold: a min above its max, or a min so far below 0 that it can only be meant to let the two
  // overlap (say that with "overlap": "allowed"); refused, naming the fit (Hardening 2.26, #383)
  const rangeHolds = (x, key, lo, hi) => {
    const no = (text) => (
      f('fail', `${key}: ${text}`, null, {
        code: 'fit.range',
        values: { min: lo, max: hi },
        refs: { a: x.a, b: x.b, label: x.label },
      }),
      false
    );
    if (lo > hi + FIT_NEAR)
      return no(
        `its min (${mm(lo)} mm) is above its max (${mm(hi)} mm), so no gap is in range: give the smaller as min and the larger as max`,
      );
    if (x.overlap != null && x.overlap !== 'allowed')
      return no(`"overlap" takes only "allowed" (got ${JSON.stringify(x.overlap)})`);
    if (Number.isFinite(lo) && lo < -PRESS_DEEPEST && x.overlap !== 'allowed')
      return no(
        `its min (${mm(lo)} mm) would let the two run ${mm(-lo)} mm into each other, deeper than any press fit (at most ${PRESS_DEEPEST} mm). If they may overlap by any amount (a pin through a part, an end cap's pegs in a beam), say so with "overlap": "allowed" in place of the min; if it is a press fit, give its depth as min (-0.1 for a tenth of a millimetre)`,
      );
    return true;
  };
  const groups = new Map();
  let fitsDone = 0;
  for (const x of s.fits) {
    progress?.({ stage: 'fits', done: ++fitsDone, of: s.fits.length });
    if (x.poses && !x.poses.includes(s.pose)) continue; // a fit for some poses only: the folded screen over the keys
    if (x.holes) {
      holesFit(x);
      continue;
    }
    if (x.silent) continue; // lets a pair overlap, and has nothing to report
    const key = x.note || `${x.a} / ${x.b}`,
      lo = x.min != null ? x.num(x.min) : -Infinity,
      hi = x.max != null ? x.num(x.max) : Infinity,
      allowed = x.overlap === 'allowed';
    // (refused on every kind of fit: on an engage, seat or shaft fit a min says only how deep the two may overlap, and
    // one too deep to be a press fit would still let them overlap by any amount, unsaid)
    const sound = rangeHolds(x, key, lo, hi);
    if (x.engage != null) {
      engageFit(x);
      continue;
    }
    if (x.seat != null) {
      seatFit(x, s, f, { placeItems, jointValues, seatSize });
      continue;
    }
    if (x.pin && pinning) pinFit(x); // (and its gap, as any fit's)
    if (x.magnet && pinning) magnetFit(x);
    if (x.shaft != null) {
      shaftFit(x, s, f, { placeItems, jointValues });
      continue;
    }
    if (!sound) continue;
    const A = pickIn(x.a, x);
    const reach = Math.max(2, ...[lo, hi].filter(Number.isFinite)) + 1; // look past the range, so a gap near it is measured
    let B = pickIn(x.b, x);
    if (Array.isArray(x.b) && A.length) {
      // against many others: only those within reach
      const lo3 = [0, 1, 2].map((k) => Math.min(...A.map((p) => bx(p).lo[k]))),
        hi3 = [0, 1, 2].map((k) => Math.max(...A.map((p) => bx(p).hi[k])));
      B = B.filter((p) => [0, 1, 2].every((k) => bx(p).lo[k] <= hi3[k] + reach && lo3[k] <= bx(p).hi[k] + reach));
    }
    if (!A.length || (!B.length && !Array.isArray(x.b))) {
      // the item's parts, where it is there and only the part is not
      const missing = A.length ? x.b : x.a,
        item = String(missing).split('@')[0].split('.')[0],
        own = [...new Set(s.parts.filter((p) => p.item === item).map((p) => p.name))];
      f(
        'fail',
        `fit ${x.a} / ${x.b}: no such ${missing}${own.length ? ` (${item}'s parts: ${own.join(', ')})` : ''}`,
        null,
        {
          code: 'fit.missing',
          refs: { a: x.a, b: x.b, missing: A.length ? x.b : x.a },
        },
      );
      continue;
    }
    // the pairs that run into each other, each as the overlap check measures it
    const hits = A.flatMap((pa) =>
      B.flatMap((pb) => {
        const o = touch(pa, pb) ? pairOverlap(pa, pb) : null;
        return o?.volume > 0.01 ? [{ pa, pb, ...o }] : [];
      }),
    );
    const near =
      !B.length || hits.length
        ? null
        : closestAt(
            A.flatMap((p) => p.polygons),
            B.flatMap((p) => p.polygons),
            reach,
          );
    // overlapping: how deep, the deepest of the pairs that overlap, held to -min (a press fit) unless any is allowed
    const depth = hits.length ? Math.max(...hits.map((h) => pairDepth(h.pa, h.pb))) : null;
    const gap = !B.length ? Infinity : depth != null ? -depth : near.gap; // negative: an overlap this deep (mm)
    const ok = fitHolds({ lo, hi, allowed, depth, gap });
    if (!groups.has(key)) groups.set(key, { x, lo, hi, allowed, results: [] });
    groups.get(key).results.push({
      ok,
      gap,
      ...(depth != null
        ? {
            depth,
            volume: hits.reduce((t, h) => t + h.volume, 0),
            // (JSCAD's measure: each under SEAM_SMALL, so in doubt, or of faces that don't close, so rough)
            doubt: hits.every((h) => h.seam),
            rough: hits.some((h) => h.rough),
          }
        : {}),
      id: x.a,
      at: near?.at || null,
    });
  }
  // The anchor nearest a point, if one is within 20 mm: where to look
  const nearest = (pt) => {
    if (!pt || !marks.length) return {};
    const m = marks
      .map((k) => ({ k, d: Math.hypot(k.at[0] - pt[0], k.at[1] - pt[1], k.at[2] - pt[2]) }))
      .sort((a, b) => a.d - b.d)[0];
    return m.d <= 20 ? { near: m.k.id, distance: Number(m.d.toFixed(2)) } : {};
  };
  for (const [key, { x, lo, hi, allowed, results }] of groups) {
    const worst = results.reduce((w, r) => (!r.ok && w.ok ? r : r.ok === w.ok && r.gap < w.gap ? r : w), results[0]);
    // Out of range only by overlaps JSCAD measured under SEAM_SMALL: in doubt, so a warning, as the overlap check has it
    const off = results.filter((r) => !r.ok),
      // (only where too deep: one too shallow to grip, as a negative max wants, is no less so for a doubt)
      doubted = off.length > 0 && off.every((r) => r.doubt && !(r.depth < -hi));
    const where = nearest(worst.at);
    f(
      worst.ok ? 'pass' : doubted ? 'warn' : 'fail',
      fitSays({ key, worst, results, off, lo, hi, allowed, doubted, where, advice: doubted ? seamAdvice() : '' }),
      fitCard((x.label || x.a).replace(/ \(.*\)$/, ''), worst, allowed),
      {
        code: 'fit',
        values: {
          ...(worst.depth != null ? { overlap: worst.volume, depth: worst.depth } : { gap: worst.gap }),
          min: lo,
          max: hi,
          inRange: results.filter((r) => r.ok).length,
          copies: results.length,
        },
        refs: {
          a: x.a,
          b: x.b,
          label: x.label,
          ...(s.pose ? { pose: s.pose } : {}),
          outOfRange: off.map((r) => r.id),
          ...(doubted ? { seam: 'small' } : {}),
          ...where,
        },
        ...(worst.at ? { at: worst.at } : {}), // (a point, where the gap is closest: the kit's one shape, issue #504)
      },
    );
  }
  // Engage fits: a part slid onto a shaft, a pin or a peg goes onto it, not just against its end. Along the axis of the
  // joint between them, each part's material near the axis (within radius, 10 mm) spans a stretch; how far the two
  // stretches overlap is how far one is on the other. An arm resting on a shaft's end touches it face to face, as a
  // seated one does, and nothing overlaps either way: only this tells them apart.
  function engageFit(x) {
    const ids = s.motion?.items.map((i) => i[0]) || [],
      a = top(x.a),
      b = top(x.b),
      label = x.note || `${x.a} onto ${x.b}`;
    const j = (s.motion?.joints || []).find((jt) => {
      const pair = [ids[jt.child], jt.parent < 0 ? null : ids[jt.parent]];
      return pair.includes(a) && pair.includes(b);
    });
    if (!j)
      return f(
        'fail',
        `${label}: no joint between ${a} and ${b} to measure along (engage measures along the joint that holds one on the other)`,
        null,
        { code: 'fit.engage', refs: { a: x.a, b: x.b } },
      );
    const worlds = placeItems(s.motion, s.jointValues),
      P = mul(j.parent < 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : worlds[j.parent], j.a);
    const O = [P[3], P[7], P[11]],
      Z = [P[2], P[6], P[10]],
      r = x.radius != null ? x.num(x.radius) : 10,
      need = x.num(x.engage);
    const span = (parts) => {
      let lo = Infinity,
        hi = -Infinity;
      for (const p of parts)
        for (const t of p.triangles)
          for (const v of t) {
            const d = [v[0] - O[0], v[1] - O[1], v[2] - O[2]],
              along = d[0] * Z[0] + d[1] * Z[1] + d[2] * Z[2];
            if (Math.hypot(d[0] - along * Z[0], d[1] - along * Z[1], d[2] - along * Z[2]) <= r) {
              lo = Math.min(lo, along);
              hi = Math.max(hi, along);
            }
          }
      return [lo, hi];
    };
    const [la, ha] = span(pickIn(x.a, x)),
      [lb, hb] = span(pickIn(x.b, x)),
      on = Math.max(0, Math.min(ha, hb) - Math.max(la, lb));
    const ok = on >= need - 1e-3; // (flush is on: a hair under, in the floating point, is not short)
    f(
      ok ? 'pass' : 'fail',
      `${label}: ${on > 1e-3 ? `${mm(on)} mm on` : `not on at all (${Math.max(la, lb) - Math.min(ha, hb) < 1e-3 ? 'end to end' : 'apart'})`} along their joint${ok ? '' : `, where it should go ${mm(need)} mm on: its anchor is on the wrong face, or the shaft too short`}`,
      ok ? null : `${a}: not on ${b}`,
      { code: 'fit.engage', values: { engaged: on, need }, refs: { a: x.a, b: x.b, joint: j.id } },
    );
  }

  // A mesh's faces: the centre distance is said across the axes, so a gear anchored at the wrong height (the wrong face,
  // a missing spacer, the wrong step of a compound gear) would mesh with nothing and still pass (meshFaces, below).
  // Spur, internal and rack meshes; worms, bevels and planetaries are placed by their own checks.
  function faceOverlap(g) {
    const ids = s.motion.items.map((i) => i[0]),
      worlds = placeItems(s.motion, s.jointValues);
    const gear = (x) => {
      const W = worlds[x.item];
      return {
        ...x,
        triangles: s.parts.filter((p) => named(p, ids[x.item])).flatMap((p) => p.triangles),
        frame: { O: [W[3], W[7], W[11]], X: [W[0], W[4], W[8]], Y: [W[1], W[5], W[9]], Z: [W[2], W[6], W[10]] },
      };
    };
    const A = gear(g.faces.a),
      r = meshFaces({ module: g.faces.module, a: A, b: gear(g.faces.b), along: A.frame }),
      [a, b] = [g.faces.a, g.faces.b].map((x) => ids[x.item]),
      label = g.with === a && g.joint === b ? `${a} and ${b}` : `${g.with} and ${g.joint} (${a} and ${b})`,
      extra = {
        code: 'mesh.face',
        at: g.between[0],
        between: g.between,
        refs: { joints: [g.with, g.joint], items: [a, b] },
      };
    if (!r.a || !r.b) {
      const lost = r.a ? b : a;
      return f(
        'warn',
        `${label}: no teeth found on ${lost}'s ${g.faces.b.tipLine != null && lost === b ? 'tip line' : 'tip circle'} as the mesh describes it, so how far the faces overlap is unchecked: draw it with the module, teeth and shift its mesh gives`,
        `${g.joint}: face`,
        extra,
      );
    }
    f(
      r.level,
      `${label}: faces overlap ${mm(r.overlap)} of ${mm(r.narrower)} mm${r.level === 'pass' ? '' : ` (${Math.round(r.share * 100)} % of the narrower face; ${a}'s teeth from ${mm(r.a[0])} to ${mm(r.a[1])} mm along ${g.with}'s axis, ${b}'s from ${mm(r.b[0])} to ${mm(r.b[1])}): ${r.level === 'fail' ? 'too little of the teeth meet to drive' : 'the shared part of the faces carries all the load'}, so move one along its axis (its anchor's height, a spacer) until the faces line up`}`,
      r.level === 'pass' ? null : `${g.joint}: face`,
      { ...extra, values: { overlap: r.overlap, narrower: r.narrower } },
    );
  }

  // Pin fits: the pins a fit names, their holes found in the parts and held to the pins' models (lib/pins.mjs)
  function pinFit(x) {
    try {
      pinning.pinFit(x, s, f);
    } catch (e) {
      f('fail', `${x.note || `${x.a} to ${x.b}`}: ${e.message}`, null, {
        code: 'fit.pin',
        refs: { a: x.a, b: x.b, pin: x.fastener },
      });
    }
  }
  // Magnet fits: the magnets a fit names, their pockets found in the parts and held to the magnet's seat (lib/magnets.mjs)
  function magnetFit(x) {
    try {
      pinning.magnetFit(x, s, f);
    } catch (e) {
      f('fail', `${x.note || `${x.a} to ${x.b}`}: ${e.message}`, null, {
        code: 'fit.magnet',
        refs: { a: x.a, b: x.b, magnet: x.fastener },
      });
    }
  }
  // Holes fits: each mounting hole's screw path, clear into a hole, with material round it
  function holesFit(x) {
    const A = pick(x.a),
      B = pick(x.b),
      label = x.label || `${x.a} into ${x.b}`;
    const board = A.length && s.objects.find((o) => o.id === A[0].leaf)?.built;
    if (!board?.circuit)
      return f('fail', `${label}: ${x.a} isn't a circuit board, so it has no mounting holes to follow`);
    if (!B.length) return f('fail', `${label}: no such ${x.b}`);
    const holes = board.circuit.filter((e) => e.type === 'pcb_hole' && !e.pcb_component_id);
    if (!holes.length) return f('fail', `${label}: ${x.a} has no mounting holes`);
    const depth = x.num(x.depth),
      down = x.direction === 'up' ? 1 : -1,
      faces = B.flatMap((p) => p.triangles);
    const base = down < 0 ? 0 : (board.values.thickness ?? 0),
      at = (h, dx, dy, t) => jscad.maths.vec3.transform([0, 0, 0], [h.x + dx, h.y + dy, base + down * t], A[0].m);
    const steps = 8,
      misses = [];
    for (const h of holes) {
      const ring = x.ring != null ? x.num(x.ring) : h.hole_diameter,
        where = `hole at ${mm(h.x)}, ${mm(h.y)} mm`;
      const blocked = Array.from({ length: steps }, (_, i) => (depth * (i + 0.5)) / steps).find((t) =>
        inside(faces, at(h, 0, 0, t)),
      );
      if (blocked != null) {
        misses.push(`${where}: solid ${mm(blocked)} mm along the screw's path`);
        continue;
      }
      const round = Array.from({ length: steps }, (_, i) => (2 * Math.PI * i) / steps).filter(
        (a) => !inside(faces, at(h, ring * Math.cos(a), ring * Math.sin(a), depth / 2)),
      );
      if (round.length)
        misses.push(`${where}: no material ${mm(ring)} mm from the screw on ${round.length} of ${steps} sides`);
    }
    f(
      misses.length ? 'fail' : 'pass',
      misses.length
        ? `${label}: ${misses.join('; ')}`
        : `${label}: ${holes.length} of ${holes.length} holes clear for ${mm(depth)} mm, with material around each`,
      `${label}: ${misses.length ? `${misses.length} of ${holes.length} miss` : `${holes.length} of ${holes.length} line up`}`,
      { code: 'fit.holes', values: { holes: holes.length, missed: misses.length }, refs: { a: x.a, b: x.b, misses } },
    );
  }
  // Joints: every value in its range (a ball's tip within its cone), and every loop closed
  progress?.({ stage: 'check', what: 'the joints' });
  if (s.motion?.joints.length) {
    const outside = [];
    for (const j of s.motion.joints) {
      const v = s.jointValues[j.id];
      j.dofs.forEach(([lo, hi], i) => {
        if (v[i] < lo - 1e-9 || v[i] > hi + 1e-9) outside.push(`${j.id} ${mm(v[i])} (${mm(lo)} to ${mm(hi)})`);
      });
      if (j.cone != null) {
        const tip = Math.acos(Math.min(1, jointMatrix(j, v)[10])) / (Math.PI / 180);
        if (tip > j.cone + 1e-9) outside.push(`${j.id} tips ${mm(tip)}° (cone ${mm(j.cone)}°)`);
      }
    }
    if (outside.length)
      f('fail', `joints out of range: ${outside.join(', ')}`, `${outside.length} joints out of range`, {
        code: 'joint.range',
        refs: { joints: outside },
      });
    for (const l of loopGaps(s))
      f(
        l.ok ? 'pass' : 'fail',
        `${l.label}: ${l.ok ? 'closed' : 'apart'} (${mm(l.gap)} mm, axes ${mm(l.angle)}° apart)`,
        `${l.label}: ${l.ok ? 'closed' : 'apart'}`,
        { code: 'loop', values: { gap: l.gap, angle: l.angle }, refs: { label: l.label } },
      );
    // Held by something: in a mechanism, every part but the first either turns or slides on a joint, or is fastened,
    // through a chain of fits with "fastens", to the first. A part only placed somewhere stays there in the model and
    // nowhere else: a ring gear resting on its case turns with the planets; a pawl resting on its post walks off it.
    if (s.motion.joints.some(jointMoves)) {
      const ids = s.motion.items.map((x) => x[0]);
      // (a beam placed by its ends is the frame, held where it is drawn: what is screwed to it is held by it)
      const held = new Set([
          ids[0],
          ...s.motion.joints.filter((j) => !j.at).map((j) => ids[j.child]),
          ...s.items.filter((it) => it.beam && it.from != null).map((it) => it.id),
        ]),
        links = s.fits.filter((x) => x.fastens).map((x) => [top(x.a), top(x.b)]);
      // (a fitting at a beam's end, an end cap pressed into it or a foot screwed into its bore, is held by that beam)
      for (const it of s.a.items || []) {
        const m = typeof it.at === 'string' && (it.fitting || it.bought) ? /^([\w-]+)\.[ab]$/.exec(it.at.trim()) : null;
        if (m && s.items.some((x) => x.id === m[1] && x.beam)) links.push([it.id, m[1]]);
      }
      for (let grew = true; grew;) {
        grew = false;
        for (const [a, b] of links) {
          if (held.has(a) && !held.has(b)) {
            held.add(b);
            grew = true;
          }
          if (held.has(b) && !held.has(a)) {
            held.add(a);
            grew = true;
          }
        }
      }
      const placed = new Set(s.objects.filter((o) => !o.unplaced && o.role !== 'reference').map((o) => top(o.id)));
      const loose = ids.filter((id) => !held.has(id) && placed.has(id));
      if (loose.length)
        f(
          'warn',
          `${loose.join(', ')} ${loose.length > 1 ? 'are' : 'is'} placed, but nothing holds ${loose.length > 1 ? 'them' : 'it'}: give ${loose.length > 1 ? 'each' : 'it'} a joint, or fasten it to what it sits on (pins, screws, a press) and say so with a fit that "fastens"`,
          `${loose.length} loose`,
          { code: 'assembly.loose', refs: { items: loose } },
        );
      else
        f('pass', `every part turns or slides on a joint, or is fastened to the ${ids[0]}`, null, {
          code: 'assembly.held',
        });
      // A fit that fastens holds two items as one, but only a joint or an anchor moves them: one fastened to a part a
      // joint moves, and placed where it stands, stays behind in every pose and is left out of what that joint carries
      // (one also fastened to what stays, as a servo to its stand with its arm fastened to the horn, is held there)
      const moving = s.motion.joints.filter((j) => !j.at && jointMoves(j)),
        across = (a, b) =>
          moving.find((jj) => beyond(s.motion, jj, ids.indexOf(a)) !== beyond(s.motion, jj, ids.indexOf(b)));
      const still = new Set([
          ids[0],
          ...s.motion.joints.filter((j) => !j.at).map((j) => ids[j.child]),
          ...s.items.filter((it) => it.beam && it.from != null).map((it) => it.id),
        ]),
        same = links.filter(([a, b]) => ids.includes(a) && ids.includes(b) && !across(a, b));
      for (let grew = true; grew;) {
        grew = false;
        for (const [a, b] of same) {
          if (still.has(a) && !still.has(b)) {
            still.add(b);
            grew = true;
          }
          if (still.has(b) && !still.has(a)) {
            still.add(a);
            grew = true;
          }
        }
      }
      for (const x of s.fits.filter((q) => q.fastens)) {
        const [a, b] = [top(x.a), top(x.b)],
          ia = ids.indexOf(a),
          ib = ids.indexOf(b);
        if (ia < 0 || ib < 0) continue;
        const j = across(a, b);
        if (!j || (still.has(a) && still.has(b))) continue;
        const [mover, left] = beyond(s.motion, j, ia) ? [a, b] : [b, a];
        f(
          'warn',
          `${left} is fastened to ${mover} (a fit that fastens), but only ${mover} moves on ${j.id}: ${left} is placed where it stands, so it stays there in every pose and its mass is left out of what ${j.id} carries (joint.moment). Place ${left} on ${mover} by an anchor or an address ("at": "${mover}.<anchor>")`,
          `${left}: left behind by ${j.id}`,
          { code: 'assembly.fastened', refs: { items: [left, mover], joint: j.id } },
        );
      }
    }
    // Gears: each mesh's centre distance and contact ratio, said between the two axes (the rest by --sweep)
    for (const g of s.motion.meshes || []) {
      f('info', g.planetary ? g.text : `${g.with} drives ${g.joint}: ${g.text}`, null, {
        code: 'mesh.ratio',
        refs: { joints: [g.with, g.joint] },
      });
      if (g.faces) faceOverlap(g);
      for (const x of g.findings) {
        const between = x.between || g.between,
          mid = between[0].map((v, k) => (v + between[1][k]) / 2);
        f(
          x.level,
          g.planetary ? x.text : `${g.with} and ${g.joint}: ${x.text}`,
          x.level === 'pass' || x.level === 'info' ? null : `${g.joint}: ${x.code.split('.')[1]}`,
          {
            code: x.code,
            at: mid,
            between,
            ...(x.values ? { values: x.values } : {}),
            refs: { joints: [g.with, g.joint] },
          },
        );
      }
    }
  }
  progress?.({ stage: 'check', what: 'the screws and what they hold' });
  if (s.a.fasten?.length && fastening) fastening.fastenChecks(s, f, { placeItems });
  // A holes fit and a fit that fastens the same two items: one fasten says both, and knows the screw
  if (fastening)
    for (const g of fastening.fastenFromFits(s)) {
      f(
        'info',
        `${g.label} and the fit that fastens ${g.pair[0]} to ${g.pair[1]} are one screwed joint: a fasten says both and knows the screw (its holes, length, thread engaged, the seat under its head and the key that turns it). In place of the two, add to "fasten": ${JSON.stringify(g.fasten)}${g.screw ? '' : ' (with the screw it takes: no thread was found in the fits or the holes)'}, or run cad add fasten ${s.project}/${s.name} --from-fits`,
        null,
        { code: 'fasten.suggest', refs: { fits: [g.holes, g.fastens], items: g.pair, paste: g.fasten } },
      );
    }
  boughtFindings(s, f);
  beamFindings(s, f);
  fittingFindings(s, f);
  panelFindings(s, f);
  serviceFindings(s, f);
  // (a belt's carriage pushed at its acceleration: a load on its joint, handed to the checks that read it. Nothing is
  // written on the assembly, so these checks give the same findings in any order, #471)
  const belts = beltLoads(s, { placeItems, jointValues, mul });
  guideFindings(s, f, belts);
  if (s.generated) {
    const m = s.generated,
      [what, ...more] = frameText(m);
    f('info', `generated: ${what}; ${more.map((x) => x.trim()).join('; ')}`, null, {
      code: 'frame.generated',
      values: {
        inside: m.inside,
        outside: m.outside,
        envelope: m.envelope?.size ?? null,
        lengths: m.lengths.map(({ length, count }) => ({ length, count })),
      },
      refs: { kind: m.kind, profile: m.profile, join: m.join.kind, arrangement: m.arrangement, by: m.by },
    });
  }
  joinChecks(s, f);
  slotNutChecks(s, f);
  frameSquareChecks(s, f);
  frameHeatChecks(s, f);
  massFinding(s, f);
  progress?.({ stage: 'check', what: 'the running gear and wiring' });
  runningChecks(s, f, { axisOf, placeItems, jointValues, mul });
  if (s.wires?.length) wireChecks(s, f, { placeItems, jointValues, mul });
  progress?.({ stage: 'check', what: 'the motors and their mounts (finite elements)' });
  motorChecks(s, f, { placeItems, jointValues, mul }, undefined, belts);
  powerChecks(s, f);
  progress?.({ stage: 'check', what: 'the loads on the parts (finite elements)' });
  const worked = loadChecks(s, f, { placeItems, jointValues, mul });
  // (join.drop after the frame's checks: a beam's drop is taken from the frame's own solve where it has one)
  progress?.({ stage: 'check', what: 'the frame' });
  const solved = frameChecks(s, f, { placeItems, jointValues, mul });
  // (each rail guide's error budget after the frame's checks: its beam's sag is the frame's own where it is solved)
  guideBudgetFindings(s, f, solved);
  joinDropChecks(s, f, solved);
  // (each printed foot judged at the load the frame's solve puts on it, #378)
  footFindings(s, f, solved);
  sizeChecks(s, f, { placeItems, jointValues, mul });
  gripChecks(s, f, { accel: plannedAccel(s).accel });
  let gaitPoses = 0;
  gaitChecks(s, f, {
    jointValues,
    sweepOne: (v) => {
      progress?.({ stage: 'gait', done: ++gaitPoses });
      return clashesOf(s.at(v), named);
    },
    seamAdvice,
  });
  taskChecks(s, f, {
    deflection: worked?.deflection ?? null,
    stretch: belts.stretch,
    guideSag: solved?.guideSag ?? null,
  });
  progress?.({ stage: 'check', what: 'the order of assembly' });
  orderChecks(s, f, { frame: frameBuild });
  // Plates print everything: no references
  if (s.a.kind === 'plate') {
    const refs = s.objects.filter((o) => o.role === 'reference' && !o.unplaced); // an unplaced item only lends its numbers
    if (refs.length)
      f('fail', `a plate can't print references: ${refs.map((o) => o.id).join(', ')}`, null, {
        code: 'plate.reference',
        refs: { items: refs.map((o) => o.id) },
      });
  }
  // Rules that are only estimates, anywhere in the assembly or its components, and seats drawn to an estimated fit
  // (said the same way by an object's own check: estimates.mjs estimatesFinding)
  const est = estimatesFinding(
    s.objects.map((o) => o.built),
    {
      ref: `${s.project}/${s.name}`,
      seen: s.seen,
      kindOf: (n) => {
        const [u, k] = n.split('.');
        return loadRuleSet(ruleSetOf(u, s.project)).rules[k]?.kind;
      },
      assembly: true,
    },
  );
  if (est) f(est.level, est.text, est.short, { code: est.code, refs: est.refs });
  saveOverlaps();
  return out;
}

/**
 * Each loop at the assembly's pose: how far apart its two anchors are (mm), and their axes (degrees, either way
 * round)
 */
export function loopGaps(s) {
  const worlds = placeItems(s.motion, s.jointValues),
    I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  return s.motion.loops.map((l) => {
    const A = mul(l.a.item < 0 ? I : worlds[l.a.item], l.a.frame),
      B = mul(l.b.item < 0 ? I : worlds[l.b.item], l.b.frame);
    const gap = Math.hypot(A[3] - B[3], A[7] - B[7], A[11] - B[11]),
      aligned = Math.abs(A[2] * B[2] + A[6] * B[6] + A[10] * B[10]);
    const angle = Math.acos(Math.min(1, aligned)) / (Math.PI / 180);
    return { label: l.label, gap, angle, ok: gap <= l.tolerance && angle <= 0.05 };
  });
}

// Pairs of parts that overlap, as checkAssembly finds them (a press fit no deeper than its fit allows, and a pair whose
// fit says "overlap": "allowed", left out): [[a, b, mm³, seam]], seam as measureOverlap's (false, or 'small': JSCAD's
// measure, in doubt)
function clashesOf(s, named) {
  const allowance = allowanceOf(s, named);
  const boxes = s.parts.map((p) => bounds(p.triangles)),
    out = [];
  for (let i = 0; i < s.parts.length; i++)
    for (let j = i + 1; j < s.parts.length; j++) {
      const pa = s.parts[i],
        pb = s.parts[j],
        A = boxes[i],
        B = boxes[j];
      if (pa.leaf === pb.leaf || ![0, 1, 2].every((k) => A.lo[k] <= B.hi[k] + 1e-6 && B.lo[k] <= A.hi[k] + 1e-6))
        continue;
      const o = overlapBeyond(pa, pb, allowance(pa, pb));
      if (o) out.push([pa.name, pb.name, o.volume, o.seam]);
    }
  return out;
}

// sweep(s, { joint, steps }) -> findings: each free joint (or the one named) moved through its range, the others held
// at the assembly's pose, looking for parts that collide and loops that come apart on the way
/**
 * Each free joint (or the one named) moved through its range, the others held where the assembly has them: a finding
 * for each, saying whether parts collide or a loop comes apart on the way.
 * @param {any} s the assembly, read
 * @param {{ joint?: string, steps?: number, progress?: (e: { stage: string, joint: string, step: number, steps: number }) => void }} [options]
 *   joint: the one to move (all, when not given); steps: how many steps across each range (24); progress: told each
 *   step, for a progress line
 * @returns {import('../finding-type.mjs').Finding[]}
 */
export function sweep(s, { joint, steps = 24, progress } = {}) {
  const out = [],
    f = (level, text, card, extra) => out.push({ level, text, ...(card && { card }), ...extra });
  const free = s.motion.joints.filter((j) => !j.follow && j.dofs.length && (!joint || j.id === joint));
  if (joint && !free.length)
    throw new Error(
      `no joint "${joint}" to sweep (${
        s.motion.joints
          .filter((j) => !j.follow && j.dofs.length)
          .map((j) => j.id)
          .join(', ') || 'none'
      })`,
    );
  const base = s.jointValues;
  for (const j of free)
    j.dofs.forEach(([lo, hi], d) => {
      const type = jointType(j.type),
        suffix = type.dofs[d] === 'angle' ? '°' : ' mm',
        name = `${j.id}${j.dofs.length > 1 ? ` ${type.axes?.[d] ?? type.dofs[d]}` : ''}`;
      const bad = []; // [value, what, sure]
      // a door with its latch shut: also tried just off shut, finer than a step, so a hit within the first degree is seen
      const held = (s.panels ?? []).find((p) => p.latch && p.joint === j.id && type.dofs[d] === 'angle'),
        probe = held ? Math.min(PANEL_CHECK.latch_probe.value, (hi - lo) / steps) : 0;
      const values = [...Array(steps + 1).keys()].map((i) => lo + ((hi - lo) * i) / steps);
      if (probe > 0 && probe < (hi - lo) / steps) values.splice(1, 0, lo + probe);
      for (const [i, v] of values.entries()) {
        const set = { ...base, [j.id]: base[j.id].map((x, k) => (k === d ? v : x)) };
        const t = s.at(
          Object.fromEntries(Object.entries(set).filter(([id]) => !s.motion.joints.find((x) => x.id === id).follow)),
        );
        const clashes = clashesOf(t, isNamed),
          gaps = loopGaps(t).filter((l) => !l.ok);
        const what = [
          ...clashes.map(([a, b, , seam]) => `${a} ${seam ? 'may hit' : 'hits'} ${b}`),
          ...gaps.map((l) => `${l.label} apart by ${mm2(l.gap)} mm`),
        ];
        // (sure: more than JSCAD's small measures, which are in doubt: a sweep with only those warns, as the overlap
        // check does of the same pair standing still)
        if (what.length) bad.push([v, what, gaps.length > 0 || clashes.some((c) => !c[3])]);
        progress?.({ stage: 'sweep', joint: j.id, step: Math.min(i, steps), steps });
      }
      const ranges = []; // runs of steps in a row that collide
      for (const [v, what, sure] of bad) {
        const r = ranges[ranges.length - 1];
        if (r && Math.abs(v - r.to - (hi - lo) / steps) < 1e-9) {
          r.to = v;
          r.what = [...new Set([...r.what, ...what])];
          r.sure ||= sure;
        } else ranges.push({ from: v, to: v, what, sure });
      }
      const sure = ranges.some((r) => r.sure),
        doubt = bad.some(([, what]) => what.some((w) => w.includes(' may hit ')))
          ? `. "May hit": under ${SEAM_SMALL} mm³, measured by JSCAD, which can read the seams its unions and cuts leave as that much overlap. ${seamAdvice()}`
          : '';
      const span = `${mm2(lo)} to ${mm2(hi)}${suffix}`,
        note = held ? ` (${held.latch} shut over ${held.id}: also tried ${mm2(probe)}${suffix} off shut)` : '';
      if (!ranges.length)
        f('pass', `sweep ${name}, ${span} in ${steps} steps${note}: nothing collides`, `${name}: clear ${span}`, {
          code: 'sweep',
          values: { from: lo, to: hi, steps, ...(held ? { probe } : {}) },
          refs: { joint: name, collisions: [], ...(held ? { latch: held.latch } : {}) },
        });
      else
        f(
          sure ? 'fail' : 'warn',
          `sweep ${name}, ${span} in ${steps} steps${note}: ${ranges.map((r) => `${r.from === r.to ? `at ${mm2(r.from)}` : `${mm2(r.from)} to ${mm2(r.to)}`}${suffix.trim()}: ${r.what.slice(0, 3).join('; ')}${r.what.length > 3 ? `; and ${r.what.length - 3} more` : ''}`).join(' | ')}${doubt}`,
          `${name}: ${sure ? 'collides' : 'may collide'} ${ranges.map((r) => (r.from === r.to ? mm2(r.from) : `${mm2(r.from)}-${mm2(r.to)}`)).join(', ')}${suffix.trim()}`,
          {
            code: 'sweep',
            values: { from: lo, to: hi, steps, ...(held ? { probe } : {}) },
            refs: {
              joint: name,
              ...(held ? { latch: held.latch } : {}),
              collisions: ranges.map((r) => ({ from: r.from, to: r.to, what: r.what })),
            },
          },
        );
    });
  saveOverlaps();
  return out;
}

// shapes(parts) -> { shapes: [{ part, polygons, triangles }], place: [[shape index, 12 numbers], …] }
// Each distinct shape once, then where each copy goes: a 3 × 4 transform by rows (x' = a·x + b·y + c·z + d, …).
export function shapes(parts) {
  const index = new Map(),
    list = [],
    place = [];
  for (const p of parts) {
    if (!index.has(p.shape)) {
      index.set(p.shape, list.length);
      list.push({ part: p, polygons: p.local, triangles: p.localTriangles });
    }
    const m = p.m,
      r = (x) => Number(x.toFixed(6)); // JSCAD's mat4 is column-major
    place.push([
      index.get(p.shape),
      ...[m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]].map(r),
    ]);
  }
  return { shapes: list, place };
}

/**
 * A joint's fields a link carries beyond the ones every joint has (@rulecad/model-link's joint: label, follow, path,
 * cone, step), each copied by motionData where it is given (set, unless given says), through copy where its numbers
 * are rounded. The fields cad keeps to itself (at, brake, slide: how a motor drives it) stay out of the link.
 * test/items.test.mjs holds this table to model-link's.
 * @type {Record<string, { given?: (x: any) => boolean, copy?: (x: any, round: (n: number) => number) => any }>}
 */
const LINK_JOINT = {
  label: {},
  follow: {},
  path: { copy: (path, r) => path.map((p) => p.map(r)) },
  cone: { given: (x) => x != null },
  step: {},
};

// An assembly's joints, for the page's sliders: each part moves with its item (motion in @rulecad/model-link).
// Without joints there is nothing to move, so no motion, unless `poses` is set: an assembly whose poses only redraw
// parts (a tray folded by its own variable, no hinge) still needs the motion's poses for the page's pose buttons and
// its swap of shapes (links.mjs assemblyModel), with no joints and every item where the assembly put it (#652)
/**
 * @param {any} s a built assembly (buildAssembly)
 * @param {{ poses?: boolean }} [options] poses: give the motion even without joints (for the poses' shapes)
 * @returns {{ motion?: any }}
 */
export function motionData(s, { poses = false } = {}) {
  const mo = s.motion;
  if (!mo.joints.length && !poses) return {};
  const r = (x) => Number(x.toFixed(6)),
    names = mo.items.map((x) => x[0]);
  const named = (p, n) => p.name === n || p.leaf === n || p.item === n || p.name.startsWith(`${n}.`),
    allow = [];
  const loose = s.fits.filter((x) => x.overlap === 'allowed' || (x.min != null && x.num(x.min) < 0));
  s.parts.forEach((pa, i) =>
    s.parts.forEach((pb, j) => {
      if (
        j > i &&
        pa.item !== pb.item &&
        (threaded(pa, pb) ||
          loose.some((x) => (named(pa, x.a) && named(pb, x.b)) || (named(pa, x.b) && named(pb, x.a))))
      )
        allow.push([i, j]);
    }),
  );
  return {
    motion: {
      items: mo.items.map(([n, ...m]) => [n, ...m.map(r)]),
      joints: mo.joints.map(({ id, type, parent, child, a, b, dofs, ...more }) => ({
        id,
        type,
        parent,
        child,
        a: a.map(r),
        b: b.map(r),
        dofs: dofs.map((d) => d.map(r)),
        ...Object.fromEntries(
          Object.entries(LINK_JOINT)
            .filter(([k, f]) => (f.given ?? Boolean)(more[k]))
            .map(([k, f]) => [k, f.copy ? f.copy(more[k], r) : more[k]]),
        ),
      })),
      poses: mo.poses,
      ...(s.pose ? { pose: s.pose } : {}),
      part: s.parts.map((p) => names.indexOf(p.moves ?? p.item)), // (a screw moves with the item it sits in)
      ...(allow.length ? { allow } : {}),
      ...(s.gait ? { sequence: gaitSequence(s) ?? undefined } : {}),
    },
  };
}

// ---------- links ----------
// The rules sheet a link carries, for the page's Rules panel: a row for each of an object's own values, then each rule
// they use, as [group, name, value, unit, rule, expr, kind, source, checked] (group: the object, or the rule's set).
// A rule set marked "private" stays out, and --no-rules leaves the sheet out altogether.
