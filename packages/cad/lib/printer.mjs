// The printer a project prints on, read once and one way for every check that holds a design to it: the screw, pin and
// magnet checks and v.fixings (design.mjs fixingsContext), the checks of a motor's shaft, a bearing's seat and a joint
// that turns on a pin (seats.mjs, motors.mjs) and a printed beam's (beams.mjs). The name is project.json's "printer",
// else cad.config.json's, else the kit's x1c (workspace.mjs printerOf); its figures are the workspace's own
// rules/<printer>.json, else the kit's set of that name. A figure that set leaves out is the kit's X1C's, and cited so,
// as @rulecad/fixings does it (issue #1095).
import path from '#path';
import { resolve } from '@rulecad/variables';
import { host, readJson, readKitJson } from './host.mjs';
import { RULE_DIRS, printerOf, wsRoot } from './workspace.mjs';
import { noRuleSet } from './rules.mjs';
import { evaluateNamed } from './expressions.mjs';
import { plainName } from './names.mjs';

const KIT = 'x1c';

/**
 * A printer as the checks read it.
 * @typedef {{ name: string, set: { name: string, rules: Record<string, any> } | null, files: string[],
 *   missing: string | null, figure: (rule: string) => { value: any, rule: string }, whole: () => { name: string, rules:
 *   Record<string, any> } | null }} ProjectPrinter
 *   name: the printer read (x1c where the one named has no rule set); set: its rule set, its values worked out; files:
 *   what it was read from; missing: why the printer named was not read, where it has no rule set; figure(rule): a
 *   figure and the rule it is, by its set's name (mk4.fit), a sum that does not work out left as it is written, for the
 *   check to say; whole(): the set where all of it works out, null where the one named has none. figure and whole refuse
 *   a set that cannot be read, and whole one that does not resolve
 */

// A rule of a set whose others do not all work out: its number, or the text it is written as
function workedOut(set, name, rule) {
  const value = (k, reading) => {
    const v = set.rules[k]?.value;
    if (typeof v !== 'string') return v;
    if (reading.includes(k)) throw new Error(`"${k}" refers back to itself`);
    const other = (n) => {
      const [first, ...rest] = n.split('.'),
        got = value(rest.length && first === name ? rest.join('.') : n, [...reading, k]);
      if (typeof got !== 'number') throw new Error(`no rule "${n}"`);
      return got;
    };
    return evaluateNamed(v, other, [name]);
  };
  try {
    return value(rule, []);
  } catch {
    return set.rules[rule].value; // (a word, or a sum that names no rule)
  }
}
// A printer from what was read of it
function printerFrom({ name, set, files = [], missing = null, unread = null, unresolved = null }) {
  const kit = readKitJson(`@rulecad/rules/${KIT}.json`);
  return {
    name: set?.name ?? (unread ? name : KIT),
    set,
    files,
    missing,
    figure: (rule) => {
      if (unread) throw unread;
      return set?.rules?.[rule]
        ? { value: set.rules[rule].value, rule: `${set.name}.${rule}` }
        : { value: kit.rules[rule]?.value, rule: `${KIT}.${rule}` };
    },
    whole: () => {
      if (unread ?? unresolved) throw unread ?? unresolved;
      return set;
    },
  };
}
/** The kit's own X1C, for a check handed no project's printer. @returns {ProjectPrinter} */
export const kitPrinter = () => printerFrom({ name: KIT, set: null });

/**
 * The printer a project names. Never throws for a set that is broken: the check that needs it does (figure, whole), so
 * a project whose designs rest on no printer is not stopped by one.
 * @param {string} project @param {{ dir?: string, rules?: string }} [release] a release's project folder and its own
 *   rules/ folder, whose printer and figures are read first: what it was drawn for then
 * @returns {ProjectPrinter}
 */
export function projectPrinter(project, { dir, rules = RULE_DIRS[0] } = {}) {
  const name = printerOf(project, dir),
    dirs = [rules, ...RULE_DIRS],
    files = [];
  const peek = (n) => {
    plainName(n, 'rule set name');
    const f = dirs.map((x) => path.join(x, `${n}.json`)).find((x) => host.exists(x));
    if (!f) throw new Error(noRuleSet(n, dirs));
    files.push(f);
    return readJson(f);
  };
  const putRight = 'put it right, or name another printer in project.json or cad.config.json';
  let read;
  try {
    read = peek(name);
  } catch (e) {
    // (a printer with no rule set is said where a print is checked; the checks then read the kit's, and say so)
    if (/^no rule set /.test(e.message)) return printerFrom({ name, set: null, files, missing: e.message });
    const unread = new Error(`the printer's rule set "${name}" can't be read (${e.message}): ${putRight}`);
    return printerFrom({ name, set: null, files, unread });
  }
  // A set that is there but does not resolve (a bad reference) is refused, saying why: dropped, the design was drawn
  // for no printer, and the print check then said there was none rather than what is wrong with it (issue #524)
  const where = path.relative(wsRoot(), files.at(-1)),
    known = read.name ?? name;
  let values = null,
    unresolved = null;
  try {
    values = resolve({ uses: [name] }, { load: peek }).values[known];
  } catch (e) {
    unresolved = new Error(`the printer's rule set "${name}" (${where}) does not resolve (${e.message}): ${putRight}`);
  }
  const worked = (k) => (unresolved ? workedOut(read, known, k) : values?.[k]);
  // (named by its file, as the project names it: a copy whose "name" still says x1c is not cited as the X1C's)
  const set = {
    name,
    rules: Object.fromEntries(
      Object.entries(read.rules || {}).map(([k, r]) => {
        const v = worked(k);
        return [k, typeof v === 'number' ? { ...r, value: v } : r];
      }),
    ),
  };
  return printerFrom({ name, set, files, unresolved });
}

/**
 * The figures of the project's printer a fit is held against, as a finding names them.
 * @param {{ printer?: ProjectPrinter }} s a built assembly, which carries its project's printer (assembly.mjs); the
 *   kit's X1C where one made by hand has none
 * @param {...string} rules the rules read, as hole_comp, fit
 * @returns {Record<string, any>} each rule read, by its name: { value, rule }; refs: the printer and the rules, for the
 *   finding; said: each rule with its size, in words; broken: which of them is no number of 0 or more, as nothing can
 *   be judged on it (else null); instead: that the X1C stands in for a printer with no rule set, to end a finding with
 */
export function figuresFor(s, ...rules) {
  const P = s.printer ?? kitPrinter(),
    read = Object.fromEntries(rules.map((k) => [k, P.figure(k)])),
    each = Object.values(read),
    bad = each.find((x) => !(Number.isFinite(x.value) && x.value >= 0));
  return {
    ...read,
    refs: { printer: P.name, rules: each.map((x) => x.rule) },
    said: each.map((x) => `${x.rule} ${+Number(x.value).toFixed(3)} mm`).join(', '),
    broken: bad ? `the printer's ${bad.rule} is not a number of 0 or more (${bad.value})` : null,
    instead: P.missing ? `. (${P.missing}: these are the kit's X1C's figures)` : '',
  };
}
