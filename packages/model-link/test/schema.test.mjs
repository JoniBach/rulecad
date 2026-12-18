// A link's fields are described once, in fields.mjs's table (LINK, and PLACED for the placed-shapes form), and the
// checks, their messages and the header's field list (in model-link.mjs) all come from it. These tests hold:
// - every saved link (test/links: links from the public archive and from the kit's own examples, sources.json says
//   which) to opening as it did, nothing left out and nothing warned about;
// - every refusal to naming the field's path, as values.path and in its words ('motion.joints[3].dofs');
// - a field the table doesn't have to a warning, not a refusal, and to being left out of the model the page gets;
// - the header comment's field list and the Model typedef to the table, so a field can't be added in one place only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { encode, decode, check, expand, fromTriangles, FIELDS } from '@rulecad/model-link';
import { token } from './token.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)),
  corpus = path.join(here, 'links'),
  sources = JSON.parse(fs.readFileSync(path.join(corpus, 'sources.json'), 'utf8'));
const raw = (tok) => JSON.parse(inflateRawSync(Buffer.from(tok.split('.')[1], 'base64url')).toString());

test('the corpus holds every saved link, and says where each came from', () => {
  const files = fs
    .readdirSync(corpus)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => f.slice(0, -4));
  assert.deepEqual(files.sort(), Object.keys(sources).sort());
  assert.ok(files.length >= 10, `${files.length} links`);
  for (const [name, s] of Object.entries(sources)) assert.ok(s.from, `${name}: where it came from`);
});

for (const name of Object.keys(sources))
  test(`a saved link opens as it was made: ${name}`, async () => {
    const tok = fs.readFileSync(path.join(corpus, `${name}.txt`), 'utf8').trim(),
      made = raw(tok),
      warnings = [];
    const m = await decode(tok, { warnings });
    assert.deepEqual(warnings, [], 'nothing in it is unknown');
    // every field as it was (the placed-shapes form is expanded, as it always was, into q, p, t and parts)
    const { shapes, place, ...rest } = made;
    for (const [k, v] of Object.entries(rest)) assert.deepEqual(m[k], v, k);
    if (shapes) assert.equal(m.parts.length, place.length);
    assert.deepEqual(check(made), []);
    await encode(made); // and the same model makes a link today
  });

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
];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const base = { title: 'tet', ...fromTriangles(tris), parts: [['a', 'part', 'a', 0, 2]] };
const joint = (id, child) => ({ id, type: 'revolute', parent: -1, child, a: I, b: I, dofs: [[-90, 90, 0]] });
// an arm of four joints, its one part moving with the last item
const arm = {
  ...base,
  motion: {
    items: [['a'], ['b'], ['c'], ['d']],
    joints: [joint('j0', 0), joint('j1', 1), joint('j2', 2), joint('j3', 3)],
    poses: { rest: { j0: 0 } },
    part: [3],
  },
};
const withJoint = (k, change) => ({
  ...arm,
  motion: { ...arm.motion, joints: arm.motion.joints.map((j, i) => (i === k ? { ...j, ...change } : j)) },
});

test("a bad joint's refusal names it: motion.joints[3].dofs", async () => {
  const bad = withJoint(3, {
      dofs: [
        [0, 1, 0],
        [0, 1, 0],
      ],
    }),
    [f] = check(bad);
  assert.equal(f.level, 'fail');
  assert.equal(f.code, 'link.data');
  assert.deepEqual(f.values, { path: 'motion.joints[3].dofs' });
  assert.match(
    f.text,
    /^broken motion: motion\.joints\[3\]\.dofs must be 1 \[least, most, value\] for a revolute joint/,
  );
  await assert.rejects(decode(token(bad)), (e) => e.message === f.text);
  await assert.rejects(encode(bad), (e) => e.message === f.text);
  // and a value inside one
  assert.deepEqual(check(withJoint(3, { dofs: [[0, 'x', 0]] }))[0].values, { path: 'motion.joints[3].dofs[0][1]' });
});

// [the model, the path its refusal must name]
const BAD = [
  [{ ...base, q: '1' }, 'q'],
  [{ ...base, p: [...base.p.slice(0, -1), 0.5] }, `p[${base.p.length - 1}]`],
  [{ ...base, t: [0, 1, 99, 0, 2, 3] }, 't[2]'],
  [{ ...base, title: 5 }, 'title'],
  [{ ...base, rules: 'abc' }, 'rules'],
  [
    {
      ...base,
      rules: [
        ['wall', 2, 'mm'],
        ['fit', { a: 1 }],
      ],
    },
    'rules[1][1]',
  ],
  [{ ...base, sheet: [['a', 3]] }, 'sheet[0][1]'],
  [{ ...base, views: [['top', 7]] }, 'views[0][1]'],
  [{ ...base, parts: [['a', 'part', 'a', 0, 2, 0]] }, 'parts[0][5]'],
  [{ ...base, parts: [['a', 'part', 'a', 1, 2]] }, 'parts[0][4]'],
  [{ ...base, show: 'all' }, 'show'],
  [{ ...arm, motion: { ...arm.motion, part: [3, 3] } }, 'motion.part'],
  [{ ...arm, motion: { ...arm.motion, pose: 'open' } }, 'motion.pose'],
  [withJoint(2, { type: 'constructor' }), 'motion.joints[2].type'],
  [withJoint(1, { parent: 7 }), 'motion.joints[1].parent'],
  [withJoint(0, { a: [1, 2, 3] }), 'motion.joints[0].a'],
  [
    { ...arm, motion: { ...arm.motion, sequence: { period: 2, names: ['nope'], q: [[0]] } } },
    'motion.sequence.names[0]',
  ],
  [{ ...base, wires: [['w', [[0, 1, 2]]]] }, 'wires[0][1][0]'],
  [{ ...base, task: { tool: 1 } }, 'task.tool'],
  [{ ...base, build: { plates: { plates: 'many' } } }, 'build.plates.plates'],
  [{ ...base, fab: [{ name: '../x.zip', zip: 'AA==' }] }, 'fab[0].name'],
];
for (const [model, at] of BAD)
  test(`a refusal names the field: ${at}`, async () => {
    const [f] = check(model);
    assert.equal(f?.level, 'fail', `refused: ${JSON.stringify(f)}`);
    assert.deepEqual(f.values, { path: at });
    assert.ok(f.text.includes(at), f.text);
    await assert.rejects(decode(token(model)), (e) => e.message === f.text);
  });

test('the placed-shapes form is checked before decode() expands it: a shape, a place, a placed slot', async () => {
  const shape = { role: 'part', label: 'cap', ...fromTriangles(tris) },
    placed = {
      title: 'keys',
      shapes: [shape, shape],
      place: [
        [0, ...I],
        [1, ...I],
      ],
    };
  assert.deepEqual(check(placed), []);
  const cases = [
    [{ ...placed, shapes: [shape, { ...shape, t: [0, 1, 9] }] }, 'shapes[1].t[2]'],
    [{ ...placed, shapes: [shape, { ...shape, slot: '2"/>' }] }, 'shapes[1].slot'],
    [
      {
        ...placed,
        place: [
          [0, ...I],
          [2, ...I],
        ],
      },
      'place[1][0]',
    ],
    [
      {
        ...placed,
        place: [
          [0, ...I],
          [1, ...I.slice(0, 11), 'x'],
        ],
      },
      'place[1][12]',
    ],
    [{ ...placed, motion: { items: [['a']], joints: [], part: [0] } }, 'motion.part'],
  ];
  for (const [model, at] of cases) {
    const [f] = check(model);
    assert.deepEqual(f?.values, { path: at }, JSON.stringify(f));
    await assert.rejects(decode(token(model)), (e) => e.message === f.text);
    // (expand() reads the shapes and places: the rest is decode()'s and check()'s)
    if (!at.startsWith('motion'))
      assert.throws(
        () => expand(model),
        (e) => e.message === f.text,
      );
  }
});

test("a placed-shapes link's own q, p, t and parts are left out, not the model made from its shapes", async () => {
  const shape = { role: 'part', label: 'cap', ...fromTriangles(tris) },
    placed = { title: 'keys', shapes: [shape], place: [[0, ...I]], q: 1, p: [0, 0, 0], t: [], parts: [['x', 'part']] },
    warnings = [],
    m = await decode(token(placed), { warnings });
  assert.deepEqual(
    warnings.map((f) => f.values.path),
    ['q', 'p', 't', 'parts'],
  );
  assert.deepEqual(m, await decode(token({ title: 'keys', shapes: [shape], place: [[0, ...I]] })));
  assert.equal(m.t.length, 6);
});

test('a field the table does not have is warned about and left out, not refused', async () => {
  const model = { ...base, colour: 'red', motion: { ...arm.motion, joints: [{ ...joint('j', 0), spring: 3 }] } },
    found = check(model);
  assert.deepEqual(
    found.map((f) => [f.level, f.values.path]),
    [
      ['warn', 'motion.joints[0].spring'],
      ['warn', 'colour'],
    ],
  );
  assert.match(found[1].text, /doesn't read, at colour: it is left out/);
  const warnings = [],
    m = await decode(token(model), { warnings });
  assert.deepEqual(warnings, found);
  assert.equal('colour' in m, false, 'left out of the model the page gets');
  assert.equal('spring' in m.motion.joints[0], false);
  assert.deepEqual(m.motion.joints[0], joint('j', 0));
  // (and a link made today can't carry one: the page would leave it out)
  await assert.rejects(encode(model), /can't carry motion\.joints\[0\]\.spring/);
});

test('an extra entry in a row is warned about and left out too: a rules line with a fourth cell', async () => {
  const warnings = [],
    m = await decode(token({ ...base, rules: [['wall', 2, 'mm', 'extra']] }), { warnings });
  assert.deepEqual(
    warnings.map((f) => f.values.path),
    ['rules[0][3]'],
  );
  assert.deepEqual(m.rules, [['wall', 2, 'mm']]);
});

test("a field spelt as the table spells an optional one ('title?') is unknown too, not let through unread", async () => {
  const joints = [{ ...joint('j', 0), 'label?': { x: 'B'.repeat(50000) } }],
    model = { ...base, 'title?': 'A'.repeat(100000), 'motion?': 5, motion: { ...arm.motion, joints } },
    warnings = [],
    m = await decode(token(model), { warnings });
  assert.deepEqual(warnings.map((f) => f.values.path).sort(), [
    '["motion?"]',
    '["title?"]',
    'motion.joints[0]["label?"]',
  ]);
  assert.equal('title?' in m, false, 'left out of the model the page gets');
  assert.equal('motion?' in m, false);
  assert.deepEqual(m.motion.joints[0], joint('j', 0));
  await assert.rejects(encode({ ...base, 'title?': 'x' }), /can't carry \["title\?"\]/);
});

test('a link with a great many unknown entries names the first 20 and counts the rest, and still opens', async () => {
  const drawn = Array.from({ length: 200000 }, () => [0, [], null, 'extra']),
    warnings = [],
    m = await decode(token({ ...base, steps: { names: ['x'], spu: [1], start: [0], b: [], drawn } }), { warnings });
  assert.equal(warnings.length, 21);
  assert.equal(warnings[0].values.path, 'steps.drawn[0][3]');
  assert.deepEqual(warnings[20].values, { path: 'steps.drawn[20][3]', more: 200000 - 20 });
  assert.match(
    warnings[20].text,
    /holds 199980 more fields this page doesn't read, the first at steps\.drawn\[20\]\[3\]/,
  );
  assert.ok(
    m.steps.drawn.every((d) => d.length === 3),
    'every one left out, not only those named',
  );
  // (21 are each named: one more is not worth a warning of its own)
  const few = [];
  await decode(token({ ...base, ...Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`u${i}`, 1])) }), {
    warnings: few,
  });
  assert.equal(few.length, 21);
  assert.equal(few[20].values.more, undefined);
});

const source = fs.readFileSync(path.join(here, '../model-link.mjs'), 'utf8');

test("the header comment's field list is the table's", () => {
  const list = source.match(/^\/\/ {3}JSON: \{([^}]*)\}/m)[1].replace(/\n\/\/\s*/g, ' ');
  const named = list
    .split(',')
    .map((s) => s.trim().replace(/\?$/, ''))
    .filter(Boolean);
  assert.deepEqual(named.sort(), FIELDS.filter((k) => k !== 'shapes' && k !== 'place').sort());
  // the placed-shapes form, in the header's own line for it
  assert.match(source, /^\/\/ {5}\{ …, shapes: \[.*\], place: \[/m);
});

test('the Model typedef names every field of the table, and no other', () => {
  const typedef = source.match(/@typedef \{\{(.*)\}\} Model \*\//)[1],
    named = [...typedef.matchAll(/(?:^\s*|, )(\w+)\?:/g)].map((x) => x[1]);
  assert.deepEqual(named.sort(), [...FIELDS].sort());
});
