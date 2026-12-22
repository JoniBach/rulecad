// A machine's whole assembly checked on a small computer (issue #517): the arm that `npm create rulecad --machine arm`
// makes, checked from cold with V8's heap held to 1 GB, finishes, and the cad process's own peak resident memory stays
// under 1 GB. The peak is read as well as the heap capped because meshes kept in ArrayBuffers and Manifold's memory
// sit outside V8's heap, so a run can stay inside its heap cap and still grow past what a 1 to 2 GB container has.
// A cold check of the arm takes 40 s or more, so it runs nightly with the other slow tests (SLOW, helpers.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAD, ROOT_MODULES, SLOW, cadIn, remove, runNode } from './helpers.mjs';

const LIMIT_MB = 1024;

test('the arm machine checks from cold under a 1 GB heap, its peak resident memory under 1 GB', SLOW, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'assembly-memory-')),
    ws = path.join(root, 'my-arm'),
    peakFile = path.join(root, 'peak.json'),
    hook = path.join(root, 'peak.mjs');
  try {
    runNode('the arm workspace made by npm create rulecad', [
      fileURLToPath(new URL('../create-rulecad/index.mjs', CAD)),
      ws,
      '--no-install',
      '--machine',
      'arm',
    ]);
    fs.symlinkSync(ROOT_MODULES, path.join(ws, 'node_modules'), 'junction'); // stands in for npm install
    // (loaded into the cad process alone, before its own code, by node's --import: at its exit it writes its peak
    // resident memory, in kilobytes as Node gives it. The designs' sandboxes are processes of their own, not counted)
    fs.writeFileSync(
      hook,
      `import fs from 'node:fs';\nprocess.on('exit', () => fs.writeFileSync(${JSON.stringify(peakFile)}, JSON.stringify(process.resourceUsage().maxRSS)));\n`,
    );
    const cad = cadIn(ws, {
      env: { CAD_TRUSTED: path.join(ws, '.trusted.json') },
      node: [`--max-old-space-size=${LIMIT_MB}`, '--import', pathToFileURL(hook).href],
    });
    const findings = cad.findings('check', 'arm/arm', '--json');
    const fails = findings.filter((x) => x.level === 'fail');
    assert.equal(fails.length, 0, fails.map((x) => `${x.code}: ${x.text}`).join('\n'));
    const peakMB = JSON.parse(fs.readFileSync(peakFile, 'utf8')) / 1024;
    assert.ok(peakMB < LIMIT_MB, `the cad process peaked at ${Math.round(peakMB)} MB resident, over ${LIMIT_MB} MB`);
  } finally {
    remove(root);
  }
});
