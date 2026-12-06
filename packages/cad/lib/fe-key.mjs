// The names under which cad keeps its finite-element (FE) results in .cache: a printed clip's stress (loads.mjs
// clipStress), a bent link's (loads.mjs linkFE) and a motor mount's (motors.mjs mountFE). Each is slow to work out, so
// it is kept and used again while everything it was worked out from reads the same. The name is a hash of all of it:
// every triangle of the part (not a count and the first few, which an edit to a neck or a tip leaves as they were),
// the material (stiffness and Poisson's ratio), the loads, the cell size, the code of @rulecad/fea that solves it
// (feCode: a fix to the solver works every kept result out again, with no number to remember to raise), and the
// version below.
//
// Raise a kind's version only when cad's own share of the sum changes (another stress read, another way of holding
// the part, in loads.mjs or motors.mjs): results kept by the older code are then worked out again rather than read.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { codeOnly } from './code-text.mjs';

/** Each FE cache's version: raise one when cad's share of its sum changes, so that results kept by the older code are not read. */
export const FE_CACHE_VERSIONS = Object.freeze({ clip: 2, link: 2, mount: 5 });

// The modules of @rulecad/fea each kind is solved with: all three on its grid (fea.mjs's grid, analyse, positions); a
// motor mount on its threads backend too (motors.mjs)
const FE_MODULES = Object.freeze({
  clip: ['@rulecad/fea'],
  link: ['@rulecad/fea'],
  mount: ['@rulecad/fea', '@rulecad/fea/threads'],
});
const source = (m) => fs.readFileSync(new URL(import.meta.resolve(m)), 'utf8');

/**
 * The code of @rulecad/fea the FE results are worked out by, by module: each module's text without its comment lines
 * and blank lines (code-text.mjs codeOnly), so rewording a comment keeps every kept result and a change to the code
 * works them out again.
 * @param {(module: string) => string} [read] reads a module's text by its name (tests read an edited copy)
 * @returns {Record<string, string>}
 */
export const feCode = (read = source) =>
  Object.fromEntries(
    [...new Set(Object.values(FE_MODULES).flat())].map((m) => [
      m,
      crypto
        .createHash('sha256')
        .update(codeOnly(read(m)))
        .digest('hex'),
    ]),
  );
let installed = null; // (read once: the installed fea doesn't change while cad runs)

/**
 * The name of a kept FE result: a hash of the kind, its version, the fea code it is solved with and every input given
 * (the whole mesh among them).
 * @param {keyof typeof FE_CACHE_VERSIONS} kind which result: 'clip', 'link' or 'mount'
 * @param {unknown[]} inputs everything the result is worked out from, as JSON
 * @param {number} [length] how many hexadecimal characters of the hash to keep
 * @param {ReturnType<typeof feCode>} [code] fea's code (feCode; tests give an edited copy)
 * @returns {string}
 */
export function feKey(kind, inputs, length = 24, code = (installed ||= feCode())) {
  const version = FE_CACHE_VERSIONS[kind];
  if (version == null) throw new Error(`feKey: no FE cache called "${kind}"`);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([kind, version, FE_MODULES[kind].map((m) => code[m]), ...inputs]))
    .digest('hex')
    .slice(0, length);
}
