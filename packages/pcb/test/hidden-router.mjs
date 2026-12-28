// A Node in which the autorouter can't be found, for the tests of what pcb does where it isn't installed
// (optional-router.test.mjs, cached-route-no-router.test.mjs). Not a test file itself.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import { execFileSync } from 'node:child_process';
import { ROUTER } from '../circuit.mjs';

const node22 = Number(process.versions.node.split('.')[0]) >= 22;
/** Whether the router can be hidden here: registerHooks arrived in Node 22.15, and without it there is no way to. */
export const canHide = node22 && typeof nodeModule.registerHooks === 'function';

/**
 * Runs a script in a Node where the router can't be found: every import of it is resolved from a folder with no
 * node_modules, which fails as it does on a machine where it was never installed. Gives what the script printed.
 * @param {string} script the module's text, run from pcb's folder
 * @param {Record<string, string>} [env] environment variables to add (RULECAD_ROUTE_CACHE, say)
 * @returns {string}
 */
export function withoutRouter(script, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-norouter-'));
  const nowhere = pathToFileURL(path.join(dir, 'x.mjs')).href;
  const hookFile = path.join(dir, 'hook.mjs');
  fs.writeFileSync(
    hookFile,
    `import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) {
  return s === '${ROUTER}' || s.startsWith('${ROUTER}/') ? next(s, { ...c, parentURL: '${nowhere}' }) : next(s, c);
} });`,
  );
  try {
    return execFileSync(
      process.execPath,
      ['--import', pathToFileURL(hookFile).href, '--input-type=module', '-e', script],
      {
        cwd: new URL('..', import.meta.url),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, ...env },
        timeout: 240000,
        killSignal: 'SIGKILL',
      },
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
