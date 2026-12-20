// The gearbox the arm and the leg share reads the 6800 bearing from the kit's rule set, bearing-6800.json, through its
// parts' "uses", and no machine's rule set keeps a copy of its figures (issue #476). Before it, arm.json and leg.json
// each held bearing_bore, bearing_outer and bearing_width, typed from bearing-6800.json under a note that a set holding
// words ("type": "radial") could not be read through uses; @rulecad/variables reads such a set, its words as text.
// Held here for every copy: the gearbox's one copy (examples/bench/gearbox), the bench's arm and leg, and the template
// machines made from them (packages/create-rulecad/scripts/machines.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolve } from '@rulecad/variables';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const KIT = path.join(REPO, 'packages/rules');
const json = (file) => JSON.parse(fs.readFileSync(path.join(REPO, file), 'utf8'));
const BEARING = JSON.parse(fs.readFileSync(path.join(KIT, 'bearing-6800.json'), 'utf8'));

// Each copy of the gearbox's parts, with the folder its rule sets are in
const COPIES = [
  { name: 'the gearbox', objects: 'examples/bench/gearbox/objects', rules: 'examples/bench/rules' },
  ...['arm', 'leg'].flatMap((m) => [
    { name: `bench ${m}`, objects: `examples/bench/projects/${m}/objects`, rules: 'examples/bench/rules' },
    {
      name: `template ${m}`,
      objects: `packages/create-rulecad/machines/${m}/projects/${m}/objects`,
      rules: `packages/create-rulecad/machines/${m}/rules`,
    },
  ]),
];
// Every machine's rule set, in each place it is kept
const SETS = [
  ...['arm', 'leg', 'gearbox'].map((s) => `examples/bench/rules/${s}.json`),
  ...['arm', 'leg'].flatMap((m) => [m, 'gearbox'].map((s) => `packages/create-rulecad/machines/${m}/rules/${s}.json`)),
];

// A rule set as cad would find it from a workspace: its own rules/ folder first, then the kit's
const loader = (rules) => (name) => {
  for (const dir of [path.join(REPO, rules), KIT]) {
    const f = path.join(dir, `${name}.json`);
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  }
  return null;
};

/**
 * The rules of a set that are a figure of the 6800 typed again: a plain number, in the unit of one of
 * bearing-6800.json's figures and equal to it, in a rule that says it is the bearing's (its name, words or source name
 * the bearing). A design reads the bearing's figures from the kit's set instead.
 * @param {{ rules: Record<string, any> }} set @returns {string[]}
 */
function bearingCopies(set) {
  const figures = Object.values(BEARING.rules).filter((r) => typeof r.value === 'number');
  return Object.entries(set.rules)
    .filter(
      ([name, r]) =>
        typeof r.value === 'number' &&
        figures.some((f) => f.value === r.value && f.unit === r.unit) &&
        /bearing|6800/i.test(`${name} ${r.rule ?? ''} ${r.source ?? ''}`),
    )
    .map(([name, r]) => `${name} (${r.value} ${r.unit})`);
}

test("the gearbox's parts read the 6800's figures from the kit's set, bearing-6800, through their uses", () => {
  for (const c of COPIES)
    for (const part of ['bridge', 'spindle']) {
      const file = `${c.objects}/${part}.json`,
        o = json(file);
      assert.ok(o.uses.includes('bearing-6800'), `${file} uses bearing-6800`);
      const r = resolve(o, { load: loader(c.rules) });
      // the bearing's figures as the kit's set gives them, its words ("radial") read as text beside them
      assert.equal(r.values['bearing-6800'].type, 'radial', `${file}: the set's words are read too`);
      assert.equal(r.values.width, BEARING.rules.width.value, `${file}: the bearing's width`);
      if (part === 'bridge') {
        assert.equal(r.values.bore, BEARING.rules.bore.value, `${file}: the seat's bore`);
        assert.equal(r.values.outer, BEARING.rules.outer_diameter.value, `${file}: the seat's outside`);
      }
      for (const v of part === 'bridge' ? ['bore', 'outer', 'width'] : ['width'])
        assert.match(String(o.variables[v].value), /^bearing_6800\./, `${file}: ${v} reads the kit's set`);
    }
});

test("no machine's rule set types a figure of the 6800 again", () => {
  const found = SETS.flatMap((f) => bearingCopies(json(f)).map((x) => `${f}: ${x}`));
  assert.deepEqual(found, [], "read the bearing's figures from bearing-6800 (bearing_6800.bore), as the gearbox does");
});

test('a rule set holding the 6800 typed by hand, as arm.json did before issue #476, is found', () => {
  const before = {
    rules: {
      plate: { value: 5, unit: 'mm', rule: "The shoulder housing's plate" },
      bearing_bore: { value: 10, unit: 'mm', rule: "The 6800's bore", source: 'bearing-6800 in @rulecad/rules (NTN)' },
      bearing_width: { value: 5, unit: 'mm', rule: "The 6800's width", source: 'bearing-6800' },
    },
  };
  assert.deepEqual(bearingCopies(before), ['bearing_bore (10 mm)', 'bearing_width (5 mm)']);
});

test("every design of the arm and the leg resolves against its machine's rule sets and the kit's", () => {
  const failed = [];
  for (const c of COPIES.slice(1)) {
    const dir = path.join(REPO, c.objects);
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      try {
        resolve(json(`${c.objects}/${f}`), { load: loader(c.rules) });
      } catch (e) {
        failed.push(`${c.objects}/${f}: ${e.message}`);
      }
    }
  }
  assert.deepEqual(failed, []);
});

test("every design that reads the arm's rule set reads the gearbox's too, which the arm's stack is built on", () => {
  const missing = [];
  for (const dir of ['examples/bench/projects/arm', 'packages/create-rulecad/machines/arm/projects/arm'])
    for (const sub of ['objects', 'assemblies'])
      for (const f of fs.readdirSync(path.join(REPO, dir, sub)).filter((x) => x.endsWith('.json'))) {
        const uses = json(`${dir}/${sub}/${f}`).uses ?? [];
        if (uses.includes('arm') && !uses.includes('gearbox')) missing.push(`${dir}/${sub}/${f}`);
      }
  assert.deepEqual(missing, [], 'add "gearbox" to their uses: rules/arm.json reads gearbox.motor_body and the stack');
});
