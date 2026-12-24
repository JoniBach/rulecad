// A screw's head is drawn from one table entry per head form (issue #486). screwModel chose the outline by a chain of
// form === 'set' ? ... : form === 'countersunk' ? ... : form === 'button' ? ... : (a cap's), and its top and its
// weight by two more chains, so a head form added to HEADS with none of them was drawn and weighed as a cap. Now
// HEAD_OUTLINES has an entry for every form in HEADS, each with every field.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEADS, screwModel } from '../fixings.mjs';
import * as hardware from '../hardware.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const { HEAD_OUTLINES } = hardware;

test('every head form has an outline, and every outline a head form', () => {
  assert.deepEqual(Object.keys(HEAD_OUTLINES).sort(), [...HEADS].sort());
  assert.ok(Object.isFrozen(HEAD_OUTLINES));
  const g = { r: 2.5, R: 4.25, k: 5, L: 12, sink: 2, flats: 8 };
  for (const [form, h] of Object.entries(HEAD_OUTLINES)) {
    assert.equal(typeof h.profile, 'function', `${form}.profile`);
    assert.equal(typeof h.volume, 'function', `${form}.volume`);
    assert.equal(typeof h.flush, 'boolean', `${form}.flush`);
    const profile = h.profile(g);
    assert.ok(profile.length >= 4, `${form}: an outline`);
    assert.deepEqual(profile[0], [0, -g.L], `${form}: from the tip`);
    assert.equal(profile.at(-1)[0], 0, `${form}: back to the axis`);
    assert.equal(profile.at(-1)[1], h.flush ? 0 : g.k, `${form}: its top`);
    const v = h.volume(g, profile);
    assert.ok(Number.isFinite(v) && v >= 0, `${form}: a head volume`);
  }
});

test('each head form drawn as its table says', () => {
  const at = (head) => screwModel('M5', { head, length: 12 });
  assert.equal(at('countersunk').top, 0);
  assert.ok(at('countersunk').sink > 0);
  assert.equal(at('set').top, 0);
  assert.equal(at('cap').top, at('cap').headHeight);
  assert.equal(at('button').profile.length, 7);
  // a hexagon head weighs as a hexagonal prism, not as the round head over its corners it is drawn as
  const flats = 8,
    R = flats / Math.cos(Math.PI / 6) / 2,
    prism = HEAD_OUTLINES.hex.volume({ k: 5, flats });
  assert.equal(prism, (Math.sqrt(3) / 2) * 64 * 5);
  assert.ok(prism < Math.PI * R * R * 5);
});
