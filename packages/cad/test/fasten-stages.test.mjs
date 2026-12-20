// cad's tests of the screw check's stages (issue #473): fastenOf follows each screw through stages that take and
// return plain data (SCREW_STAGES), and the codes its findings are said under come from the stages' own list (CODES),
// so a stage cannot say a code the list lacks and have its findings dropped. Each stage is called alone here, on a
// small fixture: an M3 cap screw through a 3 mm bracket into a 12 mm base, in a pilot 9 mm deep. The shared helpers
// are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { fixingsFor } from '@rulecad/fixings';
import { fastenChecks, CODES, SCREW_STAGES, stageSay, FASTEN } from '../lib/fasten.mjs';
import { named } from '../lib/parts.mjs';
import { jscad } from '../lib/design.mjs';

// One relation of one screw whose findings are those given, said by fastenChecks: each finding's code and level
const said = (found) => {
  const sc = {
      index: 0,
      name: 'screw 1',
      found,
      hardware: [],
      at: [0, 0, 0],
      between: [
        [0, 0, 0],
        [0, 0, 10],
      ],
    },
    rel = { index: 0, label: 'bracket to base', screw: 'M3 cap', through: ['bracket'], into: 'base' },
    s = {
      a: { fasten: [{}] },
      motion: { pose: null },
      fastened: { relations: [{ ...rel, screws: [sc], general: [], load: null }] },
    },
    out = [];
  fastenChecks(s, (level, text, card, extra) => out.push({ code: extra.code, level, text }), {
    placeItems: () => [],
  });
  return out;
};

test('fasten stages: a finding a stage says under a code missing from CODES is still reported, not dropped', () => {
  assert.ok(!CODES.includes('fasten.stub'));
  const out = said({ 'fasten.stub': [{ level: 'fail', text: 'a stub stage found a fault' }] });
  assert.deepEqual(
    out.map((x) => [x.code, x.level]),
    [['fasten.stub', 'fail']],
  );
});

test("fasten stages: CODES is the stages' codes in their order, and a stage may say only its own codes", () => {
  assert.deepEqual(CODES, [...new Set(SCREW_STAGES.flatMap((st) => st.codes))]);
  // (the order cad check says a screw's findings in, which the stages keep)
  assert.deepEqual(CODES, [
    'fasten.holes',
    'fasten.stack',
    'fasten.slot',
    'fasten.clearance',
    'fasten.end',
    'fasten.length',
    'fasten.wall',
    'fasten.engagement',
    'fasten.seat',
    'fasten.torque',
    'fasten.access',
  ]);
  // every code fasten.mjs says for a screw (say('fasten.…')) is one a stage lists
  const src = fs.readFileSync(new URL('../lib/fasten.mjs', import.meta.url), 'utf8'),
    listed = new Set(CODES);
  for (const [, code] of src.matchAll(/\bsay\(\s*'(fasten\.[a-z]+)'/g)) assert.ok(listed.has(code), code);
  // a stub stage that says a code it does not list is refused, so its finding cannot be lost
  const sc = { found: {} },
    stub = { name: 'stub', codes: ['fasten.stub'] };
  stageSay(sc, stub)('fasten.stub', 'fail', 'listed');
  assert.deepEqual(sc.found, { 'fasten.stub': [{ level: 'fail', text: 'listed' }] });
  assert.throws(() => stageSay(sc, stub)('fasten.other', 'fail', 'not listed'), /stub stage says fasten\.other/);
  // and, said under a code CODES lacks, fastenChecks still reports it (the test above)
  assert.deepEqual(
    said(sc.found).map((x) => x.code),
    ['fasten.stub'],
  );
});

// ---------- the fixture ----------
const F = fixingsFor({}),
  fx = F.fixingModel('M3 cap', {}, { anyLength: true }),
  { primitives, booleans, transforms } = jscad,
  CLEAR = F.holeModel(fx, { kind: 'clearance' }).diameter,
  PILOT = F.holeModel(fx, { kind: 'pilot' }).diameter;
// A 20 mm square plate from z0 to z1 with a round hole d across down from its top, `depth` deep (through where null)
const plate = (name, z0, z1, d, depth = null) => {
  const body = transforms.translate([0, 0, (z0 + z1) / 2], primitives.cuboid({ size: [20, 20, z1 - z0] })),
    h = depth ?? z1 - z0 + 2,
    bore = transforms.translate(
      [0, 0, depth == null ? (z0 + z1) / 2 : z1 - h / 2 + 0.5],
      primitives.cylinder({ radius: d / 2, height: depth == null ? h : h + 1, segments: 48 }),
    );
  const [p] = named({ body: booleans.subtract(body, bore) }, { body: { label: name } });
  return { ...p, item: name, leaf: name };
};
// The joint the stages are given, as fastenOf reads it from { screw: 'M3 cap', through: ['bracket'], into: 'base' }:
// the bracket `lift` mm over the base, its hole `clear` mm across; the base's pilot `pilot` mm across, 9 mm deep
function joint({ lift = 0, clear = CLEAR, pilot = PILOT, torque = null } = {}) {
  const bracket = plate('bracket', 12 + lift, 15 + lift, clear),
    base = plate('base', 0, 12, pilot, 9),
    m = F.screwModel(fx, { length: 10, head: 'cap', anyLength: true }),
    head = { form: 'cap', across: m.headDiameter, height: m.headHeight, angle: 90 },
    hole = (kind) => F.holeModel(fx, { kind });
  return {
    s: { a: { fits: [] }, objects: [], num: Number, project: 'stages' },
    F,
    fx,
    form: 'cap',
    head,
    washer: null,
    nutModel: (kind) => F.nutModel(fx.thread, { kind }),
    x: { screw: 'M3 cap', through: ['bracket'], into: 'base' },
    through: ['bracket'],
    members: [
      { name: 'bracket', parts: [bracket] },
      { name: 'base', parts: [base] },
    ],
    yoke: false,
    wantNut: null,
    given: null,
    torque,
    slotAt: null,
    drive: null,
    boughtMount: null,
    Wm: null,
    R: Math.max(head.across, fx.major * 2.2) / 2 + 1.5,
    clr: { close: hole('close'), normal: hole('clearance'), loose: hole('loose') },
    compRest: null,
    clrDrilled: { close: null, normal: null, loose: null },
    sizeTol: FASTEN.size.value,
    material: 'pla',
    printer: 'x1c',
    parts: [bracket, base],
    ids: ['bracket', 'base'],
    opts: { access: false },
    unread: new Set(),
    rel: { general: [], screws: [] },
    k: 0,
  };
}
const stage = (name) => SCREW_STAGES.find((st) => st.name === name);
const axis = () => ({ name: 'screw 1', O: [0, 0, 20], D: [0, 0, -1] }); // (down the middle of the plates)
// What the stages before `name` found for the joint's one screw: the plain data that stage is given. Its findings so
// far are cleared, so that the stage's own are what it leaves
function upTo(J, name) {
  const sc = { index: 0, name: 'screw 1', found: {}, hardware: [] },
    S = { sc, ax: axis() };
  for (const st of SCREW_STAGES) {
    if (st.name === name) {
      sc.found = {};
      return S;
    }
    const got = st.run(J, S, stageSay(sc, st));
    assert.ok(!got?.stop, `${st.name} stopped: ${JSON.stringify(sc.found)}`);
    Object.assign(S, got);
  }
  throw new Error(`no stage ${name}`);
}
// One stage alone, given what the stages before it found: what it gives back, and what it says (code and level)
function alone(name, J = joint(), S = upTo(J, name)) {
  const got = stage(name).run(J, S, stageSay(S.sc, stage(name)));
  return {
    got,
    S,
    said: Object.entries(S.sc.found).flatMap(([code, xs]) => xs.map((q) => [code, q.level])),
    found: S.sc.found,
  };
}
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

// ---------- each stage alone ----------
test('fasten stage axis: the screw runs from the bracket into the base; a base off the axis stops it', () => {
  const { got, said: s1 } = alone('axis');
  assert.deepEqual(s1, []);
  assert.equal(got.flip, false);
  assert.deepEqual(
    got.runs.map((r) => r.name),
    ['bracket', 'base'],
  );
  assert.equal(got.A.name, 'bracket');
  assert.equal(got.B.name, 'base');
  near(got.A.reach[0], 5); // (the bracket's top, 5 mm down the axis from z 20)
  near(got.B.reach[0], 8);
  const J = joint();
  J.members[1].parts = [plate('base', 0, 12, PILOT, 9)].map((p) => ({ ...p, triangles: [] })); // (the base nowhere)
  const { got: g2, found } = alone('axis', J, { sc: { found: {} }, ax: axis() });
  assert.deepEqual(g2, { stop: true });
  assert.match(found['fasten.holes'][0].text, /^base is nowhere on the screw's axis/);
});

test('fasten stage stack: parts face to face pass; 2 mm of air between them fails', () => {
  assert.deepEqual(alone('stack').said, [['fasten.stack', 'pass']]);
  const { found } = alone('stack', joint({ lift: 2 }));
  assert.equal(found['fasten.stack'][0].level, 'fail');
  assert.match(found['fasten.stack'][0].text, /^bracket and base are 2 mm apart along the screw/);
});

test("fasten stage head: the head sits on the bracket's face, square to the axis", () => {
  const { got, said: s1, S } = alone('head');
  assert.deepEqual(s1, []);
  near(got.zSeat, 5);
  near(got.zHead, 5);
  assert.equal(got.flat, true);
  assert.equal(got.cone, null);
  assert.deepEqual(
    S.sc.at.map((c) => Math.round(c * 1000) / 1000),
    [0, 0, 15],
  );
});

test("fasten stage passed: the bracket's hole is passed, its width measured", () => {
  const { got, said: s1 } = alone('passed');
  assert.deepEqual(s1, []);
  assert.equal(got.bad, false);
  assert.equal(got.cl.length, 1);
  assert.equal(got.cl[0].name, 'bracket');
  near(got.cl[0].d, CLEAR, 0.05);
});

test("fasten stage far end: the base's pilot, blind, 9 mm deep from its mouth; the axis passes", () => {
  const { got, said: s1 } = alone('far end');
  assert.deepEqual(s1, [['fasten.holes', 'pass']]);
  assert.equal(got.refused, null);
  near(got.end.mouth, 8);
  near(got.end.depth, 9, 0.01);
  assert.equal(got.end.blind, true);
  near(got.end.d, PILOT, 0.05);
});

test('fasten stage clearance: the clearance hole passes; a 3.2 mm hole fails as too narrow', () => {
  assert.deepEqual(alone('clearance').said, [['fasten.clearance', 'pass']]);
  const { found } = alone('clearance', joint({ clear: 3.2 }));
  assert.equal(found['fasten.clearance'][0].level, 'fail');
  assert.match(found['fasten.clearance'][0].text, /^bracket's hole measures 3\.2 mm where an M3 screw passes through/);
});

test('fasten stage end: the pilot holds the screw; a clearance hole at the far end holds nothing', () => {
  const { said: s1, S } = alone('end');
  assert.deepEqual(s1, [['fasten.end', 'pass']]);
  assert.equal(S.end.kind, 'pilot');
  const { got, found } = alone('end', joint({ pilot: CLEAR }));
  assert.equal(got, undefined); // (it goes on: the length is still drawn)
  assert.match(found['fasten.end'][0].text, /^nothing holds the screw in base: its hole measures 3\.5 mm, a clearance/);
});

test('fasten stage length: the shortest sold screw that fits is chosen from the stack and the pilot', () => {
  const { got, said: s1, S } = alone('length');
  assert.deepEqual(s1, [['fasten.length', 'pass']]);
  near(got.grip, 3);
  assert.ok(got.pick && got.pick.length > 3 && got.pick.length <= 12, JSON.stringify(got.pick));
  assert.equal(got.L, got.pick.length);
  assert.equal(S.sc.length, got.L);
  assert.equal(S.sc.endKind, 'pilot');
  assert.equal(got.intoMat.name, 'pla');
});

test('fasten stage wall: the 20 mm base leaves plastic all round its pilot', () => {
  assert.deepEqual(alone('wall').said, [['fasten.wall', 'pass']]);
});

test('fasten stage engagement: the thread engaged in the pilot is held to its rule', () => {
  const { said: s1, found } = alone('engagement');
  assert.equal(s1.length, 1);
  assert.equal(s1[0][0], 'fasten.engagement');
  assert.match(found['fasten.engagement'][0].text, /mm of thread in pla/);
});

test('fasten stage seat: a flat seat on the bracket, whole out to the head, with the most to tighten to', () => {
  const { said: s1, found, S } = alone('seat');
  assert.deepEqual(s1, [['fasten.seat', 'pass']]);
  assert.match(found['fasten.seat'][0].text, /^a flat seat on bracket, whole out to the head's 5\.5 mm/);
  assert.ok(S.sc.most > 0 && S.sc.seatForce > 0);
});

test('fasten stage torque: a torque given is held to what the thread in the pilot strips at', () => {
  assert.deepEqual(alone('torque').said, []);
  const { found } = alone('torque', joint({ torque: 5 }));
  assert.equal(found['fasten.torque'][0].level, 'fail');
  assert.match(found['fasten.torque'][0].text, /^at 5 N m the screw clamps with about/);
});

test('fasten stage hardware: the screw placed under the head, its key named, nothing said', () => {
  const { said: s1, S } = alone('hardware');
  assert.deepEqual(s1, []);
  assert.deepEqual(
    S.sc.hardware.map((h) => h.kind),
    ['screw'],
  );
  assert.match(S.sc.tool, /key/);
});
