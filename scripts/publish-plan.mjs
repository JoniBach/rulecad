// What a release publishes, decided before anything goes out: every package whose version isn't on npm yet, ordered
// so each goes after the @rulecad packages it depends on (a package is never on npm before what it needs). A package
// that has never been published at all can't be published by GitHub Actions: npm's trusted publishing only trusts a
// workflow for a package that already exists. Those are listed as new, and held back with everything that depends on
// them (it would land on npm needing a version that isn't there); every other package goes out as usual, so one new
// package no longer stops every release.
// A run publishes the commit its tests passed on (the release commit), even when main has moved on since, and a
// version set by an earlier commit (one the commit before it had already) only when its package's files are the same
// as at the commit that set it: a fix merged while a release was being tested never goes out under the release's
// numbers. A version set earlier whose files have changed since (or whose commit can't be found) is "earlier": left
// out, and the run is marked failed (the publish job ends red), so a release whose own run was cancelled, or never
// came, is noticed rather than lost behind a warning. And a version below the one npm gives as latest is "behind",
// never published: a late run of an older release must not set npm's latest back.
//   node scripts/publish-plan.mjs     what is due, said here and (in GitHub Actions) as the plan job's outputs
// Each question to npm is given 60 seconds (RULECAD_NPM_SECONDS changes it): when npm does not answer, the plan stops
// with a message naming the package it asked about, rather than hold the job until GitHub cancels it. The releases
// job and the daily check of npm (scripts/publish.mjs, scripts/npm-behind.mjs) ask through the same registry, and
// stop the same way.
// The release workflow's first job runs this with read-only rights and nothing installed, so a run with nothing due
// stops there; scripts/publish.mjs, in the job that may publish, makes the same plan again just before publishing.
// Both need the history (fetch-depth: 0): the commit before the one checked out, to know which versions this commit
// set, and the commit that set each earlier version, to compare its package's files.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startedDirectly } from './started.mjs';

/** How long one question to npm may take before the plan gives up on it, in seconds. */
export const NPM_SECONDS = 60;

/**
 * The seconds one question to npm may take: 60, or what RULECAD_NPM_SECONDS says (a number above zero), for a slow
 * line or a test.
 * @param {Record<string, string | undefined>} [env] the environment
 * @returns {number}
 */
export function npmSeconds(env = process.env) {
  const asked = Number(env.RULECAD_NPM_SECONDS);
  return asked > 0 && Number.isFinite(asked) ? asked : NPM_SECONDS;
}

/**
 * One question to npm, `npm view <what> <field>`, with a time limit: what npm printed, or null when it said no (the
 * version, or the package, is not there). A call that hangs is stopped at the limit and thrown as an error that names
 * the package, so whatever asked stops there (the plan, the releases job, the daily check of npm): with no limit, one
 * hung call held the releases job to its own limit, which failed the release with no word on why; and read as "not
 * there", it would plan to publish a version npm has.
 * @param {string} what the package, or name@version
 * @param {string} field what to ask of it
 * @param {number} seconds the limit
 * @returns {string | null}
 */
function npmView(what, field, seconds) {
  // Whole milliseconds, 24 days at most: node refuses any other limit before it starts npm, which would read below as
  // npm saying no
  const limit = Math.min(Math.ceil(seconds * 1000), 2 ** 31 - 1);
  try {
    return execFileSync('npm', ['view', what, field], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: limit,
      killSignal: 'SIGKILL',
    });
  } catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'ETIMEDOUT') return null; // npm said no
    throw new Error(
      `npm did not answer within ${seconds} s when asked about ${what} (npm view ${what} ${field}), so this ` +
        'stopped rather than wait for it. npm may be slow or down (https://status.npmjs.org): run it again later.',
    );
  }
}

/**
 * The registry, asked with `npm view`: is this version published, is the package there at all, and which version is
 * its latest. Each question has a time limit, and one npm does not answer in time stops the plan with an error naming
 * the package.
 * @param {{ seconds?: number }} [o] seconds: the limit on each question, by default npmSeconds()
 */
export function npmRegistry({ seconds = npmSeconds() } = {}) {
  return {
    /** @type {(name: string, version: string) => boolean} */
    onNpm: (name, version) => npmView(`${name}@${version}`, 'version', seconds) !== null,
    /** @type {(name: string) => boolean} */
    exists: (name) => npmView(name, 'name', seconds) !== null,
    /** @type {(name: string) => string | null} */
    latest: (name) => npmView(name, 'dist-tags.latest', seconds)?.trim() || null, // null: not on npm at all
  };
}
/** The registry with the usual limit on each question (npmSeconds()). */
export const registry = npmRegistry();

/**
 * Two versions compared as npm compares them (major.minor.patch, a pre-release before its release): below zero when a
 * comes first.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareVersions(a, b) {
  const split = (v) => {
    const [core, pre] = String(v).split(/-(.*)/s);
    return { core: core.split('.').map(Number), pre: pre ? pre.split('.') : [] };
  };
  const x = split(a),
    y = split(b);
  for (let i = 0; i < 3; i++) if ((x.core[i] || 0) !== (y.core[i] || 0)) return (x.core[i] || 0) - (y.core[i] || 0);
  if (!x.pre.length || !y.pre.length) return y.pre.length - x.pre.length; // the release after its pre-releases
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    if (x.pre[i] === undefined) return -1;
    if (y.pre[i] === undefined) return 1;
    const m = /^\d+$/.test(x.pre[i]),
      n = /^\d+$/.test(y.pre[i]);
    if (m && n && Number(x.pre[i]) !== Number(y.pre[i])) return Number(x.pre[i]) - Number(y.pre[i]);
    if (m !== n) return m ? -1 : 1;
    if (x.pre[i] !== y.pre[i]) return x.pre[i] < y.pre[i] ? -1 : 1;
  }
  return 0;
}

/**
 * Every package under packages/ that is published (not private), by folder name.
 * @param {string} [root] the repository
 * @returns {{ dir: string, name: string, version: string, dependencies?: Record<string, string> }[]}
 */
export function readPackages(root = '.') {
  return fs
    .readdirSync(path.join(root, 'packages'))
    .sort()
    .filter((dir) => fs.existsSync(path.join(root, 'packages', dir, 'package.json')))
    .map((dir) => ({ dir, ...JSON.parse(fs.readFileSync(path.join(root, 'packages', dir, 'package.json'), 'utf8')) }))
    .filter((p) => !p.private);
}

/**
 * The same packages as a commit has them, read with git and not from the files checked out.
 * @param {string} root the repository
 * @param {string} rev the commit
 * @returns {ReturnType<typeof readPackages>}
 */
export function packagesAt(root, rev) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const files = git('ls-tree', '-r', '--name-only', rev, '--', 'packages/').split('\n');
  return files
    .map((f) => /^packages\/([^/]+)\/package\.json$/.exec(f)?.[1])
    .filter((dir) => dir !== undefined)
    .sort()
    .map((dir) => ({ dir, ...JSON.parse(git('show', `${rev}:packages/${dir}/package.json`)) }))
    .filter((p) => !p.private);
}

/**
 * Each published package's version at a commit before the one checked out, by name (a package that wasn't there then
 * is left out). Read with git, so the checkout needs that commit (in GitHub Actions, fetch-depth: 0, the whole history, which the earlier versions' check needs too).
 * @param {{ dir: string, name: string }[]} packages
 * @param {string} [root] the repository
 * @param {string} [rev] the commit, by default the one before the commit checked out (its first parent)
 * @returns {Map<string, string>}
 */
export function versionsAt(packages, root = '.', rev = 'HEAD^1') {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  let commit;
  try {
    commit = git('rev-parse', '--verify', '--quiet', `${rev}^{commit}`).trim();
  } catch {
    throw new Error(
      `can't read the commit before this one (${rev}), so can't tell which versions this commit set: check out with the history (in GitHub Actions, fetch-depth: 0)`,
    );
  }
  const before = new Map();
  for (const p of packages) {
    try {
      before.set(p.name, JSON.parse(git('show', `${commit}:packages/${p.dir}/package.json`)).version);
    } catch {
      // not there before this commit: its version is this commit's
    }
  }
  return before;
}

/**
 * The commit on main's line (first parents) that set a package's version as it is at rev: the latest commit with that
 * version whose parent had another, or none. Null when it can't be told: the history stops first (a shallow checkout),
 * or the version at rev isn't the one asked about.
 * @param {{ dir: string, version: string }} p
 * @param {string} [root] the repository
 * @param {string} [rev] the commit checked out
 * @returns {string | null}
 */
export function settingCommit(p, root = '.', rev = 'HEAD') {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const file = `packages/${p.dir}/package.json`;
  const versionAt = (c) => {
    try {
      return JSON.parse(git('show', `${c}:${file}`)).version;
    } catch {
      return null; // not there at that commit
    }
  };
  let shallow = new Set();
  try {
    const list = path.resolve(root, git('rev-parse', '--git-path', 'shallow').trim());
    if (fs.existsSync(list)) shallow = new Set(fs.readFileSync(list, 'utf8').split(/\s+/).filter(Boolean));
  } catch {
    return null;
  }
  let commits;
  try {
    commits = git('log', '--first-parent', '--format=%H', rev, '--', file).split('\n').filter(Boolean);
  } catch {
    return null;
  }
  for (const c of commits) {
    if (versionAt(c) !== p.version) return null;
    if (shallow.has(c)) return null; // its parent isn't in this checkout: can't tell whether it set the version
    const parents = git('rev-list', '--parents', '-n', '1', c).trim().split(' ').slice(1);
    if (!parents.length || versionAt(parents[0]) !== p.version) return c;
  }
  return null;
}

/**
 * Whether a package's files at rev are the same as at the commit that set its version (settingCommit): false when
 * they differ or that commit can't be found.
 * @param {{ dir: string, version: string }} p
 * @param {string} [root] the repository
 * @param {string} [rev] the commit checked out
 * @returns {boolean}
 */
export function unchangedSinceSet(p, root = '.', rev = 'HEAD') {
  const set = settingCommit(p, root, rev);
  if (!set) return false;
  try {
    execFileSync('git', ['diff', '--quiet', set, rev, '--', `packages/${p.dir}`], { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false; // they differ (or git could not say)
  }
}

/**
 * The plan for the repository as checked out at root: its packages, the versions its commit's parent had, and npm.
 * @param {string} [root]
 * @param {typeof registry} [npm]
 * @param {string} [rev] plan for this commit of its history instead, whatever is checked out (scripts/ci-rerun.mjs)
 */
export function planAt(root = '.', npm = registry, rev) {
  const packages = rev ? packagesAt(root, rev) : readPackages(root);
  const at = rev || 'HEAD';
  const before = versionsAt(packages, root, `${at}^1`);
  return { packages, before, ...plan(packages, npm, { before, unchanged: (p) => unchangedSinceSet(p, root, at) }) };
}

/** What the plan says of a version set by an earlier commit and left out (a GitHub Actions error: the run fails). */
export const earlierNote = (p) =>
  `::error::${p.name}@${p.version} is not on npm. Its version was set by an earlier commit, and the package's files have changed since (or that commit is not in this checkout's history), so this run cannot publish it: it would go out with files its release did not have. If that commit's own publish run is still waiting or running, let it finish: it publishes the version, and this message stops. If that run was cancelled or failed, open it in the Actions tab and choose "Re-run all jobs": it publishes that commit's files, not main's latest (\`git log --first-parent -G'"version"' -- packages/${p.dir}/package.json\` finds the commit). If that commit's tests failed, put the fault right and make a new release.`;
/** What the plan says of a version set by an earlier commit and published by this run, its files being unchanged. */
export const caughtUpNote = (p) =>
  `::notice::${p.name}@${p.version} was set by an earlier commit and is not on npm yet; its package's files are unchanged since, so this run publishes it.`;
/** What the plan says of a version below npm's latest. */
export const behindNote = (p) =>
  `::warning::${p.name}@${p.version} is not on npm, and npm already has a later version of it: an older release is never published after a newer one (npm's latest would go back). Release its changes again from main.`;

/**
 * What the jobs after the plan need: due ("true" when anything is to publish, or a package new to npm is waiting, or a
 * version set earlier is left out: the publish job reports those and fails), and versions, the name@version of each
 * package to publish, space-separated (the releases).
 * @param {{ publish: { name: string, version: string }[], new: unknown[], earlier?: unknown[] }} result plan()'s answer
 * @returns {{ due: 'true' | 'false', versions: string }}
 */
export function outputs(result) {
  return {
    due: result.publish.length || result.new.length || result.earlier?.length ? 'true' : 'false',
    versions: result.publish.map((p) => `${p.name}@${p.version}`).join(' '),
  };
}
/**
 * @param {{ dir: string, name: string, version: string, dependencies?: Record<string, string> }[]} packages
 * @param {{ onNpm: (name: string, version: string) => boolean, exists: (name: string) => boolean,
 *   latest: (name: string) => string | null }} npm
 * @param {{ before: Map<string, string>,
 *   unchanged?: (p: { dir: string, name: string, version: string }) => boolean }} at
 *   before: each package's version at the commit before the one tested (versionsAt), so a version that commit had
 *   already is known to be set by an earlier commit; unchanged: whether such a package's files are the same as at the
 *   commit that set its version (unchangedSinceSet), so that this run may publish it (without it, none is)
 * @returns {{ publish: typeof packages, new: typeof packages, held: typeof packages, earlier: typeof packages,
 *   caughtUp: typeof packages, behind: typeof packages }} publish: what goes out now; new: never on npm (a first
 *   publish by hand); earlier: set by an earlier commit and changed since, left out (the run fails); caughtUp: set by
 *   an earlier commit, unchanged since, so in publish (unless behind or held); behind: below npm's latest, never
 *   published; held: waiting on one of the others
 */
export function plan(packages, { onNpm, exists, latest }, at) {
  if (!(at?.before instanceof Map))
    throw new Error('the plan needs { before }: the versions at the commit before the one tested (versionsAt)');
  const due = packages.filter((p) => !onNpm(p.name, p.version));
  const byName = new Map(due.map((p) => [p.name, p])),
    done = new Set(),
    ordered = [];
  const visit = (p, path = []) => {
    if (done.has(p.name)) return;
    if (path.includes(p.name))
      throw new Error(`packages depend on each other in a loop: ${[...path, p.name].join(' → ')}`);
    for (const d of Object.keys(p.dependencies || {})) if (byName.has(d)) visit(byName.get(d), [...path, p.name]);
    done.add(p.name);
    ordered.push(p);
  };
  for (const p of [...due].sort((a, b) => a.dir.localeCompare(b.dir))) visit(p);
  const brandNew = ordered.filter((p) => !exists(p.name));
  const setEarlier = ordered.filter((p) => !brandNew.includes(p) && at.before.get(p.name) === p.version);
  const caughtUp = setEarlier.filter((p) => at.unchanged?.(p) === true);
  const earlier = setEarlier.filter((p) => !caughtUp.includes(p));
  const behind = ordered.filter((p) => {
    if (brandNew.includes(p) || earlier.includes(p)) return false;
    const top = latest(p.name);
    return top != null && compareVersions(p.version, top) < 0;
  });
  const held = new Set([...brandNew, ...earlier, ...behind].map((p) => p.name)),
    stopped = new Set(held);
  // held: whatever due depends on something not going out (in order, so a chain is caught)
  for (const p of ordered) if (Object.keys(p.dependencies || {}).some((d) => held.has(d))) held.add(p.name);
  return {
    publish: ordered.filter((p) => !held.has(p.name)),
    new: brandNew,
    earlier,
    caughtUp: caughtUp.filter((p) => !held.has(p.name)),
    behind,
    held: ordered.filter((p) => held.has(p.name) && !stopped.has(p.name)),
  };
}

/**
 * The packages new to npm that scripts/first-publish.sh publishes by hand, in the order plan() gives: each after the
 * new packages it depends on. Packages already on npm, and private ones, are left out. Refused when a package asked
 * for depends on a package that is new to npm too but was not asked for (it would go out needing a version npm lacks).
 * @param {string[]} dirs folder names under packages/; none for every package
 * @param {string} [root] the repository
 * @param {typeof registry} [npm]
 * @returns {{ order: string[], already: string[] }} order: the folders to publish, in order; already: the names of
 *   packages asked for that npm has already
 */
export function firstPublishOrder(dirs, root = '.', npm = registry) {
  const all = readPackages(root);
  for (const d of dirs)
    if (!fs.existsSync(path.join(root, 'packages', d, 'package.json'))) throw new Error(`no package in packages/${d}`);
  const asked = dirs.length ? all.filter((p) => dirs.includes(p.dir)) : all;
  // those asked for and the packages of this repository they depend on, however deep: only these are asked of npm
  const byName = new Map(all.map((p) => [p.name, p])),
    wanted = new Set(),
    add = (p) => {
      if (wanted.has(p)) return;
      wanted.add(p);
      for (const d of Object.keys(p.dependencies || {})) if (byName.has(d)) add(byName.get(d));
    };
  asked.forEach(add);
  const fresh = plan([...wanted], npm, { before: new Map() }).new; // those new to npm, each after what it needs
  const askedNew = fresh.filter((p) => asked.includes(p));
  const names = new Set(askedNew.map((p) => p.name));
  for (const p of askedNew)
    for (const d of Object.keys(p.dependencies || {})) {
      const dep = fresh.find((q) => q.name === d);
      if (dep && !names.has(d))
        throw new Error(
          `${p.name} depends on ${d}, which is not on npm either: name ${dep.dir} as well (it is published first), or name no package to publish every new one`,
        );
    }
  return { order: askedNew.map((p) => p.dir), already: asked.filter((p) => !fresh.includes(p)).map((p) => p.name) };
}

if (startedDirectly(import.meta.url) && process.argv[2] === '--first') {
  // scripts/first-publish.sh: the folders to publish, one a line, in order; what npm has already on stderr
  try {
    const { order, already } = firstPublishOrder(process.argv.slice(3));
    for (const name of already) console.error(`${name} is on npm already: left alone`);
    for (const dir of order) console.log(dir);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
} else if (startedDirectly(import.meta.url)) {
  let result;
  try {
    result = planAt();
  } catch (e) {
    // npm did not answer in time, or the history is not there: say why in one line (an error in GitHub Actions)
    console.log(`::error::${/** @type {Error} */ (e).message}`);
    console.log('No plan was made, so the publish job does not run and nothing is published.');
    process.exit(1);
  }
  for (const p of result.publish) console.log(`+ ${p.name}@${p.version} is due`);
  for (const p of result.new)
    console.log(`! ${p.name}@${p.version} is new to npm: the publish job says how to publish it the first time`);
  for (const p of result.caughtUp) console.log(caughtUpNote(p));
  for (const p of result.earlier) console.log(earlierNote(p));
  for (const p of result.behind) console.log(behindNote(p));
  for (const p of result.held)
    console.log(`  ${p.name}@${p.version} waits for a package that does not go out in this run`);
  const out = outputs(result);
  console.log(
    out.due === 'true'
      ? `due: the publish job runs next${result.earlier.length ? ', and fails for the versions left out' : ''}`
      : 'nothing new to publish: every version is on npm already',
  );
  if (process.env.GITHUB_OUTPUT)
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `due=${out.due}\nversions=${out.versions}\n`);
}
