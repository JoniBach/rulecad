// lamina.force says how far the physics took each driven joint (`reached`), and says so in words when that is short
// of the travel its state sets. It reads the joint's own value: the body it moves as seen from the body it starts on.
// That was tested for a slide, a leaf and a pivot pair, each starting on the ground (lamina-force-travel.test.mjs),
// never for a chain of two joints, where the second starts on a body that has itself moved and turned (#874): a
// second joint that fell short could have been read as reaching its travel, off the ground or off the hand's line,
// with nothing to notice it.
//
// The chain: a carriage on a parallel guide from the ground, and a shuttle on a second guide from the carriage, both
// sliding along y. Each reading is held to the same travel worked out here from the frames' outlines alone: the
// shuttle's middle in the carriage's own frame, turned back by how far the carriage's outline has turned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';
import { absClose, byCode } from '../../../test/assert.mjs';

const rect = (x0, y0, x1, y1) =>
  jscad.primitives.rectangle({
    size: [Math.abs(x1 - x0), Math.abs(y1 - y0)],
    center: [(x0 + x1) / 2, (y0 + y1) / 2],
  });
const petg = flexureMaterial({ modulus: 2100, strength: 50 }),
  fdm = { line: 0.42, layer: 0.2, wall_min: 0.84 },
  guide = { length: 30, thickness: 0.84, gap: 6, shuttle: 3, base: 3, fillet: 1, into: 0.84 };

/**
 * The chain's spec. `apart`: the first guide's two leaves apart (wide apart, the carriage stays square under the
 * second guide's pull; close, it tips); `stop`: the y of a wall of the ground over the shuttle, or none; `sequence`.
 */
const chain = ({ apart = 16, stop = null, sequence }) => ({
  height: 6,
  gap: 0.3,
  material: petg,
  printer: fdm,
  physics: { steps: 12 },
  check: { fe: false, frame: false, across: false, body: false },
  ground: [rect(-8, -apart / 2 - 3, 0.5, apart / 2 + 3), ...(stop === null ? [] : [rect(68, stop, 82, stop + 4)])],
  bodies: { carriage: rect(30, -apart / 2 - 3, 40.5, apart / 2 + 3), shuttle: rect(70, -5, 80, 5) },
  joints: {
    first: { kind: 'parallelGuide', params: { ...guide, gap: apart }, at: [0, 0], from: 'ground', to: 'carriage' },
    second: { kind: 'parallelGuide', params: guide, at: [40, 0], from: 'carriage', to: 'shuttle' },
  },
  states: { a: { first: 2 }, b: { first: 2, second: 3 } },
  sequence,
});

const forceOf = (m, joint) => byCode(m, 'lamina.force').find((f) => f.joint === joint);
// A body's middle in a frame, and how far its outline has turned since the first frame (the mechanism at rest)
const placeOf = (m, frame, name) => {
  const middle = (o) => [0, 1].map((k) => o.reduce((a, p) => a + p[k], 0) / o.length),
    heading = (o) => Math.atan2(o[1][1] - o[0][1], o[1][0] - o[0][0]);
  const now = frame.parts[name][0],
    rest = m.frames[0].parts[name][0];
  const d = heading(now) - heading(rest);
  return { at: middle(now), turn: Math.atan2(Math.sin(d), Math.cos(d)) }; // (the turn brought back to within ±180°)
};
// How far along y the shuttle stands from the carriage, as the carriage sees it
const seen = (m, frame) => {
  const c = placeOf(m, frame, 'carriage'),
    s = placeOf(m, frame, 'shuttle'),
    d = [s.at[0] - c.at[0], s.at[1] - c.at[1]];
  return -Math.sin(c.turn) * d[0] + Math.cos(c.turn) * d[1];
};
// The second joint's own travel over a step of the sequence, from the outlines at its first frame and its last
const outlineTravel = (m, from, to) => {
  const run = m.frames.filter((x) => x.from === from && x.to === to);
  return Math.abs(seen(m, run.at(-1)) - seen(m, run[0]));
};
const rise = (m, frame, name) => placeOf(m, frame, name).at[1] - placeOf(m, m.frames[0], name).at[1];

test("a chain's second joint reads its own travel, not how far its body went with the first", async () => {
  // both driven in one step: the shuttle's body goes 5 mm, 2 with the carriage and 3 of its own
  const m = await lamina(chain({ sequence: ['rest', 'b'] })),
    first = forceOf(m, 'first'),
    second = forceOf(m, 'second');
  assert.equal(first.travel, 2);
  absClose(first.reached, 2, 0.1, "the first joint's reach");
  assert.equal(second.travel, 3);
  assert.ok(second.line > 4.8, `the hand took the shuttle ${second.line} mm along its line`);
  absClose(second.reached, 3, 0.15, "the second joint's reach");
  absClose(second.reached, outlineTravel(m, 'rest', 'b'), 0.03, 'the reach, against the outlines');
  assert.doesNotMatch(second.text, /though the physics took it/);
});

test('a second joint stopped short by a wall reads short, though its body went further than its travel', async () => {
  // both driven in one step again, under a wall of the ground 4.5 mm over the shuttle: the carriage goes its 2 mm,
  // and the shuttle, set to go 3 more, is stopped 2.5 on
  const m = await lamina(chain({ stop: 9.5, sequence: ['rest', 'b'] })),
    first = forceOf(m, 'first'),
    second = forceOf(m, 'second');
  absClose(first.reached, 2, 0.1, "the first joint's reach");
  assert.equal(second.travel, 3);
  assert.ok(second.reached > 2.2 && second.reached < 2.7, `stopped short of 3 mm: ${second.reached}`);
  absClose(second.reached, outlineTravel(m, 'rest', 'b'), 0.03, 'the reach, against the outlines');
  // (read off the ground, or off the hand's line, the shuttle went over 4 mm: further than the 3 mm it was set)
  const up = rise(m, m.frames.at(-1), 'shuttle');
  assert.ok(up > 4 && second.line > 4, `the shuttle is ${up} mm up, ${second.line} mm along the hand's line`);
  assert.match(second.text, /driving second 3 mm \(along its axis, though the physics took it 2\.\d+ mm/);
});

test('a second joint that falls short because the carriage tips under its pull reads short', async () => {
  // the first guide's leaves 6 mm apart: the pull on the shuttle, 40 mm out, tips the carriage over half a degree,
  // so the shuttle's body gets to within 5% of where the hand takes it while its own guide has bent less
  const m = await lamina(chain({ apart: 6, sequence: ['rest', 'a', 'b'] })),
    second = forceOf(m, 'second'),
    last = m.frames.at(-1);
  assert.ok(Math.abs(placeOf(m, last, 'carriage').turn) > 0.008, 'the carriage tips');
  assert.equal(second.travel, 3);
  absClose(second.line, 3, 0.15, "the hand's line, within 5% of the travel");
  assert.ok(second.reached > 2.3 && second.reached < 2.7, `the joint itself went ${second.reached} mm`);
  absClose(second.reached, outlineTravel(m, 'a', 'b'), 0.03, 'the reach, against the outlines');
  assert.match(second.text, /though the physics took it 2\.\d+ mm/);
});
