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
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { host, nodeHost, cached } from './host.mjs';
import { WS } from './workspace.mjs';

/**
 * Whether the tool may write a cache file at `file`: it lies inside the workspace (root), and it and every folder on its
 * way down from there are a plain file (not a link, and not hard-linked to another name) and plain folders, or are not
 * there yet. A workspace in memory has nothing on disk to follow, so any file of it is the tool's own.
 * @param {string} file @param {string} [root] the workspace @returns {boolean}
 */
export function ownCacheFile(file, root = WS) {
  if (host.name === 'memory') return true;
  const top = path.resolve(root);
  let p = path.resolve(file);
  if (!p.startsWith(top + path.sep)) return false;
  for (let first = true; p !== top; p = path.dirname(p), first = false) {
    let st;
    try {
      st = fs.lstatSync(p);
    } catch (e) {
      if (e.code === 'ENOENT') continue;
      return false;
    }
    if (first ? !(st.isFile() && st.nlink === 1) : !st.isDirectory()) return false;
  }
  return true;
}

/**
 * Keep `text` in the cache file `file`, whole or not at all: only where ownCacheFile allows (a link, or a folder that is
 * a link, is left as it is and the text not kept), written to a new file beside it that is then renamed over it. A
 * cache that can't be written is only slower, so nothing is thrown.
 * @param {string} file @param {string} text @returns {boolean} whether it was kept
 */
export function writeCacheFile(file, text) {
  try {
    if (!ownCacheFile(file)) return false;
    if (host.writeText !== nodeHost.writeText) {
      host.writeText(file, text); // (a host of another kind, a workspace in memory: what it writes is its own business)
      return true;
    }
    const dir = path.dirname(file);
    fs.mkdirSync(dir, { recursive: true });
    if (!ownCacheFile(file)) return false; // (the folders just made, checked again)
    const temp = path.join(dir, `.${path.basename(file)}.${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`);
    try {
      fs.writeFileSync(temp, text, { flag: 'wx' }); // (wx: a new file, never one that is there already, nor a link)
      fs.renameSync(temp, file);
    } catch (e) {
      fs.rmSync(temp, { force: true });
      throw e;
    }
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
