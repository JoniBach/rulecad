// What cad's slow caches are keyed by (issue #419).
// - An optimisation's densities (.cache/densities) are kept by the solver's code: topopt's file down to its
//   '// ---------- shapes from results ----------' line. The virtual temperature, which decides every result with
//   voids: 'prevented', sat below that line, so a change to it kept the old densities; and the code was hashed with its
//   comments, so rewording one threw away minutes of solving.
// - A lamina's slow stages (.cache/stages) were keyed by flexures' and fea's code only, so an upgrade of manifold-3d
//   or JSCAD, or a change to fixings or gears (which flexures calls), read results the old code had made.
// Run here, in this process, on a workspace of its own.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { remove } from './helpers.mjs';

const MARK = '// ---------- shapes from results ----------';
let ws, optimise, design, topoptText, require;
before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-cache-salts-'));
  fs.writeFileSync(path.join(ws, 'cad.config.json'), '{}');
  // the workspace is found as cad's modules are loaded
  process.env.CAD_WORKSPACE = ws;
  optimise = await import('../lib/optimise.mjs');
  design = await import('../lib/design.mjs');
  topoptText = fs.readFileSync(new URL(import.meta.resolve('@rulecad/topopt')), 'utf8');
  require = createRequire(import.meta.url);
});
after(() => remove(ws));

// topopt's top-level functions, each with its text (down to the next top-level declaration or comment)
function topLevel(text) {
  const out = new Map(),
    lines = text.split('\n');
  let name = null,
    body = [];
  const close = () => name && out.set(name, body.join('\n'));
  for (const line of lines) {
    const m = /^(?:export )?(?:async )?(?:function\*? ?|const |let )([A-Za-z_$][\w$]*)/.exec(line);
    if (m || /^(?:\/\/|\/\*\*|import )/.test(line)) {
      close();
      name = m ? m[1] : null;
      body = [];
    }
    if (name) body.push(line);
  }
  close();
  return out;
}

test("every function topopt's model() calls, and those they call, is in the code the densities are kept by", () => {
  const fns = topLevel(topoptText),
    solver = optimise.densityCode().solver;
  assert.ok(fns.has('model') && fns.has('virtualTemperature'), 'the file is read as functions');
  const reached = new Set(['model']),
    todo = ['model'];
  while (todo.length) {
    // (calls only, outside comments: `spec.voids` and a comment that names a function are not calls)
    const body = fns.get(todo.pop()).replace(/\/\/.*$/gm, '');
    for (const name of fns.keys())
      if (!reached.has(name) && new RegExp(`(?<![.\\w$])${name.replace(/\$/g, '\\$')}\\s*\\(`).test(body)) {
        reached.add(name);
        todo.push(name);
      }
  }
  assert.ok(reached.has('virtualTemperature'), 'model() calls virtualTemperature');
  const missing = [...reached].filter((name) => !new RegExp(`(?:function\\*? ?|const |let )${name}\\b`).test(solver));
  assert.deepEqual(missing, [], `called by model() but below the ${MARK} line`);
});

// densityCode with topopt's file read as `text`, and every other module as it is
const codeWith = (text, seen = []) =>
  optimise.densityCode((m) => {
    seen.push(m);
    return m === '@rulecad/topopt' ? text : fs.readFileSync(new URL(import.meta.resolve(m)), 'utf8');
  });

test('rewording comments in the solver, or adding blank lines, keeps the densities key', () => {
  const problem = { size: [40, 20], volume: 0.4 },
    seen = [],
    was = optimise.densitiesKey(problem, codeWith(topoptText, seen));
  assert.ok(seen.includes('@rulecad/topopt'), "the solver's code is read through the reader given");
  assert.equal(was, optimise.densitiesKey(problem), 'the same as from the file');
  const reworded = topoptText
    .replace('export function model(', '// a new note on the model\n\nexport function model(')
    .replace(' * The virtual temperature (', ' * The virtual temperature, reworded (')
    .replace(/\n(\s*)\/\/ ([^\n]*)/, '\n$1// reworded: $2');
  assert.notEqual(reworded, topoptText);
  assert.equal(optimise.densitiesKey(problem, codeWith(reworded)), was);
});

test('a change to the virtual temperature, or to model(), moves the densities key', () => {
  const problem = { size: [40, 20], volume: 0.4 },
    was = optimise.densitiesKey(problem, codeWith(topoptText));
  const vt = topoptText.replace('{ ks = 1e-4, p = 8 } = {}', '{ ks = 2e-4, p = 8 } = {}');
  assert.notEqual(vt, topoptText, 'the virtual temperature is found');
  assert.notEqual(optimise.densitiesKey(problem, codeWith(vt)), was);
  const m = topoptText.replace('export function model(spec, {', 'export function model(spec, { extra, ');
  assert.notEqual(m, topoptText, 'model() is found');
  assert.notEqual(optimise.densitiesKey(problem, codeWith(m)), was);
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

// feCode with @rulecad/fea's (or its threads') file read as `text`, every other module as it is
const feaWith = (fe, name, text) =>
  fe.feCode((m) => (m === name ? text : fs.readFileSync(new URL(import.meta.resolve(m)), 'utf8')));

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
  // the modules whose code runs a stage (cache.mjs stage()): lamina.mjs, and those it hands a stage to
  const start = ['lamina.mjs', 'checks.mjs', 'bodies.mjs', 'flooded.mjs'].map((f) => path.join(flexures, f));
  for (const f of start) assert.match(fs.readFileSync(f, 'utf8'), /await stage\(/, `${f} runs a stage`);
  const seen = new Set(),
    todo = [...start],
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
  const m3 = fs.readFileSync(require2.resolve('@rulecad/rules/m3.json'), 'utf8'),
    nema17 = fs.readFileSync(require2.resolve('@rulecad/rules/nema17.json'), 'utf8');
  assert.equal(inputs.figures['@rulecad/rules/m3.json'], m3, "fixings' M3 figures are in the key");
  assert.equal(inputs.figures['@rulecad/rules/nema17.json'], nema17, "motors' NEMA 17 figures are in the key");
  const corrected = {
    ...inputs,
    figures: { ...inputs.figures, '@rulecad/rules/m3.json': m3.replace(/"value": ([\d.]+)/, '"value": 99$1') },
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
});
