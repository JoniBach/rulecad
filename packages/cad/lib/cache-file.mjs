// The workspace's .cache/ folder, written and read one way (issue #633). Everything cad keeps there (builds, stages,
// routes, overlaps, the gears' contact, the finite elements' results, assembly orders, optimised shapes and their
// densities, recorded runs, links, the record of AGENTS.md) is written by writeCacheFile and, where it is JSON, read by
// readCacheJson. test/cache-writes.test.mjs holds every file of lib/ and bin/ to that.
//
// Two dangers. A workspace cloned from someone else may carry a .cache/ of its own, and a file there that is a link to a
// file elsewhere (the user's trust list, a file in their home) would be written through, overwritten with what the tool
// worked out: so a cache file is written only where it, and every folder between it and the workspace, is a plain file
// and plain folders, or not there yet (ownCacheFile); otherwise the result is simply not kept. And a run stopped part way
// through writing (Ctrl-C, a test's time running out, a full disc) would leave a file cut short that every later run
// failed to read: so a file is written whole beside its place and then renamed over it, which leaves either the old
// file or the new one, never part of one; and a kept file that does not read as JSON is a miss, removed and made again.
// The same guard (notOwn, writeOwnFile, removeOwnFolder) keeps the released versions lib/versions.mjs unpacks into the
// workspace's .versions/ folder (issue #696), where a link is refused aloud rather than passed over.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { host, nodeHost, cached } from './host.mjs';
import { WS } from './workspace.mjs';

/**
 * The first thing on the way from the workspace (root) down to `file` that the tool must not write, read or remove
 * through, or null when there is none: `file` itself when it is not inside root; else the first of it (a plain file,
 * not a link and not hard-linked to another name; with `folder`, a plain folder) and the folders between it and root
 * (plain folders) that is something else. What is not there yet is fine: it will be made as the tool's own. (A
 * junction on Windows is a link here too: Node's lstat says so.) The one guard for .cache/ (ownCacheFile) and for the
 * released versions in .versions/ (lib/versions.mjs), which a workspace cloned from someone else may both bring.
 * @param {string} file @param {string} [root] the workspace @param {{ folder?: boolean }} [options]
 * @returns {string | null}
 */
export function notOwn(file, root = WS, { folder = false } = {}) {
  const top = path.resolve(root);
  let p = path.resolve(file);
  if (!p.startsWith(top + path.sep)) return p;
  for (let first = true; p !== top; p = path.dirname(p), first = false) {
    let st;
    try {
      st = fs.lstatSync(p);
    } catch (e) {
      if (e.code === 'ENOENT') continue;
      return p;
    }
    if (first && !folder ? !(st.isFile() && st.nlink === 1) : !st.isDirectory()) return p;
  }
  return null;
}

/**
 * Whether the tool may write a cache file at `file`: it lies inside the workspace (root), and it and every folder on its
 * way down from there are a plain file (not a link, and not hard-linked to another name) and plain folders, or are not
 * there yet (notOwn). A workspace in memory has nothing on disk to follow, so any file of it is the tool's own.
 * @param {string} file @param {string} [root] the workspace @returns {boolean}
 */
export function ownCacheFile(file, root = WS) {
  if (host.name === 'memory') return true;
  return notOwn(file, root) === null;
}

/**
 * Write `text` to `file` on disk, whole or not at all, never through a link: where notOwn finds something on its way,
 * `refuse` is called with it (and throws) and nothing is written; else the folders are made, looked at again, and the
 * text written to a new file beside it (never one already there, nor a link) that is then renamed over it, which leaves
 * either the old file or the new one, never part of one.
 * @param {string} file @param {string} text @param {(bad: string) => never} refuse @param {string} [root] the workspace
 */
export function writeOwnFile(file, text, refuse, root = WS) {
  let bad = notOwn(file, root);
  if (bad) refuse(bad);
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  if ((bad = notOwn(file, root))) refuse(bad); // (the folders just made, looked at again)
  const temp = path.join(dir, `.${path.basename(file)}.${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(temp, text, { flag: 'wx' }); // (wx: a new file, never one that is there already, nor a link)
    fs.renameSync(temp, file);
  } catch (e) {
    fs.rmSync(temp, { force: true });
    throw e;
  }
}

/**
 * Remove the folder `dir` and all in it, only where it and the folders above it up to the workspace are plain folders
 * (notOwn): else `refuse` is called with what was found (and throws) and nothing is removed. A link inside the folder
 * is removed as a link, what it leads to left alone (Node's rm does not follow links).
 * @param {string} dir @param {(bad: string) => never} refuse @param {string} [root] the workspace
 */
export function removeOwnFolder(dir, refuse, root = WS) {
  const bad = notOwn(dir, root, { folder: true });
  if (bad) refuse(bad);
  fs.rmSync(dir, { recursive: true, force: true });
}

/**
 * Keep `text` in the cache file `file`, whole or not at all: only where ownCacheFile allows (a link, or a folder that is
 * a link, is left as it is and the text not kept), written by writeOwnFile. A cache that can't be written is only
 * slower, so nothing is thrown.
 * @param {string} file @param {string} text @returns {boolean} whether it was kept
 */
export function writeCacheFile(file, text) {
  try {
    if (!ownCacheFile(file)) return false;
    if (host.writeText !== nodeHost.writeText) {
      host.writeText(file, text); // (a host of another kind, a workspace in memory: what it writes is its own business)
      return true;
    }
    writeOwnFile(file, text, () => {
      throw new Error('not kept');
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove a cache file that is the tool's own (ownCacheFile): a link, or a file elsewhere, is left alone.
 * @param {string} file
 */
export function dropCacheFile(file) {
  try {
    if (ownCacheFile(file)) host.remove(file);
  } catch {
    // (left for another run: it is a miss each time until then)
  }
}

/**
 * A kept JSON file of the cache, or undefined when there is none to read: not there, a link out of the workspace
 * (host.mjs cached), or a file that does not read as JSON (cut short by a run that was stopped while writing it under an
 * older version of the tool, or spoiled since), which is removed so that it is made again.
 * @param {string} file @returns {any}
 */
export function readCacheJson(file) {
  if (!cached(file)) return undefined;
  let text;
  try {
    text = host.readText(file);
  } catch {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    dropCacheFile(file);
    return undefined;
  }
}
