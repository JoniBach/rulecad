// Heading anchors and contents lists on the docs site (docs/md.mjs). Every heading gets an id in GitHub's slug form,
// so a #link written in a README works on GitHub and on the site alike; the ids are unique within a page, never clash
// with the ids the page's own demonstration uses, and are only a-z, 0-9 and hyphens, whatever a heading holds (a
// README comes from people's pull requests). A page with a few headings or more opens on a contents list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markdown, slug, slugger, contents } from '../docs/md.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ids = (html) => [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);

test('docs anchors: a heading gets the slug GitHub gives it', () => {
  // real headings from the READMEs and guides, and the symbols GitHub drops
  const cases = {
    'What `cad rules check` holds a set to': 'what-cad-rules-check-holds-a-set-to',
    'Measurements: `cad measured`': 'measurements-cad-measured',
    'Screwed joints: `fasten`': 'screwed-joints-fasten',
    'Any other board: `smooth()`': 'any-other-board-smooth',
    "Measuring the printer's fits": 'measuring-the-printers-fits',
    "Joints that aren't flexures": 'joints-that-arent-flexures',
    'Solid parts (3D)': 'solid-parts-3d',
    'From keyboard-layout-editor.com': 'from-keyboard-layout-editorcom',
    'Negative- and zero-stiffness cells': 'negative--and-zero-stiffness-cells',
    '1. A workspace': '1-a-workspace',
    '@rulecad/cad': 'rulecadcad',
    'Start here: a plate with four counterbored holes and an insert boss':
      'start-here-a-plate-with-four-counterbored-holes-and-an-insert-boss',
    // arrows and other symbols are dropped, the spaces either side kept
    'Push → pull': 'push--pull',
    'A ← B ⇒ C': 'a--b--c',
    '10 × 20 mm, ±0.1': '10--20-mm-01',
    // markup is not text: a link is its words, bold and italic their letters
    '[Links](https://example.org/) and **bold** and *this*': 'links-and-bold-and-this',
    // an HTML tag is not text, an entity is a symbol (GitHub reads "<kbd>Ctrl</kbd>" as "Ctrl", "&amp;" as "&")
    'Press <kbd>Ctrl</kbd>': 'press-ctrl',
    'Nuts &amp; bolts': 'nuts--bolts',
    'a < b > c': 'a--b--c',
  };
  for (const [text, id] of Object.entries(cases)) assert.equal(slug(text), id, text);
});

// GitHub's own rule, written from github-slugger: lower case, drop everything but letters, marks, numbers, connector
// punctuation, spaces and hyphens, spaces to hyphens; applied to a heading's text (its markup taken off)
const github = (md) =>
  md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*]/g, '')
    .replace(/<\/?[a-z][^>]*>|&(#?[a-z0-9]+);/gi, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');

test('docs anchors: every heading in the READMEs and guides has the same anchor here as on GitHub', () => {
  const files = [
    ...fs.readdirSync(path.join(ROOT, 'packages')).map((d) => path.join(ROOT, 'packages', d, 'README.md')),
    ...fs.readdirSync(path.join(ROOT, 'docs/guides')).map((f) => path.join(ROOT, 'docs/guides', f)),
    // and the topic pages of a package's reference (packages/cad/docs: issue #439)
    ...fs
      .readdirSync(path.join(ROOT, 'packages'))
      .filter((d) => fs.existsSync(path.join(ROOT, 'packages', d, 'docs')))
      .flatMap((d) =>
        fs.readdirSync(path.join(ROOT, 'packages', d, 'docs')).map((f) => path.join(ROOT, 'packages', d, 'docs', f)),
      ),
  ].filter((f) => f.endsWith('.md') && fs.existsSync(f));
  let n = 0;
  for (const f of files) {
    let fence = false;
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      if (/^```/.test(line)) fence = !fence;
      const h = !fence && line.match(/^#{1,6}\s+(.*)/);
      if (!h) continue;
      // (a heading that GitHub would give a letter outside a-z, or an underscore, fails here: reword it, or teach
      // slug() that letter, as the site's ids are a-z, 0-9 and hyphens only)
      assert.equal(slug(h[1]), github(h[1].trim()), `${path.relative(ROOT, f)}: ${line}`);
      n++;
    }
  }
  assert.ok(n > 200, `read ${n} headings`);
});

test('docs anchors: every heading has an id and a link to itself, unique within the page', () => {
  const html = markdown('## A\n\ntext\n\n## A\n\n## A 1\n\n> ### A\n\n### B ##\n');
  assert.deepEqual(ids(html), ['a', 'a-1', 'a-1-1', 'a-2', 'b']);
  assert.match(html, /<h2 id="a">A <a class="anchor" href="#a" aria-label="Link to this section">#<\/a><\/h2>/);
  // (the closing hashes of "### B ##" are not part of the heading)
  assert.match(html, /<h3 id="b">B </);
  // shifted down a level on a package page, the id is the same
  assert.match(markdown('## Links\n', { shift: 1 }), /<h3 id="links">/);
});

test("docs anchors: a heading can't break out of its id, whatever it holds", () => {
  const hostile = [
    '## Say "hi" & <b>bye</b>',
    '## x" onmouseover="alert(1)',
    "## x' autofocus onfocus='alert(1)",
    '## `"><script>alert(1)</script>`',
    '## <img src=x onerror=alert(1)>',
    '## "<>&\'`',
    '## →',
    '## javascript:alert(1)',
  ].join('\n\n');
  const html = markdown(hostile);
  const found = ids(html);
  assert.equal(found.length, 8, html);
  for (const id of found) assert.match(id, /^[a-z0-9-]+$/, id);
  assert.equal(new Set(found).size, found.length, 'ids repeat');
  assert.doesNotMatch(html, /<script|<img|<b>bye/);
  // every tag, and every attribute in it, is one this renderer writes (the words "onmouseover=" stay words)
  for (const tag of html.match(/<[a-z][^>]*>/g))
    assert.match(
      tag,
      /^<(h2 id="[a-z0-9-]+"|a class="anchor" href="#[a-z0-9-]+" aria-label="Link to this section"|code)>$/,
      tag,
    );
  // a heading of symbols alone still gets an id to link to
  assert.equal(slug('"<>&\'`'), '');
  assert.ok(found.includes('section'), found.join());
});

test('docs anchors: an id the page already uses is not given to a heading', () => {
  // a package page's demonstration has ids of its own (#demo, #rules, #section ...): a README heading named the same
  // would take its place, and the demonstration's script would find the heading
  const ids2 = slugger(['demo', 'rules', 'rules-1', 'section']);
  assert.equal(ids2('Rules'), 'rules-2');
  assert.equal(ids2('Demo'), 'demo-1');
  assert.equal(ids2('"'), 'section-1');
  assert.equal(ids2('Rules'), 'rules-3');
  assert.deepEqual(ids(markdown('## Demo\n\n## Values\n', { ids: ['demo'] })), ['demo-1', 'values']);
});

test('docs anchors: a page with a few headings or more opens on a contents list of its h2 and h3', () => {
  const headings = [];
  const html = markdown('## One\n\n### One `a`\n\n#### Deep\n\n## [Two](https://x.org/)\n\n### Two a\n\n### Two b\n', {
    headings,
    shift: 1,
  });
  assert.deepEqual(
    headings.map((h) => [h.depth, h.id]),
    [
      [2, 'one'],
      [3, 'one-a'],
      [4, 'deep'],
      [2, 'two'],
      [3, 'two-a'],
      [3, 'two-b'],
    ],
  );
  assert.match(html, /<h4 id="one-a">/);
  const nav = contents(headings);
  assert.match(nav, /^<nav class="contents" aria-label="Contents">/);
  assert.deepEqual(
    [...nav.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]),
    ['one', 'one-a', 'two', 'two-a', 'two-b'],
  );
  // the h3s are a list inside their h2's item, the h4 is left out, and a heading's own link is not a link in the list
  assert.match(nav, /<li><a href="#one">One<\/a><ul><li><a href="#one-a">One <code>a<\/code><\/a><\/li><\/ul><\/li>/);
  assert.doesNotMatch(nav, /deep|x\.org/);
  // two headings are not worth a list
  const few = [];
  markdown('## One\n\n## Two\n', { headings: few });
  assert.equal(contents(few), '');
});

test("docs anchors: a README's own contents block is left off the page, so the page shows one list", () => {
  const src = 'Intro.\n\n<!-- contents -->\n- [One](#one)\n- [Two](#two)\n<!-- /contents -->\n\n## One\n\n## Two\n';
  const html = markdown(src);
  assert.doesNotMatch(html, /href="#one"(?! aria)/);
  assert.doesNotMatch(html, /<ul>/);
  assert.match(html, /<p>Intro\.<\/p>/);
  // a block never closed hides nothing: the rest of the README is still on the page
  const open = markdown('<!-- contents -->\n\n## One\n\nText.\n');
  assert.match(open, /<h2 id="one">/);
  assert.match(open, /<p>Text\.<\/p>/);
});

test("docs anchors: a code block's language can't break out of its attribute either", () => {
  // (the same attack on the other attribute a README's own text is written into)
  const html = markdown('```js" onmouseover="alert(1)\nx\n```\n\n```"><script>alert(1)</script>\ny\n```\n');
  assert.doesNotMatch(html, /<script| onmouseover="/);
  // (a language that is not a plain word is not written at all)
  assert.match(html, /<pre><code>x<\/code><\/pre>/);
  assert.match(markdown('```js\nx\n```\n'), /^<pre data-lang="js"><code>x<\/code><\/pre>$/);
});

test('docs anchors: only a contents list can be left off the page, never a heading or text', () => {
  // a block between the markers that holds anything but a contents list would be on GitHub and not on the site: a
  // heading hidden so would number GitHub's anchors differently from the site's, and a warning would vanish
  const headings = [];
  const html = markdown('## Foo\n\n<!--contents-->\n## Foo\nA warning.\n<!-- /contents -->\n\n## Foo\n', { headings });
  assert.deepEqual(
    headings.map((h) => h.id),
    ['foo', 'foo-1', 'foo-2'],
  );
  assert.match(html, /<p>A warning\.<\/p>/);
  // nor can its end, put inside a code block, swallow what follows into that block
  const fenced = markdown('<!-- contents -->\n```\n<!-- /contents -->\n```\n\n## After\n');
  assert.match(fenced, /<h2 id="after">/);
  // what scripts/contents.mjs writes is still left off
  const list =
    '<!-- contents -->\n**Contents**\n\n- [One](#one)\n  - [a\\] \\[b (c)](#a-b-c)\n- [Two](#two)\n<!-- /contents -->\n\n## One\n';
  assert.doesNotMatch(markdown(list), /<ul>|Contents/);
});

test('docs anchors: many contents markers left open take no time', () => {
  // (each used to look for its end through the rest of the file: 20,000 such lines took seconds)
  const t = performance.now();
  markdown('<!-- contents -->\n'.repeat(50000));
  assert.ok(performance.now() - t < 2000, `${Math.round(performance.now() - t)} ms`);
});
