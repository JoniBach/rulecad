// The fixings inventory's seeds (Hardening 5.9, #454): each way a design can type a screw's size by hand, written into
// a small workspace held in memory and read through inventory({ files, read }), must be counted. Before this, a size
// typed in code, at the start of a sum, as "M3x8", under a rule without a listed hole word, or in a workspace's rule set
// passed unseen, and any mention of v.fixings in an object's design (a comment was enough) passed over all its
// variables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inventory } from '../scripts/fixings-inventory.mjs';

const TEMPLATE = new URL('../packages/create-rulecad/template/projects/home/objects/', import.meta.url);
const BOX_JS = fs.readFileSync(new URL('box.js', TEMPLATE), 'utf8'),
  BOX = JSON.parse(fs.readFileSync(new URL('box.json', TEMPLATE), 'utf8'));
const OBJ = 'projects/home/objects';

// The template's box, its design and its variables, with what a seed changes: more variables, more rules, other code,
// other files
function workspace({ variables = {}, rules, js = BOX_JS, more = {} } = {}) {
  const box = { ...BOX, variables: { ...BOX.variables, ...variables }, ...(rules ? { rules } : {}) };
  const text = { [`${OBJ}/box.json`]: JSON.stringify(box, null, 2), [`${OBJ}/box.js`]: js, ...more };
  return { files: Object.keys(text), read: (f) => text[f] ?? null };
}
const counted = (w) => inventory(w).items.map((x) => [x.kind, x.name]);

test('the template box as it is: nothing counted, its pilots passed into v.fixings', () => {
  assert.deepEqual(counted(workspace()), []);
});

test('a rule without a listed hole word, a hole and a screw together, is counted', () => {
  const w = workspace({
    variables: { thread_hole: { value: 2.5, unit: 'mm', rule: "The hole the lid's screw cuts its thread in" } },
  });
  assert.deepEqual(counted(w), [['typed', 'thread_hole']]);
});

test('a figure at the start of a sum is counted', () => {
  const w = workspace({
    variables: { pass: { value: '2.4 + x1c.hole_comp', unit: 'mm', rule: "Clearance for the lid's screws" } },
  });
  assert.deepEqual(counted(w), [['typed', 'pass']]);
});

test('a thread written with its length, M3x8, is named', () => {
  const w = workspace({
    variables: {
      hole: { value: 3.4, unit: 'mm', rule: 'Hole for an M3x8 cap screw' },
      fit: { value: 3.3, unit: 'mm', rule: 'Fits an M3X8' },
    },
  });
  assert.deepEqual(counted(w), [
    ['named', 'hole'],
    ['named', 'fit'],
  ]);
});

test("a radius typed in an object's code is counted, and one in a comment or a string is not", () => {
  const js = BOX_JS.replace(
    'return v.ops.subtract(',
    [
      'const peg = jscad.primitives.cylinder({ radius: 1.25, height: 4 }) // not counted twice: { radius: 1.25 }',
      "const said = 'cylinder({ radius: 1.5 })'",
      'return v.ops.subtract(',
    ].join('\n  '),
  );
  const r = inventory(workspace({ js }));
  assert.deepEqual(
    r.items.map((x) => [x.kind, x.file, x.name]),
    [['code', `${OBJ}/box.js`, 'radius: 1.25']],
  );
  assert.equal(r.places['projects/home'].code, 1);
  // a quote inside a regular expression after return hides nothing that follows it on the line
  const after = BOX_JS.replace(
    'return v.ops.subtract(',
    "const q = (s) => { if (s) return /'/.test(s); return jscad.primitives.cylinder({ radius: 1.25, height: 4 }) }\n  return v.ops.subtract(",
  );
  assert.deepEqual(
    inventory(workspace({ js: after })).items.map((x) => [x.kind, x.name]),
    [['code', 'radius: 1.25']],
  );
});

test('a variable beside a comment naming v.fixings is counted: only what is passed into a v.fixings call is moved', () => {
  // the template's own comment, "The pilots come from v.fixings", is kept; a pilot sized from a new variable is not
  // passed into v.fixings
  assert.match(BOX_JS, /The pilots come from v\.fixings/);
  const js = BOX_JS.replace(
    'return v.ops.subtract(',
    'const extra = jscad.primitives.cylinder({ radius: v.pilot_d / 2, height: v.height })\n  return v.ops.subtract(',
  );
  const w = workspace({
    js,
    variables: { pilot_d: { value: 2.5, unit: 'mm', rule: "Pilot for the lid's screws" } },
  });
  assert.deepEqual(counted(w), [['typed', 'pilot_d']]);
  // the same variable passed into a v.fixings call, directly or through a name the design gives it, is moved
  for (const pass of [
    "v.fixings.hole('M3', { kind: 'pilot', depth: v.pilot_d })",
    "const f = v.fixings, d = v.pilot_d\n  f.hole('M3', { depth: d })",
  ])
    assert.deepEqual(counted({ ...w, read: (f) => (f.endsWith('box.js') ? `${js}\n${pass}\n` : w.read(f)) }), []);
  // and named only in a comment or a string, or an object's key in a v.fixings call that shares a local's name, it is not
  for (const said of [
    '// v.fixings.hole(v.pilot_d)',
    "const s = 'v.fixings.hole(v.pilot_d)'",
    "const d = v.pilot_d\n  v.fixings.hole('M3', { d: 3 })",
  ])
    assert.deepEqual(counted({ ...w, read: (f) => (f.endsWith('box.js') ? `${js}\n${said}\n` : w.read(f)) }), [
      ['typed', 'pilot_d'],
    ]);
});

test("a workspace's rule set and an object's own rules are read", () => {
  const set = { name: 'home', rules: { lid_pilot: { value: 2.9, unit: 'mm', rule: 'A self-tapping pilot' } } };
  const r = inventory(
    workspace({
      rules: { own_pilot: { value: 2.9, unit: 'mm', rule: 'A self-tapping pilot for the lid' } },
      more: { 'rules/home.json': JSON.stringify(set) },
    }),
  );
  assert.deepEqual(r.items.map((x) => [x.place, x.kind, x.name]).sort(), [
    ['projects/home', 'typed', 'own_pilot'],
    ['rules', 'typed', 'lid_pilot'],
  ]);
});

test('what is no screw size stays uncounted: a depth, a multiple, another unit, a screwdriver', () => {
  const w = workspace({
    variables: {
      pilot_depth: { value: 8, unit: 'mm', rule: "Each post's pilot, deep enough for the bridge's screw" },
      walls: { value: '2 * x1c.line', unit: 'mm', rule: 'Round each pilot' },
      lean: { value: 5, unit: '°', rule: "The pilot's lean" },
      push: { value: 2, unit: 'mm', rule: 'A hole to push the magnet out with a small screwdriver' },
    },
  });
  assert.deepEqual(counted(w), []);
});

test("a package's code is read, its tests and the kit's own size tables are not", () => {
  const code =
    'export const peg = () => cylinder({ radius: 2.9 / 2, diameter: 3, height: 5 * 2 / 2 }) || { radius: 3 * k }\n';
  const text = {
    'packages/shapes/peg.mjs': code,
    'packages/shapes/test.mjs': code,
    'packages/shapes/test/peg.test.mjs': code,
    'packages/fixings/holes.mjs': code,
    'packages/rules/index.mjs': code,
    'packages/frames/rule-index.mjs': code,
  };
  const r = inventory({ files: Object.keys(text), read: (f) => text[f] });
  assert.deepEqual(
    r.items.map((x) => [x.place, x.kind, x.name]),
    [
      ['packages/shapes', 'code', 'radius: 2.9 / 2'],
      ['packages/shapes', 'code', 'diameter: 3'],
    ],
    'a diameter typed and halved is counted; a figure times something (3 * k) is worked out',
  );
});
