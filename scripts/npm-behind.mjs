// Whether npm has every package's version as main has it. When a publish run fails or never comes, main runs ahead of
// npm: its READMEs document functions the version people install lacks, and nothing else says so. The workflow
// npm-behind.yml runs this every morning (and by hand: gh workflow run npm-behind.yml), and its job fails naming each
// package npm is behind on, with what to do.
//   node scripts/npm-behind.mjs     says which versions npm lacks; exits 1 when any is older than the grace below
// A version set in the last GRACE_HOURS is only noted: its release may still be being tested or published. A package
// npm has never had needs its first publish by hand (scripts/first-publish.sh), and is named as such.
// Needs the history (fetch-depth: 0) to tell when each version was set.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPackages, registry, settingCommit } from './publish-plan.mjs';

/** Hours a version on main may wait for npm before this fails: a release's tests and publishing take under one. */
export const GRACE_HOURS = 6;

/**
 * The packages whose version on main npm lacks.
 * @param {{ dir: string, name: string, version: string }[]} packages
 * @param {{ onNpm: (name: string, version: string) => boolean, exists: (name: string) => boolean }} npm
 * @param {(p: { dir: string, name: string, version: string }) => number | null} setAt when the version was set, in
 *   milliseconds since 1970 (null when it cannot be told: counted as old)
 * @param {number} [now]
 * @returns {{ behind: { name: string, version: string, dir: string, brandNew: boolean }[],
 *   waiting: { name: string, version: string, dir: string }[] }} behind: past the grace (the job fails); waiting:
 *   set within it
 */
export function npmBehind(packages, npm, setAt, now = Date.now()) {
  const behind = [],
    waiting = [];
  for (const p of packages) {
    if (npm.onNpm(p.name, p.version)) continue;
    const at = setAt(p);
    if (at != null && now - at < GRACE_HOURS * 3600e3) waiting.push(p);
    else behind.push({ ...p, brandNew: !npm.exists(p.name) });
  }
  return { behind, waiting };
}

/** What the job says of a version npm lacks (a GitHub Actions error, naming the package). */
export const behindNote = (p) =>
  p.brandNew
    ? `::error::${p.name} is on main at ${p.version} and not on npm at all: a new package's first version is published by hand (scripts/first-publish.sh, CONTRIBUTING.md).`
    : `::error::${p.name}@${p.version} is on main and not on npm, so its README on GitHub may describe what the installed version lacks. Open the publish workflow's latest runs in the Actions tab: re-run the one for the release that set this version (git log --first-parent -G'"version"' -- packages/${p.dir}/package.json finds it), or make a new release.`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // npm unreachable would read as every package missing: say so instead, and fail (the check did not run)
  try {
    execFileSync('npm', ['ping'], { stdio: 'ignore', shell: process.platform === 'win32' });
  } catch {
    console.log('::error::npm could not be reached, so nothing was checked: run this workflow again later.');
    process.exit(1);
  }
  const setAt = (p) => {
    const c = settingCommit(p);
    if (!c) return null;
    return Number(execFileSync('git', ['show', '-s', '--format=%ct', c], { encoding: 'utf8' }).trim()) * 1000;
  };
  const { behind, waiting } = npmBehind(readPackages(), registry, setAt);
  for (const p of waiting)
    console.log(
      `${p.name}@${p.version} is not on npm yet; it was set in the last ${GRACE_HOURS} hours, so its release may still be on its way`,
    );
  for (const p of behind) console.log(behindNote(p));
  if (behind.length) process.exit(1);
  if (!waiting.length) console.log('npm has every version main has');
}
