// cad's tests of join.drop: a beam held by one join and nothing else predicts its drop under a hung mass from the
// frame's own solve (the post it hangs from bends and turns too), cad measured works the spring back from the same
// solve, a beam held elsewhere as well gets no join.drop, and the rigid-host closed form is kept for the joint rig. The
// shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';
import { heldElsewhere, springFor } from '../lib/joins.mjs';

const beam = (id, from, to) => ({ id, beam: { profile: '2020-misumi-hfs5' }, from, to });
// a 400 mm post, a 300 mm arm joined blind near its top, 2 kg on the arm's end (the review's "cant")
const cant = (frame, load = 'y1.b') => ({
  title: 'c',
  kind: 'fit',
  items: [beam('z1', [0, 0, 0], [0, 0, 400]), beam('y1', [0, 10, 390], [0, 310, 390])],
  joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.top@390' }],
  loads: [{ mass: 2, at: load }],
  ...(frame ? { frame } : {}),
});

function project(ws, assemblies) {
  const at = (f) => path.join(ws, 'projects/frame', f);
  fs.mkdirSync(at('assemblies'), { recursive: true });
  fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
  for (const [name, a] of Object.entries(assemblies))
    fs.writeFileSync(at(`assemblies/${name}.json`), JSON.stringify(a));
}

test("join.drop on a frame: a cantilever arm on a post drops as the frame's solve says, and its drop written back leaves the join's spring at its prediction", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, { cant: cant({ supports: { 'z1.a': 'fixed' } }) });
    const check = () => cad.findings('check', 'frame/cant', '--json');
    const before = check(),
      drop = before.find((x) => x.code === 'join.drop'),
      sag = before.find((x) => x.code === 'frame.deflection' && x.refs.where === 'y1.b');
    assert.ok(drop?.predict, 'the arm gets a join.drop prediction');
    // the post bends and turns under the arm: the rigid-post closed form said 1.517 mm, the frame 2.933 mm from the load
    assert.ok(
      Math.abs(drop.predict.value - sag.values.alone) <= 0.02 * sag.values.alone,
      `join.drop ${drop.predict.value} mm against frame.deflection's ${sag.values.alone} mm from the 2 kg alone`,
    );
    assert.ok(Math.abs(drop.predict.value - 2.933) < 0.01, `about 2.93 mm (got ${drop.predict.value})`);
    assert.equal(drop.refs.from, 'frame');
    assert.ok(
      drop.values.rigid > 1 && drop.values.rigid < drop.values.drop,
      'the frame gives much of it with the join rigid',
    );
    assert.match(drop.text, /in the frame's own solve, held at z1\.a: [\d.]+ mm with this join held rigid/);
    // a reading the join cannot give, stiff or soft, is refused and nothing is written
    cad.refused(
      /y1\.drop: 1 mm is no more than the [\d.]+ mm the frame gives .* stiffer than solid metal/,
      'measured',
      'frame/cant',
      'y1.drop=1',
    );
    cad.refused(/y1\.drop: 100000000 mm is more than the join can give/, 'measured', 'frame/cant', 'y1.drop=100000000');
    assert.ok(!fs.existsSync(path.join(ws, 'rules/joins.json')), 'nothing written on a refusal');
    // the drop the frame predicts, written back, is the spring it was predicted with
    cad('measured', 'frame/cant', `y1.drop=${drop.predict.value}`);
    const rule = JSON.parse(fs.readFileSync(path.join(ws, 'rules/joins.json'), 'utf8')).rules.blind_bending;
    assert.equal(rule.kind, 'measured');
    assert.ok(Math.abs(rule.value - 1.5e6) <= 0.005 * 1.5e6, `the spring stays at its prediction (got ${rule.value})`);
    assert.match(rule.source, /frame frame\/cant.*in the frame's solve/);
    assert.match(
      rule.rule,
      /measured on the frame frame\/cant: .*the spring that gives that drop in the frame's own solve/,
    );
    // and the next check's sag and drop are where they were
    const after = check(),
      sag2 = after.find((x) => x.code === 'frame.deflection' && x.refs.where === 'y1.b');
    assert.ok(
      Math.abs(sag2.values.alone - sag.values.alone) < 0.01 * sag.values.alone,
      `${sag2.values.alone} against ${sag.values.alone}`,
    );
    // a drop read 10% more: the spring found makes the frame's solve give that drop
    cad('measured', 'frame/cant', `y1.drop=${(drop.predict.value * 1.1).toFixed(3)}`);
    const third = check().find((x) => x.code === 'join.drop');
    assert.ok(Math.abs(third.predict.value - drop.predict.value * 1.1) < 0.005, `${third.predict.value}`);
  } finally {
    done();
  }
});

test('join.drop on a frame whose other joins take their spring from the same rule: a drop written back moves them all, and the next prediction is the drop read', () => {
  const { ws, cad, done } = workspace();
  try {
    // the cant post on a base beam, joined blind too: the figure written to joins.blind_bending moves both joins
    const a = cant({ supports: { 'x1.a': 'fixed', 'x1.b': 'fixed' } });
    a.items.unshift(beam('x1', [-200, 0, -10], [200, 0, -10]));
    a.joins.push({ kind: 'blind', a: 'z1.a', b: 'x1.top@200' });
    project(ws, { base: a });
    const drop = () => cad.findings('check', 'frame/base', '--json').find((x) => x.code === 'join.drop');
    const before = drop(),
      read = +(before.predict.value * 1.3).toFixed(3);
    assert.match(before.text, /with this join and the 1 other whose spring is joins\.blind_bending held rigid/);
    cad('measured', 'frame/base', `y1.drop=${read}`);
    const after = drop();
    assert.ok(
      Math.abs(after.predict.value - read) < 0.005 * read,
      `predicted ${after.predict.value} against ${read} read`,
    );
  } finally {
    done();
  }
});

test('join.drop is not given for a beam held elsewhere too (a support at its far end), nor guessed for a frame with no supports said', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, {
      propped: cant({ supports: { 'z1.a': 'fixed', 'y1.b': 'pinned' } }, 'y1.top@150'),
      loose: cant(null),
    });
    const propped = cad.findings('check', 'frame/propped', '--json');
    assert.deepEqual(
      propped.filter((x) => x.code === 'join.drop'),
      [],
      'a propped arm is no cantilever: no join.drop',
    );
    assert.ok(
      propped.some((x) => x.code === 'frame.deflection'),
      'the frame itself is still solved',
    );
    // no supports said: the post stands on a guess, so the drop is not predicted, and the finding says how to have it
    const loose = cad.findings('check', 'frame/loose', '--json').filter((x) => x.code === 'join.drop');
    assert.equal(loose.length, 1);
    assert.equal(loose[0].predict, undefined);
    assert.match(
      loose[0].text,
      /its drop is not predicted: the frame is not solved on supports it is given.*"frame": \{ "supports"/,
    );
  } finally {
    done();
  }
});

test('join.drop on the joint rig keeps the closed form, saying it takes the base beam as held along its length', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, {
      rig: {
        title: 'Rig',
        kind: 'fit',
        items: [beam('b0', [0, 0, 10], [400, 0, 10]), beam('c1', [80, -10, 10], [80, -160, 10])],
        joins: [{ kind: 'blind', a: 'c1.a', b: 'b0.front@80' }],
        loads: [{ mass: 2, at: 'c1.b' }],
      },
    });
    const d = cad.findings('check', 'frame/rig', '--json').find((x) => x.code === 'join.drop');
    assert.equal(d.refs.from, 'rig');
    assert.equal(d.predict.value, 0.337);
    assert.match(
      d.text,
      /This takes b0 as held along its length, clamped to the bench as the joint rig's base beam is/,
    );
  } finally {
    done();
  }
});

test('heldElsewhere: what else holds a beam, leaving out the join itself and what the beam carries', () => {
  const join = { items: ['y1', 'z1'], label: 'the join', fasten: [0] },
    s = (extra = {}) => ({
      a: {
        items: [
          { id: 'y1', beam: {} },
          { id: 'z1', beam: {} },
          { id: 'hook', at: 'y1.b' },
          { id: 'clip', at: 'hook.end' },
          { id: 'plate' },
        ],
        fasten: [{ into: 'y1', through: ['z1'] }, { into: 'y1', through: ['hook'] }, ...(extra.fasten ?? [])],
        joints: extra.joints ?? [],
        frame: extra.frame,
      },
      joins: [join, ...(extra.joins ?? [])],
      fits: [{ a: 'y1', b: 'z1', fasten: 0 }, ...(extra.fits ?? [])],
    });
  assert.deepEqual(
    heldElsewhere(s(), join, 'y1'),
    [],
    "the join's own screw and the hook it carries hold nothing else",
  );
  assert.deepEqual(heldElsewhere(s({ fasten: [{ into: 'plate', through: ['clip'], note: 'clip' }] }), join, 'y1'), [
    'clip',
  ]);
  assert.deepEqual(heldElsewhere(s({ frame: { supports: { 'y1.b': 'pinned' } } }), join, 'y1'), [
    'the support at y1.b',
  ]);
  assert.deepEqual(heldElsewhere(s({ fits: [{ a: 'hook', b: 'plate', label: 'hook on plate' }] }), join, 'y1'), [
    'hook on plate',
  ]);
  assert.deepEqual(heldElsewhere(s({ joints: [{ id: 'j', parent: 'plate.top', child: 'hook.end' }] }), join, 'y1'), [
    'joint j',
  ]);
  assert.deepEqual(heldElsewhere(s({ joins: [{ items: ['x1', 'y1'], label: 'another' }] }), join, 'y1'), ['another']);
});

test('springFor: a bounded search for the spring that gives a drop, refused where none can', () => {
  // the rig's closed form, 0.04 mm of beam and F L² / k of join: the search finds k = F L² / (d - 0.04)
  const FL2 = 19.6 * 150 * 150,
    rig = { dropAt: (k) => 0.04 + FL2 / k, rigid: 0.04, spring: 1.5e6 };
  for (const d of [0.1, 0.337, 3]) {
    const r = springFor(rig, d);
    assert.ok(Math.abs(r.spring - FL2 / (d - 0.04)) < 1e-6 * r.spring, `${d} mm: ${r.spring}`);
  }
  assert.deepEqual(springFor(rig, 0.03), { refused: 'stiff' });
  assert.equal(springFor(rig, 1e9).refused, 'soft');
  let calls = 0;
  springFor({ ...rig, dropAt: (k) => (calls++, rig.dropAt(k)) }, 0.5);
  assert.ok(calls <= 80, `at most 80 solves (took ${calls})`);
  assert.equal(springFor({ ...rig, dropAt: () => NaN }, 0.5).refused, 'unsolved');
});
