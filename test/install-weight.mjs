// What installing @rulecad/pcb brings, as a stranger installs it: test/fresh-install.sh installs the packed pcb into an
// empty project and runs this on that project. It fails when the install brings tscircuit's framework, React by any
// way but the one named below, anything fetched from outside the npm registry (a git dependency), a package that runs
// a script as it installs, or more packages or more megabytes than the limits below.
//   node test/install-weight.mjs <project folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The limits, with room to spare over a fresh install of the version after 0.12.0, measured in December 2026: 90 packages, 109 MB on disk,
// in 12 seconds (23 MB of it TypeScript, which several of tscircuit's libraries name as a peer). Before, with tscircuit
// among pcb's dependencies (0.12.0 and earlier), it was 363 packages and 843 MB. Raise a limit only on purpose, saying why.
export const LIMITS = { packages: 120, megabytes: 150 };

// Never installed: tscircuit, and its board-building core, which is built on React
const NEVER = /^(tscircuit|@tscircuit\/core)$/;
// React and what renders with it: installed only by way of the packages named here, each with its reason, never
// otherwise (and never loaded: test/watch-loads.mjs)
const REACT = /^(react|react-dom|react-reconciler)$/;
export const REACT_BY_WAY_OF = {
  'graphics-debug':
    "tscircuit's design checks (@tscircuit/checks) import it, for the drawings they make when debugging, without " +
    'naming it among their dependencies; its own dependencies, the pages it draws them in, are built on React',
};

/**
 * What an installed project holds, read from the package-lock.json npm wrote in it, and what is wrong with it.
 * @param {Record<string, any>} lock the project's package-lock.json, parsed
 * @param {{ limits?: { packages: number, megabytes: number }, bytes?: number, present?: (at: string) => boolean }} [o]
 *   the limits; the size of its node_modules in bytes, when known; whether a package the lock lists is on disk (npm
 *   lists other systems' optional packages without installing them)
 * @returns {{ packages: number, problems: string[] }}
 */
export function weigh(lock, { limits = LIMITS, bytes = 0, present = () => true } = {}) {
  const all = lock.packages || {},
    problems = [],
    entries = Object.entries(all).filter(([at]) => at.includes('node_modules/') && present(at));
  // (a package's own name: npm records it when the folder is named otherwise, as an alias, "r": "npm:react@19", installs
  // React in node_modules/r)
  const nameOf = (at) => all[at]?.name || at.slice(at.lastIndexOf('node_modules/') + 'node_modules/'.length);
  for (const [at, p] of entries) {
    const name = nameOf(at);
    if (NEVER.test(name)) problems.push(`${name} is installed (${at}): tscircuit's framework, which pcb never loads`);
    // (the @rulecad packages are installed here from the tarballs just packed; everything else must come from the npm
    // registry, never from git or a web address)
    const local = /^@rulecad\/|^create-rulecad$/.test(name) && (!p.resolved || p.resolved.startsWith('file:'));
    if (!local && !p.link && !String(p.resolved || '').startsWith('https://registry.npmjs.org/'))
      problems.push(`${name} comes from ${p.resolved || 'nowhere stated'}, not the npm registry`);
    if (p.hasInstallScript) problems.push(`${name} runs a script as it installs`);
  }
  // React: what the project reaches from its own dependencies, as Node finds each (the nearest node_modules up), going
  // no further than the packages named in REACT_BY_WAY_OF
  const find = (from, name) => {
    for (
      let dir = from;
      ;
      dir = dir.includes('/node_modules/') ? dir.slice(0, dir.lastIndexOf('/node_modules/')) : ''
    ) {
      const at = `${dir ? `${dir}/` : ''}node_modules/${name}`;
      if (all[at] && present(at)) return at;
      if (!dir) return null;
    }
  };
  const seen = new Set(),
    queue = [''];
  while (queue.length) {
    const at = queue.shift(),
      p = all[at] || {};
    for (const dep of Object.keys({ ...p.dependencies, ...p.optionalDependencies, ...p.peerDependencies })) {
      const to = find(at, dep);
      if (!to || seen.has(to)) continue;
      seen.add(to);
      const name = nameOf(to);
      if (REACT.test(name))
        problems.push(
          `${name} is installed by way of ${at ? nameOf(at) : 'the project'}: React, which pcb never loads`,
        );
      if (!REACT_BY_WAY_OF[name]) queue.push(to);
    }
  }
  if (entries.length > limits.packages)
    problems.push(`${entries.length} packages are installed, more than the ${limits.packages} allowed`);
  const megabytes = bytes / 1e6;
  if (megabytes > limits.megabytes)
    problems.push(`the install is ${Math.round(megabytes)} MB, more than the ${limits.megabytes} MB allowed`);
  return { packages: entries.length, problems };
}

/**
 * The size in bytes of every file under a folder (links not followed).
 * @param {string} dir
 * @returns {number}
 */
export function folderBytes(dir) {
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) total += folderBytes(f);
    else if (e.isFile()) total += fs.lstatSync(f).size;
  }
  return total;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) throw new Error('say which installed project to weigh: node test/install-weight.mjs <folder>');
  const lock = JSON.parse(fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8')),
    bytes = folderBytes(path.join(dir, 'node_modules')),
    { packages, problems } = weigh(lock, { bytes, present: (at) => fs.existsSync(path.join(dir, at)) });
  console.log(`installing @rulecad/pcb: ${packages} packages, ${Math.round(bytes / 1e6)} MB`);
  for (const p of problems) console.log(`  ${p}`);
  if (problems.length) process.exitCode = 1;
}
