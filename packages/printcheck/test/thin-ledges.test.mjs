// A ledge half a millimetre wide is reported however the surface under it is cut into triangles (#856). check()
// leaves out an underside no wider than a print line anywhere (a step of a slope cut in layers), and the width it
// went by was the best of a few points spread over each triangle: a lower bound, short by up to a sixth of a
// triangle's side. On the lighter gear meshes of #827 the stepped planets' 0.5 mm ledge read 0.417 mm, under a line,
// and went unreported. The ledge here is that one in miniature: a low triangle 10 mm long reaching 0.5 mm out past
// the wall under it (test/defects/printcheck/_ledge.mjs), the widest circle in it 0.4987 mm across.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, ledges, triangles, widest } from '@rulecad/printcheck';
import { ledgeBlock, ledgeCut, circleIn, LEDGE } from '../../../test/defects/printcheck/_ledge.mjs';
import { curvedLedge } from '../../../test/defects/printcheck/_curved-ledge.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const CUTS = ['whole', 'quarters', 'fan', 'strip', 'skewed'];

test('the widest circle in a thin ledge reads within 0.01 mm of its true width, however the ledge is cut', () => {
  for (const apex of [LEDGE.C, [4.3, 0.3], [7.9, 0.62]]) {
    const truth = circleIn([LEDGE.A, LEDGE.B, apex]);
    for (const how of CUTS) {
      const read = widest(ledgeCut(how, { apex }));
      assert.ok(
        Math.abs(read - truth) <= 0.01,
        `apex ${apex}, cut ${how}: read ${read.toFixed(4)} mm, truly ${truth.toFixed(4)} mm`,
      );
    }
  }
});

test('the 0.5 mm ledge warns both as one big triangle and cut fine', () => {
  for (const fine of [false, true]) {
    const found = check(ledgeBlock({ fine }), printer, { slice: false });
    assert.equal(found.find((x) => x.code === 'print.closed')?.level, 'pass', said(found));
    const ledge = found.filter((x) => x.code === 'print.ledge');
    assert.ok(ledge.length === 1 && ledge[0].level === 'warn', `fine ${fine}:\n${said(found)}`);
    assert.match(ledge[0].text, /0\.5 mm/, `fine ${fine}:\n${said(found)}`);
  }
});

test('a ledge narrower than a print line is still left to the perimeter, however it is cut', () => {
  for (const fine of [false, true]) {
    const found = check(ledgeBlock({ apex: [4.3, 0.3], fine }), printer, { slice: false });
    assert.equal(found.filter((x) => x.code === 'print.ledge').length, 0, `fine ${fine}:\n${said(found)}`);
  }
});

test('an underside wholly over a support top reads at once, however many sides the top has', () => {
  // (the finer reading halves a piece while a wider circle could hide in it; a piece wholly over a top holds none, so
  // it is not halved: halved, it went on to the reading's whole budget, seconds against a top of 256 sides)
  const ring = Array.from({ length: 256 }, (_, i) => [
    10 + 15 * Math.cos((2 * Math.PI * i) / 256),
    10 + 15 * Math.sin((2 * Math.PI * i) / 256),
  ]);
  const face = [
    [0, 0],
    [20, 0],
    [20, 20],
    [0, 20],
  ];
  const started = performance.now();
  assert.equal(
    widest([face], () => false, [ring]),
    0,
  );
  const took = performance.now() - started;
  assert.ok(took < 1500, `took ${Math.round(took)} ms`);
  // (a top under part of it: the widest circle is in the corners left uncovered, reaching to the top's corner)
  const top = [
    [5, 5],
    [15, 5],
    [15, 15],
    [5, 15],
  ];
  assert.ok(Math.abs(widest([face], () => false, [top]) - 2 * Math.hypot(5, 5)) <= 0.01);
});

// A ledge is a ledge however many pieces the wall under it is drawn in (#1011). A point was taken to be held on both
// sides by the directions to every piece of held edge near it, and the pieces at the two far ends of one long wall lie
// nearly opposite each other: a ledge that tapers away at both ends read as a bridge once the wall's edge was in 24.
const bow = (long, out) => (x) => (4 * out * x * (long - x)) / long ** 2;
const judged = (o) => {
  const found = check(curvedLedge(o), printer, { slice: false });
  assert.equal(found.find((x) => x.code === 'print.closed')?.level, 'pass', said(found));
  return found.filter((x) => ['print.ledge', 'print.bridge', 'print.mid-air'].includes(x.code));
};
const CUT_IN = [1, 2, 4, 24, 96];

test('a curved ledge over a straight wall warns, reaching as far, however many pieces the wall is drawn in', () => {
  for (const [long, out] of [
    [40, 1],
    [20, 0.6],
    [60, 2.4],
    [40, 2],
  ])
    for (const frontPieces of [24, 96])
      for (const pieces of CUT_IN) {
        const found = judged({ long, pieces, frontPieces, front: bow(long, out) }),
          what = `${out} mm out on a ${long} mm wall in ${pieces} pieces:\n${said(found)}`;
        assert.deepEqual(
          found.map((x) => `${x.level} ${x.code}`),
          ['warn print.ledge'],
          what,
        );
        assert.ok(Math.abs(found[0].values.reach - out) <= 0.02, what);
      }
});

test('the 0.5 mm ledge cut in quarters, four and five times over, reaches 0.5 mm', () => {
  const alongWall = (a, b) => Math.abs(a[1]) < 1e-9 && Math.abs(b[1]) < 1e-9;
  const whole = ledges(ledgeCut('whole'), alongWall);
  assert.ok(Math.abs(whole - 0.5) < 1e-9);
  for (const times of [1, 2, 3, 4, 5]) {
    const cut = ledges(ledgeCut('quarters', { times }), alongWall);
    assert.ok(Math.abs(cut - whole) <= 0.02, `${4 ** times} triangles: ${cut} mm`);
  }
});

test('a ledge over a wall that curves gently warns, bowed out or in', () => {
  for (const [what, wall] of [
    ['bowed out by 2 mm', bow(60, 2)],
    ['bowed out by half a millimetre', bow(60, 0.5)],
    ['bowed in by half a millimetre', (x) => -bow(60, 0.5)(x)],
  ])
    for (const pieces of [24, 96]) {
      const found = judged({ long: 60, pieces, frontPieces: 96, wall, front: (x) => wall(x) + bow(60, 1)(x) });
      assert.deepEqual(
        found.map((x) => `${x.level} ${x.code}`),
        ['warn print.ledge'],
        `a wall ${what}, in ${pieces} pieces:\n${said(found)}`,
      );
      assert.ok(Math.abs(found[0].values.reach - 1) <= 0.02, `a wall ${what}, in ${pieces} pieces:\n${said(found)}`);
    }
});

test('a lip held at its two ends is a bridge when they are near enough, and a ledge when no line reaches', () => {
  // (a half-moon cut into a wall, its roof's front edge straight from tip to tip: lines run across it from side to side)
  for (const pieces of [4, 24, 96]) {
    const roof = (long) => judged({ long, pieces, frontPieces: 1, wall: (x) => -bow(long, 1)(x), front: () => 0 });
    assert.deepEqual(
      roof(4).map((x) => `${x.level} ${x.code}`),
      ['pass print.bridge'],
      `4 mm across, in ${pieces} pieces`,
    );
    const wide = roof(60);
    assert.deepEqual(
      wide.map((x) => `${x.level} ${x.code}`),
      ['warn print.ledge'],
      `60 mm across, in ${pieces} pieces`,
    );
    assert.ok(Math.abs(wide[0].values.reach - 1) <= 0.02);
  }
});

// A flat underside as a grid of squares, `held` where its edges lie on one of some lines
const grid = (x0, y0, x1, y1, step) => {
  const faces = [];
  for (let x = x0; x < x1 - 1e-9; x += step)
    for (let y = y0; y < y1 - 1e-9; y += step)
      faces.push([
        [x, y, 0],
        [x, y + step, 0],
        [x + step, y + step, 0],
        [x + step, y, 0],
      ]);
  return faces;
};
const onLine = (k, at) => (a, b) => Math.abs(a[k] - at) < 1e-9 && Math.abs(b[k] - at) < 1e-9;

test('what is held from two sides stays a bridge, however it is cut: a slot, a strap to a post, one too wide', () => {
  for (const step of [2, 1, 0.5]) {
    const walls = (long) => (a, b) => onLine(0, 0)(a, b) || onLine(0, long)(a, b);
    assert.equal(ledges(grid(0, 0, 4, 10, step), walls(4)), 0, `a 4 mm slot in ${step} mm squares`);
    assert.equal(ledges(grid(0, 0, 8, 10, step), walls(8)), 0, `an 8 mm slot in ${step} mm squares`);
    assert.ok(Math.abs(widest(grid(0, 0, 8, 10, step), walls(8)) - 8) < 0.01);
  }
  // a strap 2 mm wide from a wall at x = 0 to a round post 1.05 mm in radius, 5 mm off: its end lies round the post
  for (const n of [4, 16, 64]) {
    const round = Array.from({ length: n + 1 }, (_, i) => {
      const y = -1 + (2 * i) / n;
      return [5 - Math.sqrt(1.05 ** 2 - y ** 2), y, 0];
    });
    const strap = round.slice(0, -1).map((a, i) => [[0, a[1], 0], a, round[i + 1], [0, round[i + 1][1], 0]]);
    const reach = ledges(strap, (a, b) => onLine(0, 0)(a, b) || (a[0] > 3 && b[0] > 3 && a[0] !== b[0]));
    assert.equal(reach, 0, `the strap's end in ${n} pieces`);
  }
});

test('a strap too long to bridge, to a post narrower than itself, is a bridge too wide, and not a ledge at its sides', () => {
  for (const [half, step] of [2, 1.5, 1].flatMap((h) => [1, 0.5].map((s) => [h, s]))) {
    const strap = grid(0, -3, 20, 3, step),
      held = (a, b) => onLine(0, 0)(a, b) || (onLine(0, 20)(a, b) && Math.max(Math.abs(a[1]), Math.abs(b[1])) <= half);
    assert.equal(ledges(strap, held), 0, `a post ${2 * half} mm wide, ${step} mm squares`);
    assert.ok(Math.abs(widest(strap, held) - 20) < 0.5);
  }
  // (held at the wall alone it is a ledge, and says so)
  assert.equal(ledges(grid(0, -3, 20, 3, 1), onLine(0, 0)), 20);
});

test('a ring held at its outside is a ledge round its hole, wider or narrower than half a bridge', () => {
  const round = (r) =>
    Array.from({ length: 48 }, (_, i) => [r * Math.cos((i * Math.PI) / 24), r * Math.sin((i * Math.PI) / 24), 0]);
  for (const wide of [1, 2, 3, 6]) {
    const [out, hole] = [round(6 + wide), round(6)],
      ring = out.map((a, i) => [a, hole[i], hole[(i + 1) % 48], out[(i + 1) % 48]]),
      reach = ledges(ring, (a, b) => Math.min(Math.hypot(a[0], a[1]), Math.hypot(b[0], b[1])) > 6 + wide - 1e-6);
    assert.ok(Math.abs(reach - wide) < 0.05, `a ring ${wide} mm wide: ${reach}`);
  }
});

test('an underside held all round, a post in its middle, is a bridge into its corners', () => {
  // (a keycap's: 12 mm square, the post 4 mm. The lines across a corner, 2 mm from both its walls, are over 5 mm long)
  for (const step of [2, 1, 0.5]) {
    const square = grid(-6, -6, 6, 6, step).filter(
        (f) => !f.every((v) => Math.max(Math.abs(v[0]), Math.abs(v[1])) <= 2),
      ),
      out = (v) => Math.max(Math.abs(v[0]), Math.abs(v[1])),
      held = (a, b) => (out(a) === 6 && out(b) === 6) || (out(a) === 2 && out(b) === 2);
    assert.equal(ledges(square, held), 0, `${step} mm squares`);
  }
});

// A shelf across the corner of two walls, seen from above: held along both, its long edge free. `pieces` of that edge
const shelf = (x, y, pieces) =>
  Array.from({ length: pieces }, (_, i) => {
    const at = (t) => [x * (1 - t), y * t, 0];
    return [[0, 0, 0], at((i + 1) / pieces), at(i / pieces)];
  });
const inCorner = (a, b) => onLine(0, 0)(a, b) || onLine(1, 0)(a, b);

test('a shelf across a corner is a bridge while its free edge is short enough to span, and a ledge past that', () => {
  for (const pieces of [1, 2, 7, 24]) {
    // (each with the free edge's length: 4.24, 4.95, 4.92, and then 5.66, 6.93, 6.08 and 10.05 mm)
    for (const [x, y] of [
      [3, 3],
      [3.5, 3.5],
      [2, 4.5],
    ])
      assert.equal(ledges(shelf(x, y, pieces), inCorner), 0, `${x} by ${y} mm, the edge in ${pieces}`);
    for (const [x, y] of [
      [4, 4],
      [4.9, 4.9],
      [6, 1],
      [10, 1],
    ]) {
      const reach = ledges(shelf(x, y, pieces), inCorner);
      assert.ok(reach > 0.42 && reach <= (x * y) / (x + y) + 1e-6, `${x} by ${y} mm, the edge in ${pieces}: ${reach}`);
    }
  }
  assert.ok(Math.abs(ledges(shelf(4.9, 4.9, 2), inCorner) - 2.45) < 1e-6);
});

test('the shelf in the corner of two walls, as a print: a pass at 3.5 mm along each wall, a warning at 4 and 4.9', () => {
  const { primitives, booleans, extrusions, transforms } = jscad,
    wall = (size) => primitives.cuboid({ size, center: size.map((x, k) => x / 2 - (k < 2 ? 2 : 0)) });
  for (const [leg, expected] of [
    [3.5, 'pass print.bridge'],
    [4, 'warn print.ledge'],
    [4.9, 'warn print.ledge'],
  ]) {
    const outline = [
        [-1, -1],
        [leg + 1, -1],
        [0 - 1, leg + 1],
      ],
      plate = extrusions.extrudeLinear({ height: 4 }, primitives.polygon({ points: outline })),
      solid = booleans.union(wall([22, 2, 14]), wall([2, 22, 14]), transforms.translate([0, 0, 10], plate)),
      found = check(triangles(solid), printer, { slice: false }),
      judges = found.filter((x) => ['print.ledge', 'print.bridge', 'print.mid-air'].includes(x.code));
    assert.deepEqual(
      judges.map((x) => `${x.level} ${x.code}`),
      [expected],
      `${leg} mm\n${said(found)}`,
    );
  }
});

test('a seam, a crack or a hole in a roof held all round is no free edge: the bend of a corridor stays a bridge', () => {
  // (a corridor 4 mm wide that turns a corner; at the bend, 2 mm from both walls, no line of 5 mm or less crosses. The
  // seam along y = 2 has squares of 2 mm on one side and 1 mm on the other: their edges there match none across it)
  const seen = (x) => (y) => (f) => f.every((v) => v[0] <= x || v[1] <= y),
    bend = seen(4)(4),
    onWall = (a, b) =>
      inCorner(a, b) ||
      (Math.min(a[0], b[0]) >= 4 && onLine(1, 4)(a, b)) ||
      (Math.min(a[1], b[1]) >= 4 && onLine(0, 4)(a, b)),
    low = grid(0, 0, 20, 2, 2),
    high = (up) =>
      grid(0, 2, 20, 20, 1)
        .filter(bend)
        .map((f) => f.map(([x, y, z]) => [x, y === 2 ? 2 + up : y, z]));
  assert.equal(ledges([...low, ...high(0)], onWall), 0, 'a seam');
  assert.equal(ledges([...low, ...high(0.1)], onWall), 0, 'a crack 0.1 mm wide');
  const fine = grid(0, 0, 20, 20, 0.5).filter(bend),
    holed = fine.filter((f) => !f.every((v) => v[0] >= 1 && v[0] <= 3 && v[1] >= 1 && v[1] <= 3));
  assert.equal(ledges(fine, onWall), 0, 'whole');
  assert.equal(ledges(holed, onWall), 0, 'a hole 2 mm square at the bend');
});

test('a recess 2 mm deep and 60 mm long is a ledge: its two ends are too far apart to lay a line between', () => {
  const held = (long) => (a, b) => onLine(1, 0)(a, b) || onLine(0, 0)(a, b) || onLine(0, long)(a, b);
  for (const step of [1, 0.5]) {
    assert.ok(Math.abs(ledges(grid(0, 0, 60, 2, step), held(60)) - 2) < 1e-6, `${step} mm squares`);
    assert.equal(ledges(grid(0, 0, 5, 2, step), held(5)), 0, `5 mm long, ${step} mm squares`);
  }
});
