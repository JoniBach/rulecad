// The docs site's Markdown renderer (docs/md.mjs) leaves out a line that is only an HTML comment: such a line is for the
// tools that read the README (the browser test's "not run in a browser" before a block), not for the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdown } from '../docs/md.mjs';

test('docs: a line that is only a comment is left off the page', () => {
  const html = markdown('Text.\n\n<!-- not run in a browser: needs a board -->\n```js\nrun();\n```\n');
  assert.ok(!html.includes('not run'), html);
  assert.match(html, /<p>Text\.<\/p>/);
  assert.match(html, /<pre data-lang="js"><code>run\(\);<\/code><\/pre>/);
});
