// The Web Worker entries of printcheck, fit, fea and topopt (issue #510), in Node: the messages between a page and a
// worker (scripts/worker-protocol.mjs, each package's copy held to it), and each package's bundled worker, built as
// its prepack builds it, run in a thread of Node's own dressed as a browser's worker, its answers held to the
// package's own. test/worker.browser.mjs runs the same workers in headless Chrome from the packed files.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connect, serve, packFaces, unpackFaces, handOver } from '../scripts/worker-protocol.mjs';
import { bundleWorker, WORKER_PACKAGES } from '../scripts/worker-bundle.mjs';
import { entries, packageJson, reachesNode, nodeLines } from './browser-promise.mjs';
import { shippedMatcher } from '../scripts/shipped.mjs';
import { workerCases, plain } from './worker-cases.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = fs.readFileSync(path.join(ROOT, 'scripts/worker-protocol.mjs'), 'utf8');

test('each package with a worker ships a copy of the one worker protocol, unchanged', () => {
  for (const p of WORKER_PACKAGES) {
    const copy = path.join(ROOT, 'packages', p, 'worker-protocol.mjs');
    assert.ok(
      fs.existsSync(copy),
      `packages/${p}/worker-protocol.mjs is missing: copy scripts/worker-protocol.mjs there`,
    );
    assert.equal(
      fs.readFileSync(copy, 'utf8'),
      SOURCE,
      `packages/${p}/worker-protocol.mjs differs from scripts/worker-protocol.mjs: change the source, then copy it to each package`,
    );
  }
});

test('each worker package offers ./worker, ships its bundle and the protocol, builds the bundle when packed, and leaves the body unshipped', () => {
  for (const p of WORKER_PACKAGES) {
    const json = packageJson(p),
      ships = shippedMatcher(json);
    assert.ok(
      entries(p).some((e) => e.name === `${json.name}/worker` && e.file === 'worker.mjs'),
      `${json.name}/worker points at worker.mjs`,
    );
    for (const f of ['worker.mjs', 'worker-protocol.mjs', 'dist/worker.mjs']) assert.ok(ships(f), `${p} ships ${f}`);
    assert.equal(ships('worker-body.mjs'), false, `${p} does not ship worker-body.mjs (its bundle holds it)`);
    assert.equal(json.scripts?.prepack, 'node ../../scripts/worker-bundle.mjs', `${p}'s prepack builds its worker`);
    // the page's side imports nothing but the protocol, so it loads with no import map, and reaches for no Node
    const src = fs.readFileSync(path.join(ROOT, 'packages', p, 'worker.mjs'), 'utf8');
    const imports = [...src.matchAll(/^import [^;]*? from '([^']+)'/gm)].map((m) => m[1]);
    assert.deepEqual(imports, ['./worker-protocol.mjs'], `${p}/worker.mjs imports only the protocol`);
    assert.ok(!reachesNode(src), `${p}/worker.mjs reaches for Node:\n${nodeLines(src).join('\n')}`);
  }
});

// A worker's bundle holds a copy of every kit package its package imports (fit's holds printcheck, topopt's fea), fixed
// when the package is packed: so the package lists them under "bundles", and the release makes it again whenever one
// of them is released (scripts/release.mjs), or a fix to printcheck would never reach fit's worker
test('each worker package lists under "bundles" the other kit packages its worker bundle holds', async () => {
  const { build } = await import('esbuild');
  const byDir = new Map(
    fs
      .readdirSync(path.join(ROOT, 'packages'))
      .filter((d) => fs.existsSync(path.join(ROOT, 'packages', d, 'package.json')))
      .map((d) => [fs.realpathSync(path.join(ROOT, 'packages', d)), packageJson(d).name]),
  );
  for (const p of WORKER_PACKAGES) {
    const { metafile } = await build({
      entryPoints: [path.join(ROOT, 'packages', p, 'worker-body.mjs')],
      bundle: true,
      format: 'esm',
      platform: 'browser',
      write: false,
      metafile: true,
      outfile: 'worker.mjs',
      logLevel: 'silent',
    });
    const held = new Set();
    for (const input of Object.keys(metafile.inputs)) {
      const real = fs.realpathSync(path.resolve(ROOT, input));
      for (const [dir, name] of byDir) if (real.startsWith(dir + path.sep)) held.add(name);
    }
    const json = packageJson(p);
    held.delete(json.name);
    assert.deepEqual(
      [...(json.bundles ?? [])].sort(),
      [...held].sort(),
      `packages/${p}/package.json "bundles" lists each kit package its dist/worker.mjs holds a copy of`,
    );
  }
});

test("the release and the fresh-install test pack the packages with their scripts, so each worker's bundle is made", () => {
  const publish = fs.readFileSync(path.join(ROOT, 'scripts/publish.mjs'), 'utf8');
  const call = publish.match(/\['publish', '--workspace'[^\]]*\]/)?.[0];
  assert.ok(call, 'scripts/publish.mjs runs npm publish for each package');
  assert.doesNotMatch(call, /ignore-scripts/, "npm publish runs the packages' prepack");
  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/publish.yml'), 'utf8');
  assert.doesNotMatch(
    workflow,
    /npm publish[^\n]*--ignore-scripts|ignore-scripts\s*=\s*true/,
    'nothing in the workflow turns scripts off for publishing',
  );
  const fresh = fs.readFileSync(path.join(ROOT, 'test/fresh-install.sh'), 'utf8');
  assert.match(fresh, /npm pack -s "\$p"/, 'test/fresh-install.sh packs each package');
  assert.doesNotMatch(
    fresh,
    /npm pack[^\n]*--ignore-scripts/,
    "test/fresh-install.sh packs with the packages' prepack",
  );
  for (const f of ['.npmrc', ...WORKER_PACKAGES.map((p) => `packages/${p}/.npmrc`)])
    if (fs.existsSync(path.join(ROOT, f)))
      assert.doesNotMatch(
        fs.readFileSync(path.join(ROOT, f), 'utf8'),
        /ignore-scripts\s*=\s*true/,
        `${f} turns scripts off`,
      );
});

/** A pair of ends over a MessageChannel: the page's (as a Worker) and the worker's (as its global scope). */
function channel() {
  const { port1, port2 } = new MessageChannel();
  const scope = { onmessage: null, postMessage: (m) => port2.postMessage(m) };
  port2.onmessage = (e) => scope.onmessage?.(e);
  let stopped = 0;
  const page = {
    onmessage: null,
    onerror: null,
    postMessage: (m, transfer) => port1.postMessage(m, transfer),
    terminate: () => {
      stopped++;
      port1.close();
      port2.close();
    },
  };
  port1.onmessage = (e) => page.onmessage?.(e);
  return { page, scope, stopped: () => stopped };
}

test('a call is answered with its result, its progress heard on the way, and a refusal comes back with its code', async (t) => {
  const ends = channel();
  serve(
    {
      add: ([a, b], progress) => {
        progress({ half: a });
        return a + b;
      },
      refuse: () => {
        throw Object.assign(new Error('no such size'), { code: 'fea.grid', field: 'nx', got: -1, f: () => 1 });
      },
    },
    ends.scope,
  );
  const w = connect('x', { name: 'test', start: () => ends.page });
  t.after(() => w.close());
  const heard = [];
  assert.equal(await w.call('add', [2, 3], { onProgress: (p) => heard.push(p) }), 5);
  assert.deepEqual(heard, [{ half: 2 }]);
  await assert.rejects(w.call('refuse', []), (e) => {
    assert.equal(e.message, 'no such size');
    assert.equal(e.code, 'fea.grid');
    assert.equal(e.field, 'nx');
    assert.equal(e.got, -1);
    assert.equal(e.f, undefined, 'what cannot be sent is left out');
    return e instanceof Error;
  });
  await assert.rejects(w.call('nothing', []), { code: 'worker.call', message: /no call named "nothing".*add, refuse/ });
  await assert.rejects(w.call('add', [() => 1, 2]), { code: 'worker.input', message: /without functions/ });
});

test('cancel stops the worker, fails what is waiting, and the next call starts a new one', async (t) => {
  let started = 0,
    last;
  const start = () => {
    started++;
    last = channel();
    serve({ slow: () => new Promise(() => {}), quick: () => 'done' }, last.scope);
    return last.page;
  };
  const w = connect('x', { name: 'test', start });
  t.after(() => w.close());
  const waiting = w.call('slow', []);
  const first = last;
  w.cancel();
  await assert.rejects(waiting, { code: 'worker.cancelled', message: /test worker was stopped/ });
  assert.equal(first.stopped(), 1, 'the worker was terminated');
  assert.equal(await w.call('quick', []), 'done');
  assert.equal(started, 2, 'a new worker was started for the next call');
});

test('a worker that fails to load fails every call waiting on it, with what the browser said', async () => {
  let page;
  const w = connect('http://x/dist/worker.mjs', {
    name: 'test',
    start: () => (page = { onmessage: null, onerror: null, postMessage() {}, terminate() {} }),
  });
  const waiting = w.call('any', []);
  page.onerror({ message: 'Failed to resolve module specifier "@rulecad/fea"', preventDefault() {} });
  await assert.rejects(waiting, { code: 'worker.failed', message: /Failed to resolve module specifier/ });
});

test('outside a browser, starting a worker says what to do instead', async () => {
  const w = connect('x', { name: 'printcheck' });
  if (typeof globalThis.Worker === 'function') return; // (a Node with Web Workers has nothing to say)
  await assert.rejects(w.call('check', []), { code: 'worker.none', message: /in Node, import the package itself/ });
});

test('faces are packed into one typed array and back unchanged; triangles as a typed array too; anything else as given', () => {
  const faces = [
    [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ],
    [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  ];
  const sent = packFaces(faces);
  assert.ok('packed' in sent && sent.packed instanceof Float64Array);
  assert.deepEqual(unpackFaces(structuredClone(sent)), faces);
  assert.equal(handOver(sent)[0], sent.packed.buffer);
  const tris = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    sentTris = packFaces(tris);
  assert.ok(
    'triangles' in sentTris && sentTris.triangles instanceof Float32Array,
    "an STL's triangles stay a Float32Array",
  );
  assert.notEqual(sentTris.triangles.buffer, tris.buffer, "a copy is handed over, never the caller's own array");
  assert.equal(handOver(sentTris)[0], sentTris.triangles.buffer);
  assert.deepEqual(unpackFaces(sentTris), [
    [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ],
  ]);
  for (const odd of [
    [
      [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    ],
    'faces',
    null,
    [[[0, 0, '1']]],
  ]) {
    const s = packFaces(odd);
    assert.deepEqual(s, { faces: odd });
    assert.deepEqual(handOver(s), []);
    assert.equal(unpackFaces(s), odd);
  }
});

// A thread of Node's dressed as a browser's worker: its global scope's onmessage and postMessage, then the module. The
// page's side (each package's worker.mjs, as published) starts it through globalThis.Worker, which stands in here for
// the browser's.
const SHIM = `
import { parentPort, workerData } from 'node:worker_threads';
globalThis.postMessage = (m) => parentPort.postMessage(m);
// a message that arrives before the module has set onmessage waits for it (a browser's worker holds them the same way)
const early = [];
parentPort.on('message', (data) => (globalThis.onmessage ? globalThis.onmessage({ data }) : early.push(data)));
await import(workerData);
for (const data of early.splice(0)) globalThis.onmessage?.({ data });
`;
class NodeWorker {
  constructor(url, { type, name } = {}) {
    assert.equal(type, 'module', 'the worker is started as a module');
    this.onmessage = this.onerror = null;
    this.thread = new Worker(SHIM, { eval: true, workerData: String(url), name });
    this.thread.on('message', (data) => this.onmessage?.({ data }));
    this.thread.on('error', (e) => this.onerror?.(e));
  }
  postMessage(m, transfer) {
    this.thread.postMessage(m, transfer);
  }
  terminate() {
    this.thread.terminate();
  }
}

test('each bundled worker, as prepack builds it, answers as its package does', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-workers-'));
  const before = globalThis.Worker;
  globalThis.Worker = NodeWorker;
  try {
    for (const p of WORKER_PACKAGES) {
      const bundle = await bundleWorker(path.join(ROOT, 'packages', p), { out: path.join(dir, `${p}.mjs`) });
      const text = fs.readFileSync(bundle, 'utf8');
      assert.doesNotMatch(text, /^\s*import\b|\bfrom\s*['"]@rulecad\//m, `${p}'s bundle imports nothing`);
      assert.ok(!reachesNode(text), `${p}'s bundle reaches for Node:\n${nodeLines(text).join('\n')}`);
      const { [`${p}Worker`]: make } = await import(pathToFileURL(path.join(ROOT, 'packages', p, 'worker.mjs')).href);
      assert.equal(typeof make, 'function', `${p}/worker.mjs offers ${p}Worker`);
      const w = make({ url: pathToFileURL(bundle) });
      try {
        for (const c of workerCases[p]) {
          const imp = (n) => import(n);
          const got = await c.run(w, imp);
          const want = await c.node(imp);
          assert.deepEqual(plain(got, c.drop), plain(want, c.drop), `${p}: ${c.name}`);
          t.diagnostic(`${p}: ${c.name}`);
        }
      } finally {
        w.close();
      }
    }
  } finally {
    globalThis.Worker = before;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
