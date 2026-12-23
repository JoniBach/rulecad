#!/usr/bin/env node
// The packages' CHANGELOGs, read by version. Each holds an opening (what the package is, where it stands) and then a
// section for each version, newest first: a line "## <version>: <title>" and the entries under it. The release body
// for a version is its section (scripts/publish.mjs), the docs site's "What's new" page shows each package's newest
// one (docs/build.mjs), and a version that never reached npm has its section folded into the next one that did:
//   node scripts/changelog.mjs --fold [--dry-run]
// asks npm for every package's versions, and moves each section of a version npm never had into the section of the
// first later version it has, under the same headings, with a line saying so. A section newer than every version on
// npm (a release still being published) is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { groupEntries } from './release.mjs';

// the line a fold writes under a section's heading
const NOTE = /^.+? (?:was|were) never published to npm: .*$/m;
const HEADING = /^## (\d+\.\d+\.\d+)(?::[ \t]*(.*?))?[ \t]*$/gm;

/**
 * A CHANGELOG's sections, in the order written: each version, its title, and its whole text (the heading line and the
 * entries, up to the next section).
 * @param {string} text the CHANGELOG
 * @returns {{ version: string, title: string, text: string, body: string, start: number, end: number }[]}
 */
export function sections(text) {
  const t = text.replace(/\r\n/g, '\n');
  const found = [...t.matchAll(HEADING)];
  // a section ends at the next ## heading of any kind (an old "## Unreleased" is not part of the version below it)
  const any = [...t.matchAll(/^## /gm)].map((m) => /** @type {number} */ (m.index));
  return found.map((m) => {
    const start = /** @type {number} */ (m.index),
      end = any.find((at) => at > start) ?? t.length;
    const whole = t.slice(start, end).replace(/\s+$/, '');
    return {
      version: m[1],
      title: m[2] || '',
      text: whole,
      body: whole.slice(m[0].length).replace(/^\n+/, ''),
      start,
      end,
    };
  });
}

/**
 * The section for one version, as written (its heading line first), or null when the CHANGELOG has none.
 * @param {string} text the CHANGELOG @param {string} version
 */
export function sectionFor(text, version) {
  return sections(text).find((s) => s.version === version)?.text ?? null;
}

/** @param {string} a @param {string} b */
const compare = (a, b) => {
  const x = a.split('.').map(Number),
    y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

/** "0.7.93", "0.7.93 and 0.7.95", "0.7.91, 0.7.93 and 0.7.95" @param {string[]} vs */
const listed = (vs) => (vs.length < 2 ? vs.join('') : `${vs.slice(0, -1).join(', ')} and ${vs[vs.length - 1]}`);

/**
 * A CHANGELOG with each section of a version npm never had folded into the section of the first later version npm
 * has: its entries go under the same headings there, after that version's own, its title is added to that version's,
 * and a line under the heading names the versions folded in. A section newer than every published version is kept.
 * A later version with no section of its own gets one, made of what is folded into it.
 * @param {string} text the CHANGELOG
 * @param {string[]} published the versions npm lists for the package
 * @returns {{ text: string, folded: { from: string, into: string }[] }}
 */
export function fold(text, published) {
  const t = text.replace(/\r\n/g, '\n');
  const all = sections(t);
  const other = all.length ? t.slice(all[0].start).match(/^## (?!\d+\.\d+\.\d+(?::|[ \t]*$)).*$/m) : null;
  if (other)
    throw new Error(`a CHANGELOG's sections are its versions: "${other[0]}" sits among them, so nothing is folded`);
  const onNpm = new Set(published);
  const into = new Map(); // a published version → the sections folded into it
  const folded = [];
  for (const s of all) {
    if (onNpm.has(s.version)) continue;
    const next = published.filter((v) => compare(v, s.version) > 0).sort(compare)[0];
    if (!next) continue;
    if (!into.has(next)) into.set(next, []);
    into.get(next).push(s);
    folded.push({ from: s.version, into: next });
  }
  if (!folded.length) return { text: t, folded };
  const gone = new Set(folded.map((f) => f.from));
  const write = (version, own, list) => {
    // a section folded into once already: its line naming those versions is replaced by one naming them all
    list = [...list].sort((a, b) => compare(a.version, b.version));
    let body = own?.body ?? '';
    const before = [];
    body = body.replace(NOTE, (line) => {
      before.push(...(line.split(' never published')[0].match(/\d+\.\d+\.\d+/g) ?? []));
      return '';
    });
    const versions = [...before, ...list.map((s) => s.version)].sort(compare);
    const titles = [own?.title, ...list.map((s) => s.title)].filter(Boolean);
    const many = versions.length > 1;
    const note = `${listed(versions)} ${many ? 'were' : 'was'} never published to npm: ${many ? 'their' : 'its'} changes first went out in ${version}, and are listed here with its own.`;
    const entries = groupEntries([body, ...list.map((s) => s.body)].filter((x) => x.trim()));
    // (as the release writes a section: never more than one blank line between entries)
    return `## ${version}${titles.length ? `: ${titles.join('; ')}` : ''}\n\n${note}${entries ? `\n\n${entries}` : ''}`.replace(
      /\n{3,}/g,
      '\n\n',
    );
  };
  const parts = all
    .filter((s) => !gone.has(s.version))
    .map((s) => ({
      version: s.version,
      text: into.has(s.version) ? write(s.version, s, into.get(s.version)) : s.text,
    }));
  // a published version with no section of its own gets one, where it falls among the others (newest first)
  const missing = [...into].filter(([v]) => !parts.some((p) => p.version === v));
  for (const [version, list] of missing) parts.push({ version, text: write(version, null, list) });
  if (missing.length) parts.sort((x, y) => compare(y.version, x.version));
  const head = all.length ? t.slice(0, all[0].start) : t;
  return { text: `${head.replace(/\n*$/, '\n\n')}${parts.map((p) => p.text).join('\n\n')}\n`, folded };
}

/**
 * The newest section of a CHANGELOG: the first one written. @param {string} text
 * @returns {ReturnType<typeof sections>[number] | null}
 */
export function newest(text) {
  return sections(text)[0] ?? null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  if (!args.includes('--fold') || args.some((a) => !['--fold', '--dry-run'].includes(a))) {
    console.error('usage: node scripts/changelog.mjs --fold [--dry-run]');
    process.exit(2);
  }
  const dry = args.includes('--dry-run');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let changed = 0;
  for (const dir of fs.readdirSync(path.join(root, 'packages')).sort()) {
    const log = path.join(root, 'packages', dir, 'CHANGELOG.md'),
      json = path.join(root, 'packages', dir, 'package.json');
    if (!fs.existsSync(log) || !fs.existsSync(json)) continue;
    const { name } = JSON.parse(fs.readFileSync(json, 'utf8'));
    const out = execFileSync('npm', ['view', name, 'versions', '--json'], {
      encoding: 'utf8',
      shell: process.platform === 'win32',
    });
    const published = [JSON.parse(out)].flat();
    const { text, folded } = fold(fs.readFileSync(log, 'utf8'), published);
    for (const f of folded) console.log(`  ${name}: ${f.from} was never published, folded into ${f.into}`);
    if (folded.length && !dry) fs.writeFileSync(log, text);
    changed += folded.length ? 1 : 0;
  }
  console.log(
    changed
      ? `${dry ? 'would fold' : 'folded'} sections in ${changed} CHANGELOG${changed > 1 ? 's' : ''}`
      : 'every section is a version on npm',
  );
}
