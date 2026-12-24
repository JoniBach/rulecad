// Each rule set's .mjs module is made from its .json (scripts/rule-modules.mjs, issue #508): the libraries import the
// modules, so one left behind when a set changes would hand them old figures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RULES, dataFiles, outOfStep, ruleModule } from '../../../scripts/rule-modules.mjs';

test('every rule set has its module beside it, made from it as it is now, and no module is left over', () => {
  assert.ok(dataFiles().length > 300, 'the sets are found');
  assert.deepEqual(
    outOfStep().map((w) => `packages/rules/${w.module}: ${w.problem}`),
    [],
    'run `node scripts/rule-modules.mjs` and commit what it writes',
  );
});

test("each module's default export is its .json, figure for figure", async () => {
  for (const f of dataFiles()) {
    const { default: set } = await import(pathToFileURL(path.join(RULES, f.replace(/\.json$/, '.mjs'))).href);
    assert.deepStrictEqual(set, JSON.parse(fs.readFileSync(path.join(RULES, f), 'utf8')), f);
  }
});

test('a changed, missing or stray module is found, and a key no module can hold is refused', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-rule-modules-'));
  try {
    const set = '{ "name": "a", "rules": { "w": { "value": 1 } } }';
    fs.mkdirSync(path.join(dir, 'outlines'));
    fs.writeFileSync(path.join(dir, 'package.json'), '{}');
    fs.writeFileSync(path.join(dir, 'test.mjs'), '');
    fs.writeFileSync(path.join(dir, 'a.json'), set);
    fs.writeFileSync(path.join(dir, 'a.mjs'), ruleModule('a.json', set));
    fs.writeFileSync(path.join(dir, 'outlines/o.json'), '{}');
    assert.deepEqual(
      outOfStep(dir).map((w) => [w.module, w.problem]),
      [['outlines/o.mjs', 'missing']],
    );
    fs.writeFileSync(path.join(dir, 'a.json'), set.replace('1', '2'));
    fs.writeFileSync(path.join(dir, 'gone.mjs'), 'export default {};\n');
    assert.deepEqual(
      outOfStep(dir).map((w) => [w.module, w.problem]),
      [
        ['a.mjs', 'differs'],
        ['outlines/o.mjs', 'missing'],
        ['gone.mjs', 'left over'],
      ],
    );
    // (a line ending written as Windows writes it is the same module)
    fs.writeFileSync(path.join(dir, 'a.mjs'), ruleModule('a.json', set.replace('1', '2')).replace(/\n/g, '\r\n'));
    assert.ok(!outOfStep(dir).some((w) => w.module === 'a.mjs'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.throws(() => ruleModule('b.json', '{ "rules": { "__proto__": { "value": 1 } } }'), /__proto__/);
});

test('the package ships the modules, and exports both forms of a set', () => {
  const pj = JSON.parse(fs.readFileSync(path.join(RULES, 'package.json'), 'utf8'));
  assert.ok(pj.files.includes('*.mjs') && pj.files.includes('outlines/*.mjs'), 'the modules are in "files"');
  assert.ok(pj.files.includes('!test.mjs'), "the sets' own test is not");
  assert.equal(pj.exports['./*'], './*', 'm3.json and m3.mjs are both exported');
});
