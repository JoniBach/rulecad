// The push across the plane (lamina.across) says the same of a part however its outline is listed (#1127). Each moving
// body is pushed at its corner farthest from what holds it, and where two were as far the first in the list was taken:
// the examples' key read 0.56 mm at one end of its pad and 0.70 mm at the other, by a last bit of rounding. It is now
// pushed at every corner that ties, and the worst is what is said. Three shapes, each drawn as it is, mirrored, and
// turned by 90°, and in each the outline begun at every one of its points and run both ways round. And the many pushes a
// round part takes are solved with the flexures' own nodes taken out once: held to the solve with every node in it, and
// the work counted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import jscad from '@jscad/modeling';
import * as flexures from '@rulecad/flexures';
import { resolve } from '@rulecad/variables';
import { relClose } from '../../../test/assert.mjs';
import * as stages from '../lamina.mjs';
import * as checks from '../checks.mjs';
import { acrossThePlane, outOfPlane } from '../outofplane.mjs';
import { ready } from '../plane.mjs';

const { polygon } = jscad.primitives,
  { mirrorY, rotateZ } = jscad.transforms;
const corners = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const rect = (...a) => polygon({ points: corners(...a) });
const petg = flexures.flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' });

// ---------- the shapes ----------
// The examples' key (examples/bench, mechanisms/key): the spec its own main hands to lamina(), with its own variables
async function key() {
  const bench = new URL('../../../examples/bench/', import.meta.url),
    read = (u) => JSON.parse(fs.readFileSync(u, 'utf8').replace(/\r\n/g, '\n')),
    load = (name) => {
      const own = new URL(`rules/${name}.json`, bench);
      return read(fs.existsSync(own) ? own : new URL(`../../packages/rules/${name}.json`, bench));
    };
  const v = resolve(read(new URL('projects/mechanisms/objects/key.json', bench)), { load }).values,
    { main } = await import(new URL('projects/mechanisms/objects/key.js', bench).href);
  let spec = null;
  main({ ...v, flexures: { ...flexures, lamina: (s) => (spec = s) } });
  return spec;
}
// A leaf 30 mm long, its tip at (30, 0), carrying `tip`
const onLeaf = (tip, o = {}) => ({
  height: 6,
  gap: 0.3,
  material: petg,
  printer: { line: 0.42, layer: 0.2, wall_min: 0.84 },
  kinematic: false,
  ground: [rect(-8, -8, 0, 8)],
  bodies: { tip },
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
  sequence: ['rest', 'bent'],
  ...o,
});
// A tee: a bar across the top of a post on the leaf's tip, its two top corners 8 mm either side of the tip, one out over
// the leaf and one past its end
const TEE = [
  [30, -2],
  [34, -2],
  [34, 8],
  [38, 8],
  [38, 10],
  [22, 10],
  [22, 8],
  [30, 8],
];
// A yoke: two bars, above the leaf and below it, joined past its end; its four outer corners are as far from the tip
const yoke = () => [rect(30, -12, 33, 12), rect(20, 9, 40, 12), rect(20, -12, 40, -9)];

// ---------- the same mechanism, placed otherwise ----------
// Mirrored in the x axis (a joint can be turned but not mirrored, so the way it moves is) or turned by 90°
const shapes = (g, fn) => (Array.isArray(g) ? g.map((x) => shapes(x, fn)) : fn(g));
const placed = (spec, fn, at, angle, way) => ({
  ...spec,
  ground: shapes(spec.ground, fn),
  bodies: Object.fromEntries(Object.entries(spec.bodies).map(([n, g]) => [n, shapes(g, fn)])),
  joints: Object.fromEntries(
    Object.entries(spec.joints).map(([n, j]) => [n, { ...j, at: at(j.at), angle: angle(j.angle ?? 0) }]),
  ),
  states: Object.fromEntries(
    Object.entries(spec.states).map(([s, v]) => [
      s,
      Object.fromEntries(Object.entries(v).map(([n, travel]) => [n, way * travel])),
    ]),
  ),
});
const PLACES = {
  'as drawn': (spec) => spec,
  mirrored: (spec) =>
    placed(
      spec,
      mirrorY,
      ([x, y]) => [x, -y],
      (a) => -a,
      -1,
    ),
  'turned by 90°': (spec) =>
    placed(
      spec,
      (g) => rotateZ(Math.PI / 2, g),
      ([x, y]) => [-y, x],
      (a) => a + 90,
      1,
    ),
};

// ---------- the check alone, on an outline as it is listed ----------
const STAGES = ['layOut', 'moves', 'statesOf', 'kinematics', 'solvePhysics', 'printStage'];
async function solved(spec) {
  await ready();
  const mech = stages.readSpec({ ...spec, check: { ...spec.check, fe: false, frame: false, body: false } });
  for (const name of STAGES) await stages[name](mech);
  return mech;
}
// What the check says of a body whose outline is `shape`: its lamina.across finding
async function across(mech, body, shape) {
  const found = [];
  await checks.checksStage({
    ...mech,
    parts: { ...mech.parts, [body]: { ...mech.parts[body], shape } },
    frames: [],
    planned: [],
    physical: [],
    f: (level, text, code, x) => found.push({ level, text, code, ...x }),
  });
  return found.find((x) => x.code === 'lamina.across' && x.body === body);
}
// An outline begun at every one of its points, run each way round
function* listed([loop, ...holes]) {
  for (let k = 0; k < loop.length; k++) {
    const l = [...loop.slice(k), ...loop.slice(0, k)];
    yield [l, ...holes];
    yield [l.toReversed(), ...holes];
  }
}

// The middle of what holds a body: the mean of its flexures' ends on it, as the check has it
function holdOf(mech, body) {
  const b = mech.sim.sys.body[body],
    ends = mech.sim.sys.elements
      .flatMap((e) => [e.a, e.b])
      .filter((x) => x.body === b)
      .map((x) => [b.at[0] + x.o[0], b.at[1] + x.o[1]]);
  return [0, 1].map((k) => ends.reduce((a, p) => a + p[k], 0) / ends.length);
}

// Each shape in each place and each listing gives the one figure, `want` (mm, within a share `near` of it), and is pushed
// at `tied` corners in turn, those as far as the farthest
async function sameEverywhere(spec, body, want, near, tied) {
  let figure = null;
  for (const [place, put] of Object.entries(PLACES)) {
    const mech = await solved(put(spec)),
      shape = mech.parts[body].shape;
    let first = null,
      listings = 0;
    for (const l of listed(shape)) {
      const said = await across(mech, body, l);
      first ??= said;
      figure ??= said.most;
      listings++;
      relClose(said.most, figure, 1e-6, `${body} ${place}, listing ${listings}, against the first`);
      relClose(said.most, want, near, `${body} ${place}, listing ${listings}`);
      assert.deepEqual(said, first, `${body} ${place}, listing ${listings}: the same finding, word for word`);
    }
    assert.equal(listings, 2 * shape[0].length);
    assert.ok(shape[0].length >= 8, `${body} has ${shape[0].length} points`);
    const far = checks.farthestCorners(shape.flat(), holdOf(mech, body));
    assert.equal(far.length, tied, `${body} ${place}: the corners that tie`);
  }
}

// How far a body on the leaf's tip moves at (x, y) from the tip, pushed 1 N across the plane there, by hand: the leaf a
// strip 30 mm long, 6 tall and 0.84 thick, a cantilever bent by the push and its moment, and twisted by it (G J)
function byHand(x, y) {
  const [L, t, h, E] = [30, 0.84, 6, 1810],
    EI = (E * t * h ** 3) / 12,
    GJ = ((E / (2 * 1.38)) * h * t ** 3 * (1 - (0.63 * t) / h)) / 3,
    tip = L ** 3 / 3 + (x * L ** 2) / 2,
    slope = L ** 2 / 2 + x * L;
  return (tip + x * slope) / EI + (y * y * L) / GJ;
}

test("the examples' key: its stem gives the same across the plane however its outline is listed, the softer end's figure", async () => {
  // its pad's two top corners are as far from its guide: 0.56 mm at the one over the guide, 0.70 mm at the other. (Its
  // way down alone, not back up as well: the push is 1 N either way, the least it is ever pushed)
  const spec = { ...(await key()), sequence: ['rest', 'pressed'] };
  await sameEverywhere(spec, 'stem', 0.696, 0.01, 2);
});

test('a tee on a leaf: pushed at the end of its bar past the leaf, not the one over it', async () => {
  assert.ok(byHand(8, 10) > 1.09 * byHand(-8, 10), 'by hand, the two ends are told apart by more than the tolerance');
  await sameEverywhere(onLeaf(polygon({ points: TEE })), 'tip', byHand(8, 10), 0.04, 2);
});

test('a yoke round a leaf: four corners as far, the worst of them said', async () => {
  assert.ok(byHand(10, 12) > 1.09 * byHand(-10, 12), 'by hand, the two ends are told apart by more than the tolerance');
  await sameEverywhere(onLeaf(yoke()), 'tip', byHand(10, 12), 0.04, 4);
});

test('lamina() itself: a tee drawn from any of its points, either way round, gives one finding', async () => {
  const check = { fe: false, frame: false, body: false },
    said = new Set();
  for (const [loop] of listed([TEE])) {
    const { findings } = await flexures.lamina(onLeaf([loop], { check }));
    said.add(JSON.stringify(findings.filter((x) => x.code === 'lamina.across')));
  }
  assert.equal(said.size, 1, [...said].join('; '));
  relClose(JSON.parse([...said][0])[0].most, byHand(8, 10), 0.04, 'the worse end');
});

test('the corners that tie: within a hundredth of a mm of the farthest, left to right and up, whatever their order', () => {
  const all = [
    [-3, 4], // 5 mm from the middle, as the next two are
    [3, -4],
    [3 + 1e-14, 4],
    [4.995, 0], // 0.005 mm nearer: no print tells it from them
    [-4.98, 0], // 0.02 mm nearer: it does not tie
    [1, 1],
  ];
  const want = [
    [-3, 4],
    [3, -4],
    [3 + 1e-14, 4],
    [4.995, 0],
  ];
  for (const [l] of listed([all])) assert.deepEqual(checks.farthestCorners(l, [0, 0]), want);
});

test('a round part, pushed at each of its corners: the beams are gone through no more often than for a part with two', async () => {
  const mech = await solved(onLeaf(polygon({ points: TEE }))),
    c = holdOf(mech, 'tip'),
    disc = Array.from({ length: 64 }, (_, i) => [
      c[0] + 12 * Math.cos((i * Math.PI) / 32),
      c[1] + 12 * Math.sin((i * Math.PI) / 32),
    ]);
  assert.equal(checks.farthestCorners(disc, c).length, 64, 'every corner of the disc ties');
  // how often the check asks for the system's beams, for an outline
  const asked = async (loop) => {
    let n = 0;
    const sys = {
      ...mech.sim.sys,
      get elements() {
        n++;
        return mech.sim.sys.elements;
      },
    };
    const said = await across({ ...mech, sim: { ...mech.sim, sys } }, 'tip', [loop]);
    assert.ok(said.most > 0.3, said.text);
    return n;
  };
  assert.equal(await asked(disc), await asked(TEE));
});

test("across the plane, the flexures' nodes taken out first: the same as the solve with every node in it", () => {
  // Two bodies in turn on a leaf, a folded leaf and a pair, and one leaf with a free end
  const beam = (name, from, to, ...path) => ({ name, path, thickness: 0.8, width: 6, E: 1810, from, to });
  const sys = flexures.beamSystem({
    bodies: { ground: { at: [0, 0], fixed: true }, near: { at: [30, 0] }, far: { at: [55, 8] } },
    beams: [
      beam('leaf', 'ground', 'near', [0, 0], [30, 0]),
      beam('fold', 'ground', 'near', [0, 10], [25, 10], [25, 16], [30, 16]),
      beam('pair a', 'near', 'far', [34, 2], [55, 2]),
      beam('pair b', 'near', 'far', [34, 14], [52, 20]),
      beam('loose', 'far', undefined, [60, 8], [75, 8]),
    ],
  });
  // The same system with each node a body of its own, so none is taken out: one solve of every unknown
  const own = new Map(sys.nodes.map((nd) => [nd, { name: `node ${nd.dof}`, at: nd.at, fixed: false }])),
    end = (x) => (own.has(x) ? { body: own.get(x), o: [0, 0] } : x),
    whole = {
      ...sys,
      body: { ...sys.body, ...Object.fromEntries([...own.values()].map((b) => [b.name, b])) },
      nodes: [],
      elements: sys.elements.map((e) => ({ ...e, a: end(e.a), b: end(e.b) })),
    };
  assert.ok(sys.nodes.length > 60, `${sys.nodes.length} nodes`);
  const guide = [
      { body: 'near', at: [32, 6], k: 1e3, gap: 0.3 },
      { body: 'far', at: [60, 20], k: 1e3, gap: 0.3 },
    ],
    pushes = {
      free: {},
      'held, no play': { springs: [{ body: 'near', at: [32, 6], k: 1e3 }] },
      'held with play': { springs: guide },
      'one held to the other': { springs: [...guide, { body: 'far', to: 'near', at: [44, 8], k: 1e4, gap: 0.1 }] },
    },
    push = acrossThePlane(sys);
  for (const [name, o] of Object.entries(pushes))
    for (const force of [3, -3]) {
      const loads = [{ body: 'far', at: [70, -4], force }],
        got = push({ ...o, loads }),
        want = outOfPlane(whole, { ...o, loads }),
        near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-7, `${name}, ${force} N, ${what}: ${a}, not ${b}`);
      for (const p of [
        [30, 0],
        [55, 8],
        [70, -4],
      ])
        for (const b of ['near', 'far']) near(got.lift(b, p), want.lift(b, p), `${b} at ${p}`);
      for (const b of ['near', 'far']) got.bodies[b].forEach((x, k) => near(x, want.bodies[b][k], `${b}, ${k}`));
      for (const nd of sys.nodes) near(got.nodes[nd.dof], want.bodies[`node ${nd.dof}`][0], `node ${nd.dof}`);
      assert.deepEqual(outOfPlane(sys, { ...o, loads }).nodes, got.nodes, `${name}: made for one push or for many`);
      const free = push({ loads });
      if (name !== 'free') assert.ok(Math.abs(got.most() - free.most()) > 0.1, `${name}: the springs bear`);
    }
});
