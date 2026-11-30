// The frame check (lamina.frame) loads the frame during the shot as well as at each step of the planned motions: a
// disc pressing open the wall of its barrel as it flies pushes the wall onto the pusher's arm beside it, though
// nothing touches the wall at any planned step (#583). It used to load the frame only at the planned steps, and
// passed this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import { barrelWallShot } from './barrel-wall-shot.mjs';

test("a disc pressing open its barrel's wall in the shot fails lamina.frame, which says it was in the shot and with what", async () => {
  const m = await lamina(barrelWallShot());
  const frame = m.findings.filter((f) => f.code === 'lamina.frame');
  const bad = frame.find((f) => f.level === 'fail' || f.level === 'warn');
  assert.ok(
    bad,
    `the barrel's wall is pushed onto the pusher's arm: ${frame.map((f) => `${f.level} ${f.text}`).join('; ') || 'no lamina.frame finding'}`,
  );
  assert.ok(
    bad.shot && bad.from === 'drawn',
    `in the shot from drawn: ${JSON.stringify({ from: bad.from, to: bad.to, shot: bad.shot })}`,
  );
  assert.ok(
    bad.loads.some((l) => l.kind === 'contact' && l.by === 'disc' && l.force > 0.1),
    `loaded with the disc's push: ${JSON.stringify(bad.loads)}`,
  );
  assert.match(bad.text, /in the shot from drawn, \d+\.\d ms after it lets go, with disc pushing \d+\.\d+ N/);
});
