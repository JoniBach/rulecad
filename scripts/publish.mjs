#!/usr/bin/env node
// Publishes every package whose package.json version isn't on npm yet; the rest are left alone. Run by
// .github/workflows/publish.yml once the tests have passed on every platform: npm trusts that workflow (trusted
// publishing, OIDC), so there are no tokens, and each release gets provenance (a link to the commit and the run that
// built it). Packages go out after the ones they depend on; a package new to npm is held back, with what depends on
// it, and the run is marked failed with the commands for its first publish (scripts/publish-plan.mjs). It publishes
// the commit checked out (the one the tests passed on): the versions it set itself, and a version set by an earlier
// commit that is still not on npm when the package's files are unchanged since that commit. One whose files have
// changed is left out, and the run is marked failed with what to do, so it isn't missed (publish-plan.mjs says why).
//   node scripts/publish.mjs [--dry-run]
// Then, in a job of its own that may write to the repository but cannot publish, each new version gets a GitHub
// Release, tagged <name>@<version> at the commit that was tested (RELEASE_SHA), its notes the version's section of the
// package's CHANGELOG at that commit, with the commits that changed the package since its last release below it.
// RELEASES lists the versions the plan said were due; each one that is on npm and has no release yet gets one, so
// running it again after a stopped run makes only what is missing.
//   RELEASE_SHA=<commit> RELEASES='<name>@<version> ...' node scripts/publish.mjs --releases-only
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { behindNote, caughtUpNote, earlierNote, planAt, readPackages, registry } from './publish-plan.mjs';
import { sectionFor } from './changelog.mjs';

// Run as a script, not when a test imports releases(). Node gives this module's address with links followed, so the
// path it was started by is followed too: started through a linked folder, it must still publish, not quietly do nothing
const started = (() => {
  try {
    return !!process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch {
    return false; // argv[1] is not a file (node -e, a REPL): imported, not started
  }
})();

function publishAll(dry) {
  execFileSync(process.execPath, ['scripts/types.mjs'], { stdio: 'inherit' }); // declarations for editors, from the JSDoc
  const { packages, publish, new: brandNew, held, earlier, caughtUp, behind } = planAt();
  const notHere = [...brandNew, ...held, ...earlier, ...behind];
  for (const p of packages)
    if (!publish.includes(p) && !notHere.includes(p)) console.log(`  ${p.name}@${p.version} is on npm`);
  for (const p of caughtUp) console.log(caughtUpNote(p));
  for (const p of earlier) console.log(earlierNote(p));
  for (const p of behind) console.log(behindNote(p));
  // GitHub Actions can't publish a package npm has never seen (trusted publishing needs it to exist): those, and what
  // depends on them, wait for a first publish by hand; everything else goes out now
  const firstPublish =
    brandNew.length && process.env.GITHUB_ACTIONS
      ? `\n${brandNew.map((p) => p.name).join(', ')} ${brandNew.length > 1 ? 'are' : 'is'} new to npm, and this workflow can only publish packages that already exist there${held.length ? `; held back with ${brandNew.length > 1 ? 'them' : 'it'}: ${held.map((p) => p.name).join(', ')}` : ''}.
Publish ${brandNew.length > 1 ? 'them' : 'it'} once from a terminal, which also trusts this workflow for ${brandNew.length > 1 ? 'them' : 'it'} (npm asks you to approve each step in the browser), then run this run again (it publishes this same commit):
  scripts/first-publish.sh ${brandNew.map((p) => p.dir).join(' ')}
  gh run rerun ${process.env.GITHUB_RUN_ID || '<this run>'}`
      : null;
  let published = 0;
  for (const { dir, name, version } of publish) {
    console.log(`+ ${name}@${version}${dry ? ' (dry run)' : ''}`);
    execFileSync(
      'npm',
      ['publish', '--workspace', `packages/${dir}`, '--access', 'public', ...(dry ? ['--dry-run'] : [])],
      { stdio: 'inherit' },
    );
    published++;
  }
  console.log(published ? `published ${published}` : 'nothing new to publish');
  if (firstPublish) {
    console.error(firstPublish);
    process.exitCode = 1;
  } // (said at the end, and the run marked failed, so it isn't missed)
  if (earlier.length) {
    // a version whose own publish run never published it, and which this commit cannot: said again at the end, and the
    // run marked failed, so the release is not lost behind a line in a green run
    for (const p of earlier) console.error(earlierNote(p));
    process.exitCode = 1;
  }
}

/** A wait in words, to the second: "45 s", "2 min 30 s". */
const took = (ms) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
};

/**
 * A GitHub Release's notes: the version's CHANGELOG section, written for someone upgrading, then the commits that
 * changed the package, and its page on npm. A version with no section gets the commits alone, and says so.
 * @param {{ name: string, version: string, section: string | null, commits: string, previous?: string }} o
 *   section: the CHANGELOG's section for the version, its heading first (scripts/changelog.mjs); commits: a list, one
 *   "- title (sha)" a line; previous: the package's last release's tag
 * @returns {string}
 */
export function releaseNotes({ name, version, section, commits, previous }) {
  const list = commits || '- Packaging only';
  const npm = `[${name} on npm](https://www.npmjs.com/package/${name}/v/${version})${previous ? `, changes since ${previous}` : ''}`;
  if (!section)
    return `${name}'s CHANGELOG has no section for ${version}: the commits that changed the package are below.\n\n${list}\n\n${npm}\n`;
  return `${section.trim()}\n\n### Commits${previous ? ` since ${previous}` : ''}\n\n${list}\n\n${npm}\n`;
}

/**
 * A GitHub Release for each published version that has none yet: the version's CHANGELOG section, and the commits
 * that changed the package since its last release. Everything it asks of npm, GitHub, git and the clock can be given,
 * so a test can run it with stand-ins and without sleeping.
 * @param {{ env?: Record<string, string | undefined>, packages?: { dir: string, name: string, version: string }[],
 *   onNpm?: (name: string, version: string) => boolean, gh?: (args: string[], quiet?: boolean) => void,
 *   git?: (...args: string[]) => string, sleep?: (ms: number) => void, now?: () => number,
 *   waitEvery?: number, waitBudget?: number, log?: (line: string) => void, warn?: (line: string) => void }} [o]
 *   onNpm: whether npm lists the version; gh: runs the GitHub command line (printing nothing when quiet), throwing when it fails; waitEvery and
 *   waitBudget: how long between asks of npm, and how long in all the run may wait for npm to list its versions (ms)
 * @returns {{ made: string[], missing: string[] }} the releases made, and the versions npm never listed (the step
 *   fails for those)
 */
export function releases({
  env = process.env,
  packages,
  onNpm = registry.onNpm,
  gh = (args, quiet) => execFileSync('gh', args, { stdio: quiet ? 'ignore' : 'inherit' }),
  git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim(),
  sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
  now = Date.now,
  waitEvery = 30_000,
  waitBudget = 10 * 60_000,
  log = console.log,
  warn = console.error,
} = {}) {
  const sha = env.RELEASE_SHA;
  // Not GITHUB_SHA: in a run started by the test workflow that is main's latest commit, which may not be the one tested
  if (!sha || !/^[0-9a-f]{40}$/.test(sha))
    throw new Error(
      "RELEASE_SHA must be the full commit the tests passed on (the plan job's sha): the releases are tagged there",
    );
  const wanted = (env.RELEASES || '').split(/\s+/).filter(Boolean);
  if (!wanted.length) {
    log('no releases to make');
    return { made: [], missing: [] };
  }
  const dirs = new Map((packages || readPackages()).map((p) => [`${p.name}@${p.version}`, p.dir]));
  const hasRelease = (tag) => {
    try {
      gh(['release', 'view', tag], true);
      return true;
    } catch {
      return false;
    }
  };
  // npm can take several minutes to list a version it has just accepted (it answers "being processed" meanwhile): ask
  // again every half minute before deciding it didn't go out. The waits share one budget of ten minutes for the whole
  // run, well inside the job's 15-minute limit (.github/workflows/publish.yml), so with many versions missing the job
  // still says which before it is stopped; once the budget is spent each version is asked once more, without a wait.
  // Two minutes in all, as before #813, was too short: the first try failed in nine of nine releases.
  const deadline = now() + waitBudget;
  const published = (tag, name, version) => {
    const start = now();
    for (;;) {
      if (onNpm(name, version)) {
        log(`  ${tag} is on npm${now() > start ? `, listed after ${took(now() - start)}` : ''}`);
        return true;
      }
      const wait = Math.min(waitEvery, deadline - now());
      if (wait <= 0) {
        log(`  ${tag} is not listed on npm after ${took(now() - start)}`);
        return false;
      }
      sleep(wait);
    }
  };
  const made = [];
  const missing = [];
  for (const tag of wanted) {
    const at = tag.lastIndexOf('@'),
      name = tag.slice(0, at),
      version = tag.slice(at + 1),
      dir = dirs.get(tag);
    if (!dir) throw new Error(`${tag} isn't a package version at ${sha}`);
    if (hasRelease(tag)) {
      log(`  ${tag} has a release already`);
      continue;
    }
    if (!published(tag, name, version)) {
      missing.push(tag);
      continue;
    }
    const previous = git('tag', '--list', `${name}@*`, '--sort=-v:refname')
      .split('\n')
      .filter((t) => t && t !== tag)[0];
    const commits = git(
      'log',
      '--format=- %s (%h)',
      ...(previous ? [`${previous}..${sha}`] : ['-n', '20', sha]),
      '--',
      `packages/${dir}`,
    );
    // the CHANGELOG as the commit tested has it (the release pull request wrote this version's section there)
    let changelog = '';
    try {
      changelog = git('show', `${sha}:packages/${dir}/CHANGELOG.md`);
    } catch {
      // no CHANGELOG at that commit: the notes say there is no section
    }
    const notes = releaseNotes({ name, version, section: sectionFor(changelog, version), commits, previous });
    gh(['release', 'create', tag, '--target', sha, '--title', tag, '--notes', notes]);
    made.push(tag);
  }
  log(made.length ? `made ${made.length} release${made.length > 1 ? 's' : ''}` : 'no new releases');
  if (missing.length)
    warn(
      `not on npm, so no release made: ${missing.join(', ')}. If the publish job went through, npm is still listing them: once it does (npm view <name>@<version>), open this run in the Actions tab and choose "Re-run failed jobs", which makes only the missing releases. If the publish job stopped part way, choose "Re-run all jobs" instead: it publishes this same commit, whatever has merged since (CONTRIBUTING.md, Releasing).`,
    );
  return { made, missing };
}

// Started last, once every const above is set: run any earlier, a function that reads one stops with "Cannot access
// '<name>' before initialization" (took, in release 10's releases job; test/publish-entry.test.mjs runs both ways in)
if (started) {
  if (process.argv.includes('--releases-only')) {
    if (releases().missing.length) process.exitCode = 1;
  } else publishAll(process.argv.includes('--dry-run'));
}
