// The body check (lamina.body) loads each rigid body during the shot as well as at each step of the planned motions
// (#644): a pusher's thin lip that strikes a stop as it fires, and is touched at no planned step, used to pass. The
// shot's moments are read where each thing strikes the body hardest (between frames too: a blow is shorter than
// the time between two), with the body's own mass pushing back as it is stopped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import { shotStopLip } from './shot-stop-lip.mjs';
import { barrelWallShot } from './barrel-wall-shot.mjs';

const bodyOf = (m, b) => m.findings.filter((f) => f.code === 'lamina.body' && f.body === b);
const said = (m) =>
  m.findings
    .filter((f) => f.code === 'lamina.body')
    .map((f) => `${f.level} ${f.text}`)
    .join('; ') || 'no lamina.body finding';

test('a thin lip that strikes a stop in the shot fails lamina.body, which says it was in the shot and with what', async () => {
  const m = await lamina(shotStopLip({ lip: 0.6 }));
  const [f] = bodyOf(m, 'pusher');
  assert.ok(f, said(m));
  assert.equal(f.level, 'fail', said(m));
  assert.ok(f.shot && f.from === 'drawn', `in the shot from drawn: ${JSON.stringify({ from: f.from, shot: f.shot })}`);
  assert.ok(f.t > 0 && f.t < 0.01, `a time after it lets go, in seconds: ${f.t}`);
  assert.ok(f.strain > f.limit, `${f.strain} over ${f.limit}`);
  assert.ok(
    f.loads.some((l) => l.kind === 'contact' && l.by === 'ground' && l.force > 5),
    `struck by the stop on the frame: ${JSON.stringify(f.loads)}`,
  );
  assert.match(
    f.text,
    /pusher: in the shot from drawn, \d+\.\d ms after it lets go, with the ground pushing \d+\.\d+ N/,
  );
  // (where it bends: at the lip's root, where it stands out from the pusher)
  assert.ok(Math.abs(f.at[0] - 40) < 0.5 && f.at[1] > 0.8 && f.at[1] < 1.8, `at the lip's root: ${f.at}`);
});

test("the same lip made stout passes lamina.body in the shot, the disc's blow on the nose included", async () => {
  const m = await lamina(shotStopLip({ lip: 2.5 }));
  const [f] = bodyOf(m, 'pusher');
  assert.ok(f, said(m));
  assert.equal(f.level, 'pass', said(m));
  assert.ok(f.strain < f.limit, `${f.strain} within ${f.limit}`);
});

// A pusher on a parallel guide is kept from turning by the guide: the turn of the disc's blow on its nose is borne
// there, not by the pusher's own mass, which would whip its long arm round (it read 9.57% and bent 7.3 mm)
test('a guided pusher struck off-centre in the shot is not read as whipped round by its own mass', async () => {
  const m = await lamina(barrelWallShot({ bump: false }));
  const [f] = bodyOf(m, 'pusher');
  assert.ok(f, said(m));
  assert.ok(f.shot, `read in the shot: ${said(m)}`);
  assert.equal(f.level, 'pass', said(m));
  assert.ok(f.flex < 1, `it bends ${f.flex} mm`);
});
