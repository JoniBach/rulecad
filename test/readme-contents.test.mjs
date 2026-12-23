// The big references (the cad, fixings, frames and flexures READMEs) open on a contents list, and the list is kept
// current: scripts/contents.mjs writes it, and this fails when a heading has moved on without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { READMES, contentsBlock, withContents } from '../scripts/contents.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('readme contents: each big README opens on a contents list that is current', () => {
  for (const rel of READMES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const start = src.split(/\r?\n/).indexOf('<!-- contents -->');
    assert.ok(start > 0 && start < 40, `${rel} has no contents list near its top`);
    assert.equal(withContents(src), src, `${rel}: its contents list is out of date. Run: node scripts/contents.mjs`);
  }
});

test('readme contents: the list holds the ## and ### headings by their GitHub anchors', () => {
  const src =
    '# @rulecad/x\n\nWhat it is.\n\n```js\nx();\n```\n\n## One\n\n### `a` and [b](https://b.org/)\n\n#### Deep\n\n## One\n';
  const block = contentsBlock(src);
  assert.equal(
    block,
    [
      '<!-- contents -->',
      '**Contents**',
      '',
      '- [One](#one)',
      '  - [`a` and b](#a-and-b)',
      '- [One](#one-1)',
      '<!-- /contents -->',
    ].join('\n'),
  );
  // a README with none gets one after the paragraph under its title, and then nothing changes
  const added = withContents(src);
  assert.ok(added.startsWith(`# @rulecad/x\n\nWhat it is.\n\n${block}\n\n\`\`\`js`), added);
  assert.equal(withContents(added), added);
  // a new heading makes the list stale, and the block is rewritten in place
  const grown = `${added}\n## Two\n`;
  assert.notEqual(withContents(grown), grown);
  assert.match(withContents(grown), /- \[Two\]\(#two\)\n<!-- \/contents -->\n\n```js/);
  // a README checked out with Windows line ends (\r\n) reads as current, and keeps its line ends
  const crlf = added.replace(/\n/g, '\r\n');
  assert.equal(withContents(crlf), crlf);
  assert.equal(withContents(grown.replace(/\n/g, '\r\n')), withContents(grown).replace(/\n/g, '\r\n'));
  // a block with no end is a mistake to mend by hand, not one to write round
  assert.throws(() => withContents('# x\n\n<!-- contents -->\n\n## A\n'), /closed with/);
});

test('readme contents: a backslash in a heading does not break its item in the list', () => {
  // ("[a\\]" would read as a bracket escaped, and the link would never close)
  assert.match(contentsBlock('# x\n\n## a \\\n'), /^- \[a \\\\\]\(#a-\)$/m);
});
