// The workflows' own guards, read from the YAML as text: each commit is tested once, a newer push stops the run it
// replaces, publishing has a time limit, and the Pages deploy is a job of its own that tries twice. Then the test job
// in parts (scripts/test.mjs shares the files out), macOS's parts in a job of their own so that a part GitHub had no
// runner for does not fail the tests check (scripts/ci-verdict.mjs) and is run again on main (ci-rerun.yml), two quick
// jobs that share the quick files, and the slowest tests nightly and on release pull requests (slow-tests.yml). And the
// issue that says when main's own run fails (ci-red.yml).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RERUNS, HOURS } from '../scripts/ci-rerun.mjs';
import { NOT_JUDGED } from '../scripts/ci-red.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.github', 'workflows');
const read = (name) => fs.readFileSync(path.join(DIR, name), 'utf8').replace(/\r\n/g, '\n');

/** The lines under `key:` that are indented more than it, comments dropped: one block of a YAML file. */
function block(text, key, indent = 0) {
  const lines = text.split('\n');
  const pad = ' '.repeat(indent);
  const start = lines.findIndex((l) => l.startsWith(`${pad}${key}:`) && !l.startsWith(`${pad} `));
  if (start < 0) return null;
  const out = [lines[start]];
  for (const l of lines.slice(start + 1)) {
    if (l.trim() === '' || l.trim().startsWith('#')) continue;
    if (l.length - l.trimStart().length <= indent) break;
    out.push(l);
  }
  return out.join('\n');
}

test('tests run on pushes to main and on pull requests, not twice for a pull request commit', () => {
  const on = block(read('test.yml'), 'on');
  assert.ok(on, 'test.yml has an "on:" block');
  assert.doesNotMatch(
    on,
    /^on:\s*\[/,
    'a bare list ([push, pull_request]) tests every branch push as well as its pull request',
  );
  const push = block(on, 'push', 2);
  assert.ok(push, 'pushes are tested');
  assert.match(push, /branches:\s*\[\s*main\s*\]/, 'pushes are tested on main only');
  assert.match(on, /^ {2}pull_request:/m, 'pull requests are tested');
});

test('a newer push cancels the test run it replaces, except on main', () => {
  const c = block(read('test.yml'), 'concurrency');
  assert.ok(c, 'test.yml has a concurrency group');
  // One group per pull request; on main, one per commit, so a merge's run never waits for or drops another's
  assert.match(
    c,
    /group:\s*test-\$\{\{\s*github\.ref\s*==\s*'refs\/heads\/main'\s*&&\s*github\.sha\s*\|\|\s*github\.ref\s*\}\}/,
    'one group per pull request, one per commit on main',
  );
  assert.match(
    c,
    /cancel-in-progress:\s*\$\{\{\s*github\.ref\s*!=\s*'refs\/heads\/main'\s*\}\}/,
    'cancelled everywhere but main',
  );
});

test('publishing has a time limit', () => {
  const job = block(read('publish.yml'), 'publish', 2);
  assert.ok(job, 'publish.yml has a publish job');
  const m = job.match(/^ {4}timeout-minutes:\s*(\d+)/m);
  assert.ok(m, 'the publish job has timeout-minutes');
  assert.ok(Number(m[1]) > 0 && Number(m[1]) <= 180, `a limit of at most three hours (${m[1]} minutes)`);
});

test("main's runs that lack only macOS machines are looked at with the least rights, and no look starts another", () => {
  const yml = read('ci-rerun.yml');
  const on = block(yml, 'on');
  const follows = block(on, 'workflow_run', 2);
  assert.match(follows, /workflows:\s*\[test, publish\]/);
  assert.match(follows, /types:\s*\[completed\]/);
  assert.match(follows, /branches:\s*\[main\]/);
  // The end of a re-run asked for with the workflow's own token may start no workflow: the schedule is what follows it
  assert.match(block(on, 'schedule', 2), /cron: '\d+,\d+ \* \* \* \*'/, 'and every half hour');
  assert.deepEqual([...on.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]).sort(), ['schedule', 'workflow_run']);
  assert.match(yml, /^permissions: \{\}/m, 'nothing by default');
  const jobs = block(yml, 'jobs');
  assert.equal((jobs.match(/^ {2}\S/gm) || []).length, 1, 'one job');
  const job = block(jobs, 'look', 2);
  const rights = block(job, 'permissions', 4)
    .split('\n')
    .slice(1)
    .map((l) => l.trim().replace(/\s+#.*/, ''));
  assert.deepEqual(rights.sort(), ['actions: write', 'contents: read'], 'the right to re-run, and to read the script');
  // When it looks: its two expressions, worked out as GitHub does (their operators mean the same in JavaScript)
  const worked = (/** @type {string} */ expression, github) =>
    new Function('github', 'contains', 'fromJSON', `return ${expression}`)(github, (l, x) => l.includes(x), JSON.parse);
  const looks = job.match(/^ {4}if: (.+)$/m)[1];
  const queue = yml.match(/^concurrency: \$\{\{ (.+) \}\}$/m)[1];
  const at = (event, conclusion) => ({
    event_name: 'workflow_run',
    run_id: 7,
    event: { workflow_run: { event, conclusion } },
  });
  const schedule = { event_name: 'schedule', run_id: 7, event: { workflow_run: {} } };
  assert.equal(worked(looks, schedule), true);
  assert.equal(worked(queue, schedule), 'ci-rerun', 'one look at a time');
  // (a test run of a push; a publish run, which a test run's end or a hand started)
  for (const event of ['push', 'workflow_run', 'workflow_dispatch']) {
    for (const conclusion of ['failure', 'cancelled', 'timed_out']) {
      const what = `the end of a run started by ${event}: ${conclusion}`;
      assert.equal(worked(looks, at(event, conclusion)), true, `${what}: a later commit may have to publish`);
      assert.equal(worked(queue, at(event, conclusion)), 'ci-rerun', `${what}: one look at a time`);
    }
    for (const conclusion of ['success', 'skipped']) {
      assert.equal(worked(looks, at(event, conclusion)), false, `${event}, ${conclusion}: nothing is lost`);
      // GitHub keeps one run waiting in a queue and cancels it for the next: one that looks at nothing stays out of it
      assert.equal(worked(queue, at(event, conclusion)), 7, `${event}, ${conclusion}: it pushes no look out`);
    }
  }
  assert.equal(worked(looks, at('pull_request', 'failure')), false, "never for a pull request, a fork's main included");
  assert.equal(worked(queue, at('pull_request', 'failure')), 7);
  // It holds a right to write, so it runs main's own script and nothing from the run it looks at
  assert.equal((job.match(/uses: actions\/checkout@/g) || []).length, 1);
  assert.match(job, /ref: main\n/);
  // Which versions a commit set is read from the history (issue #1110). actions/checkout leaves the files of other
  // commits out when it is given a sparse checkout, and git would then fetch each one as it is read
  assert.match(job, /fetch-depth: 0\b/, 'the whole history');
  assert.doesNotMatch(job, /sparse-checkout|filter:/);
  assert.doesNotMatch(job, /head_sha|head_branch|npm (ci|install)|secrets\./);
  assert.deepEqual(
    [...job.matchAll(/^ +(?:- )?run: (.+)$/gm)].map((m) => m[1]),
    ['node scripts/ci-rerun.mjs'],
    'the script decides, and nothing is left to shell',
  );
  assert.ok(Number(job.match(/timeout-minutes: (\d+)/)[1]) <= 15, 'it waits for no re-run');
  // The numbers the documents give are the script's
  const page = fs.readFileSync(path.join(DIR, '..', '..', 'CONTRIBUTING.md'), 'utf8').replace(/\s+/g, ' ');
  assert.equal(RERUNS, 5);
  assert.match(page, /runs those parts again, up to five times/);
  assert.match(page, /only `main`'s newest commit is run again, and a commit with a version to publish/);
  assert.ok(page.includes(`runs of the last ${HOURS} hours only`));
});

test("an issue says when main's tests fail: from main's own runs alone, with the least rights, and it starts nothing", () => {
  const yml = read('ci-red.yml');
  const on = block(yml, 'on');
  const follows = block(on, 'workflow_run', 2);
  assert.match(follows, /workflows:\s*\[test\]/);
  assert.match(follows, /types:\s*\[completed\]/);
  assert.match(follows, /branches:\s*\[main\]/);
  // No event a stranger can cause: a pull request's own events, an issue or a comment
  assert.deepEqual(
    [...on.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]),
    ['workflow_run'],
  );
  assert.match(yml, /^permissions: \{\}/m, 'nothing by default');
  const jobs = block(yml, 'jobs');
  assert.equal((jobs.match(/^ {2}\S/gm) || []).length, 1, 'one job');
  const job = block(jobs, 'look', 2);
  const rights = block(job, 'permissions', 4)
    .split('\n')
    .slice(1)
    .map((l) => l.trim().replace(/\s+#.*/, ''));
  assert.deepEqual(rights.sort(), ['actions: read', 'contents: read', 'issues: write']);
  // When it looks, worked out as GitHub does (the operators mean the same in JavaScript)
  const worked = (/** @type {string} */ expression, github) => new Function('github', `return ${expression}`)(github);
  const looks = job.match(/^ {4}if: (.+)$/m)[1];
  const queue = yml.match(/^concurrency: \$\{\{ (.+) \}\}$/m)[1];
  const at = (event, conclusion, from = 'JoniBach/rulecad') => ({
    repository: 'JoniBach/rulecad',
    run_id: 7,
    event: { workflow_run: { event, conclusion, head_repository: { full_name: from } } },
  });
  // (GitHub calls a run cancelled when a job reached its time limit, too)
  for (const conclusion of ['success', 'failure', 'cancelled', 'timed_out']) {
    assert.equal(worked(looks, at('push', conclusion)), true, `the end of main's run: ${conclusion}`);
    assert.equal(worked(queue, at('push', conclusion)), 'ci-red', 'one look at a time');
  }
  for (const github of [
    at('pull_request', 'failure'),
    at('pull_request', 'failure', 'someone/rulecad'),
    at('push', 'failure', 'someone/rulecad'),
  ]) {
    assert.equal(worked(looks, github), false, 'never for a pull request or a fork, a branch called main included');
    assert.equal(worked(queue, github), 7, 'and it pushes no look out of the queue');
  }
  // It holds a right to write, so it runs main's own script and nothing from the run it looks at
  assert.equal((job.match(/uses: actions\/checkout@/g) || []).length, 1);
  assert.match(job, /ref: main\n/);
  assert.match(job, /persist-credentials: false\n/);
  assert.doesNotMatch(job, /head_sha|head_branch|display_title|npm (ci|install)|secrets\./);
  assert.deepEqual(
    [...job.matchAll(/^ +(?:- )?run: (.+)$/gm)].map((m) => m[1]),
    ['node scripts/ci-red.mjs'],
    'the script decides, and nothing is left to shell',
  );
  assert.doesNotMatch(read('test.yml'), /ci-red\.mjs/, 'no check waits for it');
  // The one job it does not judge is the one that fails without failing the run, by the name GitHub gives it
  const tests = block(read('test.yml'), 'jobs');
  const lenient = [...tests.matchAll(/^ {2}([\w-]+):/gm)]
    .map((m) => m[1])
    .filter((j) => /^ {4}continue-on-error:/m.test(block(tests, j, 2)));
  assert.deepEqual(lenient, [NOT_JUDGED]);
  assert.doesNotMatch(block(tests, NOT_JUDGED, 2), /^ {4}name:/m);
  const page = fs.readFileSync(path.join(DIR, '..', '..', 'CONTRIBUTING.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(page, /`\.github\/workflows\/ci-red\.yml` then opens one issue/);
});

test('Pages is built in one job and deployed in another that needs it, and the deploy is tried twice', () => {
  const jobs = block(read('pages.yml'), 'jobs');
  const build = block(jobs, 'build', 2);
  const deploy = block(jobs, 'deploy', 2);
  assert.ok(build, 'pages.yml has a build job');
  assert.ok(deploy, 'pages.yml has a deploy job');
  assert.match(build, /uses:\s*actions\/upload-pages-artifact@/, 'the build job uploads the site');
  assert.doesNotMatch(deploy, /upload-pages-artifact/, 'the deploy job only deploys');
  assert.match(deploy, /needs:\s*(\[\s*)?build/, 'the deploy job waits for the build');
  const deploys = deploy.match(/uses:\s*actions\/deploy-pages@/g) || [];
  assert.equal(deploys.length, 2, 'a first deploy and a retry');
  assert.match(
    deploy,
    /id:\s*deployment\n\s+continue-on-error:\s*true/,
    'the first deploy may fail without failing the job',
  );
  assert.match(
    deploy,
    /if:\s*steps\.deployment\.outcome\s*==\s*'failure'/,
    'the retry runs only when the first deploy failed',
  );
});

// ---------- the test job in parts, and the slow tests nightly ----------
import { testFiles, shard, quick, slow, options, chosen, MINUTES } from '../scripts/test.mjs';

/** A workflow's `paths:` of one trigger, as a list: in brackets, or one `- path` to a line (comments dropped). */
function pathsOf(name, trigger) {
  const on = block(read(name), trigger, 2);
  const inline = on.match(/^ {4}paths:\s*\[(.*)\]/m);
  const list = inline
    ? inline[1].split(',')
    : block(on, 'paths', 4)
        .split('\n')
        .slice(1)
        .map((l) => l.replace(/^\s*- /, '').replace(/\s+#.*$/, ''));
  return list.map((p) => p.trim()).filter(Boolean);
}

/** Whether a list of paths covers a file, by name or by pattern, as GitHub reads one: `**` any depth, `*` one folder. */
const covers = (paths, file) =>
  paths.some((p) =>
    new RegExp(
      `^${p
        .split(/(\*\*|\*)/)
        .map((x) => (x === '**' ? '.*' : x === '*' ? '[^/]*' : x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
        .join('')}$`,
    ).test(file),
  );

/** These modules and every one they import by a relative path, however deep, each from the repository's folder. */
function importsOf(files) {
  const seen = new Set(files);
  for (const file of seen) {
    const text = fs.readFileSync(path.join(DIR, '..', '..', file), 'utf8');
    for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\1/g))
      seen.add(path.posix.join(path.posix.dirname(file), m[2]));
  }
  return [...seen];
}

test('the docs site and the wiki are published, and the slow tests run, when a script they are made from changes', () => {
  assert.ok(covers(['packages/*/CHANGELOG.md'], 'packages/cad/CHANGELOG.md'));
  assert.ok(!covers(['packages/*'], 'packages/cad/CHANGELOG.md'), '* is one folder');
  assert.ok(covers(['docs/**'], 'docs/src/demos/a.mjs') && !covers(['docs/**'], 'docsx/a.mjs'));
  const uncovered = (paths, files) => files.filter((f) => !covers(paths, f)).sort();

  const site = importsOf(['docs/build.mjs', 'packages/viewer/scripts/build.mjs']);
  // (found through two others: the imports of the imports are followed)
  assert.ok(site.includes('scripts/release.mjs') && site.includes('scripts/started.mjs'), site.join(', '));
  const pages = pathsOf('pages.yml', 'push');
  assert.deepEqual(uncovered(pages, site), [], 'modules the site is built with that pages.yml does not name');
  // What those modules read by name from the repository: path.join(ROOT, 'examples/...')
  const readByName = site.flatMap((f) =>
    [...fs.readFileSync(path.join(DIR, '..', '..', f), 'utf8').matchAll(/path\.join\(ROOT, '([^']+\/[^']+)'/g)].map(
      (m) => m[1],
    ),
  );
  assert.ok(readByName.includes('examples/thin-picro/projects/thin-picro/objects'), readByName.join(', '));
  assert.deepEqual(
    readByName.filter((f) => !covers(pages, f) && !covers(pages, `${f}/x`)),
    [],
    'files the site is built from that pages.yml does not name',
  );
  // (the versions of what is installed: JSCAD, Manifold, esbuild)
  assert.ok(covers(pages, 'package-lock.json'), 'pages.yml names package-lock.json');

  const nightly = pathsOf('slow-tests.yml', 'pull_request');
  const scripts = nightly.filter((p) => /^scripts\/[^*]+\.mjs$/.test(p));
  assert.ok(scripts.includes('scripts/examples-sweep.mjs') && scripts.includes('scripts/test.mjs'), scripts.join(', '));
  assert.deepEqual(uncovered(nightly, importsOf(scripts)), [], 'modules its scripts import that slow-tests.yml lacks');
  // (each script by name: a change to any other would hold four systems for hours)
  assert.ok(!covers(nightly, 'scripts/release.mjs'), 'slow-tests.yml does not name every script');

  const wiki = pathsOf('wiki.yml', 'push');
  assert.deepEqual(uncovered(wiki, importsOf(['scripts/wiki-publish.mjs'])), [], 'modules that wiki.yml does not name');
});

test('the test job runs in parts side by side on each Node, each part a share of the files, within a limit', () => {
  const job = block(block(read('test.yml'), 'jobs'), 'test', 2);
  assert.ok(job, 'test.yml has a test job');
  const shards = job.match(/^ {8}shard:\s*\[([^\]]*)\]/m);
  assert.ok(
    shards,
    "the test job's matrix has a shard dimension (shard: [1, 2, ...]): one job running every file took up to 85 minutes",
  );
  const parts = shards[1].split(',').map((x) => Number(x.trim()));
  assert.ok(parts.length >= 2, `at least two parts: ${shards[1]}`);
  assert.deepEqual(
    parts,
    parts.map((_, i) => i + 1),
    'the parts are numbered 1 to n',
  );
  const run = job.match(/run:\s*npm test -- --shard \$\{\{\s*matrix\.shard\s*\}\}\/(\d+)/);
  assert.ok(run, 'each job runs its part: npm test -- --shard ${{ matrix.shard }}/n');
  assert.equal(
    Number(run[1]),
    parts.length,
    'the n in --shard i/n is the number of parts in the matrix, or some files would run in no part',
  );
  assert.doesNotMatch(job, /github\.event/, 'Linux runs every part on a pull request too');
  assert.equal((job.match(/os: ubuntu-latest/g) || []).length, 2, 'on the oldest and the newest Node');
  // macOS runs in a job of its own, so that the tests check can tell a part GitHub had no runner for from one that
  // failed (scripts/ci-verdict.mjs)
  const mac = block(block(read('test.yml'), 'jobs'), 'test-macos', 2);
  assert.ok(mac, 'test.yml has a test-macos job');
  assert.doesNotMatch(job, /macos|windows/, 'macOS and Windows are not in the Linux matrix as well');
  assert.match(mac, /runs-on:\s*macos-latest/);
  assert.match(
    mac,
    /needs:\s*quick/,
    'it waits for the quick jobs, so a pull request that fails either takes no macOS runner',
  );
  assert.match(mac, /fail-fast:\s*false/);
  // The parts took about 17 to 27 minutes in December 2026, once the catapult's tests were split
  const limit = Number(job.match(/^ {4}timeout-minutes:\s*(\d+)/m)?.[1]);
  assert.ok(
    limit >= 40 && limit <= 60,
    `a part's limit is about twice its time, not the whole suite's nor barely over a part's (${limit} minutes)`,
  );
  assert.equal(Number(mac.match(/^ {4}timeout-minutes:\s*(\d+)/m)?.[1]), limit, "macOS's parts have the same limit");
  // A file's tests run one after another, so no part is shorter than its slowest file: one that grows past about a
  // quarter of the limit (the catapult's single file took 14.7 of 35) leaves a part no room on a slow runner
  const [slowest, minutes] = Object.entries(MINUTES).sort((a, b) => b[1] - a[1])[0];
  assert.ok(
    minutes <= limit / 4,
    `${slowest} takes ${minutes} minutes, over a quarter of a part's limit (${limit}): split it into files that share their fixture through a helper module (CONTRIBUTING.md)`,
  );
});

test('macOS and Windows run the quick files on a pull request, and every file on main or with the label', () => {
  const jobs = block(read('test.yml'), 'jobs');
  const linux = Number(block(jobs, 'test', 2).match(/--shard \$\{\{ matrix\.shard \}\}\/(\d+)/)[1]);
  for (const os of ['windows', 'macos']) {
    const job = block(jobs, `test-${os}`, 2);
    assert.ok(job, `test.yml has a test-${os} job`);
    assert.match(job, new RegExp(`runs-on:\\s*${os}-latest`));
    assert.ok(
      job.includes(`name: test (${os}-latest, 24, \${{ matrix.part.name }})`),
      'named as the Linux parts are, so the tests check finds them',
    );
    assert.match(job, /run: npm test -- \$\{\{ matrix\.part\.files \}\}/);
    // The matrix is one expression over several lines, which YAML joins with spaces: when, what then, what otherwise
    const part = block(job, 'part', 8).replace(/\s*\n\s*/g, ' ');
    const m = part.match(/\$\{\{ fromJSON\((.+?) && '(\[[^']*\])' \|\| '(\[[^']*\])'\) \}\}$/);
    assert.ok(m, `${os}: the matrix is chosen between two lists of parts: ${part}`);
    assert.equal(
      m[1],
      "github.event_name == 'pull_request' && !contains(github.event.pull_request.labels.*.name, 'every platform')",
      `${os}: the short list is for a pull request without the label`,
    );
    const short = JSON.parse(m[2]),
      full = JSON.parse(m[3]);
    assert.deepEqual(
      short.map((p) => p.files),
      ['--quick'],
      `${os}: one job on a pull request`,
    );
    assert.deepEqual(
      full.map((p) => p.files),
      Array.from({ length: linux }, (_, i) => `--shard ${i + 1}/${linux}`),
      `${os}: the same parts as Linux on main, or some files would never run there`,
    );
    for (const list of [short, full]) {
      assert.equal(new Set(list.map((p) => p.name)).size, list.length, 'each part has a name of its own');
      for (const p of list) options(p.files.split(' ')); // (throws on what the test script does not take)
      assert.equal(list.filter((p) => p.types).length, 1, `${os}: the types are checked once`);
    }
    assert.match(job, /- if: matrix\.part\.types\n\s+run: npm run types/);
  }
  // The quick files are most of them, so a pull request still meets most of what differs there
  const files = testFiles();
  assert.ok(quick(files).length > files.length / 2, `${quick(files).length} of ${files.length} files are quick`);
  // CONTRIBUTING.md says what that loses, the label, and that a merge needs a pass on the current main
  const page = fs.readFileSync(path.join(DIR, '..', '..', 'CONTRIBUTING.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(page, /macOS and Windows on a pull request\.\*\* A pull request runs only the quick files there/);
  assert.match(page, /label the pull request `every platform`/);
  assert.match(page, /`tests` check has passed on top of the current `main`/);
  assert.match(page, /Require branches to be up to date before merging/);
});

/** The quick job of test.yml, and the halves its matrix lists (as the matrix writes them: 1, 2). */
function quickJob() {
  const q = block(block(read('test.yml'), 'jobs'), 'quick', 2);
  assert.ok(q, 'test.yml has a quick job');
  const m = q.match(/^ {8}half:\s*\[([^\]]*)\]/m);
  assert.ok(m, "the quick job's matrix lists its halves (half: [1, 2]): as one job it had grown to six to ten minutes");
  return { q, halves: m[1].split(',').map((x) => Number(x.trim())) };
}

test('two quick jobs give a first verdict side by side, each quick file in one of them', () => {
  const { q, halves } = quickJob();
  assert.deepEqual(halves, [1, 2], 'two halves, numbered 1 and 2');
  const run = q.match(
    /^ {6}- run: npm test -- (--quick --shard \$\{\{ matrix\.half \}\}\/(\d+)(?: --file-minutes \S+)?)$/m,
  );
  assert.ok(run, 'each job runs its half of the quick files: npm test -- --quick --shard ${{ matrix.half }}/2');
  assert.equal(
    Number(run[2]),
    halves.length,
    'the n in --shard i/n is the number of halves in the matrix, or some quick files would run in neither',
  );
  assert.equal(
    (q.match(/npm test --/g) || []).length,
    1,
    'one step runs the tests, so a quick file runs in one half only',
  );
  assert.match(q, /^ {4}name: quick \(half \$\{\{ matrix\.half \}\} of 2\)$/m, 'named as the tests check counts them');
  assert.match(q, /fail-fast:\s*false/, 'a fault in one half does not stop the other');
  assert.doesNotMatch(q, /^\s*(exclude|include|max-parallel):/m, 'both halves run, and side by side');
  assert.doesNotMatch(q, /^ {4}if:|continue-on-error/m, 'neither half is skipped, and neither may fail unseen');
  // What the test script gives each half, as the workflow asks for it: every quick file once, none of the slower ones
  const files = testFiles(),
    all = quick(files);
  const given = halves.map((i) =>
    chosen(files, options(run[1].replace('${{ matrix.half }}', String(i)).split(' '), {})),
  );
  assert.deepEqual(given.flat().sort(), all, 'the two halves together hold every quick file, none twice');
  for (const f of given.flat()) assert.ok(!(f in MINUTES), `${f} is in the table of slower files`);
  // Of about equal time: the table counts every quick file alike, so the halves differ by one file at most
  assert.ok(Math.abs(given[0].length - given[1].length) <= 1, `${given[0].length} and ${given[1].length} files`);
  // The format check, the lint and the finding codes run once for the run, in a half that exists
  for (const step of [
    /^ {6}- if: matrix\.half == (\d+)\n {8}run: npm run format:check$/m,
    /^ {6}- if: matrix\.half == (\d+)\n {8}run: npm run lint$/m,
    /^ {6}- name: every cad finding code has a test of its fault \(scripts\/check-codes\.mjs\)\n {8}if: matrix\.half == (\d+)\n {8}run: \|\n(?: {10}.*\n)* {10}node scripts\/check-codes\.mjs /m,
  ]) {
    const m = q.match(step);
    assert.ok(m, `the quick job has the step ${step}`);
    assert.ok(halves.includes(Number(m[1])), `half ${m[1]} is one of the halves`);
  }
  // Twelve minutes for a half. As one job the quick files took 5 to 10 minutes (318 to 581 seconds over the 28 jobs
  // that passed, 2026-12-25 and 26), up to 537 seconds of that in the tests: so a half takes about 3 to 5 (160 to 313
  // seconds: half the tests, and the other steps), and the first two runs took 183 to 321 seconds. No less than ten,
  // about twice a half's time on a slow runner, so that a slow runner does not stop a run that is passing; no more than
  // fifteen, so that a hung test costs little.
  // (With no limit of its own a job has GitHub's, six hours.)
  const quickLimit = Number(q.match(/^ {4}timeout-minutes:\s*(\d+)/m)?.[1]);
  const quickHas = Number.isNaN(quickLimit)
    ? 'it has no timeout-minutes of its own, which leaves it six hours'
    : `its timeout-minutes is ${quickLimit}`;
  assert.ok(
    quickLimit >= 10 && quickLimit <= 15,
    `each quick job is held to between 10 and 15 minutes, about twice its time on a slow runner, and ${quickHas}: its files are half of those under 18 seconds`,
  );
  // A quick file that hangs is stopped by the test script, which names it, before the job's limit, which names none:
  // so a file has at most half the job's time (the tests start within the first minute, and the last file about five
  // minutes in). At least two minutes: no quick file should take more than half a minute.
  const { fileMinutes } = options(run[1].replace('${{ matrix.half }}', '1').split(' '), {});
  assert.ok(
    fileMinutes !== null && fileMinutes >= 2 && fileMinutes <= quickLimit / 2,
    `each quick job gives a file its own time limit (--file-minutes), from 2 minutes to half the job's ${quickLimit}, or a file that hangs is not named: it has ${fileMinutes ?? 'none'}`,
  );
});

test('one check stands for every part, and a quick half that failed, was stopped or is missing fails it', () => {
  const jobs = block(read('test.yml'), 'jobs');
  const all = block(jobs, 'tests', 2);
  assert.ok(all, 'test.yml has a tests job that stands for them all');
  assert.match(all, /needs:\s*\[\s*quick,\s*test,\s*test-windows,\s*test-macos,\s*change-notes,\s*lockfile\s*\]/);
  assert.match(
    all,
    /if:\s*\$\{\{\s*!cancelled\(\)\s*\}\}/,
    'it runs, and fails, when a part failed (a plain needs would skip it, and a skipped check counts as passed)',
  );
  // The verdict: every part passed, or a macOS part had no runner (said plainly); a part that ran and failed fails it.
  // test/ci-verdict.test.mjs holds both rules against jobs as GitHub's API lists them.
  assert.match(all, /actions:\s*read/, "it may read the run's jobs, to see which macOS parts had a runner");
  assert.match(
    all,
    /attempts\/\$GITHUB_RUN_ATTEMPT\/jobs/,
    "the jobs of this attempt (a re-run's list keeps those it kept)",
  );
  assert.match(all, /node scripts\/ci-verdict\.mjs --prefix 'test \(' /);
  assert.match(all, /--need "the quick jobs=\$QUICK"/);
  assert.match(all, /QUICK:\s*\$\{\{\s*needs\.quick\.result\s*\}\}/);
  assert.match(all, /--need "[^"=]*=\$LINUX"/);
  assert.match(all, /LINUX:\s*\$\{\{\s*needs\.test\.result\s*\}\}/);
  assert.match(all, /--need "[^"=]*=\$WINDOWS"/);
  assert.match(all, /WINDOWS:\s*\$\{\{\s*needs\.test-windows\.result\s*\}\}/);
  assert.match(all, /--macos "\$MACOS"/);
  assert.match(all, /MACOS:\s*\$\{\{\s*needs\.test-macos\.result\s*\}\}/);
  // the change-note check (scripts/notes-check.mjs) fails the one check too
  assert.match(all, /--need "change notes=\$NOTES"/);
  assert.match(all, /NOTES:\s*\$\{\{\s*needs\.change-notes\.result\s*\}\}/);
  // and so does the lockfile check (scripts/lockfile-check.mjs), on a pull request's own files
  assert.match(all, /--need "the lockfile=\$LOCKFILE"/);
  assert.match(all, /LOCKFILE:\s*\$\{\{\s*needs\.lockfile\.result\s*\}\}/);
  assert.doesNotMatch(all, /continue-on-error/, 'the verdict fails the check when it fails');

  // The verdict's own command, as the workflow writes it, run on a pull request's jobs as GitHub's API lists them: the
  // names are those the workflow gives its jobs. Each $NAME is the result GitHub gives for the jobs it needs.
  const { q, halves } = quickJob();
  const line = all.match(/^ {10}(node scripts\/ci-verdict\.mjs .*) < jobs\.jsonl$/m)?.[1];
  assert.ok(line, 'the tests job runs scripts/ci-verdict.mjs on the list of jobs');
  const job = (name, conclusion = 'success') => ({
    name,
    conclusion,
    labels: [/macos/.test(name) ? 'macos-latest' : 'ubuntu-latest'],
    runner_id: 7,
    runner_name: 'GitHub Actions 7',
    steps: [{ name: 'Set up job', conclusion: 'success' }],
  });
  // (each half named as the workflow names it: quick (half 1 of 2), quick (half 2 of 2))
  const quickName = (i) => q.match(/^ {4}name: (.+)$/m)[1].replace('${{ matrix.half }}', String(i));
  const others = [
    ...[1, 2, 3].flatMap((p) => ['22.13.0', '24'].map((n) => job(`test (ubuntu-latest, ${n}, part ${p} of 3)`))),
    job('test (windows-latest, 24, the quick files)'),
    job('test (macos-latest, 24, the quick files)'),
    job('change-notes'),
    job('lockfile'),
    job('browser'),
  ];
  const verdict = (list, results = {}) => {
    const env = {
      QUICK: 'success',
      LINUX: 'success',
      WINDOWS: 'success',
      MACOS: 'success',
      NOTES: 'success',
      LOCKFILE: 'success',
      ...results,
    };
    const args = [...line.matchAll(/'([^']*)'|"([^"]*)"|(\S+)/g)]
      .slice(2) // (node, and the script's path)
      .map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\$([A-Z]+)/g, (_, name) => env[name]));
    const r = spawnSync(process.execPath, [path.join(DIR, '..', '..', 'scripts', 'ci-verdict.mjs'), ...args], {
      input: list.map((j) => JSON.stringify(j)).join('\n') + '\n',
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: undefined },
    });
    return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
  };
  const passed = verdict([...halves.map((i) => job(quickName(i))), ...others]);
  assert.equal(passed.status, 0, passed.out);
  for (const i of halves) assert.match(passed.out, new RegExp(`^quick \\(half ${i} of 2\\): success$`, 'm'));
  const whole = [...halves.map((i) => job(quickName(i))), ...others];
  for (const name of ['NOTES', 'LOCKFILE'])
    for (const result of ['failure', 'skipped'])
      assert.equal(verdict(whole, { [name]: result }).status, 1, `${name} ${result} fails the check`);
  // A half that failed, was stopped at its limit, or was skipped: GitHub's one word for the two is then not "success",
  // and the half's own record says the same. Either alone fails the check.
  for (const [conclusion, result] of [
    ['failure', 'failure'],
    ['cancelled', 'cancelled'],
    ['skipped', 'skipped'],
  ]) {
    const list = [job(quickName(1)), job(quickName(2), conclusion), ...others];
    assert.equal(verdict(list, { QUICK: result }).status, 1, `half 2 ${conclusion}, and needs says ${result}`);
    const byRecord = verdict(list);
    assert.equal(byRecord.status, 1, `half 2 ${conclusion}, though needs said success\n${byRecord.out}`);
    assert.equal(verdict([job(quickName(1)), job(quickName(2)), ...others], { QUICK: result }).status, 1);
  }
  // A half that is not in the run at all, though everything that ran passed
  for (const i of halves) {
    const missing = verdict([job(quickName(i)), ...others]);
    assert.equal(missing.status, 1, `only half ${i} in the run\n${missing.out}`);
    assert.match(missing.out, /jobs whose names start with "quick \(": 1 in this run, and there must be 2/);
  }
  assert.equal(verdict(others).status, 1, 'no quick job in the run');
  // and the count the verdict asks for is the number of halves the quick job lists
  assert.ok(line.includes(` --count 'quick (=${halves.length}' `), line);
});

test('the nightly slow tests say so when GitHub had no macOS runner, and fail when a job failed', () => {
  const jobs = block(read('slow-tests.yml'), 'jobs');
  const sum = block(jobs, 'summary', 2);
  assert.ok(sum, 'slow-tests.yml has a summary job');
  assert.match(sum, /needs:\s*slow/);
  assert.match(sum, /if:\s*\$\{\{\s*!cancelled\(\)\s*\}\}/);
  assert.match(sum, /actions:\s*read/);
  assert.match(sum, /node scripts\/ci-verdict\.mjs --prefix 'slow tests \('/);
  assert.match(block(jobs, 'slow', 2), /name:\s*slow tests \(/, "the slow jobs' names start as the summary looks for");
});

test('the slowest tests run nightly, on every platform, and on release pull requests', () => {
  const yml = read('slow-tests.yml'),
    on = block(yml, 'on');
  assert.ok(on, 'slow-tests.yml has an "on:" block');
  assert.match(block(on, 'schedule', 2) || '', /cron:/, 'a nightly schedule');
  const pr = block(on, 'pull_request', 2) || '';
  assert.match(
    pr,
    /packages\/\*\/CHANGELOG\.md/,
    'a release pull request (the one kind that writes CHANGELOGs) runs them',
  );
  const job = block(block(yml, 'jobs'), 'slow', 2);
  assert.ok(job, 'slow-tests.yml has a slow job');
  assert.match(job, /run:\s*npm test -- --slow/);
  assert.match(job, /ubuntu-latest[\s\S]*macos-latest[\s\S]*windows-latest/);
});

test("the parts hold every test file once, the slowest spread apart, and the slow tests' files are found", () => {
  const files = testFiles();
  assert.ok(
    files.length > 40 &&
      files.includes('packages/flexures/test.mjs') &&
      files.includes('packages/cad/test/fasten.test.mjs') &&
      files.includes('test/workflows.test.mjs'),
    files.join(' '),
  );
  for (const n of [1, 2, 3, 4]) {
    const parts = Array.from({ length: n }, (_, i) => shard(files, i + 1, n));
    assert.deepEqual(parts.flat().sort(), files, `${n} parts: every file in one of them, none twice`);
  }
  // The three slowest files each go to a part of their own
  const top = Object.entries(MINUTES)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([f]) => f);
  assert.equal(
    new Set(top.map((f) => [1, 2, 3].find((i) => shard(files, i, 3).includes(f)))).size,
    3,
    `${top.join(', ')} in three parts`,
  );
  // The catapult's tests, about 20 minutes run one after another in one file, are in two files, which went to two parts
  // while they took that long (9 and 10.8 minutes, 2026-12-06). They take under ten minutes together since (5.5 and
  // 4.1, 2026-12-24), so one part may hold both, side by side; grown slow again, they part
  const catapult = ['lamina-catapult.test.mjs', 'lamina-catapult-broken.test.mjs'].map(
    (n) => `packages/flexures/test/${n}`,
  );
  const partsOf = (minutes) =>
    new Set(catapult.map((f) => [1, 2, 3].find((i) => shard(files, i, 3, minutes).includes(f)))).size;
  assert.equal(
    partsOf({ ...MINUTES, [catapult[0]]: 9, [catapult[1]]: 10.8 }),
    2,
    `${catapult.join(' and ')} in two parts when they take 20 minutes`,
  );
  if (MINUTES[catapult[0]] + MINUTES[catapult[1]] > 10)
    assert.equal(partsOf(MINUTES), 2, `${catapult.join(' and ')} in two parts, as they take over ten minutes`);
  for (const f of catapult) assert.ok(MINUTES[f] > 1, `${f} needs its time in MINUTES, or the quick job runs it`);
  // A file the table doesn't name still runs somewhere
  assert.deepEqual([1, 2].flatMap((i) => shard(['b.test.mjs', 'a.test.mjs', 'c.test.mjs'], i, 2, {})).sort(), [
    'a.test.mjs',
    'b.test.mjs',
    'c.test.mjs',
  ]);
  for (const f of Object.keys(MINUTES))
    assert.ok(files.includes(f), `scripts/test.mjs times ${f}, which is not a test file now: take it out of MINUTES`);
  const q = quick(files);
  assert.ok(
    q.includes('test/workflows.test.mjs') &&
      !q.includes('packages/flexures/test.mjs') &&
      !q.includes('packages/cad/test/frame-sizing.test.mjs'),
    'the quick files leave the slow ones out',
  );
  assert.deepEqual(
    slow(files),
    [
      'packages/cad/test/assembly-memory.test.mjs',
      'packages/cad/test/bench-leg-crawl.test.mjs',
      'packages/cad/test/bench-leg-quadruped.test.mjs',
      'packages/cad/test/coupons.test.mjs',
      'packages/cad/test/docs-guides.test.mjs',
      'packages/cad/test/examples.test.mjs',
      'packages/cad/test/shipped-results.test.mjs',
      'packages/cad/test/sourced-figures.test.mjs',
      'packages/create-rulecad/test.mjs',
      'packages/create-rulecad/test/arm-sizes.test.mjs',
      'packages/flexures/test/readme.test.mjs',
      'packages/topopt/test/readme.test.mjs',
      'test/examples-standalone.test.mjs',
      'test/examples-sweep.test.mjs',
    ],
    'the files that hold tests marked SLOW',
  );
});

test('the test runner reads --shard i/n, --quick and --slow, and passes the rest to node --test', () => {
  assert.deepEqual(options(['--shard', '2/3'], {}), {
    shard: [2, 3],
    quick: false,
    slow: false,
    fileMinutes: null,
    root: null,
    files: [],
    rest: [],
  });
  assert.deepEqual(options(['--shard=1/4', '--test-name-pattern=a yoke'], {}), {
    shard: [1, 4],
    quick: false,
    slow: false,
    fileMinutes: null,
    root: null,
    files: [],
    rest: ['--test-name-pattern=a yoke'],
  });
  assert.equal(options(['--quick']).quick, true);
  assert.equal(options(['--slow']).slow, true);
  // --quick with --shard: a part of the quick files, as CI's two quick jobs run them
  const half = options(['--quick', '--shard', '2/2'], {});
  assert.deepEqual([half.quick, half.shard], [true, [2, 2]]);
  const some = ['a.test.mjs', 'b.test.mjs', 'c.test.mjs', 'packages/flexures/test.mjs'];
  assert.ok(some[3] in MINUTES, `${some[3]} is in the table of slower files`);
  assert.deepEqual(
    [1, 2].map((i) => chosen(some, { ...half, shard: [i, 2] })),
    [['a.test.mjs', 'c.test.mjs'], ['b.test.mjs']],
    'the quick files only, each in one part',
  );
  assert.deepEqual(chosen(some, options(['--shard', '1/2'], {})), [some[3]], '--shard alone shares out every file');
  assert.throws(() => options(['--slow', '--shard', '1/2']), /give one of them/);
  assert.throws(() => options(['--shard', '1/2', '--quick', '--slow']), /give one of them/);
  assert.throws(() => options(['--shard', '3']), /--shard is a part and how many parts, as 2\/3 \(got "3"\)/);
  assert.throws(() => options(['--shard']), /got nothing/);
  assert.throws(() => options(['--quick', '--slow']), /give one of them/);
  assert.throws(() => shard(['a'], 4, 3), /--shard is a part and how many parts, as 2\/3 \(got 4\/3\)/);
});

test('the dimension table: its own tests run by name, a run that does not finish warns, and every object is built nightly', () => {
  const t = read('test.yml');
  const guards = block(t, 'dimension-guards', 2);
  const ROOT = path.join(DIR, '..', '..');
  // (and the fixings inventory's: the count, and each way of typing a screw's size seeded)
  for (const f of fs
    .readdirSync(path.join(ROOT, 'test'))
    .filter((x) => /^(?:dimension-diff|fixings-inventory).*\.test\.mjs$/.test(x)))
    assert.ok(guards.includes(`test/${f}`), `the dimension-guards job runs test/${f}`);
  const job = block(t, 'dimensions', 2);
  assert.match(job, /id: diff/);
  assert.match(job, /--out "\$RUNNER_TEMP\/dimensions\.md" --status "\$RUNNER_TEMP\/dimensions\.json"/);
  assert.match(job, /if: \$\{\{ !cancelled\(\) && steps\.diff\.outcome != 'success' \}\}/, 'a step reads the outcome');
  assert.match(job, /::warning title=Dimension diff not finished::/);
  assert.match(job, /--skip examples\/bench\/launcher\/ --skip examples\/bench\/showcase\//);
  const nightly = read('dimensions.yml');
  assert.match(nightly, /schedule:/);
  assert.doesNotMatch(nightly, /--skip/, 'the nightly run leaves nothing out');
  assert.match(nightly, /::warning title=Dimension diff not finished::/);
});
