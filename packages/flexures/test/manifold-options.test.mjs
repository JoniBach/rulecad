// The plane's geometry gives manifold-3d's loader an options object with no prototype, and loads it once (issue #779).
// The loader (made by Emscripten) asks the object it is given for its options, where its .wasm file is among them;
// given nothing, it made a plain {}, so code that set Object.prototype.locateFile (a design in cad's sandbox, which
// shares the process) could make it read any file and see the bytes. Here every option the loader reads is a getter
// on Object.prototype that notes it was asked: none is. And ready() loads the WASM once, however often it is called.
// Then what the plane asks of version 4 of manifold-3d (issue #1049): loops read whichever way round they run, outlines
// with their true corners only, and version 3 refused by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { ready, area, all, union, grow, solidOf } from '../plane.mjs';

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
