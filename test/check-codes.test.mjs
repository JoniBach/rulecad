// The guard on cad's finding codes (scripts/check-codes.mjs, issue #389): every code cad's checks and refusals give
// has a test that builds its fault and expects it at fail or warn, or is on test/check-codes.json, the list of those
// that had none when the guard came in, which may only shrink.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { guard, codesGiven, codesTested, readAllowed } from '../scripts/check-codes.mjs';

test('every cad finding code has a test that builds its fault, or is on the list of those that had none', () => {
  const r = guard();
  assert.deepEqual(r.problems, []);
  assert.ok(Object.keys(r.codes).length > 150, 'the codes are found in cad');
  // codes the guard must see, given each way cad gives one
  for (const c of ['fasten.stack', 'motor.accel', 'edit.part', 'fasten.slot', 'outline.schema', 'loop', 'joint.range'])
    assert.ok(c in r.codes, c);
  // and tested, by a case of their own (fasten-gaps.test.mjs, assembly-defects.test.mjs)
  for (const c of ['fasten.stack', 'joint.range', 'loop']) assert.ok(c in r.tested, c);
});

test('the list is in name order with no code twice', () => {
  const codes = readAllowed();
  assert.deepEqual(
    codes,
    [...new Set(codes)].sort((a, b) => a.localeCompare(b)),
  );
});

// A small repository of the same shape: cad's source, its tests and the seeded defects
function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-codes-'));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), text);
  }
  return root;
}

const SOURCE = {
  'packages/cad/lib/a.mjs': [
    "f('fail', 'too far', 'far', { code: 'part.far' });",
    "throw new CadError('edit.where', 'no such part');",
    "say('fasten.gap', 'fail', 'apart');",
    "for (const p of g.problems) say('fail', 'sheet.schema', p);",
    "f(ok ? 'pass' : 'fail', 'closed', 'closed', { code: 'loop' });",
    "const ERROR = { message: 'string', code: 'string' };", // (a table of types, not a code)
    'f(x.level, x.text, null, { code: x.code });', // (another package's code, passed on)
  ].join('\n'),
  'packages/cad/bin/cad.mjs': "out.push({ level: 'warn', code: 'units', text: 'not mm' });\n",
};

test('codes are found as code:, a CadError, a helper with the code first or after the level; not a table of types', () => {
  const root = fixture(SOURCE);
  try {
    assert.deepEqual(
      [...codesGiven({ root }).keys()],
      ['edit.where', 'fasten.gap', 'loop', 'part.far', 'sheet.schema', 'units'],
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a test counts when it expects the code at fail or warn or as a refusal; a pass, or a word of one code alone, does not', () => {
  const root = fixture({
    ...SOURCE,
    'packages/cad/test/a.test.mjs': [
      "assert.equal(by(f, 'part.far').level, 'fail');",
      "cad.refused('edit.where', 'set', 'p/x', 'w=1');",
      ...Array(8).fill('// ...'),
      "assert.equal(by(f, 'fasten.gap').level, 'pass');", // (a pass: it does not count)
      ...Array(8).fill('// ...'),
      "cad('add', 'loop', 'p/a');", // (the word loop, not the code: it does not count)
      "assert.equal(by(f, 'units').level, 'warn');", // (a code of one word, on a line with no "code")
      ...Array(8).fill('// ...'),
    ].join('\n'),
    'test/defects/sheet/bad.expect.json': JSON.stringify({ check: 'sheet', code: 'sheet.schema', level: 'fail' }),
    'test/defects/sheet/bad.good.expect.json': JSON.stringify({ check: 'sheet', code: 'loop', level: 'fail' }),
  });
  try {
    const tested = codesTested(codesGiven({ root }).keys(), { root });
    assert.deepEqual([...tested.keys()].sort(), ['edit.where', 'part.far', 'sheet.schema']);
    assert.equal(tested.get('part.far'), 'packages/cad/test/a.test.mjs:1');
    assert.equal(tested.get('sheet.schema'), 'test/defects/sheet/bad.expect.json');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a pass beside another code's fail, a filter for nothing failing, or a word in a comment does not count; a helper that holds the code does", () => {
  const root = fixture({
    'packages/cad/lib/b.mjs': ['c.ok', 'c.clean', 'c.said', 'c.held', 'c.kept', 'c.far']
      .map((c) => `f('info', '', '', { code: '${c}' });`)
      .join('\n'),
    'packages/cad/test/b.test.mjs': [
      "const heldOf = (f) => f.filter((x) => x.code === 'c.held');",
      ...Array(8).fill('// ...'),
      "test('one', () => {",
      "  assert.equal(by(f, 'c.ok').level, 'pass');", // (a pass, beside another code's fail)
      "  assert.equal(by(f, 'c.far').level, 'fail');",
      '});',
      ...Array(8).fill('// ...'),
      "test('two', () => {",
      "  assert.deepEqual(f.filter((x) => x.level === 'fail' || x.level === 'warn'), []);", // (nothing at fail or warn)
      "  assert.match(by(f, 'c.clean').text, /fine/);",
      "  assert.match(by(f, 'c.said').text, /fine/); // a short one fails by name, and an error budget",
      '});',
      ...Array(8).fill('// ...'),
      "test('three', () => {",
      "  const kept = f.filter((x) => x.code === 'c.kept');",
      ...Array(8).fill('  // ...'),
      '});',
      "test('four', () => {",
      ...Array(8).fill('  // ...'),
      "  assert.equal(heldOf(f)[0].level, 'warn');", // (the file's helper, used far from where it names the code)
      "  assert.equal(kept[0].level, 'fail');", // (another test's kept: not the one that holds c.kept)
      '});',
    ].join('\n'),
  });
  try {
    const tested = codesTested(codesGiven({ root }).keys(), { root });
    assert.deepEqual([...tested.keys()].sort(), ['c.far', 'c.held']);
    assert.equal(tested.get('c.held'), 'packages/cad/test/b.test.mjs:55', 'found where the helper is used');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the guard fails a new code with no test, a listed code now tested or gone, and a list grown since the base', () => {
  const root = fixture({
    ...SOURCE,
    'packages/cad/test/a.test.mjs': "assert.equal(by(f, 'part.far').level, 'fail');\n",
  });
  try {
    const untested = ['edit.where', 'fasten.gap', 'loop', 'sheet.schema', 'units'];
    // every untested code listed: it passes
    assert.deepEqual(guard({ root, allowed: untested }).problems, []);
    assert.deepEqual(guard({ root, allowed: untested }).untested, untested);
    // one left off: it fails, naming the code and the file that gives it
    const off = guard({ root, allowed: untested.filter((c) => c !== 'fasten.gap') }).problems;
    assert.equal(off.length, 1);
    assert.match(off[0], /^fasten\.gap \(packages\/cad\/lib\/a\.mjs\) has no test that builds its fault/);
    // a code listed that has its test, and one cad no longer gives: each is to be taken off
    const stale = guard({ root, allowed: [...untested, 'part.far', 'gone.away'] }).problems;
    assert.deepEqual(
      stale.map((p) => p.split(' ')[0]),
      ['part.far', 'gone.away'],
    );
    assert.match(stale.join('\n'), /part\.far now has its test \(packages\/cad\/test\/a\.test\.mjs:1\)/);
    assert.match(stale.join('\n'), /gone\.away is on test\/check-codes\.json but cad no longer gives it/);
    // a list longer than the base's: it may only shrink
    const grown = guard({ root, allowed: untested, base: untested.filter((c) => c !== 'units') }).problems;
    assert.deepEqual(grown, [
      'units was added to test/check-codes.json: the list may only shrink; give the code a test instead',
    ]);
    assert.deepEqual(guard({ root, allowed: untested, base: [...untested, 'old.code'] }).problems, []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
