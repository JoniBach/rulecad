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
