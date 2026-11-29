// The frame check (lamina.frame) loads the frame at each step's worst moment, with what bears on it where things
// touch it: a catch on the frame that a tooth rides over half-way pushes the frame onto what moves beside it, though
// at the end of the stroke nothing touches it and the springs' pull alone bends it nowhere (#373). It used to load
// the frame only at the end of each step, with the flexures' pull at their roots, and passed this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import { pinchingCatch } from './pinching-catch.mjs';

test('a catch on the frame that pushes it shut part-way through a stroke fails lamina.frame, which says when and with what', async () => {
  const m = await lamina(pinchingCatch());
  const frame = m.findings.filter((f) => f.code === 'lamina.frame');
  const fail = frame.find((f) => f.level === 'fail');
  assert.ok(
    fail,
    `the tine is pushed onto the slider's arm: ${frame.map((f) => `${f.level} ${f.text}`).join('; ') || 'no lamina.frame finding'}`,
  );
  assert.equal(fail.part, 'slider');
  assert.ok(
    fail.from === 'rest' && fail.to === 'up' && fail.t > 0.2 && fail.t < 0.8,
    `part-way up, where the tooth is on the bump: ${fail.from} to ${fail.to} at ${fail.t}`,
  );
  assert.ok(
    fail.loads.some((l) => l.kind === 'contact' && l.by === 'tooth' && l.force > 0.1),
    `loaded with the tooth's push: ${JSON.stringify(fail.loads)}`,
  );
  assert.match(fail.text, /going from rest to up, \d+% of the way, with tooth pushing \d+\.\d+ N/);
});
