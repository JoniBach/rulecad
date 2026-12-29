// The documentation site as it is built (issue #432): a page for every package, its README's pictures and tables
// right, an import map that names every module the small packages offer, and a front page (the model page with no
// link) that says what rulecad is, offers models to open and leads to the docs and the source. The pages themselves
// are opened in a real browser by test/docs.browser.mjs; the Markdown renderer's links by test/docs-links.test.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { markdown, inline, notADrawing } from '../docs/md.mjs';
import { ROOT, NODE_ONLY, smallPackages, entries } from './browser-promise.mjs';
import { decode } from '../packages/model-link/model-link.mjs';
import { releasedManifold } from '../scripts/import-map.mjs';
import { satisfies } from '../scripts/release.mjs';

// ---------- the renderer ----------

test('docs: a picture is shown from its copy beside the page, its words the caption', () => {
  const image = (u) => (u === 'drawings/m3.svg' ? 'img/drawings-m3.svg' : null);
  assert.equal(
    markdown('![The M3 rule set as a drawing](drawings/m3.svg)', { image }),
    '<figure><div class="figure"><img src="img/drawings-m3.svg" alt=""></div><figcaption class="muted">The M3 rule set as a drawing</figcaption></figure>',
  );
  // in running text, it stays in its line
  assert.equal(
    inline('See ![a bolt](drawings/m3.svg) here', undefined, image),
    'See <img src="img/drawings-m3.svg" alt=""> <span class="muted">a bolt</span> here',
  );
});

test('docs: a picture with no copy, or an address the page did not make, is shown as its words', () => {
  assert.equal(markdown('![A drawing](https://example.org/x.svg)'), '<p>A drawing</p>');
  // the page's image() is held to img/<slug>.<ext>: an answer of any other form is never written into the src
  for (const src of [
    'https://example.org/x.svg',
    'img/a b.svg',
    'img/x.svg" onerror="alert(1)',
    '../x.svg',
    'img/x.html',
  ])
    assert.equal(
      inline('![words](x.svg)', undefined, () => src),
      'words',
      src,
    );
  // and the words are text, escaped, not markup
  assert.equal(markdown('![<b>x</b>](y.svg)'), '<p>&lt;b&gt;x&lt;/b&gt;</p>');
});

test('docs: a pipe written \\| in a table cell is a pipe on the page, and does not split the row', () => {
  const html = markdown('| Command | Does |\n|---|---|\n| `cad add fit\\|joint\\|item` | a \\| b |\n');
  assert.match(html, /<td><code>cad add fit\|joint\|item<\/code><\/td><td>a \| b<\/td>/);
  assert.ok(!html.includes('\\|'), html);
  // outside a table, as on GitHub, it is left as written
  assert.match(markdown('`a \\| b`'), /<code>a \\\| b<\/code>/);
});

test("docs: a code fence's language is written into the page only as a slug", () => {
  assert.match(markdown('```js\nx\n```'), /<pre data-lang="js">/);
  const html = markdown('```js" onmouseover="alert(1)\nx\n```');
  assert.ok(!html.includes('onmouseover'), html);
  assert.match(html, /^<pre><code>x<\/code><\/pre>$/);
});

test('docs: a list item keeps its later paragraphs and a list nested in it, as the topic pages write them (issue #439)', () => {
  // a paragraph after a blank line, indented under the item, is the same item's (it was a paragraph after the list)
  assert.equal(
    markdown('- one\n\n  its second paragraph\n- two\n'),
    '<ul><li><p>one</p><p>its second paragraph</p></li><li>two</li></ul>',
  );
  // and a list nested after such a paragraph stays in the item (it was three blocks)
  assert.equal(
    markdown('- a\n\n  para\n  - nested\n'),
    '<ul><li><p>a</p><p>para</p><ul><li>nested</li></ul></li></ul>',
  );
  // a list that opens deeper than its later items draws, its marker left off (it used to stop the build)
  assert.equal(markdown('  - indented first\n- top\n'), '<ul><li>indented first</li><li>top</li></ul>');
  // a code block after a blank line is the page's, not the item's, as before
  assert.match(markdown('- a\n\n```js\nx\n```\n'), /^<ul><li>a<\/li><\/ul>\n<pre data-lang="js">/);
});

test('docs: an SVG copied onto the site is a drawing only: anything that could run or load something is named', () => {
  assert.equal(notADrawing('<svg><rect fill="url(#g)"/><!-- a note --><text>metadata: 5 &amp; 6</text></svg>'), null);
  for (const svg of [
    '<svg><script>alert(1)</script></svg>',
    '<svg><rect onload="alert(1)"/></svg>',
    '<svg><foreignObject><p>x</p></foreignObject></svg>',
    '<svg><a xlink:href="&#106;avascript:alert(1)"><text>x</text></a></svg>',
    '<svg><animate attributeName="href" to="javascript:alert(1)"/></svg>',
    '<svg><use href="https://example.org/x.svg#y"/></svg>',
    '<!DOCTYPE svg [<!ENTITY e "javascript:">]><svg/>',
    '<svg><image href="data:image/png;base64,AA"/></svg>',
    '<svg style="background:url(https://example.org/x.png)"/>',
    '<svg><style>@import "https://example.org/x.css";</style></svg>',
  ])
    assert.ok(notADrawing(svg), svg);
});

// ---------- the site, built ----------

let out;
const read = (...p) => fs.readFileSync(path.join(out, ...p), 'utf8');
const dirs = fs
  .readdirSync(path.join(ROOT, 'packages'))
  .filter((d) => fs.existsSync(path.join(ROOT, 'packages', d, 'package.json')))
  .sort();

before(() => {
  out = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-docs-site-test-'));
  execFileSync(process.execPath, [path.join(ROOT, 'docs/build.mjs'), '--out', out], {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 240000,
  });
});
after(() => fs.rmSync(out, { recursive: true, force: true }));

test('docs: every package has a page, and the index links to each', () => {
  assert.ok(dirs.length >= 21, `found the packages (${dirs.length})`);
  const index = read('docs/index.html');
  for (const d of dirs) {
    assert.ok(fs.existsSync(path.join(out, 'docs', d, 'index.html')), `${d} has a page`);
    assert.ok(index.includes(`href="${d}/"`), `the index links to ${d}`);
    // a page with no demonstration has no heading for one
    assert.doesNotMatch(read('docs', d, 'index.html'), /<h2>(?:Try|See) it<\/h2>\s*<h2>/, `${d}: an empty "See it"`);
  }
});

test("docs: the what's new page gives every package's newest CHANGELOG section, and the index links to it", () => {
  const page = read('docs/whats-new/index.html');
  assert.ok(read('docs/index.html').includes('href="whats-new/"'), "the index links to what's new");
  for (const d of dirs) {
    const name = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', d, 'package.json'), 'utf8')).name;
    const newest = fs
      .readFileSync(path.join(ROOT, 'packages', d, 'CHANGELOG.md'), 'utf8')
      .match(/^## (\d+\.\d+\.\d+)/m);
    assert.ok(newest, `${d} has a section`);
    assert.ok(page.includes(`${name} ${newest[1]} <a class="anchor"`), `${name} ${newest[1]} is on the page`);
    assert.ok(page.includes(`packages/${d}/CHANGELOG.md`), `the page links to ${d}'s whole CHANGELOG`);
  }
});

test("docs: no table on the site shows a backslash before a pipe, and cad's commands read as written", () => {
  for (const d of dirs) {
    const tables = read('docs', d, 'index.html').match(/<table>[\s\S]*?<\/table>/g) ?? [];
    for (const t of tables) assert.ok(!t.includes('\\|'), `${d}: a cell shows \\|`);
  }
  assert.ok(read('docs/cad/index.html').includes('cad add fit|joint|item|beam'));
});

test("docs: the cad reference's topic pages each have a page under cad's, linked from it and linking back (issue #439)", () => {
  const topics = fs
    .readdirSync(path.join(ROOT, 'packages/cad/docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.replace(/\.md$/, ''));
  assert.ok(topics.length >= 6, topics.join(', '));
  const cad = read('docs/cad/index.html');
  for (const t of topics) {
    const html = read('docs/cad', t, 'index.html');
    assert.ok(cad.includes(`href="${t}/"`) || cad.includes(`href="${t}/#`), `the cad page links to ${t}/`);
    // its link back to the reference is the cad page, not the README on GitHub
    assert.match(html, /href="\.\.\/"/, `${t} links back to the cad page`);
    assert.match(html, /href="\.\.\/\.\.\/assets\/style\.css"/, `${t} finds the site's style`);
    // a link to another topic page goes to its page beside this one; no link goes to a .md file on the site itself
    for (const m of html.matchAll(/href="([^"]+)"/g))
      assert.ok(/^(https?:|#|\.\.\/)/.test(m[1]) || m[1].startsWith('data:'), `${t}: ${m[1]}`);
  }
  assert.match(read('docs/cad/frames/index.html'), /href="\.\.\/frame-sizing\/#a-frame-from-a-size"/);
  // and the guide that follows the tutorial is a page of its own, as every guide is
  assert.ok(fs.existsSync(path.join(out, 'docs/your-own-part/index.html')));
});

test("docs: every picture in a package's README is on its page, copied beside it", () => {
  let pictures = 0;
  for (const d of dirs) {
    const readme = fs.readFileSync(path.join(ROOT, 'packages', d, 'README.md'), 'utf8');
    const want = [...readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].length,
      srcs = [...read('docs', d, 'index.html').matchAll(/<img src="(img\/[^"]+)" alt="">/g)].map((m) => m[1]);
    assert.equal(srcs.length, want, `${d}: ${want} pictures in its README, ${srcs.length} on its page`);
    for (const s of srcs) assert.ok(fs.existsSync(path.join(out, 'docs', d, s)), `${d}: ${s} is copied`);
    pictures += want;
  }
  assert.ok(pictures >= 7, `the READMEs' pictures were found (${pictures})`);
});

test("docs: a guide's pictures are on its page, copied beside it, as the gallery's are (issue #437)", () => {
  const guide = fs.readFileSync(path.join(ROOT, 'docs/guides/gallery.md'), 'utf8');
  const want = [...guide.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].length,
    srcs = [...read('docs', 'gallery', 'index.html').matchAll(/<img src="(img\/[^"]+)" alt="">/g)].map((m) => m[1]);
  assert.ok(want >= 20, `the gallery's pictures were found (${want})`);
  assert.equal(srcs.length, want, `${want} pictures in the gallery, ${srcs.length} on its page`);
  for (const s of srcs) assert.ok(fs.existsSync(path.join(out, 'docs', 'gallery', s)), `${s} is copied`);
});

test("docs: the pages' import map names every entry and subpath of every small package, each a file on the site", () => {
  const html = read('docs/fixings/index.html'),
    map = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports;
  for (const p of smallPackages())
    for (const { name, file } of entries(p)) {
      if (NODE_ONLY.includes(`${p}/${file}`)) {
        assert.ok(!map[name], `${name} runs only in Node, so it is left out`);
        continue;
      }
      assert.ok(map[name], `${name} is in the map`);
      assert.ok(fs.existsSync(path.join(out, 'docs/fixings', map[name])), `${name}: ${map[name]} is on the site`);
    }
  for (const name of ['@rulecad/gears', '@rulecad/fea/frame', '@rulecad/fea/layout', '@rulecad/flexures'])
    assert.ok(map[name], `${name} is in the map`);
});

test('docs: the published import map gives the released packages the Manifold they were released with (issue #1049)', () => {
  const published = JSON.parse(read('docs', 'importmap.json')).imports,
    version = published['manifold-3d'].match(/manifold-3d@(\d+\.\d+\.\d+)\/manifold\.js$/)?.[1],
    bench = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/bench/package.json'), 'utf8')).devDependencies;
  assert.ok(version && satisfies(version, bench['manifold-3d']), `${version} is in ${bench['manifold-3d']}`);
  assert.equal(releasedManifold('^3.5.4', '4.0.0'), '3.5.4', 'a major the released packages do not take is not given');
  assert.equal(releasedManifold('^4.0.0', '4.0.0'), '4.0.0', 'once they are released on it, it is');
  assert.equal(releasedManifold('^3.5.4', '3.5.5'), '3.5.5', 'nor held back within a major');
  assert.throws(() => releasedManifold('*', 'none'), /names no version/);
});

test('the front page: what rulecad is, models to open, and the docs and the source a click away', async () => {
  // the model page with no link is the welcome: its words are in view.mjs, fixed
  assert.ok(fs.existsSync(path.join(out, 'index.html')));
  const view = read('view.mjs'),
    welcome = view.slice(view.indexOf('function welcome()'), view.indexOf('const DROP') + 1e4);
  assert.match(welcome, /<h1>rulecad<\/h1>/);
  assert.match(welcome, /href="https:\/\/jonibach\.github\.io\/rulecad\/docs\/"/);
  assert.match(welcome, /href="https:\/\/github\.com\/JoniBach\/rulecad"/);
  assert.match(view, /fetch\('examples\.json'\)/);
  // the models it offers, made by the build as long links, each one that opens
  const list = JSON.parse(read('examples.json'));
  assert.ok(list.length >= 2 && list.length <= 3, `two or three examples (${list.length})`);
  for (const e of list) {
    assert.match(e.hash, /^#m=\d+\.[\w-]+$/, e.title);
    const model = await decode(e.hash.slice(3));
    assert.ok(model.parts?.length || model.title, `${e.title} opens`);
  }
  assert.ok(list.some((e) => /soap tray/i.test(e.title)) && list.some((e) => /keycap/i.test(e.title)));
  // the viewer as published offers none: its list is empty until a site fills it
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/viewer/site/examples.json'), 'utf8')), []);
});
