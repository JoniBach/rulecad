// Releases as library calls: release an object, a project or a project's every changed object (a git commit and a tag
// each, lib/versions.mjs), and an object's or a project's history, each returning data. cad release and cad history
// print it (lib/cad-command.mjs); a program calls these itself. What has changed since a release, and a workspace's
// status, are lib/status.mjs's.
import fs from 'node:fs';
import path from 'node:path';
import { insideWorkspace } from './rules.mjs';
import { wsRoot, paths } from './workspace.mjs';
import { host, readJson, readOwnText, writesInMemory } from './host.mjs';
import { CadError } from './errors.mjs';
import { locate, locateIn, build, readObject } from './design.mjs';
import {
  git,
  gitAsByHand,
  tags,
  bump,
  bigger,
  newer,
  files,
  readsLine,
  prints,
  printsFile,
  engineId,
  keepsGit,
} from './versions.mjs';
import { checkObject } from './check.mjs';
import { rawNumbers, rawTexts } from './raw-numbers.mjs';
import { checkDesign, writeDesign, removeDesign } from './own-files.mjs';
import { setAt } from './jsonedit.mjs';
import { since, projectFile, KINDS } from './status.mjs';
import { stalledAgain } from './programs.mjs';

const today = () => new Date().toISOString().slice(0, 10);

// Only the design's own files (and its project's changelog and print log) may have uncommitted changes.
// A release commits only its own files, so other work in progress can stay as it is (another object, an assembly, the
// docs). What it can't release past is uncommitted shared code (lib/, bin/) or a rule or layout it uses: those would
// be in the build but not in the release.
// git names the files from the repository's root, which may be above the workspace (a workspace in a folder of a larger
// repository): only the workspace's own files are asked for (-- .), and named from the workspace.
function onlyChanged(allowed) {
  if (!keepsGit()) return; // (a dry run on another host: there is no git to ask, and a release is refused first)
  let porcelain, prefix;
  try {
    // (--ignore-submodules=dirty: a submodule's own git, with its own settings, is not asked what changed in it; a
    // submodule moved to another commit still counts)
    porcelain = git('status', '--porcelain', '--untracked-files=all', '--ignore-submodules=dirty', '--', '.');
    prefix = git('rev-parse', '--show-prefix');
  } catch (e) {
    if (/not a git repository/.test(e.stderr || e.message)) return; // (a dry run outside git: a release is refused first)
    throw e;
  }
  const dirty = porcelain
    .split('\n')
    .filter(Boolean)
    .map((l) => l.slice(3).replace(/^"|"$/g, ''))
    .map((f) => (f.startsWith(prefix) ? f.slice(prefix.length) : f));
  const shared = dirty.filter((f) => !allowed.includes(f) && /^(lib|bin)\//.test(f));
  if (shared.length)
    throw new Error(`commit shared code first (the release would build with it): ${shared.join(', ')}`);
}

// A release is a git commit and a tag, so before anything is written: git is there, the workspace is in a repository,
// and git has a name and email address to put on the commit. Each missing one is said in plain words, with what to run.
function releasable() {
  // (a workspace on another host than Node's file system, one in memory say, keeps no git: what git would commit and
  // tag are the files on disk, not the ones the host holds and the release checked, so none is made: versions.mjs keepsGit)
  if (!keepsGit())
    throw new CadError(
      'release.host',
      `not released: a release is kept in git (a commit and a tag) of the files on disk, and this workspace is held ${writesInMemory() || host.name === 'memory' ? 'in memory' : `by the ${host.name} host`}, which keeps no git. Save the workspace to disk, then release it there (cad release)`,
    );
  try {
    git('rev-parse', '--is-inside-work-tree');
  } catch (e) {
    stalledAgain(e); // (git stopped at its time limit is said as that, not as a folder that is no repository)
    if (e.code === 'ENOENT')
      throw new Error(
        'not released: a release is kept in git (a commit and a tag), and git is not installed on this computer. Install it (https://git-scm.com), then release again',
      );
    throw new Error(
      `not released: a release is kept in git (a commit and a tag), and ${wsRoot()} is not a git repository yet. Make it one and commit your designs (git init, then git add -A and git commit -m "My designs"), then release again`,
    );
  }
  try {
    git('var', 'GIT_AUTHOR_IDENT');
    git('var', 'GIT_COMMITTER_IDENT');
  } catch (e) {
    stalledAgain(e);
    throw new Error(
      'not released: git has no name and email address to put on the release. Run git config user.name "Your Name" and git config user.email "you@example.com" (add --global to use them in every repository), then release again',
    );
  }
}

// What git said when it refused, without its hints: the hook's own words, or git's reason
const gitSaid = (e) =>
  String(e.stderr || e.stdout || e.message)
    .split('\n')
    .map((l) => l.trim().replace(/^(fatal|error): /, ''))
    .filter((l) => l && !/^hint:/.test(l) && !/^Command failed/.test(l))
    .join('; ')
    .replace(/\.$/, '') || 'no reason given';

// The files a release is about to change, as they are now (null: not there yet), to put back if git refuses it
const keep = (list) => new Map(list.map((f) => [f, fs.existsSync(f) ? readOwnText(f) : null]));

// Commit the release's files and tag the commit. If git refuses either (a hook that fails, a tag that can't be
// signed), everything is put back as it was before the release: the commit (if it was made), what was staged, and the
// files in kept (its version and changelog), so that the release can simply be run again. With push, the commit and
// the tag are then pushed; trailer: a line git adds to the commit's message (--trailer).
function commitAndTag(list, subject, tag, message, kept, { push = false, trailer = null } = {}) {
  const head = (() => {
    try {
      return git('rev-parse', '--verify', '-q', 'HEAD');
    } catch (e) {
      stalledAgain(e);
      return null; // (a repository with no commit yet)
    }
  })();
  let index = null;
  try {
    index = git('write-tree'); // what is staged now, to stage again
  } catch (e) {
    stalledAgain(e); // (any other failure: an index git can't write as a tree; the release's files are unstaged instead)
  }
  let step = 'commit';
  try {
    gitAsByHand('add', '--', ...list);
    gitAsByHand('commit', '-q', '-m', subject, ...(trailer ? ['--trailer', trailer] : []), '--', ...list); // only these, whatever else is staged
    step = 'tag';
    gitAsByHand('tag', '-a', tag, '-m', message);
  } catch (e) {
    let undone = true;
    try {
      if (step === 'tag') head ? git('reset', '-q', '--soft', head) : git('update-ref', '-d', 'HEAD');
      if (index) git('read-tree', index);
      else if (head) git('reset', '-q', '--', ...list);
      else git('rm', '-q', '--cached', '--ignore-unmatch', '--', ...list);
    } catch {
      undone = false;
    }
    for (const [f, text] of kept) text == null ? removeDesign(f) : writeDesign(f, text); // (never through a link)
    throw new Error(
      `not released: git refused the release's ${step} (${gitSaid(e)}). ${
        undone
          ? 'Your files are as they were before the release'
          : `Your files are as they were before the release, but git's own record may not be: see git status${step === 'tag' ? ' and git log' : ''}`
      }. Put that right, then release again`,
    );
  }
  if (push)
    try {
      gitAsByHand('push', '-q', 'origin', 'HEAD');
      gitAsByHand('push', '-q', 'origin', tag);
    } catch (e) {
      throw new Error(
        `released and tagged ${tag} here, but not pushed: git said ${gitSaid(e)}. Push it when you can: git push --follow-tags`,
      );
    }
}

// Add a release's entry at the top of its project's changelog. An entry for the same name and version that was never
// committed (left by a release that went wrong part way) is replaced, never repeated. One that was committed is a real
// release and stays: an object named as its project (lamp/lamp) has entries headed as the project's own (lamp 0.1.0).
function changelog(dir, heading, message, reasons) {
  const f = path.join(dir, 'CHANGELOG.md');
  const same = `## ${heading.slice(0, heading.indexOf(' ('))} (`,
    logFile = path.relative(wsRoot(), f).split(path.sep).join('/');
  const entries = (text) => text.replace(/^# .*\n+/, '').split(/^(?=## )/m);
  const committed = new Map(); // heading -> how many committed entries have it
  try {
    for (const e of entries(git('show', `HEAD:./${logFile}`)))
      if (e.startsWith(same)) committed.set(e.split('\n')[0], (committed.get(e.split('\n')[0]) || 0) + 1);
  } catch (e) {
    stalledAgain(e); // (else no commit yet, or the changelog was never committed: every entry here is a leftover)
  }
  const old = fs.existsSync(insideWorkspace(f))
    ? entries(readOwnText(f))
        .filter((e) => {
          if (!e.startsWith(same)) return true;
          const h = e.split('\n')[0],
            n = committed.get(h) || 0;
          committed.set(h, n - 1);
          return n > 0;
        })
        .join('')
    : '';
  const entry = `## ${heading}\n\n${message}\n${reasons.length ? `\n${reasons.map((r) => `- ${r.text} (${r.kind})`).join('\n')}\n` : ''}`;
  writeDesign(f, `# ${path.basename(dir)} changelog\n\n${entry}\n${old}`); // (whole, never through a link: own-files.mjs)
  return logFile; // (git's terms: forward slashes)
}

/**
 * @typedef {{ message?: string, bump?: string, force?: boolean, dryRun?: boolean, push?: boolean, trailer?: string, all?: boolean }} ReleaseOptions
 *   message: what the release is (-m, needed); bump: patch, minor or major, at least what the changes need unless
 *   force; dryRun: say what would be released, write nothing; push: push the commit and tag; trailer: a line git adds
 *   to the commit (--trailer); all: for a project, release every object that changed first
 * @typedef {{ tag: string, kind: string, from: string | null, reasons: { kind: string, text: string }[], objects?: Record<string, string>, tagged: boolean, pushed: boolean }} Release
 *   one release: its tag, its kind, the version it follows (null: the first), why (each change and the release it
 *   needs), for a project the version of each of its objects; tagged: false for a dry run
 * @typedef {{ onPlan?: (r: Release) => void, onTagged?: (r: Release) => void }} ReleaseSteps
 *   told of each release as it is about to be made (before anything is written) and once it is tagged: cad release
 *   prints each as it goes
 */

const told = (steps, step, r) => steps[step]?.(r);

// One object: checked as cad check would check it, then its version written, its changelog, a commit and a tag
async function releaseObject(d, o, steps, { batch = false } = {}) {
  const message = o.message;
  if (!message || message === true) throw new Error('say what changed: -m "Wider slot for a looser fit"');
  const object = readObject(d),
    b = await build(d);
  // What cad check would fail (lib/check.mjs checkObject, a board's checks included), the raw numbers named one by one
  const numbers = rawNumbers(d, b),
    raw = rawTexts(numbers),
    fails = (await checkObject(d, b, { raw: numbers })).findings.filter(
      (r) => r.level === 'fail' && r.code !== 'lint.numbers',
    );
  if (raw.length || fails.length)
    throw new Error(`fix the check first: ${[...raw, ...fails.map((f) => f.text)].join('; ')}`);
  let { last, kind, reasons } = await since(d);
  if (!kind) throw new Error(`nothing has changed since ${last.version}`);
  const asked = o.bump;
  if (asked && last) {
    if (!KINDS.includes(asked)) throw new Error('--bump is major, minor or patch');
    if (bigger(asked, kind) !== asked && !o.force)
      throw new Error(
        `the changes need at least a ${kind} release (${reasons
          .filter((r) => r.kind === kind)
          .map((r) => r.text)
          .join('; ')}); --force to override`,
      );
    kind = asked;
  }
  const version = last ? bump(last.version, kind) : object.version || '0.1.0';
  const tag = `${d.project}/${d.name}@${version}`;
  /** @type {Release} */
  const r = { tag, kind, from: last ? last.version : null, reasons, tagged: false, pushed: false };
  told(steps, 'onPlan', r);
  if (o.dryRun) return r;
  const allowed = [
    ...files(d, object, b),
    `projects/${d.project}/CHANGELOG.md`,
    path.relative(wsRoot(), printsFile(d)).split(path.sep).join('/'),
  ];
  if (!batch) {
    releasable(); // releaseAll checked these first
    onlyChanged(allowed);
  }
  const kept = keep([d.json, path.join(d.dir, 'CHANGELOG.md')]);
  for (const f of kept.keys()) checkDesign(f); // (both held to the guard before either is written: own-files.mjs)
  writeDesign(d.json, setAt(readOwnText(d.json), ['version'], version)); // the object's own version (added, if it had none), nothing else
  const log = changelog(d.dir, `${d.name} ${version} (${kind}), ${today()}`, message, reasons);
  // (the tag records what the build read besides the design's own files: lib/versions.mjs readsLine)
  const notes = [b.circuit ? `engine: ${engineId()}` : '', readsLine(b)].filter(Boolean);
  commitAndTag(
    [...files(d, object, b), log].filter((f) => fs.existsSync(path.join(wsRoot(), f))),
    `${tag}: ${message}`,
    tag,
    `${kind}: ${message}${notes.length ? `\n\n${notes.join('\n')}` : ''}`,
    kept,
    o,
  );
  Object.assign(r, { tagged: true, pushed: !!o.push });
  told(steps, 'onTagged', r);
  return r;
}

// A project: the versions of its objects (each released, with nothing changed since), its version and changelog
async function releaseProject(project, o, steps) {
  const message = o.message;
  if (!message || message === true) throw new Error('say what this release is: -m "First full set"');
  const dir = paths.project(project),
    pj = projectFile(project);
  const p = readJson(pj),
    manifest = {};
  for (const name of p.objects ?? []) {
    const d = locateIn(project, name, `projects/${project}/project.json, its "objects"`),
      s = await since(d);
    if (!s.last) throw new Error(`${name} has no release yet: cad release ${project}/${name} -m "…"`);
    if (s.kind) throw new Error(`${name} has changes since ${s.last.version}: release it first`);
    manifest[name] = s.last.version;
  }
  const last = tags(project).at(-1);
  let kind = 'first',
    reasons = [];
  if (last) {
    const before = JSON.parse(
      git('cat-file', '-p', `refs/tags/${last.tag}`)
        .split('\n\n')
        .slice(1)
        .join('\n\n')
        .split('\n')
        .find((l) => l.startsWith('{')) || '{}',
    );
    for (const [name, v] of Object.entries(manifest)) {
      if (!before[name]) reasons.push({ kind: 'minor', text: `${name} ${v} added` });
      else if (before[name] !== v) {
        const k = tags(project, name)
          .filter((t) => newer(t.version, before[name]) && !newer(t.version, v))
          .reduce((m, t) => bigger(m, t.kind === 'first' ? 'patch' : t.kind || 'patch'), 'patch');
        reasons.push({ kind: k, text: `${name} ${before[name]} → ${v}` });
      }
    }
    for (const name of Object.keys(before))
      if (!manifest[name]) reasons.push({ kind: 'major', text: `${name} removed` });
    if (!reasons.length) throw new Error(`nothing has changed since ${project}@${last.version}`);
    kind = reasons.reduce((k, r) => bigger(k, r.kind), 'patch');
  }
  const version = last ? bump(last.version, kind) : p.version || '0.1.0';
  /** @type {Release} */
  const r = {
    tag: `${project}@${version}`,
    kind,
    from: last ? last.version : null,
    reasons,
    objects: manifest,
    tagged: false,
    pushed: false,
  };
  told(steps, 'onPlan', r);
  if (o.dryRun) return r;
  releasable();
  onlyChanged([
    `projects/${project}/project.json`,
    `projects/${project}/CHANGELOG.md`,
    `projects/${project}/prints.jsonl`,
  ]);
  const kept = keep([pj, path.join(dir, 'CHANGELOG.md')]);
  for (const f of kept.keys()) checkDesign(f); // (both held to the guard before either is written: own-files.mjs)
  // The release's version and the versions of its objects (fields of the project schema), the rest of the file as it was
  writeDesign(pj, setAt(setAt(readOwnText(pj), ['version'], version), ['release'], manifest)); // (never through a link)
  const log = changelog(dir, `${project} ${version} (${kind}), ${today()}`, message, reasons);
  commitAndTag(
    [`projects/${project}/project.json`, log],
    `${project}@${version}: ${message}`,
    `${project}@${version}`,
    `${kind}: ${message}\n\n${JSON.stringify(manifest)}`,
    kept,
    o,
  );
  Object.assign(r, { tagged: true, pushed: !!o.push });
  told(steps, 'onTagged', r);
  return r;
}

// Every object in a project that changed, then the project: the tree may hold changes only to their files.
async function releaseAll(project, o, steps) {
  const pj = readJson(projectFile(project));
  const changed = [];
  for (const n of pj.objects ?? []) {
    const d = locateIn(project, n, `projects/${project}/project.json, its "objects"`);
    if ((await since(d)).kind) changed.push(d);
  }
  const allowed = new Set([
    `projects/${project}/project.json`,
    `projects/${project}/CHANGELOG.md`,
    `projects/${project}/prints.jsonl`,
  ]);
  for (const d of changed) for (const f of files(d, readObject(d), await build(d))) allowed.add(f);
  if (!o.dryRun) releasable(); // (before any object is released)
  onlyChanged([...allowed]);
  const out = [];
  for (const d of changed) out.push(await releaseObject(d, o, steps, { batch: true }));
  if (!o.dryRun) out.push(await releaseProject(project, o, steps));
  return out;
}

/**
 * Release an object (<project>/<object>: its version and changelog written, committed and tagged), a project (<project>:
 * the versions of its objects, each released already), or with all a project's every changed object and then the
 * project. Every check runs before anything is written; with dryRun nothing is.
 * @param {string} ref <project>/<object> or <project>
 * @param {ReleaseOptions} options @param {ReleaseSteps} [steps]
 * @returns {Promise<{ releases: Release[] }>} the releases made (or, with dryRun, that would be), in order
 */
export async function release(ref, options, steps = {}) {
  const o = options || {};
  if (String(ref).includes('/')) return { releases: [await releaseObject(locate(ref), o, steps)] };
  return { releases: o.all ? await releaseAll(ref, o, steps) : [await releaseProject(ref, o, steps)] };
}

/**
 * An object's or a project's releases, newest first: for an object each with the prints logged of it (cad printed), and
 * what is unreleased; for a project its releases. (What was measured against what was predicted, the ledger, is
 * measured.mjs's readLedger.)
 * @param {string} ref <project>/<object> or <project>
 * @returns {Promise<{ object: string, unreleased: { kind: string, reasons: { kind: string, text: string }[] } | null, releases: object[] } | { project: string, releases: object[] }>}
 */
export async function history(ref) {
  const [project, name] = String(ref).split('/');
  if (!name) return { project, releases: tags(project).reverse() };
  const d = locate(ref),
    done = prints(d);
  const s = await since(d);
  return {
    object: ref,
    unreleased: s.kind && s.last ? { kind: s.kind, reasons: s.reasons } : null,
    releases: tags(d.project, d.name)
      .reverse()
      .map((t) => ({ ...t, prints: done.filter((x) => x.version === t.version) })),
  };
}
