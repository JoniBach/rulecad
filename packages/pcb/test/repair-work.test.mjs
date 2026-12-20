// A board's repair after routing (the connections in a design-rule error routed again round every good track) is
// bounded by work, a count of the router's steps, not by the clock (issue #585). Each repair attempt used to get a
// minute of clock time, so on a busy machine or a slow runner an attempt stopped sooner and the board came out with
// other tracks: two people checking one design could get different verdicts. The clock is kept only as a safety stop,
// far beyond what the steps take, and a repair it stops is reported.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { part, render, checks, routeStore } from '@rulecad/pcb';
import * as circuit from '../circuit.mjs';

// (read through the module, so that on code without it only the tests that set it fail, at their assertions)
const repairLimits = circuit.repairLimits ?? {};

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
const node22 = Number(process.versions.node.split('.')[0]) >= 22;

// Four parts in a row above four below, each joined to the one across from it reversed, so every track crosses the
// others. The fab's gap (0.3 mm) is wider than the gap the router keeps (0.1 mm), so the first route has vias too close
// to pads and the repair runs its rounds: a crowded board in miniature, routed in seconds
const board = () => ({
  center: { x: 0, y: 0 },
  width: 11,
  height: 10,
  thickness: 1.6,
  track: 0.15,
  clearance: 0.1,
  autoroute: true,
  fab: { track_min: 0.1, gap_min: 0.3 },
  parts: [0, 1, 2, 3].flatMap((i) => [
    part(`A${i}`, '0603', (i - 1.5) * 2, -3, { rotation: 90 }),
    part(`B${i}`, '0603', (i - 1.5) * 2, 3, { rotation: 90 }),
  ]),
  traces: [],
  nets: Object.fromEntries([0, 1, 2, 3].map((i) => [`N${i}`, [`A${i}.1`, `B${3 - i}.1`]])),
});
const tracks = (json) =>
  json
    .filter((e) => e.type === 'pcb_trace' || e.type === 'pcb_via')
    .map((e) => (e.type === 'pcb_via' ? ['via', e.x, e.y] : e.route.map((p) => [p.x, p.y, p.layer ?? p.route_type])));
const repaired = (json) => json.find((e) => e.type === 'pcb_board').rulecad_repair;

// A clock that moves on by `ms` each time it is read: the router reads it once a step, so each step seems to take that
// long, as on a machine many times slower than this one
const slowClock = (ms) => {
  let t = Date.now();
  return () => (t += ms);
};
const withLimits = async (limits, f) => {
  const was = { ...repairLimits };
  Object.assign(repairLimits, limits);
  try {
    return await f();
  } finally {
    Object.assign(repairLimits, was);
  }
};

test(
  'the repair gives the same tracks however long each router step takes',
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const was = process.env.RULECAD_ROUTE_CACHE;
    delete process.env.RULECAD_ROUTE_CACHE; // (every route searched, none read back)
    routeStore(null);
    try {
      const quick = await render(board());
      // Each step a twentieth of a second: a minute of clock is 1200 steps, under what each attempt here takes. The
      // machine's own clock is slowed (Date.now), as a busy machine would be, so the test needs no hook in the code
      const clock = slowClock(50);
      mock.method(Date, 'now', clock);
      let slow;
      try {
        slow = await render(board());
      } finally {
        mock.restoreAll();
      }
      assert.deepEqual(tracks(slow), tracks(quick), 'the same tracks and vias on a slow machine');
      const r = repaired(quick);
      assert.ok(r?.attempts > 0, `the board needs repairing, so the test tests something (${JSON.stringify(r)})`);
      assert.equal(r.cut, 0, 'no repair attempt stopped by the clock');
      assert.deepEqual(repaired(slow), r, 'the same repair, to the step');
    } finally {
      if (was !== undefined) process.env.RULECAD_ROUTE_CACHE = was;
    }
  },
);

test(
  'a repair the safety clock stops is reported: the board may come out otherwise on another machine',
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const was = process.env.RULECAD_ROUTE_CACHE;
    delete process.env.RULECAD_ROUTE_CACHE;
    routeStore(null);
    try {
      // a step takes a minute: the first one runs past the safety stop
      const json = await withLimits({ now: slowClock(60000) }, () => render(board()));
      const r = repaired(json);
      assert.ok(r.cut > 0, `an attempt cut short (${JSON.stringify(r)})`);
      const found = await checks(json, { jlcpcb });
      const warn = found.find((f) => f.level === 'warn' && f.code === 'pcb.repair.cut');
      assert.ok(
        warn,
        `a warning about the repair (the check said: ${found
          .filter((f) => f.level !== 'pass')
          .map((f) => f.text)
          .join(' | ')})`,
      );
      assert.equal(warn.values.cut, r.cut);
    } finally {
      if (was !== undefined) process.env.RULECAD_ROUTE_CACHE = was;
    }
  },
);

test(
  'a repair stopped by its work stops at the same step on any machine',
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const was = process.env.RULECAD_ROUTE_CACHE;
    delete process.env.RULECAD_ROUTE_CACHE;
    routeStore(null);
    try {
      // 2000 steps: under what each attempt here needs, so every attempt is stopped by its work and the first route
      // stands; the same on a quick machine and a slow one, and never reported as cut short
      const quick = await withLimits({ steps: 2000 }, () => render(board()));
      const slow = await withLimits({ steps: 2000, now: slowClock(50) }, () => render(board()));
      assert.deepEqual(tracks(slow), tracks(quick), 'the same tracks and vias');
      assert.deepEqual(repaired(slow), repaired(quick), 'the same repair');
      assert.equal(repaired(quick).cut, 0, 'stopped by its work, not by the clock');
      assert.equal(repaired(quick).steps, 2000, 'each attempt stopped at its last step');
    } finally {
      if (was !== undefined) process.env.RULECAD_ROUTE_CACHE = was;
    }
  },
);
