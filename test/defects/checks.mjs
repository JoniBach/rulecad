// The checks a seeded defect can be run through, loaded from test/defects/checks/: one file per check, named for it
// (checks/printcheck.mjs is the check "printcheck"). Each file holds its own imports and exports `check`, a function
// from a case's input to findings in one shape, { level, code, text }, the shape @rulecad/printcheck already gives, so
// that every case's .expect.json reads the same way (or a promise of them). A file whose cases take a minute or more
// each also exports `slow = true`, and its cases run in test/defects-slow.test.mjs. Where a library gives an answer
// rather than findings (fit gives a gap, versions a release kind), the finding codes are the check file's own, and
// its opening comment says what they are.
// A new check is a new file in that folder: no other file needs an edit, so two pull requests that each add one never
// meet in the same lines.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** @typedef {{ level: string, code: string, text?: string }} Finding */
/** @typedef {(input: any) => Finding[] | Promise<Finding[]>} Check */

/** The folder that holds one file per check */
export const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'checks');

const names = fs
  .readdirSync(folder)
  .filter((f) => f.endsWith('.mjs') && !f.startsWith('_'))
  .map((f) => f.replace(/\.mjs$/, ''))
  .sort();

const loaded = await Promise.all(
  names.map(async (name) => {
    const m = await import(pathToFileURL(path.join(folder, `${name}.mjs`)).href);
    if (typeof m.check !== 'function')
      throw new Error(`test/defects/checks/${name}.mjs: a check's file exports its check, "export const check = …"`);
    return [name, m];
  }),
);

/** Every check by name, in name order @type {Record<string, Check>} */
export const checks = Object.fromEntries(loaded.map(([name, m]) => [name, m.check]));

/** The checks whose cases take a minute or more each (their file exports slow = true) @type {Set<string>} */
export const SLOW = new Set(loaded.filter(([, m]) => m.slow === true).map(([name]) => name));

/**
 * The check a case names, or a plain error saying there is no such check
 * @param {string} name the case's "check"
 * @param {string} [where] the case's .expect.json, for the message
 * @returns {Check}
 */
export function checkFor(name, where = 'a case') {
  if (typeof name === 'string' && Object.hasOwn(checks, name)) return checks[name];
  if (typeof name !== 'string' || !name)
    throw new Error(`${where}: says no check. Give "check", the name of one of ${names.join(', ')}.`);
  throw new Error(
    `${where}: check "${name}" has no file test/defects/checks/${name}.mjs. The checks are ${names.join(', ')}; ` +
      'a new check is a new file in that folder.',
  );
}
