// The autorouter is installed on its own (issue #456): installing pcb brings neither it nor tscircuit, and a board that
// needs routing, built where the router isn't installed, says so with the line that installs it. A board the rules
// draw whole still builds and makes its fab files without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import { execFileSync } from 'node:child_process';
import { loadRouter, ROUTER } from '../circuit.mjs';

const pj = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const node22 = Number(process.versions.node.split('.')[0]) >= 22;
// registerHooks arrived in Node 22.15: without it the router can't be hidden this way
const canHide = node22 && typeof nodeModule.registerHooks === 'function';

// Runs a script in a Node where the router can't be found: every import of it is resolved from a folder with no
// node_modules, which fails as it does on a machine where it was never installed. Gives what the script printed.
const withoutRouter = (script) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-norouter-'));
  const nowhere = pathToFileURL(path.join(dir, 'x.mjs')).href;
  const hookFile = path.join(dir, 'hook.mjs');
  fs.writeFileSync(
    hookFile,
    `import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) {
  return s === '${ROUTER}' || s.startsWith('${ROUTER}/') ? next(s, { ...c, parentURL: '${nowhere}' }) : next(s, c);
} });`,
  );
  try {
    return execFileSync(
      process.execPath,
      ['--import', pathToFileURL(hookFile).href, '--input-type=module', '-e', script],
      { cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const board = (nets) =>
  `({ center: { x: 0, y: 0 }, width: 30, height: 20, thickness: 1.6, track: 0.3, autoroute: true, traces: [],
     parts: [part('R1', '0603', -6, 0), part('R2', '0603', 6, 0)], nets: ${nets} })`;

test('pcb names the autorouter as an optional peer, and neither it, tscircuit nor the Gerber writer as a dependency', () => {
  for (const name of [ROUTER, 'tscircuit', 'circuit-json-to-gerber'])
    assert.equal(pj.dependencies[name], undefined, `${name} is not installed with pcb`);
  assert.ok(pj.peerDependencies?.[ROUTER], 'the router is a peer, with the version pcb is tested with');
  assert.equal(pj.peerDependenciesMeta?.[ROUTER]?.optional, true, 'an optional one');
  assert.equal(pj.devDependencies?.[ROUTER], pj.peerDependencies[ROUTER], "pcb's own tests route with that version");
  // (the install line the READMEs give names the same version)
  for (const doc of ['../README.md', '../../cad/README.md']) {
    const lines = fs.readFileSync(new URL(doc, import.meta.url), 'utf8').match(/capacity-autorouter@[\w.-]+/g) || [];
    assert.ok(lines.length, `${doc} says how to install the router`);
    for (const l of lines) assert.equal(l, `capacity-autorouter@${pj.peerDependencies[ROUTER]}`, doc);
  }
});

test(
  'a board that needs routing, built without the router, says to install it, with the line',
  {
    skip: !canHide && 'hiding the router needs Node 22.15 or later',
  },
  () => {
    const out = withoutRouter(`import { part, render } from '@rulecad/pcb';
try { await render(${board("{ A: ['R1.1', 'R2.1'] }")}); console.log('built'); } catch (e) { console.log(e.message); }`);
    assert.match(out, /the autorouter isn't installed/);
    assert.ok(
      out.includes(`npm install ${ROUTER}@${pj.peerDependencies[ROUTER]}`),
      `the message gives the install line: ${out}`,
    );
  },
);

test(
  'a board the rules draw whole builds, and makes its Gerbers and drill files, without the router',
  { skip: !canHide && 'hiding the router needs Node 22.15 or later' },
  () => {
    const out = withoutRouter(`import { part, render, fabFiles } from '@rulecad/pcb';
const files = await fabFiles(await render(${board('{}')}), 'b');
console.log(Object.keys(files).sort().join(' '));`);
    assert.match(out, /b\.GTL/);
    assert.match(out, /b-PTH\.DRL/);
  },
);

test('a router installed at another version than pcb names is refused, with the line that installs the right one', async () => {
  const want = pj.peerDependencies[ROUTER],
    module = { stand: 'in' };
  assert.equal(
    await loadRouter(
      async () => module,
      async () => want,
    ),
    module,
    'the version pcb names loads',
  );
  for (const have of ['0.0.999', null])
    await assert.rejects(
      loadRouter(
        async () => module,
        async () => have,
      ),
      (e) =>
        e.message.includes(have ? `version ${have}` : 'cannot be read') &&
        e.message.includes(`npm install ${ROUTER}@${want}`),
    );
});

test('the router pcb finds is the one installed for its tests, at the version it names', async () => {
  assert.ok(await loadRouter(), 'loads, and is not refused');
});

test('a router that is installed but fails to load says its own reason, not that it is missing', async () => {
  const inner = Object.assign(
    new Error(`Cannot find package 'polygon-clipping' imported from /x/node_modules/${ROUTER}/dist/index.js`),
    { code: 'ERR_MODULE_NOT_FOUND' },
  );
  await assert.rejects(
    loadRouter(() => Promise.reject(inner)),
    (e) => e === inner,
  );
});
