// Designs: projects/<project>/objects/<object>.js (the shape) and <object>.json (its variables and metadata).
// The .js exports main(v), where v holds the resolved variables (v.stem_arm) and rule sets (v.x1c.line). It
// should hold no measurements of its own: lint() flags number literals other than 0, 1 and 2.
// main() returns a shape, or named parts ({ cap, pillar }) described in the .json's "parts":
//   { "pillar": { "role": "support", "label": "Breakaway pillar" } }   role: part (default) or support (printed, then
//   removed). Checks and print files use every part; the mirror shows only real parts.
//   "filament": "legend" prints the part in another of the project's filaments (project.json "filaments"); "mirror":
//   false leaves it off the on-screen copy (fine detail); "optional": true lets main() leave it out (a keycap with no legend).
// Variants: named sets of inputs in the .json ("variants": { "oem-r3": { "profile": "oem", "row": "R3" } }), built as
// keyboard/keycap:oem-r3. Versions are the design over time; variants are alternatives that exist side by side.
// Layouts: a "type": "layout" variable picks a file in the project's layouts/; the design gets every layout it can pick
// as v.layouts[name] = { …the file, keys (each key's centre and properties), width, depth } (lib/layout.mjs).
// Boards: "engine": "pcb" in the .json makes main(v) return a tscircuit board ({ board, matrix, clone }, built with v.pcb, as
// @rulecad/pcb describes); the build then carries its Circuit JSON (circuit) and matrix, and one part: the bare board
// (its copper is in the 2D views). A board design runs in the sandbox as any design does, with the board engine there:
// it hands back its circuit as data, and the tool makes the board's solid from it (boardBuild).
// Builds are cached in .cache/builds/, by everything they're made from (CAD_NO_CACHE=1 to skip), and a lamina's slow
// stages apart in .cache/stages/<design>/, a folder for each design (see stageStore).
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { spawnSync } from '#child-process';
import { env } from './env.mjs';
import { CadError, located, lineOf, near } from './errors.mjs';
import { host, readJson, kitFile, resolveFrom, lookupPaths, writesInMemory } from './host.mjs';
import { named, faces, fromFaces, polygons, unpack, watch } from './parts.mjs';
import { packMeshes, unpackMeshes, littleEndian } from './packed.mjs';
import jscad from '@jscad/modeling';
import { utf8Length } from './bytes.mjs'; // (the one JSCAD the designs run here import too, and the one a page's bundle holds)
import { sandboxed, canSandbox, designLimits, linkedDesign, projectLinkOut } from '#sandbox'; // (none in a browser: lib/web/no-sandbox.mjs)
import { roomFor, STAGES_HELD, ROUTES_HELD, stageFile, ROUTE_KEY } from './kept.mjs';
import { ownCacheFile, writeCacheFile, readCacheJson, readCacheText } from './cache-file.mjs';
import { Worker } from '#worker-threads';
export { polygons };
import fs from '#fs';
import path from '#path';
import { pathToFileURL, fileURLToPath } from '#url';
import crypto from '#crypto';
import { resolve, loadRuleSet, noRuleSet } from './rules.mjs';
import {
  wsRoot,
  config,
  paths,
  printerOf,
  ruleSetOf,
  RULE_DIRS,
  readOwnText,
  noLinksOut,
  designProject,
  routeCache,
  workspace,
  withWorkspace,
} from './workspace.mjs';
import { readLayout, hasLayout, keys, width, depth } from './layout.mjs';
import { optimisation, forDesign, ownResults } from './optimise.mjs';
import * as shapes from '@rulecad/shapes';
import { designShapes } from './designshapes.mjs';
import * as flexures from '@rulecad/flexures';
import * as gears from '@rulecad/gears';
import * as motors from '@rulecad/motors';
import { designFrames } from './frames.mjs';
import { framesContext } from './frames-context.mjs';
import { resolve as resolveWith } from '@rulecad/variables';
import { engineId, packageVersion, materialise, files as filesOf, inRelease } from './versions.mjs';
import { importsIn, projectDigest, designCode } from './design-reads.mjs';
import { readMaterial, MATERIAL_SETS } from '@rulecad/fixings/internal';
import { satisfies } from '@rulecad/versions';
import { plainName, variantName, isObjectRefName, isWorkspacePath } from './names.mjs';
import { programLimit } from './programs.mjs';
import { KIT_ALLOWED } from './sandbox-allowed.mjs';

// A kept build's key takes what cad writes in a project itself (the assembly and plate files directly in its
// assemblies/ folder), which the sandbox never lets a design import, by name alone: so a plate packed again or an
// assembly edited does not build every part again (a new one, or one taken away, does). (Nor can a design have a
// package it imports read one for it: the packages' WASM is loaded before it runs, issue #779.)
const OWN_WRITES = { ownWrites: true };

// "keyboard/keycap", "keyboard/keycap:oem-r3" (a variant) or a path to the .js or .json
//   -> { project, name, js, json, dir, variant }; options.workspace: the workspace to find it in, else the one the call
//   runs in
export function locate(ref, { workspace: w } = {}) {
  return withWorkspace(w, () => locateHere(ref));
}
function locateHere(ref) {
  // (a Windows path opens with its drive, C:\work\...: that colon is the path's own, and only one after it names a
  // variant. The path was read as a design "C" before)
  const [, drive, rest] = /^([a-z]:(?=[\\/]))?([^]*)$/i.exec(String(ref)),
    [plain, variant] = rest.split(':');
  ref = `${drive ?? ''}${plain}`;
  let base = ref.replace(/\.(js|json)$/, '');
  // (a path is written with / on Windows too)
  if (!(base.includes(path.sep) || base.includes('/')) || !host.exists(`${base}.json`)) {
    const [project, name, more] = ref.split('/'),
      twoParts = () => new Error(`name a design as <project>/<object>, e.g. keyboard/keycap (got "${ref}")`);
    if (!project || !name) throw twoParts();
    base = path.join(paths.project(project), 'objects', plainName(name, 'object name'));
    // (a third part, home/a/b, is refused too: it was dropped without a word, and home/a read in its place)
    if (more !== undefined) throw twoParts();
  }
  return designAt(base, variant);
}
// (a design named by its path is held to where a design file belongs, before anything of it is read: one directly in
// projects/<name>/, deeper in a project, at the top of the workspace or in another workspace is refused, issue #792.
// A design in its place is then known by its name, so every later step reads one path for it.)
const designAt = (base, variant) => {
  variantName(variant); // (refused where it could name another folder, before anything is built or written)
  if (!host.exists(`${base}.json`) || !host.exists(`${base}.js`)) {
    // (a design in the same folder a letter or two from the name asked for: the name mistyped, issue #526)
    const there = host.list(path.dirname(base)),
      names = there
        .filter((f) => f.endsWith('.json') && there.includes(`${f.slice(0, -5)}.js`))
        .map((f) => f.slice(0, -5)),
      guess = near(path.basename(base), names);
    throw new CadError(
      'design.missing',
      `no design at ${path.relative(wsRoot(), base)}.{js,json}${guess ? `: did you mean "${guess}"?` : ''}`,
    );
  }
  const { project, name } = designProject(`${base}.js`, { releases: false }),
    dir = path.join(paths.projects, project);
  base = path.join(dir, 'objects', name);
  return {
    project,
    name,
    js: `${base}.js`,
    json: `${base}.json`,
    dir,
    ...(variant ? { variant } : {}),
  };
};
/**
 * A design named in a workspace's own file (an assembly's item, a project's "objects", a problem's): `name` is an
 * object of `project`, optionally with :<variant>, and only ever a plain name. Never a path, as locate() also takes
 * from the command line: "../../elsewhere/x" in a file would otherwise read a design outside the workspace.
 * @param {string} project @param {string} name @param {string} [where] the file and field it was read from
 */
export function locateIn(project, name, where) {
  const [plain, variant] = String(name).split(':');
  return designAt(path.join(paths.project(project), 'objects', plainName(plain, 'object name', where)), variant);
}

// ---------- objects that read each other ----------
// "uses": ["macropad/pcb"] reads another object's numbers as a rule set named after it (pcb.board_w in an
// expression, v.pcb.board_w in code): its variables, and what a board tells the parts around it (board_x, board_y,
// board_w, board_d, and for code board_holes, board_parts (where each part is) and board_outline, for a shaped board). The object is built (cached) first. "macropad/pcb@^0.2.0" also checks
// its version; "macropad/pcb@0.2.0" reads that release instead of the working copy.
/**
 * Whether a name in a design's uses is another object (project/name, with a slash) rather than a rule set.
 */
export const isObjectRef = (u) => String(u).includes('/');
// (each workspace's own: two open in one process may each build a design of the same name at once, even at one folder,
// as two workspaces in memory are at /rulecad-memory unless given another; issue #500)
const building = new WeakMap();
/**
 * The numbers of the objects a design uses ("macropad/pcb"), each built first if it must be, as rule sets named after
 * them: { sets, extra, files }.
 */
export async function objectSets(d, object, { trusted = false } = {}) {
  const refs = (object.uses || []).filter(isObjectRef),
    sets = {},
    extra = {},
    files = []; // the files of the objects it reads as they are now (not a release of theirs): their own and what they read
  // Its rule sets (the entries without a slash) become paths, rules/<name>.json: plain names only, said with the file they're in
  for (const u of object.uses || [])
    if (!isObjectRef(u)) plainName(u, 'rule set name', `${path.relative(wsRoot(), d.json)}, in its "uses"`);
  if (!refs.length) return { sets, extra, files };
  const self = `${d.project}/${d.name}`,
    w = workspace(),
    mine = building.get(w) ?? building.set(w, new Set()).get(w);
  mine.add(self);
  try {
    for (const u of refs) {
      // (from the object's file: a design reference, never a path that locate() would also take)
      if (!isObjectRefName(u))
        throw new Error(
          `${path.relative(wsRoot(), d.json)}: "${u}" in its "uses" is not a design reference. Name another object as <project>/<object>, both plain names (letters, digits, - and _), optionally with :<variant> and @<version>, as keyboard/keycap@^1.0.0`,
        );
      const [ref, want] = u.split('@'),
        exact = /^\d+\.\d+\.\d+$/.test(want || '');
      if (mine.has(ref))
        throw new Error(
          `${self} and ${ref} read each other's numbers: one of them has to give its numbers to the other, not both`,
        );
      // (read by a release: as that release has it, from its tag, where it isn't pinned to a release of its own)
      const base = d.tree && !exact ? inRelease(d, ...ref.split('/')) : locateIn(...ref.split('/')),
        b = await build(exact ? materialise(base, want) : base, {}, { trusted }),
        version = b.object.version;
      if (!exact) files.push(...filesOf(base, b.object, b));
      if (want && !exact && !satisfies(version, want))
        throw new Error(
          `${self} uses ${ref} ${want}, but ${ref} is ${version}: change the range, or the design to suit ${version}`,
        );
      const units = Object.fromEntries(Object.entries(b.object.variables || {}).map(([k, x]) => [k, x.unit]));
      const rules = {};
      for (const [k, v] of Object.entries(b.values))
        if (typeof v === 'number' && Number.isFinite(v)) {
          rules[k] = {
            value: v,
            ...(units[k] ? { unit: units[k] } : {}),
            rule: `${ref}'s ${k}`,
            kind: 'design',
            source: `${ref}@${version}`,
          }; // no unit: a count (turns, segments), not a length
        }
      sets[u] = { name: base.name, rules };
      if (b.circuit) {
        const e = await pcbEngine(),
          board = b.circuit.find((x) => x.type === 'pcb_board');
        extra[base.name] = {
          board_holes: e.holes(b.circuit),
          board_parts: e.parts ? e.parts(b.circuit) : {},
          ...(board.outline ? { board_outline: board.outline } : {}),
        };
      }
    }
  } finally {
    mine.delete(self);
  }
  return { sets, extra, files: [...new Set(files)].sort() };
}

/**
 * The layouts an object can pick, by name, from its layout variables' choices (built-ins like grid have no file)
 */
export function layoutsOf(d, object) {
  const out = {};
  for (const v of Object.values(object.variables || {}))
    if (v.type === 'layout') {
      for (const n of v.choice || [v.value])
        if (hasLayout(d.project, n, d.layoutsDir)) out[n] = readLayout(d.project, n, d.layoutsDir);
    }
  return out;
}

/**
 * The optimised layouts an object's problem variables pick, by name, for v.problems
 */
export async function problemsOf(d, object, values) {
  const out = {};
  for (const [name, v] of Object.entries(object.variables || {}))
    if (v.type === 'problem') {
      const ref = values[name];
      if (!ref || ref === 'none') continue; // a variant that draws without the optimiser (a test rig, or the regions a problem reads)
      if (!out[ref]) {
        // Optimising here can take an hour on a big solid: say so (a note), why, and (the command's own workspace, on
        // a terminal) how far it's got
        const w = workspace(),
          live = w.live;
        ownResults();
        // (capped: an optimisation a build needs, on a check or any other command, is held to the memory cap, and refused
        // past it with optimise.memory)
        const r = await optimisation(d.project, ref, {
          capped: true,
          onRun: (why, estimate) =>
            w.note(
              `optimising ${ref} (${why}; the result is kept until the problem or the solver changes): ${estimate}…`,
            ),
          onStep: (s) => {
            if (live)
              process.stderr.write(
                `\r\x1b[Koptimising ${ref}: step ${s.step}/${s.steps}  compliance ${s.compliance.toPrecision(5)} N·mm`,
              );
            if (s.step === s.steps && live) process.stderr.write('\r\x1b[K');
          },
        });
        if (live) process.stderr.write('\r\x1b[K');
        out[ref] = forDesign(r);
      }
    }
  return out;
}

/**
 * A variant's inputs, under what's set explicitly
 */
export function variantSet(d, object, set = {}) {
  if (!d.variant) return set;
  const v = (object.variants || {})[d.variant];
  if (!v)
    throw new Error(
      `${d.name} has no variant "${d.variant}" (variants: ${Object.keys(object.variants || {}).join(', ') || 'none'})`,
    );
  return { ...v, ...set };
}

// (each a function: the folders of the workspace a build works in, which one process may have several of open)
const CACHE = () => paths.cache('builds'),
  CACHE_VERSION = 8; // (4: a kept build lists the files its design imported, and holds only while they read the same;
// 5: and says whether the design used v.frames, which a release records; 6: and holds what v.shapes' seats were drawn to;
// 7: each part's meshes packed, packed.mjs, in a file named with the version: an older version's files are removed;
// 8: a sandboxed design's list is the tool's own, and its build holds only while its whole project reads the same,
// but for cad's own plain assemblies/*.json files, counted by name, issue #745: a build kept before, from a list the
// design's reply gave, is made again once)
// The autorouter's results too, by its exact input (routeCache: RULECAD_ROUTE_CACHE, else the workspace's
// .cache/routes): a board rebuilt for anything but its routing (a change to the library, its finish, its checks) reuses
// its route instead of searching again
// (cad's own modules, read through the host: lib/<file>, by a path from this module or a file URL)
const source = (f) => host.readText(fileURLToPath(new URL(f, import.meta.url)));
// What every build is made with: this code, the shape helpers and JSCAD's version (an upgrade rebuilds everything);
// boards also with the board engine (engineId: its code and tscircuit's version), loaded only for boards
/**
 * cad's own modules, beside this one, that shape what a build makes, whose code is in every build's key
 * (buildInputs): a cad upgrade that changes one makes every kept build again. Only these, not every module this one
 * imports: most of cad's lib/ is reached from here (the workspace, rules, releases, the optimiser), and a key that
 * moved with each of them, a check's wording included, would make every build again on every cad change.
 * cache-salts.test.mjs walks what a build runs through and fails on a module that is in neither this list nor its own
 * list of those left out, each with the reason it may be.
 */
export const BUILD_MODULES = Object.freeze([
  'designshapes.mjs', // v.shapes: the printer-aware helpers, and what their seats are drawn to
  'fixings.mjs', // v.fixings, bound to the workspace's thread sets, printer and material
  'frames.mjs', // v.frames, bound to the profile sets
  'parts.mjs', // how a build's parts are named and handed over (v's binding, the parts' faces and back)
  'packed.mjs', // how a kept build's meshes are written and read back
  'sandbox-run.mjs', // the sandbox's runner: a sandboxed design's v, bound by its own copy of the binding code
]);
// The helper packages' folders, found the first time a salt is worked out from their sources (never as this module
// loads: a page has no folders to find, and reads the salts from cad's digest, below)
let dirs = null;
const helperDirs = () => {
  if (dirs) return dirs;
  const dirOf = (name) => path.dirname(kitFile(name));
  const flexuresDir = dirOf('@rulecad/flexures');
  dirs = {
    shapesDir: dirOf('@rulecad/shapes'),
    flexuresDir,
    gearsDir: dirOf('@rulecad/gears'),
    motorsDir: dirOf('@rulecad/motors'),
    framesDir: dirOf('@rulecad/frames'),
    fixingsDir: dirOf('@rulecad/fixings'),
    feaDir: path.dirname(resolveFrom('@rulecad/fea', path.join(flexuresDir, 'package.json'))), // (flexures' own, wherever npm put it)
    // every package of the kit a sandboxed design may import by name (sandbox-allowed.mjs), each as cad itself finds
    // it: the copy the sandbox's import hook hands a design (sandbox-hooks.mjs homesOf)
    importedDirs: KIT_ALLOWED.map(dirOf),
  };
  return dirs;
};
// (every module of a helper package but its tests: they change nothing a design builds; nor a dot-file, which is a
// package's tests writing a scratch module beside its sources, there for a moment and gone mid-read)
const helperSources = (dir, read = source) =>
  host
    .list(dir)
    .filter((f) => f.endsWith('.mjs') && f !== 'test.mjs' && !f.startsWith('.'))
    .sort()
    .map((f) => read(pathToFileURL(path.join(dir, f)).href))
    .join('');
// The kit's rule sets a helper package's modules import (fixings' threads, pins and magnets; motors' motors and
// drivers; frames' profiles, slots and fittings): { '@rulecad/rules/<file>.mjs': its text }, each read where that
// package finds it. A design that calls the helper is made from those figures as much as from its code, and they are
// not the workspace's rules/ that a build's key reads by name: a release of @rulecad/rules that corrects one builds
// again. Only the files imported, so a release that changes another set (a keyboard's) keeps every build. A set is
// imported as the module made from its .json (m3.mjs, issue #508: a JSON module does not load from a CDN) or, as
// before, as the .json itself: either is read. Most sets are not imported up front but loaded when asked (issue #509),
// each named by a line of the package's generated index (its rule-index.mjs, where each set's line ends in a load
// function that imports @rulecad/rules/<set>.mjs): every set the index can load is read too, so a corrected thread or
// profile builds again whether or not the design happened to load it.
const KIT_FIGURE =
  /^import\s[^;]*?\sfrom\s+'(@rulecad\/rules\/[^']+\.(?:json|mjs))'|^\s*"[^"]+":\s*\{[^\n]*\bload:\s*\(\)\s*=>\s*import\('(@rulecad\/rules\/[^']+\.mjs)'\)/gm;
function kitFigures(dir) {
  const from = path.join(dir, 'package.json'),
    out = {};
  for (const f of host.list(dir).filter((x) => x.endsWith('.mjs') && x !== 'test.mjs' && !x.startsWith('.')))
    for (const [, imported, indexed] of host.readText(path.join(dir, f)).matchAll(KIT_FIGURE)) {
      const spec = imported ?? indexed;
      out[spec] ??= host.readText(resolveFrom(spec, from));
    }
  return out;
}
/**
 * What every build is made with, besides its own design and rules: cad's code that runs it (this module and
 * BUILD_MODULES), the code of the helper packages a design calls (frames, shapes, flexures, gears, motors, fixings, and
 * fea under flexures) and of every other package of the kit a design may import (KIT_ALLOWED in sandbox-allowed.mjs:
 * topopt, robots, printcheck and the rest, so that an upgrade of one makes a build that imported it again), the kit's
 * rule sets those packages import their figures from (@rulecad/rules), and JSCAD's version.
 * @param {(file: string) => string} [read] reads a module's text, given its path from this module or its file URL
 * (tests read an edited copy)
 * @returns {{ sources: string, figures: Record<string, string>, jscad: string }}
 */
export function buildInputs(read = source) {
  const { framesDir, shapesDir, flexuresDir, gearsDir, motorsDir, fixingsDir, feaDir, importedDirs } = helperDirs();
  // (each folder once: the six helpers and fea are among the packages a design may import, where cad and flexures
  // find the same copy)
  const helpers = [
    ...new Set([framesDir, shapesDir, flexuresDir, gearsDir, motorsDir, fixingsDir, feaDir, ...importedDirs]),
  ];
  // (each file once; where two packages find two copies that read differently, both)
  const figures = {};
  for (const [spec, text] of helpers.flatMap((dir) => Object.entries(kitFigures(dir))))
    if (!figures[spec]?.includes(text)) figures[spec] = (figures[spec] ?? '') + text;
  return {
    sources:
      read(import.meta.url) +
      BUILD_MODULES.map((f) => read(`./${f}`)).join('') +
      helpers.map((dir) => helperSources(dir, read)).join(''),
    figures: Object.fromEntries(
      Object.keys(figures)
        .sort()
        .map((k) => [k, figures[k]]),
    ),
    jscad: packageVersion('@jscad/modeling'),
  };
}
/**
 * The salt every build's key holds: a hash of buildInputs.
 * @param {ReturnType<typeof buildInputs>} inputs @returns {string}
 */
export const buildSaltOf = (inputs) => crypto.createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
// (as one digest, so each build's key hashes a line and not a megabyte of source; read from cad's digest where cad is
// installed as a package, else worked out on the first build of a run and kept, not as this module loads: a command
// that builds nothing, cad status or cad set, never reads the helper packages' sources, issue #515)
let own = null;
const buildSalt = () => (own ??= packageDigest()?.build ?? buildSaltOf(buildInputs())); // every shapes module, not just its entry
// A lamina's slow stages (the physics, the flood's probe) are kept apart from the builds, keyed by the library's code
// and their own inputs, so a build that changes only what comes after them (a strap, a check, a rule's words) has them
// at once: .cache/stages/. A design in the sandbox can't write them, so the sandbox hands them back and the tool writes
// them. Each design has a folder of its own there (designFolder), the only one it reads: a stage's key is a hash of its
// name, its inputs and the library's code, which anyone can work out, so a design that came with a cloned workspace
// could otherwise hand back a false result under the key another design (the user's own) reads, and pass a mechanism
// that would fail.
// A stage's salt is everything a lamina's stages run besides their inputs: flexures' code and the code it calls
// (@rulecad/fea, @rulecad/fixings and @rulecad/gears, and @rulecad/shapes, which fixings calls), each as flexures
// finds it, and the versions of the geometry libraries it measures with (manifold-3d: every clash, offset and area;
// @jscad/modeling: the shapes). A change to any of them works the stages out again.
// No rule set of @rulecad/rules is in it: no module a stage runs imports one (fixings reads its figures from them, but
// the stages reach fixings only through core.mjs's re-export of snapPin, which no stage calls; a design's own figures
// come in with the stage's inputs). cache-salts.test.mjs holds it so: a stage that came to read a kit figure would
// need that rule set in this salt, as a build's key has (buildInputs).
const nextTo = (name, dir) => path.dirname(resolveFrom(name, path.join(dir, 'package.json')));
// (a package's version as installed where `dir` finds it, by its package.json, which manifold-3d does not export;
// 'none' where it is not installed)
function installedVersion(name, dir) {
  for (const at of lookupPaths(name, path.join(dir, 'package.json'))) {
    const f = path.join(at, name, 'package.json');
    if (host.exists(f)) return JSON.parse(host.readText(f)).version;
  }
  return 'none';
}
/**
 * What a lamina's slow stages are worked out with, besides their own inputs: the code of flexures and of the packages
 * it calls (fea, fixings, gears, and shapes through fixings), and the versions of manifold-3d and @jscad/modeling.
 * @returns {{ sources: string[], versions: Record<string, string> }}
 */
export function stageInputs() {
  const { flexuresDir, feaDir } = helperDirs();
  const fixings = nextTo('@rulecad/fixings', flexuresDir);
  return {
    sources: [
      flexuresDir,
      feaDir,
      fixings,
      nextTo('@rulecad/gears', flexuresDir),
      nextTo('@rulecad/shapes', fixings),
    ].map((dir) => helperSources(dir)),
    versions: Object.fromEntries(['manifold-3d', '@jscad/modeling'].map((n) => [n, installedVersion(n, flexuresDir)])),
  };
}
/**
 * The salt a lamina's stages are kept under (.cache/stages): a hash of stageInputs.
 * @param {ReturnType<typeof stageInputs>} inputs @returns {string}
 */
export const stageSaltOf = (inputs) => crypto.createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
const STAGES = () => paths.cache('stages');
// (worked out the first time a design's stages are looked up, and kept for the run: as buildSalt)
let stageSaltKept = null;
const stageSalt = () => (stageSaltKept ??= packageDigest()?.stage ?? stageSaltOf(stageInputs()));

// cad's digest (build-digest.json, issue #501): the two salts above as they were worked out when cad was packed for
// npm (scripts/build-digest.mjs, its prepack script), with the versions of the packages they were worked out from. Read
// where cad is installed as a package (its folder in a node_modules folder: so never in a checkout of the repository,
// whose sources change under it), and only while each of those packages is installed at that version, as a published
// version's files never change; else the salts are worked out from the sources. A page reads it through its host
// (host.mjs kitFile), with nothing to work them out from.
let digestKept;
// (the packages the salts were worked out from before a design could import more of the kit, issue #511)
/** @type {[string, string | null][]} */
const DIGEST_FIRST = [
  ['@rulecad/cad', null],
  ['@rulecad/frames', null],
  ['@rulecad/shapes', null],
  ['@rulecad/flexures', null],
  ['@rulecad/gears', null],
  ['@rulecad/motors', null],
  ['@rulecad/fixings', null],
  ['@rulecad/rules', null],
  ['@jscad/modeling', null],
  ['@rulecad/fea', '@rulecad/flexures'],
  ['@rulecad/fixings', '@rulecad/flexures'],
  ['@rulecad/gears', '@rulecad/flexures'],
  ['manifold-3d', '@rulecad/flexures'],
  ['@jscad/modeling', '@rulecad/flexures'],
];
/**
 * The packages each salt is worked out from, by where design.mjs finds them: [name, the package whose folder it is
 * found from (null: cad's own)]. What cad's digest records the versions of (digestVersions), and holds to. Every
 * package of the kit a design may import is among them, as cad finds it (KIT_ALLOWED: its code is in the build's salt).
 * @type {readonly [string, string | null][]}
 */
export const DIGEST_PACKAGES = Object.freeze([
  ...DIGEST_FIRST,
  ...KIT_ALLOWED.filter((name) => !DIGEST_FIRST.some(([n, from]) => n === name && from === null)).map(
    (name) => /** @type {[string, null]} */ ([name, null]),
  ),
]);
/**
 * The versions of DIGEST_PACKAGES as installed now: { 'name<from': version } ('none' where one is not installed).
 * @returns {Record<string, string>}
 */
export function digestVersions() {
  const cadDir = path.dirname(kitFile('@rulecad/cad/package.json'));
  return Object.fromEntries(
    DIGEST_PACKAGES.map(([name, from]) => [
      `${name}<${from ?? '@rulecad/cad'}`,
      name === '@rulecad/cad'
        ? JSON.parse(host.readText(path.join(cadDir, 'package.json'))).version
        : installedVersion(name, from ? path.dirname(kitFile(from)) : cadDir),
    ]),
  );
}
/**
 * cad's digest as it works out now, from the sources: { format, build, stage, versions }, which
 * scripts/build-digest.mjs writes as cad is packed.
 * @returns {{ format: string, build: string, stage: string, versions: Record<string, string> }}
 */
export const makeDigest = () => ({
  format: DIGEST_FORMAT,
  build: buildSaltOf(buildInputs()),
  stage: stageSaltOf(stageInputs()),
  versions: digestVersions(),
});
const DIGEST_FORMAT = 'rulecad.build-digest/1';
/**
 * The salts a digest's text gives, where it is one cad wrote (its format, two salts) and every version it records is
 * the one installed now (`now`: digestVersions(), or null where the host can't look, as a page's can't); else null.
 * @param {string} text @param {Record<string, string> | null} now @returns {{ build: string, stage: string } | null}
 */
export function readDigest(text, now) {
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    return null; // (one that doesn't read: the salts from the sources, slower and never wrong)
  }
  const hex = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
  if (d?.format !== DIGEST_FORMAT || !hex(d.build) || !hex(d.stage) || !d.versions || typeof d.versions !== 'object')
    return null;
  if (now && Object.keys(now).some((k) => now[k] !== d.versions[k])) return null;
  return { build: d.build, stage: d.stage };
}
/**
 * cad's digest where it holds (above), else null: the salts are then worked out from the sources.
 * @returns {{ build: string, stage: string } | null}
 */
export function packageDigest() {
  if (digestKept !== undefined) return digestKept;
  const file = kitFile('@rulecad/cad/build-digest.json');
  const installed = file.split(/[\\/]/).includes('node_modules');
  // (a page can't look up what is installed: it reads the digest that came with the files it holds)
  digestKept =
    installed && host.exists(file) ? readDigest(host.readText(file), host.lookupPaths ? digestVersions() : null) : null;
  return digestKept;
}
// (a cache file is written only where it and every folder between it and the workspace are a plain file and plain
// folders, or not there yet, and whole: cache-file.mjs ownCacheFile and writeCacheFile)
// The files of the workspace a design imported (its project's helpers: lid.js's ./box.js), as each reads now: { path in
// the workspace, with forward slashes: its SHA-256 }. A kept build was made from them as much as from the design's own
// text, so it holds only while each reads as it did when the build was made. Null when one of them can't be read
// as a file of the workspace (gone, outside it, in its node_modules, or reached through a link out of it): such a build
// is never kept, nor a kept one used. (A kept build's list comes from .cache/, which a cloned workspace may bring: a
// path that climbs out, or names a file elsewhere, is never read, whatever it hashed to.)
const ownPath = (f) => isWorkspacePath(f) && !path.isAbsolute(f);
function importHashes(files) {
  const out = {};
  for (const f of files) {
    if (!ownPath(f)) return null;
    try {
      out[f] = crypto
        .createHash('sha256')
        .update(readOwnText(path.resolve(wsRoot(), f)))
        .digest('hex');
    } catch {
      return null;
    }
  }
  return out;
}
const sameHashes = (a, b) =>
  !!a && !!b && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((f) => a[f] === b[f]);
// (a path inside the workspace, with forward slashes, as importHashes takes them: Node names an imported file by its
// real path, so a workspace reached through a link, /var for /private/var, is matched by its real path too)
function inWorkspace(f) {
  const leaves = (rel) => rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);
  let rel = path.relative(wsRoot(), f);
  if (leaves(rel)) {
    const realWS = workspace().real();
    if (!leaves(path.relative(realWS, f))) rel = path.relative(realWS, f);
  }
  return rel.split(path.sep).join('/');
}

// A design's own folder of a cache: named by a hash of its file's path in the workspace, so it stays the same when the
// workspace moves, and one design's results are never read by another; then by the design's code as the tool reads it
// (design-reads.mjs designCode: its file and the files it imports), so a changed design, or a design whose helper
// changed, never reads what the one before handed back (issue #746: a sandboxed design runs in the same process as the
// libraries that work its stages out, and can hand back any text under any key; a later, plain version of it at the
// same path read them as cad's own). The name is `<path>-<code>`, so the folders of one design's earlier versions are
// found and cleared (dropVersions). (Each kept file began with the line that vouches for it, cache-file.mjs sealKept,
// and the hash of the path has a mark, "kept 2": a cad from before never finds these folders, nor this one the older
// ones, which clearOldFolders removes.)
// A design run in the tool's own process (a trusted workspace) is trusted to work its stages out honestly, so its
// stages are kept across its edits, as before, in a folder of its own (code null: `<path>-trusted`) that no sandboxed
// run reads or writes.
const designFolder = (dir, d, code) =>
  path.join(
    dir,
    `${crypto
      .createHash('sha256')
      .update(`kept 2\n${path.relative(wsRoot(), path.resolve(d.js)).split(path.sep).join('/')}`)
      .digest('hex')
      .slice(0, 16)}-${code ? code.digest.slice(0, 32) : 'trusted'}`,
  );
// How many folders of one design's earlier versions a cache keeps besides the one in use (a branch switched to and
// back finds its stages still there)
const VERSIONS_KEPT = 2;
// The folders of a design's earlier versions in a cache (top), past the VERSIONS_KEPT most lately used, are emptied
// as the design's folder is written: they would be read again only if the design came back to that text exactly. Only the design folders' own plain files, never through a link.
function dropVersions(top, dir) {
  const prefix = `${path.basename(dir).split('-')[0]}-`,
    others = host
      .list(top)
      .filter((f) => f.startsWith(prefix) && /^[0-9a-f]{32}$/.test(f.slice(prefix.length)) && path.join(top, f) !== dir)
      .map((f) => {
        const p = path.join(top, f);
        try {
          return { p, t: host.mtime(p) };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.t - a.t);
  for (const { p } of others.slice(VERSIONS_KEPT)) emptyFolder(p);
}
// A design folder of a cache emptied of its plain files and removed (never through a link: a folder that is a link, or
// a file that is one, is left)
function emptyFolder(dir) {
  if (host.name !== 'memory')
    try {
      if (!fs.lstatSync(dir).isDirectory()) return;
    } catch {
      return;
    }
  for (const f of host.list(dir))
    if (ownCacheFile(path.join(dir, f)))
      try {
        host.remove(path.join(dir, f));
      } catch {
        // (left for another run)
      }
  if (host.name !== 'memory')
    try {
      fs.rmdirSync(dir);
    } catch {
      // (not empty, or gone: left)
    }
}
// Stages kept before each design had its own folder, directly in .cache/stages/, and the folders named by a design's
// path alone (before issue #746: 16 hex digits, no code): read by no one now, so cleared once a run, of each cache
// written from replies (only plain files of the workspace's own folder: never through a link)
const oldCleared = new Set();
function clearOldFolders(top) {
  if (oldCleared.has(top)) return;
  oldCleared.add(top);
  for (const f of host.list(top))
    if (/^[0-9a-f]{16}$/.test(f)) emptyFolder(path.join(top, f));
    else if (top === STAGES() && f.endsWith('.json') && ownCacheFile(path.join(top, f)))
      try {
        host.remove(path.join(top, f));
      } catch {
        // (left for another run)
      }
}
// What a store of a cache written from replies does with what a sandboxed design hands back: held (pending) until the
// tool has seen the design's code read the same after the run as before it, and no file of its project imported that
// the code didn't name (keep), so stages are never kept under a code they weren't made by; written at once where the
// design runs in the tool's own process (trusted)
function heldPuts(write, held) {
  const pending = new Map();
  return {
    put: (k, text) => (held ? pending.set(k, text) : write(k, text)),
    keep: () => {
      for (const [k, text] of pending) write(k, text);
      pending.clear();
    },
  };
}
// Room for a file of n bytes in a design's own folder (dir) of a cache written from replies (top: .cache/stages or
// .cache/routes), within what that folder and every design's folder there may hold (kept.mjs STAGES_HELD): the files
// that would take it past go first (roomFor). False when there is none. Only the design folders' own plain files are
// counted and removed, never through a link (a flat file of .cache/routes is the tool's own route cache: not one of these).
function makeRoom(top, dir, n, held) {
  const plain = (p, folder) => {
    if (host.name === 'memory') return true;
    try {
      const st = fs.lstatSync(p);
      return folder ? st.isDirectory() : st.isFile() && st.nlink === 1;
    } catch {
      return false;
    }
  };
  const files = [];
  for (const sub of host.list(top)) {
    const folder = path.join(top, sub);
    if (!plain(folder, true)) continue;
    for (const f of host.list(folder)) {
      const p = path.join(folder, f);
      if (!plain(p, false)) continue;
      try {
        files.push({ p, own: folder === dir, t: host.mtime(p), size: host.size(p) });
      } catch {
        // (gone meanwhile)
      }
    }
  }
  const gone = roomFor(files, n, held);
  if (!gone) return false;
  for (const p of gone) host.remove(p);
  return true;
}
// (code: the design's code as designCode reads it; held: a sandboxed design's, whose stages are kept only once the
// tool has checked the run against that code, heldPuts)
function stageStore(d, code, held) {
  if (held && !code) return null; // (a sandboxed design whose code can't be read keeps no stages, nor reads any)
  const dir = designFolder(STAGES(), d, held ? code : null);
  const write = (k, text) => {
    const f = stageFile(dir, k);
    if (!f || !ownCacheFile(f)) return;
    try {
      clearOldFolders(STAGES());
      dropVersions(STAGES(), dir);
      prune(dir, STAGES_KEEP);
      if (makeRoom(STAGES(), dir, utf8Length(text), STAGES_HELD)) writeCacheFile(f, text);
    } catch {
      // (a cache that can't be written is only slower)
    }
  };
  return {
    dir,
    salt: stageSalt(),
    // (stageFile: a key that would put its file anywhere but directly in the design's folder has none, a second guard
    // after the sandbox's own check of the keys a design hands back)
    // (only a file this user's cad made, as it made it: cache-file.mjs readCacheText; the sandbox's runner is handed the
    // same check, sandbox.mjs)
    get: (k) => {
      const f = stageFile(dir, k);
      if (!f || env.CAD_NO_CACHE) return undefined;
      return readCacheText(f);
    }, // (CAD_NO_CACHE: computed afresh, and kept)
    ...heldPuts(write, held),
  };
}
const STAGES_KEEP = 60, // (a launcher's physics is 5 MB, its probe 9; a reply may hand back no more than sandbox.mjs STAGES_MOST)
  ROUTES_KEEP = 60;
// The autorouter's results, for a board built in the sandbox: the child reads them from the design's own folder of the
// workspace's route cache (.cache/routes/<design>/), then from the route cache the tool's own process writes
// (RULECAD_ROUTE_CACHE: .cache/routes/, or a folder the user shares between workspaces). What it routes comes back to
// be written in the design's own folder only, under a key of the route cache's form (ROUTE_KEY), never through a link
// (ownCacheFile): the tool can't tell which keys the design really looked up, so a route it hands back is read by
// that design alone, as its code reads now (designFolder), never by another board, another workspace or a later
// version of the design. None with CAD_NO_CACHE.
const routeStore = (d, code) => {
  const shared = routeCache();
  if (!shared || !code) return null;
  const top = paths.cache('routes'),
    dir = designFolder(top, d, code);
  const write = (k, text) => {
    const f = ROUTE_KEY.test(k) && stageFile(dir, k);
    if (!f || !ownCacheFile(f)) return;
    try {
      clearOldFolders(top);
      dropVersions(top, dir);
      prune(dir, ROUTES_KEEP);
      if (makeRoom(top, dir, utf8Length(text), ROUTES_HELD)) writeCacheFile(f, text);
    } catch {
      // (a cache that can't be written is only slower)
    }
  };
  return {
    dir,
    shared,
    nameOf: (f) => routeName(path.basename(f, '.json')),
    ...heldPuts(write, true),
  };
};
// The route cache the tool's own process reads and writes (RULECAD_ROUTE_CACHE: .cache/routes, or a folder the user
// shares between workspaces), for a board built here: a file of it is read only where this user's cad made it, as it
// made it (cache-file.mjs), never through a link, and written with the line that vouches for it. A route's name is the
// same wherever the folder is (routeName), so a folder shared between workspaces serves them all. Set on the board
// engine in place of its own reading of the folder (@rulecad/pcb routeStore), which takes any file there.
const routeName = (k) => `.cache/routes/${k}.json`;
const sharedRoutes = (dir) => {
  const inWs = path.resolve(dir) === path.resolve(paths.cache('routes')),
    at = (k) => (ROUTE_KEY.test(k) ? path.join(dir, `${k}.json`) : null),
    where = (k) => ({ name: routeName(k), ...(inWs ? {} : { root: path.resolve(dir) }) });
  return {
    get: (k) => (at(k) ? readCacheText(at(k), where(k)) : undefined),
    put: (k, text) => {
      if (at(k)) writeCacheFile(at(k), text, where(k));
    },
  };
};
/**
 * The route cache the board engine is given (@rulecad/pcb routeStore): one store for the process, which reads and
 * writes the route cache of the workspace each lookup runs in (routeCache, asked at the lookup). The engine keeps one
 * store for the whole process, so a store of one workspace's folder, set as a board was built there, was used by a
 * board building in another workspace open at the same time, which then read and wrote its routes in the first one's
 * .cache/routes (issue #500).
 */
export const boardRoutes = {
  /** @param {string} k @returns {string | undefined} */
  get: (k) => {
    const shared = routeCache();
    return shared ? sharedRoutes(shared).get(k) : undefined;
  },
  /** @param {string} k @param {string} text */
  put: (k, text) => {
    const shared = routeCache();
    if (shared) sharedRoutes(shared).put(k, text);
  },
};
/**
 * The board engine, @rulecad/pcb, loaded when a board is first built, with its route cache set up; a missing install
 * is said in plain words.
 */
export const pcbEngine = () =>
  import('#pcb').then(
    (pcb) => {
      // (none with CAD_NO_CACHE and no RULECAD_ROUTE_CACHE, which hold for the whole process)
      pcb.routeStore?.(routeCache() ? boardRoutes : null);
      return pcb;
    },
    (e) => {
      if (e.code === 'ERR_MODULE_NOT_FOUND' && /@rulecad\/pcb/.test(e.message))
        throw new Error('boards need the board engine: npm install @rulecad/pcb');
      throw e;
    },
  );

let kitRules = null;
/**
 * What v.fixings is bound to (lib/fixings.mjs): the workspace's own rule sets by name (a release's own, where it is
 * one: its threads and materials are used before the kit's), the project's printer as a rule set with its values
 * worked out, and the material its parts are drawn for (a release's, as it was then). With a hash of all of it and of
 * the kit's sets: a build that called v.fixings is made from these too, so its cache holds only while they stand. And the files
 * it read them from: a release records those of the workspace, so a changed thread set counts as a change.
 * @param {{ project: string, dir: string, rulesDir?: string, tree?: string }} d the design (a release's, materialised)
 * @param {string | null} [itsOwn] the material the object names for itself ("material" in its json), as written: what
 *   v.fixings draws in it is drawn for that, not for the project's (issue #995)
 * @returns {{ context: { sets: object, printer: object | null, material: string | null, plastic?: string },
 *   hash: string, files: string[], unread: string | null }} material: the object's own where it names one, else the
 *   project's, by the name the kit's reader reads it as (@rulecad/fixings readMaterial); plastic: the project's, where
 *   material is a metal; unread: the object's own name where nothing in it is known, or it says only "plastic", and the
 *   project's stands in for it
 */
export function fixingsContext(d, itsOwn = null) {
  const dir = d.rulesDir || RULE_DIRS[0],
    sets = {},
    text = [],
    files = [];
  for (const f of host
    .list(dir)
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    try {
      const raw = readOwnText(path.join(dir, f)), // (a set linked in from outside the workspace is not read)
        s = JSON.parse(raw);
      if (s && s.rules && typeof s.rules === 'object') {
        sets[s.name ?? f.slice(0, -5)] = s;
        text.push(raw);
        files.push(path.join(dir, f));
      }
    } catch {
      // (a broken set is cad check's to name, where a design uses it)
    }
  }
  const projectDir = d.tree ? path.join(d.tree, 'projects', d.project) : d.dir; // (a release's: its project.json as it was)
  const name = printerOf(d.project, projectDir),
    peek = (n) => {
      plainName(n, 'rule set name');
      const f = [dir, ...RULE_DIRS].map((x) => path.join(x, `${n}.json`)).find((x) => host.exists(x));
      if (!f) throw new Error(noRuleSet(n, [dir, ...RULE_DIRS]));
      files.push(f);
      return readJson(f);
    };
  let printer = null,
    set = null;
  let broken = null;
  try {
    set = peek(name);
  } catch (e) {
    // (a printer with no rule set is said where a print is checked; fixings then draws for the kit's)
    if (!/^no rule set /.test(e.message)) broken = e;
  }
  if (broken)
    throw new Error(
      `the printer's rule set "${name}" can't be read (${broken.message}): put it right, or name another printer in project.json or cad.config.json`,
    );
  if (set) {
    // A set that is there but does not resolve (a bad reference) is refused, saying why: dropped, the design was drawn
    // for no printer, and the print check then said there was none rather than what is wrong with it (issue #524)
    const where = path.relative(wsRoot(), files.at(-1)); // (peek's: the set's file)
    let values;
    try {
      values = resolveWith({ uses: [name] }, { load: peek }).values[name];
    } catch (e) {
      throw new Error(
        `the printer's rule set "${name}" (${where}) does not resolve (${e.message}): put it right, or name another printer in project.json or cad.config.json`,
      );
    }
    printer = {
      name: set.name ?? name,
      rules: Object.fromEntries(
        Object.entries(set.rules || {}).map(([k, r]) => [
          k,
          typeof values?.[k] === 'number' ? { ...r, value: values[k] } : r,
        ]),
      ),
    };
  }
  kitRules ||= readKitRules();
  // (the kit's materials fixings holds no set of itself, TPU among them, are handed to it with the workspace's sets, so
  // it knows every material the kit has figures for; a workspace's own set of a name comes before the kit's)
  for (const [n, s] of Object.entries(kitRules.materials)) if (!Object.hasOwn(sets, n)) sets[n] = s;
  const { material, plastic, unread } = materialFor(projectDir, itsOwn, sets);
  const context = { sets, printer, material, ...(plastic ? { plastic } : {}) };
  return {
    context,
    files: [...new Set(files)].sort(),
    hash: crypto
      .createHash('sha256')
      .update(JSON.stringify([text, printer, material, kitRules.hash, ...(plastic ? [plastic] : [])]))
      .digest('hex')
      .slice(0, 24),
    unread,
  };
}
// The material v.fixings draws for: the object's own name for it (itsOwn, as written) where the kit's reader reads it
// among the sets, else the project's (project.json's, as it is written there where nothing in it is known; "plastic"
// alone names none, so a part's is the project's and a project's is PLA). For a metal, the project's plastic too, which
// a bolt printed for the part is in. And the object's own name where it was not read
function materialFor(projectDir, itsOwn, sets) {
  const readIn = (said) => (said ? readMaterial(said, sets) : null),
    bare = (r) => r?.cls === 'plastic' && !r.set,
    said = typeof itsOwn === 'string' && itsOwn.trim() ? itsOwn.trim() : null,
    its = readIn(said),
    read = its && !bare(its) ? its : null;
  let project = null;
  try {
    const f = path.join(projectDir, 'project.json');
    if (host.exists(f)) project = String(readJson(f).material || '').trim() || null;
  } catch {
    // (a project.json that can't be read is cad check's to name: no material here)
  }
  const stands = readIn(project),
    whole = bare(stands) ? 'pla' : (stands?.name ?? project?.toLowerCase() ?? null),
    metal = read && read.cls !== 'plastic';
  return {
    material: read?.name ?? whole,
    ...(metal && stands?.cls === 'plastic' ? { plastic: whole } : {}),
    unread: read ? null : said,
  };
}
// The kit's own rule sets, read once: the hash of them all, and the materials among them (a strength, a modulus and a
// density) that @rulecad/fixings holds no set of its own for
function readKitRules() {
  const k = RULE_DIRS.at(-1),
    texts = host
      .list(k)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => [f.slice(0, -5), host.readText(path.join(k, f))]);
  const materials = {};
  for (const [n, t] of texts) {
    if (Object.hasOwn(MATERIAL_SETS, n) || !/"modulus"/.test(t)) continue;
    const s = JSON.parse(t);
    if (['strength', 'modulus', 'density'].every((r) => typeof s.rules?.[r]?.value === 'number')) materials[n] = s;
  }
  return {
    hash: crypto
      .createHash('sha256')
      .update(texts.map(([, t]) => t).join(''))
      .digest('hex'),
    materials,
  };
}

// An object's on-screen settings are "display" ({ "smooth": 24 }), and a part left off screen is "display": false.
// Their first name, "mirror", still works: read here, the rest of the tool sees it as mirror either way.
// Which engine a design's v.ops booleans use: the object's "engine": "manifold"; else CAD_ENGINE=manifold (or jscad)
// for every design; else the object's "engine": "jscad"; else the workspace's, "engine" in cad.config.json (a new
// workspace's is "manifold"); else JSCAD's. A workspace that asks for Manifold where manifold-3d isn't installed gets
// JSCAD's, and is told once how to install it (an object that asks for it by name is refused, as before: shapes.ops).
export const booleans = (object) => {
  // (a misspelt workspace engine is refused whichever design reads it, so it isn't found only by the first that names none)
  if (config.engine != null && config.engine !== 'jscad' && config.engine !== 'manifold')
    throw Object.assign(
      new Error(
        `"engine" in cad.config.json is ${JSON.stringify(config.engine)}: it should be "manifold" (with manifold-3d installed) or "jscad", or left out for JSCAD`,
      ),
      { code: 'engine.unknown', file: 'cad.config.json', path: 'engine' },
    );
  if (object.engine === 'manifold') return 'manifold';
  if (object.engine === 'pcb') return 'jscad';
  if (env.CAD_ENGINE) return env.CAD_ENGINE;
  if (object.engine === 'jscad' || config.engine !== 'manifold') return 'jscad';
  if (manifoldInstalled()) return 'manifold';
  if (!toldNoManifold.has(workspace())) {
    toldNoManifold.add(workspace()); // (once for each workspace: each has its own cad.config.json)
    workspace().note(
      `Note: cad.config.json asks for the Manifold engine, but manifold-3d isn't installed here, so designs are built with JSCAD (slower, and its seams can read as overlaps). To use Manifold: npm install manifold-3d@4 (in ${wsRoot()}). To keep JSCAD and not be told again: "engine": "jscad" in cad.config.json`,
    );
  }
  return 'jscad';
};
const toldNoManifold = new WeakSet();
let manifoldThere = null;
// (found where the boolean engine looks for it, without loading it: a workspace's packages sit side by side)
function manifoldInstalled() {
  if (manifoldThere == null)
    try {
      import.meta.resolve('manifold-3d');
      manifoldThere = true;
    } catch {
      manifoldThere = false;
    }
  return manifoldThere;
}

/**
 * A design's object file read, with its older fields read under their new names (display as mirror).
 */
export const readObject = (d) => {
  const o = readJson(d.json);
  if (o.display && !o.mirror) o.mirror = o.display;
  for (const p of Object.values(o.parts || {})) if (p.display === false) p.mirror = false;
  return o;
};

// A design that doesn't parse: JavaScript's own error says what it met but not where, so ask Node to check the file
// and add the line it stopped at. Node only reads the one file, so it is given a few seconds (programLimit): where it
// has not answered by then it is stopped, and the error is said as it is, without its line
function syntaxAt(e, d) {
  if (e?.name !== 'SyntaxError' || e.line || host.name !== 'node') return e;
  const r = spawnSync(process.execPath, ['--check', d.js], {
    encoding: 'utf8',
    timeout: programLimit('parse'),
    killSignal: 'SIGKILL',
  });
  const m = r.status ? String(r.stderr).match(/^(?:file:\/\/)?.*?:(\d+)\r?\n(.*)\r?\n/) : null;
  if (m) {
    e.line = Number(m[1]);
    e.message = `${e.message}: ${m[2].trim()}`;
  }
  return e;
}

// Who may run a design in the tool's own process, outside the sandbox. On Node's file system (the CLI) every design,
// a board's too, runs in the sandbox unless the workspace trusts its designs (sandbox.mjs's sandboxed: "sandbox": false
// and cad trust, or CAD_TRUST=1), and is run here only then. A host of another kind (memoryHost: a workspace in memory,
// for tests and later a browser or editor's server) has no trust list of its own: its designs run in the sandbox
// through its runDesign hook (host.mjs), and here only when the caller says it trusts them:
// build(d, set, { trusted: true }).
function runsHere(trusted) {
  if (host.name === 'node') return !sandboxed();
  return trusted === true || !(host.runDesign && canSandbox()); // (only true itself: not a string or number a caller passed on)
}
// A workspace's trust names its folder, so it covers the designs in that folder: one elsewhere (a path to another
// workspace's file, or a link out of it) is refused here, to be run from its own workspace once that is trusted.
function mayRunHere(d, trusted) {
  if (host.name === 'node') {
    const real = (f) => {
      try {
        return fs.realpathSync(f);
      } catch {
        return path.resolve(f);
      }
    }; // (one folder by any spelling: a link, /var and /private/var)
    const outside = (f) => {
      const where = path.relative(real(wsRoot()), real(f));
      return where === '..' || where.startsWith(`..${path.sep}`) || path.isAbsolute(where);
    };
    const away = [d.json, d.js].find(outside); // (the .js is the code that runs: a link to one elsewhere is elsewhere)
    if (away && env.CAD_TRUST !== '1') {
      throw Object.assign(
        new Error(
          `${real(away)} is a design outside this workspace (${wsRoot()}): this workspace's trust covers only its own designs. Run it from its own workspace (cd there, read its designs, and run cad trust there if you trust them); until then, it isn't run`,
        ),
        { code: 'workspace.untrusted' },
      );
    }
    return;
  }
  if (trusted === true) return;
  throw Object.assign(
    new Error(
      `${path.relative(wsRoot(), d.json).split(path.sep).join('/')} would run in the tool's own process, without the sandbox: this workspace is held ${host.name === 'memory' ? 'in memory' : `by the ${host.name} host`}, where designs can't be sandboxed${host.runDesign ? ' (this Node has no permission model)' : ''}. Build it with { trusted: true } only if you trust its designs; until then, it isn't run`,
    ),
    { code: 'workspace.untrusted' },
  );
}

// A board's build from its Circuit JSON, wherever the design ran: what it tells the parts around it (outline, holes,
// the module's place) goes into its values, and its solid is made here, with its parts' 3D models (meshes cad clone
// fetched into the workspace's models/: a design never reads files; cad does). The circuit may be a sandboxed design's
// reply, so a model is read only from a plain relative .json path inside the workspace, and only where it really is
// inside it: a link in the workspace (models/part.json leading to a file of the user's elsewhere) is not followed out.
// For a sandboxed design (until: when its time limit ends, as Date.now()), the solid is made in a thread of its own,
// under the design's limits (boardWork): drilling a board takes far longer the more holes it has, and the circuit
// is the design's to say.
async function boardBuild(pcb, board, values, object, d, until = null) {
  Object.assign(values, pcb.outputs(board.circuit, board.matrix));
  const meshes = {};
  const inWs = (file) => {
    // (on the disc, by real paths: /var and /private/var are one folder, a link out is out; for any host but a workspace
    // in memory, as workspace.mjs ownFile)
    if (writesInMemory()) return true;
    try {
      const rel = path.relative(fs.realpathSync(wsRoot()), fs.realpathSync(file));
      return !!rel && !path.isAbsolute(rel) && !rel.split(/[\\/]/).includes('..');
    } catch {
      return false;
    }
  };
  for (const c of board.circuit.filter((e) => e.type === 'cad_component' && e.rulecad_model?.mesh)) {
    const f = c.rulecad_model.mesh;
    if (typeof f !== 'string' || f in meshes) continue;
    const file = path.resolve(wsRoot(), f),
      rel = path.relative(wsRoot(), file);
    const plainPath =
      f.endsWith('.json') && !path.isAbsolute(f) && rel && !path.isAbsolute(rel) && !rel.split(/[\\/]/).includes('..');
    meshes[f] = plainPath && host.exists(file) && inWs(file) ? JSON.parse(host.readText(file)).triangles : null;
  }
  const options = { thickness: values.thickness, smooth: values.smooth, models: meshes };
  const made =
    until == null ? pcb.solids(board.circuit, options) : await boardWork('solids', [board.circuit, options], d, until);
  try {
    return named(made, object.parts || {});
  } catch (e) {
    throw located(e, d.js, 'design.run');
  }
}

// The tool's own work on a sandboxed board design's circuit (job: pcb's solids or checks, with its args), in a thread
// (board-work.mjs) that is stopped once the design's time limit ends (until, as Date.now()), with design.time, and may
// hold no more memory than the design may, or design.memory
function boardWork(job, args, d, until) {
  const limits = designLimits(),
    doing =
      job === 'solids'
        ? "the tool was drilling the board's solid with the holes it gave back"
        : 'the tool was checking the circuit it gave back';
  return new Promise((done, reject) => {
    const worker = new Worker(new URL('./board-work.mjs', import.meta.url), {
      workerData: { job, args },
      execArgv: [], // (none of this process's own flags: --input-type, say, stops a thread starting)
      resourceLimits: { maxOldGenerationSizeMb: limits.memory },
    });
    let over = null;
    const timer = setTimeout(
      () => {
        over = 'time';
        worker.terminate();
      },
      Math.max(0, Math.min(until - Date.now(), 2 ** 31 - 1)),
    );
    const stopped = (e) => {
      clearTimeout(timer);
      if (over === 'time' || e?.code === 'ERR_WORKER_OUT_OF_MEMORY')
        reject(
          located(
            new Error(
              over === 'time'
                ? `the design ran for longer than ${limits.timeout} s, so it was stopped while ${doing}. If it is only slow, raise the limit: "designTimeout" (seconds) in cad.config.json, or CAD_DESIGN_TIMEOUT`
                : `the design used more than the ${limits.memory} MB of memory it may, so it was stopped while ${doing}. If it needs more, raise the limit: "designMemory" (megabytes) in cad.config.json, or CAD_DESIGN_MEMORY`,
            ),
            d.js,
            over === 'time' ? 'design.time' : 'design.memory',
          ),
        );
      else reject(e || located(new Error(`${doing}, and its thread stopped before it was done`), d.js, 'design.run'));
    };
    worker.once('message', (made) => {
      clearTimeout(timer);
      done(made);
      worker.terminate();
    });
    worker.once('error', stopped);
    worker.once('exit', () => stopped(null));
  });
}

/**
 * A built board's checks (pcb checks), in a thread under the design's limits wherever its designs run sandboxed:
 * the circuit is a sandboxed design's reply, or the cache's copy of one, and checking it takes far longer the more
 * it holds. A trusted workspace's are checked here, as its designs run here.
 * @param {{ circuit: object[], values: object, matrix?: object, source?: object }} b the build
 * @param {{ js: string }} d the design
 * @returns {Promise<object[]>} the findings
 */
export async function boardChecks(b, d) {
  const args = [b.circuit, b.values, b.matrix, b.source];
  if (!sandboxed()) return (await pcbEngine()).checks(...args);
  let until;
  try {
    until = Date.now() + designLimits().timeout * 1000;
  } catch (e) {
    throw located(e, d.js, 'design.limit');
  }
  return boardWork('checks', args, d, until);
}

// What a build read besides its own .js and .json, its "uses" rule sets and its layouts, as a release records it (lib/
// versions.mjs): files, the workspace's files its design imported (lid.js's ./box.js); fixings and frames, whether it
// called v.fixings or v.frames, which read the rule sets of rules/ (thread, material, profile sets, the printer's);
// sets, those rule sets' files as they are now (the workspace's own only: the kit's come with the kit), and the
// project's project.json where v.fixings drew (its material); also, the files
// of the objects it reads through "uses", so that the release holds them as they were. Paths inside the workspace (or
// the release), with forward slashes.
// (a file's path inside the workspace, or inside the release a design was materialised from, else null: the kit's own)
const inside = (d, f) => {
  const r = path
    .relative(d.tree || wsRoot(), f)
    .split(path.sep)
    .join('/');
  return isWorkspacePath(r) ? r : null;
};
function readsOf(d, { imports, fixings, frames, also, framed, fixed }) {
  const js = inside(d, d.js);
  // (with the project's project.json where v.fixings drew: the material it drew for is the project's)
  const pj = path.join(d.tree ? path.join(d.tree, 'projects', d.project) : d.dir, 'project.json');
  const sets = [
    ...(fixings ? fixed().files : []),
    ...(fixings && host.exists(pj) ? [pj] : []),
    ...(frames ? framed.files || [] : []),
  ]
    .map((f) => inside(d, f))
    .filter(Boolean);
  return {
    files: imports.filter((f) => f !== js),
    fixings,
    frames,
    sets: [...new Set(sets)].sort(),
    also,
  };
}

// The material a design's own json names, as written, or null where it names none (or can't be read, said elsewhere)
const ownMaterialOf = (d) => {
  try {
    const m = readObject(d).material;
    return typeof m === 'string' ? m : null;
  } catch {
    return null;
  }
};

/**
 * The text of each file a design read besides its own, as a release's record names them (lib/versions.mjs: the files
 * its design imported, and, where it called v.fixings or v.frames, the rule sets those read and the project's material),
 * read from the release's folder for a release, else from the workspace: compared file by file between a release and
 * the design now, so an edited helper or thread set counts as a change. A file that isn't there is null.
 * @param {{ project: string, dir: string, js: string, rulesDir?: string, tree?: string }} d the design, or a release (materialise's)
 * @param {{ files: string[], fixings: boolean, frames: boolean }} reads a release's record
 * @returns {Record<string, string | null>} by path inside the workspace
 */
export function readTexts(d, reads) {
  const top = d.tree || wsRoot(),
    out = {};
  const text = (f) => {
    try {
      return readOwnText(path.join(top, ...f.split('/'))).replace(/\r\n/g, '\n'); // (a Windows checkout may write \r\n)
    } catch {
      return null;
    }
  };
  for (const f of reads.files) out[f] = text(f);
  const itsOwn = reads.fixings ? ownMaterialOf(d) : null,
    fx = reads.fixings ? fixingsContext(d, itsOwn) : null;
  const sets = [...(fx ? fx.files : []), ...(reads.frames ? framesContext(d.rulesDir || RULE_DIRS[0]).files : [])]
    .map((f) => inside(d, f))
    .filter(Boolean);
  for (const f of sets.sort()) out[f] = text(f);
  if (fx) {
    // (the material and the printer v.fixings draws for: the object's own material where it names one the kit reads,
    // else the project's. A project.json with another printer is a change)
    out[
      itsOwn && !fx.unread
        ? `projects/${d.project}/objects/${d.name}.json: material`
        : `projects/${d.project}/project.json: material`
    ] = fx.context.material;
    if (fx.context.plastic) out[`projects/${d.project}/project.json: material`] = fx.context.plastic;
    out[`projects/${d.project}/project.json: printer`] = fx.context.printer?.name ?? null;
  }
  return out;
}

// build(design, set, { mirror, trusted, workspace }) -> { object, values, entries, parts, polygons (for the mirror), triangles (for checks and export), fixings? }
//   trusted: the caller trusts the design, for a host other than Node's file system (memoryHost): run it in this process, not the sandbox (runsHere)
//   workspace: the workspace to build in (workspace.mjs openWorkspace), else the one the call runs in: its rule sets,
//   its host and its .cache/
//   fixings: what the design's calls to v.fixings found (each hole and seat, what it was drawn to and rests on), as findings
//   seats: what v.shapes' seat helpers drew (shaftBore, bearingSeat, plainBearing, pulleyBore), as 'seat.drawn' findings
//   pins: the snap pins it drew itself (v.flexures.snapPin, v.fixings.snapPin), each by its figures and how many alike,
//   which cad check holds to the strain a named pin is held to (lib/drawn-pins.mjs)
//   parts: [{ name, role, label, geometry, polygons, triangles }]; polygons and triangles: every part together
//   imports: the files of the workspace the design imported (its project's helpers), paths inside the workspace with
//   forward slashes: the build is made from them too, and its kept copy holds only while they read the same
//   reads: what it read besides its own files, as a release records it (readsOf)
//   notes: what the build had to say (a rule set copied into the workspace, an optimisation begun), as data, where it
//   said anything: the workspace's notes made while it ran (the command prints them as they come)
export function build(d, set = {}, options = {}) {
  return withWorkspace(options.workspace, async () => {
    const w = workspace(),
      from = w.notes.length,
      b = await buildHere(d, set, options),
      said = w.notes.slice(from);
    return said.length ? { ...b, notes: said } : b;
  });
}
async function buildHere(d, set = {}, { mirror = false, trusted = false } = {}) {
  // (the design's project, from where its file is: one that is not <project>/objects/<name>.js in the workspace's
  // projects folder, or a release's, is refused here, trusted or not, before it runs or a kept build is read, #792)
  const projectDir = designProject(d.js).dir;
  const object = readObject(d);
  set = variantSet(d, object, set);
  const refs = await objectSets(d, object, { trusted }); // other objects' numbers, when it reads them
  // "printer" in uses: the printer the project names (a release's project as it was), read as printer.<rule>
  const setName = (u) => ruleSetOf(u, d.project, d.tree ? path.join(d.tree, 'projects', d.project) : undefined);
  const printer = (object.uses || []).includes('printer') ? setName('printer') : undefined;
  const sets = {
    ...(d.rulesDir
      ? Object.fromEntries(
          (object.uses || [])
            .filter((u) => !isObjectRef(u))
            .map((u) => [setName(u), loadRuleSet(setName(u), d.rulesDir)]),
        )
      : {}),
    ...refs.sets,
  }; // a release's own rules
  const display = mirror ? object.mirror || {} : {};
  let resolved;
  try {
    resolved = resolve(object, { set, sets, display, printer });
  } catch (e) {
    throw located(e, d.json, 'var');
  } // mirror: lighter for the display
  const { values, entries, deps, units } = resolved;
  // (each printer.<rule> says which printer it stands for, for cad why, cad rules and the rules sheet to show; a
  // workspace's own rules/printer.json stands for itself)
  if (printer && printer !== 'printer') for (const e of entries) if (e.name.startsWith('printer.')) e.printer = printer;
  for (const [n, x] of Object.entries(refs.extra)) Object.assign(values[n], x);
  const files = layoutsOf(d, object);
  if (object.layouts) values.layouts = object.layouts; // older designs kept layouts in their .json
  if (Object.keys(files).length)
    values.layouts = Object.fromEntries(
      Object.entries(files).map(([n, l]) => [n, { ...l, keys: keys(l), width: width(l), depth: depth(l) }]),
    );
  // Optimised layouts: a "type": "problem" variable picks a problem in the project's problems/; the design gets the
  // one it picked as v.problems[name] (lib/optimise.mjs), optimised the first time and cached after
  const problems = await problemsOf(d, object, values);
  if (Object.keys(problems).length) values.problems = problems;

  // The cache: everything the build is made from. A hit skips running the design (and its booleans) altogether.
  // What the design reads of its .json is its values, resolved, and its parts' names and roles: a rule's words, a
  // label, a note or the version change nothing it builds, so they aren't in the key
  const ruleText = [
    ...(object.uses || []).map((u) => JSON.stringify(sets[setName(u)] || sets[u] || loadRuleSet(setName(u)))),
    JSON.stringify(refs.extra),
  ];
  // (and whether it is printed: a reference's holes, or a board's, made by its fab, are drawn with no hole
  // compensation, lib/fixings.mjs)
  const reference = ['reference', 'board'].includes(object.role),
    reads = {
      values,
      parts: object.parts,
      engine: object.engine,
      mirror: object.mirror,
      ...(reference ? { reference } : {}),
    };
  // (v.frames reads the workspace's own profile sets, or a release's own: a build is made from them too, lib/frames.mjs)
  const framed = framesContext(d.rulesDir || RULE_DIRS[0]);
  const key = crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        CACHE_VERSION,
        buildSalt(),
        framed.hash,
        object.engine === 'pcb' ? engineId() : booleans(object),
        readOwnText(d.js),
        reads,
        ruleText,
        files,
        Object.values(problems).map((p) => p.hash),
        set,
        display,
      ]),
    )
    .digest('hex');
  const hit = path.join(CACHE(), `${key}.v${CACHE_VERSION}.json`);
  // (a build that called v.fixings is also made from the workspace's thread sets, its printer and material: it holds
  // while those stand, and is known by them too, so what is kept by a build's hash, an overlap, follows a changed pilot.
  // Likewise the files the design imported: a kept build holds while they read the same, and is known by them)
  let fx = null;
  const fixed = () => (fx ||= fixingsContext(d, object.material)),
    // (v.fixings as this object has it: a reference is not printed)
    bound = () => ({ ...fixed().context, ...(reference ? { printed: false } : {}) }),
    known = (f, imported, project) => {
      const more =
        (f || '') +
        (imported && Object.keys(imported).length ? JSON.stringify(imported) : '') +
        (project ? `project ${project}` : '');
      return more
        ? crypto
            .createHash('sha256')
            .update(key + more)
            .digest('hex')
        : key;
    };
  // (a design that would be run in the sandbox is given the run's refusals of a link before its kept build is looked
  // at, as it is before it runs: one reached through a link out of its project, a folder it may read holding a link
  // out of the workspace, and a link anywhere in its project to what it may not read. A build kept from an earlier
  // cad, from before the link was put in, or by a run outside the sandbox, is not its result; issue #762)
  if (host.name === 'node' && !runsHere(trusted)) {
    const linked = linkedDesign(d.js);
    if (linked) throw linked;
    noLinksOut([d.dir, projectDir, RULE_DIRS[0], d.rulesDir]);
    const out = projectLinkOut(d.js, { board: object.engine === 'pcb' });
    if (out) throw out;
  }
  const kept = (!env.CAD_NO_CACHE && readCacheJson(hit)) || null; // (one cut short or spoiled: a miss, made again)
  const keptImports =
    kept && kept.imports && typeof kept.imports === 'object' && !Array.isArray(kept.imports)
      ? importHashes(Object.keys(kept.imports))
      : null;
  // (a sandboxed design's build holds only while every file of its project reads the same, design-reads.mjs, except
  // cad's own plain assemblies/*.json files, counted by name, which no design can read)
  const keptParts =
    kept &&
    sameHashes(keptImports, kept.imports) &&
    (!kept.fixed || kept.fixed === fixed().hash) &&
    (kept.project == null || kept.project === projectDigest(projectDir, OWN_WRITES))
      ? unpackParts(kept.parts)
      : null; // (parts that don't unpack: a miss, made again)
  if (keptParts) {
    const c = kept;
    try {
      host.touch(hit);
    } catch {
      // (marked as recently used, so kept when the cache is pruned: only slower if it can't be)
    }
    for (const e of entries) if (c.used.includes(e.name)) e.used = true;
    const parts = keptParts;
    if (c.circuit) Object.assign(values, (await pcbEngine()).outputs(c.circuit, c.matrix));
    return {
      object,
      values,
      entries,
      deps,
      units,
      parts,
      polygons: parts.flatMap((p) => p.polygons),
      triangles: parts.flatMap((p) => p.triangles),
      cached: true,
      hash: known(c.fixed, keptImports, c.project),
      imports: Object.keys(keptImports),
      reads: readsOf(d, {
        imports: Object.keys(keptImports),
        fixings: !!c.fixed,
        frames: !!c.frames,
        also: refs.files,
        framed,
        fixed,
      }),
      ...(c.fixings ? { fixings: c.fixings } : {}),
      ...(Array.isArray(c.seats) ? { seats: c.seats } : {}),
      ...(Array.isArray(c.pins) ? { pins: c.pins } : {}),
      ...(c.mechanism ? { mechanism: c.mechanism } : {}),
      ...(c.circuit ? { circuit: c.circuit, matrix: c.matrix, ...(c.source ? { source: c.source } : {}) } : {}),
    };
  }

  // A design runs in a sandbox (sandbox.mjs: another process that can't write files, start programs or reach the
  // network), a board design with the board engine there, unless the workspace trusts its designs (runsHere, above)
  const pcb = object.engine === 'pcb' ? await pcbEngine() : null;
  let parts,
    board = null,
    read,
    imported = [], // the files of the workspace the design imported (paths inside it, forward slashes)
    mechanism = null,
    project = null, // (a sandboxed design's: the hash of its project's files, as they read before it ran and after)
    fixings = null,
    seats = null, // what v.shapes' seat helpers drew (lib/designshapes.mjs), as findings
    pins = null, // the snap pins it drew itself (lib/fixings.mjs), by their figures, which cad check holds to their strain
    mounted = false;
  const optional = Object.keys(object.mirror || {}); // inputs only the on-screen copy has: main may ask for them when they aren't there
  // (a sandboxed design's code as the tool reads it, before the run: its stages and routes are kept for that code alone)
  const sandboxedRun = !runsHere(trusted),
    code = sandboxedRun ? designCode(d.js, projectDir) : null,
    stages = stageStore(d, code, sandboxedRun),
    routes = pcb && sandboxedRun ? routeStore(d, code) : null;
  if (sandboxedRun) {
    // The sandbox may read the whole workspace, and follows a link out of it: so the folders this design may read (its
    // project, the rule sets) are looked through first, once a run, and a link that leads out is refused by its name
    noLinksOut([d.dir, projectDir, RULE_DIRS[0], d.rulesDir]);
    const before = projectDigest(projectDir, OWN_WRITES); // (after noLinksOut: no link in the project leads out of it)
    let until; // (the design's time limit, here as in its sandbox, where a limit that isn't a number is refused)
    try {
      until = Date.now() + designLimits().timeout * 1000;
    } catch (e) {
      throw located(e, d.js, 'design.limit');
    }
    const r = await host
      .runDesign({
        d,
        values,
        meta: object.parts || {},
        engine: booleans(object),
        optional,
        stages,
        bound: { frames: framed, fixings: bound() },
        board: pcb ? { routes } : null,
      })
      .catch((e) => {
        throw syntaxAt(e, d);
      });
    ({ parts, read, mechanism, fixings, seats, pins } = r);
    // What it imported, as the tool finds it: the files its code names by a path, and those the import hooks noted
    // (r.imports: the hooks' notes, not the reply's own list, which sandbox.mjs only checks against them), an import
    // whose path is built as it runs among them. And the build is kept only under its project as a whole, read before
    // the run and after: a file it reached that neither list names still makes it again, except cad's own plain
    // assemblies/*.json files, counted by name alone, which no design can read.
    imported = [...importsIn(d.js, projectDir), ...(r.imports || []).map((f) => path.resolve(projectDir, f))].map(
      inWorkspace,
    );
    const after = projectDigest(projectDir, OWN_WRITES);
    project = before && before === after ? after : false; // (false: changed as it ran, or unreadable: not kept)
    // The stages and routes it handed back are kept only for the code they were made by: the design's code reads after
    // the run as it did before (the folder they go in is named by it), and every file of its project the import hooks
    // noted is one that code names, not one reached by a path built as it ran, which no reading of the code can tell
    // before the next run (so a design that imports so keeps none; issue #746)
    const codeAfter = designCode(d.js, projectDir);
    if (code && codeAfter?.digest === code.digest && (r.imports || []).every((f) => code.imports.includes(f))) {
      stages?.keep();
      routes?.keep();
    }
    if (pcb) {
      board = r.board;
      mounted = r.mounted;
      parts = await boardBuild(pcb, board, values, object, d, until);
    }
  } else {
    mayRunHere(d, trusted);
    flexures.laminaCache(stages);
    const mod = await host.loadModule(d.js).catch((e) => {
      // a fresh copy after each edit
      // Designs import JSCAD themselves, so it has to be installed where they are (it's the workspace's dependency)
      if (e.code === 'ERR_MODULE_NOT_FOUND' && /@jscad\/modeling/.test(e.message))
        throw new Error(`designs need JSCAD in the workspace: npm install @jscad/modeling (in ${wsRoot()})`);
      if (/import statement outside a module/.test(e.message))
        throw new Error(`designs are ES modules: set "type": "module" in ${path.join(wsRoot(), 'package.json')}`);
      throw syntaxAt(located(e, d.js, 'design.run'), d);
    });
    if (typeof mod.main !== 'function') throw new Error(`${path.relative(wsRoot(), d.js)} has no exported main(v)`);
    const ops = await shapes.ops(booleans(object)),
      df = (await import('./fixings.mjs')).designFixings({ ...bound(), ops }, flexures), // (loaded when a design is run here: the sandbox's runner has its own)
      ds = designShapes(shapes, { printer: fixed().context.printer });
    // v.pcb.mountHole('M2', ...) reads the workspace's thread sets, as v.fixings does: such a build is known by them
    // too. (mount is its old name, kept for one release, and bound the same.)
    const boundHole = (thread, x, y, o = {}) => {
      mounted = true;
      return pcb.mountHole(thread, x, y, { sets: fixed().context.sets, ...o });
    };
    const engine = pcb ? { ...pcb, mountHole: boundHole, mount: boundHole } : null;
    const w = watch(
      values,
      {
        shapes: ds.shapes,
        flexures: df.flexures, // (its snapPin recorded, as v.fixings' is)
        gears,
        motors,
        frames: designFrames(framed),
        fixings: df.fixings,
        ops,
        ...(engine ? { pcb: engine } : {}),
      },
      optional,
    );
    read = w.read;
    let made;
    try {
      ({ shapes: made, mechanism } = unpack(await mod.main(w.v)));
    } catch (e) {
      throw Object.assign(located(e, d.js, 'design.run'), { line: lineOf(e, pathToFileURL(d.js).href) || undefined });
    }
    if (pcb) {
      // a circuit board: tscircuit builds it, and the bare board is its one part
      const { board: b, matrix, clone } = made && made.board ? made : { board: made }; // clone: a cloned board's { circuit, arranged }, for its checks
      board = { circuit: await pcb.render(b), ...(matrix ? { matrix } : {}), ...(clone ? { source: clone } : {}) };
      parts = await boardBuild(pcb, board, values, object, d);
    } else
      try {
        parts = named(made, object.parts || {});
      } catch (e) {
        throw located(e, d.js, 'design.run');
      }
    if (df.used()) fixings = df.found();
    if (ds.used()) seats = ds.found();
    if (df.pins().length) pins = df.pins();
    imported = ((await host.importsOf?.(d.js)) || []).map(inWorkspace); // (after main: it may import as it runs)
  }
  for (const e of entries) if (read.has(e.name)) e.used = true;
  // (read after the run: a helper saved while the design ran is then read as it is now, and the build kept under it,
  // until the next edit; a window of the run's length, against a cache that otherwise never sees the helper at all)
  const importsNow = importHashes([...new Set(imported)].sort());
  if (importsNow && project !== false && littleEndian && ownCacheFile(hit))
    try {
      clearOldBuilds();
      writeCacheFile(
        hit,
        JSON.stringify({
          used: entries.filter((e) => e.used).map((e) => e.name),
          imports: importsNow,
          ...(project ? { project } : {}),
          parts: parts.map(({ geometry, polygons: pp, triangles, ...p }) => ({
            ...p,
            mesh: packMeshes({ polygons: pp, triangles, solid: faces(geometry) }),
          })),
          ...(board || {}),
          ...(mechanism ? { mechanism } : {}),
          ...(fixings || seats || mounted ? { fixed: fixed().hash } : {}),
          ...(fixings ? { fixings } : {}),
          ...(seats ? { seats } : {}),
          ...(pins ? { pins } : {}),
          ...(read.has(':frames') ? { frames: true } : {}),
        }),
      );
    } catch {
      // (a cache that can't be written is only slower)
    }
  return {
    object,
    values,
    entries,
    deps,
    units,
    parts,
    polygons: parts.flatMap((p) => p.polygons),
    triangles: parts.flatMap((p) => p.triangles),
    hash: known(
      fixings || seats || mounted ? fixed().hash : null,
      importsNow && project !== false ? importsNow : { [crypto.randomUUID()]: 'unread' }, // (one not read: known by no other build)
      project,
    ),
    imports: [...new Set(imported)].sort(),
    reads: readsOf(d, {
      imports: [...new Set(imported)].sort(),
      fixings: !!(fixings || seats || mounted),
      frames: read.has(':frames'),
      also: refs.files,
      framed,
      fixed,
    }),
    ...(fixings ? { fixings } : {}),
    ...(seats ? { seats } : {}),
    ...(pins ? { pins } : {}),
    ...(board || {}),
    ...(mechanism ? { mechanism } : {}),
  };
}

// A kept build's parts as the build has them: each part's meshes unpacked (packed.mjs), its solid made from its faces
// again. Null where they don't hold together (a file spoiled, or not of this form), which is a miss.
function unpackParts(list) {
  if (!littleEndian || !Array.isArray(list)) return null;
  try {
    return list.map(({ mesh, ...p }) => {
      const m = unpackMeshes(mesh);
      if (!m.polygons || !m.triangles || !m.solid) throw new Error('a part without its meshes');
      return { ...p, polygons: m.polygons, triangles: m.triangles, geometry: fromFaces(m.solid) };
    });
  } catch {
    return null;
  }
}
// The builds an older version of the tool kept (named otherwise: <key>.json, or another version's <key>.v<n>.json) are
// read by no one now: removed once a run, before the first build is kept (only plain files of the workspace's own
// folder, never through a link). The whole cache is held to its size as each file is written (cache-file.mjs).
const oldBuildsCleared = new Set(); // (each workspace's cache once)
function clearOldBuilds() {
  if (oldBuildsCleared.has(CACHE())) return;
  oldBuildsCleared.add(CACHE());
  const mine = `.v${CACHE_VERSION}.json`;
  for (const f of host.list(CACHE()))
    if (f.endsWith('.json') && !f.endsWith(mine) && ownCacheFile(path.join(CACHE(), f)))
      try {
        host.remove(path.join(CACHE(), f));
      } catch {
        // (left for another run)
      }
}

// A design's own folder of stages or routes keeps its most recently used files, about `keep` of them
function prune(dir, keep) {
  if (Math.random() > 0.05) return; // now and then is enough
  const files = host
    .list(dir)
    .map((f) => {
      const p = path.join(dir, f);
      return { p, t: host.mtime(p) };
    })
    .sort((a, b) => b.t - a.t);
  for (const { p } of files.slice(keep)) host.remove(p);
}

// The rules of the printer a build is checked against (the project's, else the workspace's), resolved
export const printer = (b, d) => {
  const n = printerOf(d.project);
  return b.values[n] || resolve({ uses: [n] }).values[n];
};

// Only some parts: --part cap (by name), the real parts without supports, or what the mirror shows (no supports, and
// no parts marked mirror: false).
/**
 * A build with only some of its parts: one named, the real parts without supports, or what the mirror shows.
 * @param {any} b the build @param {{ part?: string, noSupports?: boolean, forMirror?: boolean }} [options]
 * @returns {any} the build with those parts, their polygons and triangles
 */
export function pick(b, { part, noSupports = false, forMirror = false } = {}) {
  let parts = b.parts;
  if (part) {
    parts = parts.filter((p) => p.name === part);
    if (!parts.length) throw new Error(`no part "${part}" (parts: ${b.parts.map((p) => p.name).join(', ')})`);
  }
  if (noSupports || forMirror) parts = parts.filter((p) => p.role !== 'support');
  if (forMirror) parts = parts.filter((p) => p.mirror !== false);
  return { ...b, parts, polygons: parts.flatMap((p) => p.polygons), triangles: parts.flatMap((p) => p.triangles) };
}

export { lint } from '@rulecad/variables'; // number literals that should be variables

export { jscad };
