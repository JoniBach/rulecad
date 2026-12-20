// A board's geometry helpers are written once (issue #488): pcb's modules had the distance from a point to a segment
// nine times over, a point-in-polygon test three times and union-find seven, each copy pasted inside another function.
// The distance and the polygon test are now @rulecad/fea/geom's (held to its own tests there), taken through
// geometry.mjs for a board's { x, y } points; union-find, and the nearest point on a segment, are geometry.mjs's own.
// These hold them to known answers: a polygon with a hole, a point on an edge, a segment of no length, joins in any order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pointSegmentDistance, pointInPolygon } from '@rulecad/fea/geom';
import {
  r4,
  turnOf,
  toSegment,
  nearestOnSegment,
  segmentsGap,
  insidePoints,
  unionFind,
  traceNets,
} from '../geometry.mjs';
import { inside } from '@rulecad/pcb';

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

test('the distance from a point to a segment: across it, past either end, and to a segment of no length', () => {
  const a = { x: 0, y: 0 },
    b = { x: 10, y: 0 };
  assert.equal(toSegment({ x: 4, y: 3 }, a, b), 3);
  assert.equal(toSegment({ x: -3, y: 4 }, a, b), 5); // past a: to a
  assert.equal(toSegment({ x: 13, y: -4 }, a, b), 5); // past b: to b
  assert.equal(toSegment({ x: 3, y: 4 }, a, a), 5); // no length: to the point
  assert.equal(toSegment({ x: 5, y: 0 }, a, b), 0); // on it
  // the same number as fea's, to the bit, for points given as { x, y }
  const p = { x: 1.3, y: 0.7 },
    c = { x: 0.1, y: -2.9 },
    d = { x: 3.3, y: 1.7 };
  assert.equal(toSegment(p, c, d), pointSegmentDistance([p.x, p.y], [c.x, c.y], [d.x, d.y]));
});

test('the nearest point on a segment, with its distance', () => {
  const near = nearestOnSegment({ x: 4, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 });
  assert.deepEqual(near, { d: 3, p: { x: 4, y: 0 } });
  assert.deepEqual(nearestOnSegment({ x: -1, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 2 }), {
    d: Math.hypot(3, 2),
    p: { x: 2, y: 2 },
  });
  assert.deepEqual(nearestOnSegment({ x: 20, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 }).p, { x: 10, y: 0 });
});

test('the least gap between two segments: 0 where they cross, else the nearest ends', () => {
  assert.equal(segmentsGap({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }), 0);
  assert.equal(segmentsGap({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 2 }, { x: 10, y: 2 }), 2); // side by side
  assert.equal(segmentsGap({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 13, y: 4 }, { x: 20, y: 4 }), 5); // end to end
  assert.equal(segmentsGap({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }), 0); // one touches the other
});

test('a point in a polygon: inside, outside, and in a hole of a polygon with holes', () => {
  assert.equal(insidePoints(square, { x: 5, y: 5 }), true);
  assert.equal(insidePoints(square, { x: 15, y: 5 }), false);
  assert.equal(insidePoints(square, { x: -0.001, y: 5 }), false);
  assert.equal(insidePoints([], { x: 0, y: 0 }), false);
  // a hole: a loop inside the outline, either way round, is outside
  const hole = [
    { x: 3, y: 3 },
    { x: 7, y: 3 },
    { x: 7, y: 7 },
    { x: 3, y: 7 },
  ];
  assert.equal(insidePoints([square, hole], { x: 5, y: 5 }), false);
  assert.equal(insidePoints([square, [...hole].reverse()], { x: 5, y: 5 }), false);
  assert.equal(insidePoints([square, hole], { x: 1, y: 5 }), true);
  // the board's inside(points, x, y) is the same test
  assert.equal(inside(square, 5, 5), true);
  assert.equal(inside(square, 11, 5), false);
});

test('a point on an edge reads as fea reads it, whichever way the polygon runs', () => {
  for (const loop of [square, [...square].reverse()])
    for (const p of [
      { x: 0, y: 5 },
      { x: 10, y: 5 },
      { x: 5, y: 0 },
      { x: 5, y: 10 },
      { x: 0, y: 0 },
    ])
      assert.equal(
        insidePoints(loop, p),
        pointInPolygon(
          [p.x, p.y],
          loop.map((q) => [q.x, q.y]),
        ),
        JSON.stringify(p),
      );
});

test('union-find: joined in any order, every member finds one root; one never joined finds itself', () => {
  const u = unionFind();
  u.join('a', 'b');
  u.join('c', 'd');
  u.join('b', 'd');
  u.add('e');
  assert.equal(u.find('a'), u.find('c'));
  assert.equal(u.find('b'), u.find('d'));
  assert.notEqual(u.find('a'), u.find('e'));
  assert.equal(u.find('e'), 'e');
  assert.equal(u.has('e'), true);
  assert.equal(u.has('f'), false);
  assert.equal(u.find('f'), 'f'); // not in it: itself, and still not in it
  assert.equal(u.has('f'), false);
  // the root is where the last join put it (join(a, b) puts a's set under b's root), as each copy did
  const v = unionFind();
  v.join(1, 2);
  v.join(2, 3);
  assert.equal(v.find(1), 3);
  // a long chain, joined end to end, still finds one root
  const w = unionFind();
  for (let i = 0; i < 1000; i++) w.join(i, i + 1);
  assert.equal(new Set(Array.from({ length: 1001 }, (_, i) => w.find(i))).size, 1);
});

test("a board's nets from its source traces: the ports and nets each joins are one net", () => {
  const json = [
    { type: 'source_trace', source_trace_id: 't1', connected_source_port_ids: ['p1', 'p2'] },
    { type: 'source_trace', source_trace_id: 't2', connected_source_port_ids: ['p2', 'p3'] },
    {
      type: 'source_trace',
      source_trace_id: 't3',
      connected_source_port_ids: ['p4'],
      connected_source_net_ids: ['n1'],
    },
    { type: 'pcb_trace', pcb_trace_id: 'x' },
  ];
  const net = traceNets(json);
  assert.equal(net.find('t1'), net.find('t2'));
  assert.equal(net.find('p1'), net.find('p3'));
  assert.equal(net.find('t3'), net.find('n1'));
  assert.notEqual(net.find('t1'), net.find('t3'));
  assert.equal(net.has('x'), false);
});

test('lengths to the micron and turns in degrees', () => {
  assert.equal(r4(0.30000000000000004), 0.3);
  assert.equal(Object.is(r4(-0.00001), 0), true); // never -0
  assert.equal(turnOf(-90), 270);
  assert.equal(turnOf(450.0001), 90);
  assert.equal(turnOf('180'), 180); // as KiCad's text gives it
});

test("pcb's shipped modules write none of these again: they take them from geometry.mjs or @rulecad/fea/geom", () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const copies = {
    // t clamped to the segment, as every copy of the point-to-segment distance was written
    'point to segment': /Math\.max\(0, Math\.min\(1, /,
    // an edge crossed by the ray: one end above the point's height and the other not
    'point in polygon': /\.y > [\w.]+ !== [\w.[\]]+\.y > /,
    // a parent chain followed up to its root
    'union-find': /while \(\w+(?:\.get\((\w+)\)|\[(\w+)\]) !== \1\2\)/,
  };
  const found = [];
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.mjs') && n !== 'test.mjs' && n !== 'geometry.mjs')) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const [what, re] of Object.entries(copies)) if (re.test(text)) found.push(`${f}: ${what}`);
  }
  assert.deepEqual(found, []);
  // (the patterns find the copies as they were written)
  assert.match(
    't = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;',
    copies['point to segment'],
  );
  assert.match('if (a.y > y !== b.y > y && x < 1) hit = !hit;', copies['point in polygon']);
  assert.match('edge[a].y > q.y !== edge[z].y > q.y &&', copies['point in polygon']);
  assert.match('while (parent.get(x) !== x) x = parent.get(x);', copies['union-find']);
  assert.match('while (up[i] !== i) i = up[i] = up[up[i]];', copies['union-find']);
});
