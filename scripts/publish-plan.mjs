// What a release publishes, decided before anything goes out: every package whose version isn't on npm yet, ordered
// so each goes after the @rulecad packages it depends on (a package is never on npm before what it needs). A package
// that has never been published at all can't be published by GitHub Actions: npm's trusted publishing only trusts a
// workflow for a package that already exists. Those are listed as new, and held back with everything that depends on
// them (it would land on npm needing a version that isn't there); every other package goes out as usual, so one new
// package no longer stops every release.
// A run publishes the commit its tests passed on (the release commit), even when main has moved on since, and a
// version only from the commit that set it: a version the commit before it had already is "earlier", left to the run
// of the commit that set it, so a fix merged while a release was being tested never goes out under the release's
// numbers. And a version below the one npm gives as latest is "behind", never published: a late run of an older
// release must not set npm's latest back.
//   node scripts/publish-plan.mjs     what is due, said here and (in GitHub Actions) as the plan job's outputs
// The release workflow's first job runs this with read-only rights and nothing installed, so a run with nothing due
// stops there; scripts/publish.mjs, in the job that may publish, makes the same plan again just before publishing.
// Both need the commit before the one checked out (fetch-depth: 2), to know which versions this commit set.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const npmView = (...args) => {
  try {
    execFileSync('npm', ['view', ...args], { stdio: ['ignore', 'pipe', 'ignore'] });
    return true;
  } catch {
    return false;
  }
};
/** @type {(name: string) => string | null} */
const npmLatest = (name) => {
  try {
    const out = execFileSync('npm', ['view', name, 'dist-tags.latest'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out || null;
  } catch {
    return null; // not on npm at all
  }
};
/**
 * The registry, asked with `npm view`: is this version published, is the package there at all, and which version is
 * its latest.
 */
export const registry = {
  /** @type {(name: string, version: string) => boolean} */
  onNpm: (name, version) => npmView(`${name}@${version}`, 'version'),
  /** @type {(name: string) => boolean} */
  exists: (name) => npmView(name, 'name'),
  /** @type {(name: string) => string | null} */
  latest: npmLatest,
};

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
 * Each published package's version at a commit before the one checked out, by name (a package that wasn't there then
 * is left out). Read with git, so the checkout needs that commit (fetch-depth: 2 for the one before).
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
      `can't read the commit before this one (${rev}), so can't tell which versions this commit set: check out with its parent (in GitHub Actions, fetch-depth: 2)`,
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
 * The plan for the repository as checked out at root: its packages, the versions its commit's parent had, and npm.
 * @param {string} [root]
 * @param {typeof registry} [npm]
 */
export function planAt(root = '.', npm = registry) {
  const packages = readPackages(root);
  return { packages, ...plan(packages, npm, { before: versionsAt(packages, root) }) };
}

/** What the plan says of a version set by an earlier commit (a GitHub Actions warning, so it is seen). */
export const earlierNote = (p) =>
  `::warning::${p.name}@${p.version} is not on npm, but its version was set by an earlier commit, so this run leaves it to that commit's own publish run (the release commit's: \`git log -G'"version"' -- packages/${p.dir}/package.json\` finds it). If that run was cancelled or failed, open it in the Actions tab and choose "Re-run all jobs": it publishes the release commit's files, not main's latest.`;
/** What the plan says of a version below npm's latest. */
export const behindNote = (p) =>
  `::warning::${p.name}@${p.version} is not on npm, and npm already has a later version of it: an older release is never published after a newer one (npm's latest would go back). Release its changes again from main.`;

/**
 * What the jobs after the plan need: due ("true" when anything is to publish, or a package new to npm is waiting, which
 * the publish job reports), and versions, the name@version of each package to publish, space-separated (the releases).
 * @param {{ publish: { name: string, version: string }[], new: unknown[] }} result plan()'s answer
 * @returns {{ due: 'true' | 'false', versions: string }}
 */
export function outputs(result) {
  return {
    due: result.publish.length || result.new.length ? 'true' : 'false',
    versions: result.publish.map((p) => `${p.name}@${p.version}`).join(' '),
  };
}
/**
 * @param {{ dir: string, name: string, version: string, dependencies?: Record<string, string> }[]} packages
 * @param {{ onNpm: (name: string, version: string) => boolean, exists: (name: string) => boolean,
 *   latest: (name: string) => string | null }} npm
 * @param {{ before: Map<string, string> }} at before: each package's version at the commit before the one tested
 *   (versionsAt), so a version that commit had already is left to the run of the commit that set it
 * @returns {{ publish: typeof packages, new: typeof packages, held: typeof packages, earlier: typeof packages,
 *   behind: typeof packages }} publish: what goes out now; new: never on npm (a first publish by hand); earlier: set by
 *   an earlier commit, published by that commit's run; behind: below npm's latest, never published; held: waiting on
 *   one of the others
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
  const earlier = ordered.filter((p) => !brandNew.includes(p) && at.before.get(p.name) === p.version);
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
    behind,
    held: ordered.filter((p) => held.has(p.name) && !stopped.has(p.name)),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = planAt();
  for (const p of result.publish) console.log(`+ ${p.name}@${p.version} is due`);
  for (const p of result.new)
    console.log(`! ${p.name}@${p.version} is new to npm: the publish job says how to publish it the first time`);
  for (const p of result.earlier) console.log(earlierNote(p));
  for (const p of result.behind) console.log(behindNote(p));
  for (const p of result.held)
    console.log(`  ${p.name}@${p.version} waits for a package that does not go out in this run`);
  const out = outputs(result);
  console.log(
    out.due === 'true' ? 'due: the publish job runs next' : 'nothing new to publish: every version is on npm already',
  );
  if (process.env.GITHUB_OUTPUT)
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `due=${out.due}\nversions=${out.versions}\n`);
}
