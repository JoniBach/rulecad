// "printer" names the project's printer, whichever it is: a design that writes printer.line reads the line of the
// printer its project names (issue #445), so one design prints on an X1C, an MK4 or an Ender as its project says,
// and a design that names x1c keeps working as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from '@rulecad/variables';

const x1c = { name: 'x1c', rules: { line: { value: 0.42, unit: 'mm' }, wall_min: { value: 'line * 2', unit: 'mm' } } };
const mk4 = { name: 'mk4', rules: { line: { value: 0.45, unit: 'mm' }, wall_min: { value: 'line * 2', unit: 'mm' } } };
const tray = {
  uses: ['printer'],
  variables: { wall: { value: 'printer.wall_min * 2', unit: 'mm' } },
};

test('printer.line reads the rules of the printer named, handed in or loaded', () => {
  assert.equal(resolve(tray, { sets: { x1c, mk4 }, printer: 'x1c' }).values.wall, 1.68);
  assert.equal(resolve(tray, { sets: { x1c, mk4 }, printer: 'mk4' }).values.wall, 1.8);
  const asked = [];
  const load = (n) => (asked.push(n), { x1c, mk4 }[n]);
  assert.equal(resolve(tray, { load, printer: 'mk4' }).values.wall, 1.8);
  assert.deepEqual(asked, ['mk4']);
});

test("the printer's rules are read as printer.<rule>, in values and entries", () => {
  const r = resolve(tray, { sets: { mk4 }, printer: 'mk4' });
  assert.equal(r.values.printer.line, 0.45);
  assert.equal(r.values.mk4, undefined);
  const line = r.entries.find((e) => e.name === 'printer.wall_min');
  assert.equal(line.value, 0.9);
  assert.equal(line.used, true);
});

test('a design naming x1c keeps working, and may name both', () => {
  const old = { uses: ['x1c'], variables: { wall: { value: 'x1c.wall_min * 2', unit: 'mm' } } };
  assert.equal(resolve(old, { sets: { x1c }, printer: 'mk4' }).values.wall, 1.68);
  const both = {
    uses: ['x1c', 'printer'],
    variables: { a: { value: 'x1c.line', unit: 'mm' }, b: { value: 'printer.line', unit: 'mm' } },
  };
  const { values } = resolve(both, { sets: { x1c, mk4 }, printer: 'mk4' });
  assert.deepEqual([values.a, values.b], [0.42, 0.45]);
});

test('a set handed in as sets.printer is still read as it is', () => {
  const own = { name: 'printer', rules: { line: { value: 0.5, unit: 'mm' } } };
  const d = { uses: ['printer'], variables: { w: { value: 'printer.line', unit: 'mm' } } };
  assert.equal(resolve(d, { sets: { printer: own } }).values.w, 0.5);
  assert.equal(resolve(d, { sets: { printer: own, x1c }, printer: 'x1c' }).values.w, 0.5);
});

test('"printer" with no printer named, or one that is not there, is refused saying what to do', () => {
  assert.throws(
    () => resolve(tray, { sets: { x1c } }),
    (e) => e.code === 'rules.missing' && /the printer option/.test(e.message),
  );
  assert.throws(
    () => resolve(tray, { sets: { x1c }, printer: 'ender' }),
    (e) => e.code === 'rules.missing' && /"ender"/.test(e.message) && /printer/.test(e.message),
  );
});

test('a typo in a printer rule names the nearest', () => {
  const d = { uses: ['printer'], variables: { w: { value: 'printer.lnie', unit: 'mm' } } };
  assert.throws(() => resolve(d, { sets: { x1c }, printer: 'x1c' }), /did you mean "line"/);
});
