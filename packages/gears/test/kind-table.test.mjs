// The driven gear's kind comes from one table (issue #486). contact() and diagram() each chose a model, an outline and
// a placing by a chain of kind === 'internal' ? ... : kind === 'rack' ? ... : (an outer gear), so a kind they did not
// know (a typing slip, 'Internal', or a worm) was drawn and measured as an outer gear, with no word said. GEAR_KINDS
// holds each kind once; a kind not in it is refused by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GEAR_KINDS, gearKind } from '../kinds.mjs';
import { contact } from '../contact.mjs';
import { diagram } from '../diagram.mjs';

const a = { module: 1.5, teeth: 18 };
const drivens = {
  external: { module: 1.5, teeth: 30 },
  internal: { module: 1.5, teeth: 54, kind: 'internal' },
  rack: { module: 1.5, teeth: 20, kind: 'rack' },
};

test('every gear kind has every field, of its type', () => {
  assert.deepEqual(Object.keys(GEAR_KINDS).sort(), ['external', 'internal', 'rack']);
  for (const [kind, k] of Object.entries(GEAR_KINDS)) {
    assert.equal(typeof k.says, 'string', `${kind}.says`);
    for (const f of ['model', 'loops', 'mating', 'reaches', 'called'])
      assert.equal(typeof k[f], 'function', `${kind}.${f}`);
    assert.equal(typeof k.rack, 'boolean', `${kind}.rack`);
    assert.ok([1, -1, 0].includes(k.side), `${kind}.side`);
    assert.equal(k.rack, k.side === 0, `${kind}: only a rack has no centre`);
    // each is what it says, with a closed outline to mesh on
    const b = drivens[kind],
      g = k.model(b);
    assert.equal(g.kind, kind, `${kind}.model makes ${kind}`);
    assert.ok(k.mating(b).length > 3, `${kind}.mating is a loop`);
    const mating = JSON.stringify(k.mating(b));
    assert.ok(
      k.loops(b).some((l) => JSON.stringify(l) === mating),
      `${kind}.mating is one of its loops`,
    );
    assert.match(k.called(g), new RegExp(String(g.teeth)));
  }
  assert.ok(Object.isFrozen(GEAR_KINDS));
});

test('a kind not in the table is refused by contact() and diagram(), never drawn as an outer gear', () => {
  for (const kind of ['worm', 'Internal', 'spur', 'constructor', 3])
    for (const [name, run] of [
      ['contact', () => contact(a, { ...drivens.external, kind }, { steps: 2 })],
      ['diagram', () => diagram(a, { ...drivens.external, kind })],
    ])
      assert.throws(
        run,
        new RegExp(`^Error: ${name}: b.kind is the driven gear's kind: external \\(an outer gear\\), internal`),
        `${name} with ${String(kind)}`,
      );
  // no kind, or null, is an outer gear as before
  assert.equal(gearKind('t').kind, 'external');
  assert.equal(contact(a, { ...drivens.external, kind: null }, { steps: 2 }).rows.length, 2);
});

test('each kind still meshes and draws', () => {
  for (const [kind, b] of Object.entries(drivens)) {
    const c = contact(a, b, { steps: 4 });
    assert.ok(!c.findings.some((f) => f.level === 'fail'), `${kind} meshes`);
    assert.match(diagram(a, b), /^<svg/, `${kind} draws`);
  }
  assert.match(diagram(a, drivens.internal), /18 teeth on 54 \(a ring\)/);
  assert.match(diagram(a, drivens.rack), /18 teeth on a rack of 20/);
});
