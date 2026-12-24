// The frame generators fit the outside asked for and refuse, in one plain message, frames the kit cannot build (#400):
// an outside request counts the feet and end caps (the whole envelope, reported beside the beams' outside), a join
// whose fitting the kit cannot draw or buy yet is refused unless an estimate is asked for, a join that holds by a
// slot is refused on a profile with none, an inside too small for the join's screws is refused naming the join, and
// the shelf refusal says only what is wrong. (cad's own refusal of an inside that is not numbers:
// packages/cad/test/frame-generator-limits.test.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { box, gantry, shelf, table, FRAME_JOINS } from '../generate.mjs';
import { levellingFootModel, levellingFoot, endCapModel, endCap } from '../ends.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const H = '2020-misumi-hfs5';
const bb = (g) => jscad.measurements.measureBoundingBox(g);

test('a box asked for by its outside fits it with its levelling feet and end caps', () => {
  const asked = [340, 340, 408.5],
    m = box({ outside: asked, profile: H, feet: 'levelling' });
  // the fitted solids, measured on their own: the levelling foot's body and pad as fitted (the pad at the middle of
  // its range), the end cap's plate; +z is out of the beam's end
  const lev = levellingFootModel(H),
    parts = [levellingFoot(lev, { pose: 'fit' }), levellingFoot(lev, { part: 'pad', pose: 'fit' })].map(bb),
    drop = Math.max(...parts.map((b) => b[1][2])),
    rim = Math.max(...parts.flatMap((b) => [-b[0][0], -b[0][1], b[1][0], b[1][1]])) - m.width / 2,
    cap = bb(endCap(endCapModel(H), { pose: 'fit', tongues: false }))[1][2];
  assert.ok(drop > 40 && rim > 1 && cap > 1, `the parts reach ${drop}, ${rim} and ${cap} mm`);
  const real = [m.outside[0] + 2 * rim, m.outside[1] + 2 * rim, m.outside[2] + drop + cap];
  real.forEach((v, k) => assert.ok(Math.abs(v - asked[k]) <= 0.5, `the envelope is ${real} mm, asked ${asked}`));
  m.envelope.size.forEach((v, k) => assert.ok(Math.abs(v - asked[k]) <= 0.5, `envelope ${m.envelope.size}`));
  assert.ok(Math.abs(m.envelope.from[2] + drop) <= 0.5, `the feet stand ${-m.envelope.from[2]} mm below the beams`);
  // the beams come out smaller than the outside asked by what the feet and caps add
  assert.ok(m.outside[2] < asked[2] - 40, `the beams' outside is ${m.outside}`);
});

test('an outside too small is refused counting its feet and end caps', () => {
  // made at the size asked the inside is 20 mm, too narrow for two taps; the feet's pads take 4 mm more, so the outside
  // that fits is 2 x 18.5 + 40 + 4 = 81 mm, not 77
  assert.throws(
    () => box({ outside: [60, 60, 200], profile: H, feet: 'levelling' }),
    /an inside width of 16 mm makes it shorter: give an inside of at least 37 mm across and along \(an outside width of 81 mm\)/,
  );
  assert.throws(
    () => box({ outside: [40, 40, 200], profile: H, feet: 'levelling' }),
    /an outside width of 40 mm leaves no room inside: its beams take 40 mm of it in 2020-misumi-hfs5, and its feet and end caps 4 mm/,
  );
  // the least outside that fits is made
  assert.deepEqual(box({ outside: [81, 81, 200], profile: H, feet: 'levelling' }).inside.slice(0, 2), [37, 37]);
});

test('an inside request reports the overall envelope beside the beams outside', () => {
  const m = box({ inside: [300, 300, 350], profile: H, feet: 'levelling' });
  assert.deepEqual(m.outside, [340, 340, 408.5]);
  assert.ok(m.envelope.size[2] > 450 && m.envelope.size[0] > 340, `envelope ${m.envelope.size}`);
  // no feet and no caps: the envelope is the beams' outside
  const bare = box({ inside: [300, 300, 350], profile: H, caps: false });
  assert.deepEqual(bare.envelope.size, bare.outside);
  assert.deepEqual(bare.envelope.from, [0, 0, 0]);
});

test("a gantry's moving beam's end caps and a table's feet count in an outside request", () => {
  const g = gantry({ outside: [400, 300, 300], profile: H });
  assert.ok(Math.abs(g.envelope.size[0] - 400) <= 0.5, `gantry envelope ${g.envelope.size}`);
  const t = table({ outside: [400, 300, 300], profile: H, feet: 'foot' });
  t.envelope.size.forEach((v, k) => assert.ok(Math.abs(v - [400, 300, 300][k]) <= 0.5, `table ${t.envelope.size}`));
});

test('an outside request with castor feet is refused: the castor is not drawn, so its height is not known', () => {
  assert.throws(
    () => box({ outside: [340, 340, 450], profile: H, feet: { kind: 'castor', holes: [100, 40], thread: 'M6' } }),
    /castor.*inside/,
  );
});

test('a slot join on a profile with no slot is refused naming the profile', () => {
  for (const [profile, join] of [
    ['round-tube-al-25x2', 'bracket'],
    ['angle-al-25x25x3', { kind: 'gusset', fitting: 'printed' }],
    ['round-bar-al-10', 'hidden'],
    ['tube-al-20x20x2', { kind: 'anchor', estimate: true }],
  ])
    assert.throws(
      () => box({ inside: [300, 300, 350], profile, join }),
      (e) => e.message.includes(profile) && /no slot/.test(e.message) && !/\n/.test(e.message),
      `${profile} with ${JSON.stringify(join)}`,
    );
});

test('an inside smaller than the join needs for its screws is refused naming the join', () => {
  for (const join of ['blind', 'end-tap'])
    assert.throws(
      () => box({ inside: [5, 5, 5], profile: H, join }),
      (e) => e.message.includes(`${join} join`) && /tap/.test(e.message) && /inside/.test(e.message),
      join,
    );
  // the same frame a little wider is made
  assert.ok(box({ inside: [60, 60, 60], profile: H, join: 'blind' }));
});

test('a shelf with no clear bay is refused by the bay alone', () => {
  assert.throws(
    () => shelf({ inside: [300, 300, 30], profile: H, shelves: 5 }),
    (e) => /5 shelves of 20 mm leave no clear bay in 30 mm/.test(e.message) && !/above 0/.test(e.message),
  );
});

test('FRAME_JOINS marks the joins the kit cannot build yet, and those are refused unless an estimate is asked', () => {
  assert.equal(FRAME_JOINS.blind.builds, 'yes');
  assert.equal(FRAME_JOINS['end-tap'].builds, 'yes');
  for (const k of ['bracket', 'gusset', 'hidden', 'anchor']) assert.equal(FRAME_JOINS[k].builds, 'with a fitting');
  assert.equal(FRAME_JOINS.cube.builds, 'no');
  assert.equal(FRAME_JOINS.cube.corners, 'node');
  const ask = { inside: [300, 300, 350], profile: H };
  for (const [join, says] of [
    ['cube', /three-way corner.*later release.*estimate: true/],
    ['bracket', /corner bracket.*"printed".*estimate: true/],
    ['gusset', /gusset plate.*"printed".*estimate: true/],
    ['hidden', /inner connector.*estimate: true/],
    ['anchor', /anchor connector.*fitting-misumi-hmj5.*estimate: true/],
  ])
    assert.throws(() => box({ ...ask, join }), says, join);
  // asked for by its estimate, each is made as before
  for (const kind of ['cube', 'bracket', 'gusset', 'hidden', 'anchor'])
    assert.ok(box({ ...ask, join: { kind, estimate: true } }).joins.length > 0, kind);
  // the buildable ones need nothing more
  for (const join of [
    'blind',
    'end-tap',
    { kind: 'bracket', fitting: 'printed' },
    { kind: 'gusset', fitting: 'printed' },
  ])
    assert.ok(box({ ...ask, join }).joins.length, JSON.stringify(join));
  assert.ok(box({ ...ask, join: { kind: 'anchor', fitting: 'fitting-misumi-hmj5' } }).joins.length);
  // estimate is a yes, and only on a join that needs it
  assert.throws(() => box({ ...ask, join: { kind: 'cube', estimate: 'yes' } }), /estimate is true/);
  assert.throws(() => box({ ...ask, join: { kind: 'blind', estimate: true } }), /blind join is built as it stands/);
  // a join its screws hold has no fitting to choose: said so, not that its fitting is undefined
  assert.throws(
    () => box({ ...ask, join: { kind: 'blind', fitting: 'printed' } }),
    /a blind join has no fitting to choose: its screws hold it\. Leave fitting out \(got "printed"\)/,
  );
  assert.throws(
    () => box({ ...ask, join: { kind: 'end-tap', fitting: 'fitting-motedis-bracket-20-b6' } }),
    /an end-tap join has no fitting to choose/,
  );
});

test("a blind join whose hex key cannot reach its head is refused naming the profile (OpenBeam's slanted slot floor)", () => {
  // cad check failed one corner of such a box (fasten.access and assembly.order): the access hole across the post ends
  // at its last wall on the centre line, and the slot's floor slants down into the key's way (#400's comment)
  assert.throws(
    () => box({ inside: [300, 300, 350], profile: '1515-openbeam', join: 'blind' }),
    /a 2 mm hex key cannot reach an M3 button head in 1515-openbeam's slot: .*so 1515-openbeam takes no blind join\. Join it with \{ kind: 'bracket', estimate: true \}/,
  );
  // the 2020s the kit offers blind joins in are made as before
  for (const profile of ['2020-misumi-hfs5', '2020-openbuilds'])
    assert.ok(box({ inside: [300, 300, 350], profile, join: 'blind' }).joins.length, profile);
});
