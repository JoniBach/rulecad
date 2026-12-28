// The enclosure and feature helpers refuse missing and contradictory sizes by name: the helper and the field, not
// JSCAD's own words ("size values must be positive") or another helper's ("outline: NaN × NaN mm is not a shape"), and
// never a shape drawn wrong without a word (issue #537). And text() draws prototype names and numbers, and a dovetail
// slot leaves its whole gap square to each sliding flank.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import * as S from '@rulecad/shapes';

const box = { width: 20, height: 20, depth: 5 };
const lidSizes = { width: 20, height: 20, thick: 2, wall: 2, fit: 0.2, lip: 2, ring: 1 };
const ribs = { at: [[0, 0]], into: [[1, 0]], z: [3, 5], radius: 0.8, protrude: 0.5 };

// [what is tried, the call, the message it must give]
const CASES = [
  ['a shell with no wall', () => S.shell({ ...box, floor: 1 }), /^shell: wall is a size above 0 mm \(got undefined\)/],
  ['a shell with no floor', () => S.shell({ ...box, wall: 2 }), /^shell: floor is a size above 0 mm/],
  ['a shell with no depth', () => S.shell({ width: 20, height: 20, wall: 2, floor: 1 }), /^shell: depth is a size/],
  ['a shell with walls meeting', () => S.shell({ ...box, wall: 11, floor: 1 }), /^shell: walls 11 mm thick/],
  ['a shell with a floor up to its top', () => S.shell({ ...box, wall: 2, floor: 6 }), /^shell: a floor 6 mm thick/],
  [
    'a shell whose bottom slope cuts into the room',
    () => S.shell({ ...box, wall: 2, floor: 1, bottom: 3 }),
    /^shell: a bottom slope of 3 mm cuts through walls 2 mm thick/,
  ],
  [
    'a shell whose top slope cuts into the room',
    () => S.shell({ ...box, wall: 2, floor: 1, top: 2 }),
    /^shell: a top slope of 2 mm cuts through walls 2 mm thick/,
  ],
  [
    'a shell of endless width',
    () => S.shell({ ...box, width: Infinity, wall: 2, floor: 1 }),
    /^shell: width is a size/,
  ],
  ['a lid with no ring', () => S.lid({ ...lidSizes, ring: undefined }), /^lid: ring is a size above 0 mm/],
  ['a lid with no wall', () => S.lid({ ...lidSizes, wall: undefined }), /^lid: wall is a size above 0 mm/],
  ['a lid with no thickness', () => S.lid({ ...lidSizes, thick: undefined }), /^lid: thick is a size above 0 mm/],
  ['a lid with a negative fit', () => S.lid({ ...lidSizes, fit: -1 }), /^lid: fit is 0 mm or more \(got -1\)/],
  ['a lid whose lip fills it', () => S.lid({ ...lidSizes, ring: 9 }), /^lid: a lip .* leaves no room/],
  ['a lid edge sloped outwards', () => S.lid({ ...lidSizes, edge: -1 }), /^lid: edge is 0 mm or more \(got -1\)/],
  ['a lid lip given as a word', () => S.lid({ ...lidSizes, lip: '2' }), /^lid: lip is 0 mm or more \(got "2"\)/],
  ['a lid edge as deep as it', () => S.lid({ ...lidSizes, edge: 2 }), /^lid: slopes of 2 and 0 mm need more/],
  ['a slab sloped outwards', () => S.slab({ ...box, bottom: -3 }), /^slab: bottom is 0 mm or more \(got -3\)/],
  ['a slab with a negative top', () => S.slab({ ...box, top: -1 }), /^slab: top is 0 mm or more/],
  ['a slab with a word for a round', () => S.slab({ ...box, round: 'big' }), /^slab: round is 0 mm or more/],
  ['no vents', () => S.vents({ count: 0, width: 2, pitch: 4, length: 10, depth: 3 }), /^vents: count is a whole/],
  ['half a vent', () => S.vents({ count: 1.5, width: 2, pitch: 4, length: 10, depth: 3 }), /^vents: count is a whole/],
  ['vents with no width', () => S.vents({ count: 3, pitch: 4, length: 10, depth: 3 }), /^vents: width is a size/],
  ['a gabled box turned back', () => S.gabled([5, 0], [0, 3], [0, 4]), /^gabled: x runs from 5 to 0/],
  ['a gabled box with no height', () => S.gabled([0, 5], [0, 3], [4, 4]), /^gabled: z runs from 4 to 4/],
  ['a gabled box missing a range', () => S.gabled([0, 5], [0, 3]), /^gabled: z is a range/],
  ['a gabled box on a wrong axis', () => S.gabled([0, 5], [0, 3], [0, 4], 'z'), /^gabled: axis is 'x' or 'y'/],
  ['a diamond of no size', () => S.diamond(0), /^diamond: size is a size above 0 mm/],
  ['a dovetail of no base', () => S.dovetail({ height: 1.6 }), /^dovetail: base is a size above 0 mm/],
  ['a dovetail with a negative gap', () => S.dovetail({ base: 6, height: 1.6, gap: -1 }), /^dovetail: gap is 0 mm/],
  ['crush ribs upside down', () => S.crushRibs({ ...ribs, z: [5, 3] }), /^crushRibs: z runs from 5 to 3/],
  ['crush ribs with no z', () => S.crushRibs({ ...ribs, z: undefined }), /^crushRibs: z is a range/],
  [
    'crush ribs standing off the wall',
    () => S.crushRibs({ ...ribs, radius: 0.5, protrude: 2 }),
    /^crushRibs: ribs 0.5 mm in radius stand at most 0.5 mm .*got protrude 2/,
  ],
  ['crush ribs at no point', () => S.crushRibs({ ...ribs, at: [] }), /^crushRibs: at is a list/],
  ['crush ribs facing nowhere', () => S.crushRibs({ ...ribs, into: undefined }), /^crushRibs: into is a list/],
  [
    'a countersink head inside its hole',
    () => S.countersinkCut({ hole: 6, head: 3, length: 10 }),
    /^countersinkCut: a head 3 mm across is no wider than its 6 mm hole/,
  ],
  [
    'a nut pocket narrower than its hole',
    () => S.nutPocketCut({ flats: 5.5, height: 2.4, hole: 8, into: '+z' }),
    /^nutPocketCut: a hole 8 mm across is no narrower than the nut's 5.5 mm flats/,
  ],
  [
    'a wall opening whose printer bridges nothing',
    () => S.wallOpening({ width: 12, height: 6, depth: 3, bridge: 0 }),
    /^wallOpening: bridge is a size above 0 mm \(got 0\)/,
  ],
];

for (const [what, call, message] of CASES)
  test(`refused by name: ${what}`, () => {
    assert.throws(call, { message });
  });

test('good sizes still draw: a shell, a lid, vents, a gabled box, ribs, a countersink and a nut pocket', () => {
  const v = (g) => jscad.measurements.measureVolume(g);
  assert.ok(v(S.shell({ ...box, wall: 2, floor: 1 })) > 0);
  assert.ok(v(S.shell({ ...box, wall: 2, floor: 1.6, bottom: 0.4, top: 1 })) > 0, 'slopes inside the walls');
  assert.ok(v(S.lid(lidSizes)) > 0);
  assert.ok(v(S.lid({ ...lidSizes, lip: 0, wall: undefined, ring: undefined, fit: undefined })) > 0, 'no lip: a plate');
  assert.ok(v(S.vents({ count: 1, width: 2, pitch: 4, length: 10, depth: 3 })) > 0);
  assert.ok(v(S.gabled([0, 5], [0, 3], [0, 4], 'x')) > 0);
  assert.ok(v(S.crushRibs({ ...ribs, radius: 0.5, protrude: 0.5 })) > 0, 'a rib may stand its whole radius');
  assert.ok(v(S.countersinkCut({ hole: 3.4, head: 6.72, length: 10 })) > 0);
  assert.ok(v(S.nutPocketCut({ flats: 5.5, height: 2.4, hole: 3.4, into: '+z' })) > 0);
  assert.ok(v(S.wallOpening({ width: 12, height: 6, depth: 3, bridge: 5 })) > 0);
});

test('text: a word an object answers to, and a number, are drawn like any other', () => {
  const size = (t) => S.planSize(S.text({ text: t, height: 4, stroke: 0.8 }));
  for (const t of ['toString', 'constructor', 'hasOwnProperty']) {
    const [w, h] = size(t);
    assert.ok(w > 10 && h > 4, `${t} is drawn (${w} × ${h})`);
  }
  assert.deepEqual(size(5), size('5'), 'a number is written as its figures');
  assert.deepEqual(size(0), size('0'), 'even nought');
  assert.throws(() => S.text({ text: { a: 1 }, height: 4, stroke: 0.8 }), {
    message: /^text: text is words or a number/,
  });
  assert.throws(() => S.text({ text: NaN, height: 4, stroke: 0.8 }), {
    message: /^text: text is words or a number to write \(got NaN\)/,
  });
});

// The rail's sliding flanks and the slot's, as lines a x + b y = c with (a, b) of length 1, pointing out of the shape
const flanks = (g) => {
  const pts = jscad.geometries.geom2.toPoints(g),
    out = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i],
      [x1, y1] = pts[(i + 1) % pts.length],
      len = Math.hypot(x1 - x0, y1 - y0);
    // a 45 degree side (neither level nor upright)
    if (Math.abs(Math.abs(x1 - x0) - Math.abs(y1 - y0)) < 1e-9 && len > 1e-9) {
      const n = [(y1 - y0) / len, -(x1 - x0) / len]; // the outward normal of a side of a counter-clockwise outline
      out.push({ n, c: n[0] * x0 + n[1] * y0 });
    }
  }
  return out.sort((a, b) => a.n[0] - b.n[0]);
};

test('dovetail: the slot leaves the whole gap square to each sliding flank, and no corner is repeated', () => {
  for (const gap of [0.2, 0.4]) {
    const rail = flanks(S.dovetail({ base: 6, height: 1.6 })),
      slot = flanks(S.dovetail({ base: 6, height: 1.6, gap }));
    assert.equal(rail.length, 2, 'the rail has two flanks');
    assert.equal(slot.length, 2, 'the slot has two flanks');
    for (let k = 0; k < 2; k++) {
      assert.ok(Math.abs(rail[k].n[0] - slot[k].n[0]) < 1e-9 && Math.abs(rail[k].n[1] - slot[k].n[1]) < 1e-9);
      const clear = slot[k].c - rail[k].c;
      assert.ok(Math.abs(clear - gap) < 1e-9, `flank ${k}: ${clear.toFixed(3)} mm clear, gap ${gap}`);
    }
    // and above the rail's top, gap more
    const top = (g) => Math.max(...jscad.geometries.geom2.toPoints(g).map((p) => p[1]));
    assert.ok(Math.abs(top(S.dovetail({ base: 6, height: 1.6, gap })) - 1.6 - gap) < 1e-9);
  }
  for (const gap of [0, 0.4]) {
    const pts = jscad.geometries.geom2.toPoints(S.dovetail({ base: 6, height: 1.6, gap }));
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9, `gap ${gap}: corner ${a} is not repeated`);
    }
  }
});
