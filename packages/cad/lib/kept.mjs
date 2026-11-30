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
