// What a sandboxed design read, as the tool itself works it out (issue #745). A design run in the sandbox shares its
// process with the runner that writes its reply, so it can change what the reply says, the list of files it imported
// among the rest (by wrapping JSON.stringify, say). That list decided when a kept build was stale, what a release
// records and commits, and which files the raw-number check reads: a helper that left itself out of it kept a build
// of what it made after it was replaced by a plain one. So the tool works the files out on its own side:
// - importsIn: the files of its project a design's code names by a path, and those files' in turn. Every import
//   written as a path is found, however the reply is changed, an import on a line that did not run too. An import
//   whose path is built as the design runs is not (no reading of the text finds that): the sandbox's import hooks
//   note each file of the project as it is reached, on a pipe of their own the design has no way to (sandbox-hooks.mjs
//   NOTES_FD), and those notes are added (sandbox.mjs).
// - projectDigest: one hash of every file of the design's project, the only project the sandbox lets it read
//   (sandbox.mjs readable) and the files of its own the import hook lets it import: a kept build holds only while it
//   is the same, so no file a design imports, by whatever path and whatever its reply says, can change without the
//   build being made again (cad's own assembly and plate files are taken by their names alone: projectDigest's note
//   says why). The cost: an edit to any file of a
//   project builds its sandboxed designs again, not only those that import it.
import crypto from '#crypto';
import fs from '#fs';
import path from '#path';
import { pathToFileURL, fileURLToPath } from '#url';
import { host, readOwnText, hashOwnFile } from './host.mjs';
import { codeOnly } from './code-text.mjs';

// A file read as code, whose imports are followed: JavaScript, and TypeScript, which Node may run (raw-numbers.mjs)
const CODE = /\.[cm]?[jt]s$/i;
// An import by a path, as written: `from './box.js'`, `import './x.js'`, `import('./parts/y.js')`, `export … from '…'`
// (a path in back-quotes only where nothing is put into it)
const IMPORT_PATH = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"`])(\.\.?\/[^'"`\n$]*)\1/g;
// How many files the walks below read at most: a project past it has no build kept (its key could not be told)
const FILES_MOST = 20000,
  DEPTH_MOST = 32;
// How many bytes projectDigest reads at most, of one file and of them all (each build reads them twice): a project past
// either has no build kept, rather than a check that reads gigabytes, or a file that would never end, every time
const FILE_BYTES_MOST = 2 ** 28,
  BYTES_MOST = 2 ** 30;
// Whether a path on the disk is neither a file nor a folder: a named pipe (a FIFO) waits for a writer that never comes,
// so reading one would stop cad for good, and a project from someone else may hold one (an archive can). Such a
// thing is never read: an import of it is none of the design's files, and a project holding one keeps no build. (A
// path that isn't on the disk, as in a workspace kept in memory, is left to the host to read.)
const special = (f) => {
  try {
    const s = fs.statSync(f);
    return !s.isFile() && !s.isDirectory();
  } catch {
    return false;
  }
};
const notSpecial = (f) => {
  if (special(f)) throw Object.assign(new Error(`${f} is neither a file nor a folder`), { code: 'ENOTFILE' });
  return f;
};
// Whether a path is a plain file as it stands, not a folder or a link (to either). A path that isn't on the disk, as in
// a workspace kept in memory, which has no links, is a file where the host has it and nothing under it.
const plainFile = (f) => {
  try {
    return fs.lstatSync(f).isFile();
  } catch (e) {
    return e.code === 'ENOENT' && host.exists(f) && !host.list(f).length;
  }
};
/**
 * A path where it really is, or as it is where that can't be told (a workspace kept in memory has no links).
 * @param {string} f @returns {string}
 */
export const realOf = (f) => {
  try {
    return fs.realpathSync(f);
  } catch {
    return f;
  }
};
const inside = (dir, f) => {
  const rel = path.relative(dir, f);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
};

/**
 * The files of its project a design's code imports by a path, followed through each such file in turn (absolute
 * paths, sorted; the design's own file not among them). A file of a package kept in the project's node_modules is
 * left out, as the import hooks leave it (it changes with an install), and so is a path that isn't a file there.
 * Each import is found as Node finds it, from where the file that names it really is: a design file that is a link to
 * another of its project (objects/tray.js to objects/sub/real.js) imports what is beside that file, not beside the
 * link (issue #762). The paths are given in the project as named.
 * @param {string} js the design's .js @param {string} project its project's folder
 * @returns {string[]}
 */
export function importsIn(js, project) {
  const top = path.resolve(project),
    realTop = realOf(top),
    self = realOf(path.resolve(js)),
    found = new Set(),
    todo = [self];
  while (todo.length && found.size < FILES_MOST) {
    const file = todo.pop();
    if (!CODE.test(file)) continue; // (data, such as a .json file: it imports nothing, and isn't read here)
    let text;
    try {
      text = readOwnText(notSpecial(file));
    } catch {
      continue; // (not there, or not a file: no import of the design's)
    }
    for (const [, , spec] of codeOnly(text).matchAll(IMPORT_PATH)) {
      let to;
      try {
        to = fileURLToPath(new URL(spec, pathToFileURL(file)));
      } catch {
        continue;
      }
      if (!host.exists(to)) continue;
      to = realOf(to); // (a helper that is a link imports from where it really is, as Node has it)
      if (
        !inside(realTop, to) ||
        path
          .relative(realTop, to)
          .split(path.sep)
          .some((s) => s.toLowerCase() === 'node_modules')
      )
        continue;
      if (to === self || found.has(to)) continue;
      found.add(to);
      todo.push(to);
    }
  }
  return [...found]
    .filter((f) => {
      try {
        readOwnText(notSpecial(f));
        return true;
      } catch {
        return false; // (a folder, or a link out: no file the design imported)
      }
    })
    .map((f) => path.join(top, path.relative(realTop, f)))
    .sort();
}

/**
 * One hash of every file of a project, by its path in the project and the hash of its bytes, or null where that can't
 * be told (a file that can't be read as the workspace's own, or isn't a file, a folder nested too deep, more files than
 * FILES_MOST, more bytes than FILE_BYTES_MOST in one or BYTES_MOST in all):
 * a build is then not kept, nor a kept one used. With `ownWrites`, what cad writes in the project itself is taken by
 * its name alone, not what it holds: each plain file (not a folder, not a link) whose name ends in .json directly in
 * its assemblies/ folder (an assembly, or a plate it packed), so a plate packed again or an assembly edited does not
 * make every part's build new. One that appears or goes does: there are ways to tell whether it is there that only
 * Node's own look-up can answer. Taking them by name is sound only while a design can't read what they hold: an import
 * of one is refused (sandbox-hooks.mjs ownWrite), and process's ways to read a file past the import hook are shut
 * (sandbox-lock.mjs shutProcess), and so is the way through a package the design imports: the WASM shapes and
 * flexures load (manifold-3d) is loaded before the design runs (sandbox-run.mjs, issue #779), so no option a design
 * sets can lead it to such a file.
 * @param {string} project the project's folder
 * @param {{ ownWrites?: boolean }} [options]
 * @returns {string | null}
 */
export function projectDigest(project, { ownWrites = false } = {}) {
  const all = [];
  let bytes = 0;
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
      // (only that folder, by that name, as cad writes it, and only plain files with those names in it: a subfolder,
      // node_modules, a helper, or a folder or link named as such a file, is the design's to import, and is walked or
      // hashed as anywhere else; the walk reaches assemblies/ only where it is a folder, never a link. The name is
      // kept, without what the file holds: a design may find out whether such a file is there, by some way the sandbox
      // can refuse only once Node has looked, so one that appears or goes makes its build again)
      if (ownWrites && rel === 'assemblies' && name.endsWith('.json') && plainFile(f)) {
        if (all.length >= FILES_MOST) return false;
        all.push([r, null]);
        continue;
      }
      let h;
      try {
        h = hashOwnFile(notSpecial(f), FILE_BYTES_MOST);
      } catch (e) {
        // (a folder: Node's file system says so, a workspace in memory has no such file but files under it)
        if (e.code === 'EISDIR' || (e.code === 'ENOENT' && host.exists(f))) {
          if (!walk(f, r, depth + 1)) return false;
          continue;
        }
        return false;
      }
      bytes += h.size;
      if (all.length >= FILES_MOST || bytes > BYTES_MOST) return false;
      all.push([r, h.hash]);
    }
    return true;
  };
  if (!walk(path.resolve(project), '', 0)) return null;
  return crypto.createHash('sha256').update(JSON.stringify(all)).digest('hex');
}

// The node_modules folders inside a project (absolute paths, sorted), or null where its folders can't all be walked
// (nested past DEPTH_MOST, or more than FILES_MOST names). A design may import a file of one by a path
// ('./node_modules/x/y.js', or one built as it runs), or a copy of an allowed package kept there, and the import hooks
// note neither (a package's files are not the design's own: sandbox-hooks.mjs tell), so designCode takes every file of
// them. Only names are read here, never a file (a file, a named pipe among them, can't be listed).
function packageFolders(project) {
  const found = [];
  let seen = 0;
  const walk = (dir, depth) => {
    if (depth > DEPTH_MOST) return false;
    let names;
    try {
      names = host.list(dir);
    } catch (e) {
      return e.code === 'ENOTDIR'; // (a file: nothing under it)
    }
    for (const name of names) {
      if (++seen > FILES_MOST) return false;
      const f = path.join(dir, name);
      if (name.toLowerCase() === 'node_modules') found.push(f);
      else if (!walk(f, depth + 1)) return false;
    }
    return true;
  };
  return walk(path.resolve(project), 0) ? found.sort() : null;
}

/**
 * A design's code as the tool reads it, for the stages and routes it hands back from the sandbox (issue #746): one
 * hash of the design's own file and of each file of its project its code imports by a path (importsIn), by its path
 * in the project and the hash of its bytes, and of every file in a node_modules folder of its project (projectDigest
 * of each: what the design may import there is noted by no one), with the list of the imported files (paths in the
 * project, forward slashes, sorted; none in node_modules). Null where one of them can't be read as the workspace's own
 * file. A sandboxed design's stages are kept for that hash alone, so a design that is changed, or whose helper is,
 * never reads what the one before handed back.
 * @param {string} js the design's .js @param {string} project its project's folder
 * @returns {{ digest: string, imports: string[] } | null}
 */
export function designCode(js, project) {
  const rel = (f) => path.relative(path.resolve(project), f).split(path.sep).join('/'),
    imports = importsIn(js, project),
    packages = packageFolders(project),
    h = crypto.createHash('sha256');
  if (!packages) return null;
  try {
    for (const f of [path.resolve(js), ...imports])
      h.update(`${rel(f)}\0${hashOwnFile(notSpecial(f), FILE_BYTES_MOST).hash}\n`);
  } catch {
    return null;
  }
  for (const dir of packages) {
    const all = projectDigest(dir);
    if (!all) return null;
    h.update(`${rel(dir)}/\0${all}\n`);
  }
  return { digest: h.digest('hex'), imports: imports.map(rel) };
}
