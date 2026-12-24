// holeModel's printed: false, for a part that is not printed (a reference: a bought circuit board, drilled by its
// maker): its holes are the rule's figure as it stands, with no hole compensation added for a printer (issue #421,
// review finding journey-agent-9: a reference board's M2.5 holes were drawn 3.0 mm, m2_5.clearance and x1c.hole_comp)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holeModel, hole } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

test('a hole in a part that is not printed has no hole compensation; a printed one keeps it', () => {
  const printed = holeModel('M2.5', { depth: 1.6 }),
    drilled = holeModel('M2.5', { depth: 1.6, printed: false });
  assert.equal(printed.diameter, 3, 'm2_5.clearance 2.9 mm and x1c.hole_comp 0.1 mm');
  assert.equal(drilled.diameter, 2.9, 'm2_5.clearance as it stands');
  assert.equal(drilled.comp, 0);
  assert.ok(!drilled.rests.some((r) => /hole_comp/.test(r.name ?? r.rule ?? '')), 'nothing rests on hole_comp');
  const said = drilled.findings.find((f) => f.code === 'hole.drawn');
  assert.doesNotMatch(said.text, /hole_comp/);
  assert.match(said.text, /not printed/);
  assert.equal(holeModel('M2.5', { depth: 1.6, printed: true }).diameter, 3, 'printed: true is the default');
  assert.equal(hole('M2.5', { depth: 1.6, printed: false }).model.diameter, 2.9, 'hole takes it too');
  // a pilot is a figure as drawn either way
  assert.equal(
    holeModel('M3', { kind: 'pilot', printed: false }).diameter,
    holeModel('M3', { kind: 'pilot' }).diameter,
  );
});

test('printed is true or false', () => {
  assert.throws(() => holeModel('M3', { depth: 3, printed: 'no' }), /printed is true or false/);
});
