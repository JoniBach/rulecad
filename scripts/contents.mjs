#!/usr/bin/env node
// Contents lists for the kit's big references. The cad, fixings, frames and flexures READMEs are long, and each opens
// (as does each topic page of the cad reference, in packages/cad/docs) on a list of its ## and ### headings, linked by
// the anchors GitHub and npm give them (and the docs site too: see slug() in docs/md.mjs). The list sits between two comment lines, <!-- contents --> and <!-- /contents -->, which
// this script rewrites; a README with no list yet gets one after its opening paragraph. The docs site leaves the block
// out, as each page there makes its own list.
//   node scripts/contents.mjs           brings the lists up to date
//   node scripts/contents.mjs --check   says which list is out of date, and fails (test/readme-contents.test.mjs
//                                       does the same in npm test)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markdown } from '../docs/md.mjs';
import { startedDirectly } from './started.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** The topic pages of the cad reference (packages/cad/docs/*.md, issue #439), from the repository's root. */
export const TOPIC_PAGES = fs
  .readdirSync(path.join(ROOT, 'packages/cad/docs'))
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map((f) => `packages/cad/docs/${f}`);

/** The READMEs that keep a contents list, and the cad reference's topic pages, from the repository's root. */
export const READMES = [
  ...['cad', 'fixings', 'frames', 'flexures'].map((p) => `packages/${p}/README.md`),
  ...TOPIC_PAGES,
];

const START = '<!-- contents -->',
  END = '<!-- /contents -->';

/**
 * The contents block for a README: its ## and ### headings, each linked by its anchor, between the two markers.
 * @param {string} src the README
 */
export function contentsBlock(src) {
  const headings = [];
  // (the anchors are numbered over the whole file as GitHub numbers them, its # title and any old list included)
  markdown(src, { headings });
  const lines = headings
    .filter((h) => h.depth === 2 || h.depth === 3)
    .map((h) => {
      // a link in a heading is shown as its words, as a link can't hold another; a bracket would end the link's words, and a backslash
      // would escape the bracket that ends them
      const words = h.text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/([[\]\\])/g, '\\$1');
      return `${h.depth === 3 ? '  ' : ''}- [${words}](#${h.id})`;
    });
  return [START, '**Contents**', '', ...lines, END].join('\n');
}

/**
 * The README with its contents block brought up to date, or added after the paragraph under its title.
 * @param {string} src the README
 */
export function withContents(src) {
  // (a README checked out on Windows may have \r\n line ends: they are kept as they are)
  if (src.includes('\r\n')) return withContents(src.replace(/\r\n/g, '\n')).replace(/\n/g, '\r\n');
  const lines = src.split('\n'),
    block = contentsBlock(src);
  const start = lines.indexOf(START),
    end = lines.indexOf(END, start + 1);
  if (start >= 0 && end > start) return [...lines.slice(0, start), block, ...lines.slice(end + 1)].join('\n');
  if (start >= 0 || end >= 0)
    throw new Error(`a contents block is opened with "${START}" and closed with "${END}", each on a line of its own`);
  // a README with none: after the first paragraph below its title (or at the top, with no title)
  let at = lines.findIndex((l) => /^# /.test(l)) + 1;
  while (at > 0 && at < lines.length && !lines[at].trim()) at++;
  while (at > 0 && at < lines.length && lines[at].trim()) at++;
  if (at === 0) return [block, '', ...lines].join('\n');
  return [...lines.slice(0, at), '', block, ...lines.slice(at)].join('\n');
}

if (startedDirectly(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const rel of READMES) {
    const file = path.join(ROOT, rel),
      src = fs.readFileSync(file, 'utf8'),
      next = withContents(src);
    if (next === src) continue;
    if (check) {
      console.error(`${rel}: its contents list is out of date. Run: node scripts/contents.mjs`);
      stale++;
    } else {
      fs.writeFileSync(file, next);
      console.log(`${rel}: contents list written`);
    }
  }
  if (stale) process.exit(1);
}
