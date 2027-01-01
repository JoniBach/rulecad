#!/usr/bin/env node
// A release of every package with change notes waiting: run on a branch from main once a batch of PRs has merged, and
// open the result as the release PR (merging it publishes, as any version change on main does).
//
// A PR never edits a package's version, its CHANGELOG's headings or the lockfile: two PRs that both did used to conflict
// on every merge. Instead it adds a note, packages/<name>/changes/<anything>.md:
//
//   ---
//   title: printed bolts into slot nuts      (a few words for the release's heading)
//   bump: patch                              (patch, the default, or minor)
//   ---
//   ### Added
//   - ...
//
// This script, for each package with notes (or an old "## Unreleased" section in its CHANGELOG): the next version
// (minor if any note asks, else patch), one CHANGELOG section headed "## <version>: <titles>" with the notes' entries
// grouped under their ### headings, the notes deleted, and the range of every released package that depends on another
// released one raised to it (create-rulecad's CAD too: PINS). A package whose range no longer allows a dependency's new
// version is released too, as following it, and so is one that bundles a released package (its package.json
// "bundles"). Before any of that, a dry run or a real one asks npm for the versions of every package an internal range
// names, and refuses a range whose lowest version npm does not have. The example workspaces (examples/<name>/
// package.json) are not packages and are never released, but each names the kit's packages it installs when copied out
// of the repository: their ranges on a released package, and on what it needs beside it, are raised too (EXAMPLES), and
// their floors checked with the rest. Then the lockfile (npm install), unless --no-install: that takes the npm the workflows use, so a release under
// another stops before it writes anything (issue #1006). --dry-run writes nothing and says what it would do.
// Any other option is refused before anything is read or written, and --help only prints the usage (an agent once ran
// it with --help to read the usage, and it made a real release).
//   node scripts/release.mjs [--dry-run] [--no-install] [--root <repo>]
//
// Each changes folder keeps a README.md, which is not a note and is never removed: a release that emptied the folder
// made git forget it, and a pull request rebased across that release then had its note moved beside the package's files,
// where nothing reads it. A release refuses while a note sits anywhere in a package outside its changes folder, and
// while a changes folder holds a file that is neither a note (any name ending .md, whatever its case: X.MD too) nor its
// README: notes.txt, or a note named .markdown, would otherwise be left out of the release without a word. Hidden files
// (.DS_Store and the like) are left alone.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from './started.mjs';

export const USAGE = `node scripts/release.mjs [--dry-run] [--no-install] [--root <repo>]

  --dry-run      say what it would release, and the order to publish in; write nothing
  --no-install   leave the lockfile alone (no npm install afterwards; a release that writes it needs Node 24's npm)
  --root <repo>  release the repository in that folder (this script's own, if not given)
  --help         print this and change nothing`;

/**
 * The command line, read strictly: an option it does not know is refused, never ignored, so that a mistyped --dry-run
 * cannot make a real release. @param {string[]} args
 * @returns {{ help: boolean, dryRun: boolean, install: boolean, root: string | null }}
 */
export function parseArgs(args) {
  const o = { help: false, dryRun: false, install: true, root: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--dry-run') o.dryRun = true;
    else if (a === '--no-install') o.install = false;
    else if (a === '--root') {
      const v = args[++i];
      if (v === undefined || v === '' || v.startsWith('-'))
        throw new Error("--root needs the repository's folder after it: nothing was changed");
      o.root = v;
    } else
      throw new Error(
        `the release script does not know ${JSON.stringify(a)}, so it stopped and changed nothing. Its options:`,
      );
  }
  return o;
}

// The Node the workflows install with, and the npm that comes with it. A release's lockfile is written by that npm and no
// other: npm 10 leaves out its "libc" fields and marks sharp's binaries as development packages. test/release.test.mjs
// holds the Node to the workflows, and scripts/lockfile-check.mjs, in the test workflow, holds the npm to that Node.
export const RELEASE_NODE = 24;
export const RELEASE_NPM = 11;

/** npm, run with these arguments (on Windows it is npm.cmd, which needs a shell). @param {string[]} args @param {any} o */
export const runNpm = (args, o) => execFileSync('npm', args, { ...o, shell: process.platform === 'win32' });

/** The version of the npm that is first on PATH. */
export const npmVersion = () => runNpm(['--version'], { encoding: 'utf8' }).trim();

/**
 * Stops a release that would write the lockfile with another npm than the workflows'.
 * @param {() => string} version reads npm's version
 */
export function needsReleaseNpm(version) {
  const instead = `Put Node ${RELEASE_NODE} first on PATH (npm ${RELEASE_NPM} comes with it) and run the release again, or give --no-install to leave the lockfile alone.`;
  let v;
  try {
    v = version();
  } catch (e) {
    throw new Error(
      `a release writes package-lock.json, and could not run npm (${e.message}): nothing was changed. ${instead}`,
    );
  }
  if (Number.parseInt(v, 10) !== RELEASE_NPM)
    throw new Error(
      `a release writes package-lock.json, and npm ${v} writes it another way than npm ${RELEASE_NPM}, which the workflows use: nothing was changed. ${instead}`,
    );
}

// Front matter with only a note's keys (title, bump, and removals, which scripts/notes-check.mjs reads), at least one
const noteFrontMatter = (text) => {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(\n|$)/);
  if (!m) return false;
  const keys = m[1]
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => l.match(/^(\w+):/)?.[1]);
  return keys.length > 0 && keys.every((k) => ['title', 'bump', 'removals'].includes(k));
};
// The changes folder's README.md says what the folder is for; it is not a note
const isReadme = (f) => f.toLowerCase() === 'readme.md';
// A change note, by its name: any name ending .md, in any case (X.MD too), other than the README
const isNote = (f) => f.toLowerCase().endsWith('.md') && !isReadme(f);

/**
 * Files in a package's changes folder that the release would not read: neither a note nor the README (hidden files and
 * folders aside). @param {string} root the repository
 * @returns {string[]} each file, from the repository's folder
 */
export function strangers(root) {
  const out = [];
  const packages = path.join(root, 'packages');
  if (!fs.existsSync(packages)) return out;
  for (const d of fs.readdirSync(packages).sort()) {
    const notesDir = path.join(packages, d, 'changes');
    if (!fs.existsSync(path.join(packages, d, 'package.json')) || !fs.existsSync(notesDir)) continue;
    for (const e of fs.readdirSync(notesDir, { withFileTypes: true }))
      if (!e.name.startsWith('.') && e.isFile() && !isNote(e.name) && !isReadme(e.name))
        out.push(path.relative(root, path.join(notesDir, e.name)).replace(/\\/g, '/'));
  }
  return out.sort();
}

/**
 * Change notes outside their package's changes folder, where the release would never read them: each with the place it
 * belongs. @param {string} root the repository
 * @returns {{ file: string, belongs: string }[]}
 */
export function strayNotes(root) {
  const out = [];
  const packages = path.join(root, 'packages');
  if (!fs.existsSync(packages)) return out;
  // The files directly in the package's changes folder are the notes the release reads; one in a folder inside it is not
  const walk = (pkg, dir) => {
    const notesDir = path.join(pkg, 'changes');
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(pkg, f);
      else if (dir === notesDir) continue;
      else if (e.name.toLowerCase().endsWith('.md') && noteFrontMatter(fs.readFileSync(f, 'utf8')))
        out.push({
          file: path.relative(root, f).replace(/\\/g, '/'),
          belongs: path.relative(root, path.join(pkg, 'changes', e.name)).replace(/\\/g, '/'),
        });
    }
  };
  for (const d of fs.readdirSync(packages).sort()) {
    const pkg = path.join(packages, d);
    if (fs.existsSync(path.join(pkg, 'package.json'))) walk(pkg, pkg);
  }
  return out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

/** A change note: its front matter (title, bump, removals) and its body. @param {string} text @param {string} [where] */
export function parseNote(text, where = 'a note') {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const head = {},
    body = (m ? m[2] : text).trim();
  if (m)
    for (const line of m[1].split('\n')) {
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (kv) head[kv[1]] = kv[2].trim();
    }
  const bump = head.bump || 'patch';
  if (!['patch', 'minor'].includes(bump))
    throw new Error(`${where}: bump is patch or minor (got ${JSON.stringify(head.bump)})`);
  if (!body) throw new Error(`${where}: no entries under its front matter`);
  return { title: head.title || '', bump, body, ...(head.removals === undefined ? {} : { removals: head.removals }) };
}

// An upgrading paragraph: "Upgrading: ..." or "For someone upgrading: ...", in bold or not, as a paragraph or as the last
// item of a list. A paragraph starts after a blank line or a heading, so a wrapped line is not taken for one.
const UPGRADING = /^(?:\*\*)?(?:Upgrading|For (?:someone|anyone) upgrading)\b/;
const UPGRADING_ITEM = /^[-*] (?:\*\*)?(?:Upgrading|For (?:someone|anyone) upgrading[^:]*):/;
export const ENTRY = /^(?:[-*+]|\d+\.) /;
/**
 * Whether the release takes a line for the start of an upgrading paragraph.
 * @param {string} line @param {boolean} blank whether a blank line, a heading or nothing is above it
 */
export const isUpgrading = (line, blank) => UPGRADING_ITEM.test(line) || (blank && UPGRADING.test(line));
/** A note's lines quoted in a message: their first words. @param {string[]} lines */
export const quoted = (lines) => {
  const words = lines.join(' ').replace(/\s+/g, ' ').trim();
  return JSON.stringify(words.length > 70 ? `${words.slice(0, 70)}...` : words);
};
// The headings whose entries can ask something of someone upgrading. One upgrading paragraph closing a note speaks of
// these, not of what the note adds or mends
const ASKING = ['changed', 'deprecated', 'removed'];
// ... but one under this heading speaks of the sizes, and stays with them
const SIZES = 'printed sizes that moved';

/**
 * A note's body by heading: under each, its entries and its upgrading paragraphs, in the order written (lines before
 * any heading go under Changed; a heading written twice is one).
 * @param {string} body
 * @returns {Map<string, { upgrading: boolean, lines: string[] }[]>}
 */
export function noteSections(body) {
  const sections = new Map();
  let at = 'Changed',
    blank = true;
  for (const line of body.split('\n')) {
    const h = line.match(/^###\s+(.+?)\s*$/);
    if (h) {
      at = h[1];
      blank = true;
      continue;
    }
    if (!sections.has(at)) sections.set(at, []);
    const parts = sections.get(at);
    const upgrading = isUpgrading(line, blank);
    if (!parts.length || upgrading || (parts.at(-1).upgrading && ENTRY.test(line)))
      parts.push({ upgrading, lines: [] });
    parts.at(-1).lines.push(line);
    blank = !line.trim();
  }
  for (const [h, parts] of sections) {
    const said = parts.filter((p) => p.lines.some((l) => l.trim()));
    if (said.length) sections.set(h, said);
    else sections.delete(h);
  }
  return sections;
}

/**
 * A note's sections with its upgrading paragraphs where the release puts them, and what it cannot place. A paragraph
 * belongs to the entries above it under the same heading. The one paragraph that closes a note with several headings
 * goes to the end of its Changed (or Deprecated, or Removed) entries, unless it stands under the printed sizes: the
 * move says which paragraph, and from where to where.
 * @param {string} body
 */
function placeUpgrading(body) {
  const sections = noteSections(body),
    faults = [];
  let move = /** @type {{ text: string, from: string, to: string } | null} */ (null);
  const quote = (p) => quoted(p.lines);
  for (const [h, parts] of sections) {
    const last = parts.findLast((p) => p.upgrading);
    if (parts[0].upgrading)
      faults.push(`${quote(parts[0])} has no entry of its note above it under "### ${h}": write it below its change`);
    else if (last && last !== parts.at(-1))
      faults.push(
        `${quote(last)} has entries below it under "### ${h}": write it as one paragraph after the last entry it speaks of`,
      );
  }
  const [end, closing] = [...sections].at(-1) ?? ['', []];
  const all = [...sections.values()].flat().filter((p) => p.upgrading);
  if (!faults.length && sections.size > 1 && all.length === 1 && all[0] === closing.at(-1)) {
    const asking = [...sections.keys()].filter((h) => ASKING.includes(h.toLowerCase()));
    if (end.toLowerCase() !== SIZES && asking.length > 1)
      faults.push(
        `${quote(all[0])} closes a note with entries under ${asking.map((h) => `"### ${h}"`).join(' and ')}, and does not say which it speaks of: write one under each`,
      );
    else if (end.toLowerCase() !== SIZES && asking.length === 1 && asking[0] !== end) {
      move = { text: quote(all[0]), from: end, to: asking[0] };
      closing.pop();
      sections.get(asking[0]).push({ ...all[0], lines: ['', ...all[0].lines] });
      if (!closing.length) sections.delete(end);
    }
  }
  return { sections, faults, move };
}

/**
 * The upgrading paragraphs of a note that the release cannot put beside their change: one plain sentence for each,
 * quoting the paragraph's first words. @param {string} body the note's text under its front matter
 * @returns {string[]}
 */
export const upgradingFaults = (body) => placeUpgrading(body).faults;

/**
 * The upgrading paragraph the release will move to another of the note's headings, or null.
 * @param {string} body the note's text under its front matter
 */
export const upgradingMove = (body) => placeUpgrading(body).move;

/**
 * Notes' bodies grouped under their ### headings, in the order each heading first appears; lines before any heading go
 * under ### Changed. Under a heading, each note's entries and their upgrading paragraph stay together as one block.
 * The blocks that end in an upgrading paragraph come first, then those with none, each in the notes' order: an entry
 * with no upgrading paragraph above another note's would read as covered by it ("nothing to change").
 * @param {string[]} bodies
 */
export function groupEntries(bodies) {
  const groups = new Map();
  for (const b of bodies)
    for (const [h, parts] of placeUpgrading(b).sections) {
      if (!groups.has(h)) groups.set(h, { closed: [], open: [] });
      const text = parts.flatMap((p) => p.lines).join('\n');
      groups
        .get(h)
        [parts.at(-1).upgrading ? 'closed' : 'open'].push(text.replace(/^\n+|\s+$/g, '').replace(/\n{3,}/g, '\n\n'));
    }
  return [...groups].map(([h, { closed, open }]) => `### ${h}\n\n${[...closed, ...open].join('\n\n')}`).join('\n\n');
}

/** The next version: 0.7.93 by patch is 0.7.94, by minor 0.8.0. @param {string} v @param {'patch'|'minor'} bump */
export function nextVersion(v, bump) {
  const [a, b, c] = v.split('.').map(Number);
  if (![a, b, c].every(Number.isInteger)) throw new Error(`version ${v} is not major.minor.patch`);
  return bump === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}

// Version ranges, read without a dependency: only the forms rulecad's package.json files use, and npm's meaning for each.
// ^1.2.3 is >=1.2.3 <2.0.0; before 1.0 a caret keeps the first number that is not 0, so ^0.2.3 is >=0.2.3 <0.3.0 and
// ^0.0.3 is 0.0.3 only. ~1.2.3 is >=1.2.3 <1.3.0. 1.2.3 (or =1.2.3) is that version only. >=, >, <= and < take a whole
// version, and parts joined by spaces must all hold. Alternatives are joined by ||, and * (or an empty range) is any.
// Anything else (1.x, a partial version, a pre-release, file: or workspace:) is refused by name, never taken as covering:
// the old reader took every range it could not read as covering, so a dependent pinned by one was never released.
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
/** @param {string} v @returns {number[] | null} */
const parseVersion = (v) => String(v).match(VERSION)?.slice(1).map(Number) ?? null;
/** @param {number[]} a @param {number[]} b */
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/**
 * A range read as npm reads it: its alternatives (joined by ||), each a list of comparisons that must all hold. Throws,
 * naming the range, on a form it does not know. @param {string} range
 * @returns {[ '>=' | '>' | '<=' | '<' | '=', number[] ][][]}
 */
export function parseRange(range) {
  return String(range)
    .split('||')
    .map((alt) => {
      const out = /** @type {[ '>=' | '>' | '<=' | '<' | '=', number[] ][]} */ ([]);
      for (const part of alt.trim().split(/\s+/).filter(Boolean)) {
        if (part === '*') continue;
        const m = part.match(/^(\^|~|>=|<=|>|<|=)?v?(\d+)\.(\d+)\.(\d+)$/);
        if (!m)
          throw new Error(
            `the version range ${JSON.stringify(range)} has a part the release script cannot read (${part}): write it as ^x.y.z, ~x.y.z, an exact x.y.z, or several of those joined by ||`,
          );
        const v = m.slice(2).map(Number),
          [a, b, c] = v;
        if (m[1] === '^') out.push(['>=', v], ['<', a > 0 ? [a + 1, 0, 0] : b > 0 ? [0, b + 1, 0] : [0, 0, c + 1]]);
        else if (m[1] === '~') out.push(['>=', v], ['<', [a, b + 1, 0]]);
        else out.push([/** @type {'>=' | '>' | '<=' | '<' | '='} */ (m[1] || '='), v]);
      }
      return out;
    });
}

/**
 * Does the range allow this version, as npm would? A version that is not plain major.minor.patch (a pre-release such
 * as 0.0.0-stage) is allowed by none. @param {string} version @param {string} range
 */
export function satisfies(version, range) {
  const v = parseVersion(version);
  if (!v) return false;
  return parseRange(range).some((alt) =>
    alt.every(([op, w]) => {
      const c = compare(v, w);
      return op === '>=' ? c >= 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : op === '<' ? c < 0 : c === 0;
    }),
  );
}

/**
 * The lowest version each alternative of a range names (its floor), or null for one that names none (*, <2.0.0, or
 * >1.2.3, whose lowest version is not written in it). @param {string} range @returns {(string | null)[]}
 */
export function rangeFloors(range) {
  return parseRange(range).map((alt) => {
    const lows = alt.filter(([op]) => op === '>=' || op === '=').map(([, v]) => v);
    if (!lows.length || alt.some(([op]) => op === '>')) return null;
    return lows.sort(compare).at(-1).join('.');
  });
}

/**
 * The range a released package takes on a dependency's new version: a caret, tilde or exact range moves to it in the
 * same form (^0.2.0 to ^0.3.0); any other is kept when it already allows the new version, and is null when it does not,
 * since the script cannot tell what it was meant to say. @param {string} range @param {string} to
 */
export function raiseRange(range, to) {
  const m = String(range)
    .trim()
    .match(/^(\^|~|=)?(\d+\.\d+\.\d+)$/);
  if (m) return `${m[1] ?? ''}${to}`;
  return satisfies(to, range) ? range : null;
}

// Ranges a package keeps in its code rather than its package.json. create-rulecad writes CAD into each new workspace's
// package.json as its @rulecad/cad: it is raised and followed as a dependency's range is (it used to be raised by hand
// at every release of a new cad minor, and a new workspace got the old cad until someone did).
export const PINS = [
  { dir: 'create-rulecad', file: 'index.mjs', name: '@rulecad/cad', pattern: /^const CAD = '([^']*)';$/m },
];

// The folder of the example workspaces, each with a package.json that installs the kit (examples/bench, say). They are
// not workspaces of the repository, so npm never raises their ranges: without the release doing it, a copied example
// installed the kit as it was when its range was last written by hand (issue #442). An example also lists what the kit's
// packages leave to the workspace, their peers (manifold-3d): where a released package's peer range no longer takes the
// example's, the example takes the package's, with the release and not before it, as npm refuses the two together, and
// a copied example installs the released packages (issue #1049).
export const EXAMPLES = 'examples';

/**
 * The ranges an example's package.json gives a package's peers that the package no longer takes, and what each becomes.
 * @param {Record<string, any>} example its package.json @param {Record<string, any>} pkg the package's
 * @returns {{ section: string, name: string, range: string, to: string }[]}
 */
export function peerRaises(example, pkg) {
  const list = [];
  for (const [name, to] of Object.entries(pkg.peerDependencies ?? {})) {
    const section = SECTIONS.find((x) => example[x]?.[name]),
      range = section && example[section][name];
    if (range && !rangeFloors(range).every((floor) => floor && satisfies(floor, to)))
      list.push({ section, name, range, to });
  }
  return list;
}

/**
 * The example workspaces that name a package of the kit: each with its package.json (as text and read).
 * @param {string} root @param {Set<string>} names the kit's packages
 * @returns {{ dir: string, file: string, text: string, json: any }[]}
 */
function readExamples(root, names) {
  const at = path.join(root, EXAMPLES);
  if (!fs.existsSync(at)) return [];
  return fs
    .readdirSync(at)
    .sort()
    .map((d) => path.join(at, d, 'package.json'))
    .filter((file) => fs.existsSync(file))
    .map((file) => {
      const text = fs.readFileSync(file, 'utf8');
      return { dir: path.dirname(file), file, text, json: JSON.parse(text), pins: [] };
    })
    .filter((e) => internalRanges(e, names).length);
}

/**
 * A package's change notes waiting in its changes folder, and an old Unreleased section of its CHANGELOG as one more.
 * @param {string} d the package's folder name
 * @param {string} dir the package's folder
 */
function waitingNotes(d, dir) {
  const notesDir = path.join(dir, 'changes'),
    notes = [];
  if (fs.existsSync(notesDir))
    for (const f of fs.readdirSync(notesDir).filter(isNote).sort())
      notes.push({
        file: path.join(notesDir, f),
        ...parseNote(fs.readFileSync(path.join(notesDir, f), 'utf8'), `packages/${d}/changes/${f}`),
      });
  const log = path.join(dir, 'CHANGELOG.md'),
    text = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').replace(/\r\n/g, '\n') : null;
  const un = text?.match(/^## Unreleased(?::\s*(.*))?\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (un && un[2].trim())
    notes.push({ unreleased: un[0], title: (un[1] || '').trim(), bump: 'patch', body: un[2].trim() });
  return notes;
}

// The sections of package.json whose ranges name other packages of the kit. devDependencies count for the floors and
// are raised with the rest (the viewer's name the packages it bundles), but a dependent is released as following only
// for its dependencies, peers, optional dependencies, bundles and pins.
const SECTIONS = ['dependencies', 'peerDependencies', 'optionalDependencies', 'devDependencies'];

/**
 * Every package in the repository, by folder, with its package.json (as text and read), its bundles and its pins.
 * @param {string} root @param {typeof PINS} pins
 */
function readPackages(root, pins) {
  const dirs = fs
    .readdirSync(path.join(root, 'packages'))
    .filter((d) => fs.existsSync(path.join(root, 'packages', d, 'package.json')))
    .sort();
  const pkgs = new Map(
    dirs.map((d) => {
      const dir = path.join(root, 'packages', d),
        file = path.join(dir, 'package.json'),
        text = fs.readFileSync(file, 'utf8');
      return [d, { dir, file, text, json: JSON.parse(text), pins: /** @type {any[]} */ ([]) }];
    }),
  );
  const names = new Set([...pkgs.values()].map((p) => p.json.name));
  for (const [d, p] of pkgs) {
    const bundles = p.json.bundles ?? [];
    if (!Array.isArray(bundles) || bundles.some((n) => !names.has(n)))
      throw new Error(
        `packages/${d}/package.json: "bundles" lists the packages of this repository whose files it copies in, by name (got ${JSON.stringify(bundles)}): nothing was changed`,
      );
  }
  for (const pin of pins) {
    const p = pkgs.get(pin.dir);
    if (!p) continue;
    const file = path.join(p.dir, pin.file),
      m = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').match(pin.pattern) : null;
    if (!m)
      throw new Error(
        `packages/${pin.dir}/${pin.file} no longer holds the range of ${pin.name} where the release script looks for it (${pin.pattern}): nothing was changed. Put the line back, or move PINS in scripts/release.mjs to where it went.`,
      );
    p.pins.push({ ...pin, path: file, range: m[1], line: m[0] });
  }
  return pkgs;
}

/**
 * Each internal range in a package: its section (a package.json section, "pin" or "bundles"), the package it names
 * and the range. @param {any} p one of readPackages' @param {Set<string>} names the kit's packages
 */
function internalRanges(p, names) {
  const out = [];
  for (const section of SECTIONS)
    for (const [name, range] of Object.entries(p.json[section] ?? {}))
      if (names.has(name)) out.push({ section, name, range: String(range) });
  for (const pin of p.pins) out.push({ section: 'pin', name: pin.name, range: pin.range });
  return out;
}

/**
 * Each internal range whose floor is not a version npm has: a floor gives a dependent's lowest version, so one that
 * names a version never published (or names none) says nothing true about what the package needs. Every range in
 * dependencies, peerDependencies, optionalDependencies and devDependencies, the pins, and the example workspaces'
 * ranges on the kit, is read.
 * @param {string} root the repository
 * @param {(name: string) => string[]} published the versions npm has of a package
 * @param {{ pins?: typeof PINS }} [o]
 * @returns {string[]} one plain sentence for each
 */
export function unpublishedFloors(root, published, { pins = PINS } = {}) {
  const pkgs = readPackages(root, pins),
    names = new Set([...pkgs.values()].map((p) => p.json.name)),
    out = [];
  const each = [
    ...[...pkgs].map(([d, p]) => [`packages/${d}`, p]),
    ...readExamples(root, names).map((e) => [path.relative(root, e.dir).replace(/\\/g, '/'), e]),
  ];
  for (const [d, p] of each)
    for (const r of internalRanges(p, names)) {
      const where = r.section === 'pin' ? `${d}'s ${r.name} pin` : `${d}'s ${r.section}`;
      for (const floor of rangeFloors(r.range))
        if (floor === null)
          out.push(`${where} gives ${r.name} the range ${r.range}, which names no lowest version: write ^x.y.z`);
        else if (!published(r.name).includes(floor))
          out.push(
            `${where} gives ${r.name} the range ${r.range}, but npm has no ${r.name} ${floor}: raise it to a version npm has`,
          );
    }
  return out;
}

/**
 * Plan (and with write, make) the release. @param {string} root the repository
 * @param {{ write?: boolean, pins?: typeof PINS }} [o] pins: ranges kept in code (PINS, unless given)
 * @returns {{ released: { name: string, from: string, to: string, title: string, notes: string[] }[], order: string[], examples: string[] }}
 *   examples: the example workspaces' package.json files whose ranges the release raises
 */
export function release(root, { write = false, pins = PINS } = {}) {
  const stray = strayNotes(root);
  if (stray.length)
    throw new Error(
      `a change note is outside its changes folder, where the release would not read it: nothing was changed. Move ${stray
        .map((s) => `${s.file} to ${s.belongs}`)
        .join(', ')}, then run the release again.`,
    );
  const odd = strangers(root);
  if (odd.length)
    throw new Error(
      `a changes folder holds a file that is neither a change note (a name ending .md) nor its README, so the release would leave it out: nothing was changed. Rename ${odd.join(', ')} to end in .md if it is a note, or remove it, then run the release again.`,
    );
  const pkgs = readPackages(root, pins);
  const byName = new Map([...pkgs].map(([d, p]) => [p.json.name, d]));
  const names = new Set(byName.keys());
  // what a package follows: its dependencies, peers and pins (when the range no longer allows the new version) and its
  // bundles (always: the files it copies in change with every release of theirs)
  const follows = (p) => [
    ...internalRanges(p, names).filter((r) => r.section !== 'devDependencies'),
    ...(p.json.bundles ?? []).map((name) => ({ section: 'bundles', name, range: '' })),
  ];
  // each package's notes, and an old Unreleased section as one more
  const plan = new Map();
  for (const [d, p] of pkgs) {
    const notes = waitingNotes(d, p.dir);
    if (notes.length) plan.set(d, { notes, bump: notes.some((n) => n.bump === 'minor') ? 'minor' : 'patch' });
  }
  const unplaced = [...plan].flatMap(([d, q]) =>
    q.notes.flatMap((n) => {
      const where = n.file ? path.relative(root, n.file).replace(/\\/g, '/') : `packages/${d}/CHANGELOG.md, Unreleased`;
      return upgradingFaults(n.body).map((f) => `  ${where}: ${f}`);
    }),
  );
  if (unplaced.length)
    throw new Error(
      `the release cannot tell which change an upgrading paragraph speaks of: nothing was changed. Put it right in the note (CONTRIBUTING.md, Releasing), then run the release again.\n${unplaced.join('\n')}`,
    );
  const next = (dd) => nextVersion(pkgs.get(dd).json.version, plan.get(dd).bump);
  // a dependent whose range no longer allows a dependency's new version, or that bundles a released package, is released
  // too, following it
  for (let changed = true; changed;) {
    changed = false;
    for (const [d, p] of pkgs) {
      if (plan.has(d)) continue;
      const r = follows(p).find(
        (f) =>
          plan.has(byName.get(f.name)) && (f.section === 'bundles' || !satisfies(next(byName.get(f.name)), f.range)),
      );
      if (!r) continue;
      const v = next(byName.get(r.name)),
        verb = r.section === 'bundles' ? 'Bundles' : 'Takes';
      plan.set(d, {
        notes: [{ title: `follows ${r.name} ${v}`, bump: 'patch', body: `### Changed\n\n- ${verb} ${r.name} ${v}.` }],
        bump: 'patch',
      });
      changed = true;
    }
  }
  const to = new Map([...plan.keys()].map((d) => [d, next(d)]));
  // every range a released package has on another released one, raised to its new version; refused, before anything is
  // written, where the script cannot tell how to raise it
  const raises = new Map();
  for (const d of to.keys()) {
    const p = pkgs.get(d),
      list = [];
    for (const r of internalRanges(p, names)) {
      const dd = byName.get(r.name);
      if (!to.has(dd)) continue;
      const range = raiseRange(r.range, to.get(dd));
      if (range === null)
        throw new Error(
          `packages/${d} (${r.section === 'pin' ? `its ${r.name} pin` : r.section}) gives ${r.name} the range ${r.range}, which does not allow its new version ${to.get(dd)}, and the release script raises only ^x.y.z, ~x.y.z and exact ranges: nothing was changed. Write the range as one of those, or widen it by hand, then run the release again.`,
        );
      list.push({ ...r, to: range });
    }
    raises.set(d, list);
  }
  // and each example workspace's range on a released package, the same way (an example is never released itself)
  const examples = readExamples(root, names).map((e) => {
    const where = path.relative(root, e.file).replace(/\\/g, '/'),
      list = [];
    for (const r of internalRanges(e, names)) {
      const dd = byName.get(r.name);
      if (!to.has(dd)) continue;
      const range = raiseRange(r.range, to.get(dd));
      if (range === null)
        throw new Error(
          `${where} (${r.section}) gives ${r.name} the range ${r.range}, which does not allow its new version ${to.get(dd)}, and the release script raises only ^x.y.z, ~x.y.z and exact ranges: nothing was changed. Write the range as one of those, or widen it by hand, then run the release again.`,
        );
      list.push({ ...r, to: range });
      for (const x of peerRaises(e.json, pkgs.get(dd).json))
        if (!names.has(x.name) && !list.some((y) => y.name === x.name)) list.push(x);
    }
    return { ...e, where, raises: list };
  });
  // publishing order: dependencies (and bundled packages) first
  const order = [],
    seen = new Set();
  const visit = (d) => {
    if (seen.has(d)) return;
    seen.add(d);
    for (const r of follows(pkgs.get(d))) if (to.has(byName.get(r.name))) visit(byName.get(r.name));
    order.push(pkgs.get(d).json.name);
  };
  [...to.keys()].forEach(visit);
  const titleOf = (q) =>
    q.notes
      .map((n) => n.title)
      .filter(Boolean)
      .join('; ');
  const released = [...plan].map(([d, q]) => ({
    name: pkgs.get(d).json.name,
    from: pkgs.get(d).json.version,
    to: to.get(d),
    title: titleOf(q),
    notes: q.notes.filter((n) => n.file).map((n) => path.relative(root, n.file)),
  }));
  const raised = examples.filter((e) => e.raises.some((r) => r.to !== r.range)).map((e) => e.where);
  if (!write) return { released, order, examples: raised };
  for (const [d, q] of plan) writeRelease(pkgs.get(d), to.get(d), titleOf(q), q.notes, raises.get(d));
  for (const e of examples) if (e.raises.length) fs.writeFileSync(e.file, raiseRanges(e.text, e.raises));
  return { released, order, examples: raised };
}

// A package.json's text with each range raised, as written (no other line of it moves)
const raiseRanges = (text, raises) => {
  const quote = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  for (const r of raises.filter((x) => x.section !== 'pin'))
    text = text.replace(new RegExp(`("${quote(r.name)}":\\s*")${quote(r.range)}"`, 'g'), `$1${r.to}"`);
  return text;
};

/**
 * One package's release written: its version, its raised ranges (package.json and pins), one CHANGELOG section with the
 * Unreleased section (if any) folded in, and its notes removed.
 * @param {any} p one of readPackages' @param {string} v its new version @param {string} title
 * @param {any[]} notes @param {{ section: string, name: string, range: string, to: string }[]} raises
 */
function writeRelease(p, v, title, notes, raises) {
  fs.writeFileSync(p.file, raiseRanges(p.text.replace(/("version":\s*")[^"]+"/, `$1${v}"`), raises));
  for (const r of raises.filter((x) => x.section === 'pin')) {
    const pin = p.pins.find((x) => x.name === r.name);
    fs.writeFileSync(
      pin.path,
      fs.readFileSync(pin.path, 'utf8').replace(pin.line, () => pin.line.replace(pin.range, r.to)),
    );
  }
  const log = path.join(p.dir, 'CHANGELOG.md');
  let c = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').replace(/\r\n/g, '\n') : `# Changelog: ${p.json.name}\n\n`;
  for (const n of notes) if (n.unreleased) c = c.replace(n.unreleased, '');
  const section = `## ${v}${title ? `: ${title}` : ''}\n\n${groupEntries(notes.map((n) => n.body))}\n\n`;
  const at = c.search(/^## /m);
  c = at < 0 ? `${c.replace(/\n*$/, '\n\n')}${section}` : c.slice(0, at) + section + c.slice(at);
  fs.writeFileSync(log, c.replace(/\n{3,}/g, '\n\n'));
  for (const n of notes) if (n.file) fs.rmSync(n.file);
}

if (startedDirectly(import.meta.url)) {
  let o;
  try {
    o = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`${e.message}\n\n${USAGE}`);
    process.exit(2);
  }
  if (o.help) {
    console.log(USAGE);
    process.exit(0);
  }
  const root = o.root ? path.resolve(o.root) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dry = o.dryRun;
  // npm's versions of each package named by an internal range, asked once each
  const asked = new Map();
  const published = (name) => {
    if (!asked.has(name)) {
      const out = spawnSync('npm', ['view', name, 'versions', '--json'], {
        encoding: 'utf8',
        shell: process.platform === 'win32',
      });
      if (out.status !== 0 && !/E404/.test(out.stderr ?? ''))
        throw new Error(
          `could not ask npm which versions of ${name} it has, so nothing was changed (${(out.stderr || '').trim().split('\n')[0]}). Try again when npm can be reached.`,
        );
      const v = out.status === 0 && out.stdout.trim() ? JSON.parse(out.stdout) : [];
      asked.set(name, Array.isArray(v) ? v : [v]);
    }
    return asked.get(name);
  };
  let r;
  try {
    if (!dry && o.install) needsReleaseNpm(npmVersion);
    const floors = unpublishedFloors(root, published);
    if (floors.length)
      throw new Error(
        `a range's lowest version is one npm does not have, so it promises a version nobody can install: nothing was changed.\n${floors.map((f) => `  ${f}`).join('\n')}`,
      );
    r = release(root, { write: !dry });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  if (!r.released.length) {
    console.log('no change notes waiting: nothing to release');
    process.exit(0);
  }
  for (const x of r.released)
    console.log(
      `${x.name} ${x.from} -> ${x.to}${x.title ? `: ${x.title}` : ''}${x.notes.length ? ` (${x.notes.length} note${x.notes.length > 1 ? 's' : ''})` : ''}`,
    );
  console.log(`publish in this order: ${r.order.join(', ')}`);
  if (r.examples.length) console.log(`the kit's ranges raised in ${r.examples.join(', ')}`);
  if (dry) console.log('dry run: nothing written');
  else if (o.install) runNpm(['install', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
}
