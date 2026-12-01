// The names under which cad keeps its finite-element (FE) results in .cache: a printed clip's stress (loads.mjs
// clipStress), a bent link's (loads.mjs linkFE) and a motor mount's (motors.mjs mountFE). Each is slow to work out, so
// it is kept and used again while everything it was worked out from reads the same. The name is a hash of all of it:
// every triangle of the part (not a count and the first few, which an edit to a neck or a tip leaves as they were),
// the material (stiffness and Poisson's ratio), the loads, the cell size, and the version below.
//
// Raise a kind's version when the way its result is worked out changes (another stress read, another way of holding
// the part): results kept by the older code are then worked out again rather than read.
import crypto from 'node:crypto';

/** Each FE cache's version: raise one when its sum changes, so that results kept by the older code are not read. */
export const FE_CACHE_VERSIONS = Object.freeze({ clip: 2, link: 2, mount: 5 });

/**
 * The name of a kept FE result: a hash of the kind, its version and every input given (the whole mesh among them).
 * @param {keyof typeof FE_CACHE_VERSIONS} kind which result: 'clip', 'link' or 'mount'
 * @param {unknown[]} inputs everything the result is worked out from, as JSON
 * @param {number} [length] how many hexadecimal characters of the hash to keep
 * @returns {string}
 */
export function feKey(kind, inputs, length = 24) {
  const version = FE_CACHE_VERSIONS[kind];
  if (version == null) throw new Error(`feKey: no FE cache called "${kind}"`);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([kind, version, ...inputs]))
    .digest('hex')
    .slice(0, length);
}
