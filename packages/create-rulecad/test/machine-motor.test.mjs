// The arm and the leg name their joints' stepper motor once, in the gearbox they share's rule set (rules/gearbox.json's
// `motor`, issue #476; before it each machine's own, issue #475), and every part that holds that motor reads it there:
// the housing's mount, the upper arm's or thigh's mount for the next joint's motor, and the sun's bore on its shaft.
// Before issue #475 the sun asked for a plain 'nema17' (a 48 mm body) while the other parts and the assemblies said
// 17HS4401 (40 mm), so changing the motor in one place left the others behind. Held here for the template machines
// (packages/create-rulecad/machines) and the bench they are made from (examples/bench/projects/arm and leg).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { motorModel, load } from '@rulecad/motors';

// (motors loads its motor sets when asked, issue #509)
await load(['motor']);

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
// Each copy of each machine: where its project is and where its rule sets are
const COPIES = ['arm', 'leg'].flatMap((machine) => [
  {
    machine,
    name: `template ${machine}`,
    project: `packages/create-rulecad/machines/${machine}/projects/${machine}`,
    rules: `packages/create-rulecad/machines/${machine}/rules`,
  },
  {
    machine,
    name: `bench ${machine}`,
    project: `examples/bench/projects/${machine}`,
    rules: 'examples/bench/rules',
  },
]);
// The parts that hold the joints' stepper: each reads the motor from the machine's rule set
const HOLDERS = { arm: ['housing', 'upper', 'sun'], leg: ['housing', 'thigh', 'sun'] };
// Motors named in a part as they are, because they are not the joints' motor and no rule names them
const OWN_MOTOR = {
  sg90: "the servo that lifts the pen or works the gripper (holder, gripper, jaws): it drives no joint of the arm's",
  '28byj48': "the bench arm's Z axis motor (zframe): a small geared stepper of its own, not a joint's",
};

const read = (file) => fs.readFileSync(path.join(REPO, file), 'utf8');
const json = (file) => JSON.parse(read(file));
const rulesOf = (c) => json(`${c.rules}/gearbox.json`).rules;
const objectsOf = (c) =>
  fs
    .readdirSync(path.join(REPO, c.project, 'objects'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => f.slice(0, -3));

test("each machine names its stepper once, in the gearbox's rule set, as a motor @rulecad/motors knows", () => {
  for (const c of COPIES) {
    const rule = rulesOf(c).motor;
    assert.ok(rule, `${c.rules}/gearbox.json has a rule "motor", the joints' stepper`);
    assert.equal(rule.unit, undefined, `${c.name}'s motor is a name, with no unit`);
    const m = motorModel(rule.value);
    assert.equal(m.type, 'stepper', `${c.name}'s motor ${rule.value} is a stepper`);
  }
});

test('no part of the arm or the leg names a motor in its code but the servo and the Z axis motor', () => {
  const literal = /motorModel\(\s*(['"`])([^'"`]*)\1/g;
  const found = [];
  for (const c of COPIES)
    for (const o of objectsOf(c))
      for (const [, , name] of read(`${c.project}/objects/${o}.js`).matchAll(literal))
        if (!Object.hasOwn(OWN_MOTOR, name)) found.push(`${c.name}/${o}.js: motorModel('${name}')`);
  assert.deepEqual(found, [], `name the motor in the rule set's "motor" and read it there (v.gearbox.motor)`);
});

test("every part that holds the joints' stepper reads the rule set's motor", () => {
  for (const c of COPIES)
    for (const o of HOLDERS[c.machine]) {
      const js = read(`${c.project}/objects/${o}.js`),
        uses = json(`${c.project}/objects/${o}.json`).uses ?? [];
      assert.match(js, /motorModel\(v\.gearbox\.motor\)/, `${c.name}/${o}.js reads the motor`);
      assert.ok(uses.includes('gearbox'), `${c.name}/${o}.json uses gearbox, the rule set that names the motor`);
    }
});

test("every stepper the assemblies drive a joint with is the rule set's motor", () => {
  for (const c of COPIES) {
    const want = rulesOf(c).motor.value,
      dir = `${c.project}/assemblies`,
      wrong = [];
    let steppers = 0;
    for (const f of fs.readdirSync(path.join(REPO, dir)).filter((x) => x.endsWith('.json')))
      for (const item of json(`${dir}/${f}`).items ?? []) {
        const model = item.motor?.model;
        if (model === undefined || Object.hasOwn(OWN_MOTOR, model)) continue;
        steppers++;
        if (model !== want) wrong.push(`${dir}/${f}: ${item.id} is a ${model}`);
      }
    assert.ok(steppers > 0, `${c.name}'s assemblies have their steppers`);
    assert.deepEqual(wrong, [], `${c.name}'s motor is ${want}: say so in its rule set, or change the item`);
  }
});

test("the gearbox's stack is as tall as its motor: motor_body is the rule set's motor's body length", () => {
  for (const c of COPIES) {
    const rules = rulesOf(c),
      body = motorModel(rules.motor.value).figures.body_length;
    assert.equal(
      rules.motor_body.value,
      body.value,
      `${c.rules}/gearbox.json: motor_body is ${rules.motor_body.value} mm but a ${rules.motor.value}'s body is ${body.value} mm long: set motor_body to it, so the arm's base stands the shoulder motor on the bench`,
    );
    assert.equal(rules.motor_body.unit, body.unit, 'in the same unit');
  }
});
