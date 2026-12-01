// Measured rules: the figures someone printed and measured, which beat every estimate. Each says where it was measured
// and when, and none is left behind in an example's copy of a kit set: a figure measured for the kit's own printer
// belongs in the kit, so that new workspaces draw with it too (issue #423: the fit test plate's two fits sat only in
// the bench example's copy of x1c.json, under names the kit lacked).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const kitDir = fileURLToPath(new URL('..', import.meta.url));
const root = path.join(kitDir, '..', '..');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const kit = Object.fromEntries(
  fs
    .readdirSync(kitDir)
    .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json'].includes(f))
    .map((f) => [f.replace(/\.json$/, ''), read(path.join(kitDir, f))]),
);
const measured = (set) => Object.entries(set.rules || {}).filter(([, r]) => r.kind === 'measured');

// Every copy of a kit set kept in the repository's examples and workspace templates
function copies() {
  const found = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (path.basename(dir) === 'rules' && e.name.endsWith('.json') && kit[e.name.replace(/\.json$/, '')])
        found.push({ file: path.relative(root, p), name: e.name.replace(/\.json$/, ''), set: read(p) });
    }
  };
  for (const d of ['examples', 'packages/create-rulecad/template', 'packages/cad/templates'])
    if (fs.existsSync(path.join(root, d))) walk(path.join(root, d));
  return found;
}

test('every measured rule in the kit says where it was measured and on what day', () => {
  const all = Object.entries(kit).flatMap(([name, set]) => measured(set).map(([k, r]) => [`${name}.${k}`, r]));
  assert.ok(all.length >= 3, 'the kit holds the fit test plate and fit bar measurements');
  for (const [at, r] of all) {
    assert.ok(typeof r.source === 'string' && r.source.trim().length > 10, `${at}: says which test print measured it`);
    assert.match(r.checked ?? '', /^\d{4}-\d{2}-\d{2}$/, `${at}: the day it was measured, as YYYY-MM-DD`);
    assert.ok(!Number.isNaN(Date.parse(r.checked)), `${at}: ${r.checked} is a real day`);
    assert.ok(r.checked <= new Date().toISOString().slice(0, 10), `${at}: measured on a day that has come`);
    assert.match(
      r.source,
      /\b20\d\d-\d\d-\d\d\b|MEASURE\.md row \d+/,
      `${at}: its source names the day or the sheet's row`,
    );
  }
});

test("the fit test plate's two fits are in the kit's x1c as measured, under the kit's names", () => {
  const r = kit.x1c.rules;
  assert.equal(r.slide_gap?.kind, 'measured');
  assert.equal(r.slide_gap.value, 0.4);
  assert.match(r.slide_gap.source, /fit test plate/i);
  assert.equal(r.snap_clearance.kind, 'measured');
  assert.equal(r.snap_clearance.value, 0.05);
  assert.match(r.snap_clearance.source, /fit test plate/i);
  assert.equal(r.pin_gap, undefined, "the plate's pin gap is the kit's snap_clearance, not a second name for it");
});

test("no example's copy of a kit set holds a measured figure the kit lacks, or lacks one the kit holds", () => {
  // (the bench kept a copy of x1c only for the fit test plate's two figures; with them in the kit it was the kit's word
  // for word, and went, so the bench's designs read the kit's x1c as new workspaces do)
  const found = copies();
  for (const { file, name, set } of found) {
    for (const [k, r] of measured(set)) {
      const mine = kit[name].rules[k];
      assert.ok(mine, `${file}: ${k} is measured here but missing from the kit's ${name}: move it into packages/rules`);
      assert.equal(
        mine.kind,
        'measured',
        `${file}: ${k} is measured here but the kit's ${name} has it as ${mine.kind}`,
      );
      assert.deepEqual(mine.value, r.value, `${file}: ${k} is measured here as ${r.value}, the kit has ${mine.value}`);
    }
    for (const [k, r] of measured(kit[name]))
      assert.deepEqual(set.rules?.[k]?.value, r.value, `${file}: lacks the kit's measured ${name}.${k} (${r.value})`);
  }
});

test('the launcher reads the fit test plate through the kit names', () => {
  const inline = fs.readFileSync(path.join(root, 'examples/bench/projects/launcher/objects/inline.json'), 'utf8');
  assert.ok(!/x1c\.pin_gap\b/.test(inline), 'inline.json reads no x1c.pin_gap: the kit calls it snap_clearance');
  assert.ok(/x1c\.slide_gap\b/.test(inline), 'inline.json reads x1c.slide_gap');
  assert.ok(/x1c\.snap_clearance\b/.test(inline), 'inline.json reads x1c.snap_clearance');
});
