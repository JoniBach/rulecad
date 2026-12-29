// lamina() as a pipeline of named stages over one mechanism object (issue #485). It was one function of about two
// thousand lines whose stages were closures over a dozen shared names: none could be run or tested alone, and an
// editor that shows each step could not call them. Each stage is now a function of the mechanism (mechanism.mjs lists
// them), and this file runs each one alone on a small mechanism. The split changes no finding and no mesh: the last
// test builds five mechanisms (a latch, a pin, a shot, a flooded frame and one moved by the physics alone) and holds
// every finding, the print's volume, box and mesh, the energy and the frames to a snapshot made before the split
// (lamina-stages.snapshot.json). It was written afresh for version 4 of manifold-3d (issue #1049): the same findings at
// the same levels, a rounded corner cut into steps at other places round the same arc (the latch's strain peak 0.81% for
// 0.83%; both versions give 0.80% as the steps are made finer), and equal answers in another order (two thin arms, two
// corners as far from what holds them). One finding of it has changed since (issue #1127): the pinned pawl is pushed
// across the plane at both the corners as far from what holds it, and the worse is said, 0.37 mm for 0.31 mm. A change
// to what lamina() finds is then a change to the snapshot, on purpose:
// LAMINA_SNAPSHOT=write node --test packages/flexures/test/lamina-stages.test.mjs writes it afresh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';
import * as stages from '../lamina.mjs';
import { ready, FRAMES } from '../plane.mjs';
import { catapultSpec } from './lamina-catapult-fixture.mjs';

const { measureVolume, measureBoundingBox } = jscad.measurements;
const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
  fdm = { line: 0.42, layer: 0.2, wall_min: 0.84 };
const rect = (x0, y0, x1, y1) =>
  jscad.primitives.polygon({
    points: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  });

// ---------- the mechanisms ----------
// The catapult's latch (lamina-catapult-fixture.mjs), kinematics only: followers, a hold, every step walked, the
// strain and stops by finite elements
const latch = () => ({ ...catapultSpec(), physics: false });
// A pawl on a pin printed in place, sprung by a curve: the pin, the curve's seats, the physics
const pin = () => ({
  height: 8,
  gap: 0.3,
  material: petg,
  printer: { ...fdm, fit: 0.3 },
  check: { fe: false, frame: false },
  ground: [rect(-8, -10, 0.5, 10), rect(-8, -22, 60, -9)],
  bodies: { pawl: rect(20, -4, 46, 4) },
  grips: { b: [46, 0] },
  joints: {
    b: {
      kind: 'curve',
      params: {
        points: [
          [0, 0],
          [10, 2],
          [20, 0],
        ],
        thickness: 0.9,
        fillet: 1,
        into: 0.84,
        lead: 2,
        start: 0,
        end: 0,
        moves: 'y',
      },
      from: 'ground',
      to: 'pawl',
      pin: { d: 3, at: [32, 0], under: rect(30, -9.5, 34, 0) },
    },
  },
  states: { up: { b: 4 } },
  sequence: ['rest', 'up', 'rest'],
});
// A pusher on a parallel guide drawn back and let go, throwing a loose disc between two rails (the shot)
const shot = () => {
  const L = 30,
    t = 0.84,
    half = 4 + t + 1,
    g = 0.3;
  return {
    height: 6,
    gap: g,
    material: { ...petg, density: 1.27 },
    printer: fdm,
    check: { fe: false, frame: false, across: false, body: false },
    ground: [
      rect(-8, -6, 0.5, 6),
      rect(-8, -14, -5, half + 10),
      rect(-8, half + 8, L + 1.1, half + 10),
      rect(L + 1, half + g, L + 3.3 - g, half + 20),
      rect(L + 6.7 + g, half + g, L + 13, half + 20),
      rect(L + 10.5, -14, L + 13, half + g),
      rect(-8, -14, L + 13, -11.5),
    ],
    bodies: { pusher: rect(L, -half, L + 10, half) },
    joints: {
      spring: {
        kind: 'parallelGuide',
        params: { length: L, thickness: t, gap: 8, shuttle: 3, base: 3, fillet: 1, into: t },
        at: [0, 0],
        angle: 0,
        from: 'ground',
        to: 'pusher',
      },
    },
    free: { disc: { shape: rect(L + 3.6, half + g, L + 6.4, half + g + 20), mass: 0.5 } },
    states: { drawn: { spring: -5 } },
    sequence: ['rest', 'drawn'],
    fire: { from: 'drawn', disc: 'disc', duration: 0.006 },
  };
};
// A leaf flicking a tip: in a flooded frame (kinematics only), and moved by the physics alone (kinematic: false)
const leaf = (o = {}) => ({
  height: 6,
  gap: 0.3,
  material: petg,
  printer: fdm,
  ground: [rect(-8, -8, 0, 8), rect(31.5, 2.42, 37, 6)],
  bodies: { tip: rect(30, -2, 37, 2) },
  joints: {
    leaf: {
      kind: 'leaf',
      params: { length: 30, thickness: 0.84, fillet: 1, tip: true, into: 0.84 },
      at: [0, 0],
      from: 'ground',
      to: 'tip',
    },
  },
  states: { bent: { leaf: 2 } },
  sequence: ['rest', 'bent', 'rest'],
  ...o,
});
const flooded = () =>
  leaf({
    ground: rect(-8, -8, 0, 8),
    check: { fe: false },
    physics: false,
    flood: { outline: rect(-8, -12, 45, 12) },
  });
const moved = () => leaf({ kinematic: false, check: { fe: false, frame: false, body: false } });
const DESIGNS = { latch, pin, shot, flooded, moved };

// The mechanism through the stages up to (not including) the one named, as lamina() runs them
const ORDER = [
  'readSpec',
  'layOut',
  'moves',
  'rigidCheck',
  'seatCheck',
  'freeCheck',
  'statesOf',
  'kinematics',
  'energyCheck',
  'solvePhysics',
  'readPhysics',
  'printStage',
  'planFrames',
  'beamFrames',
  'roomCheck',
];
async function upTo(spec, last) {
  await ready();
  const mech = stages.readSpec(spec);
  for (const name of ORDER.slice(1, ORDER.indexOf(last))) await stages[name](mech);
  return mech;
}
const codes = (mech) => mech.findings.map((x) => x.code);

// ---------- each stage alone ----------
test('readSpec: the figures every stage reads, the strain limit said, and a spec with no gap refused', async () => {
  const mech = await upTo(latch(), 'layOut');
  assert.equal(mech.gap, 0.3);
  assert.equal(mech.slack, 0.03, 'a touch may be a tenth of the gap deep');
  assert.deepEqual(mech.mu, { pass: 0.5, hold: 0.1 });
  assert.equal(mech.kinematic, true);
  assert.equal(mech.kinematicSpec.physics, undefined, 'the kinematics are keyed by the plane alone');
  assert.deepEqual(codes(mech), ['lamina.limit']);
  assert.throws(() => stages.readSpec({ ...latch(), gap: undefined }), /needs height, gap and material/);
});

test('layOut: the parts at rest and the joints placed; a pin cut through its body, a curve seated; two joints to one body refused', async () => {
  const mech = await upTo(latch(), 'moves');
  assert.deepEqual(
    Object.entries(mech.parts).map(([n, p]) => `${n} ${p.kind}`),
    ['ground ground', 'pusher body', 'hook body', 'spring flexure', 'latch flexure'],
  );
  assert.ok(mech.joints.spring.motion.axis && mech.joints.latch.leafy, 'the guide slides, the leaf swings');
  assert.deepEqual(mech.parent, { pusher: 'spring', hook: 'latch' });
  const p = await upTo(pin(), 'moves');
  assert.equal(p.pinsOf.length, 1);
  assert.deepEqual(p.joints.b.motion, { pivot: [32, 0] }, 'the pawl turns on its pin');
  assert.deepEqual(
    p.ends.map((e) => `${e.joint} ${e.end} on ${e.body}`),
    ['b end on pawl', 'b root on ground'],
  );
  const two = latch();
  two.joints.again = { ...two.joints.latch, to: 'pusher' };
  await assert.rejects(upTo(two, 'moves'), /pusher hangs from two joints/);
});

test('moves: every place and shape for a set of travels, the followers solved, a step walked', async () => {
  const mech = await upTo(latch(), 'rigidCheck');
  const at = mech.places({ spring: 2 });
  assert.deepEqual(at.ground, [1, 0, 0, 0, 1, 0]);
  assert.ok(Math.abs(at.pusher[2] + 2) < 1e-12, 'the guide carries the pusher back 2 mm');
  assert.ok(at.pusher[5] < 0 && at.pusher[5] > -0.1, 'and its shuttle drops a little towards its base');
  assert.deepEqual([...mech.carries.latch].sort(), ['hook', 'latch']);
  assert.equal(mech.what('latch'), 'the latch flexure');
  // drawn past the hook, the latch gives just as far as it must to clear the pusher
  const { v, over } = mech.solve({ spring: 6.6 });
  assert.deepEqual(over, []);
  assert.equal(v.spring, 6.6);
  assert.equal(mech.walk({}, { spring: 1 }), null, 'a short draw is clear all the way');
  assert.ok(mech.used.spring.most > 0.99, 'the walk counts how far the spring went');
  assert.deepEqual(mech.clashes(mech.shapesAt({})), [], 'nothing touches at rest');
});

test('rigidCheck, seatCheck and freeCheck: the checks at rest', async () => {
  const mech = await upTo(pin(), 'rigidCheck');
  stages.rigidCheck(mech);
  stages.seatCheck(mech);
  stages.freeCheck(mech);
  const said = mech.findings.slice(1).map((x) => `${x.code} ${x.level}`);
  assert.ok(said.includes('lamina.seat pass') && said.includes('lamina.free pass'), said.join('; '));
  // a frame block 0.1 mm from the pawl prints fused to it
  const near = await upTo({ ...pin(), ground: [...pin().ground, rect(46.1, -4, 50, 4)] }, 'freeCheck');
  stages.freeCheck(near);
  assert.ok(
    near.findings.some((x) => x.code === 'lamina.free' && x.level === 'fail' && /pawl/.test(x.text)),
    near.findings.map((x) => x.text).join('; '),
  );
});

test('statesOf and kinematics: every step walked, each state solved, the latch holds; a state that is not a number refused', async () => {
  const mech = await upTo(latch(), 'kinematics');
  assert.deepEqual(Object.keys(mech.states), ['rest', 'drawn', 'cocked', 'released', 'fired']);
  assert.deepEqual(mech.frames, []);
  await stages.kinematics(mech);
  assert.deepEqual(Object.keys(mech.solved).sort(), ['cocked', 'drawn', 'fired', 'released', 'rest']);
  const said = mech.findings.map((x) => `${x.code} ${x.level}`);
  for (const want of ['lamina.sequence pass', 'lamina.holds pass', 'lamina.strain pass', 'lamina.stop pass'])
    assert.ok(said.includes(want), `${want}: ${said.join('; ')}`);
  assert.ok(mech.used.spring.most > 6, 'the spring was drawn');
  await assert.rejects(
    upTo({ ...latch(), states: { drawn: { spring: '6' } } }, 'kinematics'),
    /spring is .*not a number/,
  );
});

test('strainAndStops: each flexure against its limit, at the travels it was given, and stopped before it', async () => {
  const mech = await upTo({ ...latch(), check: { fe: false } }, 'kinematics');
  mech.note({ spring: 6, latch: -2 });
  stages.strainAndStops(mech);
  const strain = mech.findings.filter((x) => x.code === 'lamina.strain'),
    stops = mech.findings.filter((x) => x.code === 'lamina.stop');
  assert.deepEqual(
    strain.map((x) => x.joint),
    ['spring', 'latch'],
  );
  assert.ok(strain.every((x) => x.level === 'pass' && x.strain > 0));
  assert.ok(stops.length === 2 && stops.every((x) => x.level === 'pass'), stops.map((x) => x.text).join('; '));
});

test('energyCheck: what each state stores, none at rest', async () => {
  const mech = await upTo(latch(), 'energyCheck');
  stages.energyCheck(mech);
  assert.equal(mech.energy.rest, 0);
  assert.ok(mech.energy.drawn > mech.energy.cocked && mech.energy.cocked > 0);
  assert.ok(
    mech.findings.at(-1).code === 'lamina.energy' &&
      /the most stored is 3.3 mJ, in released/.test(mech.findings.at(-1).text),
  );
});

test('solvePhysics and readPhysics: the mechanism solved as it behaves, and what that says; nothing with the physics off', async () => {
  const off = await upTo(latch(), 'solvePhysics');
  await stages.solvePhysics(off);
  assert.equal(off.sim, null);
  const n = off.findings.length;
  stages.readPhysics(off);
  assert.equal(off.findings.length, n, 'nothing to say without a solve');
  const mech = await upTo(pin(), 'solvePhysics');
  await stages.solvePhysics(mech);
  assert.ok(mech.sim.transitions.length === 2 && mech.physicsInputs.m.joints === mech.joints);
  stages.readPhysics(mech);
  const said = mech.findings.map((x) => x.code);
  assert.ok(said.includes('lamina.force') && said.includes('lamina.beams'), said.join(', '));
});

test('printStage: the solid printed, with the pin capped on its floor', async () => {
  const mech = await upTo(pin(), 'printStage');
  stages.printStage(mech);
  const bb = measureBoundingBox(mech.solid);
  assert.ok(Math.abs(bb[1][2] - 8) < 1e-6 && measureVolume(mech.solid) > 0);
  assert.equal(mech.pinWork.length > 0, true, 'the pin is built in 3D');
  assert.ok(measureVolume(mech.extrude(mech.shapesAt({}))) > 0, 'any state extruded');
});

test('planFrames and beamFrames: frames along the sequence, then as the beams solved them', async () => {
  const mech = await upTo(pin(), 'planFrames');
  stages.planFrames(mech);
  assert.equal(mech.frames.length, 2 * FRAMES + 1, 'each step in FRAMES frames, and the last state');
  const planned = mech.frames.length;
  stages.beamFrames(mech);
  assert.equal(mech.planned.length, planned, 'the planned frames kept');
  assert.ok(
    mech.frames.length > 0 && mech.frames.length === mech.physical.length,
    'the frames are the solved ones now',
  );
  assert.ok(mech.frames.every((fr) => fr.parts.pawl && 'off' in fr));
});

test('roomCheck: the room each moving part needs, with the physics off', async () => {
  const mech = await upTo(leaf({ physics: false, check: { fe: false } }), 'roomCheck');
  await stages.roomCheck(mech);
  assert.ok(codes(mech).includes('lamina.room'), codes(mech).join(', '));
});

test("resultOf: lamina()'s result made from the mechanism", async () => {
  const mech = await upTo(leaf({ physics: false, check: { fe: false } }), 'roomCheck');
  await stages.roomCheck(mech);
  const r = stages.resultOf(mech);
  assert.ok(r.parts.body && r.findings === mech.findings && r.planned === r.frames);
  assert.deepEqual(r.mechanism.joints, { leaf: { from: 'ground', to: 'tip', kind: 'leaf' } });
  assert.deepEqual(Object.keys(r.outlines('bent')), ['ground', 'tip', 'leaf']);
});

// ---------- the whole pipeline against the snapshot made before the split ----------
const SNAPSHOT = new URL('./lamina-stages.snapshot.json', import.meta.url);
// Numbers are rounded to 5 decimals first: the last bits of a float differ between processors and systems, and this
// snapshot has to hold on every one CI runs on. A change the split could make is far larger than that.
const round = (_k, v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 || 0 : v);
const digest = (x) => crypto.createHash('sha256').update(JSON.stringify(x, round)).digest('hex');
const sorted = (o) =>
  Object.fromEntries(
    Object.entries(o)
      .filter(([k]) => !['level', 'code', 'text'].includes(k))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
const rounded = (x) => JSON.parse(JSON.stringify(x, round));
async function snapshotOf(spec) {
  const r = await lamina(spec);
  return {
    findings: r.findings.map((x) => ({ level: x.level, code: x.code, text: x.text, values: digest(sorted(x)) })),
    volume: rounded(measureVolume(r.parts.body)),
    box: rounded(measureBoundingBox(r.parts.body)),
    mesh: digest(r.parts.body.polygons.map((p) => p.vertices)),
    energy: rounded(r.energy),
    frames: digest(r.frames),
    planned: digest(r.planned),
    mechanism: digest(r.mechanism),
  };
}

test('the whole pipeline finds what lamina() found before it was split into stages, and prints the same mesh', async () => {
  const now = {};
  for (const [name, make] of Object.entries(DESIGNS)) now[name] = await snapshotOf(make());
  if (process.env.LAMINA_SNAPSHOT === 'write') fs.writeFileSync(SNAPSHOT, `${JSON.stringify(now, null, 1)}\n`);
  const before = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
  for (const name of Object.keys(DESIGNS)) {
    const a = now[name],
      b = before[name];
    // finding by finding first, so a difference names the finding
    for (let i = 0; i < Math.max(a.findings.length, b.findings.length); i++)
      assert.deepEqual(a.findings[i], b.findings[i], `${name}: finding ${i}`);
    assert.deepEqual(a, b, name);
  }
});
