// What a sandboxed design may hand back for the tool's caches (issue #581): its lamina's slow stages and its board's
// routes, each up to a number and a size in all. The tool refuses a reply past either (sandbox.mjs checkReply); the
// sandbox's runner (sandbox-run.mjs) keeps no more than that, so an honest design with more stages than the cap takes
// is built all the same, and only what is past the cap is not kept (made again at its next build).
// How many and how much: the kit's largest launcher makes a handful of stages, its physics about 5 MB and its flood's
// probe about 9 (November 2026); a lamina makes at most four (kinematics, physics, frame, flood probe). Below the 60
// each design's folder of the cache keeps (design.mjs STAGES_KEEP), so one reply never pushes all the design's own out.
import fs from '#fs';
import path from '#path';
import crypto from '#crypto';
import { utf8Length } from './bytes.mjs';

/**
 * The text of the kept file `<k>.json` directly in the cache folder `dir`, as the sandbox's runner reads a stage or a
 * route: only a key the tool vouched for (`heads`, from cache-file.mjs keptHeads: the hash of each file's text, as this
 * user's own), only while the file holds that text still, and only a plain file of the folder (a link there, one a
 * cloned workspace's .cache may carry, could lead to a file of the user's elsewhere). Else undefined: the stage is
 * worked out afresh. The runner has no key of its own: it compares hashes, so it can tell its folder's files from
 * any other only by what the tool told it.
 * @param {string | null | undefined} dir @param {string} k @param {Record<string, string> | undefined} heads
 * @returns {string | undefined}
 */
export function keptText(dir, k, heads) {
  if (!dir || !heads || !Object.hasOwn(heads, k)) return undefined;
  const f = path.join(dir, `${k}.json`);
  if (path.dirname(f) !== path.resolve(dir)) return undefined;
  try {
    if (!fs.lstatSync(f).isFile()) return undefined;
    const text = fs.readFileSync(f, 'utf8'),
      i = text.indexOf('\n'),
      body = text.slice(i + 1);
    if (i < 0 || !text.slice(0, i).includes(` ${heads[k]} `)) return undefined;
    return crypto.createHash('sha256').update(body, 'utf8').digest('hex') === heads[k] ? body : undefined;
  } catch {
    return undefined;
  }
}

/** The most stages one sandboxed reply may hand back: their number and their text in all, in bytes. */
export const STAGES_MOST = { count: 40, bytes: 256 * 1024 * 1024 };
/** The most routes one sandboxed board's reply may hand back: their number and their text in all, in bytes. */
export const ROUTES_MOST = { count: 40, bytes: 64 * 1024 * 1024 };

// What the caches written from replies may hold on disk (design.mjs makeRoom): each design's folder, and every design's
// folders together. The cap on one reply above bounds one build; without these, a workspace of many designs (one cloned
// from someone else), or one design built again and again with other inputs, could still fill the disk 256 MB at a time.
// A design's folder holds two replies' worth; past the whole cache's limit, the files least lately used go, whosever
// they are (a stage that is gone is only worked out again: slower, never wrong).
/** The most a design's own folder of the stages, and the whole stages cache, may hold: files and bytes. */
export const STAGES_HELD = {
  folder: { count: 100, bytes: 2 * STAGES_MOST.bytes },
  all: { count: 5000, bytes: 2 * 1024 * 1024 * 1024 },
};
/** The most a design's own folder of the sandboxed routes, and all of them together, may hold: files and bytes. */
export const ROUTES_HELD = {
  folder: { count: 100, bytes: 2 * ROUTES_MOST.bytes },
  all: { count: 5000, bytes: 512 * 1024 * 1024 },
};

/**
 * The files to remove from a cache before a file of `n` bytes is written in the design's own folder, so that the folder
 * and the cache stay within `held`: the folder's own oldest first, then the oldest of the whole cache. Null when there
 * is no room for it at all.
 * @param {{ p: string, own: boolean, t: number, size: number }[]} files what the cache holds now (t: when last used)
 * @param {number} n @param {{ folder: { count: number, bytes: number }, all: { count: number, bytes: number } }} held
 * @returns {string[] | null}
 */
export function roomFor(files, n, held) {
  if (!(n <= held.folder.bytes && n <= held.all.bytes && held.folder.count >= 1 && held.all.count >= 1)) return null;
  const gone = new Set(),
    oldest = (list) => [...list].sort((a, b) => a.t - b.t);
  const free = (list, most) => {
    let count = list.filter((f) => !gone.has(f.p)).length + 1,
      bytes = list.reduce((s, f) => s + (gone.has(f.p) ? 0 : f.size), n);
    for (const f of oldest(list)) {
      if (count <= most.count && bytes <= most.bytes) break;
      if (gone.has(f.p)) continue;
      gone.add(f.p);
      count--;
      bytes -= f.size;
    }
  };
  free(
    files.filter((f) => f.own),
    held.folder,
  );
  free(files, held.all);
  return [...gone];
}

/**
 * A store for what a run makes, keeping each key's text while the store stays within `most` (a text that would take
 * it past is not kept; a key kept again replaces its text).
 * @param {{ count: number, bytes: number }} most
 * @returns {{ kept: Record<string, string>, put: (k: string, text: string) => void }}
 */
export function keeper(most) {
  const kept = Object.create(null),
    size = Object.create(null);
  let count = 0,
    bytes = 0;
  return {
    kept,
    put: (k, text) => {
      const n = utf8Length(text),
        had = k in size;
      if ((had ? count : count + 1) > most.count || bytes - (size[k] || 0) + n > most.bytes) return;
      if (!had) count++;
      bytes += n - (size[k] || 0);
      size[k] = n;
      kept[k] = text;
    },
  };
}

/** The form of a stage's key, as the stage cache makes it: a stage's name, a dash and the 64 hex digits of a SHA-256. */
export const STAGE_KEY = /^[a-z][a-z0-9 _-]{0,39}-[0-9a-f]{64}$/;

/** The form of a route's key, as @rulecad/pcb's route cache makes it: the 64 hex digits of a SHA-256. */
export const ROUTE_KEY = /^[0-9a-f]{64}$/;

/**
 * The file a stage of the cache is kept in, or null when its key would put it anywhere but directly in `dir`.
 * @param {string} dir the stages folder @param {unknown} key @returns {string | null}
 */
export function stageFile(dir, key) {
  if (typeof key !== 'string' || !key) return null;
  const file = path.resolve(dir, `${key}.json`),
    rel = path.relative(path.resolve(dir), file);
  return rel && !path.isAbsolute(rel) && !rel.split(/[\\/]/).includes('..') && path.basename(rel) === rel ? file : null;
}
