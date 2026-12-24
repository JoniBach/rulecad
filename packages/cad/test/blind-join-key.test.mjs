// A blind join's hex key and the build order (issue #640). In an OpenBeam (1515) box joined blind, the slot floor slants
// down into the key's way, so a 2 mm key cannot reach any of the sixteen M3 button heads straight. The order check
// stops at the first screw it cannot reach, gives no steps then, and names that one screw; fasten.access failed that
// one and passed the other fifteen as "a 2 mm hex key reaches the head before z2 goes on over it", z2 being the post
// the screw clamps, which is in place before the screw is done up. A part the screw itself joins never goes on after
// its key: such a block is now a fasten.access fail at every screw it stands over.
//
// The frame generator refuses a 1515-openbeam blind box (issue #400), so the box is made in brackets, expanded, and
// its joins turned blind by hand, as someone editing an expanded frame might.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

test("an OpenBeam box joined blind fails fasten.access at every head its key cannot reach, and never passes one 'before' a beam the screw joins", () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'frame', '--title', 'A box frame');
    cad(
      'new',
      'frame/box',
      '--assembly',
      '--title',
      'Box frame',
      '--frame',
      'box',
      '--inside',
      '300,300,350',
      '--profile',
      '1515-openbeam',
      '--join',
      'bracket',
      '--estimate',
      '--caps',
      'false',
    );
    cad('frame', 'frame/box', '--expand');
    const file = path.join(ws, 'projects/frame/assemblies/box.json'),
      a = JSON.parse(fs.readFileSync(file, 'utf8'));
    a.joins = a.joins.map((j) => ({ kind: 'blind', a: j.a, b: j.b }));
    fs.writeFileSync(file, JSON.stringify(a, null, 2));

    const findings = cad.findings('check', 'frame/box', '--json'),
      access = findings.filter((x) => x.code === 'fasten.access');
    assert.equal(access.length, 16, access.map((x) => x.text).join('\n'));
    // no pass says the key gets there before one of the join's own beams goes on
    for (const x of access) {
      const own = [...x.refs.through, x.refs.into];
      const before = x.text.match(/reaches the head before (.*) goes on over it/);
      if (before)
        for (const b of own)
          assert.ok(!new RegExp(`\\b${b}\\b`).test(before[1]), `a pass names ${b}, which the screw joins: ${x.text}`);
    }
    // every head is reported unreachable, naming the post its slot is in
    assert.deepEqual(
      access.filter((x) => x.level !== 'fail').map((x) => x.text),
      [],
    );
    for (const x of access) {
      assert.equal(x.values.key, 2, 'a 2 mm hex key');
      assert.deepEqual(x.refs.through, [x.refs.wall], 'the wall over the head is one of the parts the screw joins');
      assert.match(x.text, /: a 2 mm hex key cannot reach the head: (z\d) stands over it/);
    }
    // and the order check still says the build cannot be done
    assert.ok(findings.some((x) => x.code === 'assembly.order' && x.level === 'fail'));
  } finally {
    done();
  }
});
