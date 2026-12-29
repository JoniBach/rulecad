// A rail's findings work out their numbers, then a verdict, then the sentence (issue #479, review findings
// cq-hardware-3 and cq-cad-assemblies-frames-5). Their values and codes are held here to hand sums; and every finding
// of the cases in finding-values.cases.mjs, its level, code, values and text, is held to finding-values.fixture.json,
// recorded before the checks were cut up, so that no message moved when they were. (Its PLA figures were recorded
// again when the pla set took edition V3.0 of the maker's sheet, issue #1101: only they moved.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CASES } from './finding-values.cases.mjs';
import { railModel, guideFit } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
import { byCode } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const FIXTURE = JSON.parse(fs.readFileSync(new URL('./finding-values.fixture.json', import.meta.url), 'utf8'));

test('every case gives the findings recorded before the checks were cut up: level, code, values and text', () => {
  assert.deepEqual(Object.keys(FIXTURE).sort(), CASES.map(([name]) => name).sort(), 'the cases and the fixture');
  for (const [name, run] of CASES)
    assert.deepEqual(
      // (as JSON keeps them: a finding with no values has none)
      JSON.parse(
        JSON.stringify(run().findings.map(({ level, code, values, text }) => ({ level, code, values, text }))),
      ),
      FIXTURE[name],
      name,
    );
});

test("railModel: its holes at the rail's pitch, its end holes against half the pitch, its travel, by hand", () => {
  // an MGN12 rail, holes 25 mm apart: 305 mm takes 12 holes, (305 - 11 × 25) / 2 = 15 mm from each end, over half
  // the pitch, so warned of; 300 mm leaves 12.5 mm, half the pitch exactly, which passes
  const r = railModel('rail-mgn12', { length: 305 });
  assert.deepEqual(byCode(r, 'guide.holes')[0].values, { holes: 12, pitch: 25, end: 15 });
  assert.deepEqual(byCode(r, 'guide.end')[0].values, { end: 15, pitch: 25, standard: 10 });
  assert.equal(byCode(r, 'guide.end')[0].level, 'warn');
  assert.deepEqual(byCode(railModel('rail-mgn12', { length: 300 }), 'guide.end'), []);
  // travel: the length less the carriages' lengths, each carriage in its own share of the rail
  const two = byCode(railModel('rail-mgn12', { length: 300, carriages: 2 }), 'guide.travel')[0].values;
  assert.equal(two.carriages, 2);
  assert.equal(two.lane, 150);
  assert.ok(Math.abs(two.travel - (150 - two.length)) < 1e-6, `${two.travel} = 150 - ${two.length}`);
});

test("guideFit: no slot nut of the rail's thread fails, naming the threads its nuts take and a printed carrier", () => {
  const f = byCode(guideFit(railModel('rail-mgn7', { length: 200 }), '2020-misumi-hfs5'), 'guide.fit');
  assert.deepEqual(
    f.map((x) => x.level),
    ['pass', 'fail'],
  );
  assert.deepEqual(f[1].values, { thread: 'M2' });
  assert.equal(f[1].refs.slot, 'slot-6-misumi');
  assert.equal(f[1].refs.carrier, 'carrier-6-misumi-m2-nut');
  // where no printed carrier fits either, none is named
  const g = byCode(guideFit(railModel('rail-mgn7', { length: 200 }), '1515-openbeam'), 'guide.fit');
  assert.equal(g[1].level, 'fail');
  assert.equal(g[1].refs.carrier, undefined);
});
