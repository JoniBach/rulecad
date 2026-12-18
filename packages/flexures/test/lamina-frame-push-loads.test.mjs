// The frame check (lamina.frame) loads the frame only where a push truly bears on the print (#806). Three loads were
// put where they do not bear: a push on a fixture (another layer's wall, in the physics but not in the print) was
// moved onto the nearest printed frame when that lay within 12 of the plate's cells; a part touching the frame on two
// faces at once was one push, the two summed (all but cancelling) at their middle, between the faces; and a flexure's
// push, which the physics measures at its beam's middle, was taken to be half its thickest beam off the face it
// pushes, not half the touching beam's, so a tapered flexure's push was forgiven more than it should be.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import { fixtureStop, wedged, tapered } from './frame-push-loads.mjs';

const frameOf = (m) => m.findings.filter((f) => f.code === 'lamina.frame');
const show = (frame) => frame.map((f) => `${f.level} ${f.text}`).join('; ') || 'no lamina.frame finding';
const movedOf = (frame) => frame.flatMap((f) => f.moved || []);
const loadsOf = (frame) => frame.flatMap((f) => [...(f.loads || []), ...(f.shown?.loads || [])]);

test("a blow on a fixture 2 mm from the frame is left out of the frame's loads, and named", async () => {
  const frame = frameOf(await lamina(fixtureStop()));
  assert.ok(frame.length, 'the frame is checked');
  // (it was put on the frame's arm over the stop, 2.12 mm off, at 204 N: the arm bent 5.3 mm and the check warned)
  assert.deepEqual(
    loadsOf(frame).filter((l) => l.by === 'disc'),
    [],
    `no push of the disc's on the frame: ${show(frame)}`,
  );
  assert.deepEqual(
    movedOf(frame).filter((x) => x.by === 'disc'),
    [],
    show(frame),
  );
  assert.ok(!frame.some((f) => /where there is no frame/.test(f.text)), show(frame));
  const named = frame.find((f) => f.fixtures);
  assert.deepEqual(named?.fixtures, ['disc'], `the disc's push on the fixture is named as left out: ${show(frame)}`);
  assert.match(named.text, /left out: disc's push on a fixture/);
});

test("the same blow on a stop that is printed as frame is still the frame's load, and nothing is named as on a fixture", async () => {
  const frame = frameOf(await lamina(fixtureStop({ fixture: false })));
  assert.ok(
    loadsOf(frame).some((l) => l.kind === 'contact' && l.by === 'disc' && l.force > 10),
    `the disc's blow on the printed stop loads the frame: ${show(frame)}`,
  );
  assert.ok(!frame.some((f) => f.fixtures || /on a fixture/.test(f.text)), show(frame));
});

test('a part wedged between two faces of the frame in a step loads each face, where it bears', async () => {
  const frame = frameOf(await lamina(wedged()));
  // (it was one push of 25 N, the two summed, put on a prong 1.92 mm from the middle of the slot where it was measured)
  assert.ok(!frame.some((f) => /where there is no frame/.test(f.text)), show(frame));
  for (const x of movedOf(frame)) assert.ok(x.distance <= 0.5, `on the faces, not between them: ${JSON.stringify(x)}`);
  const pushes = (frame.find((f) => f.loads || f.shown)?.loads ?? frame.find((f) => f.shown).shown.loads).filter(
    (l) => l.kind === 'contact' && l.by === 'wedge',
  );
  assert.equal(pushes.length, 2, `a push on each prong: ${show(frame)}`);
  for (const l of pushes) assert.ok(l.force > 10, `each prong pushed hard: ${JSON.stringify(pushes)}`);
  // (and the finding's words say the two pushes are on two faces, not the same push twice)
  assert.match(show(frame), /wedge pushing [\d.]+ N on one face of the frame, wedge pushing [\d.]+ N on one face/);
});

test("a tapered flexure's push is measured off the frame by the touching beam's own half thickness", async () => {
  const frame = frameOf(await lamina(tapered()));
  assert.ok(
    loadsOf(frame).some((l) => l.kind === 'contact' && l.by === 'guide' && l.force > 1),
    `the lower leaf is pressed onto the bar: ${show(frame)}`,
  );
  // The leaf's middle is about 0.6 mm over the bar (half the 1.2 mm beam there), two cells and more of the plate's
  // 0.25 mm: the push is moved, by what is left once that half thickness is taken off, under a cell or two. Taking off
  // the thickest beam's half (1.5 mm) left nothing, as if the push were on the bar
  const moved = movedOf(frame).filter((x) => x.kind === 'contact' && x.by === 'guide');
  assert.ok(moved.length, `the push is measured off the bar: ${show(frame)}`);
  for (const x of moved) assert.ok(x.distance > 0.05 && x.distance <= 0.5, JSON.stringify(x));
});
