// @rulecad/frames/check: a frame's structural check from plain data (issue #507). A four-post box of 20 x 20
// aluminium, given as beams, joins, loads and options alone, is solved and checked as the cad command checks an
// assembly's frame: it holds its load, and one held to a sway it cannot meet is warned for racking. Refusals are by
// name, and the check runs in a browser: nothing it imports, all the way down, is one of Node's own modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as checks from '@rulecad/frames/check';
import { frame as solveFrame, subdivide } from '@rulecad/fea/frame';
import { joinStiffness } from '@rulecad/frames';
import { load as loadFrames } from '@rulecad/frames';
import { absClose, byCode, relClose } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();
const { checkFrame, structuralModel, worstOf, FRAME_CHECK } = checks;

// A 20 x 20 aluminium extrusion's figures (about a Misumi HFS5-2020's), as a frame's input takes them
const ALU = {
  E: 69000,
  G: 26000,
  section: { A: 160, Iy: 6900, Iz: 6900, J: 1500 },
  width: 20,
  height: 20,
  strength: 160,
  alloy: '6063-T5',
};
const beam = (id, from, to) => ({
  id,
  from,
  to,
  ...ALU,
  grams: 0.5 * Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
});
// a blind join's spring for a 20 x 20 end, as the kit estimates it
const K = joinStiffness('blind', {
  profile: { width: 20, height: 20 },
  material: { modulus: ALU.E },
  length: 380,
  figures: { inertiaX: { value: 6900 }, inertiaY: { value: 6900 } },
});

// four posts 500 mm tall at the corners of 400 x 300 mm, a ring of rails at the top and another at the bottom, each
// rail's ends joined to the posts' sides; 5 kg on the middle of a top rail
function box() {
  const corner = { z1: [0, 0], z2: [400, 0], z3: [0, 300], z4: [400, 300] };
  const beams = Object.entries(corner).map(([id, [x, y]]) => beam(id, [x, y, 0], [x, y, 500]));
  const joins = [];
  const rail = (id, a, b, z) => {
    const [pa, pb] = [corner[a], corner[b]],
      along = pa[0] === pb[0] ? [0, 10] : [10, 0];
    beams.push(beam(id, [pa[0] + along[0], pa[1] + along[1], z], [pb[0] - along[0], pb[1] - along[1], z]));
    joins.push(
      { beams: [id, a], end: 'a', at: z, stiffness: K, kind: 'blind' },
      { beams: [id, b], end: 'b', at: z, stiffness: K, kind: 'blind' },
    );
  };
  for (const [z, n] of [
    [490, 1],
    [10, 3],
  ]) {
    rail(`x${n}`, 'z1', 'z2', z);
    rail(`x${n + 1}`, 'z3', 'z4', z);
    rail(`y${n}`, 'z1', 'z3', z);
    rail(`y${n + 1}`, 'z2', 'z4', z);
  }
  return { beams, joins, loads: [{ kg: 5, beam: 'x1', z: 190, where: 'the middle of x1' }] };
}

test('a four-post frame given as plain data, bolted down at its feet, is solved and holds its load', () => {
  const held = ['z1', 'z2', 'z3', 'z4'].map((id) => ({ where: `${id}.a`, beam: id, z: 0, how: 'pinned' }));
  const { findings, model, results } = checkFrame({ ...box(), supports: held });
  // every finding in the kit's shape
  for (const x of findings) {
    assert.ok(['pass', 'info', 'warn', 'fail'].includes(x.level), x.level);
    assert.equal(typeof x.text, 'string');
    assert.match(x.code, /^frame\.[a-z]+$/);
  }
  assert.equal(model.beams.size, 12);
  assert.equal(model.joins.length, 16);
  assert.deepEqual(
    model.supports.map((x) => `${x.where} ${x.how}`),
    ['z1.a', 'z2.a', 'z3.a', 'z4.a'].map((x) => `${x} pinned`),
  );
  assert.equal(byCode(findings, 'frame.tip')[0].level, 'info', 'held down, it is not checked for tipping');
  assert.ok(results.length >= 1);
  const [solve] = byCode(findings, 'frame.solve');
  assert.match(solve.text, /^the frame is solved as 12 beams on \d+ nodes, held at z1\.a \(pinned, frame\.supports\)/);
  // the load's sag: a figure, held to the rail's span over frame.sag, and passed
  const sag = byCode(findings, 'frame.deflection').find((x) => x.refs.where === 'the middle of x1');
  assert.equal(sag.level, 'pass');
  assert.ok(sag.values.sag > 0 && sag.values.sag < sag.values.limit, JSON.stringify(sag.values));
  assert.equal(sag.values.limit, +(380 / FRAME_CHECK.sag.value).toFixed(3));
  assert.ok(sag.values.rigid <= sag.values.sag, 'rigid joins bound the sag from the stiff side');
  for (const code of ['frame.stress', 'frame.buckling', 'frame.rack', 'frame.frequency', 'frame.tip'])
    assert.ok(byCode(findings, code).length > 0, `${code} is said`);
  assert.ok(
    findings.every((x) => x.level !== 'fail'),
    findings
      .filter((x) => x.level === 'fail')
      .map((x) => x.text)
      .join('\n'),
  );
  assert.ok(byCode(findings, 'frame.rack').every((x) => x.level === 'pass'));
});

test('standing free on its lowest ends, a light frame tips over under the side push', () => {
  const { findings, model } = checkFrame(box());
  assert.deepEqual(
    model.supports.map((x) => `${x.where} ${x.why}`),
    ['z1.a', 'z2.a', 'z3.a', 'z4.a'].map((x) => `${x} a lowest end`),
  );
  const tips = byCode(findings, 'frame.tip').filter((x) => x.level === 'fail');
  assert.ok(tips.length > 0);
  assert.ok(tips.every((x) => x.values.tips < x.values.load));
});

// frame.tip and pushes that last a moment (issue #646). The same box with nothing on it, standing free, and slides at
// the height of its top rails (490 mm) that push on it along y, or one across. By hand: its 4640 mm of beam weigh
// 2.32 kg, 22.75 N, over its middle, 150 mm from the two edges of its feet that run along x (z1.a to z2.a, and z3.a to
// z4.a), so its weight holds it down over each with 22.75 x 150 = 3413 N·mm. A push of F along y, 490 mm up, turns it
// over one of them with 490 F: 6.965 N tips it.
const WEIGHT = 2.32 * 9.80665,
  HOLD = WEIGHT * 150,
  UP = 490;
const alongY = { O: [0, 150, UP], Z: [0, 1, 0] };
const pose = {
  label: 'as drawn',
  values: {},
  axes: { a: alongY, b: alongY, back: { ...alongY, Z: [0, -1, 0] }, across: { O: [200, 0, UP], Z: [1, 0, 0] } },
};
// the box with a push on each joint named: { on, value, brief?, note? }
const pushed = (onJoints, more = {}) => {
  const { beams, joins } = box();
  return {
    beams,
    joins,
    poses: [pose],
    onJoints: onJoints.map(({ on, ...x }) => ({
      joint: { id: on, dofs: [[0, 10]] },
      unit: 'N',
      mount: on === 'across' ? { beam: 'x1', z: 190 } : { beam: 'y1', z: 140 },
      ...x,
    })),
    ...more,
  };
};
// frame.tip's findings under a side push of `load` N at the top, and the one for a way across
const tipsOf = (onJoints, load, more) => {
  const { findings } = checkFrame(pushed(onJoints, more), { rack: { load } });
  return { tips: byCode(findings, 'frame.tip'), rack: byCode(findings, 'frame.rack') };
};
const way = (list, name) => list.find((x) => x.refs.direction === name);
const levels = (list) => list.map((x) => x.level);

test('frame.tip warns where the side push tips the frame only with a brief push added, and fails where it may last', () => {
  // a brief 5 N along y leaves 3413 - 2450 = 963 N·mm of hold: 1.965 N at the top then tips it, under the 3 N it is
  // pushed with, while the loads that last alone take 6.965 N
  const note = 'a belt speeding its carriage up';
  const brief = tipsOf([{ on: 'a', value: 5, brief: true, note }], 3),
    y = way(brief.tips, 'along y');
  assert.deepEqual(levels(brief.tips), ['pass', 'warn'], 'along x it stands, along y it is warned');
  absClose(y.values.tips, (HOLD - 5 * UP) / UP, 0.002, 'the push that tips it while the brief push acts');
  absClose(y.values.lastingTips, HOLD / UP, 0.002, 'the push that tips it under the loads that last');
  assert.deepEqual(y.refs.brief, [{ joint: 'a', value: 5, unit: 'N', note }]);
  assert.match(y.text, /tips only while the brief push on a \(5 N: a belt speeding its carriage up\) acts/);
  assert.match(y.text, /so this is a warning: under the loads that last alone 6\.96 N tips it, 2\.32 times the push/);
  assert.match(y.text, /so 1\.96 N there tips it, lifting z\d\.a and z\d\.a, 0\.65 times the push\./);
  assert.match(y.card, /^tips along y at 1\.96 N under a brief push$/);
  // taking the brief push off the feet's forces gives what a solve without it gives
  const bare = way(tipsOf([], 3).tips, 'along y');
  assert.equal(bare.level, 'pass');
  absClose(y.values.lastingTips, bare.values.tips, 0.001, 'as the frame solved with no push on it');
  // frame.rack says both figures beside its sway
  const said =
    /1\.96 N pushed this way at the top tips it over while a brief push acts, 6\.96 N under the loads that last/;
  assert.match(way(brief.rack, 'along y').text, said);
  absClose(way(brief.rack, 'along y').values.tips, y.values.tips, 0.001, "frame.rack's, while the brief push acts");
  absClose(way(brief.rack, 'along y').values.lastingTips, HOLD / UP, 0.002, "frame.rack's, under the loads that last");
  // along x no brief push turns it, so there is one figure
  assert.equal('lastingTips' in way(brief.rack, 'along x').values, false);
  // the same 5 N with nothing said of how long it lasts is taken to last: it fails, as it did
  const lasts = tipsOf([{ on: 'a', value: 5 }], 3),
    failed = way(lasts.tips, 'along y');
  assert.deepEqual(levels(lasts.tips), ['pass', 'fail']);
  absClose(failed.values.tips, (HOLD - 5 * UP) / UP, 0.002, 'the push that tips it');
  assert.equal(failed.values.lastingTips, undefined);
  assert.equal('lastingTips' in way(lasts.rack, 'along y').values, false);
  assert.equal(failed.refs.brief, undefined);
});

test('frame.tip warns where a brief push tips the frame by itself, and fails where that push may last', () => {
  // 10 N along y turns it over with 4900 N·mm, 1487 more than its weight's 3413: one way it goes over z3.a and z4.a,
  // the other way over z1.a and z2.a
  const { tips: brief, rack } = tipsOf([{ on: 'a', value: 10, brief: true }], 3),
    rocks = brief.filter((x) => x.level === 'warn');
  assert.deepEqual(levels(brief), ['warn', 'warn', 'pass', 'pass']);
  assert.deepEqual(
    rocks.map((x) => [x.refs.on, x.refs.lifts]),
    [
      [
        ['z3.a', 'z4.a'],
        ['z1.a', 'z2.a'],
      ],
      [
        ['z1.a', 'z2.a'],
        ['z3.a', 'z4.a'],
      ],
    ],
  );
  for (const x of rocks) {
    assert.equal(x.values.tips, 0);
    absClose(x.values.beyond, 10 * UP - HOLD, 0.5, 'what the push turns it with beyond its weight');
    absClose(x.values.lastingHold, HOLD, 0.5, 'what holds it down under the loads that last');
    assert.deepEqual(x.refs.brief, [{ joint: 'a', value: 10, unit: 'N', note: null }]);
    assert.match(
      x.text,
      /^while the brief push on a \(10 N\) acts \(as drawn, with the load on a the way that tips it\), the frame tips over/,
    );
    assert.match(x.text, /under the loads that last alone it stands, held down with 3410 N·mm/);
    assert.match(x.card, /under a brief push$/);
  }
  // the side push is then read under the loads that last: 6.965 N tips it, over the 3 N it is pushed with
  const y = way(brief, 'along y');
  absClose(y.values.tips, HOLD / UP, 0.002, 'the push that tips it under the loads that last');
  assert.match(y.text, /its brief pushes left out/);
  // frame.rack: no push is needed while the brief push acts, and 6.965 N under the loads that last
  const sways = way(rack, 'along y');
  assert.equal(sways.values.tips, 0);
  absClose(sways.values.lastingTips, HOLD / UP, 0.002, "frame.rack's, under the loads that last");
  assert.match(sways.text, /it tips over while a brief push acts, with no push at the top; under the loads that last/);
  assert.match(sways.text, /loads that last, 6\.96 N pushed this way there tips it over \(frame\.tip\)$/);
  // the same push taken to last fails, as it did, and no side push is read on a frame that has fallen
  const lasts = tipsOf([{ on: 'a', value: 10 }], 3).tips;
  assert.deepEqual(levels(lasts), ['fail', 'fail']);
  for (const x of lasts)
    absClose(x.values.beyond, 10 * UP - HOLD, 0.5, 'what the push turns it with beyond its weight');
});

test('frame.tip fails on a push that may last whatever brief push comes with it, on the lasting figures', () => {
  // 8 N that may last tips it by itself (3920 against 3413 N·mm): it fails on those 507 N·mm, not on the 997 the
  // brief 1 N would make of them, and says the brief push is left out
  const lasting = tipsOf(
    [
      { on: 'a', value: 8 },
      { on: 'b', value: 1, brief: true },
    ],
    3,
  ).tips;
  assert.deepEqual(levels(lasting), ['fail', 'fail']);
  for (const x of lasting) {
    absClose(x.values.beyond, 8 * UP - HOLD, 0.5, 'beyond its weight under the push that may last');
    assert.match(x.text, /\(as drawn, with the load on a the way that tips it, its brief pushes left out\)/);
  }
  // a brief 12 N across tips it over the other two edges (5880 against 22.75 x 200 = 4550 N·mm): each edge has the
  // level its own loads give it, a fail over the two the 8 N tips it on and a warning over the two the 12 N does
  const both = tipsOf(
    [
      { on: 'a', value: 8 },
      { on: 'across', value: 12, brief: true },
    ],
    3,
  ).tips;
  assert.deepEqual(levels(both), ['fail', 'fail', 'warn', 'warn']);
  for (const x of both.slice(2)) {
    absClose(x.values.beyond, 12 * UP - WEIGHT * 200, 0.5, 'beyond its weight under the brief push across');
    assert.deepEqual(
      x.refs.brief.map((b) => b.joint),
      ['across'],
    );
    // the 8 N that may last tips the frame, so the warning does not say it stands under it: only that it is not tipped
    // over these feet
    assert.doesNotMatch(x.text, /it stands/);
    assert.match(x.text, /under the loads that last alone it does not tip over them, held down with 4550 N·mm/);
  }
});

test('frame.tip leaves a brief push out of the side push over an edge that push tips the frame over in any pose', () => {
  // a brief 8 N along y, on a slide at the top in one pose and 300 mm up in another. At the top it turns the box over
  // with 3920 N·mm against 3413, so it tips it with no push at the top: a warning each way. In the low pose it does
  // not (2400), and 1013 / 490 = 2.067 N at the top would tip it: to warn of that too would say that the push needs
  // help it does not need. The side push of 3 N is read under the loads that last, and stands
  const low = {
    ...pose,
    label: 'low',
    values: { a: 5 },
    axes: { ...pose.axes, a: { O: [0, 150, 300], Z: [0, 1, 0] } },
  };
  const push = [{ on: 'a', value: 8, brief: true }];
  for (const poses of [
    [pose, low],
    [low, pose],
  ]) {
    const { tips } = tipsOf(push, 3, { poses });
    assert.deepEqual(levels(tips), ['warn', 'warn', 'pass', 'pass']);
    for (const x of tips.slice(0, 2)) assert.match(x.refs.case, /^as drawn/);
    absClose(way(tips, 'along y').values.tips, HOLD / UP, 0.002, 'the push that tips it under the loads that last');
  }
  // in the low pose alone, the brief push needs the side push to tip it, and that is the warning
  const alone = tipsOf(push, 3, { poses: [low] }).tips;
  assert.deepEqual(levels(alone), ['pass', 'warn']);
  absClose(way(alone, 'along y').values.tips, (HOLD - 8 * 300) / UP, 0.002, 'the push that tips it in the low pose');
});

test('frame.tip with a brief push added to one that may last: the brief one is warned of, the side push read without it', () => {
  // 4 N that may last leaves it standing (1453 N·mm of hold); a brief 5 N more tips it: a warning naming the brief
  // push alone. A side push of 2 N is under the 2.965 N that tips it on the loads that last; one of 3 N is over it
  const mixed = [
    { on: 'a', value: 4 },
    { on: 'b', value: 5, brief: true },
  ];
  const stands = tipsOf(mixed, 2).tips;
  assert.deepEqual(levels(stands), ['warn', 'warn', 'pass', 'pass']);
  for (const x of stands.slice(0, 2)) {
    absClose(x.values.beyond, 9 * UP - HOLD, 0.5, 'beyond its weight under both pushes');
    absClose(x.values.lastingHold, HOLD - 4 * UP, 0.5, 'its hold under the push that may last');
    assert.deepEqual(
      x.refs.brief.map((b) => b.joint),
      ['b'],
    );
  }
  absClose(way(stands, 'along y').values.tips, (HOLD - 4 * UP) / UP, 0.002, 'the push that tips it, lasting loads');
  const falls = tipsOf(mixed, 3).tips;
  assert.deepEqual(levels(falls), ['warn', 'warn', 'pass', 'fail'], 'the side push fails it on the loads that last');
  absClose(way(falls, 'along y').values.tips, (HOLD - 4 * UP) / UP, 0.002, 'the push that tips it, lasting loads');
});

test('frame.tip names each brief push that tips the frame, and not one that turns it another way', () => {
  // two of 4 N along y tip it together and are both named; one of 1 N across turns it over neither of those edges
  const several = tipsOf(
    [
      { on: 'a', value: 4, brief: true },
      { on: 'b', value: 4, brief: true },
      { on: 'across', value: 1, brief: true },
    ],
    3,
  ).tips.filter((x) => x.level === 'warn');
  assert.equal(several.length, 2);
  for (const x of several) {
    assert.deepEqual(
      x.refs.brief.map((b) => b.joint),
      ['a', 'b'],
    );
    absClose(x.values.beyond, 8 * UP - HOLD, 0.5, 'beyond its weight under the two together');
    assert.match(x.text, /the brief push on a \(4 N\) and the brief push on b \(4 N\) act \(/);
  }
});

test('frame.tip takes each brief push the way that tips the frame: one does not steady it against another', () => {
  // a brief 10 N along y and a brief 12 N on a joint written the other way: every case solved has 2 N in all, and
  // stands. Either may push either way, so they may push together, as two joints written alike do: each edge is warned
  // of once, both pushes named, at 22 N
  const each = tipsOf(
      [
        { on: 'a', value: 10, brief: true },
        { on: 'back', value: 12, brief: true },
      ],
      3,
    ).tips,
    rocks = each.filter((x) => x.level === 'warn');
  assert.deepEqual(levels(each), ['warn', 'warn', 'pass', 'pass']);
  assert.deepEqual(rocks.map((x) => x.refs.on).sort(), [
    ['z1.a', 'z2.a'],
    ['z3.a', 'z4.a'],
  ]);
  for (const x of rocks) {
    assert.deepEqual(
      x.refs.brief.map((b) => [b.joint, b.value]),
      [
        ['a', 10],
        ['back', 12],
      ],
    );
    absClose(x.values.beyond, 22 * UP - HOLD, 0.5, 'beyond its weight under the two together');
    absClose(x.values.lastingHold, HOLD, 0.5, 'what holds it down under the loads that last');
    assert.match(x.text, /\(as drawn, with the loads on a and back each the way that tips it\)/);
  }
  // 3 N on each stand by themselves and together (2940 N·mm). The side push of 3 N tips the box with them, not without
  const pair = tipsOf(
      [
        { on: 'a', value: 3, brief: true },
        { on: 'back', value: 3, brief: true },
      ],
      3,
    ).tips,
    y = way(pair, 'along y');
  assert.deepEqual(levels(pair), ['pass', 'warn']);
  assert.equal(y.refs.brief.length, 2, 'both, each the way that tips it');
  absClose(y.values.tips, (HOLD - 6 * UP) / UP, 0.002, 'the push that tips it while both act');
  absClose(y.values.lastingTips, HOLD / UP, 0.002, 'the push that tips it under the loads that last');
});

// frame.tip and joints' loads in opposite senses (issue #1081). A joint's load may act either way, so which way its axis
// is written says nothing of how the frame is pushed: every way of writing the axes gives the same findings
const written = (signs) => ({
  ...pose,
  axes: Object.fromEntries(['a', 'b'].map((id, i) => [id, { ...alongY, Z: [0, signs[i], 0] }])),
});
// (word for word, and every figure of frame.tip's to a hundredth: the solve's rounding is under that)
const sameSaid = (got, want) => {
  const words = (list) => list.map(({ values, ...x }) => x);
  assert.deepEqual(words(got.tips), words(want.tips), 'as with both axes along +y');
  assert.deepEqual(words(got.rack), words(want.rack), "frame.rack's, as with both axes along +y");
  got.tips.forEach((x, i) => {
    assert.deepEqual(Object.keys(x.values), Object.keys(want.tips[i].values));
    for (const [k, v] of Object.entries(x.values)) absClose(v, want.tips[i].values[k], 0.01, k);
  });
};
const WRITTEN = [
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
];

test("turning a joint's axis round changes nothing frame.tip or frame.rack says", () => {
  // 4 N that may last and a brief 5 N (4410 N·mm against 3413): a warning each way. Both lasting: a failure each way
  for (const [brief, level, beyond] of [
    [{ brief: true }, 'warn', 9 * UP - HOLD],
    [{}, 'fail', 9 * UP - HOLD],
  ]) {
    const loads = [
      { on: 'a', value: 4 },
      { on: 'b', value: 5, ...brief },
    ];
    const each = WRITTEN.map((signs) => tipsOf(loads, 1, { poses: [written(signs)] }));
    for (const got of each) {
      const tipped = got.tips.filter((x) => x.level === level);
      assert.equal(tipped.length, 2, `a ${level} over each of the two edges`);
      for (const x of tipped) absClose(x.values.beyond, beyond, 0.5, 'beyond its weight under both loads');
      sameSaid(got, each[0]);
    }
    for (const x of each[0].tips.slice(0, 2)) assert.deepEqual(x.refs.joints, ['a', 'b']);
  }
  // a lasting 2 N and 3 N stand (2450 N·mm), and a side push of 2 N at the top tips them: 1.965 N does
  const each = WRITTEN.map((signs) =>
    tipsOf(
      [
        { on: 'a', value: 2 },
        { on: 'b', value: 3 },
      ],
      2,
      { poses: [written(signs)] },
    ),
  );
  for (const got of each) {
    assert.deepEqual(levels(got.tips), ['pass', 'fail']);
    absClose(way(got.tips, 'along y').values.tips, (HOLD - 5 * UP) / UP, 0.002, 'the push that tips it');
    absClose(way(got.rack, 'along y').values.tips, (HOLD - 5 * UP) / UP, 0.002, "frame.rack's");
    sameSaid(got, each[0]);
  }
});

test('two poses that turn the frame alike stay a tie whichever way an axis is written, near the balance too', () => {
  // 50 kg shared by the two top rails along x, and two torques about x that may last, in two poses that differ in
  // nothing that turns the frame: the first is named. Close to the balance the figure is a small difference of large
  // moments, so the solve's rounding is a large share of it: it is judged beside the moments, not beside the figure
  const kg = 50,
    hold = HOLD + kg * 9.80665 * 150,
    loads = ['x1', 'x2'].map((on) => ({ kg: kg / 2, beam: on, z: 190 }));
  for (const [share, says] of [
    [0.99, 'pass'],
    [1.0015, 'fail'],
    [1.02, 'fail'],
  ]) {
    const each = WRITTEN.map(([a, b]) => {
      const about = (Z) => ({ O: [200, 150, UP], Z }),
        turned = { a: about([a, 0, 0]), b: about([b, 0, 0]) };
      const poses = ['first', 'second'].map((label, i) => ({
        label,
        values: { q: [i] },
        axes: { ...turned, back: about(i ? [1, 0, 0] : [0, 0, 1]) },
      }));
      const on = (id, k, rail, more) => ({
        on: id,
        unit: 'N m',
        value: (k * share * hold) / 2000,
        mount: { beam: rail, z: 60 },
        ...more,
      });
      const joints = [on('a', 1, 'x1'), on('b', 1, 'y1'), on('back', 3, 'x2', { brief: true })];
      return tipsOf(joints, 1, { poses, loads });
    });
    for (const got of each) {
      const lasting = got.tips.filter((x) => x.refs.brief == null && x.level === says);
      assert.ok(lasting.length > 0, `a ${says} at ${share} of the balance`);
      for (const x of lasting) assert.equal(x.refs.case, 'first');
      sameSaid(got, each[0]);
    }
  }
});

test('frame.tip never turns a weight round: 5 kg over the front feet holds the frame down over the back ones', () => {
  // 5 kg on x1, over the edge z1.a to z2.a: over that edge it adds nothing to the 3413 N·mm, and over the other it adds
  // 49.03 x 300 = 14710. 4 N and 5 N that may last, on joints written opposite ways, tip it over the front alone
  const { tips } = tipsOf(
    [
      { on: 'a', value: 4 },
      { on: 'back', value: 5 },
    ],
    1,
    { loads: box().loads },
  );
  assert.deepEqual(
    tips.map((x) => [x.level, x.refs.on]),
    [['fail', ['z1.a', 'z2.a']]],
  );
  absClose(tips[0].values.beyond, 9 * UP - HOLD, 0.5, 'beyond its weight over the front feet');
  absClose(tips[0].values.weight, WEIGHT + 5 * 9.80665, 0.01, 'its weight and the 5 kg');
});

test('frame.tip takes one motor to give its most torque to one of the hinges it turns, not to each at once', () => {
  // hinges about x through the box: 2 N m tips it (3413 N·mm holds it) only if two of them act. One motor turning both
  // gives 2 N m to one of them, or shares it: it stands. Two motors may each give it: a warning
  const hinge = { O: [200, 150, UP], Z: [1, 0, 0] },
    turned = (m1, m2, z = 1) =>
      tipsOf(
        [
          { on: 'a', value: 2, unit: 'N m', brief: true, motor: m1 },
          { on: 'b', value: 1.9, unit: 'N m', brief: true, motor: m2 },
        ],
        0.5,
        { poses: [{ ...pose, axes: { a: hinge, b: { ...hinge, Z: [z, 0, 0] } } }] },
      ).tips;
  for (const z of [1, -1]) {
    const one = turned('m1', 'm1', z);
    assert.deepEqual(levels(one), ['pass', 'pass'], 'one motor');
    const y = way(one, 'along y');
    absClose(y.values.tips, (HOLD - 2000) / UP, 0.002, 'the push that tips it while the motor turns the first');
    assert.deepEqual(
      y.refs.brief.map((b) => b.joint),
      ['a'],
    );
    const two = turned('m1', 'm2', z).filter((x) => x.level === 'warn');
    assert.equal(two.length, 2, 'two motors');
    for (const x of two) absClose(x.values.beyond, 3900 - HOLD, 0.5, 'beyond its weight under both');
  }
});

test('a failure gives the worst case over each edge, not the first', () => {
  // 12 N that may last, on a slide 300 mm up in the first pose (3600 against 3413 N·mm) and 490 mm up in the second
  const low = { ...pose, label: 'low', values: { a: 5 }, axes: { a: { O: [0, 150, 300], Z: [0, 1, 0] } } };
  for (const poses of [
    [low, pose],
    [pose, low],
  ]) {
    const { tips } = tipsOf([{ on: 'a', value: 12 }], 3, { poses });
    assert.deepEqual(levels(tips), ['fail', 'fail']);
    for (const x of tips) {
      absClose(x.values.beyond, 12 * UP - HOLD, 0.5, 'beyond its weight with the slide at the top');
      assert.equal(x.refs.case, 'as drawn');
    }
  }
});

test('where the loads pull up with more than the frame weighs, frame.tip says what presses on its feet', () => {
  // 30 N up through the middle of a frame of 22.75 N: 7.25 N more than it weighs, 150 mm from the long edges
  const lift = { ...pose, axes: { a: { O: [200, 150, UP], Z: [0, 0, 1] } } };
  for (const [brief, level] of [
    [{}, 'fail'],
    [{ brief: true }, 'warn'],
  ]) {
    const lifted = tipsOf([{ on: 'a', value: 30, ...brief }], 3, { poses: [lift] }).tips.filter(
      (x) => x.level === level,
    );
    assert.equal(lifted.length, 4, 'over every edge');
    for (const x of lifted) {
      assert.doesNotMatch(x.text, /0 N in all/);
      assert.match(x.text, /pull it up with 7\.25 N more than it weighs, so nothing presses on its feet/);
      // (a wider base is no help to a frame lifted off the floor)
      assert.doesNotMatch(x.text, /widen its base/i);
      assert.match(x.text, /push up less hard/);
      assert.equal(x.values.weight, 0);
      absClose(x.values.lift, 30 - WEIGHT, 0.01, 'the pull up beyond its weight');
    }
    const long = lifted.find((x) => x.refs.on.join() === 'z1.a,z2.a');
    absClose(long.values.beyond, (30 - WEIGHT) * 150, 0.5, 'its turn over the long edge');
  }
  // a pull of 10 N leaves 12.75 N on the feet, and is said as before
  const pressed = tipsOf([{ on: 'a', value: 10 }], 3, { poses: [lift] }).tips;
  assert.deepEqual(levels(pressed), ['pass', 'pass']);
  assert.equal('lift' in pressed[0].values, false);
  assert.match(pressed[0].text, /its 12\.8 N holds it down/);
});

test('a brief pull that lifts the frame near one edge of its feet leaves the side push over that edge to the loads that last', () => {
  // a brief 30 N up, 20 mm in from z1.a and z2.a: 7.25 N more than the frame weighs. About that edge the weight still
  // holds more than the pull turns (3413 against 600 N·mm), but the pull lifts the frame and tips it over the other
  // three, which is warned of. So no side push is read with nothing on the feet: 6.965 N tips it as it does with no pull
  const near = { ...pose, axes: { a: { O: [200, 20, UP], Z: [0, 0, 1] } } };
  for (const [load, level] of [
    [3, 'pass'],
    [6, 'pass'],
    [8, 'fail'],
  ]) {
    const { tips } = tipsOf([{ on: 'a', value: 30, brief: true }], load, { poses: [near] }),
      y = way(tips, 'along y');
    const warned = tips.filter((x) => x.level === 'warn').map((x) => x.refs.on.join());
    assert.deepEqual(warned.sort(), ['z1.a,z3.a', 'z2.a,z4.a', 'z3.a,z4.a']);
    assert.equal(y.level, level, `pushed with ${load} N`);
    absClose(y.values.tips, HOLD / UP, 0.002, 'the push that tips it under the loads that last');
    assert.match(y.text, /its 22\.8 N holds it down with 3410 N·mm \(as drawn, its brief pushes left out\)/);
    for (const x of tips.filter((t) => t.refs.direction)) assert.doesNotMatch(x.text, /nothing presses on its feet/);
  }
});

test('a pull up of just what the frame weighs holds it down with 0 N·mm, not with rounding', () => {
  const lift = { ...pose, axes: { a: { O: [200, 150, UP], Z: [0, 0, 1] } } };
  for (const [brief, level] of [
    [{}, 'fail'],
    [{ brief: true }, 'warn'],
  ]) {
    const { tips } = tipsOf([{ on: 'a', value: WEIGHT, ...brief }], 3, { poses: [lift] });
    assert.deepEqual(levels(tips), [level, level]);
    for (const x of tips) {
      assert.match(x.text, /its weight holds it down with 0 N·mm \(nothing presses on its feet\)/);
      assert.equal(x.values.restoring, 0);
      assert.equal(x.values.tips, 0);
    }
  }
});

test('frame.tip fails a frame the loads that last tip, though a brief push steadies it in every case solved', () => {
  // 8 N that may last, and a brief 8 N the other way: every case solved has both, and stands. The 8 N by itself,
  // which is what the frame is under once the brief push is over, still tips it
  const steadied = tipsOf(
    [
      { on: 'a', value: 8 },
      { on: 'back', value: 8, brief: true },
    ],
    1,
  ).tips;
  assert.deepEqual(levels(steadied), ['fail', 'fail']);
  for (const x of steadied) absClose(x.values.beyond, 8 * UP - HOLD, 0.5, 'beyond its weight with the brief push off');
});

test('a stalled motor pushes on its stop and back on its own mount: frame.tip reads that case on its weights', () => {
  // 50 N between y1 and y2, equal and opposite along one line, would tip the box seven times over as a push from
  // outside; inside the frame it turns it over nothing, so the stall's case stands as the bare frame does
  const stall = {
    joint: { id: 'a', dofs: [[0, 10]] },
    motor: 'm1',
    label: 'a at 10, m1 stalled against its stop',
    values: {},
    axes: pose.axes,
    unit: 'N',
    sign: 1,
    value: 50,
    end: 10,
    hold: 0.4,
    mount: { beam: 'y1', z: 140 },
    motorMount: { beam: 'y2', z: 140 },
  };
  const stalled = tipsOf([], 3, { stalls: [stall] }).tips,
    bare = tipsOf([], 3).tips;
  assert.deepEqual(levels(stalled), ['pass', 'pass']);
  for (const name of ['along x', 'along y'])
    absClose(way(stalled, name).values.tips, way(bare, name).values.tips, 0.001, `the push that tips it ${name}`);
});

// ---- Loads on joints in any mix of senses (issue #1094) ----
// A joint's load may act either way, and each figure is given with every such load the way that makes that figure worst.
// Strong is ALU with its furthest fibres, so that a stress is read in it
const STRONG = { ...ALU, section: { ...ALU.section, cy: 10, cz: 10 } },
  EI = ALU.E * ALU.section.Iy;
// a load on a joint `on`, on a beam at z
const jointLoad = (on, held, z, value, more = {}) => ({
  joint: { id: on },
  unit: 'N',
  value,
  mount: { beam: held, z },
  ...more,
});
// one 600 mm beam held fixed at its end a, level, with two slides up and down at its free end, written as `signs` say
const arm = (signs, onJoints, more = {}) => ({
  beams: [{ ...beam('x1', [0, 0, 300], [600, 0, 300]), ...STRONG }],
  supports: [{ beam: 'x1', z: 0, how: 'fixed' }],
  points: [{ beam: 'x1', z: 600, where: 'its end' }],
  poses: [
    {
      label: 'as drawn',
      values: {},
      axes: Object.fromEntries(['a', 'b'].map((id, i) => [id, { O: [600, 0, 300], Z: [0, 0, signs[i]] }])),
    },
  ],
  onJoints,
  ...more,
});
const OWN = 0.3 * 9.80665; // the arm's weight, N
const sagAtEnd = ({ findings }) => byCode(findings, 'frame.deflection').find((x) => x.refs.where === 'its end');

test('two loads that sag and stress a beam only when they act together fail it, whichever way their axes are written', () => {
  // by hand, 100 N each at the end of the arm: 200 L³ / 3 E I and its own weight's w L⁴ / 8 E I; the stress at its root
  // (200 L + W L / 2) c / I. Written opposite ways they cancelled in both cases solved, and only the weight was left
  const loads = [jointLoad('a', 'x1', 600, 100), jointLoad('b', 'x1', 600, 100)],
    sag = (200 * 600 ** 3) / (3 * EI) + (OWN * 600 ** 3) / (8 * EI),
    stress = ((200 * 600 + (OWN * 600) / 2) * 10) / ALU.section.Iy;
  for (const signs of WRITTEN) {
    const got = checkFrame(arm(signs, loads), { limit: 20 }),
      end = sagAtEnd(got),
      [worst] = byCode(got.findings, 'frame.stress');
    assert.equal(end.level, 'fail', end.text);
    absClose(end.values.sag, sag, 0.01, 'its end sags under both');
    assert.deepEqual([end.refs.pose, end.refs.joints], ['as drawn', ['a', 'b']]);
    assert.match(end.text, /worst as drawn, with the loads on a and b each the way that sags it most/);
    assert.equal(worst.level, 'fail', worst.text);
    absClose(worst.values.stress, stress, 0.01, 'its root is stressed under both');
    assert.deepEqual([worst.refs.pose, worst.refs.joints], ['as drawn', ['a', 'b']]);
    assert.match(worst.text, /as drawn, with the loads on a and b each the way that stresses it most/);
  }
});

test('two loads that buckle a post only when both press on it fail it, by itself and as the whole frame', () => {
  // a post 1000 mm tall, fixed at its foot, 2500 N each on two slides at its top. By hand: Euler's load with both ends
  // pinned is π² E I / L² = 4699 N, under the 5000 N of both; with its top free to sway, as the whole frame has it, a
  // quarter of that, so it buckles at 0.235 times them
  const post = (signs, value = 2500) => ({
    ...arm(signs, [jointLoad('a', 'z1', 1000, value), jointLoad('b', 'z1', 1000, value)]),
    beams: [{ ...beam('z1', [0, 0, 0], [0, 0, 1000]), ...STRONG }],
    supports: [{ beam: 'z1', z: 0, how: 'fixed' }],
    points: [],
  });
  const euler = (Math.PI ** 2 * EI) / 1000 ** 2;
  const buckles = (input) => byCode(checkFrame(input).findings, 'frame.buckling');
  for (const signs of WRITTEN) {
    const [alone, whole] = buckles(post(signs));
    assert.deepEqual([alone.level, whole.level], ['fail', 'fail'], `${alone.text}\n${whole.text}`);
    absClose(alone.values.compression, 5000 + 0.25 * 9.80665, 0.01, 'both press on it, and half its own weight');
    assert.deepEqual(alone.refs.joints, ['a', 'b']);
    absClose(whole.values.factor, euler / 4 / 5000, 0.002, 'the whole frame, its top free');
    assert.deepEqual(whole.refs.joints, ['a', 'b']);
    assert.match(
      whole.text,
      /its load as drawn, with the loads on a and b each the way that buckles it soonest, z1 moving/,
    );
  }
  // one load alone, written pulling: the frame was judged only with the load as its axis is written
  const one = { ...post([1, 1], 5000) };
  one.onJoints = [one.onJoints[0]];
  assert.equal(buckles(one).at(-1).level, 'fail');
});

test('two poses of one label are each judged, whichever is worse', () => {
  // 300 N up or down on a slide 50 mm from the wall, and at the arm's end: there 300 L³ / 3 E I and its own weight's sag
  const at = (x, label) => ({ label, values: { a: [x] }, axes: { a: { O: [x, 0, 300], Z: [0, 0, 1] } } }),
    along = { id: 'a', slides: true, a: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] },
    sag = (300 * 600 ** 3) / (3 * EI) + (OWN * 600 ** 3) / (8 * EI);
  for (const [first, second] of [
    [50, 600],
    [600, 50],
  ]) {
    const input = arm([1, 1], [{ ...jointLoad('a', 'x1', 0, 300), mount: { beam: 'x1', joint: along } }]);
    input.poses = [at(first, 'drawn'), at(second, 'drawn')];
    const got = checkFrame(input, { limit: 20 }),
      end = sagAtEnd(got),
      [stress] = byCode(got.findings, 'frame.stress');
    absClose(end.values.sag, sag, 0.01, `the slide at ${first} and then ${second} mm`);
    assert.deepEqual([end.level, stress.level], ['fail', 'fail'], `${end.text}\n${stress.text}`);
  }
});

test('a load that lasts and a brief one of the other sense: the sag has both, the sag after creep the one that lasts', () => {
  // printed at half its modulus after creep: under the 40 N that lasts, twice its first sag; the brief 30 N creeps nothing
  const loads = [jointLoad('a', 'x1', 600, 40), jointLoad('b', 'x1', 600, 30, { brief: true })],
    tip = (P) => (P * 600 ** 3) / (3 * EI) + (OWN * 600 ** 3) / (8 * EI);
  for (const signs of WRITTEN) {
    const input = arm(signs, loads);
    input.beams[0].creep = 0.5;
    const end = sagAtEnd(checkFrame(input, { limit: 50 }));
    absClose(end.values.sag, tip(70), 0.01, 'under both');
    absClose(end.values.creep, 2 * tip(40), 0.01, 'after creep under the one that lasts');
    assert.match(
      end.text,
      /after creep \(estimate\): [\d.]+ mm, worst as drawn, with the load on a the way that sags it most/,
    );
  }
});

test('one motor turning two hinges sags the beam by the larger of its two torques, not by both', () => {
  // 10 N·m and 8 N·m about y at the end: T L² / 2 E I each. One motor gives its most torque to one of them; two may give both
  const turn = (T) => (T * 1000 * 600 ** 2) / (2 * EI) + (OWN * 600 ** 3) / (8 * EI);
  const about = (signs, m2) => {
    const input = arm(signs, [
      jointLoad('a', 'x1', 600, 10, { unit: 'N m', brief: true, motor: 'm1' }),
      jointLoad('b', 'x1', 600, 8, { unit: 'N m', brief: true, motor: m2 }),
    ]);
    for (const [i, id] of ['a', 'b'].entries()) input.poses[0].axes[id].Z = [0, signs[i], 0];
    return sagAtEnd(checkFrame(input));
  };
  for (const signs of WRITTEN) {
    const one = about(signs, 'm1');
    absClose(one.values.sag, turn(10), 0.01, 'one motor');
    assert.deepEqual(one.refs.joints, ['a']);
    absClose(about(signs, 'm2').values.sag, turn(18), 0.01, 'two motors');
  }
});

test("turning a joint's axis round changes no figure and no word of the frame check", () => {
  // the box, a brief push, a lasting one and one across it, the box's beams with a stress to read: every finding is the
  // same, to the last digit, however the three axes are written
  const said = [
    [1, 1, 1],
    [1, -1, 1],
    [-1, 1, -1],
    [-1, -1, 1],
  ].map((signs) => {
    const onto = (axis, k) => ({ ...axis, Z: axis.Z.map((c) => c * k) });
    const input = pushed(
      [
        { on: 'a', value: 30 },
        { on: 'b', value: 20, brief: true },
        { on: 'across', value: 25 },
      ],
      {
        points: [{ beam: 'x1', z: 100 }],
        guides: [{ id: 'g', beam: 'x2', from: 40, length: 200 }],
        poses: [
          {
            ...pose,
            axes: {
              a: onto(alongY, signs[0]),
              b: onto({ O: [0, 150, UP], Z: [0.6, 0, 0.8] }, signs[1]),
              across: onto(pose.axes.across, signs[2]),
            },
          },
        ],
      },
    );
    input.beams = input.beams.map((b) => ({ ...b, ...STRONG }));
    return checkFrame(input, { limit: 0.001 }).findings;
  });
  for (const code of ['frame.deflection', 'frame.stress', 'frame.buckling', 'frame.tip', 'frame.rack'])
    assert.ok(byCode(said[0], code).length, code);
  for (const got of said.slice(1)) assert.deepEqual(got, said[0]);
});

// A frame of two posts and a rail with 1 to 6 loads on its joints, all from a seed: places, ways, sizes, some brief,
// some of one motor
function seeded(seed) {
  let s = seed * 7919;
  const rnd = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647,
    u = (a, b) => a + (b - a) * rnd();
  for (let i = 0; i < 5; i++) rnd();
  const W = u(250, 600),
    H = u(300, 700),
    lean = u(-60, 60),
    at = Math.hypot(H, lean),
    spring = () => ({ bending: 10 ** u(6, 8), twist: 10 ** u(5, 7) });
  const beams = [
    { ...beam('z1', [0, 0, 0], [lean, 0, H]), ...STRONG },
    { ...beam('z2', [W, 0, 0], [W + lean, 0, H]), ...STRONG },
    { ...beam('x1', [lean + 10, 0, H], [W + lean - 10, 0, H]), ...STRONG },
  ];
  const joins = ['a', 'b'].map((end, i) => ({ beams: ['x1', `z${i + 1}`], end, at, stiffness: spring() }));
  const lengths = { z1: at, z2: at, x1: W - 20 },
    axes = {};
  const onJoints = Array.from({ length: 1 + (seed % 6) }, (_, j) => {
    const along = [u(-1, 1), u(-1, 1), u(-1, 1)],
      on = ['x1', 'z1', 'z2'][Math.floor(u(0, 3))],
      turns = rnd() < 0.4;
    axes[`j${j}`] = { O: [u(0, W), u(-100, 100), u(0, H)], Z: along.map((c) => c / Math.hypot(...along)) };
    return jointLoad(`j${j}`, on, u(0, lengths[on]), turns ? u(1, 25) : u(10, 300), {
      ...(turns ? { unit: 'N m' } : {}),
      ...(rnd() < 0.3 ? { brief: true } : {}),
      ...(rnd() < 0.3 ? { motor: 'm1' } : {}),
    });
  });
  return {
    beams,
    joins,
    onJoints,
    poses: [{ label: 'as drawn', values: {}, axes }],
    supports: ['z1', 'z2'].map((b) => ({ beam: b, z: 0, how: 'fixed' })),
    loads: [{ kg: u(1, 20), beam: 'x1', z: u(0.2, 0.8) * lengths.x1, where: 'a mass' }],
    guides: [{ id: 'g', beam: 'x1', from: 0.1 * lengths.x1, length: 0.7 * lengths.x1 }],
  };
}

// 1 over the frame's first buckling factor under these loads: 0 where they squeeze nothing, Infinity where it tips over
function closenessOf(solver, loads) {
  try {
    const { tipped, factors } = solver.buckling({ loads, count: 1 });
    return tipped ? Infinity : 1 / factors[0];
  } catch (e) {
    if (e.code !== 'fea.frame.compression') throw e;
    return 0;
  }
}

// The worst of each figure over every mix of the joints' loads, each mix solved by itself: what the check sums from one
// solve a load is held against. Along a beam each solve is read at 101 places an element
function everyMixSolved(input) {
  const fm = structuralModel(input),
    solvers = [solveFrame(fm.model), solveFrame(fm.rigid)],
    fine = solveFrame(subdivide(fm.model, 4)),
    each = fm.jointPushes({ values: {}, push: 1 }),
    weights = fm.nodeLoads({}, null, 0),
    motors = Map.groupBy(each, (x) => x.on.motor ?? x.on);
  let mixes = [[]];
  for (const loads of motors.values())
    mixes = mixes.flatMap((m) =>
      loads.flatMap(({ load }) =>
        [1, -1].map((k) => [
          ...m,
          { ...load, force: load.force.map((c) => c * k), moment: load.moment.map((c) => c * k) },
        ]),
      ),
    );
  const worst = { mass: -Infinity, guide: -Infinity, moment: 0, stress: {}, squeeze: {}, feet: {}, closeness: 0 },
    larger = (o, k, v) => (o[k] = Math.max(o[k] ?? -Infinity, v));
  const x1 = fm.beams.get('x1'),
    { from, length } = input.guides[0],
    massAt = fm.nodeAt(x1, input.loads[0].z);
  for (const mix of mixes) {
    const loads = [...weights, ...mix],
      solves = solvers.map((s) => s.statics({ loads, samples: 101 })),
      [spring] = solves;
    larger(worst, 'mass', -spring.displacements[massAt][2]);
    for (const e of spring.elements.filter((q) => q.of === 'x1')) {
      const start = fm.nodes[fm.model.elements.find((q) => q.id === e.id).a][0] - x1.A[0];
      e.along.x.forEach((x, i) => {
        if (start + x >= from - 1e-6 && start + x <= from + length + 1e-6) larger(worst, 'guide', -e.along.d[i][2]);
      });
    }
    for (const r of solves) {
      for (const e of r.elements.filter((q) => q.stress)) {
        larger(worst.stress, e.of, e.stress.peak);
        larger(worst.squeeze, e.of, -e.axial);
      }
      for (const [end, i] of [
        ['a', 0],
        ['b', -1],
      ]) {
        const six = r.elements.filter((q) => q.of === 'x1').at(i).ends[end];
        larger(worst, 'moment', Math.hypot(six[4], six[5]));
      }
    }
    for (const [n, six] of Object.entries(spring.reactions)) larger(worst.feet, n, six[2]);
    larger(worst, 'closeness', closenessOf(fine, loads));
  }
  return { worst, mixes: mixes.length };
}

test('on seeded frames of 1 to 6 joints every figure is the worst of all mixes of their loads, each mix solved by itself', () => {
  let most = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const input = seeded(seed),
      { worst, mixes } = everyMixSolved(input),
      { findings, results } = checkFrame(input, { limit: 1e-6 });
    most = Math.max(most, mixes);
    const sagOf = (where) => byCode(findings, 'frame.deflection').find((x) => x.refs.where === where).values.sag,
      stress = byCode(findings, 'frame.stress'),
      buckling = byCode(findings, 'frame.buckling');
    // never less than any mix gives, and no more than the worst of them but for the places between the 101 read
    const same = (got, want, what) => {
      const rounding = 0.00051 + 1e-6 * Math.abs(want);
      assert.ok(got >= want - rounding, `seed ${seed}: ${what} ${got}, and a mix gives ${want}`);
      assert.ok(got <= want * 1.0005 + rounding, `seed ${seed}: ${what} ${got}, and the worst mix gives ${want}`);
    };
    same(sagOf('a mass'), worst.mass, 'the sag at the mass');
    same(sagOf('g'), worst.guide, 'the sag under the guide');
    same(
      Math.max(...stress.map((x) => x.values.stress ?? 0)),
      Math.max(...Object.values(worst.stress)),
      'the largest stress',
    );
    for (const x of stress.filter((q) => q.refs.pose)) same(x.values.stress, worst.stress[x.refs.beam], x.refs.beam);
    same(Math.max(...stress.map((x) => x.values.moment ?? 0)), worst.moment, 'the moment at a join');
    for (const x of buckling.filter((q) => q.values.compression))
      same(x.values.compression, worst.squeeze[x.refs.beam], `the push along ${x.refs.beam}`);
    for (const [node, N] of Object.entries(worst.feet))
      same(worstOf(results[0], (res) => res.reactions[node][2]).value, N, `the load on ${node}`);
    // (a factor is smaller where it is worse)
    const { factor } = buckling.at(-1).values;
    absClose(factor, 1 / worst.closeness, 0.00051 + 1e-6 / worst.closeness, `seed ${seed}: the buckling factor`);
  }
  assert.equal(most, 64, 'six loads that act apart are among them');
});

// two posts hung from pinned supports, a rail between their feet with 20 kg on it, and this many slides along the rail,
// each pushing up or down it aslant. One pushing up with no weight on the frame tips it over
const hung = (count) => {
  const [W, H] = [400, 400],
    ids = Array.from({ length: count }, (_, i) => i);
  return {
    beams: [
      { ...beam('z1', [0, 0, 0], [0, 0, H]), ...STRONG },
      { ...beam('z2', [W, 0, 0], [W, 0, H]), ...STRONG },
      { ...beam('x1', [10, 0, 10], [W - 10, 0, 10]), ...STRONG },
    ],
    joins: ['a', 'b'].map((end, i) => ({
      beams: ['x1', `z${i + 1}`],
      end,
      at: 10,
      stiffness: { bending: 1e7, twist: 1e6 },
    })),
    supports: ['z1', 'z2'].map((b) => ({ beam: b, z: H, how: 'pinned' })),
    loads: [{ kg: 20, beam: 'x1', z: 190, where: 'a mass' }],
    guides: [{ id: 'g', beam: 'x1', from: 40, length: 300 }],
    onJoints: ids.map((i) => jointLoad(`j${i}`, 'x1', 50 + 40 * i, 10 + i)),
    poses: [
      {
        label: 'as drawn',
        values: {},
        axes: Object.fromEntries(ids.map((i) => [`j${i}`, { O: [60 + 40 * i, 0, 10], Z: [0.8, 0, 0.6] }])),
      },
    ],
  };
};

test('a hung frame, which each load by itself tips over, has the worst buckling of every mix, or is said not to be bounded', () => {
  const whole = (input) => byCode(checkFrame(input).findings, 'frame.buckling').at(-1);
  // seven loads: every mix is solved, and its factor is far from 1, so it passes with nothing left to say of others
  const seven = whole(hung(7)),
    { worst, mixes } = everyMixSolved(hung(7));
  assert.equal(mixes, 128);
  absClose(seven.values.factor, 1 / worst.closeness, 0.00051 + 1e-6 / worst.closeness, 'the worst of them');
  assert.deepEqual([seven.level, seven.values.least], ['pass', undefined], seven.text);
  assert.match(seven.text, /far from it/);
  // nine loads are 512 mixes: the worst found is given, for information, as nothing bounds the rest
  const nine = whole(hung(9));
  assert.deepEqual([nine.level, 'least' in nine.values, nine.card ?? null], ['info', false, null], nine.text);
  assert.match(nine.text, /far from it .*the worst found, and the others could not be bounded/);
  assert.doesNotMatch(nine.text, /too near it|than 0 times/);
});

test('the search for the mix that buckles a frame soonest gives the worst of them all, or a bound no mix passes', async () => {
  const { worstMix, everyMix } = await import('../check-senses.mjs');
  // a frame's closeness to buckling is the largest, over its shapes, of a sum over its loads: here over 5 made-up shapes
  let s = 5;
  const rnd = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647 - 0.5;
  for (let n = 0; n < 40; n++) {
    const count = 4 + (n % 5),
      shapes = Array.from({ length: 5 }, () => ({ base: rnd(), loads: Array.from({ length: count }, rnd) })),
      groups =
        n % 3
          ? Array.from({ length: count }, (_, i) => [i])
          : [[0, 1], ...Array.from({ length: count - 2 }, (_, i) => [i + 2])];
    const close = (mix, weights = 1) =>
        Math.max(0, ...shapes.map((v) => mix.reduce((t, { i, k }) => t + k * v.loads[i], weights * v.base))),
      search = (most) =>
        worstMix(
          groups,
          (mix) => ({ closeness: close(mix) }),
          (i, k) => close([{ i, k }], 0),
          most,
        );
    const worst = Math.max(...everyMix(groups).map((mix) => close(mix))),
      found = search();
    absClose(found.closeness, worst, 1e-12, `${count} loads`);
    absClose(close(found.mix), worst, 1e-12, 'and that is what the mix it names gives');
    assert.equal(found.bound, found.closeness);
    // with too few solves to rule every other mix out, what it found is a real mix and the bound holds
    const short = search(2 * count + 3);
    assert.equal(close(short.mix), short.closeness);
    assert.ok(short.closeness <= worst + 1e-12 && short.bound >= worst - 1e-12, `${short.bound} against ${worst}`);
    // a load that alone tips the frame over bounds nothing: every mix is solved, however few solves the search may take
    const alone = (i) => (i ? close([{ i, k: 1 }], 0) : Infinity),
      every = worstMix(groups, (mix) => ({ closeness: close(mix) }), alone, 2 * count + 3);
    absClose(every.closeness, worst, 1e-12, `${count} loads, one of them bounding nothing`);
    assert.equal(every.bound, every.closeness);
  }
});

test("the cases a design is sized in have every mix of the joints' loads, one of a motor's at a time", () => {
  const cases = (onJoints) => structuralModel(arm([1, 1], onJoints)).mixes.map((c) => c.label),
    [a, b] = [jointLoad('a', 'x1', 600, 100), jointLoad('b', 'x1', 600, 50)];
  assert.deepEqual(cases([a]), ['as drawn, joint loads +', 'as drawn, joint loads -']);
  assert.deepEqual(cases([a, b]), [
    'as drawn, joint loads +',
    'as drawn, joint loads a +, b -',
    'as drawn, joint loads a -, b +',
    'as drawn, joint loads -',
  ]);
  assert.deepEqual(cases([a, b].map((x) => ({ ...x, motor: 'm1' }))), [
    'as drawn, joint loads a +',
    'as drawn, joint loads b +',
    'as drawn, joint loads a -',
    'as drawn, joint loads b -',
  ]);
  // past 256 mixes a pose keeps its two cases; and what a case puts on the frame is its own mix
  const nine = Array.from({ length: 9 }, () => a);
  assert.equal(cases(nine).length, 2);
  assert.match(structuralModel(arm([1, 1], nine)).mixesLeftOut, /too many loads to try every mix/);
  assert.equal(cases(nine.slice(1)).length, 256);
  assert.equal(structuralModel(arm([1, 1], nine.slice(1))).mixesLeftOut, '');
  const fm = structuralModel(arm([1, 1], [a, b])),
    up = (c) => fm.nodeLoads(c.values, null, c.push).reduce((t, l) => t + l.force[2], 0);
  assert.deepEqual(fm.mixes.map(up), [150, 50, -50, -150]);
});

test("every mix of the joints' loads is a sum of a few parts: each pose's weights, and each load once", () => {
  const eight = Array.from({ length: 8 }, (_, i) => jointLoad('ab'[i % 2], 'x1', 600, 10 * (i + 1))),
    fm = structuralModel(arm([1, 1], eight)),
    { parts, sums } = fm.summed(fm.mixes);
  assert.deepEqual([sums.length, Object.keys(parts).length], [256, 9]);
  // each sum puts on the frame what its case does, node by node
  const total = (loads) => {
    const at = {};
    for (const l of loads)
      for (const key of ['force', 'moment'])
        (l[key] ?? []).forEach((v, k) => {
          const id = `${l.node} ${key} ${k}`;
          at[id] = (at[id] ?? 0) + v;
        });
    return at;
  };
  fm.mixes.forEach((c, i) => {
    const want = total(fm.nodeLoads(c.values, null, c.push)),
      got = total(
        Object.entries(sums[i]).flatMap(([p, by]) =>
          parts[p].loads.map((l) => ({
            node: l.node,
            ...(l.force ? { force: l.force.map((v) => v * by) } : {}),
            ...(l.moment ? { moment: l.moment.map((v) => v * by) } : {}),
          })),
        ),
      );
    for (const id of new Set([...Object.keys(want), ...Object.keys(got)]))
      absClose(got[id] ?? 0, want[id] ?? 0, 1e-9, `${c.label}: ${id}`);
  });
});

test('a panel laid on two rails that make no bay sags and buckles the frame as its weight put on them by hand', () => {
  // The box with its two top side rails left out: x1 and x2 stand apart, and a 40 kg panel lies on them, 20 kg along
  // each. By hand: the same frame with each rail's 20 kg as 38 loads, each on the middle of its own 10 mm
  const { beams, joins } = box(),
    apart = (x) => x !== 'y1' && x !== 'y2',
    frame = {
      beams: beams.filter((b) => apart(b.id)),
      joins: joins.filter((j) => apart(j.beams[0])),
      supports: ['z1', 'z2', 'z3', 'z4'].map((id) => ({ beam: id, z: 0, how: 'pinned' })),
      points: ['x1', 'x2'].map((id) => ({ beam: id, z: 190, where: `the middle of ${id}` })),
    },
    lid = { id: 'lid', bay: ['x1', 'y2', 'x2', 'y1'], sheet: 'acrylic', thickness: 3, clips: 0, kg: 40 },
    byHand = ['x1', 'x2'].flatMap((id) =>
      Array.from({ length: 38 }, (_, i) => ({ kg: 20 / 38, beam: id, z: 10 * i + 5 })),
    ),
    laid = checkFrame({ ...frame, panels: [lid] }),
    hand = checkFrame({ ...frame, loads: byHand }),
    bare = checkFrame(frame);
  assert.deepEqual(
    laid.model.laid.map((p) => [p.id, p.beams]),
    [['lid', ['x1', 'x2']]],
  );
  const sagOf = ({ results, model }, id) => -results[0].spring.displacements[model.nodeAt(model.beams.get(id), 190)][2];
  for (const id of ['x1', 'x2']) {
    relClose(sagOf(laid, id), sagOf(hand, id), 1e-3, `the sag of ${id}`);
    assert.ok(sagOf(laid, id) > 20 * sagOf(bare, id), `${id} carries the panel`);
  }
  // the whole frame's own factor (frame.buckling's second finding): found, and that of the loads by hand
  const factorOf = ({ findings }) =>
    byCode(findings, 'frame.buckling').find((x) => x.values?.factor !== undefined)?.values.factor;
  assert.ok(
    factorOf(laid) > 0,
    byCode(laid.findings, 'frame.buckling')
      .map((x) => x.text)
      .join('\n'),
  );
  relClose(factorOf(laid), factorOf(hand), 1e-3, "the frame's buckling factor");
  assert.ok(factorOf(laid) < factorOf(bare) / 10, 'the panel is in it');
});

test('a frame held to a sway it cannot meet is warned for racking, with the change that would stiffen it', () => {
  const { findings } = checkFrame(box(), { rack: { load: 50, limit: 0.001 } });
  const rack = byCode(findings, 'frame.rack');
  assert.equal(rack.length, 2, 'racked each way across');
  for (const x of rack) {
    assert.equal(x.level, 'warn');
    assert.match(x.card, /^racks along [xy]: /);
    assert.ok(x.values.sway > x.values.limit);
    assert.equal(x.values.load, 50);
    assert.equal(x.refs.limit, "the assembly's frame.rack.limit");
    assert.match(x.text, /times over/);
    assert.ok(
      x.values.options.some((o) => o.kind === 'brace' && o.gain > 1),
      'a brace in a bay stiffens it',
    );
  }
});

test('a load beyond the frame fails its sag, and a sag limit given holds every load to it', () => {
  const input = box();
  input.loads[0].kg = 400;
  const { findings } = checkFrame(input, { limit: 0.05 });
  const sag = byCode(findings, 'frame.deflection').find((x) => x.refs.where === 'the middle of x1');
  assert.equal(sag.level, 'fail');
  assert.equal(sag.values.limit, 0.05);
  assert.match(sag.card, /^the middle of x1: sags /);
});

test('a frame that is no frame is refused by name', () => {
  const frame = box();
  assert.throws(() => structuralModel(null), /^Error: frame: structuralModel takes the frame as \{ beams, joins/);
  assert.throws(
    () => structuralModel({ ...frame, beams: [{ ...frame.beams[0], section: undefined }] }),
    /^Error: frame: beam z1 has no section/,
  );
  assert.throws(
    () => structuralModel({ ...frame, beams: [{ ...frame.beams[0], to: frame.beams[0].from }] }),
    /^Error: frame: beam z1's from and to are its two ends/,
  );
  assert.throws(
    () => structuralModel({ ...frame, supports: [{ beam: 'q9', z: 0, how: 'pinned' }] }),
    /^Error: frame\.supports: "support 1" is on a beam of the frame/,
  );
  assert.throws(
    () => structuralModel({ ...frame, supports: [{ beam: 'z1', z: 0, how: 'glued' }] }),
    /is held pinned \(from moving\), fixed \(from turning too\) or resting/,
  );
  assert.throws(
    () => structuralModel({ ...frame, loads: [{ kg: 1, beam: 'q9', z: 10 }] }),
    /^Error: frame: load 1 is on a beam of the frame/,
  );
  assert.throws(() => structuralModel({ ...frame, loads: [{ kg: -1, beam: 'x1', z: 10 }] }), /load 1's kg is its mass/);
  assert.throws(
    () => structuralModel({ ...frame, joins: [{ ...frame.joins[0], stiffness: { bending: 'stiff' } }] }),
    /^Error: frame: join 1's stiffness is its spring/,
  );
  // each a refusal as every refusal of the package is (README, Refusal codes): code frames.input, with the field
  assert.throws(() => structuralModel(null), { code: 'frames.input', field: 'input' });
  assert.throws(() => structuralModel({ ...frame, loads: [{ kg: 1, beam: 'q9', z: 10 }] }), {
    code: 'frames.input',
    field: 'loads',
  });
  // a join to a beam the input has not is refused, not left out unsaid (a misspelt name would free a corner)
  assert.throws(() => structuralModel({ ...frame, joins: [{ ...frame.joins[0], beams: ['x1', 'z9'] }] }), {
    code: 'frames.input',
    field: 'joins',
    message: /^frame: join 1 is between two beams of the frame, and "z9" is none/,
  });
  // a join's place is on its beam: one past b's end would lengthen b in the solve
  assert.throws(() => structuralModel({ ...frame, joins: [{ ...frame.joins[0], at: 900 }] }), {
    code: 'frames.input',
    field: 'joins',
    message: /^frame: join 1 puts x1's end on z1 at 900 mm from its end a, which is off z1/,
  });
  // a guide's travel is above 0 long: a travel of -5 mm was said to sag -Infinity mm and pass
  assert.throws(() => structuralModel({ ...frame, guides: [{ id: 'g', beam: 'x1', from: 0, length: -5 }] }), {
    code: 'frames.input',
    field: 'guides',
    message: /^frame: guide g is .*its length above 0 \(got from 0, length -5/,
  });
  // checkFrame's figures are above 0: a limit of -1 failed every beam, and a push that is no number was said as a
  // racking not found
  for (const [options, field] of [
    [{ limit: -1 }, 'limit'],
    [{ accuracy: 0 }, 'accuracy'],
    [{ rack: { load: 'x' } }, 'rack.load'],
    [{ rack: { limit: 0 } }, 'rack.limit'],
    [{ rack: 5 }, 'rack'],
  ])
    assert.throws(() => checkFrame(frame, options), { code: 'frames.input', field }, JSON.stringify(options));
  // a join to a beam left out (no modulus) is left out with it
  const loose = structuralModel({
    ...frame,
    beams: frame.beams.map((b) => (b.id === 'x2' ? { ...b, E: undefined } : b)),
  });
  assert.ok(loose.missing.includes('x2') && loose.joins.every((x) => x.A.id !== 'x2' && x.B.id !== 'x2'));
  // a beam with no modulus is left out by name, not solved
  const soft = structuralModel({ beams: [{ ...frame.beams[0], E: undefined }] });
  assert.deepEqual([soft.empty, soft.missing], [true, ['z1']]);
});

// Every module @rulecad/frames/check imports, and every module those import, down to the packages outside the kit
test('@rulecad/frames/check imports no Node built-in module, all the way down', () => {
  const seen = new Set(),
    bad = [],
    todo = [fileURLToPath(new URL('../check.mjs', import.meta.url))];
  const builtins = new Set(builtinModules);
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const src = fs.readFileSync(file, 'utf8');
    // (import ... from, export ... from, a bare import 'x' and import('x'))
    const specs = src.matchAll(
      /(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g,
    );
    for (const [, from, bare] of specs) {
      const spec = from ?? bare;
      if (spec.startsWith('node:') || builtins.has(spec.split('/')[0])) bad.push(`${file}: ${spec}`);
      else if (spec.endsWith('.json')) continue;
      else if (spec.startsWith('.') || spec.startsWith('@rulecad/')) todo.push(createRequire(file).resolve(spec));
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(seen.size > 5, `${seen.size} modules walked`);
});
