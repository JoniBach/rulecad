// Versions: semver per object, kept as git tags (keyboard/keycap@1.2.0), so any release can be rebuilt exactly.
//   major: an earlier print may no longer fit: an interface variable changed or went away, or its tweak range lost values
//   minor: something added that doesn't break fits: a new interface variable, a new tweakable option, a rule set used
//   patch: anything else (print quality, tolerances that aren't interface, the shape's code, the rules it uses)
// A project release (keyboard@1.0.0) records which version of each object it contains.
import fs from '#fs';
import path from '#path';
import { fileURLToPath } from '#url';
import crypto from '#crypto';
import { resolve, loadRuleSet } from './rules.mjs';
import { wsRoot, paths, ruleSetOf } from './workspace.mjs';
import { host, readJson, readOwnText, writesInMemory, resolveFrom } from './host.mjs';
import { plainName, isPlainName, isWorkspacePath } from './names.mjs';
import { readLayout, hasLayout } from './layout.mjs';
import { newer } from '@rulecad/versions';
import { runProgram, programLimit, stalledAgain } from './programs.mjs';
import { env as ENV } from './env.mjs';
import { notOwn, writeOwnFile, removeOwnFolder } from './cache-file.mjs';

// git, found by cad itself on PATH and never in the workspace (programs.mjs), run in the workspace
const GIT = 'git, which keeps releases,';
// What cad is doing when it runs a git command, by the command, for the sentence it says when git stalls (issue #812)
const DOING = {
  config: "listing git's settings for this workspace",
  'for-each-ref': "reading the workspace's releases",
  status: 'asking git what has changed in the workspace',
  add: "staging the release's files",
  commit: 'committing the release',
  tag: "reading or writing a release's tag",
  push: 'pushing the release to origin',
  show: 'reading a file as a release has it',
  'ls-tree': "listing a release's files",
};
const doing = (sub) => `${DOING[sub] ?? 'working on the releases'} (git ${sub})`;
// The git commands that wait on a server (push), or run the repository's own hooks and signing as by hand (commit,
// tag), where a person may be typing a passphrase: these get the longer of the time limits (programs.mjs)
const WAITS = ['push', 'commit', 'tag'];
// What every git command cad starts is run with: the workspace as its folder, nothing on its input, a time limit, and
// GIT_TERMINAL_PROMPT=0 (unless the environment sets it), so that git with no credential for a server fails at once
// and says so, rather than waiting at a prompt on the terminal for a name and password, which nobody sees where cad
// is run by a program
const gitOptions = (kind = 'local') => ({
  cwd: wsRoot(),
  stdio: /** @type {['ignore', 'pipe', 'pipe']} */ (['ignore', 'pipe', 'pipe']),
  env: { ...ENV, GIT_TERMINAL_PROMPT: ENV.GIT_TERMINAL_PROMPT ?? '0' },
  timeout: programLimit(kind),
});
// (sub: the git command among args, add or push, which a read's closing options come before)
const runGit = (args, sub, byHand = false) =>
  runProgram(
    'git',
    args,
    { ...gitOptions(byHand && WAITS.includes(sub) ? 'network' : 'local'), encoding: 'utf8' },
    GIT,
    doing(sub),
  ).trimEnd();

// git's own settings can name programs for it to run, and a workspace that comes with its .git folder (an archive, a
// copy) brings its .git/config and .git/hooks with it. Of the commands cad runs to read a workspace's releases and
// changes, git status (and write-tree) start such programs: the file system monitor (core.fsmonitor), a filter driver
// that cleans each file it compares (filter.<name>.clean, .process, chosen by the workspace's .gitattributes) and the
// post-index-change hook. So every git command cad runs to read has them closed on its command line: the monitor
// off, hooks looked for in a file (so none is found), no index written back (--no-optional-locks), no pager, and every
// filter and diff program git's settings name blanked. (for-each-ref, tag -l, show <tag>:<file>, ls-tree, rev-parse,
// cat-file and var start none of them; they are closed all the same.) What a release commits, tags and pushes runs as
// those commands would by hand: gitAsByHand.
let closing = null;
// A list of git's settings (git config --list -z, as bytes) cut into its entries
function split(list) {
  const out = [];
  for (let at = 0; at < list.length;) {
    const end = list.indexOf(0, at);
    out.push(list.subarray(at, end < 0 ? list.length : end));
    at = end < 0 ? list.length : end + 1;
  }
  return out;
}
function closed() {
  if (closing) return closing;
  const args = [
    '--no-pager',
    '--no-optional-locks',
    '-c',
    'core.fsmonitor=', // (empty, not false: git before 2.36 would run a program named "false" as the monitor)
    '-c',
    `core.hooksPath=${process.execPath}`,
  ];
  // (as bytes, not text: a name in the settings that is not UTF-8 could not be given back to git as written; and with
  // room for a long list: cut short, it would leave the programs named past the cut running)
  let list;
  try {
    list = runProgram(
      'git',
      ['--no-pager', 'config', '--list', '-z'],
      { ...gitOptions(), maxBuffer: 64 * 1024 * 1024 },
      GIT,
      doing('config'),
    );
  } catch (e) {
    stalledAgain(e); // (git stalled: said in plain words)
    if (e.code === 'ENOENT') throw e; // (git missing: said in plain words)
    // (settings git can't read, or too many to read: git is not run on them, as cad could not tell what they start)
    throw new Error(
      `git could not list its settings for this workspace, so cad does not run git here (they may name programs for git to start). ${String(e.stderr || e.message).trim()} Look at the settings (git config --list --show-origin) and put right what is wrong`,
    );
  }
  for (const bytes of split(list)) {
    const raw = bytes.subarray(0, bytes.indexOf(10) < 0 ? bytes.length : bytes.indexOf(10)),
      key = raw.toString('utf8'),
      m = /^filter\.(.*)\.(?:clean|smudge|process)$/s.exec(key) || /^diff\.(.*)\.(?:textconv|command)$/s.exec(key);
    if (!m && key !== 'diff.external') continue;
    if (key.includes('=') || /[\r\n]/.test(key) || !Buffer.from(key, 'utf8').equals(raw))
      throw new Error(
        `git's settings for this workspace name a program under a name cad cannot switch off (${JSON.stringify(key)}), so git is not run. Look at the settings (git config --list --show-origin) and remove that one`,
      );
    args.push('-c', `${key}=`);
    if (key.startsWith('filter.')) args.push('-c', `filter.${m[1]}.required=false`);
  }
  return (closing = args);
}

/** A git command, run in the workspace with every program git's settings name closed (above). */
export const git = (...args) => runGit([...closed(), ...args], args[0]);
/**
 * A git command run as it would be by hand, the repository's hooks and settings in force: only for what a release
 * commits, tags and pushes (docs/running-designs.md, "Programs cad starts"), where the user's own hooks and signing are wanted.
 */
export const gitAsByHand = (...args) => runGit(args, args[0], true);

// ---------- semver: @rulecad/versions ----------
export { parse, bump, newer, bigger, compare } from '@rulecad/versions';

// ---------- tags ----------
/**
 * Whether the workspace's releases are kept in git here: only on Node's own file system. A workspace on another host
 * (one in memory, host.mjs, whatever it is named, or a host of an editor's own) keeps no git: it has no releases, and
 * cad neither reads nor makes any there, so that git never commits or tags files on disk that are not the ones the
 * host holds (and were checked), nor writes a release's copy to disk for it.
 * @returns {boolean}
 */
export const keepsGit = () => host.name === 'node' && !writesInMemory();

// tags('keyboard', 'keycap') -> releases, oldest first: { version, tag, date, kind, message }. tags('keyboard') -> project releases.
// A workspace on another host than Node's file system (one in memory: host.mjs) keeps no git, so has no releases.
export function tags(project, name) {
  const prefix = name ? `${project}/${name}@` : `${project}@`;
  if (!keepsGit()) return [];
  let out;
  try {
    out = git(
      'for-each-ref',
      `refs/tags/${prefix}*`,
      '--format=%(refname:strip=2)%09%(creatordate:short)%09%(contents:subject)',
    );
  } catch (e) {
    if (/not a git repository/.test(e.stderr || e.message)) return [];
    throw e;
  } // a workspace outside git: no releases yet
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [tag, date, subject = ''] = l.split('\t'),
        [, kind, message] = subject.match(/^(major|minor|patch|first): (.*)$/) || [, '', subject];
      return { tag, version: tag.slice(prefix.length), date, kind, message };
    })
    .filter((t) => /^\d+\.\d+\.\d+$/.test(t.version))
    .sort((a, b) => (newer(a.version, b.version) ? 1 : -1));
}

// The layout files an object can pick (its layout variables' choices that are files), by name
const layoutNames = (d, object) =>
  Object.values(object.variables || {})
    .filter((v) => v.type === 'layout')
    .flatMap((v) => v.choice || [v.value])
    .filter((n) => hasLayout(d.project, n, d.layoutsDir));

// A file's path in git's terms: relative to the workspace, forward slashes on every system (git show tag:path needs them)
const rel = (f) => path.relative(wsRoot(), f).split(path.sep).join('/');

// The files a design depends on, relative to the workspace (its git repo): its .js and .json, the rule sets and the
// layouts it uses, and, given its build (b), everything else the build read (design.mjs readsOf): the files its design
// imported, the rule sets v.fixings and v.frames read, and the files of the objects it reads through "uses". A release
// commits them all, so its tag holds every file it was built from.
// (A board's engine is the tool's code, not the workspace's: its release records engineId() instead.)
export function files(d, object, b) {
  const own = [
    rel(d.js),
    rel(d.json),
    ...(object.uses || []).filter((u) => !u.includes('/')).map((u) => `rules/${ruleSetOf(u, d.project)}.json`), // (printer: the project's)
    ...layoutNames(d, object).map((n) => `projects/${d.project}/layouts/${n}.json`),
  ];
  const r = b?.reads;
  if (!r) return own;
  // (only the workspace's own files: never a release's copy in .versions/, nor the cache)
  const more = [...r.files, ...r.sets, ...r.also].filter((f) => isWorkspacePath(f) && !f.startsWith('.'));
  return [...new Set([...own, ...more])];
}

// What a release records of its build's reads, in its tag's message (a line "reads: {…}"): the files its design
// imported, whether it called v.fixings and v.frames, and the files of the objects it reads. Its rule sets aren't
// listed: a release is rebuilt with every rule set its tag holds.
/**
 * What starts the line in a release's tag message that records its build's reads ("reads: {…}").
 */
export const READS = 'reads: ';
/**
 * The line a release's tag message records its build's reads in: the files its design imported, whether it called
 * v.fixings and v.frames, and the files of the objects it reads.
 */
export const readsLine = (b) =>
  b?.reads
    ? `${READS}${JSON.stringify({
        files: b.reads.files.filter((f) => !f.startsWith('.')),
        fixings: b.reads.fixings,
        frames: b.reads.frames,
        also: b.reads.also.filter((f) => !f.startsWith('.')),
      })}`
    : '';
// A tag's record of what its release read, or null for a release made before releases recorded it (or a line that is
// not one the tool writes: a tag comes with a cloned workspace, so its paths are taken only where they are plain paths
// inside the workspace)
function recorded(tag) {
  let text;
  try {
    text = git('tag', '-l', '--format=%(contents)', tag);
  } catch (e) {
    stalledAgain(e);
    return null;
  }
  const line = text.split('\n').findLast((l) => l.startsWith(READS)); // (the tool's line comes after the message)
  if (!line) return null;
  let r;
  try {
    r = JSON.parse(line.slice(READS.length));
  } catch {
    return null;
  }
  const list = (x) => (Array.isArray(x) ? x.filter((f) => isWorkspacePath(f) && !f.startsWith('.')) : []);
  return r && typeof r === 'object'
    ? { files: list(r.files), fixings: r.fixings === true, frames: r.frames === true, also: list(r.also) }
    : null;
}

// The files a .js imports by a path ('./box.js', '../shared/x.mjs'), as written in it: a release made before releases
// recorded what they read is rebuilt with these (and what they import in turn). Paths inside the workspace, from the
// file's own (`from`, a path inside the workspace).
const IMPORTED = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\.?\/[^'"\n]+)\1/g;
const importedBy = (from, text) =>
  [...String(text).matchAll(IMPORTED)]
    .map((m) => path.posix.join(path.posix.dirname(from), m[2]))
    .filter((f) => isWorkspacePath(f) && /\.(m?js|json)$/.test(f));

// A release's folder holds its files at the paths they have in the workspace (.versions/<project>/<object>@<version>/
// projects/<project>/objects/<object>.js, …/rules/x1c.json), so that what the design imports by a path is found there
// as it was, and what it imports from a package is found in the workspace's node_modules, above.
// put: a file of the release written there from its tag (false when the tag has no such file)
// A workspace cloned from someone else may bring a .versions/ of its own, and a link there (.versions itself, a
// version's folder, a folder in its tree, one of its files) would have the tool write a file of the stranger's choosing
// outside the workspace, remove a folder there, or read a file from elsewhere as the release's design (and send it out
// in a model link). So nothing under .versions/ is written, read or removed through a link (cache-file.mjs notOwn,
// the guard .cache/ has too): one found is refused, named, and nothing is written or removed (issue #696).
function linkRefused(bad) {
  const name = path.relative(wsRoot(), bad) || bad;
  throw Object.assign(
    new Error(
      `${name} is a link (or not the plain folder or file cad makes there: a file with a second name elsewhere, say), so cad does not unpack or read a released version through it: it could lead outside this workspace (${wsRoot()}). cad keeps its copies of released versions in .versions/ and makes them again when they are needed: look at where the link leads, then remove the .versions folder and run the command again`,
    ),
    { code: 'versions.link', file: bad },
  );
}
// A path under .versions/ that may be read or written: it, and every folder on its way, plain or not there yet
const ownVersionPath = (p, folder = false) => {
  const bad = notOwn(p, wsRoot(), { folder });
  if (bad) linkRefused(bad);
  return p;
};
function treeOf(tag, base) {
  const show = (f) => git('show', `${tag}:./${f}`); // (./: from the workspace, which may be below the repository's root)
  const put = (f) => {
    if (!isWorkspacePath(f)) return false;
    const to = ownVersionPath(path.join(base, ...f.split('/'))); // (a file there already is read: not through a link)
    if (fs.existsSync(to)) return true;
    let text;
    try {
      text = show(f);
    } catch (e) {
      stalledAgain(e);
      return false;
    }
    writeOwnFile(to, text, linkRefused);
    return true;
  };
  // A design's file, and those it imports by a path, in turn (as written: what it imports as it runs is in the record)
  const withImports = (f) => {
    const seen = new Set();
    for (let todo = [f]; todo.length && seen.size < 1000;) {
      const x = todo.pop();
      if (seen.has(x) || !put(x)) continue;
      seen.add(x);
      if (/\.m?js$/.test(x)) todo.push(...importedBy(x, fs.readFileSync(path.join(base, ...x.split('/')), 'utf8')));
    }
    seen.delete(f);
    return [...seen].sort();
  };
  return { show, put, withImports };
}

// An object's files from a release's tag, into the release's folder: its .js and what that imports, its .json and the
// layouts it can pick. -> its .json, parsed, and the files its .js imports
function objectFrom(t, project, name, where) {
  const json = `projects/${project}/objects/${name}.json`,
    js = `projects/${project}/objects/${name}.js`;
  let object;
  try {
    object = JSON.parse(t.show(json));
  } catch (e) {
    stalledAgain(e);
    throw new Error(`${where} has no ${project}/${name} that can be read (${json})`);
  }
  t.put(json);
  if (!t.put(js)) throw new Error(`${where} has no ${js}`);
  const imports = t.withImports(js);
  for (const v of Object.values(object.variables || {}))
    if (v.type === 'layout')
      for (const n of (v.choice || [v.value]).filter(isPlainName)) t.put(`projects/${project}/layouts/${n}.json`); // (another name is refused where the layout is read; a built-in (grid) has no file)
  return { object, imports };
}

// The rule sets a release holds, all of them, into its folder: what its "uses" names, and what v.fixings and v.frames
// read (thread, material, profile sets and the printer's, with rules/outlines/), as its tag has them
function rulesFrom(tag, t) {
  let names = [];
  try {
    // (--full-tree: below the repository's root, ls-tree would list only what is under the same folder of the tree)
    names = git('ls-tree', '-r', '--name-only', '--full-tree', `${tag}:./rules`).split('\n');
  } catch (e) {
    stalledAgain(e); // (any other failure: no rules/ in the release)
  }
  for (const n of names) if (/^(outlines\/)?[^/]+\.json$/.test(n)) t.put(`rules/${n}`);
}

/**
 * A released version's files, written under .versions/ so its imports still find node_modules. -> a design to build
 */
export function materialise(d, version) {
  const tag = `${d.project}/${d.name}@${version}`;
  let id;
  try {
    if (!keepsGit()) throw new Error('no git here'); // (a workspace on another host has no releases: keepsGit)
    id = git('rev-parse', '--verify', `refs/tags/${tag}`);
  } catch (e) {
    stalledAgain(e);
    throw new Error(
      `no release ${tag} (releases: ${
        tags(d.project, d.name)
          .map((t) => t.version)
          .join(', ') || 'none'
      })`,
    );
  }
  const base = paths.versions(d.project, `${d.name}@${version}`);
  // A file already in the folder is used as it is (treeOf), so the folder is made afresh when it was written from
  // another tag of the same name (one deleted and made again) or by an earlier version of the tool (another layout)
  // (.versions, the project's folder there and the version's: plain folders, or not there yet; the same for its stamp)
  const stamp = ownVersionPath(path.join(ownVersionPath(base, true), '.tag'));
  if (fs.existsSync(base) && (!fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== id))
    removeOwnFolder(base, linkRefused);
  writeOwnFile(stamp, id, linkRefused);
  const t = treeOf(tag, base);
  // (names from the release's own file, each written as a file here: plain names only, never ../)
  const object = JSON.parse(t.show(rel(d.json)));
  for (const u of (object.uses || []).filter((x) => !x.includes('/')))
    plainName(u, 'rule set name', `${tag}'s ${d.name}.json, in its "uses"`);
  const { imports } = objectFrom(t, d.project, d.name, tag);
  rulesFrom(tag, t);
  t.put(`projects/${d.project}/project.json`); // (the material v.fixings draws for, as it was)
  // What the release read, as its tag records it; for one made before tags recorded it, the files its .js imports by
  // a path, and v.fixings and v.frames where its code names them
  let reads = recorded(tag);
  if (reads) for (const f of [...reads.files, ...reads.also]) t.put(f);
  else {
    const code = [rel(d.js), ...imports]
      .map((f) => fs.readFileSync(path.join(base, ...f.split('/')), 'utf8'))
      .join('\n');
    reads = { files: imports, fixings: /\bfixings\b/.test(code), frames: /\bframes\b/.test(code), also: [] };
  }
  const at = (f) => path.join(base, ...rel(f).split('/'));
  return {
    ...d,
    js: at(d.js),
    json: at(d.json),
    rulesDir: path.join(base, 'rules'),
    layoutsDir: path.join(base, 'projects', d.project, 'layouts'),
    version,
    tag,
    tree: base,
    reads,
  };
}

/**
 * Another object as a release has it (its files at the release's tag), for a release that reads it through "uses"
 * without naming a version: rebuilt from the same tag as the release, so with the numbers it had then.
 * @param {{ tag: string, tree: string, rulesDir: string, project: string }} d the release (materialise's)
 * @param {string} project @param {string} name the object, plain names (design.mjs objectSets has checked them)
 */
export function inRelease(d, project, name) {
  const [plain, variant] = String(name).split(':');
  plainName(project, 'project name');
  plainName(plain, 'object name');
  const t = treeOf(d.tag, d.tree);
  objectFrom(t, project, plain, d.tag);
  const at = (f) => path.join(d.tree, 'projects', project, f);
  return {
    project,
    name: plain,
    js: at(`objects/${plain}.js`),
    json: at(`objects/${plain}.json`),
    dir: paths.project(project),
    rulesDir: d.rulesDir,
    layoutsDir: at('layouts'),
    tag: d.tag,
    tree: d.tree,
    ...(variant ? { variant } : {}),
  };
}

// ---------- what changed: compare() is @rulecad/versions' (exported above) ----------

// The board engine's identity: all its code, and the versions of the libraries that route, place and check a board. A
// board's release tag records it ("engine: …"), and the build cache keys boards on it.
/**
 * A package's version, from the package.json above its entry point (some packages do not export their package.json);
 * from: where to look from, for another package's dependency.
 */
export function packageVersion(name, from = import.meta.url) {
  for (let dir = path.dirname(resolveFrom(name, from)); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const f = path.join(dir, 'package.json');
    if (host.exists(f)) {
      const pj = JSON.parse(host.readText(f));
      if (pj.name === name) return pj.version;
    }
  }
  return '';
}
const ENGINE_LIBS = [
  '@tscircuit/capacity-autorouter',
  '@tscircuit/footprinter',
  '@tscircuit/checks',
  'schematic-symbols',
];
/**
 * The libraries that route, place and check a board, each with its version, as the engine's identity records them. A
 * library pcb names as a peer (the autorouter, installed on its own beside pcb, and only for boards that leave
 * connections to it) is recorded at the version pcb names: pcb routes with that version and no other (its loadRouter
 * refuses another), so the identity, and with it every cached board and the engine a release records, is the same
 * whether the autorouter is installed or not. The others are pcb's own dependencies, recorded as installed.
 * @param {string} [pcb] where @rulecad/pcb's entry point is (a file URL)
 * @param {(name: string, from: string) => string} [version] a library's installed version (a test passes its own)
 * @returns {string}
 */
export function engineLibs(pcb = import.meta.resolve('@rulecad/pcb'), version = packageVersion) {
  const peers = JSON.parse(fs.readFileSync(new URL('package.json', pcb), 'utf8')).peerDependencies || {};
  return ENGINE_LIBS.map((n) => `${n}@${peers[n] ?? version(n, pcb)}`).join(' ');
}
const engineHash = (code) =>
  crypto.createHash('sha256').update(`${code.trimEnd()}\n${engineLibs()}`).digest('hex').slice(0, 16);
// The board engine's code: @rulecad/pcb's modules, every one in its folders too (vendor/ holds the Gerber writer it
// ships, as .js), and @rulecad/smooth's, which a board's build runs too (smoothing its tracks, finishing them), and
// the shared geometry both take from @rulecad/fea (geom.mjs): a change to any of them is a change to what a board
// builds, so it must miss the cache. Each file is named with its text, so a module moved from one folder to another is
// a change too. Not their tests (test.mjs, test/, *.test.mjs), nor a dot-file (a test's scratch module, there for a
// moment), nor anything under node_modules.
/**
 * The files of a package that are the board engine's code, by their path from its folder, in order.
 * @param {string} dir the package's folder @returns {string[]}
 */
export const engineFiles = (dir) => {
  const out = [],
    walk = (sub) => {
      for (const e of fs
        .readdirSync(path.join(dir, sub), { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const file = sub ? `${sub}/${e.name}` : e.name;
        if (e.name.startsWith('.') || e.name === 'node_modules' || (e.isDirectory() && e.name === 'test')) continue;
        if (e.isDirectory()) walk(file);
        else if (/\.m?js$/.test(e.name) && e.name !== 'test.mjs' && !/\.test\.m?js$/.test(e.name)) out.push(file);
      }
    };
  walk('');
  return out;
};
const readText = (/** @type {string} */ file) => fs.readFileSync(file, 'utf8');
const sources = (dir, read) =>
  engineFiles(dir)
    .map((f) => `${f}\n${read(path.join(dir, f))}`)
    .join('\n');
// fea's geom.mjs as pcb finds it, or as smooth does where pcb has no @rulecad/fea of its own
const geomOf = (read, ...from) => {
  for (const f of from) {
    let file;
    try {
      file = resolveFrom('@rulecad/fea/geom', f);
    } catch {
      continue; // (not there for this one: the next)
    }
    return read(file);
  }
  return '';
};
/**
 * The board engine's identity: a hash of its code (engineFiles of @rulecad/pcb and @rulecad/smooth, and fea's
 * geom.mjs) and the libraries it routes with (engineLibs).
 * @param {(file: string) => string} [read] reads a file's text by its path (a test reads an edited copy)
 * @returns {string}
 */
export const engineId = (read = readText) => {
  const pcb = import.meta.resolve('@rulecad/pcb'),
    dir = path.dirname(fileURLToPath(pcb));
  const smooth = resolveFrom('@rulecad/smooth', pcb);
  return engineHash(`${sources(dir, read)}\n${sources(path.dirname(smooth), read)}\n${geomOf(read, pcb, smooth)}`);
};
// From a tag's message, or for releases before tags recorded it, from the engine's code in the repo at the tag
function taggedEngine(tag) {
  const m = git('tag', '-l', '--format=%(contents)', tag).match(/^engine: (\w+)$/m);
  if (m) return m[1];
  try {
    return engineHash(git('show', `${tag}:./lib/pcb.mjs`));
  } catch (e) {
    stalledAgain(e);
    return '';
  } // (the engine once lived in the workspace)
}

/**
 * Resolve a design as it is on disk, or as materialised from a release. refs: the numbers of objects it reads
 * (design.mjs objectSets), which a snapshot can't build itself. reads: the text of each file it read besides its own
 * (design.mjs readTexts), compared file by file by compare()
 */
export function snapshot(d, refs = {}, reads = null) {
  const object = readJson(d.json); // (the workspace's own files only where they really are inside it: host.mjs)
  // "printer" in uses: the printer its project names (a release's project as it was), as build reads it
  const named = (u) => ruleSetOf(u, d.project, d.tree ? path.join(d.tree, 'projects', d.project) : undefined);
  const printer = (object.uses || []).includes('printer') ? named('printer') : undefined;
  const sets = {
    ...(d.rulesDir
      ? Object.fromEntries(
          (object.uses || []).filter((u) => !u.includes('/')).map((u) => [named(u), loadRuleSet(named(u), d.rulesDir)]),
        )
      : {}),
    ...refs,
  };
  const layouts = Object.fromEntries(layoutNames(d, object).map((n) => [n, readLayout(d.project, n, d.layoutsDir)]));
  // A board is also made by the board engine (footprints, the router): which engine, as recorded at the release
  const engine = object.engine === 'pcb' ? (d.tag ? taggedEngine(d.tag) : engineId()) : null;
  return {
    object,
    entries: resolve(object, { sets, printer }).entries,
    js: readOwnText(d.js).replace(/\r\n/g, '\n'), // (git keeps \n; a Windows checkout may write \r\n)
    layouts,
    ...(engine != null ? { engine } : {}),
    ...(reads ? { reads } : {}),
  };
}

// ---------- prints log ----------
/**
 * The file a project's prints log is kept in: projects/<project>/prints.jsonl, one JSON object a line ({ date,
 * object, version, set, material, result, note }).
 */
export const printsFile = (d) => path.join(d.dir, 'prints.jsonl');
export function prints(d) {
  const f = printsFile(d);
  if (!host.exists(f)) return [];
  return readOwnText(f)
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((p) => !d.name || p.object === d.name);
}
