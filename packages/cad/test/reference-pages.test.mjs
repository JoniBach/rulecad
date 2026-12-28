// The cad reference is a page a maker can move into after the tutorial (issue #439): the README is the command
// reference, and what an assembly can hold is in topic pages of its own in docs/, each linked from the README and built
// into the docs site. These hold it to that: no section of the README or of a page runs past about 300 lines, no
// paragraph past about 600 characters, every page is linked from the README and back, every link between them leads to
// a heading that is there, and each page's JavaScript runs as written, as the README's does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readmeTests } from '../../../scripts/readme-blocks.mjs';
import { markdown } from '../../../docs/md.mjs';

const CAD = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(CAD, rel), 'utf8').replace(/\r\n/g, '\n');
const PAGES = fs
  .readdirSync(path.join(CAD, 'docs'))
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map((f) => `docs/${f}`);
const DOCS = ['README.md', ...PAGES];

const SECTION_LINES = 300,
  PARAGRAPH = 600;

/** The ## sections of a page, each with its heading and how many lines it runs to (its ### sections inside it). */
function sections(text) {
  const lines = text.split('\n'),
    out = [];
  let fence = false;
  lines.forEach((l, i) => {
    if (/^\s*(`{3,}|~{3,})/.test(l)) fence = !fence;
    if (!fence && /^## /.test(l)) out.push({ heading: l, from: i });
  });
  return out.map((s, n) => ({ heading: s.heading, lines: (out[n + 1]?.from ?? lines.length) - s.from }));
}

/**
 * The paragraphs of a page, each a list item or a run of lines between blank ones, as one line of text with where it
 * starts: code, tables, headings, comments and the blocks a script writes (the contents list, the codes) left out.
 */
function paragraphs(text) {
  const lines = text.split('\n'),
    out = [];
  let fence = false,
    written = false,
    cur = null;
  const end = () => {
    if (cur) out.push(cur);
    cur = null;
  };
  lines.forEach((l, i) => {
    if (/^\s*(`{3,}|~{3,})/.test(l)) {
      fence = !fence;
      return end();
    }
    if (fence) return;
    if (/<!-- (contents|codes:)/.test(l)) written = true;
    if (written) {
      if (/<!-- \/(contents|codes) -->/.test(l)) written = false;
      return end();
    }
    if (!l.trim() || /^\s*(#{1,6}\s|\||<!--.*-->\s*$)/.test(l)) return end();
    if (/^\s*([-*]|\d+\.)\s/.test(l)) end();
    if (cur) cur.text += ` ${l.trim()}`;
    else cur = { line: i + 1, text: l.trim() };
  });
  end();
  return out;
}

test('the cad reference: no section of the README or of a topic page runs past about 300 lines', () => {
  const long = [];
  for (const doc of DOCS)
    for (const s of sections(read(doc)))
      if (s.lines > SECTION_LINES) long.push(`${doc}: "${s.heading}" runs to ${s.lines} lines`);
  assert.deepEqual(long, [], 'split it: a topic page of its own, or two sections, each about one thing');
  // (and the README itself is a reference to move through, not the whole kit on one page)
  assert.ok(read('README.md').split('\n').length < 1300, 'the README is the command reference; topics go in docs/');
});

test('the cad reference: no paragraph or list item runs past about 600 characters', () => {
  const long = [];
  for (const doc of DOCS)
    for (const p of paragraphs(read(doc)))
      if (p.text.length > PARAGRAPH)
        long.push(`${doc}:${p.line}: ${p.text.length} characters: ${p.text.slice(0, 60)}…`);
  assert.deepEqual(long, [], 'break each into paragraphs, or a list, of one idea each');
});

test('the cad reference: the measures read pages as they are written', () => {
  assert.deepEqual(
    sections('# T\n\n## A\n\n```\n## not a heading\n```\n\n## B\ntext\n').map((s) => [s.heading, s.lines]),
    [
      ['## A', 6],
      ['## B', 3],
    ],
  );
  assert.deepEqual(
    paragraphs(
      'One\ntwo.\n\n- an item\n  going on\n- another\n\n  its second paragraph\n\n| a | b |\n```\ncode\n```\n',
    ),
    [
      { line: 1, text: 'One two.' },
      { line: 4, text: '- an item going on' },
      { line: 6, text: '- another' },
      { line: 8, text: 'its second paragraph' },
    ],
  );
});

test('the cad reference: every topic page is linked from the README and links back to it', () => {
  const readme = read('README.md');
  assert.ok(PAGES.length >= 6, PAGES.join(', '));
  for (const page of PAGES) {
    assert.ok(readme.includes(`](${page})`) || readme.includes(`](${page}#`), `the README links to ${page}`);
    assert.match(
      read(page),
      /^# .+\n\nPart of \[the `cad` reference\]\(\.\.\/README\.md\)/,
      `${page} opens on a link back`,
    );
  }
});

// The anchors a page's headings have, as GitHub gives them (docs/md.mjs's slugs are GitHub's: test/docs-anchors)
const anchors = (text) => {
  const headings = [];
  markdown(text, { headings });
  return new Set(headings.map((h) => h.id));
};

test('the cad reference: every link between the README, its pages and the documents beside them leads somewhere', () => {
  const wrong = [];
  for (const doc of [...DOCS, 'TUTORIAL.md', 'EXAMPLES.md', 'AGENTS.md']) {
    let fence = false;
    read(doc)
      .split('\n')
      .forEach((line, i) => {
        if (/^\s*(`{3,}|~{3,})/.test(line)) fence = !fence;
        if (fence) return;
        for (const m of line.replace(/(`+)[\s\S]*?\1/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
          const to = m[1];
          if (/^[a-z]+:/i.test(to)) continue;
          const [file, hash] = to.split('#');
          const target = file ? path.join(CAD, path.dirname(doc), file) : path.join(CAD, doc);
          if (!fs.existsSync(target)) {
            wrong.push(`${doc}:${i + 1}: ${to}: no such file`);
            continue;
          }
          if (hash && target.endsWith('.md') && !anchors(fs.readFileSync(target, 'utf8')).has(hash))
            wrong.push(`${doc}:${i + 1}: ${to}: no heading has the anchor #${hash}`);
        }
      });
  }
  assert.deepEqual(wrong, []);
});

test("the cad reference: the README's table of commands has every command cad takes, each with where to read more", async () => {
  const { COMMANDS } = await import('../lib/commands.mjs');
  const readme = read('README.md'),
    table = readme.slice(readme.indexOf('## Commands'), readme.indexOf('\n## ', readme.indexOf('## Commands') + 3));
  const rows = table.split('\n').filter((l) => /^\| `cad /.test(l));
  const named = new Set(rows.flatMap((r) => [...r.split('|')[1].matchAll(/`cad ([^`]+)`/g)].map((m) => m[1])));
  assert.deepEqual(
    COMMANDS.map((r) => r.name).filter((n) => !named.has(n)),
    [],
    'a command with no row in the README\'s "Commands" table: add it, with what it does and where to read more',
  );
  for (const r of rows.filter((x) => !x.startsWith('| `cad help`')))
    assert.match(r.split('|')[3], /\]\(/, `a row says where to read more: ${r}`);
});

test('the cad reference: the package ships its topic pages', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.files.includes('docs'), 'packages/cad/package.json lists docs in its files');
});

// each topic page's JavaScript runs as written and prints what the page shows, as the README's does (readme.test.mjs)
for (const page of PAGES) readmeTests(test, path.join(CAD, page));
