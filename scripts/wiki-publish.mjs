#!/usr/bin/env node
// Copies the wiki's pages, kept in this repository's wiki/ folder, into a checkout of the wiki, and commits there when
// a page changed. The wiki is a git repository of its own (<repository>.wiki.git). The workflow
// .github/workflows/wiki.yml runs this on each push to main that changes wiki/, so a page is written, reviewed and
// merged like any other file, and only the workflow writes to the wiki.
//   node scripts/wiki-publish.mjs --from wiki --to <the wiki's checkout> --commit <main's commit>
//   node scripts/wiki-publish.mjs --from wiki --to <the wiki's checkout> --commit <main's commit> --push
// What it does, and what it never does:
//   - Every .md file directly in the folder is written over the page of the same name in the checkout, byte for byte.
//   - A page that is on the wiki and not in the folder is left alone, and named in the output: a page someone made by
//     hand on the wiki is never deleted by a publish. To remove a page, remove it from the folder, then on the wiki.
//   - It commits only when a page was added or changed, with a message that names the commit of the main repository
//     the pages came from. A run with nothing new says so and makes no commit.
//   - Anything in the folder that is not a plain .md file (a sub-folder, a link, a file of another kind, a name that
//     starts with a dot) stops it before anything is written. So does a checkout with changes of its own, or one
//     where a page's name is taken by a folder or a link. It does not guess what was meant.
//   - Two names that differ only in the case of their letters (Home.md, home.md) stop it too, whether both are in the
//     folder or one is on the wiki. Windows and macOS keep one file for the two, Linux keeps two: the publish would
//     do one thing on one machine and another on the next, so it does neither.
//   - A page git would store with other bytes than the folder's stops it, with nothing committed. The wiki's own
//     .gitattributes, or this machine's git settings, can have git change a file as it stores it (its line ends, say).
//   - With --push it pushes the commit to the checkout's origin, on the branch the checkout is on. When the push is
//     refused because the wiki changed in the meantime, it fetches, lays the pages on the wiki's new head and pushes
//     once more. It never forces a push.
// File names go to git as they are, never through a shell, so a name with spaces or other odd characters is safe.
// How git signs in is not this script's business: the workflow hands git the token through the environment.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { startedDirectly } from './started.mjs';

/** Something this script will not do, said in plain words: the run ends with status 1 and nothing more is written. */
export class Refusal extends Error {}

/**
 * A file's name as the output shows it: as it is when plain, in quotes with its odd characters escaped otherwise, so
 * that a name can never start a line of its own in a log.
 * @param {string} name
 * @returns {string}
 */
export const shown = (name) => (/^[A-Za-z0-9._-]+$/.test(name) ? name : JSON.stringify(name));

/**
 * A failure's text as GitHub's own line for a run's error (::error). GitHub reads such a line wherever one starts in
 * the output, so the text's line breaks and percent signs are written the way GitHub asks for: it is one line in the
 * output, and GitHub shows it whole, with the reason git gave.
 * @param {string} text
 * @returns {string}
 */
export const errorLine = (text) =>
  `::error title=Wiki not published::${text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`;

/**
 * A failure's text for the log: every line after the first starts with "| ". Words from Node or git can hold a page's
 * name as it is, and a name with a line break in it could otherwise start a line GitHub reads as an order (::error).
 * @param {string} text
 * @returns {string}
 */
export const quoted = (text) => text.replace(/\r\n|\r|\n/g, '\n| ');

/**
 * What a name is to a file system that takes no notice of case (Windows, macOS): two names with the same answer are
 * one file there.
 * @param {string} name
 * @returns {string}
 */
const caseless = (name) => name.toLowerCase();

/**
 * The pages of a folder: the names of its .md files, sorted. Refuses a folder that holds anything else.
 * @param {string} folder the folder the pages are kept in (wiki/)
 * @returns {string[]}
 */
export function pagesOf(folder) {
  const at = fs.lstatSync(folder, { throwIfNoEntry: false });
  if (!at) throw new Refusal(`${folder} is not there: give the folder the wiki's pages are kept in (--from wiki).`);
  if (!at.isDirectory()) throw new Refusal(`${folder} is not a folder (a link to one is not taken either).`);
  const names = fs.readdirSync(folder).sort();
  for (const name of names) {
    const entry = fs.lstatSync(path.join(folder, name));
    const where = `${shown(name)} in ${folder}`;
    if (entry.isSymbolicLink())
      throw new Refusal(`${where} is a link: a page is a plain file, so nothing is published.`);
    if (entry.isDirectory())
      throw new Refusal(`${where} is a folder: the wiki's pages sit directly in the folder, so nothing is published.`);
    if (!entry.isFile()) throw new Refusal(`${where} is not a plain file, so nothing is published.`);
    if (name.startsWith('.') || !name.endsWith('.md'))
      throw new Refusal(`${where} is not a page: only .md files are kept there, so nothing is published.`);
  }
  if (!names.length) throw new Refusal(`${folder} holds no pages, so there is nothing to publish.`);
  const seen = new Map();
  for (const name of names) {
    const twin = seen.get(caseless(name));
    if (twin !== undefined)
      throw new Refusal(
        `${shown(twin)} and ${shown(name)} in ${folder} differ only in the case of their letters: Windows and macOS ` +
          'keep one file for the two, so nothing is published. Give one of them another name.',
      );
    seen.set(caseless(name), name);
  }
  return names;
}

/**
 * Runs git in a folder and gives what it printed. A status other than those allowed is an error with git's own words.
 * @param {string} cwd
 * @param {string[]} args
 * @param {number[]} [allowed] the exit statuses that are answers, not failures
 * @returns {{ status: number, stdout: string, stderr: string }}
 */
function git(cwd, args, allowed = [0]) {
  // Names are matched as written (a "*" or a leading ":" in a page's name is not a pattern), and git's words are
  // English whatever the machine's language, as the push's answer is read below.
  const r = spawnSync('git', ['--literal-pathspecs', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 << 20,
    env: { ...process.env, LC_ALL: 'C' },
  });
  if (r.error) throw new Error(`git could not be run in ${cwd}: ${r.error.message}`);
  if (!allowed.includes(/** @type {number} */ (r.status)))
    throw new Error(`git ${args[0]} failed in ${cwd} (status ${r.status}):\n${(r.stderr || r.stdout).trim()}`);
  return { status: /** @type {number} */ (r.status), stdout: r.stdout, stderr: r.stderr };
}

/** The names in a list git printed with -z (each ended by a NUL). */
const listed = (text) => text.split('\0').filter(Boolean);

/**
 * Refuses a checkout the pages cannot safely be written into: not the top of a git checkout, or with changes of its
 * own, or with something other than a plain file where a page goes, or with a name that is a page's but for its case.
 * @param {string} to the wiki's checkout
 * @param {string[]} names the pages to write
 */
function checkCheckout(to, names) {
  if (!fs.statSync(to, { throwIfNoEntry: false })?.isDirectory())
    throw new Refusal(`${to} is not a folder: give a checkout of the wiki (--to).`);
  // Asked of git itself: is this folder inside a checkout, and how far below its top (nothing, at the top)? Two
  // spellings of one path are never compared: Windows gives its temporary folder a short name (RUNNER~1) that git
  // writes out in full, and the two then differ though the folder is the same.
  const top = git(to, ['rev-parse', '--is-inside-work-tree', '--show-prefix'], [0, 128]);
  const [inside, below] = top.stdout.split(/\r?\n/);
  if (top.status !== 0 || inside !== 'true' || below !== '')
    throw new Refusal(`${to} is not the top folder of a git checkout: give a checkout of the wiki (--to).`);
  // (--no-renames: one name to a line, so that a file moved shows as one taken away and one added, each by its name)
  const own = listed(git(to, ['status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all']).stdout);
  if (own.length)
    throw new Refusal(
      `${to} has changes of its own (${own.map((l) => shown(l.slice(3))).join(', ')}): ` +
        'commit them or take them away first, so that the commit made here holds the pages and nothing else.',
    );
  for (const name of names) {
    const there = fs.lstatSync(path.join(to, name), { throwIfNoEntry: false });
    if (there && !there.isFile())
      throw new Refusal(
        `${shown(name)} in ${to} is not a plain file (a folder or a link has its name), so nothing is published.`,
      );
  }
  // What the wiki holds at its top (a file, or the folder a file is in). The checkout is clean, so the files git
  // lists are the files that are there. A page new to the wiki must not be an old page's name in another case.
  const held = new Set(listed(git(to, ['ls-files', '-z']).stdout).map((file) => file.split('/')[0]));
  for (const name of names) {
    if (held.has(name)) continue;
    const twin = [...held].find((other) => caseless(other) === caseless(name));
    if (twin !== undefined)
      throw new Refusal(
        `${shown(name)} differs only in the case of its letters from ${shown(twin)}, which the wiki holds: Windows ` +
          'and macOS would write over that page and Linux would add a second, so nothing is published. ' +
          'Give the page the name the wiki has.',
      );
  }
}

/**
 * The pages git holds, ready to commit, with other bytes than the files written: the wiki's .gitattributes or a
 * setting of this machine's git had it change them on the way in. Asked of what git stored, not of its settings, so
 * it does not matter which setting did it.
 * @param {string} to the wiki's checkout, the pages written and added
 * @param {string[]} names the pages
 * @returns {string[]}
 */
function alteredByGit(to, names) {
  return names.filter((name) => {
    // (git's answer: "<mode> <hash of the bytes stored> <stage>", a tab, the name)
    const stored = git(to, ['ls-files', '--stage', '-z', '--', name]).stdout.split(' ')[1];
    return stored !== git(to, ['hash-object', '--no-filters', '--', name]).stdout.trim();
  });
}

/**
 * Writes the pages into the checkout and commits when git sees a change.
 * @param {string} from the folder the pages are kept in
 * @param {string} to the wiki's checkout
 * @param {string[]} names the pages
 * @param {string} commit the main repository's commit the pages are from
 * @returns {{ added: string[], changed: string[], committed: string | null }} committed: the new commit, or null
 */
function lay(from, to, names, commit) {
  for (const name of names) fs.writeFileSync(path.join(to, name), fs.readFileSync(path.join(from, name)));
  git(to, ['add', '--', ...names]);
  const altered = alteredByGit(to, names);
  if (altered.length) {
    git(to, ['reset', '--quiet', '--hard']); // (the checkout had no changes of its own: it is as it was again)
    throw new Refusal(
      `git would not store ${altered.map(shown).join(', ')} as written, so nothing is published. The wiki's own ` +
        ".gitattributes, or this machine's git settings (core.autocrlf), has git change the file as it stores it: " +
        'take that rule away.',
    );
  }
  // What git would commit, one status and one name each: A for a page new to the wiki, M for one changed
  const staged = listed(git(to, ['diff', '--cached', '--name-status', '--no-renames', '-z']).stdout);
  const added = [],
    changed = [];
  for (let i = 0; i + 1 < staged.length; i += 2) (staged[i] === 'A' ? added : changed).push(staged[i + 1]);
  if (!added.length && !changed.length) return { added, changed, committed: null };
  const body = [
    `Copied by scripts/wiki-publish.mjs from the wiki/ folder of the main repository, at its commit ${commit}.`,
    ...(added.length ? [`Added: ${added.map(shown).join(', ')}`] : []),
    ...(changed.length ? [`Changed: ${changed.map(shown).join(', ')}`] : []),
  ];
  git(to, ['commit', '--quiet', '-m', `Publish wiki/ at ${commit.slice(0, 12)}`, '-m', body.join('\n')]);
  return { added, changed, committed: git(to, ['rev-parse', 'HEAD']).stdout.trim() };
}

/**
 * Pushes the checkout's head to its origin, without force.
 * @param {string} to the wiki's checkout
 * @param {string} branch the branch the checkout is on
 * @returns {'pushed' | 'behind'} behind: refused because origin has commits the checkout lacks
 */
function push(to, branch) {
  const r = git(to, ['push', '--porcelain', 'origin', `HEAD:refs/heads/${branch}`], [0, 1]);
  if (r.status === 0) return 'pushed';
  // git marks a branch it would not move with "!", and says "[rejected]" when the cause is that origin has moved on
  // ("fetch first", "non-fast-forward"). Any other refusal (no right to push, a rule on the branch) is a failure.
  if (/^!\t[^\t]*\t\[rejected\]/m.test(r.stdout)) return 'behind';
  throw new Error(`git push failed in ${to}:\n${`${r.stdout}\n${r.stderr}`.trim()}`);
}

/**
 * Makes the pages of a wiki's checkout match a folder: copies every page of the folder, commits when one changed,
 * and with `push` pushes the commit. Pages only the wiki has are left alone.
 * @param {{ from: string, to: string, commit: string, push?: boolean, say?: (line: string) => void }} o from: the
 *   folder the pages are kept in; to: the wiki's checkout; commit: the main repository's commit the pages are from
 *   (its full hash); push: also push to the checkout's origin; say: where each line of the report goes
 * @returns {{ pages: string[], added: string[], changed: string[], leftAlone: string[], committed: string | null,
 *   pushed: boolean, retried: boolean }} leftAlone: the files on the wiki that the folder does not hold
 */
export function publish({ from, to, commit, push: pushes = false, say = () => {} }) {
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit ?? ''))
    throw new Refusal(`--commit is the full hash of the main repository's commit (got "${commit ?? ''}").`);
  const names = pagesOf(from);
  checkCheckout(to, names);
  const branch = git(to, ['symbolic-ref', '--quiet', '--short', 'HEAD'], [0, 1]).stdout.trim();
  if (pushes && !branch) throw new Refusal(`${to} is on no branch, so there is nowhere to push to.`);
  const start = git(to, ['rev-parse', 'HEAD']).stdout.trim();

  let made = lay(from, to, names, commit);
  let pushed = false,
    retried = false;
  if (pushes && made.committed) {
    let answer = push(to, branch);
    if (answer === 'behind') {
      // Someone changed the wiki since this checkout was made. Take away the one commit made here, bring in theirs
      // (a fast-forward: it stops if the checkout held commits of its own), and lay the pages on top.
      retried = true;
      say('The wiki changed while this ran: fetching it again and laying the pages on its new head.');
      git(to, ['fetch', '--quiet', 'origin', `refs/heads/${branch}`]);
      git(to, ['reset', '--quiet', '--hard', start]);
      git(to, ['merge', '--quiet', '--ff-only', 'FETCH_HEAD']);
      checkCheckout(to, names);
      made = lay(from, to, names, commit);
      answer = made.committed ? push(to, branch) : 'pushed';
      if (answer === 'behind')
        throw new Error('The wiki changed a second time while this ran, so nothing was pushed: run it again.');
    }
    pushed = Boolean(made.committed);
  }

  const leftAlone = listed(git(to, ['ls-files', '-z']).stdout).filter((f) => !names.includes(f));
  const short = commit.slice(0, 12);
  for (const name of made.added) say(`added    ${shown(name)}`);
  for (const name of made.changed) say(`changed  ${shown(name)}`);
  if (leftAlone.length)
    say(`On the wiki only, and left alone (${from} has no such file): ${leftAlone.map(shown).join(', ')}`);
  const same = names.length - made.added.length - made.changed.length;
  if (!made.committed)
    say(`Nothing to publish: the wiki already holds every page as ${from} has it at ${short}. No commit was made.`);
  else {
    say(
      `${made.added.length} added, ${made.changed.length} changed, ${same} already the same: ` +
        `committed in the wiki's checkout as ${made.committed.slice(0, 12)}, from ${from} at ${short}.`,
    );
    say(pushed ? `Pushed to origin, branch ${shown(branch)}.` : 'Not pushed: give --push to push it.');
  }
  return { pages: names, ...made, leftAlone, pushed, retried };
}

/**
 * The options on the command line.
 * @param {string[]} argv
 * @returns {{ from: string, to: string, commit: string, push: boolean }}
 */
export function options(argv) {
  /** @type {Record<string, string>} */
  const given = {};
  let pushes = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--push') pushes = true;
    else if (['--from', '--to', '--commit'].includes(a) && i + 1 < argv.length) given[a.slice(2)] = argv[++i];
    else throw new Refusal(`"${a}" is not an option of this script, or lacks its value.`);
  }
  for (const name of ['from', 'to', 'commit'])
    if (!given[name])
      throw new Refusal(
        `--${name} is missing: node scripts/wiki-publish.mjs --from wiki --to <checkout> --commit <hash>`,
      );
  return { from: given.from, to: given.to, commit: given.commit, push: pushes };
}

if (startedDirectly(import.meta.url)) {
  try {
    publish({ ...options(process.argv.slice(2)), say: (line) => console.log(line) });
  } catch (e) {
    const text = e instanceof Error ? e.message : String(e);
    if (process.env.GITHUB_ACTIONS === 'true') console.log(errorLine(text));
    console.error(quoted(text));
    process.exit(1);
  }
}
