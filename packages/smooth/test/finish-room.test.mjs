// The finish where a track has little room (issue #585, from the thin-picro module, which failed its finish on four
// tracks leaving SMD pads at an angle and three acute corners):
//  - a track whose straight square exit is blocked (a via just past the pad's edge) leaves square and crosses over at
//    45° to the line it carries on along: a dog-leg, two obtuse bends, where a straight stub has no room;
//  - two tracks of a net lying along each other from a joint (the router's loop back to one pad), their centre lines
//    never half a track's width apart, are one piece of copper with no notch between them: not an acute corner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishCircuit, unfinished, distance } from '@rulecad/smooth';

const wire = (x, y, w = 0.15) => ({ route_type: 'wire', x, y, width: w, layer: 'top' });
const board = (rest) => [
  { type: 'pcb_board', center: { x: 0, y: 0 }, width: 20, height: 20, min_trace_to_pad_edge_clearance: 0.15 },
  { type: 'source_trace', source_trace_id: 'stA', connected_source_port_ids: ['spA'] },
  { type: 'source_trace', source_trace_id: 'stB', connected_source_port_ids: ['spB'] },
  ...rest,
];

// A 0.56 x 0.62 mm pad of net A, its track leaving its corner at 45° and on to the right along y = -0.312; with `via`,
// a via of net B just past the pad's right edge, above the track, so a straight run out of the right edge passes too
// close to it, and one out of the bottom edge would have to turn back up (an acute bend)
const exitBoard = (via) =>
  board([
    {
      type: 'pcb_smtpad',
      pcb_smtpad_id: 'pa',
      pcb_port_id: 'portA',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 0.56,
      height: 0.62,
      layer: 'top',
    },
    { type: 'pcb_port', pcb_port_id: 'portA', source_port_id: 'spA' },
    ...(via
      ? [
          {
            type: 'pcb_via',
            pcb_via_id: 'vb',
            pcb_trace_id: 'tb',
            x: 0.58,
            y: 0.305,
            outer_diameter: 0.3,
            hole_diameter: 0.15,
            layers: ['top', 'bottom'],
          },
          { type: 'pcb_trace', pcb_trace_id: 'tb', source_trace_id: 'stB', route: [wire(0.58, 0.305), wire(0.58, 3)] },
        ]
      : []),
    {
      type: 'pcb_trace',
      pcb_trace_id: 't0',
      source_trace_id: 'stA',
      route: [wire(0, 0), wire(0.31, -0.311, 0.1), wire(4, -0.312, 0.1)],
    },
  ]);
const route = (json) => json.find((e) => e.pcb_trace_id === 't0').route.map((p) => [p.x, p.y]);

test('a track whose square exit has a via in its way leaves square, then crosses over at 45°', () => {
  const { json, left } = finishCircuit(exitBoard(true), { movable: (t) => t.pcb_trace_id === 't0' });
  assert.deepEqual(left, [], 'nothing left unfinished');
  const r = route(json);
  // out of the right edge (x 0.28) and a stub past it, level; then 45° down to y = -0.312; then on as before
  assert.equal(r.length, 4, `a dog-leg: ${JSON.stringify(r)}`);
  assert.ok(Math.abs(r[1][1]) < 1e-9 && r[1][0] > 0.28, 'leaves the right edge square');
  assert.ok(Math.abs(r[2][0] - r[1][0] - (r[1][1] - r[2][1])) < 1e-9, 'crosses over at 45°');
  assert.ok(Math.abs(r[2][1] + 0.312) < 1e-3, 'onto the line it carries on along');
  assert.deepEqual(r[3], [4, -0.312]);
  const via = { circle: { x: 0.58, y: 0.305, r: 0.15 } },
    t = json.find((e) => e.pcb_trace_id === 't0');
  for (let i = 0; i + 1 < t.route.length; i++) {
    const gap = distance(t.route[i], t.route[i + 1], via) - 0.15 / 2;
    assert.ok(gap >= 0.15 - 1e-9, `its copper ${gap.toFixed(3)} mm from the via, under the 0.15 mm clearance`);
  }
  assert.deepEqual(unfinished(json), { exits: [], acute: [] }, 'and the check finds nothing left');
});

test('with nothing in the way, the track still leaves straight out of the edge, no dog-leg', () => {
  const { json, left } = finishCircuit(exitBoard(false), { movable: (t) => t.pcb_trace_id === 't0' });
  assert.deepEqual(left, []);
  assert.equal(route(json).length, 3, `a stub and on: ${JSON.stringify(route(json))}`);
});

// From a via of net A, two tracks of net A 0.79 mm long, one level and one up by `dy`, then both up to y = 0.6
const loopBoard = (dy) =>
  board([
    {
      type: 'pcb_via',
      pcb_via_id: 'va',
      pcb_trace_id: 't1',
      x: 0,
      y: 0,
      outer_diameter: 0.3,
      hole_diameter: 0.15,
      layers: ['top', 'bottom'],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 't1',
      source_trace_id: 'stA',
      route: [wire(0, 0), wire(0.79, 0), wire(0.79, 0.6)],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 't2',
      source_trace_id: 'stA',
      route: [wire(0, 0), wire(0.79, dy), wire(0.79 + dy / 4, 0.6)],
    },
  ]);

test('two tracks lying along each other at 2.6°, never half a track apart, are no acute corner', () => {
  // 0.036 mm apart at most (the tracks are 0.15 mm wide): one piece of copper. It used to be listed, as a corner whose
  // arms were too short to cover its notch, and the module failed its finish on it
  assert.deepEqual(unfinished(loopBoard(0.036)).acute, []);
});

test('two tracks that part at 21° are still an acute corner', () => {
  const acute = unfinished(loopBoard(0.3)).acute;
  assert.ok(
    acute.some((a) => a.at.x === 0 && a.at.y === 0 && Math.abs(a.angle - 20.8) < 0.1),
    `the corner at the via is listed: ${JSON.stringify(acute)}`,
  );
});

// A short track straight from one pad to another just beside it (the thin-picro module's at 12.03, 2.76): each end is
// finished in turn, and the second must not undo the first by carrying on past the point the first placed
const padAt = (id, port, x, y, w = 0.56, h = 0.62, layer = 'top') => ({
  type: 'pcb_smtpad',
  pcb_smtpad_id: id,
  pcb_port_id: port,
  shape: 'rect',
  x,
  y,
  width: w,
  height: h,
  layer,
});
test('a short track between two pads leaves both square', () => {
  const json = board([
    padAt('pa', 'portA', 0, 0),
    padAt('pb', 'portB', -0.243, -1.2),
    { type: 'pcb_port', pcb_port_id: 'portA', source_port_id: 'spA' },
    { type: 'pcb_port', pcb_port_id: 'portB', source_port_id: 'spA' },
    { type: 'pcb_trace', pcb_trace_id: 't0', source_trace_id: 'stA', route: [wire(0, 0), wire(-0.243, -1.2)] },
  ]);
  const { json: out, left } = finishCircuit(json);
  assert.deepEqual(left, [], 'nothing left unfinished');
  assert.deepEqual(unfinished(out).exits, [], `both ends square: ${JSON.stringify(route(out))}`);
});

// A narrow pad (0.3 x 0.8 mm, a USB-C socket's, its neighbours 0.5 mm either side) whose track can't leave straight
// down from its centre: a via of another net sits just off its corner. The exit slides along the edge, away from the
// via, still inside the pad's width
test('an exit with no room from the middle of the edge slides along it', () => {
  const json = board([
    padAt('pa', 'portA', 0, 0, 0.3, 0.8),
    { type: 'pcb_port', pcb_port_id: 'portA', source_port_id: 'spA' },
    padAt('pl', 'portL', -0.5, 0, 0.3, 0.8),
    padAt('pr', 'portR', 0.5, 0, 0.3, 0.8),
    { type: 'pcb_port', pcb_port_id: 'portL', source_port_id: 'spB' },
    { type: 'pcb_port', pcb_port_id: 'portR', source_port_id: 'spB' },
    {
      type: 'pcb_via',
      pcb_via_id: 'vb',
      pcb_trace_id: 'tb',
      x: 0.36,
      y: -0.55,
      outer_diameter: 0.3,
      hole_diameter: 0.15,
      layers: ['top', 'bottom'],
    },
    { type: 'pcb_trace', pcb_trace_id: 'tb', source_trace_id: 'stB', route: [wire(0.36, -0.55), wire(3, -0.55)] },
    {
      type: 'pcb_trace',
      pcb_trace_id: 't0',
      source_trace_id: 'stA',
      route: [wire(0, 0), wire(-0.13, -0.54), wire(-0.33, -0.75), wire(-0.33, -3)],
    },
  ]);
  const { json: out, left } = finishCircuit(json, { movable: (t) => t.pcb_trace_id === 't0' });
  assert.deepEqual(left, [], 'nothing left unfinished');
  assert.deepEqual(unfinished(out), { exits: [], acute: [] }, 'and the check finds nothing left');
  const r = route(out);
  assert.ok(
    r[1][0] < 0 && r[1][0] >= -0.075 - 1e-9 && Math.abs(r[1][1]) < 1e-9,
    `slid across the pad: ${JSON.stringify(r)}`,
  );
  const via = { circle: { x: 0.36, y: -0.55, r: 0.15 } },
    t = out.find((e) => e.pcb_trace_id === 't0');
  for (let i = 0; i + 1 < t.route.length; i++)
    assert.ok(distance(t.route[i], t.route[i + 1], via) - 0.075 >= 0.15 - 1e-9, 'its copper keeps the clearance');
});

// A routed track joining the end of a kept one at 10.8°, from the side away from a track of another net that runs
// beside the kept one 0.1495 mm off (Sea-Picro's own spacing, a hair under the 0.15 mm clearance). The piece across the
// corner lies between the two tracks it joins, so it comes no nearer that track than the kept one already does: laid
test('a corner beside a track packed a hair under the clearance is still filled', () => {
  const json = board([
    {
      type: 'pcb_trace',
      pcb_trace_id: 'kept',
      source_trace_id: 'stA',
      route: [wire(-7.752, -6.0505), wire(-9.524, -6.0505)],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 'routed',
      source_trace_id: 'stA',
      route: [wire(-8.036, -7.054), wire(-8.919, -6.166), wire(-9.524, -6.0505)],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 'other',
      source_trace_id: 'stB',
      route: [wire(-9.6481, -5.751), wire(-7.876, -5.751)],
    },
  ]);
  const { json: out, left, fills } = finishCircuit(json, { clearance: 0.15 });
  assert.deepEqual(left, [], 'nothing left unfinished');
  assert.equal(fills.length, 1, 'a piece across the corner');
  assert.deepEqual(unfinished(out).acute, []);
  const fill = out.find((e) => e.rulecad_fill),
    other = { capsule: { a: { x: -9.6481, y: -5.751 }, b: { x: -7.876, y: -5.751 }, r: 0.075 } };
  assert.ok(
    distance(fill.route[0], fill.route[1], other) >=
      distance({ x: -7.752, y: -6.0505 }, { x: -9.524, y: -6.0505 }, other) - 1e-9,
    'no nearer the other track than the kept one is',
  );
});

// Two tracks of a net leaving one via side by side, 4.3° apart, each on its way somewhere else (the module's at
// -14.489, 4.532): their copper overlaps, then parts in a long thin notch. The bend of one is moved onto the other, so
// they run as one piece of copper until they part, and the corner where they part is filled
test('two tracks of a net leaving a point side by side run as one until they part', () => {
  const bottom = (x, y) => ({ ...wire(x, y), layer: 'bottom' });
  const json = board([
    {
      type: 'pcb_via',
      pcb_via_id: 'va',
      pcb_trace_id: 't1',
      x: 0,
      y: 0,
      outer_diameter: 0.3,
      hole_diameter: 0.15,
      layers: ['top', 'bottom'],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 't1',
      source_trace_id: 'stA',
      route: [bottom(0, 0), bottom(-0.355, 0), bottom(-1.675, -2.298)],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 't2',
      source_trace_id: 'stA',
      route: [bottom(0, 0), bottom(-0.283, 0.021), bottom(-1.648, -1.744), bottom(-2.362, -1.236)],
    },
  ]);
  assert.ok(unfinished(json).acute.length > 0, 'the notch is found before finishing');
  const { json: out, left } = finishCircuit(json);
  assert.deepEqual(left, [], 'nothing left unfinished');
  assert.deepEqual(unfinished(out).acute, [], 'and the check finds no acute corner');
});

// The same where one track carries on through the point (it arrives on the top layer and changes layer at a via there),
// so it has no end at the joint to move: its bend, inside the other's copper, is moved onto the other's centre line
const throughVia = (w2, oy) => {
  const bottom = (x, y, w = 0.15) => ({ ...wire(x, y, w), layer: 'bottom' });
  return board([
    {
      type: 'pcb_via',
      pcb_via_id: 'va',
      pcb_trace_id: 't2',
      x: 0,
      y: 0,
      outer_diameter: 0.3,
      hole_diameter: 0.15,
      layers: ['top', 'bottom'],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 't1',
      source_trace_id: 'stA',
      route: [bottom(0, 0), bottom(-0.355, 0), bottom(-1.675, -2.298)],
    },
    {
      type: 'pcb_trace',
      pcb_trace_id: 't2',
      source_trace_id: 'stA',
      route: [
        wire(1.5, 1.5, w2),
        wire(0, 0, w2),
        { route_type: 'via', x: 0, y: 0, from_layer: 'top', to_layer: 'bottom' },
        bottom(0, 0, w2),
        bottom(-0.283, oy, w2),
        bottom(-1.648, -1.744, w2),
        bottom(-2.362, -1.236, w2),
      ],
    },
  ]);
};
const t2 = (json) => json.find((e) => e.type === 'pcb_trace' && e.pcb_trace_id === 't2');

test('a track that carries on through the point has its bend moved onto the other track', () => {
  const json = throughVia(0.15, 0.021);
  assert.ok(unfinished(json).acute.length > 0, 'the notch is found before finishing');
  const { json: out, left } = finishCircuit(json);
  assert.deepEqual(left, [], 'nothing left unfinished');
  assert.deepEqual(unfinished(out).acute, [], 'and the check finds no acute corner');
  const bend = t2(out).route[4];
  assert.ok(Math.abs(bend.y) < 1e-9 && bend.x < 0, `its bend on the other's centre line: ${JSON.stringify(bend)}`);
  assert.equal(t2(out).route[3].x, 0, 'and it still leaves the via');
});
