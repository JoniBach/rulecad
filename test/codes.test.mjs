// One registry of finding codes per package (scripts/codes.mjs, issue #503): every code a package's source gives, in a
// finding or a refusal, has an entry in its codes.mjs with the levels it is given at, what it means and what to do;
// every entry is a code the source still gives; and the page of finding codes, the flexures README's lamina table and
// cad's Checks list are as the registries write them. (scripts/check-codes.mjs holds the other side for cad: that each
// of its codes has a test that builds it.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { guard, codesIn, LEVELS } from '../scripts/codes.mjs';

test('every package that gives codes registers each, with a meaning and a fix, and the documents are current', async () => {
  const r = await guard();
  assert.deepEqual(r.problems, []);
  // the packages that give codes, each with its registry
  for (const p of ['cad', 'fea', 'fixings', 'flexures', 'frames', 'gears', 'pcb', 'printcheck', 'robots', 'variables'])
    assert.ok(r.packages[p]?.registry, `@rulecad/${p} has a registry`);
  // codes given each way the kit gives one: a finding's code, a helper's argument, a built code, a refusal
  const given = (p, c) => r.packages[p].given.has(c);
  assert.ok(given('flexures', 'lamina.seat'));
  assert.ok(given('fixings', 'fasten.stack'), 'fasten.* is read from @rulecad/fixings/check');
  assert.ok(given('frames', 'frame.tip'), 'frame.* is read from @rulecad/frames/check');
  assert.ok(given('cad', 'edit.part'), 'a refusal, new CadError(code, ...)');
  assert.ok(given('robots', 'gait.*'), 'a code built from parts');
  for (const [p, { registry }] of Object.entries(r.packages))
    for (const [c, e] of Object.entries(registry))
      assert.ok(
        e.levels.every((l) => LEVELS.includes(l)),
        `${p} ${c}`,
      );
});

test('the documents are written from the registries, not by hand', () => {
  const flex = fs.readFileSync('packages/flexures/README.md', 'utf8'),
    cad = fs.readFileSync('packages/cad/README.md', 'utf8');
  assert.match(flex, /<!-- codes: lamina, written by node scripts\/codes\.mjs/);
  assert.match(cad, /<!-- codes: checks, written by node scripts\/codes\.mjs/);
  // the bed is the printer's, never a size fixed in the README
  const checks = cad.slice(cad.indexOf('## Checks'), cad.indexOf('\n## ', cad.indexOf('## Checks') + 3));
  assert.doesNotMatch(checks, /256 mm/);
  assert.match(checks, /printer\.bed/);
  assert.ok(fs.existsSync('docs/guides/finding-codes.md'));
});

// A small repository of the kit's shape: one package that gives codes, its registry and its README
function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codes-registry-'));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), text);
  }
  return root;
}
const PACKAGE = JSON.stringify({ name: '@rulecad/demo', files: ['*.mjs', 'README.md'], exports: './demo.mjs' });
const SOURCE = `
const f = (level, text, code) => ({ level, text, code });
export function check(part, name) {
  if (!part) throw Object.assign(new Error('no part'), { code: 'demo.input' });
  return [f('fail', 'too wide', 'demo.wide'), { level: 'warn', text: 'loose', code: \`demo.part.\${name}\` }];
}
`;
const entry = (levels) => ({ levels, meaning: 'What the check found.', fix: 'What to do about it.' });
const registry = (codes) => `export const codes = ${JSON.stringify(codes)};\n`;

test('a code given but not registered, or registered but no longer given, fails', async () => {
  const root = fixture({
    'packages/demo/package.json': PACKAGE,
    'packages/demo/demo.mjs': SOURCE,
    'packages/demo/codes.mjs': registry({ 'demo.wide': entry(['warn']), 'demo.old': entry(['fail']) }),
  });
  try {
    const { problems } = await guard({ root });
    const has = (re) =>
      assert.ok(
        problems.some((p) => re.test(p)),
        `${re} in:\n${problems.join('\n')}`,
      );
    has(/demo\.input.*not registered|demo\.input.*codes\.mjs/);
    has(/demo\.part\.\*/);
    has(/demo\.old/);
    has(/demo\.wide.*fail/); // given at fail, which its entry lacks
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a package that gives codes and has no registry fails, and one that registers them all passes', async () => {
  const bare = fixture({ 'packages/demo/package.json': PACKAGE, 'packages/demo/demo.mjs': SOURCE });
  const whole = fixture({
    'packages/demo/package.json': PACKAGE,
    'packages/demo/demo.mjs': SOURCE,
    'packages/demo/codes.mjs': registry({
      'demo.input': entry(['refused']),
      'demo.part.*': entry(['warn']),
      'demo.wide': entry(['fail']),
    }),
  });
  try {
    const a = await guard({ root: bare });
    assert.ok(
      a.problems.some((p) => /has no packages\/demo\/codes\.mjs/.test(p)),
      a.problems.join('\n'),
    );
    const b = await guard({ root: whole });
    // only the page of codes is missing: --write makes it
    assert.deepEqual(
      b.problems.filter((p) => !p.startsWith('docs/guides/finding-codes.md')),
      [],
    );
  } finally {
    for (const r of [bare, whole]) fs.rmSync(r, { recursive: true, force: true });
  }
});

test('an entry needs real words, known levels and no extra fields, and must ship', async () => {
  const root = fixture({
    'packages/demo/package.json': JSON.stringify({ name: '@rulecad/demo', files: ['demo.mjs'] }),
    'packages/demo/demo.mjs': `export const f = () => ({ level: 'fail', text: 'x', code: 'demo.wide' });`,
    'packages/demo/codes.mjs': registry({ 'demo.wide': { levels: ['bad'], meaning: '', fix: 'tbd', more: 1 } }),
  });
  try {
    const { problems } = await guard({ root });
    const has = (re) =>
      assert.ok(
        problems.some((p) => re.test(p)),
        `${re} in:\n${problems.join('\n')}`,
      );
    has(/not in the package's files/);
    has(/levels must be/);
    has(/meaning/);
    has(/fix/);
    has(/more/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the scanner reads codes from helpers, constants and refusals', () => {
  const root = fixture({
    'packages/demo/demo.mjs': `
const WIDE = 'demo.wide';
function say(level, text, code) { return { level, text, code }; }
class DemoError extends Error { constructor(code, text) { super(text); this.code = code; } }
export const run = (ok) => [say('warn', 'wide', WIDE), ok ? say('pass', 'fine', 'demo.fine') : null];
export const stop = () => { throw new DemoError('demo.stop', 'no'); };
export const many = { codes: ['demo.a', 'demo.b'] };
`,
  });
  try {
    const given = codesIn(['packages/demo/demo.mjs'], { root });
    for (const c of ['demo.wide', 'demo.fine', 'demo.stop', 'demo.a', 'demo.b']) assert.ok(given.has(c), c);
    assert.deepEqual([...given.get('demo.wide').levels], ['warn']);
    assert.deepEqual([...given.get('demo.stop').levels], ['refused']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("what a build copies in from another package and git ignores is not the package's own (the viewer's site/robots/)", async () => {
  const root = fixture({
    '.gitignore': 'packages/demo/site/copied/\n',
    'packages/demo/package.json': JSON.stringify({ name: '@rulecad/demo', files: ['site'] }),
    'packages/demo/site/page.mjs': `export const page = () => 'no codes here';\n`,
    'packages/demo/site/copied/robots.mjs': `export const f = () => ({ level: 'fail', text: 'x', code: 'gait.stance' });\n`,
  });
  try {
    spawnSync('git', ['init', '-q'], { cwd: root });
    const { problems, packages } = await guard({ root });
    assert.equal(packages.demo, undefined, 'the copied module is left out, so the package gives no codes');
    assert.ok(!problems.some((p) => /@rulecad\/demo/.test(p)), problems.join('\n'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a README that has lost its markers fails, and a stale table is written afresh', async () => {
  const root = fixture({
    'packages/flexures/package.json': JSON.stringify({ name: '@rulecad/flexures', files: ['*.mjs', 'README.md'] }),
    'packages/flexures/flexures.mjs': `export const f = () => ({ level: 'fail', text: 'x', code: 'lamina.seat' });`,
    'packages/flexures/codes.mjs': registry({ 'lamina.seat': entry(['fail']) }),
    'packages/flexures/README.md': '# flexures\n\n| Code | What |\n|---|---|\n| `lamina.seat` | by hand |\n',
  });
  try {
    let { problems } = await guard({ root });
    assert.ok(
      problems.some((p) => /README\.md has lost its markers for the lamina codes/.test(p)),
      problems.join('\n'),
    );
    fs.writeFileSync(
      path.join(root, 'packages/flexures/README.md'),
      '# flexures\n\n<!-- codes: lamina, written by node scripts/codes.mjs --write from codes.mjs; do not edit -->\n' +
        'old\n<!-- /codes -->\n',
    );
    ({ problems } = await guard({ root }));
    assert.ok(
      problems.some((p) => /flexures\/README\.md is not as the registries give it/.test(p)),
      problems.join('\n'),
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
