// The plane's geometry gives manifold-3d's loader an options object with no prototype, and loads it once (issue #779).
// The loader (made by Emscripten) asks the object it is given for its options, where its .wasm file is among them;
// given nothing, it made a plain {}, so code that set Object.prototype.locateFile (a design in cad's sandbox, which
// shares the process) could make it read any file and see the bytes. Here every option the loader reads is a getter
// on Object.prototype that notes it was asked: none is. And ready() loads the WASM once, however often it is called.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ready, area } from '../plane.mjs';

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
