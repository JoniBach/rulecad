// Every solid @rulecad/flexures draws is closed: each edge of each face has exactly one edge running back along it, so
// Manifold reads it without falling back to JSCAD and slicers need not repair it (issue #410). Each flexure is drawn at
// the sizes the package's own tests draw it at, and checked by its edges (test/closed.mjs, no Manifold) and in the
// manifold engine. Left out: rollingJoint's fitted view (part 'all'), four parts laid against each other to be seen
// together, not one solid to print; its parts are each checked as they print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import jscad from '@jscad/modeling';
import { ops } from '@rulecad/shapes';
import * as X from '@rulecad/flexures';
import { edgeCheck } from '../../../test/closed.mjs';

const pla = { E: 2700, strainLimit: 0.02 };
// [the export's name, its arguments], as the package's tests call it
const cases = [
  ['leaf', { length: 40, thickness: 2, width: 8 }],
  ['parallelGuide', { length: 30, thickness: 1.26, width: 10, gap: 12 }],
  ['parallelGuide', { length: 40, thickness: 1.26, width: 6, gap: 8, taper: 0.8, fillet: 2, least: 0.84, into: 0.84 }],
  ['serpentine', { length: 20, thickness: 0.84, width: 6, turns: 5 }],
  ['notchHinge', { radius: 3, neck: 0.84, width: 8 }],
  ['bistable', { length: 40, rise: 3, thickness: 0.84, width: 6 }],
  ['livingHinge', { flex: 2, thickness: 0.84, width: 10 }],
  ['leafFlexed', { length: 40, thickness: 1, width: 8 }, { E: 2000 }, { travel: 15 }],
  ['compoundGuide', { length: 30, thickness: 1.26, width: 8, gap: 12 }],
  ['letJoint', { width: 30, thickness: 1.2, bar: 2, slot: 1.2, bridge: 2.5 }],
  ['constantForce', { leaf: 40, thickness: 1.26, width: 8 }],
  ['constantForceCrank', { leaf: 40, thickness: 1.26, width: 8 }],
  ['ellipticalHinge', { along: 6, across: 3, neck: 0.84, width: 8 }],
  ['cartwheel', { spoke: 10, thickness: 0.84, width: 8 }],
  ['snapHook', { length: 15, thickness: 1.26, width: 8, undercut: 1.5 }],
  ['ratchetWheel', { teeth: 24, radius: 12, height: 1.2, width: 8 }],
  ['ratchetPawl', { length: 20, thickness: 0.84, width: 8 }],
  ['foldedGuide', { length: 25, thickness: 1.26, width: 8, gap: 10 }],
  ['pinJoint', { pin: 4, width: 6, arm: 20 }],
  ['snapPin', { diameter: 4, length: 6 }],
  ['snapPin', { diameter: 2.5, length: 4, lip: 0.3, back: 90 }],
  ['snapSocket', { diameter: 4, depth: 6 }],
  ['contactLeaf', { length: 40, thickness: 0.84, width: 8, stop: 20, gap: 2 }],
  ['parallelogram', { link: 30, apart: 40, width: 8, radius: 3, neck: 0.84 }],
  ['tweezers', { spring: 40, thickness: 0.84, width: 8, arm: 50, open: 10 }],
  ['curvedLeaf', { length: 40, thickness: 0.84, width: 8, rise: 6 }],
  ['curvedLeaf', { length: 30, thickness: 0.84, width: 6, rise: 2 }],
  [
    'curve',
    {
      points: [
        [0, 30],
        [12, 18],
        [0, 5],
      ],
      thickness: [1.2, 1.6, 1.2],
      width: 10,
      start: 270,
      end: -90,
      moves: 'x',
      mirror: 0,
    },
  ],
  [
    'gripperJaws',
    {
      width: 16,
      leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 1 },
      bar: { inner: 14, width: 5 },
      horn: { reach: 18, open: 65 },
      jaws: { from: 20, to: 30, gap: 1 },
    },
  ],
  [
    'gripperJaws',
    {
      width: 16,
      leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 1 },
      bar: { inner: 14, width: 5 },
      horn: { reach: 18, open: 65 },
      jaws: { from: 20, to: 30, gap: 1 },
    },
    { part: 'upper' },
  ],
  [
    'gripperJaws',
    {
      width: 16,
      leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 1 },
      bar: { inner: 14, width: 5 },
      horn: { reach: 18, open: 65 },
      jaws: { from: 20, to: 30, gap: 1 },
    },
    { part: 'ground' },
  ],
  [
    'gripperJaws',
    {
      width: 16,
      leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 1 },
      bar: { inner: 14, width: 5 },
      horn: { reach: 18, open: 65 },
      jaws: { from: 20, to: 30, gap: 1 },
      round: 1.5,
    },
    { part: 'upper' },
  ],
  [
    'gripperJaws',
    {
      width: 16,
      leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 1 },
      bar: { inner: 14, width: 5 },
      horn: { reach: 18, open: 65 },
      jaws: { from: 20, to: 30, gap: 1 },
      round: 0,
    },
    { part: 'upper' },
  ],
  [
    'gripperJaws',
    {
      width: 16,
      leaf: { length: 37, thickness: 0.84, apart: 14, fillet: 1 },
      bar: { inner: 14, width: 5 },
      horn: { reach: 18, tip: 2.25, open: 65 },
      jaws: { from: 20, to: 30, gap: 2 },
      stop: { open: 4.8, close: 0.85, tongue: 10 },
      base: 6,
    },
    { part: 'ground' },
  ],
  ['letArray', { width: 12, thickness: 1.2, bar: 1, slot: 1, bridge: 1.5, series: 3, parallel: 2, panel: 10 }],
  ['miura', { a: 10, b: 12, angle: 60, rows: 3, columns: 4, thickness: 1.6, hinge: { flex: 2, thickness: 0.4 } }],
  ['miura', { a: 10, b: 12, angle: 60, rows: 3, columns: 4, thickness: 1.6, hinge: { flex: 2, thickness: 0.4 } }, 40],
  [
    'fourBar',
    { ground: 40, crank: 15, coupler: 40, rocker: 30, angle: 60, width: 6, flex: { length: 6, thickness: 0.84 } },
  ],
  [
    'sliderCrank',
    {
      crank: 15,
      coupler: 35,
      angle: 100,
      width: 6,
      flex: { length: 6, thickness: 0.84, fillet: 0 },
      guide: { length: 25, thickness: 0.84 },
    },
  ],
  ['bridgeAmplifier', { link: 20, angle: 10, width: 6, flex: { length: 6, thickness: 0.84, fillet: 0 } }],
  ['rhombusAmplifier', { link: 25, angle: 30, width: 6, flex: { length: 6, thickness: 0.84, fillet: 0 } }],
  ['leverAmplifier', { input: 10, output: 50, width: 6, flex: { length: 6, thickness: 0.84, fillet: 0 } }],
  ['tiltedBistable', { length: 30, angle: 8, thickness: 0.84, width: 6, fillet: 1 }],
  ['tiltedBistable', { length: 30, angle: 8, thickness: 0.84, width: 6, base: 6 }],
  ['buckledSwitch', { length: 50, thickness: 0.84, width: 6, squeeze: 0.4, fillet: 0, base: 12 }, { part: 'strip' }],
  ['buckledSwitch', { length: 50, thickness: 0.84, width: 6, squeeze: 0.4, fillet: 0, base: 12 }, { part: 'frame' }],
  ['latticeBlock', { slant: 10, upright: 15, angle: -20, thickness: 0.84, depth: 6, across: 2, rows: 4, plate: 3 }],
  ['filletHinge', { flex: 4, radius: 1.5, neck: 0.84, width: 8 }],
  ['hyperbolicHinge', { along: 4, across: 2, neck: 0.84, width: 8 }],
  ['spiralSpring', { hub: 4, turns: 3, pitch: 2.5, thickness: 0.84, width: 6 }],
  ['pinnedLeaf', { length: 20, flex: 3, thickness: 0.84, width: 8 }],
  ['xyStage', { length: 30, thickness: 1.26, width: 8, gap: 10, fillet: 1.26 }],
  ['splitTube', { radius: 5, thickness: 0.84, length: 20, slot: 1 }],
  ['youngBistable', { spacing: 46, thickness: 0.84, width: 6 }, { part: 'mover' }],
  ['youngBistable', { spacing: 46, thickness: 0.84, width: 6 }, { part: 'ground' }],
  ['tensuralBistable', { length: 18, spacing: 12, angle: 7, thickness: 0.84, width: 6 }],
  ['splitToothGear', { module: 2, teeth: 24, width: 6, bore: 5 }],
  ['splitToothGear', { module: 2, teeth: 24, width: 6 }],
  ['rotatingSquares', { pitch: 10, neck: 0.84, slot: 1.68, depth: 2, across: 6, rows: 6 }],
  ['rotatingSquares', { pitch: 8, neck: 0.84, slot: 1.68, depth: 2, across: 5, rows: 5 }],
  [
    'tubeFourBar',
    { radius: 20, wall: 2.5, height: 20, joints: [210, 150, 30, -30], hinge: { flex: 8, thickness: 0.84 } },
  ],
  [
    'tubeFourBar',
    { radius: 20, wall: 2.5, height: 20, joints: [200, 140, 60, -20], hinge: { flex: 8, thickness: 0.84 } },
  ],
  ['waterbomb', { sides: 4, radius: 40, thickness: 1.6, hinge: { flex: 5.2, thickness: 0.4 } }],
  [
    'kreslingTube',
    { sides: 6, radius: 20, height: 30, twist: 100, wall: 0.8, panel: { thickness: 1.6 }, hinge: { flex: 4 } },
  ],
  [
    'coneFourBar',
    { radius: 26, angle: 20, wall: 2.5, height: 20, joints: [200, 140, 60, -20], hinge: { flex: 7, thickness: 0.84 } },
  ],
  [
    'balancedStrip',
    { length: 90, thickness: 0.84, width: 6, squeeze: 0.28, base: 12 },
    {
      E: 1810,
      strength: 34,
      yieldStrain: 0.01878453038674033,
      strainLimit: 0.012523020257826888,
      safety: 1.5,
      name: 'PETG',
      density: 1.27,
    },
    { part: 'strip' },
  ],
  [
    'balancedStrip',
    { length: 90, thickness: 0.84, width: 6, squeeze: 0.28, base: 12 },
    {
      E: 1810,
      strength: 34,
      yieldStrain: 0.01878453038674033,
      strainLimit: 0.012523020257826888,
      safety: 1.5,
      name: 'PETG',
      density: 1.27,
    },
    { part: 'frame' },
  ],
  [
    'forceGauge',
    { length: 40, thickness: 0.8, width: 6, range: 1.5, step: 0.5, fillet: 0 },
    { E: 2680, nu: 0.36, strainLimit: 0.02, name: 'PLA', density: 1.24 },
  ],
  ['slipClutch', { radius: 15, thickness: 1.2, width: 6, depth: 1, arms: 2, sweep: 90 }, { part: 'hub' }],
  ['slipClutch', { radius: 15, thickness: 1.2, width: 6, depth: 1, arms: 2, sweep: 90 }, { part: 'ring' }],
  ['slipClutch', { radius: 15, thickness: 1.2, width: 6, depth: 1, arms: 2, sweep: 90 }],
  ['tiltedTristable', { outer: { length: 45, angle: 7 }, inner: { length: 32, angle: 7 }, thickness: 0.84, width: 6 }],
  [
    'tiltedTristable',
    { outer: { length: 45, angle: 7 }, inner: { length: 32, angle: 7 }, thickness: 0.84, width: 6 },
    { part: 'stage' },
  ],
  ['butterflyPivot', { length: 15, thickness: 0.84, width: 8 }],
  ['butterflyPivot', { length: 15, thickness: 0.84, width: 8, gap: 0.4 }],
  ['butterflyPivot', { length: 15, thickness: 0.84, width: 8, gap: 0.2 }],
  [
    'xyThetaStage',
    { length: 30, thickness: 1.26, width: 8, gap: 10, pivot: { spoke: 10, thickness: 0.84 }, fillet: 1.26 },
  ],
  ['rollingJoint', { radius: 12, width: 10 }, { part: 'outer' }],
  ['rollingJoint', { radius: 12, width: 10 }, { part: 'inner' }],
  ['rollingJoint', { radius: 12, width: 10 }, { part: 'roller' }],
  ['rollingJoint', { radius: 12, width: 10 }, { part: 'bands' }],
];
// and those its tests draw only inside something else
const more = [
  ['waveSpring', () => X.waveSpring({ span: 20, pitch: 4, turns: 5, thickness: 0.84, width: 6 })],
  ['pivotPair', () => X.pivotPair({ length: 20, thickness: 0.84, width: 6, angles: [60, 120], near: 5 })],
  [
    'pivotPair, tapered',
    () => X.pivotPair({ length: 20, thickness: 1.26, width: 6, angles: [60, 120], near: 5, taper: 0.6 }),
  ],
  ['fixedGuided', () => X.fixedGuided({ length: 30, thickness: 0.84, width: 6 })],
  [
    'fixedGuided, shaped',
    () => X.fixedGuided({ length: 30, thickness: 1.26, width: 6, taper: 0.8, fillet: 2, least: 0.84, into: 0.84 }),
  ],
  [
    'leaf, shaped',
    () => X.leaf({ length: 30, thickness: 1.26, width: 6, taper: 0.8, fillet: 2, least: 0.84, into: 0.84 }),
  ],
  [
    'parallelGuide, shaped, no rounds',
    () => X.parallelGuide({ length: 40, thickness: 1.26, width: 6, gap: 8, taper: 0.8, least: 0.84 }),
  ],
  ['travelStop', () => X.travelStop({ length: 40, thickness: 0.84, width: 8 }, pla).shape],
  [
    'angleStop',
    () =>
      X.angleStop({ width: 8 }, pla, {
        model: X.notchHingeModel({ radius: 3, neck: 0.84, width: 8 }, pla),
        pivot: [23, 0],
        arm: 23,
      }).shape,
  ],
];
const all = [
  ...cases.map(([name, ...args]) => [`${name} ${JSON.stringify(args).slice(0, 80)}`, () => X[name](...args)]),
  ...more,
];

test('every solid flexures draws is closed, and Manifold reads every one without falling back to JSCAD', async () => {
  const o = await ops('manifold');
  const touch = jscad.primitives.cuboid({ size: [0.5, 0.5, 0.5], center: [500, 500, 500] });
  const faults = [],
    fell = [];
  for (const [name, make] of all) {
    const solid = make(),
      r = edgeCheck(solid);
    if (!r.faces || r.open || r.doubled) faults.push(`${name}: ${r.open} open, ${r.doubled} doubled of ${r.edges}`);
    const before = o.stats.fallbacks;
    o.union(solid, touch);
    if (o.stats.fallbacks > before) fell.push(name);
  }
  assert.deepEqual(faults, [], `${faults.length} of ${all.length} are not closed`);
  assert.deepEqual(fell, [], 'these fell back to JSCAD');
});

test("flexures' seal is @rulecad/shapes' own, line for line (flexures does not depend on shapes, so it keeps a copy)", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(read('../seal.mjs'), read('../../shapes/seal.mjs'));
});
