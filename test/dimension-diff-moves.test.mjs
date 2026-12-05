// The dimension diff (scripts/dimension-diff.mjs) sees what moves, not only what grows or shrinks: a part slid
// across the bed, a hole drawn 1 mm further along, a part placed elsewhere in an assembly. Each gives a row, so a
// refactor that is meant to move nothing (--fail) is stopped when it moves a hole. The last two tests build the
// template's box and its lidded-box assembly, from a copy of the template in the system's temporary folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, measure, measureAssembly, compare, run } from '../scripts/dimension-diff.mjs';

// One object, measured two ways, compared as if built at two commits
const diff = (x, y, id = 'w/p/o') =>
  compare(
    { objects: [{ id, key: 'a' }], measures: new Map([[id, x]]) },
    { objects: [{ id, key: 'b' }], measures: new Map([[id, y]]) },
  ).rows;

// A tetrahedron with its corner at `at`, faces turned outwards
const tetrahedron = ([x, y, z]) => {
  const p = [
    [x, y, z],
    [x + 10, y, z],
    [x, y + 10, z],
    [x, y, z + 10],
  ];
  return [
    [p[0], p[2], p[1]],
    [p[0], p[1], p[3]],
    [p[0], p[3], p[2]],
    [p[1], p[2], p[3]],
  ];
};
const built = (triangles) => ({ entries: [], values: {}, parts: [{ name: 'body', triangles }] });

test('a part slid 5 mm is a row, though its volume and size are the same', () => {
  const was = measure(built(tetrahedron([0, 0, 0]))),
    now = measure(built(tetrahedron([5, 0, 0])));
  assert.equal(was.parts.body.volume, now.parts.body.volume);
  assert.deepEqual(was.parts.body.size, now.parts.body.size);
  const rows = diff(was, now);
  assert.ok(
    rows.some((r) => r.what === 'part body moved (mm)' && r.from === '0 × 0 × 0' && r.to === '5 × 0 × 0'),
    JSON.stringify(rows),
  );
  assert.ok(rows.some((r) => r.what === 'part body centre (mm)'));
  assert.deepEqual(diff(was, measure(built(tetrahedron([0, 0, 0])))), [], 'the same part is no row');
});

// A closed box from (x0, y0, z0) to (x1, y1, z1), faces turned outwards
const block = (x0, y0, z0, x1, y1, z1) => {
  const c = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  const quad = (a, b, d, e) => [
    [c(a), c(b), c(d)],
    [c(a), c(d), c(e)],
  ];
  return [
    ...quad(0, 2, 3, 1),
    ...quad(4, 5, 7, 6),
    ...quad(0, 1, 5, 4),
    ...quad(2, 6, 7, 3),
    ...quad(0, 4, 6, 2),
    ...quad(1, 3, 7, 5),
  ];
};

test('a part turned a quarter turn about its centre is a row, though its box and centre stay where they were', () => {
  // a square plate with a rib across it along x, then along y
  const plate = block(0, 0, 0, 20, 20, 10),
    alongX = measure(built([...plate, ...block(0, 7.5, 10, 20, 12.5, 15)])),
    alongY = measure(built([...plate, ...block(7.5, 0, 10, 12.5, 20, 15)]));
  assert.equal(alongX.parts.body.volume, 4500);
  assert.deepEqual(alongX.parts.body.size, alongY.parts.body.size);
  assert.deepEqual(alongX.parts.body.at, alongY.parts.body.at);
  assert.deepEqual(alongX.parts.body.centre, alongY.parts.body.centre);
  assert.deepEqual(
    diff(alongX, alongY).map((r) => r.what),
    ['part body spread (mm²)'],
  );
  // spread: how the volume lies about its centre (xx, yy, zz, xy, xz, yz, mm²): a 20 mm block's length gives 20²/12
  assert.deepEqual(measure(built(block(0, 0, 0, 20, 10, 10))).parts.body.spread, [33.3333, 8.3333, 8.3333, 0, 0, 0]);
});

test('a part turned a quarter turn in an assembly is a row, though its box and centre stay where they were', () => {
  // the same ribbed plate placed with its rib along x, then turned so the rib runs along y
  const plate = block(0, 0, 0, 20, 20, 10),
    placed = (rib) => measureAssembly({ parts: [{ name: 'plate.body', triangles: [...plate, ...rib] }] }),
    alongX = placed(block(0, 7.5, 10, 20, 12.5, 15)),
    alongY = placed(block(7.5, 0, 10, 12.5, 20, 15));
  assert.deepEqual(alongX.parts['plate.body'].centre, alongY.parts['plate.body'].centre);
  assert.deepEqual(
    diff(alongX, alongY, 'w/p/assemblies/a').map((r) => r.what),
    ['part plate.body spread (mm²)'],
  );
});

test("a hole's direction and other words v.fixings drew are kept in its line", () => {
  const m = measure({
    entries: [],
    values: {},
    parts: [],
    fixings: [{ code: 'hole.printable', values: { into: '-z', point: 0, count: 4, through: false } }],
  });
  assert.deepEqual(m.fixings, ['hole.printable: {"into":"-z","point":0,"count":4,"through":false}']);
  const turned = measure({
    entries: [],
    values: {},
    parts: [],
    fixings: [{ code: 'hole.printable', values: { into: '+x', point: 0, count: 4, through: false } }],
  });
  assert.equal(diff(m, turned).length, 2, 'a hole turned from down to along x is a row');
});

// A copy of the template workspace, with an edit, that the script's workers build from this checkout's packages
function template(edit) {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-dd-moves-'));
  fs.cpSync(path.join(ROOT, 'packages/create-rulecad/template'), ws, {
    recursive: true,
    filter: (f) => !/[\\/](\.cache|node_modules|exports|\.preview)$/.test(f),
  });
  fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module', private: true }));
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(ws, 'node_modules'), 'junction');
  edit?.(ws);
  return ws;
}
const change = (ws, file, from, to) => {
  const f = path.join(ws, 'projects/home', file),
    was = fs.readFileSync(f, 'utf8');
  assert.ok(was.includes(from), `${file} holds ${from}`);
  fs.writeFileSync(f, was.replace(from, to));
};
// Builds the copies' objects with the script's own workers, and compares each with the first copy's
async function builds(names, ...edits) {
  const wss = [template(), ...edits.map(template)];
  try {
    const got = [];
    for (const ws of wss) got.push(await run(ROOT, path.relative(ROOT, ws), names, () => {}, 100000));
    return got.map((m) => (n) => {
      const r = m.get(n);
      assert.ok(r && !r.error, `${n} builds: ${JSON.stringify(r)}`);
      return r;
    });
  } finally {
    for (const ws of wss) {
      fs.unlinkSync(path.join(ws, 'node_modules'));
      fs.rmSync(ws, { recursive: true, force: true });
    }
  }
}

test("the template box with its pilots drawn 1 mm along, or a size smaller, gives a row, and --fail's rows aren't empty", async () => {
  const [was, moved, smaller] = await builds(
    ['home/box'],
    (ws) => change(ws, 'objects/box.js', 'at: [x, y, v.height]', 'at: [x + 1, y + 1, v.height]'),
    (ws) => change(ws, 'objects/box.js', "v.fixings.hole('M3'", "v.fixings.hole('M2.5'"),
  );
  const a = was('home/box'),
    rows = diff(a, moved('home/box'));
  assert.ok(
    rows.some((r) => r.what === 'part body centre (mm)'),
    `moved pilots give a centre row: ${JSON.stringify(rows)}`,
  );
  assert.ok(
    a.fixings.some((f) => f.includes('"into":"-z"')),
    'the pilots go down from the top face',
  );
  const less = diff(a, smaller('home/box'));
  assert.ok(less.some((r) => r.what === 'part body volume (mm³)'));
  assert.ok(less.some((r) => r.what === 'v.fixings drew'));
});

test('a part placed elsewhere in an assembly gives a row', async () => {
  const [was, moved] = await builds(['assembly:home/lidded-box'], (ws) =>
    change(ws, 'assemblies/lidded-box.json', '"at": [0, 0, "box.height"]', '"at": [5, 0, "box.height"]'),
  );
  const a = was('assembly:home/lidded-box');
  assert.ok(a.parts['lid.body'] && a.parts['box.body'], `each placed part is measured: ${Object.keys(a.parts)}`);
  const rows = diff(a, moved('assembly:home/lidded-box'), 'w/home/assemblies/lidded-box');
  assert.ok(
    rows.some((r) => r.what === 'part lid.body moved (mm)'),
    `the lid moved: ${JSON.stringify(rows.map((r) => r.what))}`,
  );
  assert.ok(!rows.some((r) => r.what.startsWith('part box.body')), 'the box did not');
});
