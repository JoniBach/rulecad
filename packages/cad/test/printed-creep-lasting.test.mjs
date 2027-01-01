// A printed beam's sag after creep is worked out under the loads that last (issue #646). Creep takes months: a belt's
// push or a motor's reaction while it accelerates lasts a moment, yet the sag after creep was worked out under those too,
// so a beam failed on a push that creeps nothing. A load a person says on a joint gives no time, so it is taken to last.
// And the whole frame's buckling with a beam printed is judged for every beam, also one that only steadies others (#1171).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { byCode, relClose } from '../../../test/assert.mjs';
import { buckling } from '@rulecad/fea/frame';
import { solvable } from '../lib/frameprint.mjs';
import { workspace, write, runNode, BIN } from './helpers.mjs';

const LIB = pathToFileURL(path.join(path.dirname(BIN), '../lib/assembly.mjs')).href;

// The findings of these assemblies of one workspace, by name, read by the library in one process
function probed(ws, assemblies) {
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  for (const [n, x] of Object.entries(assemblies)) write(ws, `projects/frame/assemblies/${n}.json`, x);
  const out = runNode(
    'the frames read by the library',
    [
      '--input-type=module',
      '-e',
      `const { buildAssembly, checkAssembly } = await import(${JSON.stringify(LIB)});
      const out = {};
      for (const n of ${JSON.stringify(Object.keys(assemblies))})
        out[n] = checkAssembly(await buildAssembly('frame/' + n)).filter((f) => /^(frame|beam)[.]/.test(f.code));
      console.log(JSON.stringify(out));`,
    ],
    { cwd: ws, env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
  );
  return JSON.parse(out);
}

// A 2020 beam 300 mm long fixed at its end a, a stub on a hinge at its free end turning about its side (world y), and a
// NEMA 17 there. Where the motor drives the hinge its torque is held at the beam's end while the stub speeds up
const arm = ({ printed, drives = false, loads = [], frame = {} }) => ({
  title: 'Arm',
  kind: 'fit',
  items: [
    {
      id: 'x1',
      beam: printed ? { profile: '2020-printed', printed: true } : { profile: '2020-misumi-hfs5' },
      from: [0, 0, 300],
      to: [300, 0, 300],
    },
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
  frame: { supports: { 'x1.a': 'fixed' }, points: ['x1.top@300'], ...frame },
});

test("a printed beam's sag after creep leaves out a motor's brief push and keeps a load said on a joint", () => {
  const { ws, done } = workspace();
  try {
    const r = probed(ws, {
      still: arm({ printed: true }),
      driven: arm({ printed: true, drives: true }),
      said: arm({ printed: true, loads: [{ joint: 'hinge', torque: 0.5 }] }),
    });
    const tip = (n) => byCode(r[n], 'frame.deflection').find((x) => x.refs.where === 'x1.top@300');
    const still = tip('still'),
      driven = tip('driven'),
      said = tip('said');
    // the motor's torque sags the tip further at once, and its sag after creep is the still arm's: weights alone
    assert.ok(driven.values.sag > still.values.sag * 1.2, `${driven.values.sag} against ${still.values.sag} mm`);
    relClose(driven.values.creep, still.values.creep, 0.001, 'the sag after creep, on the weights alone');
    // the solve says which loads are brief
    assert.deepEqual(
      byCode(r.driven, 'frame.solve')[0].refs.onJoints.map((x) => x.brief),
      [true],
    );
    // a load a person says on the joint may be held: it creeps, the whole sag over the modulus's share of 0.5
    relClose(said.values.creep, said.values.sag / 0.5, 0.01, 'the sag after creep under the load said');
    assert.equal(byCode(r.said, 'frame.solve')[0].refs.onJoints[0].brief, undefined);
  } finally {
    done();
  }
});

test('beams tried printed: one that holds its weight after creep is not failed on a motor push that lasts a moment', () => {
  const { ws, done } = workspace();
  try {
    const tried = (drives, limit) => arm({ printed: false, drives, frame: { printed: 'petg', limit } });
    const of = (r) => byCode(r, 'beam.printable').find((x) => x.refs.beam === 'x1');
    // the sags of the printed beam at once and after creep, read with no limit to speak of
    const free = probed(ws, { still: tried(false, 100), driven: tried(true, 100) }),
      still = of(free.still).values,
      driven = of(free.driven).values;
    relClose(driven.creepSag, still.creepSag, 0.001, 'the sag after creep, on the weights alone');
    // a limit between the push's sag at once and that sag doubled by creep, and over the weights' after creep
    const limit = Math.max(driven.sag, still.creepSag) * 1.05;
    assert.ok(limit < driven.sag * 2, `the push crept would break ${limit} mm`);
    const held = of(probed(ws, { held: tried(true, limit) }).held);
    assert.ok(held.values.margins.creepSag >= 1, held.text);
    assert.ok(held.values.margins.deflection >= 1, held.text);
  } finally {
    done();
  }
});

// Two slides (or those of these names) at the arm's free end, each up and down, written up and down by turns or all up
// (`way`). A load on a joint may act either way (issue #1094), so what each check says is the same for both
const slides = (way, { force, printed = false, frame = {}, names = ['p', 'q'] }) => ({
  title: 'Slides',
  kind: 'fit',
  items: [
    {
      id: 'x1',
      beam: printed ? { profile: '2020-printed', printed: true } : { profile: '2020-misumi-hfs5' },
      from: [0, 0, 300],
      to: [300, 0, 300],
    },
    ...names.map((id) => ({ id, beam: { profile: '2020-misumi-hfs5', length: 50 } })),
  ],
  joints: names.map((item, i) => ({
    id: `slide-${item}`,
    type: 'prismatic',
    parent: { item: 'x1', at: [0, 0, 300], axis: [0, i % 2 ? way : 1, 0] },
    child: { item, at: [0, 0, 25], axis: [0, 0, 1] },
    min: 0,
    max: 10,
  })),
  loads: names.map((item) => ({ joint: `slide-${item}`, force })),
  frame: { supports: { 'x1.a': 'fixed' }, points: ['x1.top@300'], ...frame },
});

test('two loads on slides written opposite ways creep a beam, rule out printing it and size it as two written alike do', () => {
  const { ws, done } = workspace();
  try {
    const size = { profiles: ['2020-misumi-hfs5', '2040-misumi-hfs5', '2060-misumi-hfs5'] },
      each = (way) => ({
        printed: slides(way, { force: 20, printed: true }),
        metal: slides(way, { force: 20, frame: { limit: 3, printed: 'petg' } }),
        sized: slides(way, { force: 100, frame: { size } }),
      });
    const { printed, metal, sized } = each(1),
      turned = each(-1);
    const r = probed(ws, {
      printed,
      metal,
      sized,
      'printed-turned': turned.printed,
      'metal-turned': turned.metal,
      'sized-turned': turned.sized,
    });
    for (const [name, code] of [
      ['printed', 'beam.creep'],
      ['metal', 'beam.printable'],
      ['sized', 'frame.size'],
    ]) {
      // (the sizing names the mix that set a profile by each axis as it is written, so its case is left out)
      const figures = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'case' ? undefined : v))),
        said = (n) => byCode(r[n], code).map((x) => figures([x.level, x.values, x.refs]));
      assert.ok(said(name).length, `${name} says ${code}`);
      assert.deepEqual(said(`${name}-turned`), said(name), `${code}, one axis turned round`);
    }
    assert.match(
      byCode(r['printed-turned'], 'beam.creep')[0].text,
      /worst .*, with the loads on slide-p and slide-q each/,
    );
    // (by hand, 200 N at 300 mm sags a 2020 of 5.19e8 N·mm² by 3.47 mm, over its span / 360: a 2020 is too light)
    assert.match(JSON.stringify(byCode(r['sized-turned'], 'frame.size')[0].refs), /"lighter":"2020-misumi-hfs5"/);
  } finally {
    done();
  }
});

test('with too many loads on joints to try every mix, no beam is passed as printable, and it and the sizing say so', () => {
  const { ws, done } = workspace();
  try {
    // ten slides written up and down by turns, 24 N in all: tried all one way and all the other they cancel, and all
    // down they would sag a printed beam far past its 3 mm
    const names = ['p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y'];
    const many = (count) =>
      slides(-1, {
        force: 24 / count,
        names: names.slice(0, count),
        frame: { limit: 3, printed: 'petg', size: { profiles: ['2020-misumi-hfs5'] } },
      });
    const r = probed(ws, { ten: many(10), six: many(6), four: many(4) });
    const printable = byCode(r.ten, 'beam.printable'),
      [size] = byCode(r.ten, 'frame.size');
    assert.equal(printable.length, 2, 'the beam, and the frame');
    for (const x of [...printable, size]) {
      assert.equal(x.level, 'info', x.text);
      assert.match(x.text, /its joints carry too many loads to try every mix/);
      assert.equal(x.refs.mixesLeftOut, true);
    }
    // four loads are few enough, and so are six: every mix is tried, the beam does not hold, and nothing is said to be
    // left out
    for (const found of [r.four, r.six]) {
      const all = [...byCode(found, 'beam.printable'), ...byCode(found, 'frame.size')];
      assert.equal(all[0].refs.printable, false, all[0].text);
      for (const x of all) assert.ok(!('mixesLeftOut' in x.refs) && !/every mix/.test(x.text), x.text);
    }
  } finally {
    done();
  }
});

test('a post tried printed has the least margin of the ways a load that does not reach it can act, however its axis is written', () => {
  const { ws, done } = workspace();
  try {
    // a post fixed at its foot, an arm joined to its side, and a slide at the arm's end that pushes along the arm: the
    // arm is squeezed or pulled, and the post's own squeeze (the weights) is the same either way
    const tee = (way) => ({
      title: 'Tee',
      kind: 'fit',
      items: [
        { id: 'z1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [0, 0, 400] },
        { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [10, 0, 200], to: [410, 0, 200] },
        { id: 's', beam: { profile: '2020-misumi-hfs5', length: 30 } },
      ],
      joins: [{ kind: 'blind', a: 'x1.a', b: 'z1.back@200' }],
      joints: [
        {
          id: 'slide',
          type: 'prismatic',
          parent: { item: 'x1', at: [0, 0, 390], axis: [0, 0, way] },
          child: { item: 's', at: [0, 0, 0], axis: [0, 0, way] },
          min: -5,
          max: 5,
        },
      ],
      loads: [{ joint: 'slide', force: 2000 }],
      frame: { supports: { 'z1.a': 'fixed' }, printed: 'petg' },
    });
    const r = probed(ws, { one: tee(1), other: tee(-1) }),
      post = (n) => byCode(r[n], 'beam.printable').find((x) => x.refs.beam === 'z1').values.margins.buckling;
    relClose(post('one'), post('other'), 0.001, 'the post, the axis written one way and the other');
    // with the arm squeezed the frame buckles far under its load, printed or as drawn, and the post is held to that; with
    // the arm pulled it stands thousands of times it
    const [, whole] = byCode(r.one, 'frame.buckling');
    assert.ok(whole.values.factor < 0.2, whole.text);
    for (const n of ['one', 'other']) assert.ok(post(n) < 1.03, `${n}: ${post(n)}`);
  } finally {
    done();
  }
});

test('a post tried printed is held to the mix of loads that buckles the frame soonest, not to the one that squeezes the post most', () => {
  const { ws, done } = workspace();
  try {
    // a tall post fixed at its foot, an arm joined to its side and pinned at its far end, and two slides on the arm: a
    // small one that pushes aslant and squeezes the post a little, and a large one along the arm that hardly reaches the
    // post and buckles the frame when it squeezes the arm
    const beam = { profile: '2020-misumi-hfs5' },
      slide = (id, z, axis) => ({
        id: `slide-${id}`,
        type: 'prismatic',
        parent: { item: 'x1', at: [0, 0, z], axis },
        child: { item: id, at: [0, 0, 0], axis: [0, 0, 1] },
        min: 0,
        max: 6,
      });
    const r = probed(ws, {
      arm: {
        title: 'Post and arm',
        kind: 'fit',
        items: [
          { id: 'z1', beam, from: [0, 0, 0], to: [0, 0, 834] },
          { id: 'x1', beam, from: [10, 0, 599], to: [540, 0, 599] },
          { id: 's', beam: { ...beam, length: 30 } },
          { id: 't', beam: { ...beam, length: 30 } },
        ],
        joints: [slide('s', 266, [0.25, -0.6, -0.76]), slide('t', 332, [0, 0, 1])],
        joins: [{ kind: 'blind', a: 'x1.a', b: 'z1.back@599' }],
        loads: [
          { joint: 'slide-s', force: 14 },
          { joint: 'slide-t', force: 2010 },
        ],
        frame: { supports: { 'z1.a': 'fixed', 'x1.b': 'pinned' }, printed: 'pla' },
      },
    });
    const post = byCode(r.arm, 'beam.printable').find((x) => x.refs.beam === 'z1');
    // with the post printed the frame falls at about a quarter of its load: twice is wanted
    assert.equal(post.refs.printable, false, post.text);
    assert.equal(post.refs.governs, 'buckling', post.text);
    assert.ok(post.values.margins.buckling < 0.2, post.text);
  } finally {
    done();
  }
});

// Two posts 2400 mm tall, fixed at their feet and stiff out of their plane, each with a mass on its top; between them a
// rail at each of these heights, and outside them two short arms at each, whose masses pull the posts apart. Each rail is
// then in tension, and still it is what keeps the posts from swaying
const steadied = (kg, heights, frame = {}) => {
  const post = { profile: '2040-misumi-hfs5' },
    rail = { profile: '2020-misumi-hfs5' };
  return {
    title: 'Two posts',
    kind: 'fit',
    items: [
      { id: 'z1', beam: post, from: [0, 0, 0], to: [0, 0, 2400], roll: 90 },
      { id: 'z2', beam: post, from: [400, 0, 0], to: [400, 0, 2400], roll: 90 },
      ...heights.flatMap((h, i) => [
        { id: `x${i + 1}`, beam: rail, from: [10, 0, h], to: [390, 0, h] },
        { id: `a${i + 1}`, beam: rail, from: [-160, 0, h], to: [-10, 0, h] },
        { id: `b${i + 1}`, beam: rail, from: [410, 0, h], to: [560, 0, h] },
      ]),
    ],
    joins: heights.flatMap((h, i) => [
      { kind: 'blind', a: `x${i + 1}.a`, b: `z1.back@${h}` },
      { kind: 'blind', a: `x${i + 1}.b`, b: `z2.front@${h}` },
      { kind: 'blind', a: `a${i + 1}.b`, b: `z1.front@${h}` },
      { kind: 'blind', a: `b${i + 1}.a`, b: `z2.back@${h}` },
    ]),
    loads: [
      { mass: kg, at: 'z1.b' },
      { mass: kg, at: 'z2.b' },
      ...heights.flatMap((_, i) => [
        { mass: 1, at: `a${i + 1}.top@10` },
        { mass: 1, at: `b${i + 1}.top@140` },
      ]),
    ],
    frame: { supports: { 'z1.a': 'fixed', 'z2.a': 'fixed' }, limit: 5, printed: 'petg', ...frame },
  };
};
const triedPrinted = (found, id) => byCode(found, 'beam.printable').find((x) => x.refs.beam === id),
  printedTogether = (found) => byCode(found, 'beam.printable').find((x) => Array.isArray(x.refs.printable)),
  wholeFactor = (found) => byCode(found, 'frame.buckling').find((x) => x.values.factor != null).values.factor;

test('a beam that no load squeezes is not said to be printable where the frame buckles with it printed', () => {
  const { ws, done } = workspace();
  try {
    const r = probed(ws, { one: steadied(58, [1800]), two: steadied(40, [1800, 1000]), heavy: steadied(75, [1800]) });
    // As drawn the frame stands over twice its load. With a rail as soft as a printed one each post stands nearly by
    // itself, fixed at its foot and free at its top: P = pi^2 E I / 4 L^2 (Roark, table 15.1, case 1b), 407 N for a 2040
    // the weak way (E 69,972 MPa, I 13,580 mm^4), and it holds 569 N. The frame falls between that and its load
    const byHand = (Math.PI ** 2 * 69972 * 13580) / (4 * 2400 ** 2) / (58 * 9.80665);
    assert.ok(wholeFactor(r.one) > 2, `as drawn ${wholeFactor(r.one)}`);
    const rail = triedPrinted(r.one, 'x1');
    assert.equal(rail.level, 'info', rail.text);
    assert.equal(rail.refs.printable, false);
    assert.equal(rail.refs.governs, 'buckling');
    const factor = 2 * rail.values.margins.buckling;
    assert.ok(factor > byHand && factor < 1, `${factor}, ${byHand} by hand: ${rail.text}`);
    assert.match(rail.text, /^x1 needs al.*, in a case that hardly squeezes it itself, if at all/);
    // the arms do not steady the posts: they can be printed, and all that is said to be is solved printed together
    assert.deepEqual(printedTogether(r.one).refs.printable, ['a1', 'b1']);
    // with two rails either can be printed and not both: the one that weakens the frame most goes back to its own material
    for (const id of ['x1', 'x2']) assert.equal(triedPrinted(r.two, id).refs.printable, true);
    const margin = (id) => triedPrinted(r.two, id).values.margins.buckling;
    assert.ok(margin('x1') < margin('x2'), `${margin('x1')} against ${margin('x2')}`);
    assert.deepEqual(printedTogether(r.two).refs.back, ['x1']);
    assert.ok(printedTogether(r.two).values.margin >= 1);
    // a frame that as drawn has less than the twice wanted is not shown to hold with any beam printed, and that is said
    assert.ok(wholeFactor(r.heavy) > 1 && wholeFactor(r.heavy) < 2, `as drawn ${wholeFactor(r.heavy)}`);
    const short = triedPrinted(r.heavy, 'a1');
    assert.equal(short.refs.printable, false, short.text);
    assert.match(short.text, /^a1 stays al\S+ until the frame itself holds:/);
    assert.match(short.text, /As drawn, the frame already buckles at 1\.6\d times its load, where twice is wanted/);
    assert.deepEqual(printedTogether(r.heavy).refs.printable, []);
    assert.match(printedTogether(r.heavy).text, /the frame already buckles at 1\.6\d times its load/);
  } finally {
    done();
  }
});

test('no beam is said to be printable in a frame that tips over, or whose factor may be lower than it is given', () => {
  const { ws, done } = workspace();
  try {
    const beam = { profile: '2020-misumi-hfs5' },
      // two posts and a rail in one plane, the rail near the top or near the foot
      portal = (z, mass, supports) => ({
        title: 'Portal',
        kind: 'fit',
        items: [
          { id: 'z1', beam, from: [0, 0, 0], to: [0, 0, 400] },
          { id: 'z2', beam, from: [400, 0, 0], to: [400, 0, 400] },
          { id: 'x1', beam, from: [10, 0, z], to: [390, 0, z] },
        ],
        joins: [
          { kind: 'blind', a: 'x1.a', b: `z1.back@${z}` },
          { kind: 'blind', a: 'x1.b', b: `z2.front@${z}` },
        ],
        loads: [{ mass, at: 'x1.top@50%' }],
        frame: { supports, printed: 'petg' },
      });
    const r = probed(ws, {
      tips: portal(390, 20, { 'z1.a': 'pinned', 'z2.a': 'pinned' }),
      hangs: portal(60, 1, { 'z1.b': 'pinned', 'z2.a': 'pinned' }),
    });
    // on pinned feet nothing holds the frame across its plane: it tips over, whichever of its two like posts is printed
    assert.equal(wholeFactor(r.tips), 0);
    for (const id of ['z1', 'z2', 'x1']) {
      const x = triedPrinted(r.tips, id);
      assert.equal(x.level, 'info', x.text);
      assert.equal(x.refs.printable, false, x.text);
      assert.equal(x.values.margins.buckling, 0, x.text);
      assert.match(x.text, /As drawn, the frame already tips over under its load/);
    }
    assert.match(triedPrinted(r.tips, 'z2').text, /it does not hold: the frame tips over/);
    assert.deepEqual(printedTogether(r.tips).refs.printable, []);
    // hung from one pin, only its loads hold it there. The solve gives a factor with that held, the most it can be: far
    // over twice, and no proof that the frame holds
    const unsure = byCode(r.hangs, 'beam.printable').filter((x) => x.refs.notShown === 'buckling');
    assert.ok(unsure.length, 'a beam of the hung frame is not shown to hold');
    for (const x of unsure) {
      assert.ok(x.values.margins.buckling > 1, x.text);
      assert.equal(x.level, 'info', x.text);
      assert.equal(x.refs.printable, false, x.text);
      assert.match(x.text, /Nothing holds the frame at z2\.b \(r[xyz].*\) but its loads, .*so it is not shown to hold/);
      assert.ok(!printedTogether(r.hangs).refs.printable.includes(x.refs.beam));
      // what to do, and what keeps it back where every margin found is over 1
      assert.match(x.text, /Hold the frame there \(a support, or a pinned one made fixed\), then check again/);
      if (x.values.margin >= 1) assert.equal(x.refs.governs, 'buckling');
    }
    assert.ok(unsure.some((x) => x.values.margin >= 1));
    // the whole frame's finding says it of those beams, with why and what to do
    const all = printedTogether(r.hangs).text;
    assert.match(all, /not shown to hold printed: nothing holds the frame at z2\.b \(r[xyz].*\) but its loads/);
    assert.match(all, /Hold the frame there \(a support, or a pinned one made fixed\), then check again/);
    for (const x of unsure) assert.match(all, new RegExp(`\\b${x.refs.beam}\\b.* not shown to hold printed`));
  } finally {
    done();
  }
});

test('only a frame that can move is passed over as one that cannot be solved, with why: any other refusal is thrown on', () => {
  const post = {
    nodes: { a: [0, 0, 0], b: [0, 0, 300] },
    elements: [
      { id: 'z1', a: 'a', b: 'b', section: { A: 100, Iy: 1e4, Iz: 1e4, J: 1e4 }, material: { E: 7e4, nu: 0.33 } },
    ],
  };
  const solve = (supports, loads) => solvable(() => buckling({ ...post, supports, loads }));
  const down = [{ node: 'b', force: [0, 0, -100] }];
  assert.ok(solve({ a: 'fixed' }, down).found.factors[0] > 1);
  const swings = solve({ a: 'pinned' }, down);
  assert.equal(swings.found, null);
  assert.match(swings.why, /the frame is a mechanism/);
  // (a load on an element that is not there is a fault in what the solve was given: #1165)
  assert.throws(() => solve({ a: 'fixed' }, [{ element: 'z9', spread: [0, 0, -1] }]), { code: 'fea.frame.load' });
  assert.throws(() => solvable(() => null.x), TypeError);
});
