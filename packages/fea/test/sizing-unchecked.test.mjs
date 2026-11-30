// Frame sizing says which members its stress limit could not check, and refuses options it does not use (issue #586).
// A member outside every group whose material has no strength, or whose section has no section modulus (so no stress
// is read in it), used to be passed over without a word: the result read as if the whole frame had been held to the
// stress limit. And sizing took an option, `bounds`, that nothing read, and any key on a choice, so a misspelt `mass`
// was ignored and the choice weighed from its density instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sizing } from '@rulecad/fea/frame';

const E = 70000,
  strong = { E, nu: 0.33, density: 2.7, strength: 205 },
  weak = { E, nu: 0.33, density: 2.7 }; // (no strength)
const bar = (b, more = {}) => ({
  name: `bar ${b}`,
  section: { A: b * b, Iy: b ** 4 / 12, Iz: b ** 4 / 12, J: 0.141 * b ** 4, cy: b / 2, cz: b / 2 },
  material: strong,
  ...more,
});
// an L: a post from a (fixed) up to b, an arm from b out to c, 100 N down at c, and a strut from b to d (free) with
// neither a strength nor fibre distances; the arm is what is sized, the post and strut are outside every group
const frameL = (post = strong, strut = { section: { A: 100, Iy: 833, Iz: 833, J: 1400 }, material: weak }) => ({
  nodes: { a: [0, 0, 0], b: [0, 0, 500], c: [300, 0, 500], d: [0, 200, 500] },
  elements: [
    { id: 'post', a: 'a', b: 'b', section: bar(20).section, material: post },
    { id: 'arm', a: 'b', b: 'c', section: bar(20).section, material: strong },
    { id: 'strut', a: 'b', b: 'd', ...strut },
  ],
  supports: { a: 'fixed' },
  loads: [{ node: 'c', force: [0, 0, -100] }],
});
const size = (model, more = {}) =>
  sizing(model, {
    groups: { arm: ['arm'] },
    choices: [bar(10), bar(20)],
    limits: { stress: { margin: 2 } },
    ...more,
  });
const refused = (fn, words) =>
  assert.throws(fn, (e) => {
    assert.equal(e.code, 'fea.frame.input', e.message);
    for (const w of [words].flat()) assert.match(e.message, w);
    return true;
  });

test('a member the stress limit cannot check is named in the result, with why', () => {
  const r = size(frameL(weak));
  assert.deepEqual(r.unchecked, [
    { member: 'post', why: 'no strength' },
    { member: 'strut', why: 'no strength and no section modulus' },
  ]);
  // a member with a strength but no section modulus: no stress is read in it
  const r2 = size(frameL(strong, { section: { A: 100, Iy: 833, Iz: 833, J: 1400 }, material: strong }));
  assert.deepEqual(r2.unchecked, [{ member: 'strut', why: 'no section modulus' }]);
  // every member checked: none named; the grouped members never are (a choice without either is refused)
  const r3 = size(frameL(strong, { section: bar(10).section, material: strong }));
  assert.deepEqual(r3.unchecked, []);
  // no stress limit: nothing was to be checked, so nothing is named
  const r4 = size(frameL(weak), { limits: { deflection: [{ node: 'c', limit: 50 }] } });
  assert.deepEqual(r4.unchecked, []);
  // a member in pieces is named once, by the member its pieces came from
  const m = frameL(weak);
  m.nodes.p = [0, 0, 250];
  m.elements.splice(
    0,
    1,
    { id: 'post#1', of: 'post', a: 'a', b: 'p', section: bar(20).section, material: weak },
    { id: 'post#2', of: 'post', a: 'p', b: 'b', section: bar(20).section, material: weak },
  );
  assert.deepEqual(
    size(m).unchecked.map((u) => u.member),
    ['post', 'strut'],
  );
});

test('sizing refuses bounds, which it never read, by name', () => {
  refused(() => size(frameL(), { bounds: { arm: [10, 20] } }), /sizing has no option "bounds"/);
});

test("a choice's keys are its own and two a caller may carry along (profile, title): any other is refused by name", () => {
  refused(
    () => size(frameL(), { choices: [bar(10, { mas: 0.27 }), bar(20)] }),
    [/choice "bar 10" has no "mas"/, /did you mean "mass"\?/],
  );
  refused(() => size(frameL(), { choices: [bar(10), bar(20, { bounds: [1, 2] })] }), /choice "bar 20" has no "bounds"/);
  const r = size(frameL(), {
    choices: [
      bar(10, { profile: '1010', title: 'a 10 mm bar', mass: 0.27, cost: 1, roll: 0 }),
      bar(20, { profile: '2020', title: 'a 20 mm bar' }),
    ],
  });
  assert.ok(r.groups[0].choice);
});
