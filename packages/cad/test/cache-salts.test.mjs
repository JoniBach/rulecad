// What cad's slow caches are keyed by (issues #419 and #494).
// - An optimisation's densities (.cache/densities) are kept by the solver's code. That was topopt's file down to its
//   '// ---------- shapes from results ----------' line: the virtual temperature, which decides every result with
//   voids: 'prevented', sat below that line, so a change to it kept the old densities; and the code was hashed with its
//   comments, so rewording one threw away minutes of solving. Since topopt is in modules (#494), it is the modules that
//   decide the densities, by file name: regions.mjs and optimise.mjs and every module they import; draw.mjs, which only
//   draws a result, is not among them.
// - A lamina's slow stages (.cache/stages) were keyed by flexures' and fea's code only, so an upgrade of manifold-3d
//   or JSCAD, or a change to fixings or gears (which flexures calls), read results the old code had made.
// Run here, in this process, on a workspace of its own.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire, builtinModules } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { remove } from './helpers.mjs';
import { KIT_ALLOWED } from '../lib/sandbox-allowed.mjs';

let ws, optimise, design, topoptDir, require;
before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-cache-salts-'));
  fs.writeFileSync(path.join(ws, 'cad.config.json'), '{}');
  // the workspace is found as cad's modules are loaded
  process.env.CAD_WORKSPACE = ws;
  optimise = await import('../lib/optimise.mjs');
  design = await import('../lib/design.mjs');
  topoptDir = path.dirname(fileURLToPath(import.meta.resolve('@rulecad/topopt')));
  require = createRequire(import.meta.url);
});
after(() => remove(ws));

// One of topopt's modules as it is, by its file name
const topoptFile = (file) => fs.readFileSync(new URL(file, import.meta.resolve('@rulecad/topopt')), 'utf8');
// densityCode with some of topopt's modules read as edited (file name: text), every other module as it is; seen
// gathers the names of the modules read
const codeWith = (edited = {}, seen = []) =>
  optimise.densityCode((m) => {
    seen.push(m);
    const file = /^@rulecad\/topopt\/(.+)$/.exec(m)?.[1];
    return file in edited ? edited[file] : optimise.moduleSource(m);
  });
// a module with one piece of its text replaced, failing if the piece is not found
const edit = (file, was, now) => {
  const text = topoptFile(file);
  assert.ok(text.includes(was), `${file} holds ${JSON.stringify(was)}`);
  return { [file]: text.replace(was, now) };
};

// files that decide no result: the finding codes' list, the tests, and the Web Worker entry (worker.mjs, the page's side;
// worker-body.mjs, what runs in the worker; worker-protocol.mjs, their messages), which no key reads
const NOT_RESULTS = ['test.mjs', 'codes.mjs', 'worker.mjs', 'worker-body.mjs', 'worker-protocol.mjs'];

test("the densities are kept by every module of topopt's that decides them, and by none that only draws a result", () => {
  const seen = [];
  codeWith({}, seen);
  const read = seen.filter((m) => m.startsWith('@rulecad/topopt/')).map((m) => m.slice('@rulecad/topopt/'.length));
  // discretise and optimise, and what they call: the model (and the virtual temperature in it), the filters, the
  // method of moving asymptotes and how messages write values
  for (const file of ['regions.mjs', 'optimise.mjs', 'model.mjs', 'filters.mjs', 'mma.mjs', 'words.mjs'])
    assert.ok(read.includes(file), `${file} is in the densities key`);
  assert.ok(!read.includes('draw.mjs'), 'draw.mjs, which only draws a result, is not');
  // every module of the package is one or the other: a module added to topopt is read by one key or the other
  const modules = fs
    .readdirSync(topoptDir)
    .filter((f) => f.endsWith('.mjs') && !NOT_RESULTS.includes(f) && f !== 'topopt.mjs');
  assert.deepEqual(modules.filter((f) => !read.includes(f)).sort(), ['draw.mjs']);
  // and the key reads them as they run: the same as from the files
  const problem = { size: [40, 20], volume: 0.4 };
  assert.equal(optimise.densitiesKey(problem, codeWith()), optimise.densitiesKey(problem));
});

test('rewording comments in the solver, or adding blank lines, keeps the densities key', () => {
  const problem = { size: [40, 20], volume: 0.4 },
    was = optimise.densitiesKey(problem, codeWith());
  const model = topoptFile('model.mjs');
  const reworded = model
    .replace('export function model(', '// a new note on the model\n\nexport function model(')
    .replace(' * The virtual temperature (', ' * The virtual temperature, reworded (')
    .replace(/\n(\s*)\/\/ ([^\n]*)/, '\n$1// reworded: $2');
  assert.notEqual(reworded, model);
  assert.equal(optimise.densitiesKey(problem, codeWith({ 'model.mjs': reworded })), was);
});

test('a change to the virtual temperature, to model(), or to any module the solver imports moves the densities key', () => {
  const problem = { size: [40, 20], volume: 0.4 },
    was = optimise.densitiesKey(problem, codeWith());
  const changed = [
    edit('model.mjs', '{ ks = 1e-4, p = 8 } = {}', '{ ks = 2e-4, p = 8 } = {}'),
    edit(
      'model.mjs',
      'export function model(spec, options = {}) {',
      'export function model(spec, options = { extra: 1 }) {',
    ),
    edit('regions.mjs', 'export function discretise(p) {', 'export function discretise(p, extra) {'),
    edit(
      'mma.mjs',
      'export function mma({ n, m, xmin, xmax, move = 0.5 }) {',
      'export function mma({ n, m, xmin, xmax, move = 0.4 }) {',
    ),
    edit(
      'words.mjs',
      'export const fmt = (n) => String(Number(n.toFixed(2)));',
      'export const fmt = (n) => String(Number(n.toFixed(3)));',
    ),
  ];
  for (const c of changed) assert.notEqual(optimise.densitiesKey(problem, codeWith(c)), was, Object.keys(c)[0]);
});

test('a change to draw.mjs, which only draws a result, keeps the densities key, but not the key of the shape drawn', () => {
  const problem = { size: [40, 20], volume: 0.4 },
    was = optimise.densitiesKey(problem, codeWith());
  const drawn = edit(
    'draw.mjs',
    '{ smooth = 4, iso = 0.5, overhang } = {}',
    '{ smooth = 5, iso = 0.5, overhang } = {}',
  );
  assert.equal(optimise.densitiesKey(problem, codeWith(drawn)), was);
  // the shape's key (and a part's analysis's) reads topopt whole: every module, draw.mjs among them
  const whole = optimise.moduleSource('@rulecad/topopt');
  for (const file of fs.readdirSync(topoptDir).filter((f) => f.endsWith('.mjs') && !NOT_RESULTS.includes(f)))
    assert.ok(whole.includes(topoptFile(file)), `${file} is in the shape's key`);
});

// a package's installed version, wherever npm put it
const installed = (name) => {
  for (const dir of require.resolve.paths(name)) {
    const f = path.join(dir, name, 'package.json');
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')).version;
  }
};
const sourceOf = (name, file) =>
  fs.readFileSync(path.join(path.dirname(require.resolve(name)), file ?? path.basename(require.resolve(name))), 'utf8');

test("a lamina's stages are keyed by fixings' and gears' code and by manifold-3d's and JSCAD's versions", () => {
  const inputs = design.stageInputs();
  assert.equal(inputs.versions['manifold-3d'], installed('manifold-3d'));
  assert.equal(inputs.versions['@jscad/modeling'], installed('@jscad/modeling'));
  const all = inputs.sources.join('\n');
  for (const name of ['@rulecad/flexures', '@rulecad/fea', '@rulecad/fixings', '@rulecad/gears'])
    assert.ok(all.includes(sourceOf(name)), `${name}'s code is in the stages' key`);
  assert.equal(design.stageSaltOf(inputs), design.stageSaltOf(design.stageInputs()), 'the same inputs, the same salt');
});

test("an upgrade of manifold-3d, or an edit to fixings or gears, moves the stages' salt", () => {
  const inputs = design.stageInputs(),
    salt = design.stageSaltOf(inputs);
  const upgraded = { ...inputs, versions: { ...inputs.versions, 'manifold-3d': '99.0.0' } };
  assert.notEqual(design.stageSaltOf(upgraded), salt, 'manifold-3d upgraded');
  const jscad = { ...inputs, versions: { ...inputs.versions, '@jscad/modeling': '99.0.0' } };
  assert.notEqual(design.stageSaltOf(jscad), salt, 'JSCAD upgraded');
  for (const name of ['@rulecad/fixings', '@rulecad/gears']) {
    const text = sourceOf(name),
      edited = { ...inputs, sources: inputs.sources.map((s) => s.replace(text, `${text}\nexport const x = 1;`)) };
    assert.notDeepEqual(edited.sources, inputs.sources, `${name} is found`);
    assert.notEqual(design.stageSaltOf(edited), salt, `${name} edited`);
  }
});

// Issue #711. A kept finite-element (FE) result (.cache/clip, link, mount: fe-key.mjs) was keyed by its inputs and a
// version raised by hand, not by the code of @rulecad/fea that works it out; and a kept build (design.mjs's build key)
// by the helper packages' code but not by the kit's rule sets they read their figures from (@rulecad/rules).

// feCode with @rulecad/fea's (or its threads') file read as `text`, every other module as it is (cad's own, named by
// their path from lib/, too)
const feaWith = (fe, name, text) =>
  fe.feCode((m) =>
    m === name
      ? text
      : fs.readFileSync(
          m.startsWith('./') ? new URL(m, new URL('../lib/', import.meta.url)) : new URL(import.meta.resolve(m)),
          'utf8',
        ),
  );

test("a change to @rulecad/fea's code moves every FE result's key; rewording a comment does not", async () => {
  const fe = await import('../lib/fe-key.mjs'),
    feaText = fs.readFileSync(new URL(import.meta.resolve('@rulecad/fea')), 'utf8'),
    inputs = [[[0, 0, 0]], 1, 2];
  const changed = feaText.replace('export function analyse(', 'export function analyse(extra, ');
  assert.notEqual(changed, feaText, "fea's analyse is found");
  const reworded = feaText
    .replace('export function analyse(', '// a new note\n\nexport function analyse(')
    .replace(/\n(\s*)\/\/ ([^\n]*)/, '\n$1// reworded: $2');
  assert.notEqual(reworded, feaText);
  for (const kind of ['clip', 'link', 'mount']) {
    const was = fe.feKey(kind, inputs);
    assert.equal(
      fe.feKey(kind, inputs, 24, feaWith(fe, '@rulecad/fea', feaText)),
      was,
      `${kind}: the same as from the file`,
    );
    assert.notEqual(fe.feKey(kind, inputs, 24, feaWith(fe, '@rulecad/fea', changed)), was, `${kind}: fea changed`);
    assert.equal(fe.feKey(kind, inputs, 24, feaWith(fe, '@rulecad/fea', reworded)), was, `${kind}: comments reworded`);
  }
  // a motor mount's is solved on the threads backend too
  const threadsText = fs.readFileSync(new URL(import.meta.resolve('@rulecad/fea/threads')), 'utf8'),
    threads = `${threadsText}\nexport const x = 1;`;
  assert.notEqual(
    fe.feKey('mount', inputs, 24, feaWith(fe, '@rulecad/fea/threads', threads)),
    fe.feKey('mount', inputs),
  );
});

// The modules a module imports, by kind: { imports, reexports: [{ from, names }] }, as resolved files or bare names
const require2 = createRequire(import.meta.url);
function importsOf(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, ''),
    from = createRequire(file),
    at = (spec) => (spec.startsWith('.') ? path.resolve(path.dirname(file), spec) : spec);
  const imports = [],
    reexports = [];
  for (const m of text.matchAll(/^(import|export)\s+([^;]*?)\s+from\s+'([^']+)'/gms)) {
    const spec = m[3];
    // (export * hands on every name, so its module is walked as an import is; a named re-export is checked by the
    // names it hands on, as they are spelt where they are used: `b` of `a as b`)
    if (m[1] === 'export' && !/^\*/.test(m[2]))
      reexports.push({
        from: at(spec),
        names: [...m[2].matchAll(/(\w+)(?:\s+as\s+(\w+))?/g)].map((n) => n[2] ?? n[1]),
      });
    else imports.push(at(spec));
  }
  for (const m of text.matchAll(/^import\s+'([^']+)'/gm)) imports.push(at(m[1]));
  for (const m of text.matchAll(/import\(\s*'([^']+)'\s*\)/g)) imports.push(at(m[1]));
  // (a package of the kit's: its file, as the importing module finds it)
  const file2 = (spec) =>
    spec.startsWith('@rulecad/') && !spec.startsWith('@rulecad/rules/') ? from.resolve(spec) : spec;
  return { imports: imports.map(file2), reexports: reexports.map((r) => ({ ...r, from: file2(r.from) })) };
}
const readsRules = (spec) => typeof spec === 'string' && spec.startsWith('@rulecad/rules');

test("no module a lamina's kept stages run imports a figure from @rulecad/rules, so the stages' salt needs none", () => {
  const flexures = path.dirname(require2.resolve('@rulecad/flexures'));
  // the modules whose code runs a stage (cache.mjs stage()): lamina.mjs's kinematics and physics stages, and the
  // frame, body and flood stages it hands on to; and lamina.mjs itself, the pipeline, for every module it imports
  const start = ['kinematics.mjs', 'behaviour.mjs', 'checks.mjs', 'bodies.mjs', 'flooded.mjs'].map((f) =>
    path.join(flexures, f),
  );
  for (const f of start) assert.match(fs.readFileSync(f, 'utf8'), /await stage\(/, `${f} runs a stage`);
  const seen = new Set(),
    todo = [...start, path.join(flexures, 'lamina.mjs')],
    rules = [],
    skipped = [];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const { imports, reexports } = importsOf(f);
    for (const spec of imports) {
      if (readsRules(spec)) rules.push(`${path.relative(flexures, f)} imports ${spec}`);
      else if (path.isAbsolute(spec) && spec.endsWith('.mjs')) todo.push(spec);
    }
    // (a module re-exported, not imported: what it reaches runs only where a stage's module calls a name it hands on)
    for (const r of reexports) skipped.push({ by: f, ...r });
  }
  assert.ok(seen.has(path.join(flexures, 'physics.mjs')), 'the physics is reached');
  assert.ok(
    [...seen].some((f) => f.includes(`${path.sep}fea${path.sep}`)),
    "fea's code is reached",
  );
  assert.deepEqual(rules, [], 'a stage module imports a kit figure');
  // what core.mjs hands on from @rulecad/fixings (snapPin and the like, whose sizes come from @rulecad/rules) is not
  // called by any module a stage runs
  const handedOn = skipped.filter((r) => !path.isAbsolute(r.from) || !seen.has(r.from));
  assert.ok(
    handedOn.some((r) => r.names.includes('snapPin')),
    "core.mjs's re-export of fixings' snapPin is found",
  );
  for (const r of handedOn)
    for (const f of seen) {
      const text = fs
        .readFileSync(f, 'utf8')
        .replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '')
        .replace(/^export\s+\{[^}]*\}\s+from\s+'[^']+';?$/gm, '');
      for (const name of r.names)
        assert.doesNotMatch(
          text,
          new RegExp(`\\b${name}\\b`),
          `${path.relative(flexures, f)} uses ${name}, which reads kit figures`,
        );
    }
});

test('a kept build is keyed by the kit figures its helper packages read: a corrected one builds again', () => {
  const inputs = design.buildInputs(),
    salt = design.buildSaltOf(inputs);
  assert.equal(salt, design.buildSaltOf(design.buildInputs()), 'the same inputs, the same key');
  // (the helpers read the rule sets as the modules made from them, issue #508: the module's text is what is keyed)
  const m3 = fs.readFileSync(require2.resolve('@rulecad/rules/m3.mjs'), 'utf8'),
    nema17 = fs.readFileSync(require2.resolve('@rulecad/rules/nema17.mjs'), 'utf8');
  assert.equal(inputs.figures['@rulecad/rules/m3.mjs'], m3, "fixings' M3 figures are in the key");
  assert.equal(inputs.figures['@rulecad/rules/nema17.mjs'], nema17, "motors' NEMA 17 figures are in the key");
  const corrected = {
    ...inputs,
    figures: { ...inputs.figures, '@rulecad/rules/m3.mjs': m3.replace(/"value": ([\d.]+)/, '"value": 99$1') },
  };
  assert.notDeepEqual(corrected.figures, inputs.figures, 'a figure is changed');
  // every rule set a helper package names in its code (not its tests) is in the key, however it is imported
  for (const name of ['fixings', 'motors', 'frames', 'shapes', 'flexures', 'gears', 'fea']) {
    const dir = path.dirname(require2.resolve(`@rulecad/${name}`));
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.mjs') && x !== 'test.mjs' && !x.startsWith('.')))
      for (const [, spec] of fs
        .readFileSync(path.join(dir, f), 'utf8')
        .replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '')
        .matchAll(/'(@rulecad\/rules\/[^']+)'/g))
        assert.ok(spec in inputs.figures, `${name}/${f} reads ${spec}, which is not in the key`);
  }
  assert.notEqual(design.buildSaltOf(corrected), salt, 'a corrected M3 figure builds again');
  // a set the helpers load only when asked (issue #509), named in their rule-index.mjs and imported nowhere up front:
  // its figures are in the key all the same, and a corrected one builds again
  const m4 = fs.readFileSync(require2.resolve('@rulecad/rules/m4.mjs'), 'utf8');
  assert.equal(inputs.figures['@rulecad/rules/m4.mjs'], m4, "fixings' M4 figures, loaded when asked, are in the key");
  const m4Corrected = {
    ...inputs,
    figures: { ...inputs.figures, '@rulecad/rules/m4.mjs': m4.replace(/"value": ([\d.]+)/, '"value": 99$1') },
  };
  assert.notEqual(design.buildSaltOf(m4Corrected), salt, 'a corrected M4 figure builds again');
});

// Issue #511. A design may import more of the kit than the six helper packages: fea, topopt, robots, printcheck, fit,
// variables, keyboard-layout and versions (lib/sandbox-allowed.mjs). A build made with one of them is made from its
// code, so that code is in every build's key, as the six helpers' is: an upgrade of @rulecad/robots that kept the old
// key would hand back a build the old robots made. And cad's digest, which stands in for the sources where cad is
// installed, records each one's version and holds only while it is the one installed.
test('a kept build is keyed by the code of every package of the kit a design may import: an edit to one builds again', () => {
  const inputs = design.buildInputs(),
    salt = design.buildSaltOf(inputs);
  for (const name of ['@rulecad/fea', '@rulecad/topopt', '@rulecad/robots', '@rulecad/printcheck', '@rulecad/fit'])
    assert.ok(KIT_ALLOWED.includes(name), `${name} is a package a design may import`);
  const modulesOf = (name) => {
    const dir = path.dirname(require2.resolve(name));
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.mjs') && f !== 'test.mjs' && !f.startsWith('.'))
      .map((f) => path.join(dir, f));
  };
  for (const name of KIT_ALLOWED)
    for (const f of modulesOf(name))
      assert.ok(
        inputs.sources.includes(fs.readFileSync(f, 'utf8')),
        `${name}'s ${path.basename(f)} is not in the build key`,
      );
  // an edit to any module of one moves the key (here, one of each package a design could not import before)
  for (const name of KIT_ALLOWED.filter((n) => !/shapes|flexures|gears|motors|frames|fixings/.test(n))) {
    const file = pathToFileURL(modulesOf(name).at(-1)).href,
      seen = [];
    const edited = design.buildInputs((f) => {
      const href = new URL(f, LIB).href,
        text = fs.readFileSync(new URL(href), 'utf8');
      seen.push(href);
      return href === file ? `${text}\nexport const x = 1;` : text;
    });
    assert.ok(seen.includes(file), `${file} is read through the reader given`);
    assert.notEqual(design.buildSaltOf(edited), salt, `${name} edited (${path.basename(file)})`);
  }
  // cad's digest names each one's version as cad finds it, and one made for another version is not read
  const versions = design.digestVersions();
  for (const name of KIT_ALLOWED) {
    assert.ok(
      design.DIGEST_PACKAGES.some(([n, from]) => n === name && from === null),
      `${name} is among the digest's packages`,
    );
    assert.equal(versions[`${name}<@rulecad/cad`], installed(name), `${name}'s version, as installed`);
  }
  const digest = JSON.stringify({ format: 'rulecad.build-digest/1', build: salt, stage: salt, versions });
  assert.deepEqual(design.readDigest(digest, versions), { build: salt, stage: salt });
  assert.equal(design.readDigest(digest, { ...versions, '@rulecad/topopt<@rulecad/cad': '0.0.1' }), null);
});

// Issue #757. A kept build's key held design.mjs, fixings.mjs and frames.mjs of cad's own code, but a build also runs
// through designshapes.mjs (v.shapes), parts.mjs (how parts are named, and their faces handed over and read back),
// packed.mjs (how a kept build's meshes are written and read) and the sandbox's runner (sandbox-run.mjs, which binds v
// for a sandboxed design with its own copy of the binding): a cad upgrade that changed one of them kept every old build.
// A kept FE result's key held @rulecad/fea's code but not cad's own share of the sum (loads.mjs, motors.mjs, and
// optimise.mjs's solidFill), whose versions had to be raised by hand.
const LIB = new URL('../lib/', import.meta.url);
// cad's own '#' imports (package.json "imports"), as Node takes them: one of cad's modules ('./x.mjs'), a package, or
// one of Node's own ('node:x'); a page's bundler takes the browser's stand-ins (lib/web/), which no build here runs
const IMPORTS = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).imports;
const asNode = (spec) => {
  const to = spec.startsWith('#') ? IMPORTS[spec]?.default : null;
  if (!to) return spec;
  if (to.startsWith('./lib/')) return `./${to.slice('./lib/'.length)}`;
  return builtinModules.includes(to) ? `node:${to}` : to;
};
const libFile = (f) => new URL(f, LIB).href;
// buildInputs with some of cad's modules read as edited ({ 'parts.mjs': its new text }), every other as it is
const buildWith = (edits = {}, seen = []) =>
  design.buildInputs((f) => {
    const href = new URL(f, LIB).href,
      name = href.startsWith(LIB.href) ? href.slice(LIB.href.length) : null;
    seen.push(href);
    return name != null && name in edits ? edits[name] : fs.readFileSync(new URL(href), 'utf8');
  });
const edited = (f) => `${fs.readFileSync(new URL(f, LIB), 'utf8')}\nexport const x = 1;`;

test('a change to any cad module that shapes a build moves the build key', () => {
  const seen = [],
    salt = design.buildSaltOf(buildWith({}, seen));
  assert.equal(salt, design.buildSaltOf(design.buildInputs()), 'the same as from the files');
  for (const f of ['designshapes.mjs', 'parts.mjs', 'packed.mjs', 'sandbox-run.mjs', 'fixings.mjs', 'frames.mjs'])
    assert.ok(design.BUILD_MODULES.includes(f), `${f} is in the list`);
  for (const f of ['design.mjs', ...design.BUILD_MODULES]) {
    assert.ok(seen.includes(libFile(f)), `${f} is read through the reader given`);
    assert.notEqual(design.buildSaltOf(buildWith({ [f]: edited(f) })), salt, `${f} edited`);
  }
});

test('a change to a cad module that only checks or reports keeps the build key', () => {
  const salt = design.buildSaltOf(buildWith());
  for (const f of ['loads.mjs', 'motors.mjs', 'errors.mjs', 'sandbox.mjs', 'rules.mjs', 'workspace.mjs'])
    assert.equal(design.buildSaltOf(buildWith({ [f]: edited(f) })), salt, `${f} edited`);
});

// Each of cad's modules a build reaches that is not in its key, and why it may be left out. A module design.mjs or the
// runner comes to import, which is in neither list, fails the test below: put it in design.mjs's BUILD_MODULES if it
// shapes what a build makes, or here with the reason it does not.
const LEFT_OUT = {
  'bytes.mjs':
    "how text and bytes are counted and written as base64 (Node's Buffer, or the same by hand in a browser): the same bytes either way",
  'env.mjs':
    "the environment's settings, read as they are: a setting that changes a build is in its key where it is read",
  'errors.mjs': "a fault's message and line: what a build says when it fails, not what it makes",
  'host.mjs': 'reads the files a build is made from, which are in its key by their text',
  'sandbox.mjs':
    "starts the runner with the request design.mjs made, and hands its reply to parts.mjs; its own code is the sandbox's walls (what a design may read, its time and memory), which decide whether a design runs, not what it makes",
  'sandbox-hooks.mjs':
    "which imports a design may make, and notes them; what it imports is in the key (its project's files by their text, the kit's packages by their code, JSCAD by its version)",
  'sandbox-allowed.mjs':
    "which packages of the kit a design may import: the list decides which packages' code is in the key (buildInputs reads each one's), and is itself none of what a build makes",
  'sandbox-lock.mjs': "takes away the runner's ways out (the network, other processes, files)",
  'sandbox-preload.mjs': "puts sandbox-hooks.mjs's hooks in place in the runner",
  'kept.mjs': 'how much of the stages and routes a run hands back is kept: what is kept, not what is made',
  'cache-file.mjs': 'where and how a kept file is written and read',
  'rules.mjs': 'works out the values a design is given, which are in the key by value',
  'expressions.mjs':
    "works out one figure of a printer's set whose others do not all work out, for an assembly's checks to name (printer.mjs's figure); a build is refused such a set, and reads the values @rulecad/variables worked out",
  'workspace.mjs': "the workspace's folders and settings",
  'frames-context.mjs': "reads the workspace's own frame sets, whose files are in the key by their text",
  'layout.mjs': 'reads the layouts a design is given, which are in the key by value (v.layouts)',
  'optimise.mjs':
    "optimises the problems a design is given, which are in the key by their result's hash (itself made from the solver's code and optimise.mjs's own)",
  'versions.mjs': "releases, and the board engine's name, which is in a board's key itself (engineId)",
  'design-reads.mjs':
    'which files a design read, and their digest: the key and a kept build hold those files by their text',
  'names.mjs': 'which names are allowed',
  'programs.mjs': "how long node may take to find a syntax error's line (issue #812): such a design makes no build",
  'board-work.mjs': "runs the board engine's solids and checks in a thread: the engine is in a board's key (engineId)",
  'kit-sets.mjs':
    "loads every rule set frames, fixings and motors can load, before a design runs (issue #509): those sets are in the key by their text (kitFigures reads each package's rule-index.mjs), so whether one was loaded changes no build",
};
// The packages those modules import: the kit's helper packages a design calls are in the key by their code
// (buildInputs), JSCAD by its version, the board engine by engineId; these are not, and why. (None now: variables and
// versions were left out, for what cad's own modules use them for, until a design could import them itself, issue
// #511. Their code is in the key with every other package of the kit a design may import, as the test above holds.)
const PACKAGES_LEFT_OUT = {};
const PACKAGES_KEYED = ['@jscad/modeling', '@rulecad/pcb'];
// cad's own modules a module names (imports, and starts by its path), and the packages it imports
function namedBy(file) {
  const text = fs.readFileSync(new URL(file, LIB), 'utf8').replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');
  const specs = [
    ...[...text.matchAll(/^(?:import|export)\s+[^;]*?\s+from\s+'([^']+)'/gms)].map((m) => m[1]),
    ...[...text.matchAll(/^import\s+'([^']+)'/gm)].map((m) => m[1]),
    ...[...text.matchAll(/import\(\s*'([^']+)'\s*\)/g)].map((m) => m[1]),
    ...[...text.matchAll(/new URL\(\s*'(\.\/[\w-]+\.mjs)'/g)].map((m) => m[1]),
    ...[...text.matchAll(/path\.join\(\s*here,\s*'([\w-]+\.mjs)'\s*\)/g)].map((m) => `./${m[1]}`),
  ].map(asNode);
  return {
    own: [...new Set(specs.filter((s) => s.startsWith('./')).map((s) => s.slice(2)))],
    packages: [...new Set(specs.filter((s) => !s.startsWith('.') && !s.startsWith('node:')))],
  };
}

test("every cad module a build runs through is in its key, or left out for a reason: a new one can't slip by", () => {
  const keyed = new Set(['design.mjs', ...design.BUILD_MODULES]);
  for (const f of keyed) assert.ok(!(f in LEFT_OUT), `${f} is both keyed and left out`);
  const helpers = design.buildInputs().sources;
  // (from design.mjs, and from the modules sandbox.mjs starts the runner with)
  const starts = ['design.mjs', ...namedBy('sandbox.mjs').own.filter((f) => /^sandbox-(?:run|preload)\.mjs$/.test(f))];
  assert.ok(starts.includes('sandbox-run.mjs') && starts.includes('sandbox-preload.mjs'), 'the runner is found');
  const seen = new Set(),
    todo = [...starts],
    unlisted = [],
    reached = new Set();
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    if (!keyed.has(f)) {
      if (!(f in LEFT_OUT)) unlisted.push(f);
      continue; // (left out: what it imports in turn is its own business)
    }
    const { own, packages } = namedBy(f);
    todo.push(...own);
    for (const p of packages) {
      reached.add(p);
      if (p in PACKAGES_LEFT_OUT || PACKAGES_KEYED.includes(p)) continue;
      // a kit helper package: its entry's code is in the key
      assert.ok(helpers.includes(sourceOf(p)), `${f} imports ${p}, whose code is not in the build key`);
    }
  }
  assert.deepEqual(
    unlisted,
    [],
    'a module a build runs through is neither in BUILD_MODULES nor left out with a reason',
  );
  for (const f of design.BUILD_MODULES) assert.ok(seen.has(f), `${f} is in the list but no build reaches it`);
  const stale = Object.keys(LEFT_OUT).filter((f) => !seen.has(f));
  assert.deepEqual(stale, [], 'left out, but no longer reached (take it off the list)');
  for (const p of Object.keys(PACKAGES_LEFT_OUT)) assert.ok(reached.has(p), `${p} is no longer imported`);
});

// feCode with some of cad's modules (or fea's) read as edited, every other as it is
const feWith = (fe, edits = {}) =>
  fe.feCode((m) =>
    m in edits
      ? edits[m]
      : fs.readFileSync(m.startsWith('./') ? new URL(m, LIB) : new URL(import.meta.resolve(m)), 'utf8'),
  );
// a module's text with a line added at the top of one of its top-level functions' bodies
const inFunction = (m, name) => {
  const text = fs.readFileSync(new URL(m, LIB), 'utf8'),
    out = text.replace(new RegExp(`(\\nexport function ${name}\\([^]*?\\) \\{\\r?\\n)`), '$1  const extra = 1;\n');
  assert.notEqual(out, text, `${m}'s ${name} is found`);
  return out;
};

test("a change to cad's own code that feeds an FE sum moves that result's key; a check's change does not", async () => {
  const fe = await import('../lib/fe-key.mjs'),
    inputs = [[[0, 0, 0]], 1, 2],
    kinds = ['clip', 'link', 'mount'],
    keys = (edits) => Object.fromEntries(kinds.map((k) => [k, fe.feKey(k, inputs, 24, feWith(fe, edits))])),
    was = keys({});
  assert.deepEqual(was, Object.fromEntries(kinds.map((k) => [k, fe.feKey(k, inputs)])), 'the same as from the files');
  const moves = (edits, which, why) => {
    const now = keys(edits);
    for (const k of kinds) (which.includes(k) ? assert.notEqual : assert.equal)(now[k], was[k], `${why}: ${k}`);
  };
  moves({ './loads.mjs': inFunction('./loads.mjs', 'clipStress') }, ['clip'], 'clipStress changed');
  moves({ './loads.mjs': inFunction('./loads.mjs', 'linkFE') }, ['link'], 'linkFE changed');
  moves({ './motors.mjs': inFunction('./motors.mjs', 'mountFE') }, ['mount'], 'mountFE changed');
  moves({ './optimise.mjs': inFunction('./optimise.mjs', 'solidFill') }, kinds, 'solidFill changed');
  // a check, which reads the results but is not part of them
  moves({ './loads.mjs': inFunction('./loads.mjs', 'loadChecks') }, [], 'loadChecks changed');
  moves({ './motors.mjs': inFunction('./motors.mjs', 'motorChecks') }, [], 'motorChecks changed');
  // a comment reworded in the code that is keyed
  const loads = fs.readFileSync(new URL('./loads.mjs', LIB), 'utf8'),
    reworded = loads.replace('export function clipStress(', '// a new note\n\nexport function clipStress(');
  assert.notEqual(reworded, loads);
  moves({ './loads.mjs': reworded }, [], 'a comment added');
});

// What a kept FE result's sum may run through outside the code its key holds, and why: where it is kept
const FE_LEFT_OUT = {
  './cache-file.mjs': 'where and how the result is written and read',
  './fe-key.mjs': 'the name it is kept under',
  './workspace.mjs': 'the folder it is kept in',
  './env.mjs': 'whether it is kept at all (CAD_NO_CACHE)',
};
test("every function of cad's own an FE sum runs is in its key, and every module it calls is keyed or left out", async () => {
  const fe = await import('../lib/fe-key.mjs'),
    { topLevel: declaredIn } = await import('../lib/code-text.mjs');
  for (const [kind, modules] of Object.entries(fe.FE_CAD)) {
    const listed = new Map(Object.entries(modules).map(([m, names]) => [m, new Set(names)])),
      todo = Object.entries(modules).flatMap(([m, names]) => names.map((n) => [m, n])),
      done = new Set(),
      missing = [];
    while (todo.length) {
      const [m, n] = todo.pop();
      if (done.has(`${m} ${n}`)) continue;
      done.add(`${m} ${n}`);
      const text = fs.readFileSync(new URL(m, LIB), 'utf8'),
        all = declaredIn(text),
        imported = {};
      for (const i of text.matchAll(/^import\s+\{([^}]*)\}\s+from\s+'([^']+)'/gm))
        for (const part of i[1].split(',')) {
          const [a, b] = part.trim().split(/\s+as\s+/);
          if (a) imported[b ?? a] = { from: asNode(i[2]), name: a };
        }
      // (a name used, not an object's key of that name: { material: … })
      const body = all
        .get(n)
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/([{,]\s*)[\w$]+\s*:(?!:)/g, '$1');
      const uses = (name) => new RegExp(`(?<![.\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`).test(body);
      for (const name of all.keys())
        if (name !== n && uses(name)) {
          // (keyed where the declaration that holds it is: a `const` of several names is one)
          const held = [...(listed.get(m) ?? [])].some((k) => all.get(k) === all.get(name));
          if (!held) missing.push(`${m} ${name}, used by ${n}`);
          todo.push([m, name]);
        }
      for (const [name, { from, name: theirs }] of Object.entries(imported))
        if (uses(name)) {
          if (FE_LEFT_OUT[from] || from.startsWith('node:')) continue;
          if (from.startsWith('@rulecad/fea')) {
            assert.ok(fe.FE_MODULES[kind].includes(from), `${kind}: ${from} is used but not in its key`);
            continue;
          }
          if (!listed.get(from)?.has(theirs)) missing.push(`${from} ${theirs}, used by ${n}`);
          todo.push([from, theirs]);
        }
    }
    assert.deepEqual(missing, [], `${kind}: cad's code its sum runs, not in its key (fe-key.mjs FE_CAD)`);
  }
});

test("a module's top-level declarations are found by each name they declare, and a missing one is refused", async () => {
  const { topLevel: declaredIn, declarations } = await import('../lib/code-text.mjs');
  const text = [
    "import x from 'y';",
    'const a = 1,',
    '  b = (p) =>',
    '    p + 1;',
    '// a note',
    'export function f(q) {',
    '  const inner = 2;',
    '  return b(q) + inner;',
    '}',
    'export async function g() {}',
  ].join('\n');
  const all = declaredIn(text);
  assert.deepEqual([...all.keys()], ['a', 'b', 'f', 'g']);
  assert.equal(all.get('a'), all.get('b'), 'a `const` of two names is one declaration');
  assert.ok(!all.has('inner'), "a function's own names are not top-level");
  assert.equal(
    declarations(text, ['f', 'b', 'a']),
    'const a = 1,\n  b = (p) =>\n    p + 1;\nexport function f(q) {\n  const inner = 2;\n  return b(q) + inner;\n}',
  );
  assert.throws(() => declarations(text, ['h'], 'm.mjs'), /m\.mjs has no top-level declaration called h/);
});

// Issue #468. The geometry and small solves the kit's libraries share are one module, @rulecad/fea/geom (geom.mjs):
// fea.mjs takes its small solve from it, topopt's regions.mjs its point in a polygon and mma.mjs its small solve, and
// smooth (which a board's build runs) its geometry. A key that read fea.mjs, topopt's solver or smooth alone would keep
// results made by geom.mjs's old code. And a board engine's key read only the top-level modules of @rulecad/pcb, so a
// change to the Gerber writer it ships in vendor/ (issue #853) kept every board built by the old one.
const geomFile = () => fs.realpathSync(fileURLToPath(import.meta.resolve('@rulecad/fea/geom'))),
  geomEdited = () => {
    const text = fs.readFileSync(geomFile(), 'utf8'),
      changed = text.replace('if (!(best >= 1e-300)) return null;', 'if (!(best >= 1e-200)) return null;');
    assert.notEqual(changed, text, "geom.mjs's solve is found");
    return changed;
  };

test("a change to the shared geometry (@rulecad/fea/geom) moves the densities key and every FE result's", async () => {
  assert.match(topoptFile('regions.mjs'), /from '@rulecad\/fea\/geom'/, 'the solver takes geometry from it');
  assert.match(topoptFile('mma.mjs'), /from '@rulecad\/fea\/geom'/);
  const problem = { size: [40, 20], volume: 0.4 },
    was = optimise.densitiesKey(problem, codeWith()),
    geomNow = geomEdited();
  const withGeom = optimise.densityCode((m) => (m === '@rulecad/fea/geom' ? geomNow : optimise.moduleSource(m)));
  assert.notEqual(optimise.densitiesKey(problem, withGeom), was, 'the densities');
  const reworded = fs.readFileSync(geomFile(), 'utf8').replace(/\n(\s*)\/\/ ([^\n]*)/, '\n$1// reworded: $2');
  assert.equal(
    optimise.densitiesKey(
      problem,
      optimise.densityCode((m) => (m === '@rulecad/fea/geom' ? reworded : optimise.moduleSource(m))),
    ),
    was,
    'a comment reworded keeps them',
  );
  const fe = await import('../lib/fe-key.mjs'),
    inputs = [[[0, 0, 0]], 1, 2];
  for (const kind of ['clip', 'link', 'mount'])
    assert.notEqual(
      fe.feKey(kind, inputs, 24, feaWith(fe, '@rulecad/fea/geom', geomNow)),
      fe.feKey(kind, inputs),
      `${kind}: geom.mjs changed`,
    );
});

test("a board engine's key reads every module of @rulecad/pcb (its vendor/ folder too), smooth's and the shared geometry", async () => {
  const { engineId, engineFiles } = await import('../lib/versions.mjs');
  const pcbDir = fs.realpathSync(path.dirname(fileURLToPath(import.meta.resolve('@rulecad/pcb')))),
    files = engineFiles(pcbDir);
  assert.ok(files.includes('pcb.mjs'));
  const vendored = files.filter((f) => f.startsWith('vendor/'));
  assert.ok(vendored.length > 0, `the Gerber writer pcb ships is in it: ${files.join(', ')}`);
  assert.ok(!files.some((f) => /(^|\/)test(\/|\.mjs$)|\.test\.m?js$/.test(f)), `no tests: ${files.join(', ')}`);
  const was = engineId(),
    readWith = (file, text) => (f) => (fs.realpathSync(f) === file ? text : fs.readFileSync(f, 'utf8'));
  assert.equal(
    engineId((f) => fs.readFileSync(f, 'utf8')),
    was,
    'the same as from the files',
  );
  const vendor = path.join(pcbDir, vendored[0]);
  assert.notEqual(
    engineId(readWith(vendor, `${fs.readFileSync(vendor, 'utf8')}\n// changed`)),
    was,
    'a change in vendor/',
  );
  assert.notEqual(engineId(readWith(geomFile(), geomEdited())), was, "a change to fea's geom.mjs");
  const smooth = fs.realpathSync(createRequire(import.meta.resolve('@rulecad/pcb')).resolve('@rulecad/smooth')),
    core = path.join(path.dirname(smooth), 'core.mjs');
  assert.notEqual(
    engineId(readWith(core, `${fs.readFileSync(core, 'utf8')}\n// changed`)),
    was,
    "a change to smooth's",
  );
});
