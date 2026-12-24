// The fixings migration's guard: screw dimensions typed by hand are counted by place (scripts/fixings-inventory.mjs)
// and held to the count recorded in test/fixings-inventory.json. A count that rises fails, naming what was added; one
// that falls fails too, until the record is lowered with it, so each migration step writes down what it moved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  inventory,
  against,
  kindOf,
  codeSizes,
  filesOf,
  RECORD,
  ROOT,
  DELIBERATE,
  SWEPT,
} from '../scripts/fixings-inventory.mjs';

const record = JSON.parse(fs.readFileSync(RECORD, 'utf8'));

test('the screw dimensions typed by hand are as many as recorded, place by place', () => {
  const now = inventory(),
    moved = against(now, record);
  const said = moved.map(({ place, kind, was, now: is }) =>
    is > was
      ? `${place}: ${is - was} more ${kind} (${now.items
          .filter((x) => x.place === place && x.kind === kind)
          .map((x) => `${x.block || x.file.split('/').pop()} ${x.name}`)
          .join(', ')}): name the thread through v.fixings instead`
      : `${place}: ${was - is} fewer ${kind}, well done: lower the record with node scripts/fixings-inventory.mjs --record`,
  );
  assert.deepEqual(said, []);
});

// (The counts of 2026-11-14 were asserted here as ceilings; the record has since fallen to zero and the test above fails
// on any rise, so they are gone. The ways a size can be typed are seeded in fixings-inventory-seeds.test.mjs.)
test('chapter 15 reads v.fixings: its plate names M4 countersinks through it, and is not a typed screw', () => {
  assert.ok(
    !inventory().items.some((x) => x.block === 'projects/fix/objects/plate.json'),
    'a design that passes its variables into v.fixings is moved',
  );
});

test('a typed 2.9 is caught: as a named pilot, a thread set read by hand, or a bare pilot', () => {
  assert.equal(kindOf({ value: 2.9, unit: 'mm', rule: 'An M3 self-tapping pilot' }), 'named');
  assert.equal(kindOf({ value: 'm3.clearance + x1c.hole_comp', unit: 'mm', rule: 'The screw passes' }), 'reads');
  assert.equal(kindOf({ value: 2.9, unit: 'mm', rule: 'A self-tapping pilot' }), 'typed');
  assert.equal(kindOf({ value: '6-32', rule: 'Its thread' }), null, 'a value is not a rule');
  assert.equal(kindOf({ value: 20, unit: 'mm', rule: 'Radius of the bolt circle' }), null, 'a layout is not a screw');
  assert.equal(kindOf({ value: 12, unit: 'mm', rule: 'Half the M12-wide slot' }), 'named');
  // one more in a design: the count rises, by name, at that place
  const files = filesOf(ROOT),
    extra = 'examples/bench/projects/bench/objects/added.json';
  const read = (f) =>
    f === extra
      ? JSON.stringify({
          name: 'added',
          variables: { pilot: { value: 2.9, unit: 'mm', rule: 'A self-tapping pilot for the lid' } },
        })
      : fs.readFileSync(`${ROOT}/${f}`, 'utf8');
  const rose = against(inventory({ files: [...files, extra], read }), record).filter((x) => x.now > x.was);
  assert.deepEqual(
    rose.map((x) => [x.place, x.kind, x.now - x.was]),
    [['examples/bench/projects/bench', 'typed', 1]],
  );
  // and in a document, a JSON block for an object
  const doc = 'docs/added.md',
    text =
      '# Added\n\n```json projects/x/objects/y.json\n{ "variables": { "hole": { "value": 2.9, "unit": "mm", "rule": "M3 pilot" } } }\n```\n';
  const inDoc = against(
    inventory({ files: [...files, doc], read: (f) => (f === doc ? text.replace(/\n/g, '\r\n') : read(f)) }),
    record,
  ).filter((x) => x.now > x.was);
  assert.deepEqual(
    inDoc.map((x) => [x.place, x.kind]),
    [['docs/added.md', 'named']],
    'with Windows line endings too',
  );
});

test('a screw size kept on purpose has its reason, names a variable still in its file, and is counted nowhere', () => {
  const r = inventory(),
    keeps = (d) =>
      r.deliberate.some((x) => x.file === d.file && x.name === d.name && (x.block || '') === (d.block || ''));
  for (const d of DELIBERATE) {
    assert.ok(typeof d.why === 'string' && d.why.length > 40, `${d.file} ${d.name}: give the reason it stays typed`);
    const text = fs.readFileSync(`${ROOT}/${d.file}`, 'utf8').replace(/\r\n/g, '\n');
    // (a figure in code, as written: still there)
    if (/\.m?js$/.test(d.file)) {
      assert.ok(
        codeSizes(text).filter((x) => x.name === d.name).length >= (d.count ?? 1),
        `${d.file} has no ${d.name}: take it out of DELIBERATE`,
      );
      continue;
    }
    // (a document's JSON block, by its path: the block is still there and holds the value as a rule or a variable)
    const o = d.block
      ? JSON.parse(
          text.match(
            new RegExp('^```json[ \\t]+' + d.block.replace(/[.]/g, '\\.') + '[^\\n]*\\n([\\s\\S]*?)^```', 'm'),
          )?.[1] ?? 'null',
        )
      : JSON.parse(text);
    const v = o?.variables?.[d.name] || o?.rules?.[d.name];
    assert.ok(v, `${d.file}${d.block ? ` ${d.block}` : ''} has no ${d.name}: take it out of DELIBERATE`);
    // (an entry keeps its variable, or names one the inventory would not count anyway, kept in case its rule changes)
    assert.ok(
      keeps(d) || kindOf(v, d.name) === null,
      `${d.file} ${d.name}: the entry keeps nothing the inventory counts`,
    );
  }
  for (const s of SWEPT)
    assert.ok(
      fs.existsSync(`${ROOT}/${s.place}`) && s.why.length > 40,
      `${s.place}: a place swept, with what was found there`,
    );
  // a bought board's own hole size in a document's rule set (chapter 17's rules/rpi4.json) is kept by its block: the
  // same name in another block of the same document is counted
  assert.deepEqual(
    r.deliberate.filter((x) => x.name === 'mount_hole_diameter').map((x) => [x.place, x.block, x.value]),
    [['packages/cad/EXAMPLES.md', 'rules/rpi4.json', 2.7]],
  );
  const doc = 'packages/cad/EXAMPLES.md',
    other =
      '\n## Another\n\n```json rules/other-board.json\n{ "rules": { "mount_hole_diameter": { "value": 2.7, "unit": "mm", "rule": "The mounting holes, for M2.5 screws" } } }\n```\n';
  const readDoc = (f) => fs.readFileSync(`${ROOT}/${f}`, 'utf8') + (f === doc ? other : '');
  assert.deepEqual(
    against(inventory({ files: filesOf(ROOT), read: readDoc }), record).map((x) => [x.place, x.kind, x.now - x.was]),
    [[doc, 'named', 1]],
  );
  assert.ok(!r.items.some((x) => DELIBERATE.some((d) => d.file === x.file && d.name === x.name)));
  // the same variable in another object is counted: the reason is for that one place
  const files = filesOf(ROOT),
    extra = 'examples/bench/projects/bench/objects/added.json';
  const read = (f) =>
    f === extra
      ? JSON.stringify({ name: 'added', variables: { hole_d: { value: 2.1, unit: 'mm', rule: 'For M2 screws' } } })
      : fs.readFileSync(`${ROOT}/${f}`, 'utf8');
  assert.deepEqual(
    against(inventory({ files: [...files, extra], read }), record).map((x) => [x.place, x.kind, x.now - x.was]),
    [['examples/bench/projects/bench', 'named', 1]],
  );
});

// Hardening 10.110 (#873): every way a size can be typed in code is caught, and a design that reads its sizes through
// destructuring or a chain of its own names is not flagged.
const BOX_DIR = 'packages/create-rulecad/template/projects/home/objects';
function boxWith(js, variables = {}) {
  const box = JSON.parse(fs.readFileSync(`${ROOT}/${BOX_DIR}/box.json`, 'utf8'));
  const text = {
    'projects/home/objects/box.json': JSON.stringify({ ...box, variables: { ...box.variables, ...variables } }),
    'projects/home/objects/box.js': js,
  };
  return { files: Object.keys(text), read: (f) => text[f] ?? null };
}
const codeIn = (text) =>
  inventory({ files: Object.keys(text), read: (f) => text[f] ?? null }).items.map((x) => [x.place, x.kind, x.name]);

test('a size typed with a short key, d: or r:, is caught', () => {
  assert.deepEqual(
    codeIn({ 'packages/shapes/peg.mjs': 'export const peg = () => cylinder({ r: 1.25, height: 4 })\n' }),
    [['packages/shapes', 'code', 'r: 1.25']],
  );
  assert.deepEqual(codeIn({ 'projects/home/objects/peg.js': 'export const hole = () => circle({ d: 2.9 })\n' }), [
    ['projects/home', 'code', 'd: 2.9'],
  ]);
  // a short key read from a variable, or a size outside a screw's range, is not
  assert.deepEqual(codeIn({ 'packages/shapes/peg.mjs': 'cylinder({ r: v.pilot / 2, d: 40 })\n' }), []);
});

test('a size typed as a default parameter is caught', () => {
  assert.deepEqual(
    codeIn({
      'packages/shapes/peg.mjs': 'export const peg = (radius = 1.25, height = 4) => cylinder({ radius, height })\n',
    }),
    [['packages/shapes', 'code', 'radius = 1.25']],
  );
  assert.deepEqual(
    codeIn({
      'packages/shapes/peg.mjs':
        'export function pilot(h, pilot_d = 2.5) { return cylinder({ radius: pilot_d / 2, height: h }) }\n',
    }),
    [['packages/shapes', 'code', 'pilot_d = 2.5']],
  );
});

test('a size held in a const and read as a radius or a diameter is caught', () => {
  const js = 'const SMALL = 2.5, H = 4\nexport const peg = () => cylinder({ radius: SMALL / 2, height: H })\n';
  assert.deepEqual(codeIn({ 'packages/shapes/peg.mjs': js }), [['packages/shapes', 'code', 'radius: SMALL / 2']]);
  // a const whose name says it is a hole is counted where it is typed, read or not
  assert.deepEqual(codeIn({ 'packages/shapes/peg.mjs': 'const PILOT_D = 2.5\n' }), [
    ['packages/shapes', 'code', 'PILOT_D = 2.5'],
  ]);
  assert.deepEqual(
    codeIn({ 'packages/shapes/peg.mjs': 'let r = 1.45\nexport const peg = () => cylinder({ radius: r })\n' }),
    [['packages/shapes', 'code', 'radius: r']],
  );
  // each figure so held is counted once, where it is typed, however often it is read
  assert.deepEqual(
    codeIn({ 'packages/shapes/peg.mjs': 'const P = 2.9\nhole({ diameter: P })\ncylinder({ diameter: P })\n' }).length,
    1,
  );
  // a const that is no screw's size (a length, read as a height) is not
  assert.deepEqual(codeIn({ 'packages/shapes/peg.mjs': 'const L = 8\ncylinder({ height: L, radius: v.r })\n' }), []);
});

test('a literal screw table in a package is caught', () => {
  assert.deepEqual(
    codeIn({ 'packages/shapes/screws.mjs': 'export const M3 = { clearance: 3.4, pilot: 2.5, head: 5.5 }\n' }),
    [
      ['packages/shapes', 'code', 'clearance: 3.4'],
      ['packages/shapes', 'code', 'pilot: 2.5'],
    ],
  );
});

test("the docs' own demos are read with the rest", () => {
  assert.deepEqual(codeIn({ 'docs/src/demos/peg.mjs': 'export const peg = () => cylinder({ radius: 1.25 })\n' }), [
    ['docs/src', 'code', 'radius: 1.25'],
  ]);
  assert.deepEqual(codeIn({ 'docs/src/demos/screws.mjs': "import m3 from '@rulecad/rules/m3.json'\n" }), [
    ['docs/src', 'table', 'm3'],
  ]);
  // and as the module made from the set (issue #508), which is how the kit's own packages import them now
  assert.deepEqual(codeIn({ 'docs/src/demos/screws.mjs': "import m3 from '@rulecad/rules/m3.mjs'\n" }), [
    ['docs/src', 'table', 'm3'],
  ]);
  assert.deepEqual(
    codeIn({ 'docs/src/demos/screws.mjs': "import m3 from '@rulecad/rules/m3.json' with { type: 'json' };\n" }),
    [['docs/src', 'table', 'm3']],
  );
  // and imported when it is asked for, as the rule set indexes do (issue #509): a set loaded by hand is a table too
  assert.deepEqual(
    codeIn({ 'docs/src/demos/screws.mjs': "const m3 = (await import('@rulecad/rules/m3.mjs')).default\n" }),
    [['docs/src', 'table', 'm3']],
  );
  assert.deepEqual(
    codeIn({ 'packages/shapes/sets.mjs': "export const M3 = { load: () => import('@rulecad/rules/m3.mjs') }\n" }),
    [['packages/shapes', 'table', 'm3']],
  );
  // (the generated indexes are not: each reads its sets by name, with no figure of its own)
  assert.deepEqual(
    codeIn({
      'packages/frames/rule-index.mjs': '  "m3": { part: "thread", load: () => import(\'@rulecad/rules/m3.mjs\') },\n',
    }),
    [],
  );
});

test('a design reading its sizes through destructuring or a chain of names it gives them is not flagged', () => {
  const pilot = { thick: { value: 2.5, unit: 'mm', rule: "Pilot for the lid's screws" } };
  const counted = (body) =>
    inventory(boxWith(`export function main (v) {\n  ${body}\n}\n`, pilot)).items.map((x) => [x.kind, x.name]);
  // (not passed into v.fixings: counted, so the cases below are moved by what they pass, not by chance)
  assert.deepEqual(counted('const { thick } = v\n  return cylinder({ radius: thick / 2 })'), [['typed', 'thick']]);
  for (const body of [
    "const { thick } = v\n  return v.fixings.hole('M3', { depth: thick })",
    "const { thick: t, height = 3 } = v\n  return v.fixings.hole('M3', { depth: t + height })",
    "const { width, thick } = v, f = v.fixings\n  return f.hole('M3', { depth: thick })",
    "const t = v.thick\n  const u = t + 1\n  const w = u * 2\n  return v.fixings.hole('M3', { depth: w })",
  ])
    assert.deepEqual(counted(body), [], body);
  // a destructured name that is not passed stays counted
  assert.deepEqual(counted("const { thick, width } = v\n  return v.fixings.hole('M3', { depth: width })"), [
    ['typed', 'thick'],
  ]);
});

test('a size typed short, as a radius named in camel case, or read by a key written short, is caught', () => {
  // (pilotR = 1.25 is a 2.5 mm hole: a radius, though its name ends in a capital R)
  assert.deepEqual(codeIn({ 'packages/shapes/peg.mjs': 'const pilotR = 1.25\n' }), [
    ['packages/shapes', 'code', 'pilotR = 1.25'],
  ]);
  assert.deepEqual(
    codeIn({ 'packages/shapes/peg.mjs': 'export const peg = (r = 1.25) => cylinder({ r, height: 3 })\n' }),
    [['packages/shapes', 'code', '{ r }']],
  );
  assert.deepEqual(codeIn({ 'packages/shapes/peg.mjs': 'const d = 2.9\nexport const peg = () => hole({ d })\n' }), [
    ['packages/shapes', 'code', '{ d }'],
  ]);
  // a call whose name only holds a hole word inside another word (spin, string) makes no round, and a short name
  // passed by position is no key
  assert.deepEqual(codeIn({ 'packages/shapes/peg.mjs': 'spin({ r: 3 })\nconst d = 2\nfmt(x, d, 1)\n' }), []);
});

test('a design that takes v.fixings apart from v passes its sizes through it', () => {
  const pilot = { thick: { value: 2.5, unit: 'mm', rule: "Pilot for the lid's screws" } };
  const counted = (body) =>
    inventory(boxWith(`export function main (v) {\n  ${body}\n}\n`, pilot)).items.map((x) => [x.kind, x.name]);
  for (const body of [
    "const { fixings, thick } = v\n  return fixings.hole('M3', { depth: thick })",
    "const { fixings: f, thick } = v\n  return f.hole('M3', { depth: thick })",
  ])
    assert.deepEqual(counted(body), [], body);
});
