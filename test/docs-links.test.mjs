// The docs site's Markdown renderer (docs/md.mjs) and links in the READMEs it reads: a link may go to a web page, a
// page here or a heading, and its address can't break out of the href it is written into.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inline } from '../docs/md.mjs';

test('docs links: http(s), relative and # links are kept, any other kind is shown as its words', () => {
  assert.equal(inline('[a](https://x.org/?a=1&b=2)'), '<a href="https://x.org/?a=1&amp;b=2">a</a>');
  assert.equal(inline('[d](#top) [e](../y.md)'), '<a href="#top">d</a> <a href="../y.md">e</a>');
  assert.equal(inline('[run](javascript:alert`1`)'), 'run');
  assert.equal(inline('[run](JavaScript:x) [pic](data:text/html,x)'), 'run pic');
  // a scheme spelt with an entity (&#58; and &colon; are colons once a browser reads the href) stays words in the href
  assert.equal(inline('[run](javascript&#58;alert)'), '<a href="javascript&amp;#58;alert">run</a>');
  assert.equal(inline('[run](javascript&colon;alert)'), '<a href="javascript&amp;colon;alert">run</a>');
});

test('docs links: a quote in an address is escaped, so it stays inside the href', () => {
  assert.equal(inline('[c](x.html"onmouseover="alert)'), '<a href="x.html&quot;onmouseover=&quot;alert">c</a>');
  // and in what the page's own link() makes of it
  assert.equal(
    inline('[c](a"b)', (u) => `https://r.org/${u}`),
    '<a href="https://r.org/a&quot;b">c</a>',
  );
});

test('docs links: an address with a control character is shown as its words', () => {
  // a browser skips control characters before a scheme: "\u0001javascript:" would run
  assert.equal(inline('[run](\u0001javascript:alert)'), 'run');
  assert.equal(inline('[run](\u001fjavascript:alert)'), 'run');
});
