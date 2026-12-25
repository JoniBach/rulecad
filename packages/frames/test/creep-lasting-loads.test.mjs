// The sag after creep of a frame with a printed beam is solved under the loads that last (issue #646): a joint's load
// marked brief, and a motor's stall, are pushes of a moment, and creep takes months.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFrame, structuralModel } from '@rulecad/frames/check';
import { firstByCode, relClose } from '../../../test/assert.mjs';

// A cantilever 300 mm long, 20 mm square, keeping half its modulus under a load held for months, 0.1 kg at its tip and
// a slide straight up and down there. E I = 2000 x 13 000 = 2.6e7 N mm²; a push F at the tip sags it F L³ / 3 E I
const L = 300,
  E = 2000,
  I = 13000,
  G = 9.80665;
const tipSag = (F) => (F * L ** 3) / (3 * E * I);
const section = { A: 200, Iy: I, Iz: I, J: 2 * I };
const slide = { id: 'press', dofs: [[0, 10]] };
const pose = { label: 'as drawn', values: {}, axes: { press: { O: [L, 0, 0], Z: [0, 0, 1] } } };
const cantilever = (onJoints) => ({
  beams: [{ id: 'x1', from: [0, 0, 0], to: [L, 0, 0], E, nu: 0.36, section, width: 20, height: 20, creep: 0.5 }],
  supports: [{ beam: 'x1', z: 0, how: 'fixed', where: 'x1.a' }],
  loads: [{ kg: 0.1, beam: 'x1', z: L, where: 'tip' }],
  poses: [pose],
  onJoints: onJoints.map((x) => ({ joint: slide, unit: 'N', mount: { beam: 'x1', z: L }, ...x })),
});
const sags = (onJoints) => firstByCode(checkFrame(cantilever(onJoints)).findings, 'frame.deflection').values;

test('creep is solved under the loads that last: a brief push is left out, a push that may last is kept', () => {
  const weight = tipSag(0.1 * G);
  // a push of 2 N marked brief: in the sag at once, not in the sag after creep (the weight's, doubled)
  const brief = sags([{ value: 2, brief: true }]);
  relClose(brief.sag, weight + tipSag(2), 0.01, 'the sag at once, the push in it');
  relClose(brief.creep, 2 * weight, 0.01, 'the sag after creep, the weight alone');
  // the same push with nothing said of how long it lasts: taken to last, so doubled too
  const lasts = sags([{ value: 2 }]);
  relClose(lasts.creep, 2 * (weight + tipSag(2)), 0.01, 'the sag after creep, the push in it');
  // the two together: only the one that may last is in the sag after creep
  const both = sags([{ value: 2, brief: true }, { value: 1 }]);
  relClose(both.sag, weight + tipSag(3), 0.01, 'the sag at once, both pushes in it');
  relClose(both.creep, 2 * (weight + tipSag(1)), 0.01, 'the sag after creep, the lasting push in it');
});

test('each load case says whether it is held or brief', () => {
  const held = (onJoints) => structuralModel(cantilever(onJoints)).cases.map((c) => c.held);
  assert.deepEqual(held([]), [true]);
  assert.deepEqual(held([{ value: 2 }]), [true, true]);
  assert.deepEqual(held([{ value: 2 }, { value: 1, brief: true }]), [false, false]);
});
