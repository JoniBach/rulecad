// Whether a script was started as a command (`node scripts/x.mjs`), not loaded by a test or by another script. Every
// script here that can be both asks this one question before it does its work, and asks it here (issue #877).
// Node gives a module its own address with links followed, and gives the path it was started by as it was typed. So a
// script started through a linked folder (on macOS /tmp is one, and so is the temporary folder) saw two different
// paths where it compared them as written, took itself for a module someone had loaded, and ended at once, reporting
// success having done nothing. Here both are followed to the file they name before they are compared.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Whether the script at `url` is the one node was started with.
 * @param {string} url the script's own address: its `import.meta.url`
 * @param {string | undefined} [started] the path node was started with, by default `process.argv[1]`
 * @returns {boolean} false too when node was started with no file (`node -e`, a REPL) or one that is not there
 */
export function startedDirectly(url, started = process.argv[1]) {
  if (!started) return false;
  try {
    return fs.realpathSync(fileURLToPath(url)) === fs.realpathSync(started);
  } catch {
    return false; // not a file that is there: loaded, not started
  }
}
