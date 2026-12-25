// cad machine writes the task's figures worked out, for the programs that read the file, not the assembly's expressions
// (issue #548): the arm's sheet stood at ["arm.near + arm.sheet_h / 2", 0, 0] in exports/arm/arm.machine.json. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, write, object, testDesign } from './helpers.mjs';

// Two 150 mm links on two NEMA 17s, their task written with a rule set's figures
function arm(ws, name, task) {
  const anchors = { base: { at: [0, 0, 0], axis: [0, 1, 0] }, tip: { at: ['long', 0, 0], axis: [0, 1, 0] } };
  const variables = {
    long: { value: 150, unit: 'mm', rule: 'Long' },
    wide: { value: 6, unit: 'mm', rule: 'Wide' },
    thick: { value: 8, unit: 'mm', rule: 'Thick' },
  };
  object(ws, 'home/link', { engine: 'manifold', anchors, variables }, testDesign('plate-wide'));
  const rule = (value) => ({ value, unit: 'mm', rule: 'Where the desk is', kind: 'estimate', source: 'a test' });
  write(ws, 'rules/desk.json', {
    name: 'desk',
    rules: { near: rule(170.1), deep: rule(30.2) },
  });
  write(ws, `projects/home/assemblies/${name}.json`, {
    title: 'Arm',
    kind: 'fit',
    uses: ['desk'],
    items: [
      { id: 'upper', object: 'link' },
      { id: 'fore', object: 'link' },
      { id: 'm0', motor: { model: 'nema17', drives: 'shoulder', speed: 200 }, at: [0, 60, 0], rotate: [90, 0, 0] },
      { id: 'm1', motor: { model: 'nema17', drives: 'elbow', speed: 200 }, at: [150, 60, 0], rotate: [90, 0, 0] },
    ],
    joints: [
      {
        id: 'shoulder',
        type: 'revolute',
        parent: { at: [0, 0, 0], axis: [0, 1, 0] },
        child: 'upper.base',
        min: -130,
        max: 130,
      },
      { id: 'elbow', type: 'revolute', parent: 'upper.tip', child: 'fore.base', min: -150, max: 150 },
    ],
    fits: [
      { a: 'upper', b: 'fore', min: -1000, silent: true },
      { a: 'm0', b: 'upper', min: -1000, silent: true },
      { a: 'm1', b: 'fore', min: -1000, silent: true },
    ],
    task: { tool: 'fore.tip', speed: 20, accuracy: 1, ...task },
  });
}

test("the machine description holds the task's figures as numbers", () => {
  const { ws, cad, done } = workspace();
  try {
    const described = (name) => {
      cad('machine', `home/${name}`);
      return JSON.parse(fs.readFileSync(path.join(ws, `exports/home/${name}.machine.json`), 'utf8'));
    };
    arm(ws, 'sheet', {
      sheet: { size: [60, 60], at: ['desk.near + desk.deep / 2', 0, 80], normal: [0, 1, 0] },
      pen: { up: 'desk.deep * 2', down: 0 },
    });
    const drawn = described('sheet');
    // 170.1 + 30.2 / 2
    assert.deepEqual(drawn.task.sheet, { size: [60, 60], at: [185.2, 0, 80], normal: [0, 1, 0] });
    // the pen servo's angles, which send.mjs puts in the lines it sends
    assert.deepEqual(drawn.pen, { up: 60.4, down: 0 });

    arm(ws, 'volume', { volume: { x: ['desk.near', 'desk.near + desk.deep'], y: [0, 0], z: [60, 100] } });
    // 170.1 + 30.2, which comes to 200.29999999999998 as a computer adds it
    assert.deepEqual(described('volume').task.volume, { x: [170.1, 200.3], y: [0, 0], z: [60, 100] });
  } finally {
    done();
  }
});
