// ops('manifold') gives manifold-3d's loader an options object with no prototype, and loads it once (issue #779). The
// loader (made by Emscripten) asks the object it is given for its options, where its .wasm file is among them; given
// nothing, it made a plain {}, so code that set Object.prototype.locateFile (a design in cad's sandbox, which shares
// the process) could make it read any file and see the bytes. Here every option the loader reads is a getter on
// Object.prototype that notes it was asked: none is. And the .wasm file is read once, however many times ops is called.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import jscad from '@jscad/modeling';
import { ops } from '@rulecad/shapes';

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

test("ops('manifold') asks nothing of Object.prototype, and loads its WASM once", async () => {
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
  let a, b;
  try {
    a = await ops('manifold');
    b = await ops('manifold');
  } finally {
    for (const n of OPTIONS) delete Object.prototype[n];
    WebAssembly.instantiate = instantiate;
  }
  assert.deepEqual(asked, [], 'no option was taken from Object.prototype');
  assert.equal(loads.length, 1, 'the WASM is loaded once, and kept');
  const { cuboid } = jscad.primitives;
  const u = b.union(cuboid({ size: [2, 2, 2] }), cuboid({ size: [2, 2, 2], center: [1, 0, 0] }));
  assert.equal(b.stats.fallbacks, 0, "and works: the union is Manifold's");
  assert.ok(jscad.measurements.measureVolume(u) > 11.9);
  assert.equal(a.stats.ops, 0, 'each ops() keeps its own count');
});

test('version 3 of manifold-3d is refused by name, not run (issue #1049)', () => {
  // (a stand-in for version 3: its CrossSection has no nonZero)
  const old = `data:text/javascript,${encodeURIComponent('export default async () => ({ setup() {}, CrossSection: class {} });')}`,
    hooks = `data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => s === 'manifold-3d' ? { url: ${JSON.stringify(old)}, shortCircuit: true } : next(s, c);`)}`;
  const code = `
    import { register } from 'node:module';
    register(${JSON.stringify(hooks)});
    const { ops } = await import(${JSON.stringify(new URL('../ops.mjs', import.meta.url).href)});
    await ops('manifold').then(
      () => console.log('taken'),
      (e) => console.log(e.code, e.message),
    );`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 60_000 });
  assert.match(r.stdout, /^engine\.missing .*needs manifold-3d 4.*npm install manifold-3d@4/, r.stdout + r.stderr);
});
