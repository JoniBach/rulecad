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
//
// And the whole of .cache/ is held to a size (issue #513): 4 GB unless cad.config.json's "cacheSize" (megabytes, or
// $CAD_CACHE_SIZE) says otherwise. Before a run writes its first cache file, and again each time it has written a tenth
// of that since, the files least lately used go until what is left and the new file come to nine tenths of it; so the
// run's writes in between keep it under the whole. What takes minutes to make again goes last: an optimised layout and
// its densities (.cache/optimise, .cache/densities). A file a run is still writing, a file directly in .cache/ (the
// overlaps, the links, the record of AGENTS.md: small, and some are records), and anything through a link is left.
//
// And a kept result is cad's own, made for this user on this machine, or it is not read at all (issue #708). Each file is
// named by a hash of what it was made from, which anyone with the same version of cad can work out: so a workspace that
// arrives with a .cache/ (an archive, a shared folder, a repository with .cache/ committed) could carry a print check's
// findings that say a part prints clean, or a built shape that is not what its design draws, under the very name cad
// looks up. So every file cad keeps starts with a line that vouches for it (sealKept): a hash of the rest of the file and
// a keyed hash (HMAC) of that and of the file's path in the workspace, made with a key of this user's own. The key is made
// once, at random, and kept outside every workspace: in ~/.config/rulecad/cache-key, beside the trust list, or in the file
// $CAD_CACHE_KEY names (cacheKey). A file whose line was made with another key, or whose text has changed since, or that
// has been moved to another name, or that has no such line (made by an older cad), is a miss: removed and made again.
// The key never goes to a design's sandbox: the tool checks the stages and the routes a sandboxed design may read before
// it starts the design, and hands it only a hash of each one's text to compare (keptHeads, kept.mjs keptText).
import fs from '#fs';
import { env as ENV } from './env.mjs';
import { fromHex, utf8Length } from './bytes.mjs';
import os from '#os';
import path from '#path';
import crypto from '#crypto';
import { host, defaultHost, cached, writesInMemory } from './host.mjs';
import { wsRoot, workspace, config } from './workspace.mjs';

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
export function notOwn(file, root = wsRoot(), { folder = false } = {}) {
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
 * there yet (notOwn). A workspace in memory has nothing on disk to follow, so any file of it is the tool's own: only
 * where the host writes to memory alone (host.mjs writesInMemory), never by its name.
 * @param {string} file @param {string} [root] the workspace @returns {boolean}
 */
export function ownCacheFile(file, root = wsRoot()) {
  if (writesInMemory()) return true; // (memoryHost's own writers, not a host that only calls itself 'memory': host.mjs)
  return notOwn(file, root) === null;
}

/**
 * Write `text` to `file` on disk, whole or not at all, never through a link: where notOwn finds something on its way,
 * `refuse` is called with it (and throws) and nothing is written; else the folders are made, looked at again, and the
 * text written to a new file beside it (never one already there, nor a link) that is then renamed over it, which leaves
 * either the old file or the new one, never part of one.
 * @param {string} file @param {string} text @param {(bad: string) => never} refuse @param {string} [root] the workspace
 */
export function writeOwnFile(file, text, refuse, root = wsRoot()) {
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
export function removeOwnFolder(dir, refuse, root = wsRoot()) {
  const bad = notOwn(dir, root, { folder: true });
  if (bad) refuse(bad);
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---------- whose a kept file is (issue #708) ----------
const KEPT = 'rulecad-kept 1',
  KEPT_LINE = /^rulecad-kept 1 ([0-9a-f]{64}) ([0-9a-f]{64})$/;
/**
 * The file this user's cache key is kept in: $CAD_CACHE_KEY, else ~/.config/rulecad/cache-key (beside the trust list).
 * @param {Record<string, string | undefined>} [env] @returns {string}
 */
export const cacheKeyFile = (env = ENV) =>
  path.resolve(env.CAD_CACHE_KEY || path.join(os.homedir(), '.config', 'rulecad', 'cache-key'));
// `f` by the real path of the nearest folder above it that is there (/private/var for /var on macOS), so that a file
// not made yet is placed as the folders that will hold it really are. `real`: Node's own real path, which keeps the
// letters as they were typed, or the system's (fs.realpathSync.native), which spells each folder as the disc does: on
// a disc that does not tell capitals from small letters (macOS's and Windows' own), /Users/Me/WS and /users/me/ws are
// one folder
function realSpelling(f, real = fs.realpathSync) {
  const rest = [];
  for (let d = path.resolve(f); ; d = path.dirname(d)) {
    try {
      return path.join(real(d), ...rest);
    } catch {
      if (path.dirname(d) === d) return path.resolve(f);
      rest.unshift(path.basename(d));
    }
  }
}
const under = (f, dir) => {
  const rel = path.relative(dir, f);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};
/**
 * Whether `file` is `dir` or lies inside it, as each is spelled or by their real paths (a link on the way to either, or
 * the same folder spelled with other capitals on a disc that does not tell them apart).
 * @param {string} file @param {string} dir @returns {boolean}
 */
export function isWithin(file, dir) {
  const f = path.resolve(file),
    d = path.resolve(dir);
  return (
    under(f, d) ||
    under(realSpelling(f), realSpelling(d)) ||
    under(realSpelling(f, fs.realpathSync.native), realSpelling(d, fs.realpathSync.native))
  );
}
const within = isWithin;
let key = null,
  keyFor = null;
// The key in `file`, made there first when there is none (at random, readable by this user alone; two runs making it at
// once both read the one that was made first)
function keyIn(file) {
  const read = () => {
    const text = fs.readFileSync(file, 'utf8').trim();
    if (!/^[0-9a-f]{64}$/.test(text)) throw new Error('it does not hold a key cad made (64 hexadecimal digits)');
    return fromHex(text);
  };
  try {
    return read();
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(temp, `${crypto.randomBytes(32).toString('hex')}\n`, { flag: 'wx', mode: 0o600 });
    try {
      fs.linkSync(temp, file); // (never over a key another run has just made)
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return read();
}
/**
 * This user's cache key (cacheKeyFile), made the first time it is needed. One that can't be read or made, or that lies
 * inside the workspace (where a design could read it), is said once on stderr and a key of this run's own used instead:
 * what the run keeps is then read back by this run alone, and every later run works it out again (slower, never wrong).
 * @returns {Uint8Array}
 */
export function cacheKey() {
  const file = cacheKeyFile();
  // (looked at again for each workspace a run works in: one process may have two open, and the key must lie outside each)
  const what = `${file}\n${wsRoot()}`;
  if (key && keyFor === what) return key;
  keyFor = what;
  if (!globalThis.process?.versions?.node) {
    // (a page has no disc to keep a key on, nor a cache that outlives it: a key of its own while it is open)
    key = crypto.randomBytes(32);
    return key;
  }
  try {
    if (within(file, wsRoot()))
      throw new Error('it is inside the workspace, where a design could read it: keep it outside every workspace');
    key = keyIn(file);
  } catch (e) {
    key = crypto.randomBytes(32);
    workspace().note(
      `Note: cad could not use its cache key, ${file} (${e.message}), so what this run works out is not kept for the next one. Set CAD_CACHE_KEY to a file of your own outside the workspace to keep it.`,
    );
  }
  return key;
}
// The name a kept file is vouched for under: its path in the workspace, with forward slashes
const nameIn = (file) => path.relative(wsRoot(), path.resolve(file)).split(path.sep).join('/');
const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const macOf = (name, sha) => crypto.createHmac('sha256', cacheKey()).update(`${KEPT}\n${name}\n${sha}`).digest();
/**
 * `text` with the line that vouches for it as this user's own, kept under `name` (its path in the workspace), before it.
 * @param {string} name @param {string} text @returns {string}
 */
export function sealKept(name, text) {
  const sha = sha256(text);
  return `${KEPT} ${sha} ${macOf(name, sha).toString('hex')}\n${text}`;
}
/**
 * The hash of the text a kept file's first line vouches for, when that line was made with this user's key for a file of
 * this name; else null. @param {string} name @param {string} line @returns {string | null}
 */
export function keptHead(name, line) {
  const m = KEPT_LINE.exec(line);
  if (!m) return null;
  return crypto.timingSafeEqual(macOf(name, m[1]), fromHex(m[2])) ? m[1] : null;
}
/**
 * What a kept file holds past its first line, when that line vouches for it (keptHead) and the text is the text it was
 * made with; else undefined. @param {string} name @param {string} text @returns {string | undefined}
 */
export function openKept(name, text) {
  const i = text.indexOf('\n');
  if (i < 0) return undefined;
  const sha = keptHead(name, text.slice(0, i)),
    body = text.slice(i + 1);
  return sha && sha256(body) === sha ? body : undefined;
}
/**
 * Each kept file directly in `dir` (`<key>.json`, a plain file) whose first line vouches for it: { key: the hash of its
 * text }. What the tool hands a sandboxed design, which may then read those files only, each only while its text still
 * has that hash (kept.mjs keptText): the key itself stays here.
 * @param {string | null} dir @param {(file: string) => string} [nameOf] the name each file is vouched for under (its path
 *   in the workspace) @returns {Record<string, string>}
 */
export function keptHeads(dir, nameOf = nameIn) {
  const out = {};
  if (!dir) return out;
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return out;
  }
  const buf = Buffer.alloc(KEPT.length + 1 + 64 + 1 + 64 + 1);
  for (const f of names) {
    if (!f.endsWith('.json')) continue;
    const file = path.join(dir, f);
    let fd;
    try {
      if (!fs.lstatSync(file).isFile()) continue;
      fd = fs.openSync(file, 'r');
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      const line = buf.toString('utf8', 0, n).split('\n')[0],
        sha = keptHead(nameOf(file), line);
      if (sha) out[f.slice(0, -'.json'.length)] = sha;
    } catch {
      // (gone meanwhile, or can't be read: a miss)
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }
  }
  return out;
}

/**
 * Keep `text` in the cache file `file`, whole or not at all: only where ownCacheFile allows (a link, or a folder that is
 * a link, is left as it is and the text not kept), written by writeOwnFile, after the line that vouches for it as this
 * user's own (sealKept: under `name`, its path in the workspace unless said). A file for people to read, never read back
 * by cad, is written as it is (signed: false). A cache that can't be written is only slower, so nothing is thrown.
 * `root`: a folder of kept files outside the workspace (a route cache the user shares between workspaces, held to no
 * size here), in place of the workspace.
 * @param {string} file @param {string} text
 * @param {{ name?: string, root?: string, signed?: boolean }} [options]
 * @returns {boolean} whether it was kept
 */
export function writeCacheFile(file, text, { name, root, signed = true } = {}) {
  try {
    if (root ? notOwn(file, root) !== null : !ownCacheFile(file)) return false;
    const whole = signed ? sealKept(name ?? nameIn(file), text) : text;
    if (!root && host.writeText !== defaultHost.writeText) {
      host.writeText(file, whole); // (a host of another kind, a workspace in memory: what it writes is its own business)
      return true;
    }
    if (!root && !roomInCache(utf8Length(whole))) return false;
    writeOwnFile(
      file,
      whole,
      () => {
        throw new Error('not kept');
      },
      root,
    );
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
 * The text of a kept file of the cache, or undefined when there is none to read: not there, a link out of the workspace
 * (host.mjs cached), or a file that is not this user's own as it was made (openKept: made elsewhere, by another user or
 * an older cad, changed since, or cut short), which is removed so that it is made again. A file read is marked as just
 * used, so that pruneCache keeps it before the files no run has read lately. `name` and `root` as writeCacheFile takes
 * them (a file of a folder outside the workspace is read only where it is a plain file of that folder, and is left).
 * @param {string} file @param {{ name?: string, root?: string }} [options] @returns {string | undefined}
 */
export function readCacheText(file, { name, root } = {}) {
  let text;
  try {
    if (root ? notOwn(file, root) !== null || !fs.existsSync(file) : !cached(file)) return undefined;
    text = root ? fs.readFileSync(file, 'utf8') : host.readText(file);
  } catch {
    return undefined;
  }
  const body = openKept(name ?? nameIn(file), text);
  if (body === undefined) {
    if (!root) dropCacheFile(file);
    return undefined;
  }
  try {
    if (root) fs.utimesSync(file, new Date(), new Date());
    else host.touch(file); // (marked as used, so the cache's pruning takes the files least lately used, not least lately made)
  } catch {
    // (a file that can't be marked may be pruned sooner: only slower)
  }
  return body;
}

/**
 * A kept JSON file of the cache, or undefined when there is none to read: as readCacheText, and a file whose text does
 * not read as JSON (spoiled) is removed so that it is made again.
 * @param {string} file @returns {any}
 */
export function readCacheJson(file) {
  const text = readCacheText(file);
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    dropCacheFile(file);
    return undefined;
  }
}

/**
 * The size .cache/ is held to unless the workspace says otherwise, in megabytes: room for the stages and the routes at
 * the most each may hold (kept.mjs: 2 GB and 512 MB) and the builds beside them.
 */
export const CACHE_SIZE = 4096;
const sizeNoted = new WeakSet(); // (said once for each workspace: each has its own cad.config.json)
/**
 * The size, in bytes, .cache/ is held to: $CAD_CACHE_SIZE, else "cacheSize" in cad.config.json, in megabytes; else
 * CACHE_SIZE. A value that is not a number of megabytes (at least 1) is said once on stderr, and the default used: a
 * cache too big or too small is only slower or fuller, never wrong.
 * @param {Record<string, string | undefined>} [env] @param {Record<string, any>} [cfg] @returns {number}
 */
export function cacheBudget(env = ENV, cfg = config) {
  const fromEnv = env.CAD_CACHE_SIZE != null && env.CAD_CACHE_SIZE !== '';
  const raw = fromEnv ? env.CAD_CACHE_SIZE : cfg.cacheSize;
  if (raw == null) return CACHE_SIZE * 1024 * 1024;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  if (Number.isFinite(n) && n >= 1) return n * 1024 * 1024;
  if (!sizeNoted.has(workspace())) {
    sizeNoted.add(workspace());
    const where = fromEnv ? 'CAD_CACHE_SIZE' : '"cacheSize" in cad.config.json';
    workspace().note(
      `Note: ${where} is ${JSON.stringify(raw)}: it should be a number of megabytes (at least 1). The cache is held to ${CACHE_SIZE}, the default.`,
    );
  }
  return CACHE_SIZE * 1024 * 1024;
}

// What this run has written to the cache since it last held it to its size (Infinity: not held yet this run)
let written = Infinity;
// Whether a file of n bytes may be written, the cache held to its size first when it is due
function roomInCache(n) {
  let most;
  try {
    most = cacheBudget();
  } catch {
    return true;
  }
  const room = Math.floor(most * 0.9);
  if (n > room) return false; // (a file larger than the cache may hold is not kept)
  if (written + n <= most - room) {
    written += n;
    return true;
  }
  try {
    pruneCache(path.join(wsRoot(), '.cache'), room - n);
  } catch {
    // (a cache that can't be pruned now is pruned by a later run)
  }
  written = n;
  return true;
}

// The folders whose files take minutes to make again: gone only once every other file has
const SLOW = new Set(['optimise', 'densities']);
const STILL_WRITING = 60 * 60 * 1000; // (a .tmp file younger than an hour may be a run's own, still being written)

/**
 * Hold the cache folder `top` to `most` bytes: the files least lately used (by when each was last written or marked as
 * used) go first, those of .cache/optimise and .cache/densities last, until what is left is at most `most`. Only plain
 * files in its folders are counted and removed: never a file directly in `top`, nor one a run is still writing, nor
 * anything through a link. A design's own folder (.cache/stages/<design>/) left empty goes too.
 * @param {string} top the cache folder (.cache) @param {number} most bytes @returns {{ bytes: number, removed: number }}
 *   what it holds after, and how many files went
 */
export function pruneCache(top, most) {
  try {
    if (!fs.lstatSync(top).isDirectory()) return { bytes: 0, removed: 0 };
  } catch {
    return { bytes: 0, removed: 0 };
  }
  const files = [],
    now = Date.now();
  let bytes = 0;
  const walk = (dir, depth, slow) => {
    let names;
    try {
      names = fs.readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      const p = path.join(dir, name);
      let st;
      try {
        st = fs.lstatSync(p);
      } catch {
        continue; // (gone meanwhile)
      }
      if (st.isDirectory()) walk(p, depth + 1, slow || (depth === 0 && SLOW.has(name)));
      else if (st.isFile()) {
        bytes += st.size;
        const writing = name.endsWith('.tmp') && now - st.mtimeMs < STILL_WRITING;
        if (depth > 0 && st.nlink === 1 && !writing)
          files.push({ p, depth, t: st.mtimeMs, size: st.size, slow: !!slow });
      }
    }
  };
  walk(top, 0, false);
  if (bytes <= most) return { bytes, removed: 0 };
  files.sort((a, b) => a.slow - b.slow || a.t - b.t);
  let removed = 0;
  const emptied = new Set();
  for (const f of files) {
    if (bytes <= most) break;
    try {
      fs.rmSync(f.p, { force: true });
      bytes -= f.size;
      removed++;
      if (f.depth >= 2) emptied.add(path.dirname(f.p));
    } catch {
      // (left for another run)
    }
  }
  for (const dir of emptied)
    try {
      if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
    } catch {
      // (written to again meanwhile, or held: left)
    }
  return { bytes, removed };
}
