// The names under which cad keeps its finite-element (FE) results in .cache: a printed clip's stress (loads.mjs
// clipStress), a bent link's (loads.mjs linkFE) and a motor mount's (motors.mjs mountFE). Each is slow to work out, so
// it is kept and used again while everything it was worked out from reads the same. The name is a hash of all of it:
// every triangle of the part (not a count and the first few, which an edit to a neck or a tip leaves as they were),
// the material (stiffness and Poisson's ratio), the loads, the cell size, the code that works it out (feCode: the
// modules of @rulecad/fea that solve it, and cad's own share of the sum, FE_CAD), and the version below. A fix to the
// solver, or to how cad holds, loads or fills the part, works every kept result out again, with no number to remember
// to raise.
//
// The versions are kept for a change no code here shows: results of another meaning kept under the same kind.
import crypto from '#crypto';
import { codeOnly, declarations } from './code-text.mjs';
import { host, kitFile } from './host.mjs';

/** Each FE cache's version: raise one only when its results come to mean something else under the same name (a change to the code that works them out moves the key by itself: feCode). */
export const FE_CACHE_VERSIONS = Object.freeze({ clip: 2, link: 2, mount: 5 });

/**
 * The modules of @rulecad/fea each kind is solved with: all three on its grid (fea.mjs's grid, analyse, positions,
 * and the small solves fea.mjs takes from geom.mjs); a motor mount on its threads backend too (motors.mjs).
 */
export const FE_MODULES = Object.freeze({
  clip: ['@rulecad/fea', '@rulecad/fea/geom'],
  link: ['@rulecad/fea', '@rulecad/fea/geom'],
  mount: ['@rulecad/fea', '@rulecad/fea/geom', '@rulecad/fea/threads'],
});
/**
 * cad's own share of each kind's sum, by module and top-level declaration (code-text.mjs topLevel): the function that
 * holds, loads and solves the part, the helpers it calls, and how the part is filled with cells (optimise.mjs's
 * solidFill). Only these, not the whole module: loads.mjs and motors.mjs are mostly checks, and rewording one of
 * those, or changing what it reads from a result, keeps every kept result. cache-salts.test.mjs follows what each
 * function here uses and fails on one of cad's own that is not listed.
 */
export const FE_CAD = Object.freeze({
  clip: { './loads.mjs': ['clipStress', 'extent'], './optimise.mjs': ['solidFill'] },
  link: { './loads.mjs': ['linkFE', 'extent'], './helpers.mjs': ['sub', 'norm'], './optimise.mjs': ['solidFill'] },
  mount: {
    './motors.mjs': ['mountFE', 'box3', 'solveSmall'],
    './helpers.mjs': ['sub', 'add', 'norm', 'cross'],
    './optimise.mjs': ['solidFill'],
  },
});
const source = (m) => host.readText(kitFile(m)); // (through the host: a page holds the kit's files in memory)
const hash = (text) => crypto.createHash('sha256').update(text).digest('hex');

/**
 * The code the FE results are worked out by: each module of @rulecad/fea, under its name, and cad's own share of each
 * kind's sum (FE_CAD), under `cad <kind>`. Each without its comment lines and blank lines (code-text.mjs codeOnly), so
 * rewording a comment keeps every kept result and a change to the code works them out again.
 * @param {(module: string) => string} [read] reads a module's text by its name: a package's, or one of cad's own by
 * its path from lib/ ('./loads.mjs'; tests read an edited copy)
 * @returns {Record<string, string>}
 */
export function feCode(read = source) {
  const out = Object.fromEntries(
    [...new Set(Object.values(FE_MODULES).flat())].map((m) => [m, hash(codeOnly(read(m)))]),
  );
  const texts = {};
  for (const [kind, modules] of Object.entries(FE_CAD))
    out[`cad ${kind}`] = hash(
      Object.entries(modules)
        .map(([m, names]) => declarations((texts[m] ??= read(m)), names, m))
        .join('\n'),
    );
  return out;
}
let installed = null; // (read once: the installed code doesn't change while cad runs)

/**
 * The name of a kept FE result: a hash of the kind, its version, the fea code it is solved with, cad's own share of
 * its sum and every input given (the whole mesh among them).
 * @param {keyof typeof FE_CACHE_VERSIONS} kind which result: 'clip', 'link' or 'mount'
 * @param {unknown[]} inputs everything the result is worked out from, as JSON
 * @param {number} [length] how many hexadecimal characters of the hash to keep
 * @param {ReturnType<typeof feCode>} [code] the code it is worked out by (feCode; tests give an edited copy)
 * @returns {string}
 */
export function feKey(kind, inputs, length = 24, code = (installed ||= feCode())) {
  const version = FE_CACHE_VERSIONS[kind];
  if (version == null) throw new Error(`feKey: no FE cache called "${kind}"`);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([kind, version, FE_MODULES[kind].map((m) => code[m]), code[`cad ${kind}`], ...inputs]))
    .digest('hex')
    .slice(0, length);
}
