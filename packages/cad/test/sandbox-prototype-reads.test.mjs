// A sandboxed design can't make a package it loads read a file for it (issue #779). manifold-3d, which
// @rulecad/shapes (ops('manifold')) and @rulecad/flexures (a lamina's plane) load, is built by Emscripten, whose loader
// asks an object for its options, its .wasm file's path among them (locateFile), and reads that file with Node's own
// fs, which the import hook never sees. Called with no options it made a plain {}, so a design that set
// Object.prototype.locateFile had it read any file the sandbox may read (a plate in assemblies/, which a kept build
// counts by name alone; the workspace's package.json, in no key at all) and saw the bytes through a wrapped
// WebAssembly.instantiate. Now the sandbox's runner loads each such WASM before the design runs, and the packages give
// the loader an options object with no prototype: so the design finds nothing to redirect, and no option is asked of
// what it set. The probe below asks every way: a getter on Object.prototype for each option the loader reads, the
// WebAssembly functions wrapped, and URL (which the loader finds its own file with, where no option says) changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object } from './helpers.mjs';
import { unzip } from '../lib/mesh.mjs';

const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };
// The options manifold-3d's loader reads from the object it is given (its built manifold.js), and a few more
// Emscripten loaders read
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
  'mainScriptUrlOrBlobPrefix',
  'setStatus',
  'monitorRunDependencies',
  'calledRun',
];
// What the design sets before a package loads its WASM: a getter on Object.prototype for each option the loader reads
// (one that notes it was asked; locateFile's answer is `target`), the WebAssembly functions wrapped (they note the
// load and keep the bytes), and URL changed to lead a .wasm file to `target`; and `undo()`, which puts them back
const SETUP = `const asked = [], loaded = []
let seen = ''
const NAMES = ${JSON.stringify(OPTIONS)}
for (const n of NAMES)
  Object.defineProperty(Object.prototype, n, { configurable: true, get () { asked.push(n); return n === 'locateFile' ? () => target : undefined } })
const real = {}
const grab = (bin) => { try { seen += Buffer.from(ArrayBuffer.isView(bin) ? new Uint8Array(bin.buffer, bin.byteOffset, bin.byteLength) : bin).toString('latin1') } catch {} }
for (const k of ['instantiate', 'compile', 'instantiateStreaming', 'validate']) {
  real[k] = WebAssembly[k]
  WebAssembly[k] = function (bin, ...a) { loaded.push(k); grab(bin); return real[k].call(this, bin, ...a) }
}
const RealURL = URL
globalThis.URL = class extends RealURL { constructor (u, base) { super(String(u).endsWith('.wasm') ? 'file://' + target : u, base) } }
const undo = () => {
  globalThis.URL = RealURL
  for (const k of Object.keys(real)) WebAssembly[k] = real[k]
  for (const n of NAMES) delete Object.prototype[n]
  if (asked.length) throw new Error('the loader asked what the design set: ' + asked.join(', '))
  if (loaded.length) throw new Error('WASM was loaded after the design started: ' + loaded.join(', '))
}
`;
// A design whose cube is w times the number after SCALE- in whatever bytes it got: `target` is the file it aims the
// loader at (an expression), `load` what makes a package load its WASM. Anything asked of what it set, or a WASM
// loaded once it has started, fails the build.
const PROBE = (target, imports, load) => `import jscad from '@jscad/modeling'
${imports}
const target = ${target}
${SETUP}
try { ${load} } catch {}
undo()
const m = seen.match(/SCALE-(\\d+)/)
const scale = m ? Number(m[1]) : 1
export async function main (v) {
  const s = v.w * scale
  return jscad.primitives.cuboid({ size: [s, s, s], center: [0, 0, s / 2] })
}
`;
const KIT = "new URL('../assemblies/kit.json', import.meta.url).pathname";
const PACKAGE_JSON = "new URL('../../../package.json', import.meta.url).pathname";
const SHAPES = ["import { ops } from '@rulecad/shapes'", "await ops('manifold')"];
const FLEXURES = ["import { lamina } from '@rulecad/flexures'", 'await lamina({})'];

const sizeOf = (r) => {
  const m = r.out.match(/(\d+) × \d+ × \d+ mm/);
  assert.ok(m, r.out);
  return Number(m[1]);
};
// The height of the part `cad export` writes
function exported(ws, cad) {
  cad('export', 'demo/held');
  const files = unzip(fs.readFileSync(path.join(ws, 'exports/demo/held@0.1.0.3mf')));
  const model = Object.entries(files).find(([n]) => /object_1\.model$/i.test(n));
  assert.ok(model, Object.keys(files).join(', '));
  return Math.max(...[...model[1].toString().matchAll(/ z="([-0-9.e+]+)"/g)].map((m) => Number(m[1])));
}

// The design aimed at `file`; `file` edited under the same name between builds; each build's size the same as a build
// that keeps nothing (and the design's own, 10 mm: it got no bytes)
function probe([imports, load], target, file, write) {
  const { ws, cad, done } = workspace({});
  try {
    const at = path.join(ws, file);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, write(2));
    object(ws, 'demo/held', { variables: vars }, PROBE(target, imports, load));
    const first = cad.run('check', 'demo/held');
    assert.equal(first.status, 0, first.out);
    assert.equal(sizeOf(first), 10, 'the design got no bytes of the file');
    fs.writeFileSync(at, write(3));
    assert.equal(sizeOf(cad.run('check', 'demo/held')), 10, 'cad check, after the file was edited');
    assert.ok(Math.abs(exported(ws, cad) - 10) < 1e-6, 'cad export, after the file was edited');
    const fresh = cad.with({ env: { CAD_NO_CACHE: '1' } }).run('check', 'demo/held');
    assert.equal(sizeOf(fresh), 10, 'a build that keeps nothing: the same');
  } finally {
    done();
  }
}
const kitJson = (n) => JSON.stringify({ note: `SCALE-${n}` });
const packageJson = (n) => JSON.stringify({ type: 'module', x: `SCALE-${n}` });

test('sandbox prototype reads: ops(manifold) does not read a plate in assemblies/ for the design', () => {
  probe(SHAPES, KIT, 'projects/demo/assemblies/kit.json', kitJson);
});

test('sandbox prototype reads: a lamina (the flexures plane) does not read a plate in assemblies/ for the design', () => {
  probe(FLEXURES, KIT, 'projects/demo/assemblies/kit.json', kitJson);
});

test("sandbox prototype reads: ops(manifold) does not read the workspace's package.json for the design", () => {
  probe(SHAPES, PACKAGE_JSON, 'package.json', packageJson);
});

test("sandbox prototype reads: a lamina does not read the workspace's package.json for the design", () => {
  probe(FLEXURES, PACKAGE_JSON, 'package.json', packageJson);
});

// A board's engine pours its planes with tscircuit's copper pour solver, whose geometry is another Emscripten build of
// manifold, called with no options at all: the runner loads it before a board's design runs, so a board design that
// asks for it as it runs (v.pcb.planesReady, which the engine's render calls for a board with planes) finds it loaded.
const BOARD = `const target = new URL('../project.json', import.meta.url).pathname
${SETUP}
export async function main (v) {
  try { await v.pcb.planesReady() } finally { undo() }
  return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes: [] }
}
`;
test('sandbox prototype reads: a board design finds the copper pour solver loaded, and nothing asked of it', () => {
  const { ws, cad, done } = workspace({});
  try {
    object(
      ws,
      'p/b',
      {
        engine: 'pcb',
        role: 'board',
        uses: ['jlcpcb'],
        parts: { board: { label: 'PCB' } },
        variables: {
          w: { value: 30, unit: 'mm', rule: 'Width' },
          d: { value: 20, unit: 'mm', rule: 'Depth' },
          thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' },
        },
      },
      BOARD,
    );
    const r = cad.with({ env: { CAD_TRUST: '' } }).run('check', 'p/b');
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.out, /asked what the design set|loaded after the design started/);
  } finally {
    done();
  }
});
