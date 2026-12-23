// Pictures on the front pages (issue #437): the root README, cad's README, TUTORIAL.md and EXAMPLES.md each show at
// least one picture of something the kit made, every picture they and the guides in docs/guides name is in the
// repository, and the gallery page (docs/guides/gallery.md) is the one scripts/gallery.mjs writes, with each of its
// pictures there. Nothing here renders: the pictures are made by `node scripts/gallery.mjs`, which needs Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GALLERY, PAGE, PICTURES, RAW, galleryPage, pictureUrl } from '../scripts/gallery.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FRONT = ['README.md', 'packages/cad/README.md', 'packages/cad/TUTORIAL.md', 'packages/cad/EXAMPLES.md'];
const GUIDES = fs
  .readdirSync(path.join(ROOT, 'docs/guides'))
  .filter((f) => f.endsWith('.md'))
  .map((f) => `docs/guides/${f}`);
// A picture kept in the repository is small: the gallery's are about 40 KB each
const MOST = 300 * 1024;

/**
 * The pictures a Markdown text shows, with their lines: ![words](address) and <img src="address">, leaving out what
 * is inside a fenced block.
 * @param {string} text
 * @returns {{ src: string, line: number }[]}
 */
function picturesIn(text) {
  const out = [];
  let fence = null;
  text.split(/\r?\n/).forEach((line, i) => {
    const open = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (open) {
      if (!fence) fence = open[1];
      else if (open[1][0] === fence[0] && open[1].length >= fence.length) fence = null;
      return;
    }
    if (fence) return;
    const prose = line.replace(/(`+)[\s\S]*?\1/g, '');
    for (const m of prose.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)|<img\b[^>]*\bsrc="([^"]+)"/g))
      out.push({ src: m[1] ?? m[2], line: i + 1 });
  });
  return out;
}

// Where a picture's file is in the repository, from its address in a document; null for one from another site
function fileOf(doc, src) {
  if (src.startsWith(RAW)) return decodeURIComponent(src.slice(RAW.length).replace(/[?#].*$/, ''));
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(src)) return null;
  return path.posix.join(path.posix.dirname(doc), decodeURIComponent(src.replace(/[?#].*$/, '')));
}

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('pictures: every picture the front pages and the guides name is in the repository', () => {
  const wrong = [];
  for (const doc of [...FRONT, ...GUIDES])
    for (const { src, line } of picturesIn(read(doc))) {
      const file = fileOf(doc, src);
      if (file === null) wrong.push(`${doc}:${line}: ${src} is on another site: keep the picture in the repository`);
      else if (file.startsWith('..') || !fs.existsSync(path.join(ROOT, file)))
        wrong.push(`${doc}:${line}: ${src} names ${file}, which is not in the repository`);
    }
  assert.deepEqual(wrong, []);
});

test('pictures: the root README, cad README, tutorial and worked examples each show a picture', () => {
  for (const doc of FRONT) assert.ok(picturesIn(read(doc)).length > 0, `${doc} shows no picture`);
  // the worked examples show one at the top of each chapter
  const examples = read('packages/cad/EXAMPLES.md')
    .split(/^(?=## )/m)
    .slice(1);
  for (const chapter of examples)
    assert.ok(picturesIn(chapter).length > 0, `EXAMPLES.md "${chapter.split('\n')[0]}" shows no picture`);
});

test("pictures: cad's pages and the guides name pictures by their address on GitHub, so npm and the docs site show them", () => {
  // (cad's package holds none of the pictures, and a guide's relative address is read from another folder on the
  // docs site than on GitHub: the address on raw.githubusercontent.com is the same everywhere)
  for (const doc of [...FRONT.slice(1), ...GUIDES])
    for (const { src, line } of picturesIn(read(doc)))
      assert.ok(src.startsWith(RAW), `${doc}:${line}: ${src} should be ${RAW}<path in the repository>`);
});

test('pictures: the gallery page is the one scripts/gallery.mjs writes, and each of its pictures is there and small', () => {
  assert.equal(
    read(PAGE).replace(/\r\n/g, '\n'),
    galleryPage(),
    `${PAGE} is out of date: run node scripts/gallery.mjs --page`,
  );
  const slugs = GALLERY.map((p) => p.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'each picture has a name of its own');
  for (const p of GALLERY) {
    const file = path.join(ROOT, PICTURES, `${p.slug}.png`);
    assert.ok(fs.existsSync(file), `${PICTURES}/${p.slug}.png is missing: node scripts/gallery.mjs --only ${p.slug}`);
    assert.ok(fs.statSync(file).size < MOST, `${PICTURES}/${p.slug}.png is over ${MOST / 1024} KB`);
    assert.ok(read(PAGE).includes(pictureUrl(p.slug)), `${PAGE} shows ${p.slug}`);
  }
  // and no picture in the folder is left over from a name the list no longer has
  const left = fs.readdirSync(path.join(ROOT, PICTURES)).filter((f) => !slugs.includes(f.replace(/\.png$/, '')));
  assert.deepEqual(left, [], `pictures no longer in scripts/gallery.mjs's list: delete them`);
});

test('pictures: picturesIn reads both forms and steps over code', () => {
  const text = 'A ![tray](a/b.png) and <img src="c.png" width="9">\n```md\n![not](d.png)\n```\n`![nor](e.png)`\n';
  assert.deepEqual(picturesIn(text), [
    { src: 'a/b.png', line: 1 },
    { src: 'c.png', line: 1 },
  ]);
});
