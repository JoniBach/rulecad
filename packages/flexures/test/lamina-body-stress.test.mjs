// Every lamina body is checked for strength (lamina.body, #374): the physics moves a body that is not a flexure as one
// rigid piece, so a catch whose hook lip bends past where it yields under the push it rides over passed every check.
// Each body is now a plate held where its flexures meet it and loaded by what touches it at the step of each
// transition where the most pushes on it: a 0.6 mm lip fails on strain, a stout one passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina, laminaCache } from '@rulecad/flexures';
import { hookLipCatch } from './hook-lip-catch.mjs';

const bodyOf = (m, b) => m.findings.filter((f) => f.code === 'lamina.body' && f.body === b);
const said = (m) =>
  m.findings
    .filter((f) => f.code === 'lamina.body')
    .map((f) => `${f.level} ${f.text}`)
    .join('; ') || 'no lamina.body finding';

test('a catch with a 0.6 mm hook lip fails lamina.body on strain under the push of what it rides over', async () => {
  const m = await lamina(hookLipCatch({ lip: 0.6 }));
  const [f] = bodyOf(m, 'catch');
  assert.ok(f, said(m));
  assert.equal(f.level, 'fail', said(m));
  assert.ok(f.strain > f.limit, `${f.strain} over ${f.limit}`);
  assert.ok(
    f.loads.some((l) => l.kind === 'contact' && l.by === 'ground' && l.force > 1),
    `loaded by the bump on the frame: ${JSON.stringify(f.loads)}`,
  );
  // (part-way over the bump, going up or coming back down)
  assert.ok(f.t > 0 && f.t < 1, `${f.from} to ${f.to} at ${f.t}`);
  assert.match(
    f.text,
    /catch: going from (rest to up|up to back), \d+% of the way, with the ground pushing \d+\.\d+ N/,
  );
  assert.match(f.text, /over the limit of 1\.25%/);
  assert.match(f.text, /as much as the spring that drives it moves/);
  // (where it bends: at the lip's root, where it stands up from the block)
  assert.ok(Math.abs(f.at[1] - 21) < 0.5 && f.at[0] > 63.5 && f.at[0] < 64.6, `at the lip's root: ${f.at}`);
  // Every body has its finding: the slider, driven by the hand, bends nowhere that matters
  const [s] = bodyOf(m, 'slider');
  assert.ok(s && s.level === 'pass', said(m));
});

test('the same catch with a stout lip passes lamina.body', async () => {
  const m = await lamina(hookLipCatch({ lip: 2.5 }));
  const [f] = bodyOf(m, 'catch');
  assert.ok(f, said(m));
  assert.equal(f.level, 'pass', said(m));
  assert.ok(f.strain > 0 && f.strain < f.limit / 2, `${f.strain} well within ${f.limit}`);
  assert.ok(f.flex > 0 && f.flex < 0.05, `it bends ${f.flex} mm`);
});

test('the thin lip still fails on a large body, whose grid is too coarse to read the lip closely', async () => {
  // (the plate is laid on a grid sized by the whole body, a third of a mm a square here: the 0.6 mm lip is under two
  // squares through, and its strain read 0.77% on that grid alone; it is read again on a finer grid round the lip and
  // the push near it)
  const m = await lamina(hookLipCatch({ lip: 0.6, large: true }));
  const [f] = bodyOf(m, 'catch');
  assert.ok(f, said(m));
  assert.equal(f.level, 'fail', said(m));
  assert.ok(f.strain > f.limit, `${f.strain} over ${f.limit}`);
  assert.ok(Math.abs(f.at[1] - 21) < 0.5 && f.at[0] > 63.5 && f.at[0] < 64.6, `at the lip's root: ${f.at}`);
  const stout = bodyOf(await lamina(hookLipCatch({ lip: 2.5, large: true })), 'catch')[0];
  assert.equal(stout?.level, 'pass', said(m));
});

test('the body check is a stage kept between builds: a second build reads it back', async () => {
  const files = new Map(),
    log = [];
  laminaCache({
    salt: 'body stress',
    get: (k) => {
      log.push(`${files.has(k) ? 'hit' : 'miss'} ${k.split('-')[0]}`);
      return files.get(k);
    },
    put: (k, text) => {
      files.set(k, text);
    },
  });
  try {
    const first = bodyOf(await lamina(hookLipCatch()), 'catch');
    assert.ok(log.includes('miss body'), log.join('; '));
    log.length = 0;
    const again = bodyOf(await lamina(hookLipCatch()), 'catch');
    assert.ok(log.includes('hit body') && !log.some((x) => x.startsWith('miss')), log.join('; '));
    assert.deepEqual(again, first);
    log.length = 0;
    await lamina(hookLipCatch({ lip: 0.8 }));
    assert.ok(log.includes('miss body'), `another lip misses: ${log.join('; ')}`);
  } finally {
    laminaCache(null);
  }
});

test('with the physics off, each body says its strength is not checked', async () => {
  const m = await lamina({ ...hookLipCatch(), physics: false });
  for (const b of ['slider', 'catch']) {
    const [f] = bodyOf(m, b);
    assert.ok(f && f.level === 'info' && /strength isn't checked/.test(f.text), said(m));
  }
});
