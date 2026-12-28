// The guide "Your own part" (docs/guides/your-own-part.md, issue #439): the step after the tutorial, replayed as
// written by replay(), as TUTORIAL.md is in examples.test.mjs. Every file it names is written and every cad command it
// gives runs to pass, in a workspace npm create rulecad makes; then the part it ends on is checked for what the guide
// says it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, ok, replay, templateDesignsClean, remove } from './helpers.mjs';

const GUIDE = fileURLToPath(new URL('../../../docs/guides/your-own-part.md', import.meta.url));

test('your own part: the tutorial ends on it, and the workspace and the reference send makers to it', () => {
  const read = (u) => fs.readFileSync(fileURLToPath(new URL(u, import.meta.url)), 'utf8');
  const tutorial = read('../TUTORIAL.md');
  assert.match(
    tutorial.slice(tutorial.indexOf('## Where next')),
    /\]\(https:\/\/jonibach\.github\.io\/rulecad\/docs\/your-own-part\/\)/,
  );
  assert.match(read('../../create-rulecad/template/README.md'), /docs\/your-own-part\//);
  assert.match(read('../README.md'), /docs\/your-own-part\//);
});

test('your own part: every file and command in the guide works as written, in a workspace npm create rulecad makes', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'own-part-')),
    ws = path.join(root, 'my-designs');
  const trustedBefore = process.env.CAD_TRUSTED;
  process.env.CAD_TRUSTED = path.join(root, '.trusted.json');
  try {
    const { text, files, commands } = replay(GUIDE, ws);
    assert.ok(files >= 5 && commands >= 10, `${files} files, ${commands} commands`);
    const lines = text.split('\n').length;
    assert.ok(lines >= 150 && lines <= 250, `the guide is short: ${lines} lines`);
    // what each step is for is in the part it ends on: round corners and a chamfer, screws from v.fixings, the
    // socket from the dowel's own diameter, and a fit to the dowel
    for (const step of ['round: v.corner', 'bottom: v.chamfer', "v.fixings.countersink('M4'", 'dowel.diameter'])
      assert.ok(text.includes(step), `the guide shows ${step}`);
    const peg = ok(ws, ['check', 'home/peg']);
    assert.match(peg, /a countersink for an M4 flat head/);
    assert.match(ok(ws, ['why', 'home/peg.bore']), /diameter = 10 mm {2}\(home\/dowel\) {2}\[measured\]/);
    // the socket follows the dowel: a thicker dowel measured into its file, and the fit still holds
    const dowel = path.join(ws, 'projects/home/objects/dowel.json'),
      json = fs.readFileSync(dowel, 'utf8');
    fs.writeFileSync(dowel, json.replace('"value": 10,', '"value": 12,'));
    assert.match(ok(ws, ['check', 'home/peg-on-dowel']), /The dowel in its socket: closest gap 0\.2\d+ mm/);
    // and a socket typed in as a number would not have followed it: the fit fails, with what it found
    ok(ws, ['set', 'home/peg', 'bore=10.5']);
    fs.writeFileSync(dowel, json.replace('"value": 10,', '"value": 11,'));
    const r = run(ws, ['check', 'home/peg-on-dowel']);
    assert.ok(r.code !== 0 && /✗ .*(The dowel in its socket|overlap)/.test(r.out), r.out);
    templateDesignsClean(ws, 'your own part'); // the workspace's own designs, as they were (issue #428)
  } finally {
    if (trustedBefore === undefined) delete process.env.CAD_TRUSTED;
    else process.env.CAD_TRUSTED = trustedBefore;
    remove(root);
  }
});
