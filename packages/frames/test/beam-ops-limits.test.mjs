// A beam's holes, pockets and drills checked against the beam as it is cut: a mitred end's real cut, the section's
// width and depth, and each other (#375). Each impossible case fails as beam.op, naming the op by its index and address.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beamModel } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const P = '2020-misumi-hfs5';
const beam = (ops, length = 300, p = P) => beamModel(p, { length, ops });
const fails = (b) => b.findings.filter((f) => f.code === 'beam.op' && f.level === 'fail');
const MITRE = { op: 'mitre', at: 'a', angle: 45, about: 'top' }; // the back is the long side; the cut is at z = 10 mm on the top's centre line, 20 mm on the front

test('a hole near a mitred end is measured from the cut, not from a square end', () => {
  // top@8: the cut crosses the top face's centre line at 10 mm, so the hole is in the air past it
  const top = fails(beam([MITRE, { op: 'drill', at: 'top@8', diameter: 5 }]));
  assert.equal(top.length, 1);
  assert.match(top[0].text, /the drill at top@8 runs off end a, past its mitre/);
  assert.match(top[0].text, /Move it 5\.54 mm or more toward the middle/);
  assert.deepEqual(top[0].refs, { op: 1, at: 'top@8', end: 'a' });
  // front@10 and front@15 are wholly in the air: the front's metal starts 20 mm from end a
  for (const at of ['front@10', 'front@15'])
    assert.equal(fails(beam([MITRE, { op: 'drill', at, diameter: 5 }])).length, 1, at);
  // the mitre may be listed after the hole
  assert.equal(fails(beam([{ op: 'drill', at: 'top@8', diameter: 5 }, MITRE])).length, 1);
  // at end b, mirrored
  assert.equal(
    fails(
      beam([
        { ...MITRE, at: 'b' },
        { op: 'drill', at: 'top@-8', diameter: 5 },
      ]),
    ).length,
    1,
  );
  // past the cut but too near it: a warning, as near a square end
  const near = beam([MITRE, { op: 'drill', at: 'top@15', diameter: 5 }]).findings.filter(
    (f) => f.code === 'beam.op' && f.level === 'warn',
  );
  assert.equal(near.length, 1);
  assert.match(near[0].text, /leaves 1\.04 mm of metal to end a's mitre/);
  // the same holes clear of the cut pass
  assert.deepEqual(
    fails(beam([MITRE, { op: 'drill', at: 'top@20', diameter: 5 }, { op: 'drill', at: 'front@30', diameter: 5 }])),
    [],
  );
  // a pocket or notch past a mitre's cut too
  assert.equal(fails(beam([MITRE, { op: 'pocket', at: 'top@12', size: [10, 6], depth: 1 }])).length, 1);
});

test('a pocket wider than its face or deeper than the beam fails', () => {
  const deep = fails(beam([{ op: 'pocket', at: 'top@150', size: [40, 50], depth: 100 }]));
  assert.equal(deep.length, 2);
  assert.match(
    deep[0].text,
    /the pocket at top@150 is 50 mm across, and the top face is 20 mm wide: it runs 15 mm off each side/,
  );
  assert.match(deep[1].text, /the pocket at top@150 is 100 mm deep, and the beam is 20 mm through there/);
  assert.deepEqual(deep[0].refs, { op: 0, at: 'top@150' });
  const wide = fails(beam([{ op: 'pocket', at: 'top@150', size: [40, 60], depth: 1 }]));
  assert.equal(wide.length, 1);
  assert.match(wide[0].text, /60 mm across/);
  // by outline, off to one side
  assert.equal(
    fails(
      beam([
        {
          op: 'pocket',
          at: 'top@150',
          outline: [
            [-5, 4],
            [5, 4],
            [5, 12],
            [-5, 12],
          ],
          depth: 1,
        },
      ]),
    ).length,
    1,
  );
  // an outline's own extent along the beam is what nears an end, not its width about the address
  assert.equal(
    fails(
      beam([
        {
          op: 'pocket',
          at: 'top@10',
          outline: [
            [-15, -2],
            [-5, -2],
            [-5, 2],
            [-15, 2],
          ],
          depth: 1,
        },
      ]),
    ).length,
    1,
  );
  assert.deepEqual(fails(beam([{ op: 'pocket', at: 'top@150', size: [40, 20], depth: 20 }])), []);
});

test('a hole deeper than the beam on its line fails', () => {
  const drill = fails(beam([{ op: 'drill', at: 'top@150', diameter: 5, depth: 100 }]));
  assert.equal(drill.length, 1);
  assert.match(drill[0].text, /the drill at top@150 is 100 mm deep, and the beam is 20 mm through on its line/);
  assert.deepEqual(drill[0].refs, { op: 0, at: 'top@150' });
  assert.equal(fails(beam([{ op: 'access', at: 'top@150', thread: 'M5', depth: 30 }])).length, 1);
  assert.equal(fails(beam([{ op: 'counterbore', at: 'top@150', thread: 'M5', depth: 25 }])).length, 1);
  assert.deepEqual(
    fails(
      beam([
        { op: 'drill', at: 'top@150', diameter: 5, through: 'beam' },
        { op: 'drill', at: 'front@100', diameter: 5, depth: 20 },
      ]),
    ),
    [],
  );
});

test('holes and pockets whose edges cross each other fail', () => {
  const two = fails(
    beam([
      { op: 'drill', at: 'top@150', diameter: 5 },
      { op: 'drill', at: 'top@152', diameter: 5 },
    ]),
  );
  assert.equal(two.length, 1);
  assert.match(two[0].text, /the drill at top@152 \(Ø5 mm\) runs into the drill at top@150 \(Ø5 mm\)/);
  assert.deepEqual(two[0].refs, { op: 1, at: 'top@152', with: 0 });
  // a hole across a pocket's edge, two pockets crossing, a counterbore's seat over a hole
  assert.equal(
    fails(
      beam([
        { op: 'pocket', at: 'top@150', size: [20, 10], depth: 2 },
        { op: 'drill', at: 'top@160', diameter: 5 },
      ]),
    ).length,
    1,
  );
  assert.equal(
    fails(
      beam([
        { op: 'pocket', at: 'top@150', size: [20, 10], depth: 2 },
        { op: 'pocket', at: 'top@165', size: [20, 6], depth: 1 },
      ]),
    ).length,
    1,
  );
  assert.equal(
    fails(
      beam([
        { op: 'counterbore', at: 'top@150', thread: 'M5' },
        { op: 'drill', at: 'top@156', diameter: 4 },
      ]),
    ).length,
    1,
  );
  // a hole in a pocket's floor, holes side by side and a hole on another face further along are not crossing (holes
  // from two faces at one place are compared inside the beam: holes-meet.test.mjs, issue #588)
  assert.deepEqual(
    fails(
      beam([
        { op: 'pocket', at: 'top@150', size: [20, 10], depth: 2 },
        { op: 'drill', at: 'top@150', diameter: 4 },
      ]),
    ),
    [],
  );
  assert.deepEqual(
    fails(
      beam([
        { op: 'drill', at: 'top@150', diameter: 5 },
        { op: 'drill', at: 'top@156', diameter: 5 },
        { op: 'drill', at: 'front@170', diameter: 5 },
      ]),
    ),
    [],
  );
  // two places on one face (2040's top.1 and top.2) are compared across it
  assert.deepEqual(
    fails(
      beam(
        [
          { op: 'drill', at: 'top.1@150', diameter: 5 },
          { op: 'drill', at: 'top.2@150', diameter: 5 },
        ],
        300,
        '2040-misumi-hfs5',
      ),
    ),
    [],
  );
  assert.equal(
    fails(
      beam(
        [
          {
            op: 'pocket',
            at: 'top.1@150',
            outline: [
              [-10, -5],
              [10, -5],
              [10, 19],
              [-10, 19],
            ],
            depth: 1,
          },
          { op: 'drill', at: 'top.2@150', diameter: 5 },
        ],
        300,
        '2040-misumi-hfs5',
      ),
    ).length,
    1,
  );
});

test('a valid beam with a mitre, holes, a pocket and a counterbore gives the same sheet lines and no failure', () => {
  // (the beam's ops come back with its taps last, as the sheet has them)
  const b = beam([
    MITRE,
    { op: 'drill', at: 'top@30', diameter: 5 },
    { op: 'drill', at: 'front@40', diameter: 5 },
    { op: 'pocket', at: 'top@150', size: [40, 12], depth: 2 },
    { op: 'drill', at: 'top@150', diameter: 4 },
    { op: 'counterbore', at: 'bottom@200', thread: 'M5' },
    { op: 'tap', at: 'b' },
    { op: 'drill', at: 'back@-30', diameter: 5, through: 'beam' },
  ]);
  assert.deepEqual(
    b.ops.map((o) => o.line),
    [
      'mitre end a 45° about top: the back is the long side, 300 mm (the length); the front is 280 mm',
      'drill Ø5 mm in top.1, 30 mm from end a, through one wall (7.9 mm)',
      'drill Ø5 mm in front.1, 40 mm from end a, through one wall (7.9 mm)',
      'pocket 40 x 12 mm, corners R1.5, 2 mm deep in top.1, centred 150 mm from end a',
      'drill Ø4 mm in top.1, 150 mm from end a, through one wall (7.9 mm)',
      'counterbore Ø10 x 5 mm for M5 cap head in bottom.1, 200 mm from end a (100 from end b), with a Ø5.5 mm hole through the wall (7.9 mm)',
      'drill Ø5 mm in back.1, 270 mm from end a (30 from end b), right through (14 mm)',
      'tap M5 in bore b.1, 10 mm deep (tap drill Ø4.2 mm; the bore is Ø4.2)',
      'cut end b square',
    ],
  );
  assert.deepEqual(
    b.findings.filter((f) => f.level !== 'info').map((f) => `${f.level} ${f.code}`),
    ['warn beam.op'],
  ); // (the counterbore's seat over the slot's lips, as before)
});

test('pockets by outline that overlap along a shared edge line fail, as sized ones do', () => {
  // square-cornered outlines whose long edges lie on one line: no edge crosses another at a point, yet they overlap 10 mm
  const box = [
    [-10, -5],
    [10, -5],
    [10, 5],
    [-10, 5],
  ];
  const two = fails(
    beam([
      { op: 'pocket', at: 'top@150', outline: box, depth: 1 },
      { op: 'pocket', at: 'top@160', outline: box, depth: 2 },
    ]),
  );
  assert.equal(two.length, 1);
  assert.deepEqual(two[0].refs, { op: 1, at: 'top@160', with: 0 });
  // the same outline twice, or one inside the other, is one cut (a step), and end to end they only touch
  assert.deepEqual(
    fails(
      beam([
        { op: 'pocket', at: 'top@150', outline: box, depth: 1 },
        { op: 'pocket', at: 'top@150', outline: box, depth: 2 },
      ]),
    ),
    [],
  );
  assert.deepEqual(
    fails(
      beam([
        { op: 'pocket', at: 'top@150', outline: box, depth: 1 },
        {
          op: 'pocket',
          at: 'top@150',
          outline: [
            [-5, -5],
            [5, -5],
            [5, 5],
            [-5, 5],
          ],
          depth: 2,
        },
      ]),
    ),
    [],
  );
  assert.deepEqual(
    fails(
      beam([
        { op: 'pocket', at: 'top@150', outline: box, depth: 1 },
        { op: 'pocket', at: 'top@170', outline: box, depth: 1 },
      ]),
    ),
    [],
  );
});

test('a pocket near a mitre is measured by its own outline, its rounded corners as cut', () => {
  // 45° about top: the cut runs across the top face, along z + x = 10. A Ø10 round pocket at top@18 is clear of it
  // (8/√2 - 5 = 0.66 mm of metal, square to the cut), though the corner of the square around it is 2 mm past the cut
  assert.deepEqual(fails(beam([MITRE, { op: 'pocket', at: 'top@18', size: [10, 10], radius: 4.99, depth: 1 }])), []);
  assert.equal(fails(beam([MITRE, { op: 'pocket', at: 'top@16', size: [10, 10], radius: 4.99, depth: 1 }])).length, 1);
  // a triangle by outline, its point toward the cut: its box would be past it, the triangle is not
  assert.deepEqual(
    fails(
      beam([
        MITRE,
        {
          op: 'pocket',
          at: 'top@17',
          outline: [
            [-5, 0],
            [5, -5],
            [5, 5],
          ],
          depth: 1,
        },
      ]),
    ),
    [],
  );
});
