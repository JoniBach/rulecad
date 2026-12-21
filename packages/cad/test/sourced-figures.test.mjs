// The motor, load, power and machine checks name the working figures they rest on (issue #525). The fasten checks keep
// each such figure in a table with its rule, its source and the date it was checked (FASTEN, @rulecad/fixings/check), so it can
// be traced or replaced by a measurement; these checks used bare numbers (a torque margin of 2, a belt's 0.95, a screw's
// friction of 0.2, a servo's 0.7 A, 0.7 of the motors' acceleration, 500 mm/s²). Now they are MOTOR_CHECK
// (lib/motors.mjs), LOAD_CHECK (lib/loads.mjs) and POWER_CHECK (lib/power.mjs), and a finding that rests on one names
// it in its refs: `figures: ['MOTOR_CHECK.margin']`. The worked assemblies are the bench's (examples/bench), as the
// README and EXAMPLES.md show them. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOTOR_CHECK } from '../lib/motors.mjs';
import { LOAD_CHECK } from '../lib/loads.mjs';
import { POWER_CHECK } from '../lib/power.mjs';
import { workspace, write, CAD, SLOW } from './helpers.mjs';

const BENCH = fileURLToPath(new URL('../../examples/bench/', CAD));
const TABLES = { MOTOR_CHECK, LOAD_CHECK, POWER_CHECK };

// A name in a finding's refs, as the table entry it names: one with a value, a rule, a kind, a source and a date
function entryOf(name, where) {
  const [table, key, ...rest] = String(name).split('.'),
    e = rest.length ? undefined : TABLES[table]?.[key];
  assert.ok(e, `${where}: ${name} is no entry of ${Object.keys(TABLES).join(', ')}`);
  assert.equal(typeof e.value, 'number', `${name}: its value`);
  for (const k of ['rule', 'kind', 'source']) assert.ok(typeof e[k] === 'string' && e[k].length > 3, `${name}: ${k}`);
  assert.match(e.checked, /^\d{4}-\d{2}-\d{2}$/, `${name}: the date it was checked`);
  return e;
}

// Whether a finding's verdict or figure rests on one of the kit's working figures, so it must name it: the motor's
// shaft on its axis, its torque against a load, its mount, its heat, a part on its shaft, a joint's bearings or clips
// against their load, a supply against the draw, and a task's time at an acceleration the task does not give
function rests(x, task) {
  const v = x.values ?? {};
  if (['motor.axis', 'motor.heat', 'shaft.bore', 'shaft.grip'].includes(x.code)) return true;
  if (['motor.torque', 'motor.mount', 'joint.moment'].includes(x.code)) return v.margin != null;
  if (x.code === 'power.supply') return Object.keys(v).length > 0;
  if (x.code === 'task.time') return task?.accel == null;
  return false;
}
const FAMILY = /^(motor|shaft|power|joint\.moment|link\.|task\.time|plot\.)/;

// Every motor, load, power and machine finding of a checked assembly: each that rests on a working figure names it,
// and every name in any finding's refs is a table entry with a rule, a source and a date
function named(findings, what, task) {
  const mine = findings.filter((x) => FAMILY.test(x.code));
  assert.ok(mine.length, `${what}: findings to read`);
  for (const x of mine) {
    const figures = x.refs?.figures ?? [],
      where = `${what} ${x.code} (${x.level}): ${x.text}`;
    if (rests(x, task)) assert.ok(figures.length, `${where}: names no working figure`);
    for (const n of figures) entryOf(n, where);
  }
  return (code) => mine.filter((x) => x.code === code);
}

function bench(projects) {
  const { ws, cad, done } = workspace();
  for (const f of ['cad.config.json', 'rules', ...projects.map((p) => `projects/${p}`)])
    fs.cpSync(path.join(BENCH, f), path.join(ws, f), { recursive: true });
  const asm = (ref) => {
    const [p, a] = ref.split('/');
    return JSON.parse(fs.readFileSync(path.join(ws, 'projects', p, 'assemblies', `${a}.json`), 'utf8'));
  };
  return { ws, cad, done, asm };
}

test('the tables: every entry has a value, a unit, a rule, a kind, a source and a date', () => {
  for (const [table, entries] of Object.entries(TABLES))
    for (const [k, e] of Object.entries(entries)) {
      entryOf(`${table}.${k}`, table);
      assert.equal(typeof e.unit, 'string', `${table}.${k}: its unit`);
      assert.ok(['default', 'estimate', 'standard', 'spec'].includes(e.kind), `${table}.${k}: kind ${e.kind}`);
    }
  // the figures the checks used as bare numbers, now in the tables
  assert.deepEqual(
    [MOTOR_CHECK.margin, MOTOR_CHECK.belt, MOTOR_CHECK.screw_friction, LOAD_CHECK.planned, LOAD_CHECK.accel].map(
      (e) => e.value,
    ),
    [2, 0.95, 0.15, 0.7, 500],
  );
  assert.deepEqual(
    [POWER_CHECK.servo_current, POWER_CHECK.board_current, POWER_CHECK.margin].map((e) => e.value),
    [0.7, 0.1, 1.25],
  );
});

test("the bench's Z axes and its servo name the working figures their motor and power findings rest on", () => {
  const { ws, cad, done, asm } = bench(['arm', 'benchmarks']);
  try {
    // the Z on a T8 screw: its leadscrew gives its diameter and friction, so its pitch diameter and flank are the kit's
    const z = asm('arm/arm-z'),
      zf = named(cad.findings('check', 'arm/arm-z', '--json'), 'arm/arm-z', z.task);
    const [torque] = zf('motor.torque').filter((x) => x.values?.margin != null);
    assert.deepEqual(torque.refs.figures, ['MOTOR_CHECK.margin', 'MOTOR_CHECK.screw_pitch', 'MOTOR_CHECK.screw_flank']);
    assert.ok(
      zf('motor.holds').some((x) => x.refs?.figures?.includes('MOTOR_CHECK.screw_flank')),
      'what holds it unpowered rests on the screw too',
    );
    // the same Z on a belt: the belt's efficiency
    const b = asm('arm/arm-z-belt'),
      bf = named(cad.findings('check', 'arm/arm-z-belt', '--json'), 'arm/arm-z-belt', b.task);
    assert.deepEqual(bf('motor.torque').find((x) => x.values?.margin != null).refs.figures, [
      'MOTOR_CHECK.margin',
      'MOTOR_CHECK.belt',
    ]);
    // the servo on its stand, with a 12 V supply and a shield to power: the servo's and the board's draw are the kit's
    const s = asm('benchmarks/servo-test');
    s.items.push(
      { id: 'psu', bought: 'supply-12v', at: [-330, 150, 0] },
      { id: 'shield', bought: 'cnc-shield-v3', at: [-300, 0, 0] },
    );
    write(ws, 'projects/benchmarks/assemblies/servo-power.json', s);
    const sf = named(cad.findings('check', 'benchmarks/servo-power', '--json'), 'benchmarks/servo-power', s.task);
    const [supply] = sf('power.supply');
    assert.deepEqual(supply.refs.figures, [
      'POWER_CHECK.servo_current',
      'POWER_CHECK.servo_duty',
      'POWER_CHECK.board_current',
      'POWER_CHECK.board_voltage',
      'POWER_CHECK.margin',
    ]);
    // the machine of the Z with no "accel" of its own, on a motor with no rotor figure to plan on: the default, named
    write(ws, 'projects/arm/assemblies/arm-z-free.json', { ...z, task: { ...z.task, accel: undefined } });
    const m = cad.json('machine', 'arm/arm-z-free', '--json');
    assert.equal(m.task.accel, LOAD_CHECK.accel.value);
    assert.equal(m.task._why.accel, 'LOAD_CHECK.accel');
    entryOf(m.task._why.accel, 'cad machine arm/arm-z-free');
    assert.equal(cad.json('machine', 'arm/arm-z', '--json').task._why.accel, `the task's "accel"`);
  } finally {
    done();
  }
});

test("the README's arm names the working figures its shafts, joints, motors and supply rest on", SLOW, () => {
  const { cad, done, asm } = bench(['arm']);
  try {
    const a = asm('arm/arm'),
      by = named(cad.findings('check', 'arm/arm', '--json'), 'arm/arm', a.task);
    assert.ok(by('shaft.grip').length && by('shaft.grip').every((x) => x.refs.figures.includes('MOTOR_CHECK.grip')));
    assert.ok(by('joint.moment').some((x) => x.refs?.figures?.includes('LOAD_CHECK.margin')));
    assert.ok(by('power.supply').some((x) => x.refs?.figures?.includes('POWER_CHECK.servo_current')));
  } finally {
    done();
  }
});
