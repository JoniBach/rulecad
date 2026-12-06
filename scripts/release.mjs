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
// released one raised to it. A package whose range no longer covers a dependency's new minor is released too, as
// following it. Then the lockfile (npm install), unless --no-install. --dry-run writes nothing and says what it would do.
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
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const USAGE = `node scripts/release.mjs [--dry-run] [--no-install] [--root <repo>]

  --dry-run      say what it would release, and the order to publish in; write nothing
  --no-install   leave the lockfile alone (no npm install afterwards)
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

// Front matter with only a note's keys (title, bump), at least one of them
const noteFrontMatter = (text) => {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(\n|$)/);
  if (!m) return false;
  const keys = m[1]
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => l.match(/^(\w+):/)?.[1]);
  return keys.length > 0 && keys.every((k) => k === 'title' || k === 'bump');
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

/** A change note: its front matter (title, bump) and its body. @param {string} text @param {string} [where] */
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
  return { title: head.title || '', bump, body };
}

/** Notes' bodies grouped under their ### headings, in the order each heading first appears; lines before any heading go
 * under ### Changed. @param {string[]} bodies */
export function groupEntries(bodies) {
  const groups = new Map();
  for (const b of bodies) {
    let at = 'Changed';
    for (const line of b.split('\n')) {
      const h = line.match(/^###\s+(.+?)\s*$/);
      if (h) {
        at = h[1];
        continue;
      }
      if (!groups.has(at)) groups.set(at, []);
      groups.get(at).push(line);
    }
  }
  return [...groups]
    .map(([h, lines]) => `### ${h}\n\n${lines.join('\n').replace(/^\n+|\n+$/g, '')}`)
    .filter((s) => !/^### .+\n\n$/.test(s))
    .join('\n\n');
}

/** The next version: 0.7.93 by patch is 0.7.94, by minor 0.8.0. @param {string} v @param {'patch'|'minor'} bump */
export function nextVersion(v, bump) {
  const [a, b, c] = v.split('.').map(Number);
  if (![a, b, c].every(Number.isInteger)) throw new Error(`version ${v} is not major.minor.patch`);
  return bump === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}

// Does a caret range ^x.y.z cover version v? (0.x: same minor; else the same major)
const covers = (range, v) => {
  const m = String(range).match(/^\^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return true;
  const [a, b, c] = v.split('.').map(Number),
    [ra, rb, rc] = m.slice(1).map(Number);
  if (ra === 0) return a === 0 && b === rb && c >= rc;
  return a === ra && (b > rb || (b === rb && c >= rc));
};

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

/**
 * Plan (and with write, make) the release. @param {string} root the repository
 * @param {{ write?: boolean }} [o]
 * @returns {{ released: { name: string, from: string, to: string, title: string, notes: string[] }[], order: string[] }}
 */
export function release(root, { write = false } = {}) {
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
  const dirs = fs
    .readdirSync(path.join(root, 'packages'))
    .filter((d) => fs.existsSync(path.join(root, 'packages', d, 'package.json')))
    .sort();
  const pkgs = new Map(
    dirs.map((d) => {
      const file = path.join(root, 'packages', d, 'package.json');
      return [
        d,
        {
          dir: path.join(root, 'packages', d),
          file,
          text: fs.readFileSync(file, 'utf8'),
          json: JSON.parse(fs.readFileSync(file, 'utf8')),
        },
      ];
    }),
  );
  const byName = new Map([...pkgs].map(([d, p]) => [p.json.name, d]));
  const deps = (p) => ({ ...p.json.dependencies, ...p.json.peerDependencies });
  // each package's notes, and an old Unreleased section as one more
  const plan = new Map();
  for (const [d, p] of pkgs) {
    const notes = waitingNotes(d, p.dir);
    if (notes.length) plan.set(d, { notes, bump: notes.some((n) => n.bump === 'minor') ? 'minor' : 'patch' });
  }
  // a dependent whose range no longer covers a dependency's new version is released too, following it
  for (let changed = true; changed;) {
    changed = false;
    for (const [d, p] of pkgs) {
      if (plan.has(d)) continue;
      for (const [dep, range] of Object.entries(deps(p))) {
        const dd = byName.get(dep),
          q = dd && plan.get(dd);
        if (q && !covers(range, nextVersion(pkgs.get(dd).json.version, q.bump))) {
          plan.set(d, {
            notes: [
              {
                title: `follows ${dep} ${nextVersion(pkgs.get(dd).json.version, q.bump)}`,
                bump: 'patch',
                body: `### Changed\n\n- Takes ${dep} ${nextVersion(pkgs.get(dd).json.version, q.bump)}.`,
              },
            ],
            bump: 'patch',
          });
          changed = true;
          break;
        }
      }
    }
  }
  const to = new Map([...plan].map(([d, q]) => [d, nextVersion(pkgs.get(d).json.version, q.bump)]));
  // publishing order: dependencies first
  const order = [],
    seen = new Set();
  const visit = (d) => {
    if (seen.has(d)) return;
    seen.add(d);
    for (const dep of Object.keys(deps(pkgs.get(d)))) {
      const dd = byName.get(dep);
      if (dd && to.has(dd)) visit(dd);
    }
    order.push(pkgs.get(d).json.name);
  };
  [...to.keys()].forEach(visit);
  const released = [...plan].map(([d, q]) => ({
    name: pkgs.get(d).json.name,
    from: pkgs.get(d).json.version,
    to: to.get(d),
    title: q.notes
      .map((n) => n.title)
      .filter(Boolean)
      .join('; '),
    notes: q.notes.filter((n) => n.file).map((n) => path.relative(root, n.file)),
  }));
  if (!write) return { released, order };
  for (const [d, q] of plan) {
    const p = pkgs.get(d),
      v = to.get(d),
      title = q.notes
        .map((n) => n.title)
        .filter(Boolean)
        .join('; ');
    // the version, and every released dependency's range raised to its new version
    let text = p.text.replace(/("version":\s*")[^"]+"/, `$1${v}"`);
    for (const [dd, dv] of to)
      text = text.replace(
        new RegExp(`("${pkgs.get(dd).json.name.replace('/', '\\/')}":\\s*")\\^[^"]+"`, 'g'),
        `$1^${dv}"`,
      );
    fs.writeFileSync(p.file, text);
    // the CHANGELOG: one section for the release, the Unreleased section (if any) folded into it
    const log = path.join(p.dir, 'CHANGELOG.md');
    let c = fs.existsSync(log)
      ? fs.readFileSync(log, 'utf8').replace(/\r\n/g, '\n')
      : `# Changelog: ${p.json.name}\n\n`;
    for (const n of q.notes) if (n.unreleased) c = c.replace(n.unreleased, '');
    const section = `## ${v}${title ? `: ${title}` : ''}\n\n${groupEntries(q.notes.map((n) => n.body))}\n\n`;
    const at = c.search(/^## /m);
    c = at < 0 ? `${c.replace(/\n*$/, '\n\n')}${section}` : c.slice(0, at) + section + c.slice(at);
    fs.writeFileSync(log, c.replace(/\n{3,}/g, '\n\n'));
    for (const n of q.notes) if (n.file) fs.rmSync(n.file);
  }
  return { released, order };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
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
  let r;
  try {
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
  if (dry) console.log('dry run: nothing written');
  else if (o.install) execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
}
