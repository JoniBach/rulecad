// A workspace's status, as data: its projects, and for each of their objects its last release and what has changed
// since. cad status prints it; a program (an editor, a web page) calls status() and since() itself, on any host
// (host.mjs: a workspace in memory too, which keeps no releases, so every object of it is unreleased).
import path from 'node:path';
import { wsRoot, paths } from './workspace.mjs';
import { host, readJson } from './host.mjs';
import { isPlainName } from './names.mjs';
import { locateIn, readObject, objectSets, readTexts } from './design.mjs';
import { tags, materialise, snapshot, compare } from './versions.mjs';

/** The kinds of release, smallest first. */
export const KINDS = ['patch', 'minor', 'major'];

// A design as it is (or as a release has it), resolved with the objects it reads and the files it read besides its own
const snap = async (d, reads) =>
  snapshot(d, (await objectSets(d, readObject(d))).sets, reads ? readTexts(d, reads) : null);

/**
 * An object's unreleased changes: compared with its last release. A design that reads other objects is resolved with
 * their numbers (each side with the objects it named then: a release with them as its tag holds them). The files it
 * read besides its own (`reads`, as the release recorded them: its helpers, and the rule sets v.fixings and v.frames
 * read) are compared file by file, the design now with the same files as the release, so an edited helper or thread
 * set counts as a change.
 * @param {{ project: string, name: string, [k: string]: any }} d the object (design.mjs locate)
 * @returns {Promise<{ last: { version: string, tag: string, date: string, kind: string, message: string } | null, kind: string | null, reasons: { kind: string, text: string }[] }>}
 *   kind: 'first' when it has no release yet, null when nothing has changed, else the release the changes need
 */
export async function since(d) {
  const last = tags(d.project, d.name).at(-1);
  if (!last) return { last: null, kind: 'first', reasons: [] };
  const was = materialise(d, last.version);
  return { last, ...compare(await snap(was, was.reads), await snap(d, was.reads)) };
}

/**
 * Compare two releases of an object, or a release with the object as it is now (to: null).
 * @param {{ project: string, name: string, [k: string]: any }} d the object (design.mjs locate)
 * @param {string} from a version @param {string | null} [to] a version, or null for now
 * @returns {Promise<{ object: string, from: string, to: string | null, kind: string | null, reasons: { kind: string, text: string }[] }>}
 */
export async function diff(d, from, to = null) {
  if (!from) throw new Error('usage: cad diff <project>/<object> <from> [<to>]');
  const A = materialise(d, from),
    B = to ? materialise(d, to) : d;
  const r = compare(await snap(A, A.reads), await snap(B, B.reads || A.reads));
  return { object: `${d.project}/${d.name}`, from, to: to || null, kind: r.kind || null, reasons: r.reasons };
}

/**
 * The workspace's projects: the folders under projects/ that hold a project.json (not a stray file, such as
 * .DS_Store), sorted. A folder whose name isn't plain is not a project the tool can name.
 * @returns {string[]}
 */
export const projects = () =>
  host
    .list(paths.projects)
    .filter((p) => isPlainName(p) && host.exists(path.join(paths.project(p), 'project.json')))
    .sort();

/**
 * A project's project.json, or a plain word that there's no such project (and which there are).
 * @param {string} project @returns {string} the file
 */
export function projectFile(project) {
  const pj = path.join(paths.project(project), 'project.json');
  if (!host.exists(pj)) {
    const have = projects();
    throw new Error(
      `no project "${project}"${have.length ? ` (projects: ${have.join(', ')})` : ': cad new <project>/<object> starts one'}`,
    );
  }
  return pj;
}

/**
 * The designs in a project's objects/ folder that its project.json does not name in "objects": each a pair of files,
 * <name>.js and <name>.json, with a plain name (a helper module with no .json beside it, or a .json with no .js, is not
 * a design). Sorted. Before issue #442 cad status left them out without a word, so a project showed only some of what
 * it holds.
 * @param {string} project @param {string[]} listed the names project.json gives (a variant, name:variant, counts as
 *   its design) @returns {string[]}
 */
export function unlisted(project, listed) {
  const dir = path.join(paths.project(project), 'objects'),
    files = new Set(host.list(dir)),
    named = new Set(listed.map((n) => String(n).split(':')[0]));
  return [...files]
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -'.json'.length))
    .filter((n) => isPlainName(n) && files.has(`${n}.js`) && !named.has(n))
    .sort();
}

/**
 * The status of one project, or of every project in the workspace: each with its version and its objects, each object
 * with its last release and what has changed since (since()), and the designs in its objects/ folder that project.json
 * does not list (unlisted()).
 * @param {string | null} [project] one project, or null for all
 * @returns {Promise<{ workspace: string, projects: { project: string, version: string | null, objects: { name: string, last: string | null, kind: string | null, reasons: { kind: string, text: string }[] }[], unlisted: string[] }[] }>}
 *   kind as since() gives it: 'first' unreleased, null up to date, else the release the changes need
 */
export async function status(project = null) {
  const out = [];
  for (const p of project ? [project] : projects()) {
    const pj = readJson(projectFile(p)),
      objects = [];
    for (const name of pj.objects || []) {
      const s = await since(locateIn(p, name, `projects/${p}/project.json, its "objects"`));
      objects.push({ name, last: s.last ? s.last.version : null, kind: s.kind, reasons: s.reasons });
    }
    out.push({ project: p, version: pj.version || null, objects, unlisted: unlisted(p, pj.objects || []) });
  }
  return { workspace: wsRoot(), projects: out };
}
