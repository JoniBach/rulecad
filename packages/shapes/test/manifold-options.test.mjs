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

test('every solid handed to Manifold is freed, whichever shape is no closed one (issue #1130)', () => {
  // (a stand-in that counts: the real manifold-3d, with each solid made and each one freed noted)
  const real = import.meta.resolve('manifold-3d'),
    counting = `data:text/javascript,${encodeURIComponent(`
      import load from ${JSON.stringify(real)};
      const count = (globalThis.solids = { made: 0, freed: 0 });
      const noted = (f) => function (...a) { count.made++; return Reflect.apply(f, this, a); };
      export default async (o) => {
        const w = await load(o), setup = w.setup;
        w.setup = () => {
          setup();
          // (setup's own Manifold makes solids of the class underneath it, whose methods they have)
          const M = w.Manifold, solid = Object.getPrototypeOf(M.prototype), free = solid.delete;
          solid.subtract = noted(solid.subtract);
          solid.delete = function () { count.freed++; return free.call(this); };
          for (const k of ['union', 'intersection']) M[k] = noted(M[k]);
          w.Manifold = new Proxy(M, { construct(t, a) { count.made++; return Reflect.construct(t, a); } });
        };
        return w;
      };`)}`,
    hooks = `data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => s === 'manifold-3d' ? { url: ${JSON.stringify(counting)}, shortCircuit: true } : next(s, c);`)}`;
  const code = `
    import { register } from 'node:module';
    import jscad from ${JSON.stringify(import.meta.resolve('@jscad/modeling'))};
    register(${JSON.stringify(hooks)});
    const { ops } = await import(${JSON.stringify(new URL('../ops.mjs', import.meta.url).href)});
    const o = await ops('manifold'), { cuboid } = jscad.primitives, { geom3 } = jscad.geometries;
    const box = (x) => cuboid({ size: [2, 2, 2], center: [x, 0, 0] });
    const open = geom3.create(geom3.toPolygons(box(3)).slice(1));
    const out = [];
    for (const op of ['union', 'subtract', 'intersect'])
      for (const bad of [-1, 0, 1, 2]) {
        const shapes = [0, 1, 2].map((i) => (i === bad ? open : box(i)));
        Object.assign(solids, { made: 0, freed: 0 });
        const before = o.stats.fallbacks;
        o[op](...shapes);
        out.push([op, bad, solids.made, solids.freed, o.stats.fallbacks - before]);
      }
    console.log(JSON.stringify(out));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  const runs = JSON.parse(r.stdout);
  assert.equal(runs.length, 12);
  for (const [op, bad, made, freed, fell] of runs) {
    assert.equal(freed, made, `${op}, ${bad < 0 ? 'all closed' : `shape ${bad} open`}: ${made} made, ${freed} freed`);
    assert.equal(fell, bad < 0 ? 0 : 1);
    assert.ok(made > 0, 'the count counts');
  }
});
