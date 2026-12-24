// A host given in part is completed from Node's (over, issue #501), but never with Node's ways to run, load or hash a
// design from the disc unless it reads files as Node does: a browser's host, or an editor's that holds its own files,
// is not handed Node's sandbox to run the file on the disc in place of the text it holds. With no runDesign, a design
// runs only when the caller trusts it, as for a workspace in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { over, memoryHost, useHost, hostInUse, defaultHost, readJson, hashOwnFile } from '../lib/host.mjs';
import { nodeHost } from '../lib/host-node.mjs';
import { openWorkspace, noLinksOut } from '../lib/workspace.mjs';
import { remove } from './helpers.mjs';

const FROM_DISC = ['runDesign', 'runMemoryDesign', 'loadModule', 'importsOf', 'hashFile'];
const ROOT = path.resolve('/rulecad-host-split');
const FILES = {
  'cad.config.json': '{}',
  'projects/demo/project.json': JSON.stringify({ name: 'demo', objects: ['box'] }),
  'projects/demo/objects/box.json': JSON.stringify({
    name: 'box',
    version: '0.1.0',
    variables: { w: { value: 10, unit: 'mm', rule: 'Width' } },
  }),
  'projects/demo/objects/box.js':
    "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }\n",
};
// an editor's host: it holds the workspace's files itself, and gives nothing else
const editorHost = () => {
  const files = new Map(Object.entries(FILES).map(([k, v]) => [path.join(ROOT, k), v]));
  const m = memoryHost(FILES, { root: ROOT });
  return { root: ROOT, files, exists: m.exists, readText: m.readText, readBytes: m.readBytes, list: m.list };
};

test("Node's host is the default in Node, and runs designs in the sandbox", () => {
  assert.equal(defaultHost, nodeHost);
  assert.equal(over(nodeHost), nodeHost);
  for (const k of FROM_DISC) assert.equal(typeof nodeHost[k], 'function', k);
});

test("a host that reads its own files is not handed Node's ways to run, load or hash a design from the disc", () => {
  const h = over(editorHost());
  for (const k of FROM_DISC) assert.equal(h[k], undefined, k);
  assert.equal(h.writeText, nodeHost.writeText, "what it leaves out is otherwise Node's");
  assert.equal(h.name, 'custom', "nor is it taken for Node's file system, with Node's trust list");
  assert.equal(over({ ...editorHost(), name: 'node' }).name, 'custom');
  assert.equal(over({ ...editorHost(), name: 'editor' }).name, 'editor');
  // one that gives its own keeps them
  const runDesign = async () => ({});
  assert.equal(over({ ...editorHost(), runDesign }).runDesign, runDesign);
  // one that reads as Node does (it only writes elsewhere) is still Node's for running
  const writer = over({ writeText: () => {} });
  for (const k of FROM_DISC) assert.equal(writer[k], nodeHost[k], k);
});

test('useHost and openWorkspace complete a host the same way', () => {
  const undo = useHost(editorHost());
  try {
    for (const k of FROM_DISC) assert.equal(hostInUse()[k], undefined, k);
  } finally {
    undo();
  }
  assert.equal(hostInUse(), nodeHost);
  const w = openWorkspace(ROOT, editorHost());
  for (const k of FROM_DISC) assert.equal(w.host[k], undefined, k);
});

test('a workspace in memory runs in the sandbox only over a host that can run a design from memory', () => {
  assert.equal(typeof memoryHost(FILES, { root: ROOT }).runDesign, 'function', "over Node's host: the sandbox");
  // over a browser's host (one with no way to run a design), a design runs only when trusted
  const page = { name: 'page', exists: () => false, readText: () => '', list: () => [] };
  assert.equal(memoryHost(FILES, { root: ROOT, outside: page }).runDesign, undefined);
  // nor does a host that reads its own files lend memoryHost Node's runner by the back door
  assert.equal(memoryHost(FILES, { root: ROOT, outside: editorHost() }).runDesign, undefined);
});

test("an editor's workspace won't run a design it isn't trusted to, rather than run the file on the disc", async () => {
  const w = openWorkspace(ROOT, editorHost());
  const { build, locate } = await import('../lib/design.mjs');
  await assert.rejects(
    w.run(() => build(locate('demo/box'), {})),
    (e) => e.code === 'workspace.untrusted' && /held by the custom host/.test(e.message),
  );
});

// A host given in part is named 'custom' (over), and the guard against links out of the workspace once skipped every
// host not named 'node': so an editor's host that reads the disc through a function of its own (its open buffers, else
// the file) read a project's file that is a link to a file of the user's elsewhere as the workspace's own, where
// Node's host, and the same host before over() renamed it, refused. Only memoryHost's own workspace skips the guard.
test('a host given in part that reads the disc is held to the guard against links out of the workspace', (t) => {
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-host-links-')));
  const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-')));
  try {
    fs.writeFileSync(path.join(elsewhere, 'mine.json'), JSON.stringify({ secret: 42 }));
    fs.mkdirSync(path.join(ws, 'projects', 'demo', 'objects'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'cad.config.json'), '{}');
    const link = path.join(ws, 'projects', 'demo', 'objects', 'box.json');
    try {
      fs.symlinkSync(path.join(elsewhere, 'mine.json'), link, 'file');
    } catch (e) {
      if (process.platform === 'win32' && e.code === 'EPERM')
        return t.skip('this system makes no link to a file without extra rights');
      throw e;
    }
    const editor = { readText: (f) => fs.readFileSync(f, 'utf8'), runDesign: nodeHost.runDesign };
    for (const h of [nodeHost, editor, { ...editor, name: 'node' }, { ...editor, name: 'editor' }]) {
      const w = openWorkspace(ws, h);
      assert.throws(() => w.run(() => readJson(link)), { code: 'workspace.outside' }, w.host.name);
      assert.throws(
        () => w.run(() => noLinksOut([path.join(ws, 'projects', 'demo')])),
        { code: 'workspace.outside' },
        w.host.name,
      );
    }
    // a workspace in memory has no links: its files are read as it holds them
    const m = openWorkspace(ws, memoryHost({ 'projects/demo/objects/box.json': '{"name":"box"}' }, { root: ws }));
    assert.deepEqual(
      m.run(() => readJson(link)),
      { name: 'box' },
    );
  } finally {
    remove(ws);
    remove(elsewhere);
  }
});

// Nor is it handed Node's hashFile, which refuses a file past its limit by its size before reading a byte: the hash
// was then made from Node's readBytes, which took the whole file into memory first (a project's file of a gigabyte, a
// gigabyte of memory, twice a build). Its size is asked first, where the host can tell it.
test('a host given in part refuses a file past the limit by its size, before reading it', () => {
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-host-big-')));
  try {
    const big = path.join(ws, 'big.bin');
    fs.writeFileSync(big, Buffer.alloc(4096));
    let read = 0;
    const editor = {
      readText: (f) => fs.readFileSync(f, 'utf8'),
      readBytes: (f) => (read++, fs.readFileSync(f)),
    };
    const w = openWorkspace(ws, editor);
    assert.equal(w.host.hashFile, undefined);
    assert.throws(() => w.run(() => hashOwnFile(big, 1024)), { code: 'EFBIG' });
    assert.equal(read, 0, 'refused by its size, not read');
    assert.equal(w.run(() => hashOwnFile(big, 4096)).size, 4096);
    // and one whose readBytes is Node's own, as a host that gives only its readText has
    const plain = openWorkspace(ws, { readText: editor.readText });
    assert.throws(() => plain.run(() => hashOwnFile(big, 1024)), { code: 'EFBIG' });
  } finally {
    remove(ws);
  }
});

test('where a package is installed cannot be looked up on a host with no files, and says so with its own code', () => {
  // (a browser's bundler takes lib/web/no-host.mjs as the default host: node --conditions=browser does the same)
  const hostUrl = new URL('../lib/host.mjs', import.meta.url).href;
  const script = `import assert from 'node:assert';
import { resolveFrom } from ${JSON.stringify(hostUrl)};
assert.throws(() => resolveFrom('@rulecad/rules', '/x/package.json'), { code: 'host.packages' });`;
  const r = spawnSync(process.execPath, ['--conditions=browser', '--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
});
