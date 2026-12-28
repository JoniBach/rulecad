#!/usr/bin/env node
// Change notes, checked where a release cannot see them.
//
// A pull request that changes what a package ships (any file npm packs into it: its code, its README, its package.json)
// adds a change note to that package's changes folder, or the release never hears of the change: the fix sits on main
// and no version carries it. The test workflow's change-notes job runs
//   node scripts/notes-check.mjs --base <commit> [--head <commit>] [--labels "<label>,<label>"]
// over the pull request's own changes (the merge commit against its first parent, the branch it goes into) and fails,
// naming each package and file, when a package's shipped files changed with no note added or changed in its changes
// folder. A package whose version changed is a release (or a new package), which needs no note. A pull request
// labelled "no change note" passes: for a change nobody who installs the package would notice (a comment, a typo in a
// README). The labels are read when the job runs, so after adding the label, re-run the failed job.
//
// It also fails, whatever the labels, when a note the pull request adds or changes is one the release would refuse: one
// it cannot read, or one with an upgrading paragraph it could not put beside its change (issue #1007). The message
// names the note and the paragraph.
//
//   node scripts/notes-check.mjs --waiting
// lists the notes waiting for the next release, as a warning in GitHub's run summary; it never fails. The publish
// workflow runs it before a release goes out: a note still waiting then is a change that went out in the release's
// files but is not in its CHANGELOG (a pull request merged after the release branch was made), and will be named in
// the next release instead.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseNote, upgradingFaults } from './release.mjs';
import { shippedMatcher } from './shipped.mjs';
import { startedDirectly } from './started.mjs';

/** The label that lets a pull request through without a note. */
export const OPT_OUT = 'no change note';

// A change note, by its name (as scripts/release.mjs reads them): a .md file, in any case, other than the README
const isNote = (f) => f.toLowerCase().endsWith('.md') && f.toLowerCase() !== 'readme.md';

/**
 * The files a diff changed, from `git diff --name-status -M` output: each with its status letter and its path (a
 * renamed file counts at both its old and its new path). @param {string} text
 * @returns {{ status: string, file: string }[]}
 */
export function parseNameStatus(text) {
  const out = [];
  for (const line of text.split('\n').filter(Boolean)) {
    const [status, ...files] = line.split('\t');
    const s = status[0];
    if ((s === 'R' || s === 'C') && files.length === 2) {
      if (s === 'R') out.push({ status: 'D', file: files[0] });
      out.push({ status: 'A', file: files[1] });
    } else out.push({ status: s, file: files[0] });
  }
  return out;
}

/**
 * The packages whose shipped files changed with no change note beside them.
 * @param {{ status: string, file: string }[]} changes from parseNameStatus, paths from the repository's folder
 * @param {(file: string) => string | null} atHead a file's text after the change (null if there is none)
 * @param {(file: string) => string | null} atBase a file's text before it
 * @returns {{ dir: string, name: string, files: string[] }[]} each package's folder, name and changed shipped files
 */
export function missingNotes(changes, atHead, atBase) {
  const byPackage = new Map();
  for (const c of changes) {
    const m = c.file.replace(/\\/g, '/').match(/^packages\/([^/]+)\/(.+)$/);
    if (!m) continue;
    if (!byPackage.has(m[1])) byPackage.set(m[1], []);
    byPackage.get(m[1]).push({ ...c, rel: m[2] });
  }
  const out = [];
  for (const [dir, list] of [...byPackage].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const head = atHead(`packages/${dir}/package.json`),
      base = atBase(`packages/${dir}/package.json`);
    if (head === null) continue; // the package was removed: nothing of it is released again
    const json = JSON.parse(head);
    // a release, or a package new to the repository (it is published by hand first): no note to ask for
    if (base === null || JSON.parse(base).version !== json.version) continue;
    const noted = list.some((c) => c.status !== 'D' && /^changes\/[^/]+$/.test(c.rel) && isNote(c.rel.slice(8)));
    if (noted) continue;
    const shipped = shippedMatcher(json);
    const files = list.filter((c) => shipped(c.rel)).map((c) => c.rel);
    if (files.length) out.push({ dir, name: json.name, files: [...new Set(files)].sort() });
  }
  return out;
}

/**
 * What the release would refuse in the change notes that were added or changed: a note it cannot read, and each
 * upgrading paragraph it could not put beside its change.
 * @param {{ status: string, file: string }[]} changes from parseNameStatus, paths from the repository's folder
 * @param {(file: string) => string | null} atHead a file's text after the change (null if there is none)
 * @returns {{ file: string, fault: string }[]}
 */
export function noteFaults(changes, atHead) {
  const out = [];
  for (const { status, file } of changes) {
    const name = file.match(/^packages\/[^/]+\/changes\/([^/]+)$/)?.[1];
    const text = status !== 'D' && name && isNote(name) ? atHead(file) : null;
    if (text === null) continue;
    try {
      out.push(
        ...upgradingFaults(parseNote(text, 'the release cannot read it').body).map((fault) => ({ file, fault })),
      );
    } catch (e) {
      out.push({ file, fault: e.message });
    }
  }
  return out;
}

/**
 * The change notes waiting for the next release, in every package. @param {string} root the repository
 * @returns {string[]} each note, from the repository's folder
 */
export function waitingNotes(root) {
  const out = [],
    packages = path.join(root, 'packages');
  for (const d of fs.existsSync(packages) ? fs.readdirSync(packages).sort() : []) {
    const dir = path.join(packages, d, 'changes');
    if (!fs.existsSync(path.join(packages, d, 'package.json')) || !fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).sort()) if (isNote(f)) out.push(`packages/${d}/changes/${f}`);
  }
  return out;
}

export const USAGE = `node scripts/notes-check.mjs --base <commit> [--head <commit>] [--labels "<label>,<label>"]
node scripts/notes-check.mjs --waiting

  --base <commit>   the branch the pull request goes into (its changes are measured from where they parted)
  --head <commit>   the pull request's commit (HEAD, if not given)
  --labels <list>   the pull request's labels, joined by commas or new lines; "${OPT_OUT}" lets it through
  --waiting         list the change notes waiting for the next release (a warning; never fails)
  --root <repo>     the repository (this script's own, if not given)`;

/** @param {string[]} args */
export function parseArgs(args) {
  const o = { base: null, head: 'HEAD', labels: /** @type {string[]} */ ([]), waiting: false, root: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--waiting') o.waiting = true;
    else if (['--base', '--head', '--labels', '--root'].includes(a)) {
      const v = args[++i];
      if (v === undefined || (v.startsWith('-') && a !== '--labels')) throw new Error(`${a} needs a value after it`);
      if (a === '--labels')
        o.labels = v
          .split(/[,\n]/)
          .map((l) => l.trim())
          .filter(Boolean);
      else o[a.slice(2)] = v;
    } else throw new Error(`the change-note check does not know ${JSON.stringify(a)}. Its options:`);
  }
  if (!o.waiting && !o.base) throw new Error('give --base <commit> (or --waiting). Its options:');
  return o;
}

if (startedDirectly(import.meta.url)) {
  let o;
  try {
    o = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`${e.message}\n\n${USAGE}`);
    process.exit(2);
  }
  const root = o.root ? path.resolve(o.root) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const actions = process.env.GITHUB_ACTIONS === 'true';
  if (o.waiting) {
    const notes = waitingNotes(root);
    if (!notes.length) console.log('no change notes waiting');
    else {
      const text = `${notes.length} change note${notes.length > 1 ? 's' : ''} still waiting: their changes are in this commit's files but in no release's CHANGELOG yet, and the next release will name them. ${notes.join(', ')}`;
      console.log(actions ? `::warning title=Change notes waiting::${text}` : text);
    }
    process.exit(0);
  }
  const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
  const show = (rev) => (file) => {
    try {
      return git(['show', `${rev}:${file}`]);
    } catch {
      return null;
    }
  };
  // measured from where the branch left the base, so that commits made on the base since are not read as its changes
  const from = git(['merge-base', o.base, o.head]).trim();
  const changes = parseNameStatus(git(['diff', '--name-status', '-M', from, o.head, '--', 'packages']));
  const faults = noteFaults(changes, show(o.head));
  for (const { file, fault } of faults) {
    const text = `${file}: ${fault}. How a note is written: CONTRIBUTING.md, Releasing.`;
    console.error(actions ? `::error file=${file},title=A change note to put right::${text}` : text);
  }
  if (o.labels.includes(OPT_OUT)) {
    console.log(`labelled "${OPT_OUT}": no change note is asked for`);
    process.exit(faults.length ? 1 : 0);
  }
  const missing = missingNotes(changes, show(o.head), show(from));
  if (!missing.length) {
    if (faults.length) process.exit(1);
    console.log('every package whose shipped files changed has a change note');
    process.exit(0);
  }
  for (const m of missing) {
    const text = `${m.name} ships ${m.files.join(', ')}, which this pull request changes, but it adds no change note in packages/${m.dir}/changes/, so no release would carry the change. Add one (CONTRIBUTING.md, Releasing). If nobody who installs ${m.name} would notice the change (a comment, a typo), label the pull request "${OPT_OUT}" and re-run this job.`;
    console.error(actions ? `::error file=packages/${m.dir}/${m.files[0]},title=No change note::${text}` : text);
  }
  process.exit(1);
}
