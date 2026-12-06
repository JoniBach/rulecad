// Seeded defects for a part's analysis in cad check (issue #390): a plate that bends past its limit, an analysis of a
// part the object does not have, a volume off its target, cells too coarse for the part (rough, and not settled on
// cells a quarter bigger), and a safety-critical part with no test recorded. Each gives its code at fail or warn, and
// the same plate made right passes. scripts/check-codes.mjs lists every finding code cad gives that still has no such
// case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write } from './helpers.mjs';

// A PLA plate 60 × 10 × 4 mm lying on the bed, clamped along its left end and pushed 10 N across its 10 mm at its tip:
// it bends about 0.8 mm (flat-analysis-regions.test.mjs works it by beam theory). Its volume is 2400 mm³.
function plate(ws, analysis, { problem = {}, more = {} } = {}) {
  object(
    ws,
    'opt/bar',
    { variables: {}, analysis: [{ problem: 'beam', ...analysis }], ...more },
    "import jscad from '@jscad/modeling'\nexport function main () { return jscad.primitives.cuboid({ size: [60, 10, 4], center: [30, 0, 2] }) }\n",
  );
  write(ws, 'projects/opt/problems/beam.json', {
    title: 'Cantilever',
    material: 'pla',
    thickness: 4,
    cell: 1,
    volume: 0.9,
    space: { at: [30, 0], size: [60, 10] },
    supports: [{ at: [0.5, 0], size: [1, 10] }],
    loads: [{ at: [60, 0], r: 1, force: [0, -10], case: 'down' }],
    ...problem,
  });
}
// The findings of cad check opt/bar (its exit status held to them by the helper) by code: the levels of each
const levels = (cad) => {
  const out = {};
  for (const x of cad.findings('check', 'opt/bar', '--json'))
    if (x.code?.startsWith('fea.')) (out[x.code] ??= []).push(x.level);
  return out;
};

test("a plate that bends past its limit, a volume off its target and an analysis of a part that isn't there fail; made right they pass", () => {
  const { ws, cad, done } = workspace();
  try {
    plate(ws, { max_deflection: 0.1, volume: 3000 });
    let got = levels(cad);
    assert.deepEqual(got['fea.deflection'], ['fail'], JSON.stringify(got));
    assert.deepEqual(got['fea.volume'], ['fail']);
    assert.deepEqual(got['fea.report'], ['info'], 'its report is written all the same');
    plate(ws, { max_deflection: 2, volume: 2400 });
    got = levels(cad);
    assert.deepEqual(got['fea.deflection'], ['pass'], JSON.stringify(got));
    assert.deepEqual(got['fea.volume'], ['pass']);

    plate(ws, { part: 'lid' });
    got = levels(cad);
    assert.deepEqual(got['fea.part'], ['fail'], JSON.stringify(got));
    plate(ws, { part: 'body' });
    assert.equal(levels(cad)['fea.part'], undefined);
  } finally {
    done();
  }
});

test('cells too coarse for the plate warn that it is rough and has not settled; fine cells settle', () => {
  const { ws, cad, done } = workspace();
  try {
    // 4 mm cells across a 10 mm plate: under four cells thick, and far from what cells a quarter bigger give
    plate(ws, { cell: 4 });
    let got = levels(cad);
    assert.deepEqual(got['fea.coarse'], ['warn'], JSON.stringify(got));
    assert.deepEqual(got['fea.settled'], ['warn']);
    plate(ws, { cell: 0.5 });
    got = levels(cad);
    assert.equal(got['fea.coarse'], undefined, JSON.stringify(got));
    assert.deepEqual(got['fea.settled'], ['pass']);
  } finally {
    done();
  }
});

test('a safety-critical part with no test or independent analysis recorded warns that it is unverified; recorded, it passes', () => {
  const { ws, cad, done } = workspace();
  try {
    plate(ws, {}, { problem: { critical: true } });
    let got = levels(cad);
    assert.deepEqual(got['fea.unverified'], ['warn'], JSON.stringify(got));
    assert.equal(got['fea.verified'], undefined);
    plate(
      ws,
      {},
      {
        problem: { critical: true },
        more: {
          verification: [
            { kind: 'test', date: '2026-12-01', summary: 'Hung 2 kg at the tip: it bent 1.6 mm and held' },
          ],
        },
      },
    );
    got = levels(cad);
    assert.deepEqual(got['fea.verified'], ['pass'], JSON.stringify(got));
    assert.equal(got['fea.unverified'], undefined);
  } finally {
    done();
  }
});
