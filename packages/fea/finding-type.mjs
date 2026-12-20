// The kit's one finding shape, as a type for editors and typed programs (#480). This file is the source:
// `npm run types` (scripts/types.mjs) copies it, as it stands, to finding-type.mjs in each package that gives findings,
// so that each package has the type without depending on another for it, and test/findings-shape.test.mjs holds every
// copy to it. Change it here, never in a package's copy. It holds types only and imports nothing, so it runs anywhere.

/**
 * How a finding stands, one of four:
 * - 'pass': the check is met.
 * - 'info': a note, neither a pass nor a fault: a weight, a size, a figure used because none was given, or what to give
 *   to have something checked. A program that looks for faults reads 'warn' and 'fail' only.
 * - 'warn': worth a look: it may print or work badly, or it rests on an estimate.
 * - 'fail': it will not print or work as drawn.
 * @typedef {'pass' | 'info' | 'warn' | 'fail'} Level
 */

/**
 * One result of a check: its level and its words, and for programs a code (print.bridge, pin.strength, ...), the
 * numbers behind it, what it rests on and where it is. A package may add fields of its own, named in its README.
 * - level: how it stands (Level). text: in plain words, for people.
 * - code: what was checked, the same whatever the words say. values: the numbers behind it.
 * - refs: what it rests on (rules, parts, files). rule: the one rule it rests on, where there is one.
 * - at: where it is, a point in mm or a named place. box: the space it covers. between: what it lies between.
 * @typedef {{
 *   level: Level,
 *   text: string,
 *   code?: string,
 *   values?: Record<string, any>,
 *   refs?: Record<string, any>,
 *   rule?: string,
 *   at?: number[] | string,
 *   box?: { lo: number[], hi: number[] },
 *   between?: (string | number[])[],
 *   [field: string]: any,
 * }} Finding
 */

export {};
