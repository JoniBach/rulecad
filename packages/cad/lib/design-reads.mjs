// What a sandboxed design read, as the tool itself works it out (issue #745). A design run in the sandbox shares its
// process with the runner that writes its reply, so it can change what the reply says, the list of files it imported
// among the rest (by wrapping JSON.stringify, say). That list decided when a kept build was stale, what a release
// records and commits, and which files the raw-number check reads: a helper that left itself out of it kept a build
// of what it made after it was replaced by a plain one. So the tool works the files out on its own side:
// - importsIn: the files of its project a design's code names by a path, and those files' in turn. Every import
//   written as a path is found, however the reply is changed, an import on a line that did not run too. An import
//   whose path is built as the design runs is not (no reading of the text finds that): the sandbox's import hooks
//   note each file of the project as it is reached, onto the runner's output where the design can't take a note back
//   (sandbox-hooks.mjs NOTE), and those notes are added (sandbox.mjs).
// - projectDigest: one hash of every file of the design's project, which is what the sandbox lets the design read
//   (sandbox.mjs readable): a kept build holds only while it is the same, so no file a design reaches, by whatever path
//   and whatever its reply says, can change without the build being made again. The cost: an edit to any file of a
//   project builds its sandboxed designs again, not only those that import it.
import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { host, readOwnText, readOwnBytes } from './host.mjs';
import { codeOnly } from './code-text.mjs';

// A file read as code, whose imports are followed: JavaScript, and TypeScript, which Node may run (raw-numbers.mjs)
const CODE = /\.[cm]?[jt]s$/i;
// An import by a path, as written: `from './box.js'`, `import './x.js'`, `import('./parts/y.js')`, `export … from '…'`
// (a path in back-quotes only where nothing is put into it)
const IMPORT_PATH = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"`])(\.\.?\/[^'"`\n$]*)\1/g;
// How many files the walks below read at most: a project past it has no build kept (its key could not be told)
const FILES_MOST = 20000,
  DEPTH_MOST = 32;
const inside = (dir, f) => {
  const rel = path.relative(dir, f);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
};

/**
 * The files of its project a design's code imports by a path, followed through each such file in turn (absolute
 * paths, sorted; the design's own file not among them). A file of a package kept in the project's node_modules is
 * left out, as the import hooks leave it (it changes with an install), and so is a path that isn't a file there.
 * @param {string} js the design's .js @param {string} project its project's folder
 * @returns {string[]}
 */
export function importsIn(js, project) {
  const found = new Set(),
    todo = [path.resolve(js)];
  while (todo.length && found.size < FILES_MOST) {
    const file = todo.pop();
    let text;
    try {
      text = readOwnText(file);
    } catch {
      continue; // (not there, or not a file: no import of the design's)
    }
    if (!CODE.test(file)) continue; // (data, such as a .json file: it imports nothing)
    for (const [, , spec] of codeOnly(text).matchAll(IMPORT_PATH)) {
      let to;
      try {
        to = fileURLToPath(new URL(spec, pathToFileURL(file)));
      } catch {
        continue;
      }
      if (
        !inside(project, to) ||
        path
          .relative(project, to)
          .split(path.sep)
          .some((s) => s.toLowerCase() === 'node_modules')
      )
        continue;
      if (to === path.resolve(js) || found.has(to) || !host.exists(to)) continue;
      found.add(to);
      todo.push(to);
    }
  }
  return [...found]
    .filter((f) => {
      try {
        readOwnText(f);
        return true;
      } catch {
        return false; // (a folder, or a link out: no file the design imported)
      }
    })
    .sort();
}

/**
 * One hash of every file of a project, by its path in the project and the hash of its bytes, or null where that can't
 * be told (a file that can't be read as the workspace's own, a folder nested too deep, more files than FILES_MOST):
 * a build is then not kept, nor a kept one used.
 * @param {string} project the project's folder @returns {string | null}
 */
export function projectDigest(project) {
  const all = [];
  const walk = (dir, rel, depth) => {
    if (depth > DEPTH_MOST) return false;
    let names;
    try {
      names = host.list(dir);
    } catch {
      return false;
    }
    for (const name of [...names].sort()) {
      const f = path.join(dir, name),
        r = rel ? `${rel}/${name}` : name;
      let bytes;
      try {
        bytes = readOwnBytes(f);
      } catch (e) {
        // (a folder: Node's file system says so, a workspace in memory has no such file but files under it)
        if (e.code === 'EISDIR' || (e.code === 'ENOENT' && host.exists(f))) {
          if (!walk(f, r, depth + 1)) return false;
          continue;
        }
        return false;
      }
      if (all.length >= FILES_MOST) return false;
      all.push([r, crypto.createHash('sha256').update(bytes).digest('hex')]);
    }
    return true;
  };
  if (!walk(path.resolve(project), '', 0)) return null;
  return crypto.createHash('sha256').update(JSON.stringify(all)).digest('hex');
}
