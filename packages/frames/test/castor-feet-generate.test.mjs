// A generated frame on castors (#377): feet { kind: 'castor', holes, thread } carries the castor's hole spacing and
// bolts to each castor plate at the uprights' lower ends, which are tapped and screwed as any printed foot's. A bare
// 'castor' is refused, naming both keys, and a profile with no end bore is refused before the build. (cad builds and
// checks the frame: packages/cad/test/castor-feet.test.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { frameModel } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const ask = { inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind' };

test('feet { kind: castor, holes, thread } puts a castor plate with them under each upright, tapped and screwed', () => {
  const m = frameModel('box', { ...ask, feet: { kind: 'castor', holes: [100, 40], thread: 'M6' } }),
    feet = m.ends.filter((e) => e.role === 'foot');
  assert.equal(feet.length, 4);
  for (const e of feet) {
    assert.equal(e.fitting, 'castor-plate');
    assert.deepEqual(e.with, { holes: [100, 40], thread: 'M6' });
    assert.deepEqual(e.tap, { op: 'tap', at: 'a', thread: 'M5', depth: 18.5 });
    assert.equal(e.screw, 'M5 cap');
  }
  // the bottom ring rises clear of the tapped ends, as for any printed foot
  assert.equal(m.lift, 18.5);
  // top, the castor's top plate, goes with them where given
  const top = frameModel('box', { ...ask, feet: { kind: 'castor', holes: [100, 40], thread: 'M6', top: 4 } });
  assert.deepEqual(top.ends.find((e) => e.role === 'foot').with, { holes: [100, 40], thread: 'M6', top: 4 });
  // the other feet carry nothing more
  assert.equal(frameModel('box', { ...ask, feet: 'foot' }).ends.find((e) => e.role === 'foot').with, undefined);
});

test("feet 'castor' alone, or without its holes or thread, is refused by name before the build", () => {
  assert.throws(
    () => frameModel('box', { ...ask, feet: 'castor' }),
    /feet "castor" needs its castor's own figures, from its maker's drawing: give feet \{ kind: 'castor', holes: \[x, y\], thread: 'M6' \}/,
  );
  assert.throws(
    () => frameModel('box', { ...ask, feet: { kind: 'castor', holes: [100, 40] } }),
    /needs holes .* and thread .* \(got no thread\)/,
  );
  assert.throws(
    () => frameModel('box', { ...ask, feet: { kind: 'castor', thread: 'M6' } }),
    /needs holes .* and thread .* \(got no holes\)/,
  );
  assert.throws(
    () => frameModel('box', { ...ask, feet: { kind: 'castor', holes: [100, 40], thread: 'M6', wheel: 50 } }),
    /feet \{ kind: 'castor' \} has no "wheel": it takes holes, thread, top/,
  );
  assert.throws(() => frameModel('box', { ...ask, feet: { kind: 'foot' } }), /feet is foot, levelling, stacking/);
  // the castor plate's own refusals, before the build: holes under the beam, and a profile with no end bore
  assert.throws(
    () => frameModel('box', { ...ask, feet: { kind: 'castor', holes: [20, 20], thread: 'M6' } }),
    /feet: the castor's holes 20 x 20 mm apart lie 10 mm from the middle/,
  );
  assert.throws(
    () =>
      frameModel('box', {
        ...ask,
        profile: '2020-printed',
        join: { kind: 'bracket', estimate: true },
        feet: { kind: 'castor', holes: [100, 40], thread: 'M6' },
      }),
    /feet: profile-2020-printed has no bore with a thread in its end/,
  );
});
