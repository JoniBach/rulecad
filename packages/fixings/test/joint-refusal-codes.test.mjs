// The screwed-joint check refuses with a code too (issue #482): checkJoint, and the pieces of @rulecad/fixings/check
// the `cad` command reads a joint with, threw plain errors after the rest of the package had moved to refuse(). Each
// way a joint is refused is made here once and must carry a code the README lists and the field refused; then every key
// of a good joint is given wrongly in turn, and whatever is thrown must carry a listed code, never a raw TypeError.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import jscad from '@jscad/modeling';
import { checkJoint, setScrewRefusals, stageSay } from '../check.mjs';
import { load as loadFixings } from '@rulecad/fixings';
import { reason } from '@rulecad/fixings/internal';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const README = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const LISTED = new Set([...README.matchAll(/^\| `((?:fixings|rules)\.[a-z-]+)` \|/gm)].map((m) => m[1]));
const block = (z) => jscad.primitives.cuboid({ size: [20, 20, 5], center: [0, 0, z] });
const joint = (more = {}) => ({
  screw: 'M3 cap',
  through: ['lid'],
  into: 'base',
  parts: { lid: block(2.5), base: block(-2.5) },
  axes: [{ O: [0, 0, 5], D: [0, 0, -1] }],
  ...more,
});
const caught = (f, what) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail(`expected a refusal: ${what}`);
};

test('each refusal of a joint carries its code and the field refused, in the words it always had', () => {
  const cases = [
    [null, 'fixings.input', 'input', /^fasten: checkJoint takes the joint as/],
    [{ screw: 'M7 cap' }, 'fixings.name', 'name', /^fasten: fixingModel: no thread "M7"/],
    [{ screw: 'M3 hex nut' }, 'fixings.kind', 'screw', /names a screw by its thread and head/],
    [{ screw: 'M2x8 hex printed' }, 'fixings.fit', 'sizes', /^fasten: (?!printedBoltModel)/],
    [{ screw: 'M3x6 set' }, 'fixings.input', 'into', /a set screw goes into one part whole/],
    [{ through: [] }, 'fixings.input', 'through', /"through" names what the screw holds down/],
    [{ through: 'lid' }, 'fixings.input', 'through', /"through" lists the parts/],
    [{ into: 3 }, 'fixings.input', 'into', /"into" names the part/],
    [{ into: 'floor' }, 'fixings.name', 'parts', /no part "floor" \(parts: lid, base\)/],
    [{ screw: 'M3x10 cap', length: 12 }, 'fixings.input', 'length', /gives the length/],
    [{ length: -4 }, 'fixings.input', 'length', /above 0 mm \(got -4\)/],
    [{ torque: -1 }, 'fixings.input', 'torque', /above 0 N m \(got -1\)/],
    [{ torque: 1e-6 }, 'fixings.input', 'torque', /is the tightening torque in N m, and/],
    [{ nut: 'wing' }, 'fixings.name', 'nut', /"nut" is true \(a hexagon nut\) or/],
    [{ parts: { lid: 3, base: block(-2.5) } }, 'fixings.input', 'parts', /neither a JSCAD solid/],
    [{ axes: 3 }, 'fixings.input', 'axes', /"axes" lists each screw's axis/],
    [{ axes: [{ O: 3 }] }, 'fixings.input', 'axes', /"O" is a point/],
    [{ axes: [{ O: [0, 0, 5], D: [0, 0, 0] }] }, 'fixings.input', 'axes', /"D" is its way/],
    [{ material: 'unobtanium' }, 'fixings.name', 'material', /"material" is the plastic/],
  ];
  for (const [more, code, field, words] of cases) {
    const e = caught(() => checkJoint(more && joint(more)), JSON.stringify(more));
    assert.deepEqual([e.code, e.field], [code, field], e.message);
    assert.match(e.message, words);
    assert.ok(LISTED.has(e.code), e.code);
  }
});

test('the pieces cad reads a joint with refuse with a code', () => {
  const none = caught(
    () => setScrewRefusals({}, 'fasten 1', { form: 'cap', through: [], wantNut: null }),
    'no through',
  );
  assert.deepEqual([none.code, none.field], ['fixings.input', 'through']);
  const say = stageSay({ found: {} }, { name: 'stack', codes: ['fasten.stack'] }),
    other = caught(() => say('fasten.seat', 'pass', 'flat'), 'a code of another stage');
  assert.deepEqual([other.code, other.field, other.got], ['fixings.input', 'code', 'fasten.seat']);
});

test('a joint with any key given wrongly is refused with a listed code, or checked, never a raw TypeError', () => {
  const wrong = [null, 'nonsense', -1, 0, NaN, [], {}, [null], [{}], true];
  const keys = [
    'screw',
    'through',
    'into',
    'parts',
    'axes',
    'material',
    'materials',
    'length',
    'torque',
    'washer',
    'nut',
  ];
  const uncoded = [];
  let refusals = 0;
  for (const key of keys)
    for (const v of wrong)
      try {
        checkJoint(joint({ [key]: v }));
      } catch (e) {
        refusals++;
        if (!LISTED.has(e?.code)) uncoded.push(`${key}: ${JSON.stringify(v)}: ${e}`);
      }
  assert.ok(refusals > 40, `the wrong inputs are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

test('reason takes off a name that has a colon of its own, whole or not at all (a join noted "corner: left")', () => {
  const e = new Error('corner: left: the wall is too thin: 1 mm');
  assert.equal(reason(e, 'corner: left', 'joinStiffness'), 'the wall is too thin: 1 mm');
  assert.equal(reason(e, 'left', 'joinStiffness'), e.message);
  assert.equal(reason(e), 'left: the wall is too thin: 1 mm', 'with no name given, one word');
  assert.equal(reason(new Error('corner'), 'corner'), 'corner');
});
