// cad and the model page say how to fasten each joint in the same words, from one function (issue #589). The model
// page kept its own copy of cad's sentence, and the copy fell behind: for a printed bolt `cad order` said "to 0.2 N m
// and no further (a printed bolt, turned by hand, not tightened)" while a shared link's build page said only "to
// 0.2 N m", as of a steel screw done up with a key. The sentence is now @rulecad/model-link's fastenerText
// (build-text.mjs), which cad's lib/order.mjs passes on and the page's site/build-page.mjs imports. This holds both to
// it: cad's is that very function, and the build page, made here in a stand-in for the browser's document, writes for
// each kind of tightening what cad writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fastenerText } from '@rulecad/model-link';
import { fastenerText as cadText } from '../packages/cad/lib/order.mjs';
import { standIn, HOOKS } from '../packages/viewer/test/build-page-stand-in.mjs';

// A fastening of each kind of tightening, as cad's order gives them to a link's build page
const FASTENINGS = {
  'a printed bolt': {
    fit: 'plate to rail',
    fastener: 'M6 printed bolt 17',
    count: 4,
    tighten: { torque: 0.2, given: true, hand: true },
  },
  'a given torque': {
    fit: 'lid to box',
    fastener: 'M3 cap 12',
    count: 2,
    key: '2.5 mm hex key',
    tighten: { torque: 0.6, given: true },
  },
  "the joint's load": {
    fit: 'arm to hub',
    fastener: 'M4 cap 16',
    count: 1,
    key: '3 mm hex key',
    tighten: { torque: 1.1, given: false, load: true },
  },
  'the thread': {
    fit: 'foot to leg',
    fastener: 'M3 cap 8',
    count: 3,
    key: '2.5 mm hex key',
    tighten: { torque: 0.35, given: false, thread: true },
  },
  'the seat': {
    fit: 'bracket to beam',
    fastener: 'M5 button 10',
    count: 2,
    key: '8 mm spanner',
    tighten: { torque: 2.4, given: false },
  },
};

// What the build page writes under a step that has this one fastening
async function onThePage(f) {
  const { box, buildPage } = await standIn();
  const order = { steps: [{ n: 1, items: ['plate'], object: 'plate', dir: [0, 0, 1], fasteners: [f] }] };
  buildPage({ build: { order } }, HOOKS());
  const lines = box.querySelectorAll('ol.steps span.fix').map((e) => e.textContent);
  assert.equal(lines.length, 1, `the step shows its fastening: ${box.textContent}`);
  return lines[0];
}

test("cad's fastenerText is model-link's, the very function", () => {
  assert.equal(cadText, fastenerText);
});

test('the build page says of a printed bolt what cad order says: turned by hand, and no further', async () => {
  const said = await onThePage(FASTENINGS['a printed bolt']);
  assert.equal(said, cadText(FASTENINGS['a printed bolt']));
  assert.match(said, /to 0\.2 N m and no further \(a printed bolt, turned by hand, not tightened\)/);
});

for (const [kind, f] of Object.entries(FASTENINGS))
  test(`the build page and cad order say the same of a fastening tightened by ${kind}`, async () => {
    assert.equal(await onThePage(f), cadText(f));
  });

test('neither cad nor the page keeps a sentence of its own for how tight', () => {
  for (const file of ['packages/cad/lib/order.mjs', 'packages/viewer/site/build-page.mjs']) {
    const source = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /N m at most|fastenerText\s*=/, `${file} writes the sentence itself`);
  }
});
