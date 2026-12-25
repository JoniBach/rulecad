// An expression read with the names it may use: the one way cad's own code works out an assembly's, a problem's, an
// anchor's or an analysis's figures. (@rulecad/variables' resolve does the same for a design's own variables.)
import { evaluate } from '@rulecad/variables';

/**
 * An expression worked out as evaluate does, with the names it may read before a dot given: one that is not a plain
 * name (pla-prusament, 28byj48, an item called lid-top) is then read as written, as a design's own variables read it,
 * and "pla-prusament.strength" is no sum. To subtract, write spaces round the minus.
 * @param {string | number} x the expression
 * @param {(name: string) => number} lookup the value of a name
 * @param {string[]} names the rule sets, items and the like that names in it may start with
 * @returns {number}
 */
export function evaluateNamed(x, lookup, names) {
  // (only the names the expression holds: an expression is parsed once for each list it is read with)
  return evaluate(x, lookup, { sets: typeof x === 'string' ? names.filter((n) => x.includes(`${n}.`)) : [] });
}

/**
 * The names with a dot that an expression reads (a rule set's, an item's), each once and as written, by the same reading
 * as evaluateNamed. An expression that can't be read names nothing: cad check says what is wrong with it.
 * @param {string | number} x the expression
 * @param {string[]} names the rule sets, items and the like that names in it may start with
 * @returns {string[]}
 */
export function namesIn(x, names) {
  const read = new Set(),
    noted = (n) => {
      read.add(n);
      return 1; // (only what it names is wanted, not what it comes to)
    };
  try {
    evaluateNamed(x, noted, names);
  } catch {
    // (every name was still noted where only the sum fails, a 1 / (a - b))
  }
  return [...read].filter((n) => n.includes('.'));
}
