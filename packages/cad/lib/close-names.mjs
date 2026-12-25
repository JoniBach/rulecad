// The names most like a name that is none of them, for a refusal to offer in place of the whole list: a rule set's
// (lib/sheet.mjs, issue #528) and a bought part's (lib/bought.mjs, issue #884). It reads nothing, so every module of
// cad can use it, in a browser too.
import { distance } from './errors.mjs';

/**
 * The names most like one that is none of them, at most `most`, the likeliest first: those that hold it ("2020-misumi-hfs5"
 * is in "profile-2020-misumi-hfs5") or that it holds, then those a few letters from it, then those that share at least
 * half of its parts between hyphens (profile-2040-misumi-hfs5 shares misumi and hfs5).
 * @param {string} word @param {string[]} names @param {number} [most] @returns {string[]}
 */
export function closeNames(word, names, most = 10) {
  const w = String(word).toLowerCase(),
    far = Math.max(2, Math.floor(w.length / 3)),
    parts = w.split(/[-_\s]+/).filter(Boolean);
  const score = (n) => {
    const l = n.toLowerCase();
    if (l.includes(w) || (w.includes(l) && l.length > 2)) return 0;
    const d = distance(w, l);
    if (d <= far) return 1 + d / 100;
    const own = new Set(l.split(/[-_]+/)),
      shared = parts.filter((p) => own.has(p)).length / parts.length;
    return parts.length > 1 && shared >= 0.5 ? 3 - shared : Infinity;
  };
  return names
    .map((n) => [n, score(n)])
    .filter(([, d]) => d < Infinity)
    .sort((a, b) => a[1] - b[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]))
    .slice(0, most)
    .map(([n]) => n);
}
