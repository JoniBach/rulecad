// scripts/readme-blocks.mjs, the one extractor every package's test/readme.test.mjs runs its README through (issue
// #431): what it reads as a JavaScript block, as its output and as a reason not to run it, and that a block runs as a
// reader's file would, with nothing of the test's in scope.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readmeBlocks, runBlock } from '../scripts/readme-blocks.mjs';

test('a JavaScript block is read from its fences, with the text block under it as its output', () => {
  const md = [
    '# x',
    '',
    '```json',
    '{ "a": 1 }',
    '```',
    '',
    '```js',
    "console.log('hi');",
    '```',
    '',
    '```text',
    'hi',
    '```',
    '',
    '```javascript',
    'const a = 1;',
    '```',
    '',
    'Some words.',
    '',
    '```text',
    'not its output: words come between',
    '```',
  ].join('\r\n');
  assert.deepEqual(readmeBlocks(md), [
    { line: 7, code: "console.log('hi');\n", expected: 'hi\n' },
    { line: 15, code: 'const a = 1;\n' },
  ]);
});

test('a block inside another fence is not read, nor a bare fence taken for a closing one', () => {
  const md = ['````md', '```js', 'nope()', '```', '````', '', '```', 'plain', '```', '', '```js', 'yes()', '```'].join(
    '\n',
  );
  assert.deepEqual(
    readmeBlocks(md).map((b) => b.code),
    ['yes()\n'],
  );
});

test('a no-run or slow comment above a fence says why, with other comments between', () => {
  const md = [
    '<!-- no-run: needs your board -->',
    '<!-- not run in a browser: needs Node -->',
    '```js',
    'a()',
    '```',
    '',
    '<!-- slow: about seven minutes -->',
    '',
    '```js',
    'b()',
    '```',
    '',
    'words',
    '<!-- no-run: too far up -->',
    'more words',
    '```js',
    'c()',
    '```',
  ].join('\n');
  const [a, b, c] = readmeBlocks(md);
  assert.equal(a.skip, 'needs your board');
  assert.equal(b.slow, 'about seven minutes');
  assert.ok(!b.skip && !c.skip && !c.slow, 'a comment counts only straight above its fence');
});

test('a block indented in a list item is read too, without its indent, with its no-run comment and its output', () => {
  const md = [
    '- **A library:**',
    '',
    '  <!-- no-run: needs a workspace -->',
    '  ```js',
    "  const a = await status('home');",
    '    a.go();',
    '  ```',
    '- Next:',
    '',
    '  ```js',
    "  console.log('hi');",
    '  ```',
    '',
    '  ```text',
    '  hi',
    '  ```',
    '',
    '  ```json',
    '  ```js',
    '  ```',
  ].join('\n');
  assert.deepEqual(readmeBlocks(md), [
    { line: 4, code: "const a = await status('home');\n  a.go();\n", skip: 'needs a workspace' },
    { line: 10, code: "console.log('hi');\n", expected: 'hi\n' },
  ]);
});

test("a block runs in a folder of its own, imports the kit's packages, and fails on what it leaves undefined", async () => {
  const ok = await runBlock(
    "import { evaluate } from '@rulecad/variables';\nconsole.log(evaluate('2 * 3', () => 0));\n",
  );
  assert.ok(ok.ok, ok.stderr);
  assert.equal(ok.stdout, '6\n');
  const bad = await runBlock('console.log(v.x1c.line);\n');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /ReferenceError: v is not defined/);
});
