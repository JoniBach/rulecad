// The table of the kit's packages on the repository's front page (README.md), written from each package's
// package.json so it cannot fall behind them (#441): a row per folder in packages/, its text the package's
// description, and what installing it brings besides rulecad's own packages. test/readme-table.test.mjs fails while
// the README's table differs from what this writes.
//
//   node scripts/readme-table.mjs           writes the table into the README, between its two markers
//   node scripts/readme-table.mjs --check   says whether the README's table is as the packages give it (exit 1 if not)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const README = path.join(ROOT, 'README.md');
const START = '<!-- packages: written by node scripts/readme-table.mjs from each package.json; do not edit by hand -->',
  END = '<!-- /packages -->';

// The order of the rows: the tool and what starts and shows a project, the small libraries, then those built on a CAD
// kernel, the engineering ones and the boards. A package not named here comes last, so a new one is never left out.
const ORDER = [
  'cad',
  'create-rulecad',
  'viewer',
  'printcheck',
  'model-link',
  'variables',
  'fit',
  'keyboard-layout',
  'versions',
  'rules',
  'robots',
  'shapes',
  'fixings',
  'frames',
  'flexures',
  'gears',
  'motors',
  'fea',
  'topopt',
  'smooth',
  'pcb',
];
// The names people know other projects by
const KNOWN = {
  '@jscad/modeling': 'JSCAD',
  'manifold-3d': 'Manifold',
  three: 'three.js',
  '@tscircuit/capacity-autorouter': 'the autorouter',
};
// What an install weighs, where a package's own README measures it: pcb's (test/install-weight.mjs holds it to its
// limits on a fresh install; its README's "The install" paragraph gives the figures)
const WEIGHED = {
  pcb: () => {
    const m = fs
      .readFileSync(path.join(ROOT, 'packages/pcb/README.md'), 'utf8')
      .match(/brings (\d+) packages and takes about (\d+) MB/);
    if (!m)
      throw new Error(
        'packages/pcb/README.md no longer says what its install brings ("brings N packages and takes about M MB")',
      );
    return `an install of ${m[1]} packages, about ${m[2]} MB`;
  },
};

const dirs = () =>
  fs
    .readdirSync(path.join(ROOT, 'packages'))
    .filter((d) => fs.existsSync(path.join(ROOT, 'packages', d, 'package.json')))
    .sort((a, b) => (ORDER.indexOf(a) + 1 || 1e3) - (ORDER.indexOf(b) + 1 || 1e3) || a.localeCompare(b));
const read = (d) => JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', d, 'package.json'), 'utf8'));

/**
 * What installing a package brings besides rulecad's own packages: the third-party packages it and the rulecad
 * packages it depends on name, the peers it and they ask for, and its own optional peers (npm installs a peer a
 * dependency asks for, but no one's optional peer).
 * @param {string} dir the package's folder in packages/
 * @returns {{ third: string[], peers: string[], optional: string[] }}
 */
export function needs(dir) {
  const all = new Map(dirs().map((d) => [read(d).name, d])),
    third = new Set(),
    peers = new Set(),
    seen = new Set();
  const walk = (d, own) => {
    const p = read(d);
    for (const n of Object.keys(p.dependencies || {}))
      if (!all.has(n)) third.add(n);
      else if (!seen.has(n)) {
        seen.add(n);
        walk(all.get(n), false);
      }
    for (const n of Object.keys(p.peerDependencies || {}))
      if (!all.has(n) && (own || !p.peerDependenciesMeta?.[n]?.optional)) peers.add(n);
  };
  walk(dir, true);
  const p = read(dir),
    optional = [...peers].filter((n) => p.peerDependenciesMeta?.[n]?.optional);
  return {
    third: [...third].sort(),
    peers: [...peers].filter((n) => !optional.includes(n) && !third.has(n)).sort(),
    optional: optional.sort(),
  };
}

const known = (n) => KNOWN[n] || n;
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

/** The Depends on cell for a package. @param {string} dir @returns {string} */
export function dependsOn(dir) {
  const { third, peers, optional } = needs(dir),
    extra = optional.length ? `; ${and(optional.map(known))} as an optional peer` : '';
  if (third.length) {
    const what = third.length <= 3 ? and(third.map(known)) : `${third.length} packages it names`;
    return `Third-party: ${what}${WEIGHED[dir] ? ` (${WEIGHED[dir]()})` : ''}${extra}`;
  }
  if (peers.length) return `${and(peers.map((n) => `${known(n)} (peer)`))}${extra}`;
  if (optional.length) return `None${extra}`;
  return 'None';
}

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** The table as the packages give it. @returns {string} */
export function written() {
  const rows = dirs().map((d) => {
    const p = read(d);
    return `| [\`${p.name}\`](packages/${d}) | ${cell(p.description)} | ${cell(dependsOn(d))} |`;
  });
  return ['| Package | What it gives you | Depends on |', '|---|---|---|', ...rows].join('\n');
}

/** The table in a README's text, between its markers, or null when it has none. @param {string} text @returns {string | null} */
export function tableIn(text) {
  const t = text.replace(/\r\n/g, '\n'),
    a = t.indexOf(START),
    b = t.indexOf(END);
  return a < 0 || b < a ? null : t.slice(a + START.length, b).trim();
}

/** A README's text with its table written afresh. @param {string} text @returns {string} */
export function withTable(text) {
  const t = text.replace(/\r\n/g, '\n'),
    a = t.indexOf(START),
    b = t.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${README} has no ${START} … ${END} markers to write the table between`);
  return `${t.slice(0, a + START.length)}\n${written()}\n${t.slice(b)}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const text = fs.readFileSync(README, 'utf8');
  if (process.argv.includes('--check')) {
    const same = tableIn(text) === written();
    console.log(
      same
        ? 'the README lists every package as its package.json has it'
        : "the README's package table is stale: run node scripts/readme-table.mjs",
    );
    process.exitCode = same ? 0 : 1;
  } else {
    fs.writeFileSync(README, withTable(text));
    console.log(`wrote the table of ${dirs().length} packages into ${README}`);
  }
}
