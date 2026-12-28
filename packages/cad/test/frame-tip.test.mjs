// cad's tests of frame.tip: a frame standing free on its feet that a side push, or its own load, would tip over, and
// one that only a brief push tips, which is warned (issue #646). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absClose } from '../../../test/assert.mjs';
import { workspace, write } from './helpers.mjs';
import { tipOf, tipCheck } from '@rulecad/frames/check';

const WAYS = [
  { dir: [1, 0, 0], name: 'along x' },
  { dir: [0, 1, 0], name: 'along y' },
];
// a frame as its solve leaves it: feet (name to place), what each gives the frame, the top the push is shared among
const solved = (feet, reactions, top = {}, said = false) => ({
  fm: {
    down: [0, 0, -1],
    nodes: { ...feet, ...top },
    nodeAt: (b) => b.id,
    supports: Object.keys(feet).map((n) => ({ where: n, beam: { id: n }, z: 0, ...(said ? { said: true } : {}) })),
  },
  results: [{ case: { label: 'as drawn' }, spring: { reactions } }],
});
const findings = (tip, rk) => {
  const out = [];
  tipCheck(tip, rk, (level, text, card, extra = {}) => out.push({ level, text, ...extra }));
  return out;
};
const SQUARE = { 'z1.a': [0, 0, 0], 'z2.a': [180, 0, 0], 'z3.a': [0, 180, 0], 'z4.a': [180, 180, 0] },
  TOP = { 'z1.b': [0, 0, 930], 'z2.b': [180, 0, 930], 'z3.b': [0, 180, 930], 'z4.b': [180, 180, 930] };

test('frame.tip: the 200 x 200 x 940 box (2020, blind joins, no feet) tips under the 20 N rack push and stands under 2 N', () => {
  const { ws, cad, done } = workspace();
  try {
    // the box the review found: 160 x 160 x 900 inside, so its uprights stand 180 mm apart, axis to axis, and the
    // push is 930 mm above their lowest ends. Hand: its 12 beams weigh 24.8 N (the solve's own figure) and sit over
    // the middle, so it tips over two feet when the push's moment passes 24.8 N x 90 mm: 24.8 x 90 / 930 = 2.4 N
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    const box = (load) => ({
      title: 'Tall narrow box',
      kind: 'fit',
      frame: {
        kind: 'box',
        inside: [160, 160, 900],
        profile: '2020-misumi-hfs5',
        join: 'blind',
        ...(load ? { rack: { load } } : {}),
      },
      items: [],
    });
    write(ws, 'projects/frame/assemblies/tall.json', box(null));
    write(ws, 'projects/frame/assemblies/gentle.json', box(1.9));
    const r = cad.findings('check', 'frame/tall', '--json'),
      tips = r.filter((x) => x.code === 'frame.tip'),
      rack = r.filter((x) => x.code === 'frame.rack');
    assert.deepEqual(
      tips.map((x) => [x.level, x.refs.direction]),
      [
        ['fail', 'along x'],
        ['fail', 'along y'],
      ],
    );
    for (const x of tips) {
      assert.ok(Math.abs(x.values.tips - 2.4) < 0.05, `tips at ${x.values.tips} N, by hand 2.4`);
      assert.ok(Math.abs(x.values.weight - 24.8) < 0.1, `weighs ${x.values.weight} N`);
      assert.equal(x.values.arm, 930);
      assert.equal(x.values.overturning, 18600); // 20 N x 930 mm
      assert.ok(Math.abs(x.values.restoring - 24.8 * 90) < 10); // its weight at 90 mm from the feet it tips over
      assert.equal(x.refs.on.length, 2);
      assert.equal(x.refs.lifts.length, 2, 'names the two feet that lift');
      assert.match(x.text, new RegExp(`lifting ${x.refs.lifts.join(' and ')}`));
      assert.match(x.text, /2\.4 N there tips it/);
    }
    // frame.rack still passes its sway, and says beside it the push that tips the frame
    for (const x of rack) {
      assert.equal(x.level, 'pass');
      assert.ok(Math.abs(x.values.tips - 2.4) < 0.05);
      assert.match(x.text, /Standing free, 2\.4 N pushed this way at the top tips it over \(frame\.tip\)/);
    }
    // pushed with 1.9 N, under the 2.4 N that tips it: it stands, each way
    const g = cad.findings('check', 'frame/gentle', '--json').filter((x) => x.code === 'frame.tip');
    assert.deepEqual(
      g.map((x) => x.level),
      ['pass', 'pass'],
    );
    assert.match(g[0].text, /the frame stands/);
  } finally {
    done();
  }
});

test('frame.tip reads the feet both ways: a fixed foot that holds the whole frame with a moment tips it as four pinned feet do', () => {
  // 24.8 N over the middle of the square, held by four feet each pushing up a quarter
  const four = solved(SQUARE, Object.fromEntries(Object.keys(SQUARE).map((n) => [n, [0, 0, 6.2, 0, 0, 0]])), TOP);
  // the same weight held by one fixed foot at z1.a: 24.8 N up and the moment of the weight about it (24.8 N at 90, 90)
  const one = solved(
    SQUARE,
    {
      'z1.a': [0, 0, 24.8, 24.8 * 90, -24.8 * 90, 0],
      'z2.a': [0, 0, 0, 0, 0, 0],
      'z3.a': [0, 0, 0, 0, 0, 0],
      'z4.a': [0, 0, 0, 0, 0, 0],
    },
    TOP,
  );
  const rk = { F: 20, top: Object.keys(TOP), loadFrom: 'frame.push, an estimate' };
  const a = tipOf(four.fm, four.results, rk, WAYS),
    b = tipOf(one.fm, one.results, rk, WAYS);
  for (const t of [a, b]) {
    assert.deepEqual(t.falls, []);
    for (const p of t.pushes) assert.ok(Math.abs(p.tips - (24.8 * 90) / 930) < 1e-9, `${p.name}: ${p.tips}`);
  }
});

test('frame.tip fails a frame its own load tips over, naming the feet it lifts off', () => {
  // 10 kg (98.1 N) at x = 400, beyond the feet at x = 180 (an arm overhung from a shelf), and the frame's own 20 N at
  // the middle: about the edge z2.a-z4.a the load turns it over with 98.1 x 220 = 21582 N·mm, the frame's weight holds
  // it with 20 x 90 = 1800 N·mm. The solve holds z1.a and z3.a down: they pull down, which no floor does.
  const W = 98.1 + 20,
    x = (98.1 * 400 + 20 * 90) / W; // where the weight acts, the resultant of both
  const r = {
    'z2.a': [0, 0, (W * x) / 180 / 2, 0, 0, 0],
    'z4.a': [0, 0, (W * x) / 180 / 2, 0, 0, 0],
    'z1.a': [0, 0, (W - (W * x) / 180) / 2, 0, 0, 0],
    'z3.a': [0, 0, (W - (W * x) / 180) / 2, 0, 0, 0],
  };
  assert.ok(r['z1.a'][2] < 0, 'the solve has z1.a pulling down');
  const s = solved(SQUARE, r, TOP),
    tip = tipOf(s.fm, s.results, { F: 20, top: Object.keys(TOP), loadFrom: 'frame.push' }, WAYS),
    f = findings(tip, { F: 20, top: Object.keys(TOP), loadFrom: 'frame.push' });
  assert.equal(tip.falls.length, 1);
  assert.ok(Math.abs(tip.falls[0].moment - (98.1 * 220 - 20 * 90)) < 1e-6);
  assert.deepEqual(
    f.map((y) => [y.level, y.code, y.refs.on, y.refs.lifts]),
    [['fail', 'frame.tip', ['z2.a', 'z4.a'], ['z1.a', 'z3.a']]],
  );
  // what turns it over beyond its weight's hold: 98.1 x 220 - 20 x 90 = 19782 N·mm
  assert.ok(Math.abs(f[0].values.beyond - 19782) < 0.01, `${f[0].values.beyond}`);
  // golden message: check frame.tip
  assert.match(
    f[0].text,
    /under its own weight and what it carries, the frame tips over z2\.a and z4\.a: what it carries and the loads on it turn it over them with 19800 N·mm more than its weight holds it down with \(118 N in all\), lifting z1\.a and z3\.a/,
  );
});

test('frame.tip: a frame held where "frame": { "supports" } says is bolted down, and is not checked for tipping', () => {
  const s = solved(SQUARE, Object.fromEntries(Object.keys(SQUARE).map((n) => [n, [0, 0, 6.2, 0, 0, 0]])), TOP, true),
    tip = tipOf(s.fm, s.results, { F: 20, top: Object.keys(TOP), loadFrom: 'frame.push' }, WAYS),
    f = findings(tip, { F: 20 });
  assert.deepEqual(
    f.map((y) => [y.level, y.code]),
    [['info', 'frame.tip']],
  );
  assert.match(f[0].text, /held where "frame": \{ "supports" \} says \(z1\.a, z2\.a, z3\.a and z4\.a\), both ways/);
});

test('frame.tip: feet in one line tip over the ends of the line, and across it the check says it is not judged', () => {
  // a portal's two feet 300 mm apart along x, 20 N of weight over the middle, the push 400 mm up
  const feet = { 'z1.a': [0, 0, 0], 'z2.a': [300, 0, 0] },
    top = { 'z1.b': [0, 0, 400], 'z2.b': [300, 0, 400] },
    s = solved(feet, { 'z1.a': [0, 0, 10, 0, 0, 0], 'z2.a': [0, 0, 10, 0, 0, 0] }, top),
    rk = { F: 20, top: Object.keys(top), loadFrom: 'frame.push' },
    tip = tipOf(s.fm, s.results, rk, WAYS);
  assert.equal(tip.line, true);
  // along the line: over z2.a, 20 N at 150 mm holds it, so (20 x 150) / 400 = 7.5 N tips it
  const along = tip.pushes.find((p) => p.name === 'along x');
  assert.ok(Math.abs(along.tips - 7.5) < 1e-9);
  assert.equal(
    tip.pushes.find((p) => p.name === 'along y'),
    undefined,
  );
  const f = findings(tip, rk);
  assert.ok(f.some((y) => y.level === 'info' && /in one line/.test(y.text)));
});

test("frame.tip warns where a motor's brief reaction tips a frame that stands on its weight, and fails on a load said", () => {
  const { ws, cad, done } = workspace();
  try {
    // A 2020 beam 300 mm long lying free on its two ends, a stub on a hinge at its end b turning about the beam's
    // side, and a NEMA 17 there. Its weight holds it down over x1.b, under the motor, with about 221 N·mm. Where the
    // motor drives the hinge, its 0.417 N m while the stub speeds up is held at the beam, and turns it over that end
    const arm = ({ drives = false, loads = [] }) => ({
      title: 'Arm',
      kind: 'fit',
      items: [
        { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 300], to: [300, 0, 300] },
        { id: 'h', beam: { profile: '2020-misumi-hfs5', length: 50 } },
        { id: 'm2', motor: { model: 'nema17', ...(drives ? { drives: 'hinge' } : {}) }, at: 'x1.top@300' },
      ],
      joints: [
        {
          id: 'hinge',
          type: 'revolute',
          parent: { item: 'x1', at: [0, 10, 300], axis: [1, 0, 0] },
          child: { item: 'h', at: [0, 0, 25], axis: [0, 0, 1] },
          min: 0,
          max: 90,
        },
      ],
      loads,
      frame: { points: ['x1.top@300'] },
    });
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    write(ws, 'projects/frame/assemblies/driven.json', arm({ drives: true }));
    write(ws, 'projects/frame/assemblies/said.json', arm({ loads: [{ joint: 'hinge', torque: 0.417 }] }));
    write(ws, 'projects/frame/assemblies/both.json', arm({ drives: true, loads: [{ joint: 'hinge', torque: 0.1 }] }));
    // (its feet are in one line, which frame.tip notes: the note is left out here)
    const tips = (name) =>
      cad.findings('check', `frame/${name}`, '--json').filter((x) => x.code === 'frame.tip' && x.level !== 'info');
    // driven: one warning, naming the motor's reaction and the end the frame goes over
    const [warned, ...rest] = tips('driven');
    assert.deepEqual([warned.level, rest.length], ['warn', 0]);
    assert.deepEqual([warned.refs.on, warned.refs.lifts], [['x1.b'], ['x1.a']]);
    assert.deepEqual(
      warned.refs.brief.map((b) => [b.joint, b.value, b.unit]),
      [['hinge', 0.417, 'N m']],
    );
    assert.match(warned.text, /^while the brief torque on hinge \(0\.417 N m: m2's reaction, /);
    assert.match(warned.text, /A push that brief may only rock it on its feet, so this is a warning/);
    assert.match(warned.text, /under the loads that last alone it stands, held down with 221 N·mm/);
    // what the torque turns it with beyond its weight, and its weight's hold, make up the torque: 417 N·mm
    absClose(warned.values.beyond + warned.values.lastingHold, 417, 0.5, "the motor's torque in N·mm");
    // the same torque said on the joint by hand gives no time, so it is taken to last: it fails, as it did
    const [failed, ...more] = tips('said');
    assert.deepEqual([failed.level, more.length], ['fail', 0]);
    absClose(failed.values.beyond, 417 - warned.values.lastingHold, 0.5, 'beyond its weight under the load said');
    assert.equal(failed.refs.brief, undefined);
    // both on the joint: 100 N·mm that may last leaves it standing, so the motor's reaction alone is warned of
    const [mixed, ...others] = tips('both');
    assert.deepEqual([mixed.level, others.length], ['warn', 0]);
    assert.deepEqual(
      mixed.refs.brief.map((b) => b.note),
      ["m2's reaction, the most torque it turns hinge with"],
    );
    absClose(mixed.values.lastingHold, warned.values.lastingHold - 100, 0.5, 'its hold with the load said on it');
  } finally {
    done();
  }
});

test("frame.tip gives the same failure whichever way round a second hinge's axis is written (issue #1081)", () => {
  const { ws, cad, done } = workspace();
  try {
    // the beam above lying free on its two ends, two stubs on hinges about its side, near its end b, each with 0.15 N m
    // said on it: neither tips the beam by itself, and the two together do. A stub turns about its own middle, so the
    // second hinge's axis turned round moves nothing
    const P = '2020-misumi-hfs5',
      hinge = (id, item, z, axis) => ({
        id,
        type: 'revolute',
        parent: { item: 'x1', at: [0, 10, z], axis },
        child: { item, at: [0, 0, 25], axis: [0, 0, 1] },
        min: 0,
        max: 90,
      }),
      beam = (axis, second = 0.15) => ({
        title: 'Two hinges',
        kind: 'fit',
        items: [
          { id: 'x1', beam: { profile: P }, from: [0, 0, 300], to: [300, 0, 300] },
          { id: 'h1', beam: { profile: P, length: 50 } },
          { id: 'h2', beam: { profile: P, length: 50 } },
        ],
        joints: [hinge('one', 'h1', 290, [1, 0, 0]), hinge('two', 'h2', 230, axis)],
        loads: [{ joint: 'one', torque: 0.15 }, ...(second ? [{ joint: 'two', torque: second }] : [])],
        frame: { points: ['x1.top@300'] },
      });
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    write(ws, 'projects/frame/assemblies/alike.json', beam([1, 0, 0]));
    write(ws, 'projects/frame/assemblies/opposed.json', beam([-1, 0, 0]));
    write(ws, 'projects/frame/assemblies/alone.json', beam([1, 0, 0], 0));
    const fails = (name) =>
      cad.findings('check', `frame/${name}`, '--json').filter((x) => x.code === 'frame.tip' && x.level === 'fail');
    assert.deepEqual(fails('alone'), [], 'one of them does not tip it');
    const alike = fails('alike'),
      opposed = fails('opposed');
    assert.deepEqual(
      alike.map((x) => x.refs.on),
      [['x1.b']],
    );
    assert.deepEqual(
      opposed.map((x) => [x.text, x.refs]),
      alike.map((x) => [x.text, x.refs]),
    );
    assert.deepEqual(opposed[0].refs.joints, ['one', 'two']);
    absClose(opposed[0].values.beyond, alike[0].values.beyond, 0.01, 'beyond its weight, either way round');
  } finally {
    done();
  }
});
