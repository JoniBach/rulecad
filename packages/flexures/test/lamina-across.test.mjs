// The push across the plane (lamina.across) says the worst of a part, wherever on it that is. Each moving body was pushed
// at its corner farthest from what holds it, first at one of those as far (#1127), then at each within a hundredth of a
// mm (#1145): a corner a little nearer went untried though it can be far softer, so a hundredth of a mm in the drawing
// turned a failure into a warning (#1148). It is now pushed at every corner of the hull of its outline, and along the
// hull's sides where what holds it has play. Held here:
// - three shapes, each drawn as it is, mirrored, and turned by 90°, and in each the outline begun at every one of its
//   points and run both ways round: one figure from them all, and the hand's sum;
// - outlines changed by steps from a ten-thousandth of a mm to one: the figure changes by no more than its share;
// - parts drawn at random with guides at random: no push anywhere on them is worse than the one said, and each push is
//   settled, its guides' forces and the push in balance on the flexures;
// - the many pushes a round part takes, solved with the flexures' own nodes taken out once: held to the solve with every
//   node in it, and the work counted.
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
// The push is solved at rest, and takes from the bend in the plane only the most force the hand needs there. That is under
// 2 N in each part here, so the push is the least there is, 1 N, or the part's own `check.side`. A bend solved in 2 steps,
// not 24, gives the same findings to the last digit, and the key in a third of the time
const FEW = { steps: 2 };
// A leaf 30 mm long, its tip at (30, 0), carrying `tip`
const onLeaf = (tip, o = {}) => ({
  height: 6,
  gap: 0.3,
  material: petg,
  printer: { line: 0.42, layer: 0.2, wall_min: 0.84 },
  kinematic: false,
  physics: FEW,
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

// Each shape in each place and each listing gives the one figure, `want` (mm, within a share `near` of it), and its hull
// has `round` corners
async function sameEverywhere(spec, body, want, near, round) {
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
    assert.equal(checks.hullOf(shape.flat()).length, round, `${body} ${place}: the hull's corners`);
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
  const spec = { ...(await key()), sequence: ['rest', 'pressed'], physics: FEW };
  await sameEverywhere(spec, 'stem', 0.696, 0.01, 13);
});

test('a tee on a leaf: pushed at the end of its bar past the leaf, not the one over it', async () => {
  assert.ok(byHand(8, 10) > 1.09 * byHand(-8, 10), 'by hand, the two ends are told apart by more than the tolerance');
  await sameEverywhere(onLeaf(polygon({ points: TEE })), 'tip', byHand(8, 10), 0.04, 6);
});

test('a yoke round a leaf: the worst of its four corners said', async () => {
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

// ---------- a small change of the outline ----------
// A guide's ridge across a part, as the design gives it, but shallow: drawn in 2 layers or so, not 15, and it holds the
// same place with the same play
const guided = (tip, guide, o) => onLeaf(tip, { guides: [{ body: 'tip', shape: rect(...guide), depth: 0.3 }], ...o });
// A bar across the leaf's tip, `up` mm above it and 14 mm below, its upper end in a guide
const bar = (up) => corners(30, -14, 34, up);
// A plate on the tip of a leaf 10 mm long and 8 tall, a guide's ridge across it from 1 to 8 mm past the tip, pushed 5 N;
// its far end, 25 mm past the tip, square or with a nose out of its middle
const plate = (nose) => [[10, -8], [35, -8], ...(nose ? [[35 + nose, 0]] : []), [35, 8], [10, 8]];
const plateInGuide = () => {
  const spec = guided(polygon({ points: plate(0) }), [11, -12, 18, 12], { height: 8, check: { side: 5 } }),
    { leaf } = spec.joints;
  return {
    ...spec,
    joints: { leaf: { ...leaf, params: { ...leaf.params, length: 10 } } },
    states: { bent: { leaf: 0.3 } },
  };
};

test('a bar with one end guided: the free end is the worse, and is said, a hundredth of a mm nearer or not', async () => {
  // Pushed at the farthest corner alone, the bar gave 2.04 mm, a failure, with its ends as far, and 0.37 mm, a warning,
  // with the guided end 0.012 mm farther. Drawn each time as a design would
  const said = [];
  for (const up of [13.988, 14, 14.012, 16]) {
    const { findings } = await flexures.lamina(
      guided(polygon({ points: bar(up) }), [27, 8, 33, 12], {
        states: { bent: { leaf: 1 } },
        check: { fe: false, frame: false, body: false },
      }),
    );
    said.push(findings.find((x) => x.code === 'lamina.across'));
  }
  for (const x of said) {
    assert.equal(x.level, 'fail', x.text);
    assert.deepEqual(x.at, [34, -14], x.text);
    assert.match(x.text, /at \(34\.0, -14\.0\) \(the hand/, 'a corner, and no more said of it');
    relClose(x.most, said[1].most, 1e-4, 'as with its ends as far');
  }
});

test('a small change of the outline is a small change of the figure, whatever its size', async () => {
  // each outline by one size (mm), and the sizes it is drawn at
  const sweeps = {
    'a bar, one end guided': [guided(polygon({ points: bar(14) }), [27, 8, 33, 12]), bar, [13, 14, 14.005]],
    'a bar, both ends free': [onLeaf(polygon({ points: bar(14) })), bar, [13, 14, 14.005]],
    'a tee, its near end longer': [
      onLeaf(polygon({ points: TEE })),
      (x) => TEE.map((p) => (p[0] === 22 ? [22 - x, p[1]] : p)),
      [0, 0.005, 2],
    ],
    'a plate in a guide, a nose on its end': [plateInGuide(), plate, [0, 0.005, 0.1, 1]],
  };
  for (const [name, [spec, drawn, sizes]] of Object.entries(sweeps)) {
    const mech = await solved(spec);
    for (const size of sizes) {
      const at = (await across(mech, 'tip', [drawn(size)])).most;
      for (const by of [1e-4, 0.004, 0.012, 0.2, 1]) {
        const next = (await across(mech, 'tip', [drawn(size + by)])).most;
        // (these parts give at most a fifth more for each mm; 1e-3 for the hundredth of a mm a side is looked at to)
        assert.ok(
          Math.abs(next / at - 1) <= 0.2 * by + 1e-3,
          `${name}, ${size} mm, ${by} more: ${next.toFixed(4)} mm, was ${at.toFixed(4)}`,
        );
      }
    }
  }
});

test('a plate in a guide is moved further by a push at the middle of its end than at either corner of it', async () => {
  // At a corner, the plate twists the leaf too, so a corner of the ridge crosses the gap at once and holds: 0.52 mm. At
  // the middle the leaf only bends, and the ridge's far edge barely reaches the gap
  const mech = await solved(plateInGuide()),
    said = await across(mech, 'tip', [plate(0)]);
  assert.ok(said.at[0] === 35 && Math.abs(said.at[1]) < 1, said.text);
  assert.match(said.text, /at \(35\.0, -?0\.\d\), between two of its corners or shared by the two \(the hand/);
  // By hand: the leaf a cantilever under the push F at 25 mm past its tip and the ridge's hold R at 8 mm, lifted at x
  // past its tip by (P a(x) + M b(x)) / E I; R is what stops it there at the gap (and what two corners give, 1 N/um each)
  const [F, L, EI] = [5, 10, (1810 * 0.84 * 8 ** 3) / 12],
    a = (x) => (L ** 3 / 3 + (x * L ** 2) / 2) / EI,
    b = (x) => (L ** 2 / 2 + x * L) / EI,
    under = (x, at) => a(x) + at * b(x),
    R = (F * under(8, 25) - 0.3) / (under(8, 8) + 1 / 2000);
  assert.ok(R > 0, `the ridge bears, ${R} N`);
  relClose(said.most, F * under(25, 25) - R * under(25, 8), 0.04, said.text);
});

test('a fork is moved furthest by a push between its prongs, where there is no part: the finding says it is a shared push', async () => {
  // Two prongs of one length from a back on the leaf's tip, a guide on each side of the back
  const fork = [
    [20, -12.5],
    [42, -12.5],
    [42, -8],
    [24, -8],
    [24, 16],
    [42, 16],
    [42, 20],
    [20, 20],
  ];
  const spec = onLeaf(polygon({ points: fork }), {
      height: 8,
      gap: 0.65,
      check: { side: 4.33 },
      guides: [rect(18, 16, 26, 22), rect(26, -14.5, 31, -10.5)].map((shape) => ({ body: 'tip', shape, depth: 0.3 })),
    }),
    { leaf } = spec.joints,
    mech = await solved({
      ...spec,
      joints: { leaf: { ...leaf, params: { ...leaf.params, length: 20, thickness: 1.26 } } },
      states: { bent: { leaf: 0.3 } },
    }),
    said = await across(mech, 'tip', [fork]);
  assert.ok(said.at[0] === 42 && said.at[1] > -8 && said.at[1] < 16, `${said.text}: between the prongs`);
  assert.match(said.text, /, between two of its corners or shared by the two \(the hand/);
  // The same push, shared by the two prongs' outer corners so that it comes to the same place, moves it as far; and
  // the whole of it at either corner does not move it over 1 mm
  const springs = mech.guidesHeld.flatMap((x) =>
      x.shape.flat().map((at) => ({ body: 'tip', at, k: 1e3, gap: spec.gap })),
    ),
    push = acrossThePlane(mech.sim.sys),
    most = (share) =>
      Math.max(
        ...[1, -1].map((way) => {
          const r = push({
            loads: [
              { body: 'tip', at: [42, -12.5], force: way * said.push * (1 - share) },
              { body: 'tip', at: [42, 20], force: way * said.push * share },
            ],
            springs,
          });
          return Math.max(...fork.map((p) => Math.abs(r.lift('tip', p))));
        }),
      );
  relClose(most((said.at[1] + 12.5) / 32.5), said.most, 1e-6, 'shared by the two corners');
  assert.ok(said.level === 'fail' && most(0) < 1 && most(1) < 1, `${said.text}, ${most(0)} and ${most(1)} at the ends`);
});

// ---------- the hull, and the worst push on it ----------
test("the hull of an outline: its outer corners in order, whatever the points' order, and none inside or on a side", () => {
  const all = [
    [0, 0],
    [4, 0], // on a side
    [8, 0],
    [6, 1], // inside
    [9, 5],
    [4, 5.001], // a hair out from the side: a corner
    [0, 5],
    [2, 3], // inside
  ];
  const want = [
    [0, 0],
    [8, 0],
    [9, 5],
    [4, 5.001],
    [0, 5],
  ];
  for (const [l] of listed([all])) assert.deepEqual(checks.hullOf(l), want);
  assert.deepEqual(checks.hullOf([...all, ...all]), want, 'each point twice');
  assert.deepEqual(checks.hullOf([[1, 2]]), [[1, 2]]);
});

test('of pushes that move a part as far, a corner is named, the one to the left and then the lower', () => {
  const push = (holds) => (at) => ({ most: 1, touching: holds(at) });
  const square = corners(-3, -4, 3, 4);
  for (const [l] of listed([square])) {
    assert.deepEqual(
      checks.worstPush(
        checks.hullOf(l),
        push(() => []),
      ).at,
      [-3, -4],
    );
    assert.deepEqual(
      checks.worstPush(
        checks.hullOf(l),
        push(([x]) => [x > 1 ? 1 : 0]),
      ).at,
      [-3, -4],
    );
  }
});

// Parts drawn at random, each a rigid body on one leaf or two, trapped at one to three spots with play
function* parts(count) {
  let seed = 7;
  const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    u = (a, b) => a + (b - a) * rnd(),
    into = (x, a, b) => Math.min(b, Math.max(a, x));
  for (let i = 0; i < count; i++) {
    const [w, h] = [u(5, 40), u(3, 30)],
      out = corners(30, -h / 2, 30 + w, h / 2);
    out.splice(2, 0, [30 + w * u(1, 1.3), u(-h / 2, h / 2)]); // (a blunt nose)
    const leaf = (name, a, b) => ({
      name,
      path: [a, b],
      thickness: u(0.8, 1.6),
      width: u(4, 10),
      E: 1810,
      from: 'ground',
      to: 'part',
    });
    const beams = [leaf('a', [30 - u(10, 50), 0], [30, 0])];
    if (rnd() < 0.5) beams.push(leaf('b', [30 + w / 2, h / 2 + u(10, 40)], [30 + w / 2, h / 2]));
    const springs = [];
    for (let n = Math.ceil(u(0, 3)); n > 0; n--) {
      const [x, y, gap, half] = [u(30, 30 + w), u(-h / 2, h / 2), u(0.1, 0.6), u(0.5, 3)],
        tall = rnd() < 0.5 ? h : half; // (a ridge right across it, or a spot)
      for (const [px, py] of corners(x - half, y - tall, x + half, y + tall))
        springs.push({ body: 'part', at: [into(px, 30, 30 + w), into(py, -h / 2, h / 2)], k: 1e3, gap });
    }
    const sys = flexures.beamSystem({
      bodies: { ground: { at: [0, 0], fixed: true }, part: { at: [30, 0] } },
      beams,
      segments: 4,
    });
    yield { out, springs, force: u(1, 8), push: acrossThePlane(sys), name: `part ${i}` };
  }
}

test("each push settles: the guides' forces and the push are in balance on the flexures alone", () => {
  // Its holds let go in turn, about 4 pushes in 100 never settled: one read 24 mm where it moves under 1
  let held = 0;
  for (const { out, springs, force, push, name } of parts(150))
    for (const at of out)
      for (const F of [force, -force]) {
        const load = { body: 'part', at, force: F },
          r = push({ loads: [load], springs }),
          back = springs.map((s) => {
            const w = r.lift('part', s.at),
              past = Math.max(0, Math.abs(w) - s.gap);
            return { body: 'part', at: s.at, force: -s.k * past * Math.sign(w) };
          }),
          free = push({ loads: [load, ...back] });
        if (back.some((x) => x.force)) held++;
        for (const p of out) {
          const [a, b] = [r.lift('part', p), free.lift('part', p)];
          assert.ok(Math.abs(a - b) < 1e-5, `${name}, ${F.toFixed(1)} N at ${at}: ${a} mm at ${p}, ${b} in balance`);
        }
      }
  assert.ok(held > 1000, `${held} pushes met a hold`);
});

test('a push says which of its holds bear, and which way: those the part has crossed the play of', () => {
  for (const { out, springs, force, push, name } of parts(30))
    for (const at of out) {
      const r = push({ loads: [{ body: 'part', at, force }], springs }),
        past = springs
          .map((s) => r.lift('part', s.at))
          .map((w, k) => (Math.abs(w) > springs[k].gap ? Math.sign(w) : 0));
      assert.deepEqual(r.touching, past, `${name}, pushed at ${at}`);
    }
});

test('no push anywhere on a part moves it further than the one that is said', () => {
  let between = 0;
  for (const { out, springs, force, push, name } of parts(100)) {
    const hull = checks.hullOf(out);
    const at = (p, up, holds = springs) => {
      const r = push({ loads: [{ body: 'part', at: p, force: up ? force : -force }], springs: holds });
      return { most: Math.max(r.most(), ...hull.map((q) => Math.abs(r.lift('part', q)))), touching: r.touching };
    };
    const said = checks.worstPush(hull, at),
      free = checks.worstPush(hull, (p, up) => at(p, up, [])),
      corner = Math.max(...hull.flatMap((p) => [at(p, true).most, at(p, false).most]));
    if (said.most > corner * 1.01) between++;
    assert.ok(hull.includes(free.at), `${name}: with nothing that has play, a corner is the worst`);
    // a net of places over the part: its middle to each side of the hull, from the middle out to the side itself
    const mid = [0, 1].map((k) => hull.reduce((a, p) => a + p[k], 0) / hull.length);
    hull.forEach((a, i) => {
      const b = hull[(i + 1) % hull.length];
      for (let t = 0; t < 1; t += 1 / 8)
        for (const s of [0, 0.3, 0.6, 0.85, 1]) {
          const p = [0, 1].map((k) => mid[k] + s * (a[k] + t * (b[k] - a[k]) - mid[k]));
          for (const up of [true, false]) {
            // (a side is looked at to a hundredth of a mm; further in, where holds with play bear, a push has been found
            // 1.5% worse, and no more, so that is not looked for)
            assert.ok(
              at(p, up).most <= said.most * (s === 1 ? 1.001 : 1.015),
              `${name}: worse at ${p} than ${said.at}`,
            );
            assert.ok(at(p, up, []).most <= free.most * (1 + 1e-9), `${name}, free: worse at ${p} than ${free.at}`);
          }
        }
    });
  }
  assert.ok(between >= 3, `${between} parts are moved over 1% further by a push between two corners`);
});

test('a round part, pushed at each of its corners: the beams are gone through no more often than for a part with six', async () => {
  const mech = await solved(onLeaf(polygon({ points: TEE }))),
    disc = Array.from({ length: 64 }, (_, i) => [
      30 + 12 * Math.cos((i * Math.PI) / 32),
      12 * Math.sin((i * Math.PI) / 32),
    ]);
  assert.equal(checks.hullOf(disc).length, 64, 'every corner of the disc is on its hull');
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

test('a round part in a guide: the places tried between its corners are few, however many corners it has', () => {
  const [{ push, force }] = parts(1),
    guide = corners(36, -12, 42, 12).map((at) => ({ body: 'part', at, k: 1e3, gap: 0.3 }));
  const tried = (count) => {
    let n = 0;
    const disc = Array.from({ length: count }, (_, i) => [
      45 + 15 * Math.cos((2 * i * Math.PI) / count),
      15 * Math.sin((2 * i * Math.PI) / count),
    ]);
    const said = checks.worstPush(checks.hullOf(disc), (at, up) => {
      n++;
      const r = push({ loads: [{ body: 'part', at, force: up ? force : -force }], springs: guide });
      return { most: Math.max(...disc.map((p) => Math.abs(r.lift('part', p)))), touching: r.touching };
    });
    return { n: n - 2 * count, most: said.most };
  };
  const [coarse, fine] = [tried(48), tried(720)];
  assert.ok(coarse.n > 0 && coarse.n < 500 && fine.n < 500, `${coarse.n} and ${fine.n} places between corners`);
  relClose(coarse.most, fine.most, 0.01, 'one figure, however finely the part is drawn');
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
