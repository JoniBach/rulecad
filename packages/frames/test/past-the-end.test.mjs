// An address past a beam's end is refused with its figures beside the words (issue #482): the address, the beam and its
// length, as `past`, so a caller that names the beam its own way (cad says the item, x1) has no need to take the
// sentence apart with a regular expression.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beamModel, beamAnchor, load } from '@rulecad/frames';
// (every rule set read here, loaded first: the packages load their sets when asked, issue #509)
await load();

test('beamAnchor past the end carries the address, the beam and its length', () => {
  const b = beamModel('2020-misumi-hfs5', { length: 300 });
  for (const address of ['top@400', 'top@-301', 'top@120%'])
    assert.throws(
      () => beamAnchor(b, address),
      (e) => {
        assert.equal(e.code, 'frames.fit');
        assert.deepEqual(e.past, { address, beam: b.name, length: 300 });
        assert.match(e.message, /is past the end of profile-2020-misumi-hfs5 x 300: it is 300 mm long/);
        return true;
      },
    );
});
