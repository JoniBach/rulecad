// The lowest Node the cad command runs on, checked before anything else of it loads: the command's first import
// (bin/cad.mjs), so that on an older Node it says so in one plain line rather than failing part way with Node's own
// error. The lowest is the one package.json's "engines" states (CONTRIBUTING.md says why it is 22.13: below it the
// sandbox designs run in can't start); npm only warns of it on install, in a line that is easily missed.
// This module imports nothing that an older Node lacks.
import fs from 'node:fs';

/** The lowest Node version package.json's "engines" states, as `[major, minor, patch]`. */
export function nodeFloor() {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(pkg.engines?.node ?? '');
  return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)] : [0, 0, 0];
}

/**
 * What cad says on a Node older than it runs on, or null on one it runs on.
 * @param {string} [version] Node's version, as process.versions.node gives it ('22.12.0')
 * @param {number[]} [floor] the lowest version, as nodeFloor gives it
 * @returns {string | null}
 */
export function nodeTooOld(version = process.versions.node, floor = nodeFloor()) {
  const v = String(version)
    .replace(/^v/, '')
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((v[i] ?? 0) > floor[i]) return null;
    if ((v[i] ?? 0) < floor[i]) {
      const want = floor[2] ? floor.join('.') : `${floor[0]}.${floor[1]}`;
      return `cad needs Node ${want} or later; this is Node ${String(version).replace(/^v/, '')}. Install a newer Node (nodejs.org) and run the command again.`;
    }
  }
  return null;
}

/**
 * Stop the command, with that line on stderr and exit status 1, on a Node older than cad runs on; on any other, do
 * nothing.
 * @param {string} [version] Node's version, as process.versions.node gives it
 */
export function checkNode(version = process.versions.node) {
  const said = nodeTooOld(version);
  if (!said) return;
  try {
    fs.writeSync(2, `${said}\n`); // (written at once: a pipe's stream may not have sent it before the exit)
  } catch {
    process.stderr.write(`${said}\n`);
  }
  process.exit(1);
}

checkNode();
