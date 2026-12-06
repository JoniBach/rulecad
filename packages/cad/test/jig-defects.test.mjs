// Seeded defects for a frame's jigs (issue #390), beside frame.test.mjs: a hole too far from both ends of its beam for
// a printed drill guide, a join whose beams have no slotted faces in one plane for a squaring corner, and a tapped end
// no tap guide can be drawn for. Each warns by its code; the same frame made right has jigs for all of it (a jig that
// does not print clean, jig.print, is in jig-print-defects.test.mjs). scripts/check-codes.mjs lists every finding code cad gives that still
// has no such case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write, CAD } from './helpers.mjs';

// A post 300 mm tall and an arm joined blind to its front at 150 mm (the arm's end tapped, an access hole in the post),
// the arm turned `roll` degrees about its length
const tee = (ws, roll = 0) => {
  write(ws, 'projects/tee/project.json', { name: 'tee', material: 'PLA', objects: [] });
  write(ws, 'projects/tee/assemblies/tee.json', {
    title: 'tee',
    kind: 'fit',
    items: [
      { id: 'z1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [0, 0, 300] },
      { id: 'y1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 10, 150], to: [0, 210, 150], roll },
    ],
    joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.front@150' }],
  });
};
// What cad beams --jigs finds, as [level, code]
const jigs = (cad, ref) => cad.json('beams', ref, '--jigs', '--json').findings.map((x) => [x.level, x.code]);

test('a hole too far from both ends of its beam for a drill guide warns jig.drill; a tee has a guide for every hole', () => {
  const { cad, ws, done } = workspace();
  try {
    tee(ws);
    assert.deepEqual(jigs(cad, 'tee/tee'), []);
    // a shelf 900 mm tall: the posts' access holes for the middle ring are 470 mm from either end
    cad(
      'new',
      'shelf/rack',
      '--assembly',
      '--frame',
      'shelf',
      '--inside',
      '300,300,900',
      '--profile',
      '2020-misumi-hfs5',
      '--join',
      'blind',
    );
    const drill = jigs(cad, 'shelf/rack').filter(([, code]) => code === 'jig.drill');
    assert.ok(drill.length >= 1, JSON.stringify(drill));
    assert.deepEqual([...new Set(drill.map(([level]) => level))], ['warn']);
  } finally {
    done();
  }
});

test('a join of beams with no slotted faces in one plane warns jig.square: the arm turned 45 degrees', () => {
  const { cad, ws, done } = workspace();
  try {
    tee(ws, 45);
    assert.deepEqual(jigs(cad, 'tee/tee'), [['warn', 'jig.square']]);
  } finally {
    done();
  }
});

test('a tapped end no tap guide can be drawn for warns jig.tap, at lib/jigs.mjs; the other jigs are still made', async () => {
  const { ws, done } = workspace();
  const was = process.cwd();
  try {
    tee(ws);
    process.chdir(ws); // (the workspace is the folder cad runs in)
    const { buildAssembly } = await import(new URL('./lib/assembly.mjs', CAD).href);
    const { jigsOf } = await import(new URL('./lib/jigs.mjs', CAD).href);
    const s = await buildAssembly('tee/tee');
    assert.deepEqual(
      jigsOf(s).findings.filter((x) => x.code === 'jig.tap'),
      [],
    );
    // the arm's tapped end told to tap a bore its profile does not have (as frame.test.mjs does to a box)
    for (const o of s.objects) if (o.beam) for (const x of o.beam.ops) if (x.op === 'tap') x.bores = [`${x.end}.9`];
    const r = jigsOf(s),
      tap = r.findings.filter((x) => x.code === 'jig.tap');
    assert.deepEqual(
      tap.map((x) => x.level),
      ['warn'],
      JSON.stringify(r.findings),
    );
    assert.match(tap[0].text, /no tap guide: .* taps bore a\.9/);
    assert.ok(
      r.jigs.some((x) => x.kind === 'drill-guide'),
      'the drill guide is still made',
    );
  } finally {
    process.chdir(was);
    done();
  }
});
