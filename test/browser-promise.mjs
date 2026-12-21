// What the small packages promise: they run in a browser with nothing else installed. Two tests hold that promise and
// share what is here: test/zero-deps.test.mjs reads every module the packages ship (no Node, no dependency but each
// other, no loop between packages), and test/exports.browser.mjs loads every entry and subpath in headless Chrome and
// runs the first JavaScript block of each package's README there.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

// The tool (cad), the board engine (pcb), the data (rules), the site (viewer) and the workspace maker (create-rulecad)
// are what the small packages are for: they may depend on more, and need not run in a browser.
export const TOOLS = ['cad', 'pcb', 'rules', 'viewer', 'create-rulecad'];

// The Node-only extras, each offered under a path of its own and kept out of its package's main entry: the one list of
// them. fea's ./threads runs a solve on several threads (node:worker_threads). Every other module a small package
// ships, its subpaths too (fea's ./frame and ./layout, the ./diagram of gears and motors), is held to the browser.
export const NODE_ONLY = ['fea/threads.mjs'];

/** The small packages, by folder name. */
export const smallPackages = () =>
  fs
    .readdirSync(path.join(ROOT, 'packages'))
    .filter((p) => !TOOLS.includes(p) && fs.existsSync(path.join(ROOT, 'packages', p, 'package.json')))
    .sort();

/** A package's package.json. @param {string} p its folder name */
export const packageJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', p, 'package.json'), 'utf8'));

/**
 * What a package offers to be imported: each name in its exports (the main entry as the package's own name) with the
 * module it points at. A pattern export ("./*", the rule sets' data) is left out: it names files, not modules.
 * @param {string} p the package's folder name
 * @returns {{ name: string, file: string }[]} file: from the package's folder, without a leading ./
 */
export function entries(p) {
  const pj = packageJson(p);
  const target = (v) => (typeof v === 'string' ? v : v.default);
  const map =
    typeof pj.exports === 'object' && !Object.keys(pj.exports).some((k) => k.startsWith('.'))
      ? { '.': pj.exports } // { types, default }: conditions for the main entry alone
      : typeof pj.exports === 'string'
        ? { '.': pj.exports }
        : (pj.exports ?? { '.': pj.main ?? 'index.js' });
  return Object.entries(map)
    .filter(([k]) => !k.includes('*'))
    .map(([k, v]) => ({
      name: k === '.' ? pj.name : `${pj.name}/${k.slice(2)}`,
      file: target(v).replace(/^\.\//, ''),
    }));
}

// What reaches for Node: require(), node: as a module name, process (read as process.x, process?.x, or taken whole,
// const { env } = process), Buffer, __dirname, __filename and import.meta.resolve. Asking whether there is a process
// at all (globalThis.process?.) is safe anywhere, and so is typeof process. Comments are read too: say "Node's process
// object" in words a pattern does not take for code, rather than naming it bare. test/zero-deps.test.mjs holds this
// pattern to a table of lines it must catch and lines it must pass.
const NODE =
  /\brequire\(|['"`]node:|\bprocess\??\.|(?:[=(,:[]|\breturn|\.\.\.)\s*process\b(?!\s*[?.\w])|\bBuffer\b|\b__dirname\b|\b__filename\b|\bimport\.meta\.resolve\b/;

/** Whether a module's source reaches for Node. @param {string} src @returns {boolean} */
export const reachesNode = (src) => NODE.test(src.replaceAll('globalThis.process?.', ''));

/** The lines of a source that reach for Node, for a message. @param {string} src @returns {string[]} */
export const nodeLines = (src) =>
  src
    .split('\n')
    .map((l, i) => [i + 1, l])
    .filter(([, l]) => reachesNode(l))
    .map(([n, l]) => `line ${n}: ${l.trim()}`);

/**
 * A loop in a graph of dependencies, or null: the first found, as the names along it back to where it started.
 * @param {Record<string, string[]>} graph each name and the names it depends on
 * @returns {string[] | null}
 */
export function findLoop(graph) {
  const state = new Map(); // 1: on the path being walked, 2: walked, no loop through it
  const walk = (n, trail) => {
    if (state.get(n) === 2) return null;
    if (state.get(n) === 1) return [...trail.slice(trail.indexOf(n)), n];
    state.set(n, 1);
    for (const d of graph[n] ?? []) {
      const loop = walk(d, [...trail, n]);
      if (loop) return loop;
    }
    state.set(n, 2);
    return null;
  };
  for (const n of Object.keys(graph).sort()) {
    const loop = walk(n, []);
    if (loop) return loop;
  }
  return null;
}
