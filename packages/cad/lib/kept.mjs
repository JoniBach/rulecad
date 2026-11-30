// What a sandboxed design may hand back for the tool's caches (issue #581): its lamina's slow stages and its board's
// routes, each up to a number and a size in all. The tool refuses a reply past either (sandbox.mjs checkReply); the
// sandbox's runner (sandbox-run.mjs) keeps no more than that, so an honest design with more stages than the cap takes
// is built all the same, and only what is past the cap is not kept (made again at its next build).
// How many and how much: the kit's largest launcher makes a handful of stages, its physics about 5 MB and its flood's
// probe about 9 (November 2026); a lamina makes at most four (kinematics, physics, frame, flood probe). Below the 60
// each design's folder of the cache keeps (design.mjs STAGES_KEEP), so one reply never pushes all the design's own out.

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
      const n = Buffer.byteLength(text, 'utf8'),
        had = k in size;
      if ((had ? count : count + 1) > most.count || bytes - (size[k] || 0) + n > most.bytes) return;
      if (!had) count++;
      bytes += n - (size[k] || 0);
      size[k] = n;
      kept[k] = text;
    },
  };
}
