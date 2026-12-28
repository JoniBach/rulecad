// The rule set indexes of fixings, frames and motors (issue #509): each package reads its sets through a generated
// index of names, and loads a set only by finding its name there. Here: each index is in step with @rulecad/rules
// (so a set added there is not missed), the script refuses a name that could be read as a path, and fixings and motors
// load and refuse as frames does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outOfStep, ruleIndex, ruleSets, PACKAGES } from '../scripts/rule-index.mjs';
import * as fixings from '@rulecad/fixings';
import * as motors from '@rulecad/motors';

test('each package rule set index is in step with @rulecad/rules (run node scripts/rule-index.mjs if not)', () => {
  assert.deepEqual(
    outOfStep().map((w) => w.pkg),
    [],
  );
  assert.deepEqual(Object.keys(PACKAGES).sort(), ['fixings', 'frames', 'motors']);
});

test('the index refuses a set whose name could be read as a path, or that is also a part', () => {
  const sets = new Map(ruleSets());
  const bad = (name, set) => {
    const s = new Map(sets);
    s.set(name, set);
    return () => ruleIndex('motors', s);
  };
  for (const name of ['../x', '__proto__', 'Nema', 'a/b', '.hidden'])
    assert.throws(bad(name, { name, part: 'motor', rules: {} }), /a set's name is its file's name/, name);
  // (a file whose set names another set)
  assert.throws(bad('nema99', { name: 'nema17', part: 'motor', rules: {} }), /a set's name is its file's name/);
  assert.throws(bad('driver', { name: 'driver', part: 'motor', rules: {} }), /both a set and a part/);
});

test('fixings loads a thread only when asked, and refuses a call on one not loaded', async () => {
  assert.equal(fixings.isLoaded('m4'), false);
  let e = null;
  try {
    fixings.hole('M4', { depth: 5 });
  } catch (x) {
    e = x;
  }
  assert.equal(e?.code, 'rules.not-loaded', e?.message);
  assert.equal(e.got, 'm4');
  assert.ok(e.message.includes('await fixings.load(["m4"])'), e.message);
  assert.deepEqual(await fixings.load(['m4']), ['m4']);
  assert.ok(fixings.hole('M4', { depth: 5 }));
  for (const name of ['../../x', '/etc/passwd', 'file:///etc/passwd', 'data:,{}', '__proto__', 'nema17', 'M4']) {
    const r = await fixings.load([name]).then(
      () => null,
      (x) => x,
    );
    assert.equal(r?.code, 'rules.unknown', name);
  }
});

test('motors loads a motor only when asked, with the screws it names', async () => {
  assert.ok(motors.motors().includes('nema17'), 'the list reads the index');
  let e = null;
  try {
    motors.motorModel('nema17');
  } catch (x) {
    e = x;
  }
  assert.equal(e?.code, 'rules.not-loaded', e?.message);
  assert.ok(e.message.includes('await motors.load(["nema17"])'), e.message);
  const loaded = await motors.load(['nema17']);
  assert.ok(loaded.includes('nema17'), loaded.join());
  assert.ok(motors.motorModel('nema17'));
  for (const name of ['../../x', '__proto__', 'slot-6-misumi', 'https://example.com/x.mjs']) {
    const r = await motors.load([name]).then(
      () => null,
      (x) => x,
    );
    assert.equal(r?.code, 'rules.unknown', name);
  }
});
