// Frames and flexures by topic, and the helpers that left the main entries (issue #491, review finding
// architecture-15). @rulecad/frames gave 185 names from one entry and @rulecad/flexures 160, so a developer after one
// part searched them all; flexures' need and robots' refuse and zeros were helpers made public by accident; and
// model-link's transform sums (mul, inv, turn) sat among the link's format. Now frames and flexures give subpaths by
// topic, each the same functions as the main entry (which still gives every name, the owner's choice for now); need is
// on @rulecad/flexures/inputs alone; refuse and zeros are robots' own; and mul, inv and turn are on
// @rulecad/model-link/matrix, where the kit's own code imports them from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './browser-promise.mjs';

// Each topic subpath, and names it must give: a sample that says the topic is the one meant
const TOPICS = {
  '@rulecad/frames/guides': ['rail', 'railModel', 'wheels', 'slider', 'rodsLayout', 'rodSag', 'beltLayout'],
  '@rulecad/frames/panels': ['panel', 'panelModel', 'panelClip', 'hinge', 'latch', 'magnetCatch'],
  '@rulecad/frames/joints': ['joinModel', 'joinStiffness', 'bracket', 'plate', 'boughtFitting', 'slotNut'],
  '@rulecad/flexures/bistables': ['bistable', 'tiltedBistable', 'buckledSwitch', 'snapCurve', 'youngBistable'],
  '@rulecad/flexures/pivots': ['notchHinge', 'filletHinge', 'cartwheel', 'butterflyPivot', 'rollingJoint'],
  '@rulecad/flexures/lattices': ['latticeCell', 'latticeBlock', 'latticeBlockModel', 'latticeFindings'],
};
const mainOf = (entry) => entry.split('/').slice(0, 2).join('/');

test('frames and flexures can be imported by topic, each name the very one the main entry gives', async () => {
  for (const [entry, sample] of Object.entries(TOPICS)) {
    const topic = await import(entry),
      main = await import(mainOf(entry));
    for (const n of sample) assert.equal(typeof topic[n], 'function', `${entry} gives ${n}`);
    for (const [n, v] of Object.entries(topic))
      assert.equal(main[n], v, `${entry}'s ${n} is not ${mainOf(entry)}'s ${n}: a topic passes the same one on`);
  }
});

test("need, robots' refuse and zeros are not exported by the main entries; need is on @rulecad/flexures/inputs", async () => {
  const flexures = await import('@rulecad/flexures'),
    robots = await import('@rulecad/robots'),
    inputs = await import('@rulecad/flexures/inputs');
  assert.ok(!('need' in flexures), '@rulecad/flexures still gives need');
  assert.ok(!('refuse' in robots), '@rulecad/robots still gives refuse');
  assert.ok(!('zeros' in robots), '@rulecad/robots still gives zeros');
  assert.equal(typeof robots.refusal, 'function', "robots' refusal stays, the name #490 gave it");
  assert.deepEqual(Object.keys(inputs).sort(), ['need', 'printerOf', 'said']);
  assert.equal(inputs.said, flexures.said);
  assert.equal(inputs.printerOf, flexures.printerOf);
  assert.throws(() => inputs.need('mine', { length: 40 }, ['length', 'thickness']), { code: 'flexure.size' });
});

test("model-link's transform sums are on @rulecad/model-link/matrix, and the main entry's are the same, for a release", async () => {
  const matrix = await import('@rulecad/model-link/matrix'),
    link = await import('@rulecad/model-link');
  assert.deepEqual(Object.keys(matrix).sort(), ['inv', 'mul', 'turn']);
  for (const n of ['mul', 'inv', 'turn']) assert.equal(link[n], matrix[n], `@rulecad/model-link's ${n}`);
  const m = matrix.turn([0, 0, 90]);
  m[3] = 5;
  const back = matrix.mul(m, matrix.inv(m));
  [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0].forEach((v, i) => assert.ok(Math.abs(back[i] - v) < 1e-12, `m · m⁻¹ at ${i}`));
});

// The kit's own code that uses them (cad's library and command, the model page's modules, the seeded defects' checks)
function sources() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!['node_modules', 'model-link', 'robots'].includes(e.name)) walk(p);
      } else if (e.name.endsWith('.mjs')) out.push(p);
    }
  };
  for (const d of ['packages/cad/lib', 'packages/cad/bin', 'packages/cad/test', 'packages/viewer/site', 'test/defects'])
    walk(path.join(ROOT, d));
  return out;
}

test("the kit's own code imports mul, inv and turn from the matrix subpath, not the main entry", () => {
  // a static import's braces, or a destructured dynamic import, from model-link's main entry (or its copy in the page)
  const from =
    /\{([^}]*)\}\s*(?:from\s*|=\s*await import\()\s*'(?:@rulecad\/model-link|\.\/model-link\/model-link\.mjs)'/g;
  const found = [];
  for (const file of sources()) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(from)) {
      const names = m[1].split(',').map((n) => n.trim().split(/\s+as\s+|\s*:\s*/)[0]);
      for (const n of names.filter((x) => ['mul', 'inv', 'turn'].includes(x)))
        found.push(`${path.relative(ROOT, file)}: ${n}`);
    }
    if (/modelLink\.(mul|inv|turn)\b/.test(src)) found.push(`${path.relative(ROOT, file)}: modelLink.<sum>`);
  }
  assert.deepEqual(found, [], 'import these from @rulecad/model-link/matrix (./model-link/matrix.mjs in the page)');
});
