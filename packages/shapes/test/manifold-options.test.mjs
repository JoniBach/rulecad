// ops('manifold') gives manifold-3d's loader an options object with no prototype, and loads it once (issue #779). The
// loader (made by Emscripten) asks the object it is given for its options, where its .wasm file is among them; given
// nothing, it made a plain {}, so code that set Object.prototype.locateFile (a design in cad's sandbox, which shares
// the process) could make it read any file and see the bytes. Here every option the loader reads is a getter on
// Object.prototype that notes it was asked: none is. And the .wasm file is read once, however many times ops is called.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
