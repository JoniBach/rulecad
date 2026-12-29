// What a plate cad packed remembers of itself, in its "packed" (issue #1106): what each part on it was, so that a plate
// is packed again only when one of them changes, and what cad wrote, so that a plate edited by hand since is told from
// one that is as cad left it.
//
// A part is known by what the plate takes of it, and by nothing else: how the plate names it (its object with its
// variant and values, its fitting or its beam), its filament, and its shape as built. The build's own hash was used
// before. That is made for the cache, which has to miss whenever a design could have read something new: it holds the
// name of every file in assemblies/, the bytes of every other file of the project, and cad's own code. So an assembly
// added, a note written or a new cad had every plate packed again, and an edit made to one by hand was lost.
import crypto from '#crypto';

const digest = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 32);
// (an object's keys in one order, so that values set in another order are the same values)
const sorted = (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : v;

/**
 * How a plate's item names what it prints: its object with its variant and values, its fitting or its beam, as text to
 * compare. Of an item in a plate's file, or of a part about to go on one.
 * @param {{ object?: string, variant?: string, set?: object, fitting?: object, beam?: object }} x @returns {string}
 */
export const namedAs = ({ object, variant, set, fitting, beam }) =>
  JSON.stringify(
    fitting
      ? { fitting }
      : beam
        ? { beam }
        : { object, ...(variant ? { variant } : {}), ...(Object.keys(set ?? {}).length ? { set } : {}) },
    sorted,
  );

// (corners to 0.0001 mm, far finer than any print, so that a sum that rounds otherwise on another machine is the same
// shape; and the faces in an order of their own, as a build may give them in another)
const FINE = 1e4;
const facesText = (triangles) =>
  triangles
    .map((t) => t.map((v) => v.map((x) => `${Math.round(x * FINE)}`).join()).join(' '))
    .sort()
    .join('\n');

/** What a part's shape is marked with in a plate's "packed.parts": what an earlier cad wrote there has no such mark. */
const SHAPE = 'shape:';
/**
 * What a plate remembers a part by: how the plate names it, the filament that decides which plate it goes on, and each
 * of its bodies' faces with its filament and whether it is a support.
 * @param {Parameters<typeof namedAs>[0] & { filament: string }} part
 * @param {{ role?: string, filament?: string, triangles: number[][][] }[]} bodies as built, laid as it prints
 * @returns {string}
 */
export const shapeOf = (part, bodies) =>
  SHAPE +
  digest(
    JSON.stringify([
      namedAs(part),
      part.filament,
      bodies.map((b) => [b.role ?? 'part', b.filament ?? 'base', digest(facesText(b.triangles))]),
    ]),
  );
/**
 * Whether a plate's record of a part is one shapeOf made (not the build's hash an earlier cad wrote).
 * @param {unknown} h @returns {boolean}
 */
export const isShape = (h) => typeof h === 'string' && h.startsWith(SHAPE);

/** What a plate notes of a part a person took off it, in place of its shape: it is on no plate, and stays so. */
export const OFF = 'off';

/**
 * All a plate's file says but its "packed", as one hash: what "packed.made" holds as cad writes the plate, so that a
 * plate that reads otherwise has been edited since.
 * @param {Record<string, any>} a the plate's file, read @returns {string}
 */
export const madeOf = ({ packed: _, ...rest }) => digest(JSON.stringify(rest));
