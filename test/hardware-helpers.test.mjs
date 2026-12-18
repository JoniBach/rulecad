// The hardware packages take their small helpers from one module (issue #478): fixings' util.mjs, which frames and
// motors import as @rulecad/fixings/internal. Copies of shown, isNum and mm had drifted apart (mm said three decimals
// in one package and two in another; shown wrote NaN as null in two of them), and a fix to one had to be made twenty
// times. This holds every module of frames and motors, and every module of fixings but util.mjs, to declaring none of
// its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const NAMES = ['shown', 'isNum', 'mm'];
// a declaration of one of the names: const, let or var (or a later name in their list, ", mm ="), or a function
const names = NAMES.join('|'),
  declares = new RegExp(
    String.raw`(?:\b(?:const|let|var)\s+|,\s*)(${names})\s*=(?![=>])|\bfunction\s+(${names})\s*\(`,
    'g',
  );

function modules(pkg) {
  const dir = path.join(root, 'packages', pkg);
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.mjs') && f !== 'test.mjs' && !(pkg === 'fixings' && f === 'util.mjs'))
    .map((f) => path.join(dir, f));
}

test('no module of fixings, frames or motors declares its own shown, isNum or mm', () => {
  const found = [];
  for (const pkg of ['fixings', 'frames', 'motors'])
    for (const file of modules(pkg)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(declares)) {
        const line = text.slice(0, m.index).split('\n').length;
        found.push(`${path.relative(root, file)}:${line} declares ${m[1] ?? m[2]}`);
      }
    }
  assert.deepEqual(found, [], `import them from @rulecad/fixings/internal instead:\n${found.join('\n')}`);
});

test('the guard finds a declaration in each form it is written in', () => {
  const hits = (s) => [...s.matchAll(declares)].map((m) => m[1] ?? m[2]);
  assert.deepEqual(hits('const mm = (x) => x;'), ['mm']);
  assert.deepEqual(hits('const r2 = 1,\n  shown = (v) => v;'), ['shown']);
  assert.deepEqual(hits('function isNum(x) {}'), ['isNum']);
  assert.deepEqual(hits("import { mm2 as mm, shown } from '@rulecad/fixings/internal';\nif (mm(1) === shown(2));"), []);
  assert.deepEqual(hits('const mmPerStep = 2, isNumber = 3;'), []);
  assert.deepEqual(hits('f(a, mm(x), shown(y)); if (b, isNum == 2);'), []);
});

test('fixings ships the helpers module under its internal path, with its types', () => {
  const json = JSON.parse(fs.readFileSync(path.join(root, 'packages/fixings/package.json'), 'utf8'));
  assert.deepEqual(json.exports['./internal'], { types: './util.d.mts', default: './util.mjs' });
});
