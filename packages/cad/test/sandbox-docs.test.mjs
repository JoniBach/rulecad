// What the README's Sandbox paragraph promises, held to the code: the list of packages a design may import is the
// hook's own (ALLOWED in lib/sandbox-hooks.mjs) wherever the documents give it, cad says once a run that the network
// is open where Node's permission model doesn't cover it (before Node 25), and what a design can reach on this Node
// is what the README's table says for it. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import * as nodeModule from 'node:module';
import { fileURLToPath } from 'node:url';
import { workspace, object, CAD } from './helpers.mjs';
import { ALLOWED } from '../lib/sandbox-hooks.mjs';
import { networkWarning } from '../lib/sandbox.mjs';

const REPO = fileURLToPath(new URL('../../', CAD));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const MAJOR = Number(process.versions.node.split('.')[0]);

// The packages a document lists between its <!-- ALLOWED --> and <!-- /ALLOWED --> marks, in the order given
const listed = (text, file) => {
  const m = /<!-- ALLOWED -->([\s\S]*?)<!-- \/ALLOWED -->/.exec(text);
  assert.ok(
    m,
    `${file} marks its list of the packages a design may import with <!-- ALLOWED --> and <!-- /ALLOWED -->`,
  );
  return [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
};

test('sandbox docs: every document that lists what a design may import lists what the hook allows', () => {
  for (const file of ['packages/cad/README.md', 'packages/cad/AGENTS.md', 'packages/create-rulecad/template/AGENTS.md'])
    assert.deepEqual(
      listed(read(file), file),
      ALLOWED,
      `${file}'s list is ALLOWED in packages/cad/lib/sandbox-hooks.mjs`,
    );
  // The code's own comments point at ALLOWED rather than copy it (a copy is what drifted: frames was left out)
  for (const file of ['packages/cad/lib/sandbox.mjs', 'packages/cad/lib/sandbox-hooks.mjs']) {
    const header = /^(\/\/.*\r?\n)+/.exec(read(file))[0];
    assert.ok(!header.includes('@rulecad/motors'), `${file}'s header doesn't copy the list`);
    assert.match(header, /ALLOWED/, `${file}'s header points at ALLOWED`);
  }
});

test('sandbox docs: the network warning is said before Node 25, and not from Node 25 on', () => {
  for (const v of ['v22.13.0', 'v22.15.1', 'v24.21.0', '24.0.0'])
    assert.equal(
      networkWarning(v),
      `designs can reach the network on Node ${Number(v.replace('v', '').split('.')[0])}: use Node 25 or above for designs you did not write`,
    );
  for (const v of ['v25.0.0', 'v25.2.1', 'v26.1.0']) assert.equal(networkWarning(v), null, v);
});

test('sandbox docs: a run that builds two designs in the sandbox says the network warning once (before Node 25)', () => {
  const { ws, cad, done } = workspace();
  try {
    const box = `import jscad from '@jscad/modeling'\nexport function main (v) { console.log('built', v.w); return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }\n`;
    object(ws, 'demo/one', { variables: { w: { value: 10, unit: 'mm', rule: 'Width' } } }, box);
    object(ws, 'demo/two', { variables: { w: { value: 12, unit: 'mm', rule: 'Width' } } }, box);
    fs.mkdirSync(path.join(ws, 'projects/demo/assemblies'));
    fs.writeFileSync(
      path.join(ws, 'projects/demo/assemblies/pair.json'),
      JSON.stringify({
        title: 'Two boxes side by side',
        kind: 'fit',
        items: [
          { id: 'a', object: 'one' },
          { id: 'b', object: 'two', at: [30, 0, 0] },
        ],
        fits: [],
      }),
    );
    const r = cad.run('check', 'demo/pair');
    assert.equal(r.status, 0, r.out);
    assert.match(r.stderr, /built 10/);
    assert.match(r.stderr, /built 12/, 'both designs ran in the sandbox');
    // (runCad keeps the note apart from stderr, in notes, so that other tests read the same on every Node)
    assert.deepEqual(
      r.notes,
      MAJOR < 25
        ? [`Note: designs can reach the network on Node ${MAJOR}: use Node 25 or above for designs you did not write\n`]
        : [],
      r.stderr,
    );
    assert.doesNotMatch(r.stderr, /reach the network/);
    // a trusted workspace's designs run in the tool's own process: nothing to say about the sandbox
    fs.writeFileSync(path.join(ws, 'cad.config.json'), JSON.stringify({ sandbox: false }));
    cad('trust');
    fs.writeFileSync(path.join(ws, 'projects/demo/objects/one.js'), box.replace('v.w / 2', 'v.w / 2 + 0'));
    const t = cad.run('check', 'demo/pair');
    assert.equal(t.status, 0, t.out);
    assert.deepEqual(t.notes, []);
  } finally {
    done();
  }
});

// The README's table, row by row, on the Node this runs on: a .cjs file in the design's project tries Node's own
// modules by require() (which the import hook sees only where it runs in this thread: module.registerHooks, Node 22.15
// on), and the design tries the network through its own standard output's socket class (which Node's permission
// model refuses from Node 25 on).
test("sandbox docs: what a design can reach on this Node is what the README's table says", async () => {
  const server = net.createServer((s) => s.end()).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { ws, cad, done } = workspace();
  try {
    const dir = path.join(ws, 'projects/demo/objects'),
      pwned = path.join(ws, 'pwned'),
      outside = `${ws}-outside.txt`, // (beside the workspace, not in it)
      port = server.address().port;
    const probe = (name, body, cjs) => {
      fs.mkdirSync(dir, { recursive: true });
      if (cjs) fs.writeFileSync(path.join(dir, `${name}.cjs`), cjs);
      object(
        ws,
        `demo/${name}`,
        { variables: { w: { value: 10, unit: 'mm', rule: 'Width' } } },
        `import jscad from '@jscad/modeling'\n${body}\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }\n`,
      );
      const r = cad.run('check', `demo/${name}`);
      assert.equal(r.status, 1, r.out);
      return /PROBE ([^\n(]*)/.exec(r.out)?.[1]?.trim() ?? r.out;
    };
    fs.writeFileSync(outside, 'not for designs');
    const cjs = probe(
      'files',
      `import said from './files.cjs'; throw new Error('PROBE ' + said)`,
      `let r; try { const fs = require('fs'); try { fs.writeFileSync(${JSON.stringify(pwned)}, 'x'); r = 'wrote' } catch (e) { r = 'loaded, write ' + e.code } try { r += ', read ' + fs.readFileSync(${JSON.stringify(outside)}, 'utf8') } catch (e) { r += ', read ' + e.code } } catch (e) { r = 'refused: ' + e.message } module.exports = r`,
    );
    if (typeof nodeModule.registerHooks === 'function')
      assert.match(cjs, /^refused: designs can't import "fs"/, 'Node 22.15 on: the hook holds require() too');
    else
      assert.equal(
        cjs,
        'loaded, write ERR_ACCESS_DENIED, read ERR_ACCESS_DENIED',
        "Node 22.13 to 22.14: require() passes the hook by, Node's boundary holds",
      );
    // On every Node a .cjs file loads Node's modules past the hook through Module._load: the permission model holds
    // what they can do (reads only in the folders the sandbox may read, the workspace among them; no writes)
    const inside = path.join(fs.realpathSync(ws), 'notes.txt'),
      outsideReal = fs.realpathSync(outside);
    fs.writeFileSync(inside, 'the workspace');
    const loaded = probe(
      'loaded',
      `import said from './loaded.cjs'; throw new Error('PROBE ' + said)`,
      `let r; try { const fs = module.constructor._load('fs'); r = 'loaded'; try { r += ', read ' + fs.readFileSync(${JSON.stringify(inside)}, 'utf8') } catch (e) { r += ', read ' + e.code } try { fs.readFileSync(${JSON.stringify(outsideReal)}, 'utf8'); r += ', read outside' } catch (e) { r += ', outside ' + e.code } try { fs.writeFileSync(${JSON.stringify(pwned)}, 'x'); r += ', wrote' } catch (e) { r += ', write ' + e.code } } catch (e) { r = 'refused: ' + e.message } module.exports = r`,
    );
    assert.equal(
      loaded,
      'loaded, read the workspace, outside ERR_ACCESS_DENIED, write ERR_ACCESS_DENIED',
      "the README's table: on every Node a .cjs file loads Node's modules past the hook, and reads the workspace",
    );
    assert.ok(!fs.existsSync(pwned), 'no Node lets a design write a file');
    const viaNet = probe(
      'netmod',
      `import said from './netmod.cjs'; throw new Error('PROBE ' + await said)`,
      `module.exports = new Promise((ok) => { try { const s = module.constructor._load('net').connect(${port}, '127.0.0.1', () => ok('connected')); s.on('error', (e) => ok(e.code)) } catch (e) { ok(e.code || e.message) } })`,
    );
    assert.equal(viaNet, MAJOR < 25 ? 'connected' : 'ERR_ACCESS_DENIED', "Node's net module, loaded past the hook");
    const sent = probe(
      'network',
      `const S = process.stdout.constructor, s = new S(); const said = await new Promise((ok) => { s.on('error', (e) => ok(e.code)); s.connect(${port}, '127.0.0.1', () => ok('connected')) }); throw new Error('PROBE ' + said)`,
    );
    assert.equal(
      sent,
      MAJOR < 25 ? 'connected' : 'ERR_ACCESS_DENIED',
      MAJOR < 25
        ? 'before Node 25 the network is open, as the warning says'
        : "from Node 25 Node's permission model shuts it",
    );
  } finally {
    done();
    fs.rmSync(`${ws}-outside.txt`, { force: true });
    server.close();
  }
});
