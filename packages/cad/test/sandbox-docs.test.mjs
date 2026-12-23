// What the reference's Sandbox section (docs/running-designs.md) promises, held to the code: the list of packages a design may import is the
// hook's own (ALLOWED in lib/sandbox-hooks.mjs) wherever the documents give it, cad says once a run that the network
// is open where Node's permission model doesn't cover it (before Node 25), and what a design can reach on this Node
// is what the sandbox table (docs/running-designs.md) says for it (sandbox-loader.test.mjs tries every other way round). The shared helpers
// are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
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
  for (const file of [
    'packages/cad/docs/running-designs.md',
    'packages/cad/AGENTS.md',
    'packages/create-rulecad/template/AGENTS.md',
  ])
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
      `designs are kept off the network on Node ${Number(v.replace('v', '').split('.')[0])} by rulecad alone, not by Node itself: use Node 25 or above for designs you did not write`,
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
        ? [
            `Note: designs are kept off the network on Node ${MAJOR} by rulecad alone, not by Node itself: use Node 25 or above for designs you did not write\n`,
          ]
        : [],
      r.stderr,
    );
    assert.doesNotMatch(r.stderr, /off the network/);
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

// The sandbox table (docs/running-designs.md), row by row, on the Node this runs on: a .cjs file in the design's project, which would have
// Node's own modules by require() or module.constructor._load, isn't loaded at all; and the design tries the network
// through its own standard output's socket class, which the runner never hands it (and Node's permission model
// refuses from Node 25 on).
test('sandbox docs: what a design can reach on this Node is what the sandbox table (docs/running-designs.md) says', async () => {
  const server = net.createServer((s) => s.end()).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { ws, cad, done } = workspace();
  try {
    const dir = path.join(ws, 'projects/demo/objects'),
      pwned = path.join(ws, 'pwned'),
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
    const inside = path.join(fs.realpathSync(ws), 'notes.txt');
    fs.writeFileSync(inside, 'the workspace');
    for (const [name, cjs] of [
      ['files', `const fs = require('fs'); fs.writeFileSync(${JSON.stringify(pwned)}, 'x'); module.exports = 'wrote'`],
      ['loaded', `module.exports = module.constructor._load('fs').readFileSync(${JSON.stringify(inside)}, 'utf8')`],
      ['netmod', `module.constructor._load('net').connect(${port}, '127.0.0.1'); module.exports = 'connected'`],
    ]) {
      const said = probe(name, `import said from './${name}.cjs'; throw new Error('PROBE ' + said)`, cjs);
      assert.match(
        said,
        /designs can't load .*\.cjs: it is a CommonJS file/,
        `the sandbox table (docs/running-designs.md): on every Node no CommonJS file of the project is loaded (${name})`,
      );
    }
    assert.ok(!fs.existsSync(pwned), 'no Node lets a design write a file');
    const sent = probe(
      'network',
      `const S = process.stdout.constructor; let said; try { const s = new S(); said = await new Promise((ok) => { s.on('error', (e) => ok(e.code)); s.connect(${port}, '127.0.0.1', () => ok('connected')) }) } catch (e) { said = e.name } throw new Error('PROBE ' + said)`,
    );
    assert.equal(sent, 'TypeError', "the design's standard output is a plain stream, with no socket class behind it");
  } finally {
    done();
    server.close();
  }
});
