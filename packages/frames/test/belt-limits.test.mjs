// beltLayout holds a belt to its own limits without cad (#401): a tension past the belt's breaking strength is refused
// at once (it used to size a clamp of thousands of teeth and run out of memory), one past its rated tension warns and
// one under its least static tension fails; an idler off square fails belt.line and a cut the tensioner cannot take up
// fails belt.tensioner; runClips refuses a count of clips no run needs; a rail or carriage missing a figure, or no
// layout at all, is refused naming the field; a clamp whose screws go less far into the carriage than steel asks warns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beltLayout, beltClampModel, railModel, runClips } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
import { byCode } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const P = '2020-misumi-hfs5';
const m = railModel('rail-mgn12', { length: 300, variant: 'MGN12H' }),
  c = m.carriage,
  lane = m.lanes[0];
const rail = { from: 30, length: 300, width: m.rail.width, height: m.rail.height },
  carriage = {
    top: c.height,
    width: c.width,
    length: c.lengthMax,
    clearance: c.clearance,
    holes: c.holes,
    thread: c.thread,
    depth: c.depth,
    rest: lane.rest,
    travel: lane.travel,
  };
const layout = (o = {}) => beltLayout(P, { beam: 400, rail, carriage, ...o });
const quick = (fn, re) => {
  const t0 = Date.now();
  assert.throws(fn, re);
  assert.ok(Date.now() - t0 < 1000, `refused after ${Date.now() - t0} ms`);
};

test('a tension past the belt breaking strength, or a run of a billion clips, is refused in under a second', () => {
  quick(() => layout({ tension: 1e6 }), /beltLayout: tension 1000000 N is past gt2-belt-6's 556 N breaking strength/);
  quick(() => layout({ tension: 600 }), /past gt2-belt-6's 556 N breaking strength/);
  quick(
    () => runClips(1e9),
    /runClips: a 1000000000 mm run at 100 mm between clips takes 10000001 clips, past the 1000 clips at most/,
  );
  quick(() => runClips(1000, { pitch: 1e-6 }), /runClips: pitch .* 1 mm or more/);
  assert.equal(runClips(99900).count, 1000);
  assert.throws(() => runClips(100000), /takes 1001 clips, past the 1000 clips at most/);
});

test('the layout passes its default tension, warns past the rated tension and fails under the least', () => {
  const ok = byCode(layout(), 'belt.tension');
  assert.deepEqual(
    ok.map((f) => f.level),
    ['pass'],
  );
  assert.deepEqual([ok[0].values.least, ok[0].values.rated, ok[0].values.breaking], [9.3, 173, 556]);
  // 500 N is 2.9 times the rated tension: on a 400 mm beam the block then meets the rail, so a 700 mm beam
  const hi = byCode(beltLayout(P, { beam: 700, rail, carriage, tension: 500 }), 'belt.tension');
  assert.equal(hi[0].level, 'warn', hi[0].text);
  assert.match(hi[0].text, /past gt2-belt-6's 173 N rated tension/);
  const lo = byCode(layout({ tension: 5 }), 'belt.tension');
  assert.equal(lo[0].level, 'fail', lo[0].text);
  assert.match(lo[0].text, /under gt2-belt-6's 9\.3 N least static tension/);
});

test('an idler off square fails belt.line and a cut the tensioner cannot take up fails belt.tensioner', () => {
  const L = layout();
  for (const code of ['belt.line', 'belt.tensioner'])
    assert.deepEqual(
      byCode(L, code).map((f) => f.level),
      ['pass'],
      code,
    );
  const crooked = byCode(layout({ across: 50 }), 'belt.line')[0];
  assert.equal(crooked.level, 'fail', crooked.text);
  assert.match(crooked.text, /past the 0\.25° the belt is held to/);
  for (const cut of [100, 5000]) {
    const t = byCode(layout({ cut }), 'belt.tensioner')[0];
    assert.equal(t.level, 'fail', `${cut}: ${t.text}`);
    assert.match(t.text, /the tensioner's travel is used up; cut the belt/);
  }
});

test('a rail or carriage missing a figure, or no layout at all, is refused naming the field', () => {
  assert.throws(() => beltLayout(P, null), /beltLayout: beam is the beam's length, mm, above 0/);
  assert.throws(() => layout({ rail: {} }), /beltLayout: rail\.from is .*mm/);
  // (NaN is said as itself, not as the null JSON writes for it: the shared shown, issue #478)
  assert.throws(() => layout({ rail: { ...rail, length: NaN } }), /beltLayout: rail\.length is .*above 0 \(got NaN\)/);
  assert.throws(() => layout({ carriage: { ...carriage, travel: -5 } }), /beltLayout: carriage\.travel is .*0 or more/);
  assert.throws(() => layout({ carriage: { ...carriage, thread: 3 } }), /beltLayout: carriage\.thread is/);
  assert.throws(() => layout({ carriage: { ...carriage, holes: 'x' } }), /beltLayout: carriage\.holes are/);
  assert.throws(() => layout({ idlerAt: 'x' }), /beltLayout: idlerAt is the idler block's end/);
});

test('a clamp whose screws go into the carriage less far than steel asks of the thread warns fitting.screw', () => {
  const base = { carriageHoles: c.holes, thread: 'M3', width: c.width, length: c.lengthMax, rise: 8 };
  const shallow = beltClampModel({ ...base, carriageDepth: 1 }).findings.filter((f) => f.code === 'fitting.screw');
  assert.equal(shallow.length, 1);
  assert.equal(shallow[0].level, 'warn', shallow[0].text);
  assert.match(shallow[0].text, /1 mm into the carriage's tapped holes, under the 3 mm steel asks of an M3 thread/);
  const deep = beltClampModel({ ...base, carriageDepth: 3.5 }).findings.filter((f) => f.code === 'fitting.screw');
  assert.ok(deep.every((f) => f.level !== 'warn'));
});
