// Every foot under a frame is judged at the load the frame really puts on it, sideways pushes included (#641). Since
// #378 a printed foot was judged at the frame's downward reaction at its beam's end, but only over the frame's load
// cases: the side push frame.rack racks the frame with (and frame.tip tips it with) was not among them, so the feet on
// the far side of the push carried more than they were judged at. A foot placed by a point was matched to no support
// and judged at the 250 N default, and a bought foot was not judged at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, CAD, runNode } from './helpers.mjs';
import { absClose } from '../../../test/assert.mjs';

// Each assembly's findings that judge a foot at its load, and frame.tip's, from one process
function judged(ws, names) {
  return JSON.parse(
    runNode(
      'a script',
      [
        '--input-type=module',
        '-e',
        `
      const { buildAssembly, checkAssembly } = await import(${JSON.stringify(new URL('lib/assembly.mjs', CAD).href)});
      const out = {};
      for (const n of ${JSON.stringify(names)}) {
        const f = checkAssembly(await buildAssembly('frame/' + n));
        out[n] = f.filter((x) => ['fitting.margin', 'frame.tip'].includes(x.code)).map((x) => ({ code: x.code, level: x.level, text: x.text, values: x.values, refs: x.refs }));
      }
      console.log(JSON.stringify(out));
    `,
      ],
      { cwd: ws, env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
    ),
  );
}
const feetOf = (r) => r.filter((x) => x.code === 'fitting.margin');

// the default box on printed levelling feet, 20 kg beside each upright on the bottom ring (so it stands under the push:
// frame.tip passes it), racked with 200 N at its top
function pushedBox(ws) {
  const at = (f) => path.join(ws, 'projects/frame', f);
  fs.mkdirSync(at('assemblies'), { recursive: true });
  fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
  const box = {
    title: 'pushed',
    kind: 'fit',
    frame: {
      kind: 'box',
      inside: [300, 300, 350],
      profile: '2020-misumi-hfs5',
      join: 'blind',
      feet: 'levelling',
      rack: { load: 200 },
    },
    loads: ['x1.top@3%', 'x1.top@97%', 'x2.top@3%', 'x2.top@97%'].map((a) => ({ mass: 20, at: a })),
  };
  fs.writeFileSync(at('assemblies/pushed.json'), JSON.stringify(box));
  return { at, box };
}

test("a box racked by 200 N judges each printed foot at the push's reaction, the far side's share of its turning added to the weight's", () => {
  const { ws, done } = workspace();
  try {
    pushedBox(ws);
    const r = judged(ws, ['pushed']);
    // the push tips nothing over, and each foot is on the far side of it one way: each carries its share of the
    // weight and the push's turning, W / 4 + F h / (2 b), b the 320 mm between the uprights' axes
    const tips = r.pushed.filter((x) => x.code === 'frame.tip');
    assert.ok(tips.length === 2 && tips.every((x) => x.level === 'pass'), JSON.stringify(tips));
    const { weight, arm } = tips[0].values,
      want = weight / 4 + (200 * arm) / (2 * 320);
    const feet = feetOf(r.pushed);
    assert.deepEqual(feet.map((x) => x.refs.item).sort(), ['foot-z1', 'foot-z2', 'foot-z3', 'foot-z4']);
    for (const x of feet) {
      absClose(x.values.load, want, 0.01 * want, `${x.refs.item} at the push's reaction`);
      assert.ok(x.values.load > weight / 4 + 100, `more than its share of the weight alone: ${x.text}`);
      assert.match(
        x.text,
        /\(the frame's largest reaction at z\d\.a, with frame\.rack's push at the top, 200 N along [xy], from frame\.rack\.load\)/,
      );
      assert.match(x.refs.push, /^along [xy]$/);
    }
  } finally {
    done();
  }
});

test('a foot placed by a point is judged at the reaction of the support nearest it, and one near no support says why', () => {
  const { ws, cad, done } = workspace();
  try {
    const { at, box } = pushedBox(ws);
    // the box written out, then its first foot placed by a point 15 mm under z1's end, and a stray foot placed by a
    // point in the middle of the floor, under no beam's end
    fs.writeFileSync(at('assemblies/points.json'), JSON.stringify({ ...box, title: 'points' }));
    cad('frame', 'frame/points', '--expand');
    const pts = JSON.parse(fs.readFileSync(at('assemblies/points.json'), 'utf8'));
    pts.items.find((x) => x.id === 'foot-z1').at = [10, 10, -15];
    pts.items.push({ id: 'stray', fitting: { kind: 'foot', profile: '2020-misumi-hfs5' }, at: [170, 170, 0] });
    fs.writeFileSync(at('assemblies/points.json'), JSON.stringify(pts));
    const r = judged(ws, ['pushed', 'points']),
      feet = feetOf(r.pushed);

    // the foot placed by a point is judged at the reaction at z1.a, as when placed by its address; the stray is
    // matched to no support and says why
    const pf = feetOf(r.points),
      z1 = pf.find((x) => x.refs.item === 'foot-z1'),
      stray = pf.find((x) => x.refs.item === 'stray');
    assert.equal(z1.refs.support, 'z1.a');
    absClose(z1.refs.matched, 15, 0.01, 'matched 15 mm off');
    absClose(
      z1.values.load,
      feet.find((x) => x.refs.item === 'foot-z1').values.load,
      0.5,
      'the same load as by address',
    );
    assert.match(
      z1.text,
      /the frame's largest reaction at z1\.a, the support nearest the point it is placed at, 15 mm off/,
    );
    assert.equal(stray.values.load, 250);
    assert.equal(stray.refs.support, undefined, 'matched to no support');
    assert.match(stray.text, /the default 250 N for one foot, not the frame's load: it is placed by a point/);
    assert.match(
      stray.text,
      /is 22\d\.\d mm from where it stands, more than the 50 mm a foot is matched to a support within/,
    );
  } finally {
    done();
  }
});

test("a box on bought levelling feet judges each at the frame's reaction against the load its rule set allows, and warns where the set gives none", () => {
  const { ws, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/frame', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
    // Motedis' profile and feet, bought brackets at the joins, 20 kg on the middle of one bottom beam
    fs.writeFileSync(
      at('assemblies/bought.json'),
      JSON.stringify({
        title: 'bought',
        kind: 'fit',
        frame: {
          kind: 'box',
          inside: [300, 300, 350],
          profile: '2020-motedis-b6',
          join: { kind: 'bracket', fitting: 'fitting-motedis-bracket-20-b6' },
          feet: 'fitting-motedis-foot-m6-d19',
        },
        loads: [{ mass: 20, at: 'x1.top@50%' }],
      }),
    );
    // the kit's set gives no allowable load: each foot's reaction is said, and that it is not judged
    let feet = feetOf(judged(ws, ['bought']).bought);
    assert.deepEqual(feet.map((x) => x.refs.item).sort(), ['foot-z1', 'foot-z2', 'foot-z3', 'foot-z4']);
    for (const x of feet) {
      assert.equal(x.level, 'warn', x.text);
      assert.ok(x.values.load > 10, x.text);
      assert.match(x.text, /gives no load its maker allows on it, so whether it holds that is not judged/);
    }
    const heavy = Math.max(...feet.map((x) => x.values.load)),
      light = Math.min(...feet.map((x) => x.values.load));
    assert.ok(heavy > 100 && light < 50, `${heavy} N under the loaded side, ${light} N under the other`);
    // the workspace's own copy of the set, with an allowable load between the two: the loaded side's feet fail at the
    // frame's reaction, the other side's pass
    fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
    const set = JSON.parse(
      fs.readFileSync(new URL('../../rules/fitting-motedis-foot-m6-d19.json', import.meta.url), 'utf8'),
    );
    set.rules.allowable_load = {
      value: 100,
      unit: 'N',
      rule: 'A test figure',
      kind: 'estimate',
      source: 'This test',
      checked: '2026-12-06',
    };
    fs.writeFileSync(path.join(ws, 'rules/fitting-motedis-foot-m6-d19.json'), JSON.stringify(set));
    feet = feetOf(judged(ws, ['bought']).bought);
    for (const x of feet) {
      assert.equal(x.values.allowable, 100);
      absClose(x.values.margin, 100 / x.values.load, 0.01, x.refs.item);
      assert.equal(x.level, x.values.load > 100 ? 'fail' : 'pass', x.text);
      assert.match(x.text, /its maker allows 100 N on it \(an estimate\)/);
    }
    assert.equal(feet.filter((x) => x.level === 'fail').length, 2);
  } finally {
    done();
  }
});

test('a bought levelling foot from a set whose name says nothing of feet is still a foot the frame stands on and is judged', () => {
  const { ws, cad, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/frame', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
    // the kit's Motedis foot as the workspace's own set under another name, with a rated load: the frame's feet are
    // found by what the set says it is (a levelling foot), not by the word "foot" in its name
    fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
    const set = JSON.parse(
      fs.readFileSync(new URL('../../rules/fitting-motedis-foot-m6-d19.json', import.meta.url), 'utf8'),
    );
    set.name = 'fitting-acme-leveller-m6';
    set.rules.allowable_load = {
      value: 400,
      unit: 'N',
      rule: 'A test figure',
      kind: 'estimate',
      source: 'This test',
      checked: '2026-12-06',
    };
    fs.writeFileSync(path.join(ws, 'rules/fitting-acme-leveller-m6.json'), JSON.stringify(set));
    fs.writeFileSync(
      at('assemblies/acme.json'),
      JSON.stringify({
        title: 'acme',
        kind: 'fit',
        frame: {
          kind: 'box',
          inside: [300, 300, 350],
          profile: '2020-motedis-b6',
          join: { kind: 'bracket', fitting: 'fitting-motedis-bracket-20-b6' },
          feet: 'fitting-motedis-foot-m6-d19',
        },
        loads: [{ mass: 20, at: 'x1.top@50%' }],
      }),
    );
    // written out, then the first foot changed to the workspace's set and placed by a point 15 mm under z1's end
    cad('frame', 'frame/acme', '--expand');
    const a = JSON.parse(fs.readFileSync(at('assemblies/acme.json'), 'utf8'));
    const z1 = a.items.find((x) => x.id === 'foot-z1');
    assert.equal(z1.bought, 'fitting-motedis-foot-m6-d19');
    Object.assign(z1, { bought: 'fitting-acme-leveller-m6', at: [10, 10, -15] });
    fs.writeFileSync(at('assemblies/acme.json'), JSON.stringify(a));
    const x = feetOf(judged(ws, ['acme']).acme).find((y) => y.refs.item === 'foot-z1');
    assert.ok(x, 'foot-z1 is judged');
    assert.equal(x.level, 'pass', x.text);
    assert.equal(x.values.allowable, 400, x.text);
    assert.equal(x.refs.support, 'z1.a', x.text);
    absClose(x.refs.matched, 15, 0.01, 'matched 15 mm off');
    assert.ok(x.values.load > 10, x.text);
  } finally {
    done();
  }
});

test("frame sizing says the feet are not weighed by it, and that cad check judges them at the frame's reaction", async () => {
  const { feetText } = await import('../lib/framesize.mjs');
  assert.equal(feetText([]), null);
  assert.equal(
    feetText(['foot-z1', 'foot-z2']),
    "the feet (foot-z1, foot-z2) are not weighed by the sizing: cad check judges each at the frame's reaction, its side push included (fitting.margin), once the profiles are written in",
  );
});

test("two loads on slides written opposite ways press on a printed foot together, as two written alike do, and the foot's finding names them", () => {
  const { ws, done } = workspace();
  try {
    const { at, box } = pushedBox(ws);
    // two slides up and down at the middle of the bottom ring's front beam, x1, 300 N each: a load on a joint may act
    // either way (issue #1094). Written opposite ways they cancelled in both cases solved. By hand, both down are
    // halved by the two feet at the front: 300 N more on each than its share of the weight, and none on the back two
    const slid = (way) => ({
      ...box,
      items: ['p', 'q'].map((id) => ({ id, beam: { profile: '2020-misumi-hfs5', length: 20 } })),
      joints: ['p', 'q'].map((item, i) => ({
        id: `slide-${item}`,
        type: 'prismatic',
        parent: { item: 'x1', at: [0, 0, 150], axis: [0, i ? way : 1, 0] },
        child: { item, at: [0, 0, 10], axis: [0, 0, 1] },
        min: 0,
        max: 10,
      })),
      loads: [...box.loads, ...['p', 'q'].map((item) => ({ joint: `slide-${item}`, force: 300 }))],
    });
    const names = { alike: slid(1), turned: slid(-1), bare: { ...slid(1), loads: box.loads } };
    for (const [n, x] of Object.entries(names)) fs.writeFileSync(at(`assemblies/${n}.json`), JSON.stringify(x));
    const r = judged(ws, Object.keys(names)),
      loads = (n) => Object.fromEntries(feetOf(r[n]).map((x) => [x.refs.item, x.values.load]));
    const front = Object.entries(loads('turned')).filter(([id, N]) => N > loads('bare')[id] + 200);
    assert.equal(front.length, 2, JSON.stringify([loads('turned'), loads('bare')]));
    for (const [id, N] of front) absClose(N - loads('bare')[id], 300, 6, `${id}, both down on it`);
    for (const [id, N] of Object.entries(loads('alike'))) absClose(loads('turned')[id], N, 0.11, `${id}, either way`);
    const [one] = feetOf(r.turned).filter((x) => x.refs.item === front[0][0]);
    assert.match(
      one.text,
      /with the loads on slide-p and slide-q each the way that presses on it most, the worst of its/,
    );
    assert.deepEqual(one.refs.joints, ['slide-p', 'slide-q']);
  } finally {
    done();
  }
});
