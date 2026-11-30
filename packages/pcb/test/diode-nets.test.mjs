// Diodes in nets, the case that should fail: a net that takes in both ends of one diode joins its cathode to its anode,
// so the diode is shorted and does nothing (a keyboard's key would then reach every row). It is refused, naming the net
// and the diode, before anything is routed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { do35, part, render } from '@rulecad/pcb';

const set = (name) =>
  Object.fromEntries(
    Object.entries(createRequire(import.meta.url)(`@rulecad/rules/${name}.json`).rules).map(([k, r]) => [k, r.value]),
  );
const board = (parts, nets) => ({
  center: { x: 0, y: 0 },
  width: 30,
  height: 30,
  thickness: 1.6,
  track: 0.3,
  parts,
  traces: [],
  nets,
});

test('a net on both ends of a DO-35 diode is refused: it would short the diode', async () => {
  const parts = [do35('D1', 0, 0, set('do35')), part('J1', 'pinrow2', 8, 8)];
  await assert.rejects(
    render(board(parts, { ROW0: ['J1.pin1', 'D1.cathode', 'D1.anode'] })),
    /net ROW0: it joins both ends of diode D1 \(its cathode and its anode\), which shorts the diode/,
  );
  await assert.rejects(
    render(board(parts, { ROW0: ['D1.K', 'D1.A'] })),
    /shorts the diode/,
    "by the ends' short names",
  );
});

test("a net on both ends of a footprint's diode (SOD-123, by pin number) is refused the same", async () => {
  const parts = [{ ...part('D2', 'sod123', 0, 0), ftype: 'simple_diode' }]; // (as the keyboard makes its diodes)
  await assert.rejects(render(board(parts, { N: ['D2.pin1', 'D2.pin2'] })), /net N: it joins both ends of diode D2/);
});
