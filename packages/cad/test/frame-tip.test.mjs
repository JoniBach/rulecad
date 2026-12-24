// cad's tests of frame.tip: a frame standing free on its feet that a side push, or its own load, would tip over. The
// shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
