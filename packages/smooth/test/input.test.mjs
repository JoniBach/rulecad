// smooth() reads only what it can check (issue #412): a track without widths, or a clearance that is not a number, used
// to be straightened straight through a pad, and plain { x, y } points came back unchanged with no error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smooth, smoothCircuit } from '@rulecad/smooth';

const w = (x, y, width = 0.15, layer = 'top') => ({ route_type: 'wire', x, y, width, layer });
const route = [w(0, 0), w(2, 1), w(4, 0)];
const pad = { layer: 'top', net: 'B', shape: { circle: { x: 2, y: 0, r: 0.3 } } };

test('a track point without a width is refused, naming the track and the point', () => {
  const bare = route.map(({ width, ...p }) => p);
  assert.throws(() => smooth([{ route: bare, net: 'A' }], [pad]), /track 1, point 1 has no width/);
  const bad = [w(0, 0), w(2, 1, -0.2), w(4, 0)];
  assert.throws(() => smooth([{ route: bad, net: 'A' }], [pad]), /track 1, point 2 .*width/);
  const nan = [w(0, 0), w(2, 1), w(4, 0, NaN)];
  assert.throws(() => smooth([{ route: route }, { route: nan, net: 'A' }], [pad]), /track 2, point 3 .*width/);
});

test('a clearance or edge that is not a number of mm, 0 or more, is refused', () => {
  for (const clearance of [NaN, -1, Infinity, '0.1'])
    assert.throws(() => smooth([{ route, net: 'A' }], [pad], { clearance }), /clearance/, String(clearance));
  for (const edge of [NaN, -0.2])
    assert.throws(() => smooth([{ route, net: 'A' }], [pad], { edge }), /edge/, String(edge));
  assert.throws(
    () => smooth([{ route, net: 'A' }], [{ ...pad, clear: NaN }]),
    /obstacle 1 .*clear/,
    "an obstacle's own clear",
  );
  assert.equal(smooth([{ route, net: 'A' }], [pad], { clearance: 0, edge: 0 })[0].length, 3); // 0 is a clearance
});

test('tracks and obstacles that are not lists are refused in plain words', () => {
  assert.throws(() => smooth(undefined, []), /tracks must be a list/);
  assert.throws(() => smooth({ route }, []), /tracks must be a list/);
  assert.throws(() => smooth([{ route, net: 'A' }]), /obstacles must be a list/);
  assert.throws(() => smooth([{ route, net: 'A' }], pad), /obstacles must be a list/);
  assert.throws(() => smooth([route], []), /track 1 has no route/);
  assert.throws(() => smooth([{ route, net: 'A' }], [{ layer: 'top', shape: { square: 1 } }]), /obstacle 1 .*shape/);
  assert.throws(() => smoothCircuit({ type: 'pcb_board' }), /Circuit JSON/);
});

test('plain { x, y, width, layer } points are smoothed, and come back as they were given', () => {
  const plain = [
    { x: 0, y: 0, width: 0.15, layer: 'top' },
    { x: 1, y: 0.1, width: 0.15, layer: 'top' },
    { x: 2, y: -0.1, width: 0.15, layer: 'top' },
    { x: 3, y: 0, width: 0.15, layer: 'top' },
  ];
  const [out] = smooth([{ route: plain }], []);
  assert.deepEqual(out, [plain[0], plain[3]]);
  assert.equal(out[0], plain[0], 'the same point objects');
  // and still kept clear of a pad
  const round = route.map(({ route_type, ...p }) => p);
  assert.equal(smooth([{ route: round, net: 'A' }], [pad])[0].length, 3);
});

test('points in a format smooth cannot read are refused with the format it reads', () => {
  const pairs = [
    [0, 0],
    [2, 1],
    [4, 0],
  ];
  assert.throws(() => smooth([{ route: pairs }], []), /track 1, point 1 .*\{ x, y, width, layer \}/);
  assert.throws(
    () =>
      smooth(
        [
          {
            route: [
              { x: 0, y: 0 },
              { x: 1, y: 1 },
            ],
          },
        ],
        [],
      ),
    /no width/,
  );
  assert.throws(() => smooth([{ route: [{ x: 0, y: 0, width: 0.2 }, w(1, 1)] }], []), /point 1 has no layer/);
  assert.throws(() => smooth([{ route: [w(0, 0), w(1, NaN)] }], []), /point 2 .*x and y/);
});

test("the README's example for smooth() runs as written and prints what it says", async () => {
  const { readFile } = await import('node:fs/promises');
  const text = (await readFile(new URL('../README.md', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const block = [...text.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => /\bsmooth\(\[/.test(b));
  assert.ok(block, 'the README has an example calling smooth()');
  const body = block.replace(/^import \{ smooth \} from '@rulecad\/smooth';$/m, '');
  assert.notEqual(body, block, 'the example imports smooth from the package');
  const logged = [];
  new Function('smooth', 'console', body)(smooth, { log: (v) => logged.push(v) });
  const said = block.match(/^\/\/ (\[.*\]):/m);
  assert.ok(said, 'the example says what it prints');
  assert.deepEqual(logged, [JSON.parse(said[1].replace(/\s/g, ''))]);
});

test('a refusal is a plain message even for values that cannot be shown, and stays short', () => {
  const loop = {};
  loop.self = loop;
  assert.throws(() => smooth(loop, []), /^Error: smooth: tracks must be a list/);
  assert.throws(() => smooth([{ route, net: 'A' }], [pad], { clearance: 1n }), /clearance must be a number of mm/);
  assert.throws(
    () => smooth({ a: 'x'.repeat(500) }, []),
    (e) => /tracks must be a list/.test(e.message) && e.message.length < 200,
  );
  // a clear of null is no clear of its own, as everywhere else in smooth: the default clearance applies
  assert.equal(smooth([{ route, net: 'A' }], [{ ...pad, clear: null }])[0].length, 3);
});
