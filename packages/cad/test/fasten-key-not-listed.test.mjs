// fasten.access on a hex key the hexkey rule set does not list (issue #550). The check takes a key's width across its
// corners and its long arm from that set, by the key's size. A size the set lacks (the kit's has 1.5 to 12 mm, and
// the thread sets also name 0.7, 0.9 and 1.3 mm keys and every inch key) was given the next listed key's long arm
// and a width worked from its flats, and the finding said nothing of it: it read as that key's own reach. The
// finding now says which key's reach it took, in its words and its values. Here a workspace's own hexkey set leaves
// out the M3 cap screw's 2.5 mm key, so the test holds whichever sizes the kit's set comes to list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workspace, fastened, write, CAD } from './helpers.mjs';
import { absClose, firstByCode } from '../../../test/assert.mjs';

test('fasten.access says when the hexkey set lists no key of the size, and whose reach it took', () => {
  const { ws, done } = workspace();
  try {
    const { write: joint, check } = fastened(ws);
    joint();
    // the kit's set lists a 2.5 mm key: its own corners and long arm, and no word of a near key
    let access = firstByCode(check().findings, 'fasten.access');
    assert.equal(access.level, 'pass');
    assert.deepEqual(access.values, { key: 2.5, radius: 1.375, reach: 58.5 });
    assert.doesNotMatch(access.text, /lists no/);

    // the same set without the 2.5 mm key: the next size up is 3 mm, whose long arm is 66 mm
    const set = JSON.parse(fs.readFileSync(new URL('../rules/hexkey.json', CAD), 'utf8')),
      at = set.rules.sizes.value.indexOf(2.5);
    assert.ok(at >= 0, "the kit's hexkey set has a 2.5 mm key");
    for (const list of ['sizes', 'corners', 'long_arm', 'short_arm']) set.rules[list].value.splice(at, 1);
    write(ws, 'rules/hexkey.json', set);
    access = firstByCode(check().findings, 'fasten.access');
    assert.equal(access.level, 'pass', 'a near key is said, not failed');
    assert.equal(access.values.key, 2.5);
    assert.equal(access.values.nearest_key, 3);
    assert.equal(access.values.reach, 66);
    // its width worked from its flats: 2.5 / cos 30° across the corners, half of that round the axis
    absClose(access.values.radius, 2.5 / Math.cos(Math.PI / 6) / 2, 0.001, 'the room round the axis');
    assert.match(access.text, /a 2\.5 mm hex key reaches the head along its axis/);
    assert.match(access.text, /lists no 2\.5 mm key, so its reach is taken as the 3 mm key's long arm/);
    assert.match(access.text, /near figures, not that key's own$/);
  } finally {
    done();
  }
});
