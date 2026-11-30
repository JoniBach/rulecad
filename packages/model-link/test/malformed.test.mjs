// A model link is data from anyone: an older or newer cad's, one edited by hand, or one made to do harm. decode() used
// to let through links whose rules card, build page or text the page could not show (rules: 'abc', a build page's row
// missing what the page reads, a 5 MB view name), and the page then stopped half drawn, a black stage and no message.
// These tests hold decode() to refusing each such link with a message in plain words, and encode() to refusing the same
// model when the link is made, so cad never hands out a link the page would turn away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, check, expand, fromTriangles, LIMITS } from '@rulecad/model-link';
import { token } from './token.mjs';

const tris = [
  [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
  ],
  [
    [0, 0, 0],
    [0, 10, 0],
    [0, 0, 10],
  ],
  [
    [0, 0, 0],
    [0, 0, 10],
    [10, 0, 0],
  ],
  [
    [10, 0, 0],
    [0, 0, 10],
    [0, 10, 0],
  ],
];
const base = { title: 'tet', ...fromTriangles(tris) };
const long = (n) => 'x'.repeat(n);
const placed = (place) => ({ title: 'keys', shapes: [{ role: 'part', label: 'cap', ...fromTriangles(tris) }], place });
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

// [what is wrong, the model, words its message must hold]
const BAD = [
  ['rules that are text, not a list', { ...base, rules: 'abc' }, /rules card/],
  ['rules that are a number and an object', { ...base, rules: [5, { a: 1 }] }, /rules card/],
  ['a rule whose value is an object', { ...base, rules: [['wall', { v: 2 }, 'mm']] }, /rules card/],
  ['a rule whose unit is a number', { ...base, rules: [['wall', 2, 3]] }, /rules card/],
  [
    'a shopping list row with no items',
    { ...base, build: { list: { bought: [{ qty: 1 }], totals: {} } } },
    /build page.*What to buy/,
  ],
  ['a shopping list with no totals', { ...base, build: { list: { bought: [] } } }, /build page.*What to buy/],
  [
    'a wiring row whose current is text',
    { ...base, build: { wires: [{ id: 'w', current: 'lots' }] } },
    /build page.*Wiring/,
  ],
  ['plates that are text', { ...base, build: { plates: 'many' } }, /build page.*Plates/],
  [
    'an assembly step with no fasteners list',
    { ...base, build: { order: { steps: [{ n: 1, items: ['a'] }] } } },
    /build page.*Assembly/,
  ],
  ['machine settings with no axes', { ...base, build: { machine: { task: {} } } }, /build page.*Machine settings/],
  ['a build page that is a list', { ...base, build: [1, 2] }, /build page/],
  [
    'a 1 MB name in the motion',
    { ...base, parts: [['a', 'part', 'a', 0, 4]], motion: { items: [[long(1e6)]], joints: [], part: [0] } },
    /text in the link's motion is 1000000 characters long/,
  ],
  [
    'a 3 MB cell in the rules sheet',
    { ...base, sheet: [['plate', long(3e6)]] },
    /text in the link's rules sheet is 3000000 characters long/,
  ],
  ['a 5 MB view name', { ...base, views: [[long(5e6), '<svg/>']] }, /text in the link's flat views is 5000000/],
  [
    "a long word in a build page's text",
    { ...base, build: { list: { bought: [], totals: { material: long(LIMITS.text + 1) } } } },
    /build page/,
  ],
  [
    'a 1 MB pose name (a key, not a value)',
    {
      ...base,
      parts: [['a', 'part', 'a', 0, 4]],
      motion: { items: [['a', ...I]], joints: [], part: [0], poses: { [long(1e6)]: {} } },
    },
    /text in the link's motion is 1000000 characters long/,
  ],
  ['a placement that is a number', placed([5]), /broken placement/],
  ['a placement that is an object', placed([{ for: 1 }]), /broken placement/],
  ['a placement naming a shape there is not', placed([[3, ...I]]), /broken placement/],
  ['a placement with too few numbers', placed([[0, 1, 0, 0]]), /broken placement/],
  ['a placement whose name is a number', placed([[0, ...I, 7]]), /broken placement/],
  ['a placed model whose shapes are not a list', { ...placed([[0, ...I]]), shapes: { a: 1 } }, /no model/],
];

// Words a person can act on: none of the script's own errors, which say nothing to someone opening a link
const plainWords = (message) =>
  !/TypeError|RangeError|undefined|is not a function|is not iterable|Cannot read/.test(message);

for (const [what, model, words] of BAD) {
  test(`decode() refuses ${what}, in plain words`, async () => {
    await assert.rejects(decode(token(model)), (e) => {
      assert.match(e.message, words);
      assert.ok(plainWords(e.message), e.message);
      return true;
    });
  });
  test(`encode() refuses ${what} when the link is made`, async () => {
    await assert.rejects(encode(model), (e) => {
      assert.match(e.message, words);
      assert.ok(plainWords(e.message), e.message);
      return true;
    });
  });
}

test('check() gives the same refusals as findings', () => {
  assert.deepEqual(check({ ...base, rules: 'abc' }), [
    {
      level: 'fail',
      text: 'broken rules card at rules: each of its lines must be a name, a value and (if it has one) a unit',
      code: 'link.data',
      values: { path: 'rules' },
    },
  ]);
});

// The good twins: what rulecad writes opens, so none of the checks above turns away a sound link
test('a sound rules card, text up to the limit and a build page as cad writes it all open', async () => {
  const build = {
    list: {
      bought: [{ qty: 2, set: 'nema17', part: 'motor', items: ['m0', 'm1'] }],
      fasteners: [{ qty: 4, fastener: 'M3 × 8', mass: 1.2, from: ['m0 to upper'] }],
      wires: [{ length: 300, gauge: null, runs: ['m1'] }],
      printed: [{ grams: 12, minutes: 40, id: 'upper' }],
      cut: null,
      totals: { printedGrams: 12, minutes: 40, fixingsGrams: 1.2, machineGrams: 400, material: 'PLA' },
    },
    wires: [{ id: 'm1', from: 'a', to: 'b', length: 300, conductors: 4, current: 0.7, why: 'rated' }],
    plates: { error: "couldn't lay out the plates: no bed size" },
    order: { steps: [{ n: 1, items: ['upper'], fasteners: [{ fit: 'press' }], dir: [0, 0, 1] }] },
    machine: null,
    beams: null,
    frame: { stuck: { text: 'the frame cannot be squared' } },
  };
  const model = {
    ...base,
    title: long(LIMITS.text),
    rules: [
      ['wall', '2', 'mm'],
      ['keys', 9],
      ['fit', 'press', ''],
    ],
    sheet: [['plate', 'wall', '2', 'mm']],
    views: [['Board: top', '<svg xmlns="http://www.w3.org/2000/svg"/>']],
    build,
  };
  const back = await decode(await encode(model));
  assert.deepEqual(back.rules, model.rules);
  assert.deepEqual(back.build, build);
  assert.equal(back.title.length, LIMITS.text);
});

test('a placed model with sound rows opens, named and unnamed', async () => {
  const m = placed([
    [0, ...I, 'key 1'],
    [0, ...I.slice(0, 3), 20, ...I.slice(4)],
  ]);
  const back = await decode(await encode(m));
  assert.equal(back.parts.length, 2);
  assert.equal(back.parts[0][0], 'key 1');
  assert.equal(expand(m).parts.length, 2);
});
