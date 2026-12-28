// The working figures the packages keep beside the rule sets (FASTEN, JOIN_CHECK, BELT_DEFAULTS and the like) write a
// unit as the rule sets do (issue #550): deg and degC, never the data sheet's ° and °C, which the vocabulary's
// "spellings" list. Every table a module exports is read, so a new one is held to it too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { unitFindings } from '../packages/cad/lib/schema.mjs';

const root = new URL('../packages/', import.meta.url);
const { spellings } = JSON.parse(fs.readFileSync(new URL('rules/vocabulary.json', root), 'utf8'));

// The modules that hold a table of working figures: { name: { value, unit, rule, kind, ... } }
const modules = ['cad/lib/', 'fixings/', 'frames/', 'gears/', 'fea/', 'flexures/', 'printcheck/', 'motors/'].flatMap(
  (dir) =>
    fs
      .readdirSync(new URL(dir, root))
      .filter((f) => f.endsWith('.mjs') && !f.startsWith('test'))
      .map((f) => dir + f)
      .filter((f) => /^export const [A-Z_]+ = /m.test(fs.readFileSync(new URL(f, root), 'utf8'))),
);

test("no working figure a package exports has a unit in the data sheet's spelling", async () => {
  const seen = new Set(),
    wrong = [];
  for (const file of modules) {
    for (const [table, figures] of Object.entries(await import(new URL(file, root).href))) {
      if (!/^[A-Z_]+$/.test(table) || !figures || typeof figures !== 'object') continue;
      for (const [name, figure] of Object.entries(figures)) {
        if (typeof figure?.unit !== 'string') continue;
        seen.add(table);
        if (Object.hasOwn(spellings, figure.unit))
          wrong.push(`${file}: ${table}.${name} is in "${figure.unit}": write "${spellings[figure.unit]}"`);
      }
    }
  }
  for (const table of ['FASTEN', 'JOIN_CHECK', 'MOTOR_CHECK', 'PANEL_CHECK', 'BELT_DEFAULTS', 'DOOR_DEFAULTS'])
    assert.ok(seen.has(table), `${table} was read`);
  assert.deepEqual(wrong, []);
});

test('cad check knows both spellings of a unit the vocabulary spells two ways', () => {
  for (const unit of Object.entries(spellings).flat())
    assert.deepEqual(unitFindings({ variables: { p: { value: 45, unit } } }, 'd.json'), [], unit);
});
