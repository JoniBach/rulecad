// A printed beam's sag after creep is worked out under the loads that last (issue #646). Creep takes months: a belt's
// push or a motor's reaction while it accelerates lasts a moment, yet the sag after creep was worked out under those too,
// so a beam failed on a push that creeps nothing. A load a person says on a joint gives no time, so it is taken to last.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { byCode, relClose } from '../../../test/assert.mjs';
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
