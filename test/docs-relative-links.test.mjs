// Links between the repository's own documents (issue #440): every relative link in the root README and in each
// Markdown file under docs/ leads to a file or folder that is there, so a link moved or misspelt fails here and not
// for a reader on GitHub. A guide in docs/guides is also built into a page of the docs site, where a link starting
// "../" goes to another page (a library's or a guide's) and any other relative link to the file in the repository
// (docs/build.mjs), so a guide's links are checked as the site reads them. docs/ holds the user documentation and the
// site builder at its top level; working papers live in docs/internal/. (docs/md.mjs's handling of a link's address
// is tested in test/docs-links.test.mjs.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SKIP = /^(node_modules|\.git|\.cache|_site|scratch)$/;

/** Every file under a folder of the repository, as paths from the root with forward slashes */
function walk(dir, keep = () => true, out = []) {
  for (const d of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = dir ? `${dir}/${d.name}` : d.name;
    if (d.isDirectory()) {
      if (!SKIP.test(d.name)) walk(p, keep, out);
    } else if (keep(p)) out.push(p);
  }
  return out;
}

/** The links of a Markdown text, leaving out what is inside code (a fenced block or a `span`), with their lines */
function linksIn(text) {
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
    for (const m of prose.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]*)?\)/g)) out.push({ to: m[1], line: i + 1 });
    const ref = prose.match(/^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/);
    if (ref) out.push({ to: ref[1], line: i + 1 });
  });
  return out;
}

const external = (to) => /^[a-z][a-z0-9+.-]*:/i.test(to) || to.startsWith('//') || to.startsWith('#');
const bare = (to) => {
  try {
    return decodeURIComponent(to.replace(/[?#].*$/, ''));
  } catch {
    return to.replace(/[?#].*$/, '');
  }
};
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// What a guide's "../name/" can lead to on the site: the index, a package's page, one of a package's topic pages
// (packages/<name>/docs/<topic>.md, at ../<name>/<topic>/) or another guide's
const pages = new Set([
  '',
  ...fs.readdirSync(path.join(ROOT, 'packages')).filter((d) => exists(`packages/${d}/README.md`)),
  ...fs
    .readdirSync(path.join(ROOT, 'packages'))
    .filter((d) => exists(`packages/${d}/docs`))
    .flatMap((d) =>
      fs
        .readdirSync(path.join(ROOT, 'packages', d, 'docs'))
        .filter((f) => f.endsWith('.md'))
        .map((f) => `${d}/${f.replace(/\.md$/, '')}`),
    ),
  ...fs
    .readdirSync(path.join(ROOT, 'docs/guides'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.replace(/\.md$/, '')),
]);

/** Where a relative link in a file leads, or why it leads nowhere ('' when it is there) */
function broken(file, to) {
  const target = bare(to);
  if (file.startsWith('docs/guides/')) {
    if (target.startsWith('../')) {
      const page = target.slice(3).replace(/\/$/, '');
      return pages.has(page) ? '' : `no page of the docs site is called "${page}" (a package or a guide)`;
    }
    return target === '' || exists(target)
      ? ''
      : `${target} is not in the repository (a guide's link is read from the root)`;
  }
  const where = target.startsWith('/') ? target.slice(1) : path.posix.join(path.posix.dirname(file), target);
  if (where.startsWith('..')) return `${target} leads out of the repository`;
  return exists(where) ? '' : `${where} is not there`;
}

const documents = () => ['README.md', ...walk('docs', (p) => p.endsWith('.md'))];

test('docs relative links: the root README and every document under docs/ link only to what is there', () => {
  const files = documents();
  assert.ok(files.includes('docs/README.md') && files.some((f) => f.startsWith('docs/guides/')), 'the documents');
  const wrong = [];
  for (const file of files)
    for (const { to, line } of linksIn(fs.readFileSync(path.join(ROOT, file), 'utf8'))) {
      if (external(to)) continue;
      const why = broken(file, to);
      if (why) wrong.push(`${file}:${line}: (${to}) ${why}`);
    }
  assert.deepEqual(wrong, []);
});

test('docs relative links: a path to a document written in the kit (docs/....md) names a file that is there', () => {
  // as in "the specification is `docs/fixings-and-frames.md`": a moved document leaves these behind. The records of
  // what was (the working papers in docs/internal, CHANGELOGs and change notes) name files as they were then. So do
  // the wiki's pages (wiki/), which are dated reviews and reports, published as they were written.
  const files = walk(
    '',
    (p) =>
      /\.(md|mjs|js|json)$/.test(p) &&
      !p.startsWith('docs/internal/') &&
      !p.startsWith('wiki/') &&
      !p.startsWith('test/') &&
      !/(^|\/)(CHANGELOG\.md|changes\/)/.test(p) &&
      p !== 'package-lock.json',
  );
  const wrong = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    // (read from the root, or from the file's package: a package's README and code name its own docs/ by the path
    // there, as packages/cad's do its topic pages)
    const pkg = file.match(/^packages\/[^/]+\//)?.[0] || '';
    for (const m of text.matchAll(/(?<![\w./-])docs\/[\w./-]+\.md\b/g))
      if (!exists(m[0]) && !(pkg && exists(pkg + m[0]))) wrong.push(`${file}: ${m[0]} is not there`);
  }
  assert.deepEqual(wrong, []);
});

test('docs relative links: docs/ holds the user documentation and the builder, its working papers in docs/internal', () => {
  const top = fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => !SKIP.test(f) && !f.startsWith('.'));
  // fixings-and-frames.md is the fixings specification that code and a published rule set name by this path; gallery
  // holds the pictures scripts/gallery.mjs makes, and photos the photographs of printed parts (issue #437)
  const allowed = [
    'README.md',
    'build.mjs',
    'md.mjs',
    'guides',
    'src',
    'internal',
    'fixings-and-frames.md',
    'gallery',
    'photos',
  ];
  assert.deepEqual(
    top.filter((f) => !allowed.includes(f)),
    [],
    'a working paper goes in docs/internal/, listed in its README',
  );
  const readme = fs.readFileSync(path.join(ROOT, 'docs/internal/README.md'), 'utf8');
  for (const paper of fs.readdirSync(path.join(ROOT, 'docs/internal')).filter((f) => f !== 'README.md'))
    assert.ok(readme.includes(`](${paper}`), `docs/internal/README.md links to ${paper}`);
  for (const f of ['REPORT.md', 'CODE-QUALITY.md', 'findings-all.md', 'findings'])
    assert.ok(exists(`docs/internal/review-2026-11-27/${f}`), `the November review's ${f} is in docs/internal`);
});

test('docs relative links: the checker reads links as GitHub does', () => {
  assert.deepEqual(
    linksIn('[a](x.md) `[b](y.md)` [c](z.md "t")\n```\n[d](q.md)\n```\n[e]: r.md').map((l) => l.to),
    ['x.md', 'z.md', 'r.md'],
  );
  assert.equal(broken('docs/README.md', 'guides/machines.md#the-arm'), '');
  assert.match(broken('docs/README.md', 'nothing.md'), /docs\/nothing\.md is not there/);
  assert.match(broken('docs/README.md', '../../x.md'), /out of the repository/);
  assert.equal(broken('docs/guides/machines.md', '../fixings/'), '');
  assert.match(broken('docs/guides/machines.md', '../nowhere/'), /no page/);
  assert.equal(broken('docs/guides/your-own-part.md', '../cad/fasten/'), '');
  assert.match(broken('docs/guides/your-own-part.md', '../cad/nowhere/'), /no page/);
  assert.equal(broken('docs/guides/machines.md', 'packages/cad/README.md'), '');
  assert.equal(external('https://x.org/'), true);
  assert.equal(external('#top'), true);
});
