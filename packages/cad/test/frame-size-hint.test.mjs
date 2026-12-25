// What cad frame --size says of --write is so (the review of issue #647): it is offered only where it would write, its
// reason said where it would not; a 2020 frame sized up to MISUMI's 3030, whose corner holes take no screw, can be
// written; and each sag is given once, and is a sag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { byCode, relClose } from '../../../test/assert.mjs';
import { workspace, write } from './helpers.mjs';

function frames(designs) {
  const { ws, cad, done } = workspace();
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  for (const [n, x] of Object.entries(designs)) write(ws, `projects/frame/assemblies/${n}.json`, x);
  const read = (n) => JSON.parse(fs.readFileSync(path.join(ws, `projects/frame/assemblies/${n}.json`), 'utf8'));
  return { cad, done, read };
}

// A post 400 mm high and an arm 300 mm long joined blind to its face, one group, a load at the arm's end
const arm = (profile, half, mass, frame) => ({
  title: 'An arm on a post',
  kind: 'fit',
  items: [
    { id: 'z1', beam: { profile }, from: [0, 0, 0], to: [0, 0, 400] },
    { id: 'y1', beam: { profile }, from: [0, half, 300], to: [0, half + 300, 300] },
  ],
  joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.top@300' }],
  loads: [{ mass, at: 'y1.b' }],
  frame: { supports: { 'z1.a': 'fixed' }, ...frame },
});
const all = { all: ['z1', 'y1'] };

test('frame sizing: --write is not offered where cad check would fail the frame as written, and why is said', () => {
  // the sizing allows 50 mm at the arm's end, cad check 2 mm (frame.limit), which MISUMI's 2020 sags past
  const { cad, done } = frames({
    arm: arm('3030-item-6', 15, 2, {
      limit: 2,
      size: { profiles: ['2020-misumi-hfs5', '3030-item-6'], groups: all, limits: { deflection: 50 } },
    }),
  });
  try {
    cad.refused('frame.deflection', 'frame', 'frame/arm', '--size', '--write');
    const out = cad('frame', 'frame/arm', '--size');
    assert.doesNotMatch(out, /--write writes/);
    assert.match(out, /--write would write nothing: .*cad check would fail \d checks? \(frame\.deflection/);
    assert.match(cad.json('frame', 'frame/arm', '--size', '--json').unwritten, /frame\.deflection/);
  } finally {
    done();
  }
});

test("frame sizing: a 2020 arm sized up to MISUMI's 3030 is written with its one M8 screw, and checks as sized", () => {
  // the 3030's end has an M8 bore in its middle and a hole with no thread in each corner: one join, not five
  const { cad, done, read } = frames({
    arm: arm('2020-misumi-hfs5', 10, 2, { size: { profiles: ['3030-misumi-hfs6'], groups: all } }),
  });
  try {
    const r = cad.json('frame', 'frame/arm', '--size', '--write', '--json');
    assert.deepEqual(
      read('arm').joins.map((j) => j.a),
      ['y1.a.1'],
    );
    const tip = byCode(cad.findings('check', 'frame/arm', '--json'), 'frame.deflection').find(
      (x) => x.refs.where === 'y1.b',
    );
    relClose(r.sags.find((x) => x.where === 'y1.b').sag, tip.values.sag, 0.01, 'the sag sizing gives');
  } finally {
    done();
  }
});

test("frame sizing: a place with a load and a point has its sag once, and a racked top's sway is not given as a sag", () => {
  const { cad, done } = frames({
    twice: arm('2020-misumi-hfs5', 10, 0.2, {
      points: ['y1.b', 'z1.b'],
      rack: { load: 20, limit: 40 },
      size: { profiles: ['2020-misumi-hfs5'], groups: all },
    }),
  });
  try {
    const { sags } = cad.json('frame', 'frame/twice', '--size', '--json');
    assert.equal(sags.filter((x) => x.where === 'y1.b').length, 1);
    assert.deepEqual(
      sags.filter((x) => /^racked/.test(x.case)),
      [],
    );
  } finally {
    done();
  }
});
