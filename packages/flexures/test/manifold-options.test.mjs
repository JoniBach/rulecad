// The plane's geometry gives manifold-3d's loader an options object with no prototype, and loads it once (issue #779).
// The loader (made by Emscripten) asks the object it is given for its options, where its .wasm file is among them;
// given nothing, it made a plain {}, so code that set Object.prototype.locateFile (a design in cad's sandbox, which
// shares the process) could make it read any file and see the bytes. Here every option the loader reads is a getter
// on Object.prototype that notes it was asked: none is. And ready() loads the WASM once, however often it is called.
// Then what the plane asks of version 4 of manifold-3d (issue #1049): loops read whichever way round they run, outlines
// with their true corners only, version 3 refused by name, a corner that is not a finite number refused too, and
// rounded inside corners with no crack or film left beside them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import jscad from '@jscad/modeling';
import { ready, area, all, union, grow, shrink, rounded, solidOf } from '../plane.mjs';
import { readSpec, layOut } from '../lamina.mjs';
import { flexureMaterial } from '@rulecad/flexures';

const OPTIONS = [
  'locateFile',
  'wasmBinary',
  'instantiateWasm',
  'print',
  'printErr',
  'preRun',
  'preInit',
  'postRun',
  'onRuntimeInitialized',
  'onAbort',
  'noExitRuntime',
  'noInitialRun',
  'arguments',
  'thisProgram',
  'wasmMemory',
  'setStatus',
  'monitorRunDependencies',
  'calledRun',
];

test('the plane asks nothing of Object.prototype when it loads manifold-3d, and loads it once', async () => {
  const asked = [],
    loads = [];
  const instantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = function (...a) {
    loads.push(1);
    return Reflect.apply(instantiate, this, a);
  };
  for (const n of OPTIONS)
    Object.defineProperty(Object.prototype, n, {
      configurable: true,
      get() {
        asked.push(n);
        return n === 'locateFile' ? () => '/not/the/wasm/file' : undefined;
      },
    });
  let first, again;
  try {
    [first, again] = await Promise.all([ready(), ready()]);
  } finally {
    for (const n of OPTIONS) delete Object.prototype[n];
    WebAssembly.instantiate = instantiate;
  }
  assert.deepEqual(asked, [], 'no option was taken from Object.prototype');
  assert.equal(loads.length, 1, 'the WASM is loaded once, and kept');
  assert.equal(first, again);
  assert.equal(await ready(), first);
  assert.ok(
    Math.abs(
      area([
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
        ],
      ]) - 4,
    ) < 1e-9,
    'and works',
  );
});

const square = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];

test('an outline drawn clockwise is as solid as one drawn the other way', async () => {
  await ready();
  const clockwise = [square.toReversed()],
    near = (got, want, what) => assert.ok(Math.abs(got - want) < 1e-6, `${what}: ${got}, not ${want}`);
  near(area([square]), 100, 'anticlockwise');
  near(area(clockwise), 100, 'clockwise');
  near(area(all([clockwise])), 100, "a design's shape, read");
  near(area(union([clockwise, [square.map(([x, y]) => [x + 5, y])]])), 150, 'joined to one drawn the other way');
  const top = Math.max(...solidOf(clockwise, 3).polygons.flatMap((p) => p.vertices.map((v) => v[2])));
  near(top, 3, 'the height of its solid');
});

test('an outline comes back with its true corners only', async () => {
  await ready();
  // a 10 mm square drawn as ten strips of two triangles each, as a flexure's top faces come
  const strips = Array.from({ length: 10 }, (_, i) => [
    [
      [i, 0],
      [i + 1, 0],
      [i + 1, 10],
    ],
    [
      [i, 0],
      [i + 1, 10],
      [i, 10],
    ],
  ]).flat();
  const joined = union([strips]);
  assert.deepEqual(
    joined.map((l) => l.length),
    [4],
    'joined: the four corners',
  );
  const grown = grow(strips, 1);
  assert.deepEqual(
    grown.map((l) => l.length),
    [20],
    'grown by 1 mm: five points round each corner, none along a side',
  );
});

test('version 3 of manifold-3d is refused by name, not run', () => {
  // (a stand-in for version 3: its CrossSection has no nonZero)
  const old = `data:text/javascript,${encodeURIComponent('export default async () => ({ setup() {}, CrossSection: class {} });')}`,
    hooks = `data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => s === 'manifold-3d' ? { url: ${JSON.stringify(old)}, shortCircuit: true } : next(s, c);`)}`;
  const code = `
    import { register } from 'node:module';
    register(${JSON.stringify(hooks)});
    const { ready } = await import(${JSON.stringify(new URL('../plane.mjs', import.meta.url).href)});
    await ready().then(
      () => console.log('taken'),
      (e) => console.log(e.code, e.message),
    );`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 60_000 });
  assert.match(r.stdout, /^lamina\.manifold .*needs? manifold-3d 4.*npm install manifold-3d@4/, r.stdout + r.stderr);
});

test('every square corner grows round in the same steps, however the square is turned', async () => {
  await ready();
  const counts = new Set();
  for (let d = 0; d < 90; d++) {
    const c = Math.cos((d * Math.PI) / 180),
      s = Math.sin((d * Math.PI) / 180);
    counts.add(grow([square.map(([x, y]) => [c * x - s * y, s * x + c * y])], 1)[0].length);
  }
  assert.deepEqual([...counts], [20], 'five points round each of the four corners');
});

test('a shape with a corner that is not a finite number is refused, not left out', async () => {
  await ready();
  const refused = (fn, what) => assert.throws(fn, { code: 'lamina.shape', message: /must be a finite number/ }, what);
  for (const bad of [NaN, Infinity, -Infinity]) {
    const corners = [[bad, 0], ...square.slice(1)];
    refused(() => all([[corners]]), `loops, ${bad}`);
    refused(() => all([[square, corners]]), `loops beside a good one, ${bad}`);
    refused(() => all(jscad.primitives.polygon({ points: corners })), `a JSCAD shape, ${bad}`);
    refused(() => area([corners]), `an outline measured, ${bad}`);
    refused(() => solidOf([corners], 3), `an outline printed, ${bad}`);
  }
  const { geom3, poly3 } = jscad.geometries,
    top = (z, x) => poly3.create([...square.slice(1), [x, 10]].map(([px, py]) => [px, py, z]));
  refused(() => all(geom3.create([top(3, 0), top(3, NaN)])), 'a prism, one face');
});

// Two leaves growing out of a block at any slant: where a round runs into a leaf's side, or the two rounds meet
const seeded = (seed) => {
  let s = seed;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const leaf = () => {
    const y = next() * 8 - 4,
      a = (next() - 0.5) * 2.4,
      long = 12 + next() * 10,
      t = 0.6 + next();
    return [
      [0, -t / 2],
      [long, -t / 2],
      [long, t / 2],
      [0, t / 2],
    ].map(([u, v]) => [Math.cos(a) * u - Math.sin(a) * v - 1, y + Math.sin(a) * u + Math.cos(a) * v]);
  };
  const block = [
    [-10, -10],
    [0, -10],
    [0, 10],
    [-10, 10],
  ];
  return () => {
    const r = 0.3 + next() * 3.5;
    return { r, loops: union([[block], [leaf()], [leaf()]]) };
  };
};
// The sharpest an outline turns at a corner (degrees): near 180 where it doubles back on itself, at a crack's end
const sharpest = (shape) =>
  Math.max(
    ...shape.flatMap((l) =>
      l.map((q, i) => {
        const p = l.at(i - 1),
          n = l[(i + 1) % l.length],
          [ax, ay, bx, by] = [q[0] - p[0], q[1] - p[1], n[0] - q[0], n[1] - q[1]];
        return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180) / Math.PI;
      }),
    ),
  );

test('rounding the inside corners leaves no crack and no film beside a round', async () => {
  await ready();
  const shape = seeded(11);
  let r, loops;
  for (let k = 0; k < 200; k++) {
    ({ r, loops } = shape());
    const got = rounded(loops, r),
      turns = sharpest(got);
    assert.ok(turns < 150, `shape ${k}, rounded to ${r.toFixed(2)} mm, turns ${turns.toFixed(1)} degrees at a corner`);
    const by = Math.abs(area(got) - area(shrink(grow(loops, r), r, 'Round')));
    assert.ok(by < 0.01, `shape ${k}: taking them out moves ${by} mm² of it`);
  }
  // and a mechanism's frame is rounded so
  const other = seeded(11);
  for (let k = 0; k < 40; k++) {
    ({ r, loops } = other());
    const mech = readSpec({
      height: 6,
      gap: 0.3,
      round: r,
      material: flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
      ground: [loops],
    });
    const turns = sharpest(layOut(mech).parts.ground.shape);
    assert.ok(turns < 150, `frame ${k}, rounded to ${r.toFixed(2)} mm, turns ${turns.toFixed(1)} degrees at a corner`);
  }
});
