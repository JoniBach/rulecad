#!/usr/bin/env node
// After the tests: did any of them leave a file in the kit's own folders, or change one? A test that runs cad in
// examples/bench itself, say, leaves the kit's rule sets cad copies into the workspace's rules/ folder the first time a
// design reads them, and a later test or a commit then picks them up as if they were the kit's (issue #839: the fixings
// inventory counted five such copies as 84 screw sizes typed by hand, and main failed whenever the two tests shared a
// part of CI). CI (.github/workflows/test.yml, slow-tests.yml) runs this after each part of the tests, so such a test
// fails the run that brings it in, naming the files, instead of failing some later run by chance (issue #872).
//
//   node scripts/stray-files.mjs                 every new, changed or deleted file under examples/ and packages/
//                                                that git does not ignore; exits 1, listing them, when there is one
//   node scripts/stray-files.mjs --root <dir>    the same in another checkout (this script's own tests)
//
// What a command writes that is meant to stay out of git (.cache/, .preview/, exports/ and the like) is in a
// .gitignore and so not counted. A test that needs to run cad on one of the kit's designs copies its workspace into a
// scratch folder first (packages/cad/test/helpers.mjs, workspace()), as the bench tests do.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The folders that hold the kit's own files: nothing a test does may add to them or change them. */
export const FOLDERS = ['examples', 'packages'];

/**
 * The files git sees as new, changed or deleted under the given folders of a checkout, as `git status --porcelain`
 * names them (every untracked file listed by itself, not its folder; ignored files left out).
 * @param {string} root the checkout's top folder
 * @param {string[]} [folders] the folders to look in, relative to root
 * @returns {{ status: string, file: string }[]} status: git's two letters ("??" new, " M" changed, " D" deleted)
 */
export function strayFiles(root, folders = FOLDERS) {
  // (file modes are ignored: on Windows npm marks the bin scripts, which git then sees as changed)
  const r = spawnSync(
    'git',
    ['-c', 'core.fileMode=false', 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--', ...folders],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 << 20,
    },
  );
  if (r.error) throw new Error(`git could not be run in ${root}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`git status failed in ${root}: ${r.stderr.trim()}`);
  const out = [];
  const entries = r.stdout.split('\0');
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.length < 4) continue;
    const status = e.slice(0, 2);
    const file = e.slice(3);
    if (status === ' M' && !contentDiffers(root, file)) continue;
    out.push({ status, file });
    if (/[RC]/.test(status)) i++; // a rename's or copy's old name follows it: the new name is the one to list
  }
  return out;
}

/**
 * Whether a tracked file's content differs from the commit's, not counting line endings: on Windows npm rewrites the
 * bin scripts it links (packages/cad/bin/cad.mjs, packages/create-rulecad/index.mjs) with other line endings, which
 * git status lists as a change although no test touched them.
 * @param {string} root the checkout's top folder
 * @param {string} file the file, relative to root
 * @returns {boolean}
 */
function contentDiffers(root, file) {
  const r = spawnSync('git', ['-c', 'core.fileMode=false', 'diff', '--ignore-cr-at-eol', '--quiet', '--', file], {
    cwd: root,
  });
  return r.status !== 0;
}

const WORDS = { '??': 'new', ' M': 'changed', 'M ': 'changed', MM: 'changed', ' D': 'deleted', 'D ': 'deleted' };

/**
 * The report CI prints: what was left, and what to do about it.
 * @param {{ status: string, file: string }[]} files as strayFiles gives them
 * @returns {string}
 */
export function report(files) {
  if (!files.length) return `No test left a file in ${FOLDERS.map((f) => `${f}/`).join(' or ')}.`;
  const lines = files.map(({ status, file }) => `  ${WORDS[status] ?? `git status ${status.trim()}`}: ${file}`);
  return [
    `The tests left ${files.length === 1 ? 'a file' : `${files.length} files`} in the kit's own folders (${FOLDERS.map((f) => `${f}/`).join(' and ')}):`,
    ...lines,
    'A test that writes these changes what later tests and commits read. Find the test that wrote them and make it',
    'work in a scratch copy of the workspace (as the bench tests do), or, for a file a command is meant to write',
    'there, add it to a .gitignore.',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--root');
  const root = at >= 0 ? path.resolve(args[at + 1]) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const files = strayFiles(root);
  if (files.length) {
    console.error(report(files));
    // (on GitHub, each file is also marked on the run's page)
    if (process.env.GITHUB_ACTIONS)
      for (const { file } of files) console.log(`::error file=${file}::left by the tests (scripts/stray-files.mjs)`);
    process.exit(1);
  }
  console.log(report(files));
}
