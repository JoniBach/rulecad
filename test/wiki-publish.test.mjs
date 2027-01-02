// The wiki's pages are kept in wiki/ and copied to the wiki by a workflow (.github/workflows/wiki.yml), which runs
// scripts/wiki-publish.mjs. First the workflow's own guards, read from the YAML as text: it runs for main only and
// never for a pull request, asks for the one right it needs, pins its actions, has a time limit, and hands git the
// token through the environment alone. Then the script, run for real against a small git repository standing in for
// the wiki: pages are added and updated, a page made by hand on the wiki is left alone and named, a second run makes
// no commit, anything that is not a plain .md file is refused, and a push the wiki refuses is tried once more on top
// of the wiki's new head, never forced.
// The file runs on Linux, macOS and Windows. Where a machine cannot make what a case needs (Windows takes no quote,
// colon, star or line break in a file's name, and it and macOS keep one file for two names that differ only in
// case), that one case is left out there and the run says so; every other case runs everywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { errorLine, options, pagesOf, quoted, shown } from '../scripts/wiki-publish.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'wiki-publish.mjs');
const DIR = path.join(ROOT, '.github', 'workflows');
const read = (name) => fs.readFileSync(path.join(DIR, name), 'utf8').replace(/\r\n/g, '\n');
const yml = read('wiki.yml');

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
    out.push(l.replace(/\s+#.*$/, ''));
  }
  return out.join('\n');
}
/** The keys one level under a block's first line. */
const keys = (text, indent) =>
  text
    .split('\n')
    .slice(1)
    .filter((l) => l.length - l.trimStart().length === indent)
    .map((l) => l.trim().replace(/:.*$/, ''));
/** The file without its comments: what GitHub acts on. */
const acted = yml
  .split('\n')
  .filter((l) => !l.trim().startsWith('#'))
  .join('\n');

// ---------- the workflow ----------

test('the wiki is published on a push to main that changes its pages, and by hand: never for a pull request', () => {
  const on = block(yml, 'on');
  assert.ok(on, 'wiki.yml has an "on:" block');
  assert.deepEqual(
    keys(on, 2).sort(),
    ['push', 'workflow_dispatch'],
    'only a push and a start by hand: a pull request (pull_request, pull_request_target, workflow_run) must never ' +
      'write the wiki, as its pages are not reviewed yet and a fork could send them',
  );
  const push = block(on, 'push', 2);
  assert.deepEqual(keys(push, 4).sort(), ['branches', 'paths'], 'the push is narrowed by branch and by path');
  assert.match(push, /^ {4}branches:\s*\[\s*main\s*\]$/m, 'pushes to main only');
  const paths = push
    .match(/^ {4}paths:\s*\[(.*)\]$/m)?.[1]
    .split(',')
    .map((p) => p.trim());
  assert.deepEqual(
    paths?.sort(),
    ['.github/workflows/wiki.yml', 'scripts/started.mjs', 'scripts/wiki-publish.mjs', 'wiki/**'],
    'it runs when the pages, the script (with the module it imports) or the workflow change, and for nothing else',
  );
  for (const p of paths.filter((x) => !x.includes('*'))) assert.ok(fs.existsSync(path.join(ROOT, p)), `${p} is there`);
  // The job itself is skipped anywhere but on main of this repository: a fork's own main, or a run started by hand
  // on a branch, publishes nothing.
  const job = block(block(yml, 'jobs'), 'publish', 2);
  assert.match(
    job,
    /^ {4}if:\s*github\.repository == 'JoniBach\/rulecad' && github\.ref == 'refs\/heads\/main'$/m,
    'the job runs only on main of this repository',
  );
});

test('the workflow asks for contents: write and nothing else, in one job with a time limit, one run at a time', () => {
  assert.equal((acted.match(/permissions:/g) || []).length, 1, 'one permissions block, for the whole workflow');
  assert.equal(
    block(yml, 'permissions'),
    'permissions:\n  contents: write',
    'contents: write is the right the wiki is written with; anything more is a right a fault could use',
  );
  const jobs = block(yml, 'jobs');
  assert.deepEqual(keys(jobs, 2), ['publish'], 'one job');
  const job = block(jobs, 'publish', 2);
  assert.match(job, /^ {4}runs-on:\s*ubuntu-latest$/m);
  const limit = Number(job.match(/^ {4}timeout-minutes:\s*(\d+)$/m)?.[1]);
  assert.ok(
    limit > 0 && limit <= 15,
    `the job has a time limit of a few minutes (${limit}): without one it has six hours`,
  );
  // Two publishes never run at once, and one that has started is never stopped by a newer one. (GitHub cancels one
  // that is still waiting when another arrives: the later run publishes main as it is then.)
  assert.match(yml, /^concurrency:\s*wiki$/m, 'runs share one queue');
  assert.doesNotMatch(acted, /cancel-in-progress:\s*true/, 'a publish is never stopped halfway by a newer one');
  assert.match(yml, /^#/, 'the file opens with a comment on what it does and why');
});

test('the actions are pinned to a commit, the checkout as every other workflow pins it, and it keeps no credentials', () => {
  const uses = acted.split('\n').filter((l) => /^\s*-?\s*uses:/.test(l));
  assert.ok(uses.length >= 1, 'it checks the repository out');
  for (const line of uses)
    assert.match(line, /uses:\s*[\w.-]+\/[\w./-]+@[0-9a-f]{40}\s+#\s*v\d+\.\d+\.\d+\s*$/, line.trim());
  const pin = (text, action) =>
    new Set(
      [...text.matchAll(/uses:\s*(actions\/[\w-]+@[0-9a-f]{40}\s+#\s*v[\d.]+)/g)]
        .map((m) => m[1])
        .filter((p) => p.startsWith(`${action}@`)),
    );
  const others = fs
    .readdirSync(DIR)
    .filter((f) => /\.ya?ml$/.test(f) && f !== 'wiki.yml')
    .map(read)
    .join('\n');
  for (const action of ['actions/checkout', 'actions/setup-node']) {
    assert.equal(pin(yml, action).size, 1, `wiki.yml uses ${action} once`);
    for (const p of pin(yml, action)) assert.ok(pin(others, action).has(p), `the other workflows pin it so too: ${p}`);
  }
  const checkout = yml.slice(yml.indexOf('uses: actions/checkout@'), yml.indexOf('uses: actions/setup-node@'));
  assert.match(checkout, /^ {10}persist-credentials:\s*false$/m, 'the checkout leaves no token in its git settings');
  assert.match(
    checkout,
    /^ {10}ref:\s*main$/m,
    'each run publishes main as it is now, so an old run never puts old pages back',
  );
});

test('git gets the token through the environment alone, and no shell line holds a value from the event', () => {
  // The one expression in the file is the token, given to one step's environment
  assert.deepEqual(
    acted.match(/\$\{\{.*?\}\}/g),
    ['${{ github.token }}'],
    'no other expression: a branch name or a commit message written into a shell line would be run as code',
  );
  assert.match(acted, /^ {10}WIKI_TOKEN:\s*\$\{\{ github\.token \}\}$/m, 'in the environment of the step that pushes');
  const job = block(block(yml, 'jobs'), 'publish', 2);
  const run = job.slice(job.indexOf('        run: |'));
  assert.doesNotMatch(run, /\$\{\{/, 'the shell lines hold no expression at all');
  assert.doesNotMatch(
    run,
    /WIKI_TOKEN|set -x|--verbose|GIT_TRACE|GIT_CURL_VERBOSE/,
    'the token is never named or traced in a shell line',
  );
  assert.doesNotMatch(acted, /https?:\/\/[^\s/"']*@/, 'no address carries a name and password');
  assert.doesNotMatch(
    acted,
    /extraheader|set-url|\.git-credentials|credential\.helper.*store/i,
    'nor is it kept in a file',
  );
  assert.match(run, /git clone --quiet "https:\/\/github\.com\/\$GITHUB_REPOSITORY\.wiki\.git" "\$RUNNER_TEMP\/wiki"/);
  assert.match(
    run,
    /node scripts\/wiki-publish\.mjs --from wiki --to "\$RUNNER_TEMP\/wiki" --commit "\$commit" --push$/m,
    'the script copies wiki/ into the clone and pushes',
  );
  assert.match(run, /^\s*commit="\$\(git rev-parse HEAD\)"$/m, "the commit named is the checkout's own head");
});

test('the job does its three steps and nothing else, a failure is never hidden, and nothing traces what git sends', () => {
  // Whole lists, not a search for known faults: a step, a setting or a shell line added here can read the token or
  // turn a failed publish green, so it is added to this test too, where a reader sees it.
  assert.deepEqual(keys(`\n${acted.trimEnd()}`, 0), ['name', 'on', 'permissions', 'concurrency', 'jobs']);
  const job = block(block(yml, 'jobs'), 'publish', 2);
  assert.deepEqual(
    keys(job, 4),
    ['name', 'if', 'runs-on', 'timeout-minutes', 'steps'],
    'no other setting on the job (continue-on-error would hide a failed publish, env would give every step the token)',
  );
  const steps = job
    .slice(job.indexOf('\n    steps:'))
    .split(/\n {6}- /)
    .slice(1);
  assert.deepEqual(
    steps.map((s) => s.split('\n')[0].replace(/@.*$/, '')),
    ['uses: actions/checkout', 'uses: actions/setup-node', 'name: Copy wiki/ to the wiki'],
    'three steps',
  );
  const copy = steps[2];
  assert.deepEqual(keys(copy, 8), ['env', 'run'], 'the last step has its environment and its shell lines alone');
  assert.deepEqual(
    keys(copy, 10).filter((k) => /^[A-Z0-9_]+$/.test(k)),
    [
      'WIKI_TOKEN',
      'GIT_TERMINAL_PROMPT',
      'GIT_CONFIG_NOSYSTEM',
      'GIT_CONFIG_GLOBAL',
      'GIT_CONFIG_COUNT',
      'GIT_CONFIG_KEY_0',
      'GIT_CONFIG_VALUE_0',
      'GIT_AUTHOR_NAME',
      'GIT_AUTHOR_EMAIL',
      'GIT_COMMITTER_NAME',
      'GIT_COMMITTER_EMAIL',
    ],
    'its environment (GIT_TRACE_CURL and its like would write the token to the log)',
  );
  assert.deepEqual(
    copy
      .slice(copy.indexOf('\n        run: |'))
      .split('\n')
      .slice(2)
      .map((l) => l.trim())
      .filter(Boolean),
    [
      'commit="$(git rev-parse HEAD)"',
      'git clone --quiet "https://github.com/$GITHUB_REPOSITORY.wiki.git" "$RUNNER_TEMP/wiki"',
      'node scripts/wiki-publish.mjs --from wiki --to "$RUNNER_TEMP/wiki" --commit "$commit" --push',
    ],
    'its three shell lines',
  );
});

test("the workflow's credential helper gives git the token from the environment, for github.com and nowhere else", () => {
  const key = acted.match(/^ {10}GIT_CONFIG_KEY_0:\s*(\S+)$/m)?.[1];
  const value = acted.match(/^ {10}GIT_CONFIG_VALUE_0:\s*'(.*)'$/m)?.[1].replace(/''/g, "'");
  assert.equal(key, 'credential.https://github.com.helper', 'the helper answers for github.com only');
  assert.ok(value, 'wiki.yml gives the helper as GIT_CONFIG_VALUE_0');
  assert.match(acted, /^ {10}GIT_CONFIG_COUNT:\s*1$/m);
  assert.match(acted, /^ {10}GIT_CONFIG_NOSYSTEM:\s*1$/m, "none of the runner's own git settings are read");
  assert.match(acted, /^ {10}GIT_CONFIG_GLOBAL:\s*\/dev\/null$/m);
  assert.match(acted, /^ {10}GIT_TERMINAL_PROMPT:\s*0$/m, 'git never waits for someone to type a password');
  // git itself, asked as a push asks: what name and password for this address?
  const s = sandbox();
  try {
    const env = {
      ...s.env,
      WIKI_TOKEN: 'not-a-real-token',
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: key,
      GIT_CONFIG_VALUE_0: value,
    };
    const ask = (host) =>
      spawnSync('git', ['credential', 'fill'], {
        input: `protocol=https\nhost=${host}\n\n`,
        encoding: 'utf8',
        env,
        cwd: s.top,
        timeout: 60_000,
      });
    const github = ask('github.com');
    assert.equal(github.status, 0, github.stderr);
    assert.match(github.stdout, /^username=x-access-token$/m);
    assert.match(github.stdout, /^password=not-a-real-token$/m, 'the password is the token in the environment');
    const other = ask('example.org');
    assert.notEqual(other.status, 0, 'another server is not answered');
    assert.doesNotMatch(other.stdout + other.stderr, /not-a-real-token/, 'and never sees the token');
  } finally {
    s.done();
  }
});

test('nothing forces a push: neither the workflow nor the script', () => {
  const script = fs.readFileSync(SCRIPT, 'utf8');
  for (const [name, text] of [
    ['wiki.yml', acted],
    ['scripts/wiki-publish.mjs', script.replace(/^\s*\/\/.*$/gm, '')],
  ]) {
    assert.doesNotMatch(
      text,
      /--force|force-with-lease|['"\s]-f['"\s]|['"`\s]\+(refs|HEAD|\$)/,
      `${name} has no forced push`,
    );
    assert.doesNotMatch(
      text,
      /\b(rmSync|unlinkSync|rmdirSync)\b|['"\s](rm|clean)['"\s]/,
      `${name} removes no file of the wiki's`,
    );
  }
});

// ---------- the script, run against a stand-in for the wiki ----------

const MAIN = 'a'.repeat(40);
const NEXT = 'b'.repeat(40);

/**
 * A temporary folder and an environment for git that reads none of this machine's own settings (a signing key, a
 * hook, a line-end rule), with a name to commit under.
 */
function sandbox() {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-wiki-'));
  const settings = path.join(top, 'gitconfig');
  // (no line-end rule either, as on the Linux runner the workflow uses: the pages are copied byte for byte)
  fs.writeFileSync(settings, '[core]\n\tautocrlf = false\n');
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: settings,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
  // (and nothing that would point git at another repository, or ask someone for a password)
  for (const name of [
    'GITHUB_ACTIONS',
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_CONFIG_COUNT',
    'GIT_ASKPASS',
    'SSH_ASKPASS',
  ])
    delete env[name];
  const git = (cwd, ...a) =>
    execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).trim();
  const put = (dir, files) => {
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), text);
    }
    return dir;
  };
  return { top, env, git, put, done: () => fs.rmSync(top, { recursive: true, force: true }) };
}

/**
 * A stand-in for the wiki: a bare repository (as GitHub holds it) with the given pages on master, a checkout of it,
 * and the folder the pages are kept in. `publish` runs the script as the workflow does.
 * @param {Record<string, string | Buffer>} onWiki the wiki's pages before any publish
 * @param {Record<string, string | Buffer>} inFolder the pages kept in the folder
 */
function standIn(onWiki, inFolder) {
  const s = sandbox();
  const origin = path.join(s.top, 'origin.git');
  s.git(s.top, 'init', '--quiet', '--bare', '--initial-branch=master', origin);
  const clone = (name) => {
    const dir = path.join(s.top, name);
    s.git(s.top, 'clone', '--quiet', origin, dir);
    return dir;
  };
  // (someone writes the wiki's first pages, as GitHub's own editor does: a commit on master)
  const seed = path.join(s.top, 'seed');
  s.git(s.top, 'init', '--quiet', '--initial-branch=master', seed);
  s.put(seed, onWiki);
  s.git(seed, 'add', '--all');
  s.git(seed, 'commit', '--quiet', '-m', 'the wiki as it was');
  s.git(seed, 'push', '--quiet', origin, 'master');
  const folder = s.put(path.join(s.top, 'wiki'), inFolder);
  const checkout = clone('checkout');
  const publish = (...args) => {
    const all = args.includes('--commit') ? args : ['--commit', MAIN, ...args];
    return spawnSync(process.execPath, [SCRIPT, '--from', folder, '--to', checkout, ...all], {
      encoding: 'utf8',
      env: s.env,
      timeout: 120_000,
    });
  };
  /** A page's bytes at a commit of a repository, and the files that commit holds. */
  const page = (repo, name, at = 'HEAD') =>
    execFileSync('git', ['--literal-pathspecs', 'show', `${at}:${name}`], {
      cwd: repo,
      env: s.env,
      maxBuffer: 64 << 20,
    });
  const files = (repo, at = 'HEAD') =>
    s.git(repo, 'ls-tree', '-r', '-z', '--name-only', at).split('\0').filter(Boolean).sort();
  const commits = (repo, at = 'HEAD') => Number(s.git(repo, 'rev-list', '--count', at));
  return { ...s, origin, folder, checkout, clone, publish, page, files, commits };
}

test('a publish adds the new pages and updates a changed one, byte for byte, and leaves alone a page made on the wiki', () => {
  // (a page with Windows line ends and a byte that is not text: copied as they are)
  const odd = Buffer.from([0x23, 0x20, 0x4f, 0x64, 0x64, 0x0d, 0x0a, 0xff, 0xfe, 0x0d, 0x0a]);
  const w = standIn(
    { 'Home.md': 'Welcome.\n', 'Same.md': 'unchanged\n', 'Made-by-hand.md': 'Notes someone wrote on the wiki.\n' },
    { 'Home.md': 'Welcome.\n\n- [New](New-page)\n', 'Same.md': 'unchanged\n', 'New-page.md': '# New\n', 'Odd.md': odd },
  );
  try {
    const r = w.publish();
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(w.files(w.checkout), ['Home.md', 'Made-by-hand.md', 'New-page.md', 'Odd.md', 'Same.md']);
    for (const name of ['Home.md', 'Same.md', 'New-page.md', 'Odd.md'])
      assert.deepEqual(
        w.page(w.checkout, name),
        fs.readFileSync(path.join(w.folder, name)),
        `${name} is the folder's, byte for byte`,
      );
    assert.equal(
      String(w.page(w.checkout, 'Made-by-hand.md')),
      'Notes someone wrote on the wiki.\n',
      'the page made by hand is as it was',
    );
    // one commit, holding the three pages and nothing else, and naming main's commit
    assert.equal(w.commits(w.checkout), 2, 'one commit on top of the wiki as it was');
    assert.deepEqual(w.git(w.checkout, 'diff', '--name-status', 'HEAD~1', 'HEAD').split('\n').sort(), [
      'A\tNew-page.md',
      'A\tOdd.md',
      'M\tHome.md',
    ]);
    const message = w.git(w.checkout, 'log', '-1', '--format=%B');
    assert.match(message, /^Publish wiki\/ at a{12}\n/, 'the title names the commit, short');
    assert.ok(message.includes(`at its commit ${MAIN}.`), 'the message names the commit in full');
    assert.match(message, /^Added: New-page\.md, Odd\.md$/m);
    assert.match(message, /^Changed: Home\.md$/m);
    // and it says what it did
    assert.match(r.stdout, /^added {4}New-page\.md$/m);
    assert.match(r.stdout, /^added {4}Odd\.md$/m);
    assert.match(r.stdout, /^changed {2}Home\.md$/m);
    assert.match(
      r.stdout,
      /^On the wiki only, and left alone \(.*\): Made-by-hand\.md$/m,
      'the page made by hand is named',
    );
    assert.match(
      r.stdout,
      /^2 added, 1 changed, 1 already the same: committed in the wiki's checkout as [0-9a-f]{12}/m,
    );
    assert.match(r.stdout, /^Not pushed: give --push to push it\.$/m);
    assert.equal(w.commits(w.origin, 'master'), 1, 'without --push the wiki itself is untouched');
  } finally {
    w.done();
  }
});

test('a second publish with nothing new changes nothing and makes no commit', () => {
  const w = standIn(
    { 'Home.md': 'Welcome.\n', 'Made-by-hand.md': 'Notes.\n' },
    { 'Home.md': 'Welcome, all.\n', 'New.md': '# New\n' },
  );
  try {
    const first = w.publish('--push');
    assert.equal(first.status, 0, first.stderr);
    const head = w.git(w.checkout, 'rev-parse', 'HEAD');
    assert.equal(w.git(w.origin, 'rev-parse', 'master'), head, 'the first publish is on the wiki');
    // again, from a later commit of main that left wiki/ as it was
    const again = w.publish('--commit', NEXT, '--push');
    assert.equal(again.status, 0, again.stderr);
    assert.equal(w.git(w.checkout, 'rev-parse', 'HEAD'), head, 'no commit was made');
    assert.equal(w.git(w.origin, 'rev-parse', 'master'), head, 'and nothing was pushed');
    assert.equal(w.git(w.checkout, 'status', '--porcelain'), '', 'the checkout is as it was');
    assert.match(
      again.stdout,
      /^Nothing to publish: the wiki already holds every page as .* has it at b{12}\. No commit was made\.$/m,
    );
    assert.match(again.stdout, /left alone \(.*\): Made-by-hand\.md$/m, 'the page made by hand is still named');
    assert.doesNotMatch(again.stdout, /^(added|changed) /m);
  } finally {
    w.done();
  }
});

test('a page whose name has spaces, quotes, a leading dash or shell marks is copied under that name, and nothing is run', (t) => {
  const names = ["-rf $(touch pwned) & 'quoted' [1] ; été.md", 'two  spaces.md', '--force.md'];
  // (Windows takes none of these in a file's name: a star, a colon, a line break, a double quote. The names above,
  // with their single quotes, leading dashes and shell marks, are tried there as everywhere.)
  const notOnWindows = ['a*.md', ':!Home.md', 'line\nbreak.md', '"double".md'];
  if (process.platform !== 'win32') names.push(...notOnWindows);
  else t.diagnostic(`Windows cannot hold these names, so they were not tried: ${notOnWindows.map(shown).join(', ')}`);
  const w = standIn(
    { 'Home.md': 'Welcome.\n', 'ab.md': 'on the wiki only\n' },
    Object.fromEntries(names.map((n, i) => [n, `page ${i}\n`])),
  );
  try {
    const r = w.publish('--push');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(w.files(w.origin, 'master'), ['Home.md', 'ab.md', ...names].sort());
    names.forEach((n, i) =>
      assert.equal(String(w.page(w.origin, n, 'master')), `page ${i}\n`, `${JSON.stringify(n)} holds its own text`),
    );
    assert.equal(String(w.page(w.origin, 'ab.md', 'master')), 'on the wiki only\n');
    for (const dir of [w.top, w.folder, w.checkout, ROOT, process.cwd()])
      assert.ok(!fs.existsSync(path.join(dir, 'pwned')), 'no part of a name was run as a command');
    // every line of the report starts with the script's own words: a name cannot start a line of its own
    for (const line of r.stdout.trim().split('\n'))
      assert.match(line, /^(added {4}|changed {2}|On the wiki only|\d+ added|Pushed to origin)/, line);
    if (names.includes('line\nbreak.md')) assert.ok(r.stdout.includes('added    "line\\nbreak.md"'), r.stdout);
    assert.equal(shown('Home.md'), 'Home.md');
    assert.equal(shown('::error::x\n.md'), '"::error::x\\n.md"');
  } finally {
    w.done();
  }
});

test('a sub-folder, a link, a file that is not .md or a hidden file in the folder is refused, and nothing is written', (t) => {
  const refused = (what, spoil, want) => {
    const w = standIn({ 'Home.md': 'Welcome.\n' }, { 'Home.md': 'Welcome, all.\n', 'New.md': '# New\n' });
    try {
      if (spoil(w) === false) return t.diagnostic(`${what}: this machine cannot make one, so it was not tried`);
      const head = w.git(w.checkout, 'rev-parse', 'HEAD');
      const r = w.publish('--push');
      assert.equal(r.status, 1, `${what} is refused: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, want, what);
      assert.match(r.stderr, /nothing is published/, what);
      assert.equal(w.git(w.checkout, 'rev-parse', 'HEAD'), head, `${what}: no commit`);
      assert.equal(w.git(w.checkout, 'status', '--porcelain'), '', `${what}: no file written, not even the good pages`);
      assert.equal(w.git(w.origin, 'rev-parse', 'master'), head, `${what}: nothing pushed`);
    } finally {
      w.done();
    }
  };
  refused(
    'a sub-folder',
    (w) => w.put(path.join(w.folder, 'drafts'), { 'Draft.md': 'x\n' }),
    /drafts in .* is a folder/,
  );
  refused(
    'a sub-folder named as a page',
    (w) => w.put(path.join(w.folder, 'Folder.md'), { 'x.md': 'x\n' }),
    /Folder\.md in .* is a folder/,
  );
  refused('a file that is not .md', (w) => w.put(w.folder, { 'picture.png': 'x' }), /picture\.png in .* is not a page/);
  refused('a note with no ending', (w) => w.put(w.folder, { README: 'x' }), /README in .* is not a page/);
  refused('a hidden file', (w) => w.put(w.folder, { '.hidden.md': 'x' }), /\.hidden\.md in .* is not a page/);
  refused(
    'a link to a file',
    (w) => {
      const secret = path.join(w.top, 'secret.md');
      fs.writeFileSync(secret, 'a file outside the folder\n');
      try {
        fs.symlinkSync(secret, path.join(w.folder, 'Linked.md'), 'file');
      } catch {
        return false; // Windows without the right to make links
      }
      return true;
    },
    /Linked\.md in .* is a link/,
  );
  refused(
    'a link to a folder',
    (w) => {
      const outside = w.put(path.join(w.top, 'outside'), { 'x.md': 'x\n' });
      // (a junction on Windows, which needs no special rights)
      fs.symlinkSync(outside, path.join(w.folder, 'More.md'), 'junction');
    },
    /More\.md in .* is a link/,
  );
  // and the pages kept in this repository pass the script's own rule, so a folder or a note added to wiki/ fails here,
  // on its pull request, and not on main when the publish runs
  const kept = pagesOf(path.join(ROOT, 'wiki'));
  assert.ok(kept.includes('Home.md') && kept.length >= 6, `wiki/ holds the wiki's pages (${kept.join(', ')})`);
  assert.throws(() => pagesOf(path.join(ROOT, 'no-such-folder')), /is not there/);
});

test("a checkout that is not the wiki's own, has changes of its own, or holds a folder under a page's name is refused", () => {
  const w = standIn(
    { 'Home.md': 'Welcome.\n', 'Folder.md/inner.txt': 'a file in a folder\n' },
    { 'Home.md': 'Welcome, all.\n' },
  );
  try {
    const head = w.git(w.checkout, 'rev-parse', 'HEAD');
    const run = (to, from = w.folder) =>
      spawnSync(process.execPath, [SCRIPT, '--from', from, '--to', to, '--commit', MAIN], {
        encoding: 'utf8',
        env: w.env,
        timeout: 120_000,
      });
    // a folder inside a checkout: git would find the checkout around it, and the pages would be committed there
    const inside = w.put(path.join(w.checkout, 'docs'), {});
    const sub = run(inside);
    assert.equal(sub.status, 1, sub.stdout);
    assert.match(sub.stderr, /is not the top folder of a git checkout/);
    fs.rmdirSync(inside);
    // git's own folder, and a repository with no files checked out (the stand-in for the wiki itself)
    for (const notOne of [path.join(w.checkout, '.git'), w.origin]) {
      const r = run(notOne);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /is not the top folder of a git checkout/, notOne);
    }
    const none = run(path.join(w.top, 'no-such-checkout'));
    assert.equal(none.status, 1, none.stdout);
    assert.match(none.stderr, /is not a folder: give a checkout of the wiki/);
    // a file of the checkout's own, not committed
    fs.writeFileSync(path.join(w.checkout, 'Half written.md'), 'x\n');
    const dirty = run(w.checkout);
    assert.equal(dirty.status, 1, dirty.stdout);
    assert.match(dirty.stderr, /has changes of its own \("Half written\.md"\)/);
    fs.rmSync(path.join(w.checkout, 'Half written.md'));
    // a page moved and not committed: both of its names are given, whole
    w.git(w.checkout, 'mv', 'Home.md', 'Moved.md');
    const moved = run(w.checkout);
    assert.equal(moved.status, 1, moved.stdout);
    assert.match(moved.stderr, /has changes of its own \(Home\.md, Moved\.md\)/);
    w.git(w.checkout, 'reset', '--quiet', '--hard');
    // the wiki holds a folder where a page of the folder's would go
    const taken = run(w.checkout, w.put(path.join(w.top, 'other'), { 'Home.md': 'x\n', 'Folder.md': 'a page\n' }));
    assert.equal(taken.status, 1, taken.stdout);
    assert.match(taken.stderr, /Folder\.md in .* is not a plain file \(a folder or a link has its name\)/);
    assert.equal(w.git(w.checkout, 'rev-parse', 'HEAD'), head, 'no refusal left a commit');
    assert.equal(w.git(w.checkout, 'status', '--porcelain'), '', 'nor a file');
  } finally {
    w.done();
  }
});

test('the checkout is taken under another spelling of its path: git is asked, and no two paths are compared', (t) => {
  // On Windows the temporary folder often has a short name (C:\Users\RUNNER~1\...) that git writes out in full, so
  // every test here already gives the script a path git spells another way. This gives one on every machine: a link
  // to the checkout, and the path with a step out and back in.
  const w = standIn({ 'Home.md': 'Welcome.\n' }, { 'Home.md': 'Welcome, all.\n', 'New.md': '# New\n' });
  try {
    const run = (to, commit) =>
      spawnSync(process.execPath, [SCRIPT, '--from', w.folder, '--to', to, '--commit', commit], {
        encoding: 'utf8',
        env: w.env,
        timeout: 120_000,
      });
    const roundabout = [w.checkout, '..', path.basename(w.checkout), '.'].join(path.sep) + path.sep;
    const first = run(roundabout, MAIN);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(w.files(w.checkout), ['Home.md', 'New.md']);
    assert.equal(w.commits(w.checkout), 2);
    // (a junction on Windows, which needs no special rights)
    const link = path.join(w.top, 'a link to the checkout');
    fs.symlinkSync(w.checkout, link, 'junction');
    fs.writeFileSync(path.join(w.folder, 'Later.md'), '# Later\n');
    const second = run(link, NEXT);
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(w.files(w.checkout), ['Home.md', 'Later.md', 'New.md'], 'the pages went into the checkout itself');
    assert.equal(w.commits(w.checkout), 3);
    assert.equal(w.git(w.checkout, 'status', '--porcelain'), '');
    if (process.platform === 'win32') t.diagnostic(`the temporary folder here is ${os.tmpdir()}`);
  } finally {
    w.done();
  }
});

test('two names that differ only in case are refused, in the folder or against the wiki, and nothing is written', (t) => {
  // Windows and macOS keep one file for Home.md and home.md, Linux keeps two: the same publish would write over a page
  // on one machine and add a second page on another. So it is refused on every machine, with the same words.
  const against = standIn(
    { 'Home.md': 'Welcome.\n', 'Notes.md': 'Notes.\n' },
    { 'home.md': 'x\n', 'New.md': '# New\n' },
  );
  try {
    const head = against.git(against.checkout, 'rev-parse', 'HEAD');
    const r = against.publish('--push');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /^home\.md differs only in the case of its letters from Home\.md, which the wiki holds/);
    assert.match(r.stderr, /nothing is published/);
    assert.equal(against.git(against.checkout, 'rev-parse', 'HEAD'), head, 'no commit');
    assert.equal(against.git(against.checkout, 'status', '--porcelain'), '', 'no file written, not even New.md');
    assert.equal(fs.readFileSync(path.join(against.checkout, 'Home.md'), 'utf8'), 'Welcome.\n', 'Home is as it was');
    assert.equal(against.git(against.origin, 'rev-parse', 'master'), head, 'nothing pushed');
    // the name the wiki has is taken, whatever else the wiki holds
    fs.renameSync(path.join(against.folder, 'home.md'), path.join(against.folder, 'Home.md'));
    const good = against.publish('--push');
    assert.equal(good.status, 0, good.stderr);
    assert.deepEqual(against.files(against.origin, 'master'), ['Home.md', 'New.md', 'Notes.md']);
  } finally {
    against.done();
  }
  const twins = standIn({ 'Home.md': 'Welcome.\n' }, { 'Page.md': 'one\n', 'page.md': 'two\n' });
  try {
    // (on Windows and macOS the second name wrote over the first file: the folder cannot hold the two)
    if (fs.readdirSync(twins.folder).length < 2)
      return t.diagnostic('two files whose names differ only in case: this machine keeps one, so it was not tried');
    const head = twins.git(twins.checkout, 'rev-parse', 'HEAD');
    const r = twins.publish('--push');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /^Page\.md and page\.md in .* differ only in the case of their letters/);
    assert.match(r.stderr, /nothing is published/);
    assert.equal(twins.git(twins.checkout, 'status', '--porcelain'), '', 'no file written');
    assert.equal(twins.git(twins.origin, 'rev-parse', 'master'), head, 'nothing pushed');
  } finally {
    twins.done();
  }
});

test('git leaves the line ends of wiki/ alone on every machine, so a page is published as it was written', (t) => {
  // Without this line a checkout on Windows may hold each page with Windows line ends, and a publish run from it
  // would put those on the wiki. (The workflow runs on Linux, where git changes none.)
  const attributes = fs.readFileSync(path.join(ROOT, '.gitattributes'), 'utf8').split(/\r?\n/);
  assert.ok(attributes.includes('wiki/** -text'), '.gitattributes has the line "wiki/** -text"');
  // and git itself, asked of each page, where this is a git checkout
  const pages = pagesOf(path.join(ROOT, 'wiki'));
  const asked = spawnSync('git', ['check-attr', '-z', 'text', '--', ...pages.map((n) => `wiki/${n}`)], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60_000,
  });
  if (asked.status !== 0)
    return t.diagnostic('git could not be asked here (not a git checkout), so only the line was read');
  const answers = asked.stdout.split('\0').filter(Boolean);
  assert.equal(answers.length, pages.length * 3, asked.stdout);
  for (let i = 0; i < answers.length; i += 3)
    assert.deepEqual(answers.slice(i + 1, i + 3), ['text', 'unset'], `${answers[i]}: git changes nothing in it`);
});

test("a page git would store with other bytes, by the wiki's own .gitattributes, is refused and nothing is published", () => {
  // Anyone who can write the wiki can add that file there, and this repository's .gitattributes does not reach the
  // wiki. The three rules are apart: "-text" stops the first alone, so what git stored is compared, not its settings.
  for (const [rule, page] of [
    ['*.md text', 'one\r\ntwo\r\n'],
    ['*.md ident', 'marked $Id: keep me$\n'],
    ['*.md working-tree-encoding=UTF-16LE', Buffer.from('a page\n', 'utf16le')],
  ]) {
    const w = standIn(
      { 'Home.md': 'Welcome.\n' },
      { 'Home.md': 'Welcome, all!\n', 'Odd name.md': page, 'Plain.md': 'x\n' },
    );
    try {
      // (added after the first page, by someone else, and brought into the checkout)
      const theirs = w.clone('theirs');
      w.put(theirs, { '.gitattributes': `${rule.replace('*.md', 'Odd*')}\n` });
      w.git(theirs, 'add', '--all');
      w.git(theirs, 'commit', '--quiet', '-m', 'a rule for git, on the wiki');
      w.git(theirs, 'push', '--quiet', 'origin', 'master');
      w.git(w.checkout, 'pull', '--quiet', '--ff-only');
      const head = w.git(w.origin, 'rev-parse', 'master');
      const r = w.publish('--push');
      assert.equal(r.status, 1, `${rule}: ${r.stdout}`);
      assert.match(r.stderr, /^git would not store "Odd name\.md" as written, so nothing is published\./, rule);
      assert.equal(w.git(w.origin, 'rev-parse', 'master'), head, `${rule}: nothing pushed`);
      assert.equal(w.git(w.checkout, 'rev-parse', 'HEAD'), head, `${rule}: no commit`);
      assert.equal(w.git(w.checkout, 'status', '--porcelain'), '', `${rule}: the checkout is as it was`);
      assert.deepEqual(fs.readdirSync(w.checkout).sort(), ['.git', '.gitattributes', 'Home.md'], rule);
      // a rule that changes nothing in the pages stops nothing
      fs.rmSync(path.join(w.folder, 'Odd name.md'));
      const good = w.publish('--push');
      assert.equal(good.status, 0, good.stderr);
      assert.equal(String(w.page(w.origin, 'Home.md', 'master')), 'Welcome, all!\n');
    } finally {
      w.done();
    }
  }
});

test("a failure's words never start a line GitHub reads as an order, and the run's error gives the reason", (t) => {
  assert.equal(quoted('one\ntwo\r\n::error::three\rfour'), 'one\n| two\n| ::error::three\n| four');
  assert.equal(
    errorLine('git push failed:\n50% done\r\n::error::no'),
    '::error title=Wiki not published::git push failed:%0A50%25 done%0D%0A::error::no',
  );
  if (process.platform === 'win32')
    return t.diagnostic("Windows takes no line break in a file's name, so the script was not run with one");
  // git names the page as it is when the wiki has it ignore the file
  const forged = 'a\n::error title=forged::by a file name.md';
  const w = standIn({ 'Home.md': 'Welcome.\n', '.gitignore': 'a*\n' }, { 'Home.md': 'Welcome.\n', [forged]: 'x\n' });
  try {
    w.env.GITHUB_ACTIONS = 'true';
    const r = w.publish('--push');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /by a file name/, "git's words hold the name");
    const orders = `${r.stdout}\n${r.stderr}`.split(/\r\n|\r|\n/).filter((l) => /^\s*::/.test(l));
    assert.equal(orders.length, 1, `one line for GitHub, the script's own: ${orders.join(' / ')}`);
    assert.match(orders[0], /^::error title=Wiki not published::git add failed in .*%0A.*ignored by one of your/);
  } finally {
    w.done();
  }
});

test('a push refused because the wiki was edited in the meantime is tried once more on its new head, never forced', () => {
  const w = standIn({ 'Home.md': 'Welcome.\n' }, { 'Home.md': 'Welcome, all.\n', 'New.md': '# New\n' });
  try {
    // someone edits the wiki after the checkout was made: a page of their own, and a page the folder holds too
    const theirs = w.clone('theirs');
    w.put(theirs, { 'Made-by-hand.md': 'Notes.\n', 'Home.md': 'Welcome. (edited on the wiki)\n' });
    w.git(theirs, 'add', '--all');
    w.git(theirs, 'commit', '--quiet', '-m', 'an edit made on the wiki');
    w.git(theirs, 'push', '--quiet', 'origin', 'master');
    const edit = w.git(theirs, 'rev-parse', 'HEAD');

    const r = w.publish('--push');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^The wiki changed while this ran: fetching it again/m, 'it says that it tried again');
    assert.match(r.stdout, /^Pushed to origin, branch master\.$/m);
    // their commit is still in the wiki's history, with ours on top of it: nothing was forced
    assert.equal(w.git(w.origin, 'rev-parse', 'master~1'), edit, 'the publish sits on top of their edit');
    assert.equal(w.commits(w.origin, 'master'), 3, 'the wiki as it was, their edit, the publish');
    assert.deepEqual(w.files(w.origin, 'master'), ['Home.md', 'Made-by-hand.md', 'New.md']);
    assert.equal(String(w.page(w.origin, 'Made-by-hand.md', 'master')), 'Notes.\n', 'their own page is kept');
    // a page the folder holds is the folder's again: an edit made on the wiki to such a page does not last
    assert.equal(String(w.page(w.origin, 'Home.md', 'master')), 'Welcome, all.\n');
    assert.match(r.stdout, /left alone \(.*\): Made-by-hand\.md$/m);
  } finally {
    w.done();
  }
});

test('a push the wiki refuses for another reason fails the run, and the wiki is as it was', () => {
  const w = standIn({ 'Home.md': 'Welcome.\n' }, { 'Home.md': 'Welcome, all.\n' });
  try {
    // (a rule on the wiki's side that takes no push at all, as a missing right to write would)
    const hook = path.join(w.origin, 'hooks', 'pre-receive');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\necho "no pushes today" >&2\nexit 1\n', { mode: 0o755 });
    const head = w.git(w.origin, 'rev-parse', 'master');
    w.env.GITHUB_ACTIONS = 'true';
    const r = w.publish('--push');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /git push failed/);
    assert.match(r.stderr, /no pushes today/, "git's own words are passed on");
    assert.match(r.stdout, /^::error title=Wiki not published::git push failed.*no pushes today/m, 'in the error too');
    assert.doesNotMatch(
      r.stdout,
      /The wiki changed while this ran|Pushed to origin/,
      'it is not tried again, and not called pushed',
    );
    assert.equal(w.git(w.origin, 'rev-parse', 'master'), head, 'the wiki is as it was');
  } finally {
    w.done();
  }
});

test('the script refuses a line it cannot read: an option it does not know, no commit, a commit that is not a full hash', () => {
  assert.deepEqual(options(['--from', 'wiki', '--to', 'x', '--commit', MAIN, '--push']), {
    from: 'wiki',
    to: 'x',
    commit: MAIN,
    push: true,
  });
  assert.equal(options(['--from', 'wiki', '--to', 'x', '--commit', MAIN]).push, false, 'no push unless asked');
  assert.throws(() => options(['--from', 'wiki', '--to', 'x']), /--commit is missing/);
  assert.throws(
    () => options(['--from', 'wiki', '--to', 'x', '--commit', MAIN, '--force']),
    /"--force" is not an option/,
  );
  const w = standIn({ 'Home.md': 'Welcome.\n' }, { 'Home.md': 'Welcome, all.\n' });
  try {
    for (const commit of ['main', 'abc1234', `${MAIN}\nAdded: more`]) {
      const r = w.publish('--commit', commit);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /--commit is the full hash of the main repository's commit/);
    }
    assert.equal(w.commits(w.checkout), 1, 'nothing was committed');
  } finally {
    w.done();
  }
});

// ---------- the documents ----------

test('CONTRIBUTING.md says where the pages are edited, what a publish overwrites and what it leaves alone', () => {
  const page = fs.readFileSync(path.join(ROOT, 'CONTRIBUTING.md'), 'utf8').replace(/\s+/g, ' ');
  const at = page.indexOf('## The wiki ');
  assert.ok(at >= 0, 'CONTRIBUTING.md has a section "The wiki"');
  const section = page.slice(at, page.indexOf(' ## ', at + 3));
  assert.match(section, /edited in `wiki\/`/, 'the pages are edited in wiki/');
  assert.match(section, /`\.github\/workflows\/wiki\.yml`/, 'and published by the workflow');
  assert.match(section, /`scripts\/wiki-publish\.mjs`/);
  assert.match(section, /made on the wiki itself to a page the folder holds is overwritten by the next publish/);
  assert.match(section, /only on the wiki is left alone/, 'a page only on the wiki is left alone');
  assert.match(section, /never deleted/);
  assert.match(section, /`test\/wiki-publish\.test\.mjs`/);
});
