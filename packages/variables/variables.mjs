// Rules and variables: every measurement a design uses, with what it says and where it comes from.
//   rules/<set>.json         shared facts (the printer, a standard), referred to as <set>.<rule>: x1c.line, mx.slot
//   <object>.json variables  the object's own values, by bare name: stem_arm. Values are numbers or expressions.
// Expressions are arithmetic only (+ - * / and brackets, min, max, round, and sind, cosd, tand of degrees) over numbers
// and names: parsed here, never
// eval'd, so a JSON file can't run code.
// A rule may hold a list (the lengths a screw is sold in): "value": [5, 6, 8, 10], each entry a number or an expression
// like any other value, all in the rule's one unit. A design reads it as an array (v.m3.lengths); in an expression only
// min() and max() take a list, and anything else refuses it by name.
// No imports and no file access: it runs in a browser as well. Rule sets are handed in (sets) or fetched by name
// through load(name), such as one that reads rules/<name>.json.

/** @typedef {{ value: number | string | (number | string)[], unit?: string, rule?: string, kind?: 'spec' | 'community' | 'default' | 'estimate' | 'measured' | 'derived', source?: string, licence?: string, checked?: string, label?: string, show?: boolean, interface?: boolean, tweak?: { min: number, max: number }, choice?: string[], type?: 'text' | 'anchor' | 'layout' | 'problem' }} Variable */
/** @typedef {{ name?: string, rules: Record<string, Variable> }} RuleSet */
/** @typedef {{ uses?: string[], variables?: Record<string, Variable>, [field: string]: any }} DesignObject */
/** @typedef {{ name: string, value: number | string, used?: boolean, set?: boolean, [field: string]: any }} Entry */

// An error with a code (var.unknown, set.range, …) and, where known, the JSON path to fix (variables.cap_h.value)
const fail = (code, message, path) => Object.assign(new Error(message), { code, ...(path ? { path } : {}) });

/**
 * What a refusal carries for programs, beside its words: the same shape as @rulecad/fea's (its refuse.mjs).
 * @typedef {{ field: string, got?: unknown, [more: string]: unknown }} Refused
 *   field: the input refused, by name ('src', 'lookup'; a variable's own name where its value is at fault); got: the
 *   value refused, as it was given (undefined where it was left out); more: anything else that helps
 */
/**
 * Refuses input: throws an Error whose message is `text`, in plain words for people, and which carries for programs a
 * `code` (what kind of fault: 'var.expression', 'shapes.input'), the `field` refused and the value it `got`. A program
 * branches on `code` and `field`, never on the words, which may change. It gives the error @rulecad/fea's refuse()
 * gives, and a test holds the two to the same shape. This package depends on nothing, so it keeps this copy, which
 * @rulecad/shapes throws through too.
 * @param {string} code what was refused: '<package>.<what>'
 * @param {string} text what is wrong and what to give instead
 * @param {Refused} refused the field refused and the value it got, and anything else worth carrying
 * @returns {never}
 */
export function refuse(code, text, { field, got, ...more }) {
  const e = Object.assign(new Error(text), { code, field, got, ...more });
  // (a stack keeps ten calls: this one is left out, so there is room for the line of the design that asked)
  Error.captureStackTrace?.(e, refuse);
  throw e;
}
// An expression refused: `src` as it was given
const unread = (src, text, more = {}) => refuse('var.expression', text, { field: 'src', got: src, ...more });
// An argument that is nothing, or no kind of thing the function reads: refused by name, before it is read into. What it
// got is said by its kind
const kindOf = (v) =>
  v === undefined ? 'nothing' : v === null ? 'null' : Array.isArray(v) ? 'a list' : `a value of type ${typeof v}`;
const wants = (ok, what, field, want, got) => {
  if (!ok) refuse('var.input', `${what}: ${want} (got ${kindOf(got)})`, { field, got });
};
const DEFINITION = 'give the variable as its JSON has it, { value, choice, type }',
  OPTIONS = 'its options are an object, or left out',
  SETS = "sets is a list of rule sets' names, or left out";

/**
 * A finding, in the kit's one shape (finding-type.mjs): its level and words, and for programs a code, the numbers
 * behind it and where it is.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info (a note, neither a pass nor a fault), warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */
/** The nine places an anchor variable may name: top, middle or bottom, then left, centre or right (tl to br). */
export const ANCHORS = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
/**
 * Whether a variable holds a name or text (a choice, a text, an anchor, a layout or a problem) rather than a number.
 */
export const isName = (d) => {
  wants(d != null, 'isName', 'd', DEFINITION, d);
  return !!(d.choice || ['text', 'anchor', 'layout', 'problem'].includes(d.type));
};
/**
 * The names a variable may hold: its choice, the nine anchors for an anchor, or null for any text.
 */
export const options = (d) => {
  wants(d != null, 'options', 'd', DEFINITION, d);
  return d.type === 'anchor' ? ANCHORS : d.type === 'text' ? null : d.choice;
};
/**
 * A name or text variable's value held to the names it may hold: the value (a choice may be a number), or an Error,
 * thrown, that says which names it may be (code var.choice, its field the variable's name).
 */
export function checkName(name, d, v) {
  wants(d != null, 'checkName', 'd', DEFINITION, d);
  const s = String(v),
    opts = options(d),
    listed = opts == null || Array.isArray(opts);
  if (!listed)
    refuse('var.input', `checkName: ${name}'s choice is a list of the names it may hold (got ${kindOf(opts)})`, {
      field: 'd.choice',
      got: opts,
    });
  const match = opts?.find((o) => String(o) === s);
  const at = { field: String(name), got: v };
  if (opts && match === undefined) refuse('var.choice', `${name} is one of ${opts.join(', ')} (got "${s}")`, at);
  if (!opts && s.length > (d.max ?? 16)) refuse('var.choice', `${name} is at most ${d.max ?? 16} characters`, at);
  return typeof match === 'number' ? match : s; // choices can be numbers too (a rotation: 0, 90, 180, 270)
}
const DEG = Math.PI / 180;
const FNS = {
  min: Math.min,
  max: Math.max,
  round: (x, step = 1) => Math.round(x / step) * step, // (a step of 0 is refused by evaluate)
  sind: (d) => Math.sin(d * DEG),
  cosd: (d) => Math.cos(d * DEG),
  tand: (d) => Math.tan(d * DEG),
}; // angles in degrees
// How many values each function takes, fewest and most, and how to say it
const ARITY = {
  min: [1, Infinity, 'one value or more'],
  max: [1, Infinity, 'one value or more'],
  round: [1, 2, 'one or two values (a number, and the step to round it to)'],
  sind: [1, 1, 'one value'],
  cosd: [1, 1, 'one value'],
  tand: [1, 1, 'one value'],
};
// The longest expression read, and how deep its brackets, signs and functions may nest: past either it is refused
// (var.too-long) rather than overflowing the stack as it is read or worked out
const LONGEST = 10000,
  DEEPEST = 200;
// An expression as an error message shows it: whole when short, else its start
const shortly = (src) => {
  if (typeof src === 'string') return JSON.stringify(src.length > 60 ? `${src.slice(0, 60)}…` : src);
  const j = JSON.stringify(src) ?? String(src); // (a list, or what is no value at all)
  return j.length > 60 ? `${j.slice(0, 60)}…` : j;
};
const tooLong = (src, text) => refuse('var.too-long', text, { field: 'src', got: src });

// ---------- expressions ----------
// A name is letters, digits and _, starting with a letter or _ (stem_arm, x1c.line), its parts joined by dots. A rule
// set named otherwise (pla-prusament, with hyphens, or 28byj48, which starts with a digit) is read as written when the
// caller names it in sets: so in "pla-prusament.strength_z" the - is part of the name, and to subtract, write spaces
// round the minus ("pla - prusament.strength_z"). Such a name is only taken before a dot and a rule's name.
const PLAIN = /^[a-z_]\w*$/i;
function tokens(src, sets = []) {
  const out = [],
    re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([a-z_][\w]*(?:\.[a-z_][\w]*)*)|([-+*/(),]))/giy,
    space = /\s*/y,
    rest = /[a-z_][\w]*(?:\.[a-z_][\w]*)*/iy;
  let m,
    at = 0;
  while (at < src.length) {
    space.lastIndex = at;
    space.exec(src);
    const from = space.lastIndex,
      set = sets.find((n) => src.startsWith(`${n}.`, from) && /[a-z_]/i.test(src[from + n.length + 1] || ''));
    if (set) {
      rest.lastIndex = from + set.length + 1;
      out.push({ id: `${set}.${rest.exec(src)[0]}` });
      at = rest.lastIndex;
      continue;
    }
    re.lastIndex = at;
    if (!(m = re.exec(src))) {
      if (/^\s*$/.test(src.slice(at))) break;
      unread(src, `can't read ${shortly(src.slice(at).trim())}`);
    }
    out.push(m[1] ? { n: Number(m[1]) } : m[2] ? { id: m[2] } : { op: m[3] });
    at = re.lastIndex;
  }
  return out;
}

// One grammar: an expression parsed once to a tree, which evaluate() and unitsOf() each walk. Nodes: { n } a number,
// { id } a name, { op: '+' | '-' | '*' | '/', a, b }, { neg: a } (or { pos: a }), { fn, args }.
//   expr = term (('+' | '-') term)* · term = unary (('*' | '/') unary)* · unary = ('-' | '+') unary | atom
//   atom = number | name | name '(' expr (',' expr)* ')' (a function of FNS) | '(' expr ')'
// sets: the rule sets' names that are not plain names, read as written (tokens).
const trees = new Map(); // (a design reads the same expressions over and over: each is parsed once)
function parse(src, sets = []) {
  const text = String(src),
    key = sets.length ? `${sets.join('\n')}\n\n${text}` : text;
  if (trees.has(key)) return trees.get(key);
  if (text.length > LONGEST)
    tooLong(
      src,
      `is ${text.length.toLocaleString('en-GB')} characters long: an expression is at most ${LONGEST.toLocaleString('en-GB')} (work it out in steps, a variable for each)`,
    );
  const t = tokens(text, sets);
  let i = 0,
    depth = 0;
  // Each bracket, sign and function call goes a level deeper: past DEEPEST the expression is refused
  const deeper = (read) => {
    if (++depth > DEEPEST)
      tooLong(
        src,
        `nests brackets, signs or functions more than ${DEEPEST} deep: write it in steps, a variable for each`,
      );
    const v = read();
    depth--;
    return v;
  };
  const peek = () => t[i],
    take = (op) => (t[i]?.op === op ? (i++, true) : false);
  const expr = () =>
    deeper(() => {
      let v = term();
      for (;;) {
        if (take('+')) v = { op: '+', a: v, b: term() };
        else if (take('-')) v = { op: '-', a: v, b: term() };
        else return v;
      }
    });
  const term = () => {
    let v = unary();
    for (;;) {
      if (take('*')) v = { op: '*', a: v, b: unary() };
      else if (take('/')) v = { op: '/', a: v, b: unary() };
      else return v;
    }
  };
  const unary = () => (take('-') ? { neg: deeper(unary) } : take('+') ? { pos: deeper(unary) } : atom());
  const atom = () => {
    const k = t[i++];
    if (!k) unread(src, 'ends too soon');
    if (k.n != null) return { n: k.n };
    if (k.op === '(') {
      const v = expr();
      if (!take(')')) unread(src, 'missing )');
      return v;
    }
    if (k.id && Object.hasOwn(FNS, k.id) && take('(')) {
      const args = peek()?.op === ')' ? [] : [expr()]; // (none: refused below, by how many it takes)
      while (args.length && take(',')) args.push(expr());
      if (!take(')')) unread(src, 'missing )');
      const [fewest, most, says] = ARITY[k.id];
      // (marked, so a rule with no unit that calls a function wrongly is refused rather than kept as text)
      if (args.length < fewest || args.length > most)
        unread(src, `${k.id} takes ${says}, not ${args.length}`, { arity: true });
      return { fn: k.id, args };
    }
    if (k.id) return { id: k.id };
    return unread(src, `unexpected "${k.op}"`);
  };
  const tree = expr();
  if (peek()) unread(src, `unexpected "${peek().op ?? peek().id ?? peek().n}"`);
  if (trees.size > 5000) trees.clear();
  trees.set(key, tree);
  return tree;
}

// A sum or product worked out from its left end, a step at a time: 1+1+1... is read as ((1+1)+1)..., thousands deep
// on its left side, and a call for each would run out of stack (on macOS first). How deep its other parts nest, the
// brackets, signs and functions, is held to DEEPEST.
function alongSum(x, walk, step) {
  const steps = [];
  for (; x.op; x = x.a) steps.push(x);
  let v = walk(x);
  while (steps.length) {
    const { b, op } = steps.pop();
    v = step(v, walk(b), op);
  }
  return v;
}

// With no lookup, no name has a value
const noValue = (name) => refuse('var.unknown', `no value for "${name}"`, { field: name });
// evaluate("line * 3", lookup) -> number. lookup(name) gives a name's value.
/**
 * One expression: + - * / and brackets, min, max, round, sind, cosd, tand, over numbers and names. Never runs code.
 * An expression that cannot be read or worked out is refused (code var.expression), and one over 10,000 characters, or
 * nested more than 200 deep (var.too-long); a name whose value is text, or a list outside min and max, is refused by
 * name (var.text, var.list). Each refusal carries the field refused and the value it got.
 * @param {string | number} src
 * @param {(name: string) => number} lookup the value of a name
 * @param {{ sets?: string[] }} [opts] sets: rule sets' names to read as written though they are not plain names
 * (pla-prusament, 28byj48), so "pla-prusament.strength_z" is one name
 * @returns {number}
 */
export function evaluate(src, lookup = noValue, opts = {}) {
  wants(opts !== null, 'evaluate', 'opts', OPTIONS, opts);
  const { sets = [] } = opts;
  wants(Array.isArray(sets), 'evaluate', 'opts.sets', SETS, sets);
  if (typeof src === 'number') {
    if (!Number.isFinite(src)) unread(src, 'is not a finite number');
    return src;
  }
  let asking = false; // (while the caller's lookup runs: an error out of it is the caller's own)
  const walk = (x, list = false) => {
    // list: inside min() or max(), where a name may be a list rule
    if (x.n != null) return x.n;
    if (x.id != null) {
      wants(
        typeof lookup === 'function',
        'evaluate',
        'lookup',
        'give a function of a name that gives its value',
        lookup,
      );
      asking = lookup !== noValue;
      const v = lookup(x.id),
        at = { field: x.id, got: v };
      asking = false;
      if (Array.isArray(v) && !list)
        refuse('var.list', `"${x.id}" is a list: take min(${x.id}) or max(${x.id}), or read it in the design`, at);
      if (typeof v === 'string')
        refuse('var.text', `"${x.id}" is text (${shortly(v)}), not a number, so it can't be worked out with`, at);
      return v;
    }
    if (x.neg) return -walk(x.neg);
    if (x.pos) return walk(x.pos);
    if (x.fn) {
      const spread = x.fn === 'min' || x.fn === 'max';
      const args = x.args.flatMap((a) => walk(a, spread));
      if (x.fn === 'round' && args[1] === 0)
        unread(src, `round(${args[0]}, 0): the step to round to is 0: give a step above 0, such as 0.5`);
      return FNS[x.fn](...args);
    }
    return alongSum(x, walk, (a, b, op) => (op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b));
  };
  let v;
  try {
    v = walk(parse(src, setNames(sets)));
  } catch (e) {
    // Reading an expression goes many calls deep, and a stack keeps ten: what is refused here is told as from the line
    // that called evaluate, so cad check can name that line of a design
    if (!asking) Error.captureStackTrace?.(e, evaluate);
    throw e;
  }
  if (!Number.isFinite(v)) unread(src, 'is not a finite number');
  return v;
}
// The names of sets an expression must read as written (not plain names), longest first, so of pla-prusament-hf and
// pla-prusament the longer is read when both are in use
const setNames = (sets) => sets.filter((n) => !PLAIN.test(n)).sort((a, b) => b.length - a.length);

// ---------- units ----------
// A unit as powers of its parts: "mm" {mm: 1}, "mm²" {mm: 2}, "deg" {deg: 1}. Numbers and names with no unit are
// unknown (null), which matches anything: only units that are both known and different are a problem.
// A unit of several parts is read part by part: "N m" (or N·m) is newtons times metres, "N/mm" newtons per millimetre,
// "mm4" (mm⁴, mm^4) millimetres to the fourth. A unit with any part that is not physical (rpm, teeth, EUR) is unknown.
const SUP = { '²': 2, '³': 3, '⁴': 4 },
  ALIAS = { '°': 'deg', degrees: 'deg', degree: 'deg' },
  // Units that are others combined: a megapascal is a newton per square millimetre, so a force over an area is a stress,
  // and a pascal a newton per square metre (a stress, but a million times smaller: m and mm are units apart here)
  DERIVED = { MPa: { N: 1, mm: -2 }, Pa: { N: 1, m: -2 } },
  NAMED = [
    ['MPa', DERIVED.MPa],
    ['Pa', DERIVED.Pa],
  ]; // (and shown by its name when a sum comes to it)
// Stresses of other sizes, each a unit of its own: a modulus in GPa used as MPa is a thousand times off, so a sum mixing
// them with MPa is refused by name, never scaled without a word (issue #861). An American sheet's psi and ksi too.
const SIZED = new Set(['GPa', 'kPa', 'psi', 'ksi']);
// Physical units only: counts (keys, u, rows, %) are plain numbers, so 12 keys × 19.05 mm is a length
const PHYSICAL = new Set([
  'mm',
  'cm',
  'm',
  'in',
  'deg',
  'rad',
  'g',
  'kg',
  'N',
  'W',
  'V',
  'A',
  's',
  'ms',
  'Hz',
  'mAh',
  'Wh',
]);
// One part of a unit, with its power: mm, mm², mm4, mm^4, MPa, GPa, psi; null when it is not a physical unit
function unitPart(part, sign) {
  const m = /^([a-zA-Z°]+)(?:([²³⁴])|\^?(-?\d+))?$/.exec(part);
  if (!m) return null;
  const base = ALIAS[m[1]] || m[1],
    power = sign * (m[2] ? SUP[m[2]] : m[3] ? Number(m[3]) : 1);
  if (DERIVED[base]) return Object.fromEntries(Object.entries(DERIVED[base]).map(([k, n]) => [k, n * power]));
  return (PHYSICAL.has(base) || SIZED.has(base)) && power ? { [base]: power } : null;
}
function parseUnit(u) {
  if (u == null || u === '') return null;
  // the parts before the first / multiply, each part after a / divides: "N mm/rad", "g/cm³", "N/strain/mm"
  const [top, ...under] = String(u).trim().split('/'),
    lead = /^([a-zA-Z°]+)/.exec(top)?.[1];
  let out = {};
  for (const [text, sign] of [[top, 1], ...under.map((x) => [x, -1])]) {
    const parts = text.split(/[\s·*]+/).filter(Boolean);
    if (!parts.length) return null; // (1/K: a number per kelvin; not one of these)
    for (const part of parts) {
      const p = unitPart(part, sign);
      // (a part that isn't physical: unknown, unless the unit starts with one, mm/min or W/mK, which is then held
      // whole, as one unit of its own, so it still differs from mm or W)
      if (!p) return PHYSICAL.has(ALIAS[lead] || lead) ? { [String(u).trim()]: 1 } : null;
      out = combine(out, p, 1);
    }
  }
  return out;
}
const showUnit = (x) =>
  x == null
    ? 'a number'
    : (NAMED.find(([, u]) => sameUnit(u, x) && Object.keys(x).length)?.[0] ??
      (Object.keys(x).length
        ? Object.entries(x)
            .map(([k, n]) => (n === 1 ? k : n === 2 ? `${k}²` : n === 3 ? `${k}³` : `${k}^${n}`))
            .join('·')
        : 'a plain number'));
const sameUnit = (a, b) =>
  a == null ||
  b == null ||
  (Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, n]) => b[k] === n));
const combine = (a, b, sign) => {
  if (a == null)
    return sign > 0 ? b : b == null ? null : Object.fromEntries(Object.entries(b).map(([k, n]) => [k, -n]));
  /* (a plain number over a unit: 2 / w is per mm) */ if (b == null) return a;
  const o = { ...a };
  for (const [k, n] of Object.entries(b)) {
    o[k] = (o[k] || 0) + sign * n;
    if (!o[k]) delete o[k];
  }
  return o;
};

/**
 * The unit an expression comes to, and any mixing of units on the way (mm added to degrees, a sine of millimetres).
 * Units of several parts are read part by part ("N m", "N/mm", "mm⁴"), and MPa is a newton per square millimetre;
 * Pa a newton per square metre, and GPa, kPa, psi and ksi each a unit of its own, so a sum mixing them with MPa is listed.
 * @param {string | number} src @param {(name: string) => string | undefined} unitOf a name's unit
 * @param {{ sets?: string[] }} [opts] sets: rule sets' names read as written, as evaluate's
 * @returns {{ unit: string | null, problems: string[] }}
 */
export function unitsOf(src, unitOf, opts = {}) {
  wants(opts !== null, 'unitsOf', 'opts', OPTIONS, opts);
  const { sets = [] } = opts;
  wants(Array.isArray(sets), 'unitsOf', 'opts.sets', SETS, sets);
  if (typeof src === 'number') return { unit: null, problems: [] };
  let tree;
  try {
    tree = parse(src, setNames(sets));
  } catch {
    return { unit: null, problems: [] };
  } // (an expression that doesn't parse: evaluate says so)
  const problems = [];
  const add = (a, b, op) => {
    if (!sameUnit(a, b))
      problems.push(`${op === '+' ? 'adds' : 'takes'} ${showUnit(b)} ${op === '+' ? 'to' : 'from'} ${showUnit(a)}`);
    return a ?? b;
  };
  const walk = (x) => {
    if (x.n != null) return null;
    if (x.id != null) {
      wants(typeof unitOf === 'function', 'unitsOf', 'unitOf', 'give a function of a name that gives its unit', unitOf);
      return parseUnit(unitOf(x.id));
    }
    if (x.neg) return walk(x.neg);
    if (x.pos) return walk(x.pos);
    if (x.fn) {
      const args = x.args.map(walk);
      if (['sind', 'cosd', 'tand'].includes(x.fn)) {
        if (args[0] && !sameUnit(args[0], { deg: 1 }))
          problems.push(`takes ${x.fn} of ${showUnit(args[0])}, not degrees`);
        return {};
      }
      if (x.fn === 'round') return args[0];
      return args.reduce((a, b) => add(a, b, '+'));
    }
    return alongSum(x, walk, (a, b, op) =>
      op === '+' || op === '-' ? add(a, b, op) : combine(a, b, op === '*' ? 1 : -1),
    );
  };
  const v = walk(tree);
  return { unit: v == null ? null : showUnit(v), problems, value: v };
}

// A value set from outside (--set h=12.5): a finite number, or a number written in decimals (spaces round it allowed,
// and an exponent: 1e3). Anything else, an empty value, true, 0x5 or 12mm, is NaN, which a range refuses; Number()
// alone would read '' as 0, true as 1 and ' 0x5 ' as 5.
const decimal = (v) =>
  typeof v === 'number'
    ? v
    : typeof v === 'string' && /^\s*[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?\s*$/i.test(v)
      ? Number(v)
      : NaN;
// Names that every object in JavaScript carries: as a variable's or a rule's name they would be lost from values, or
// change what it inherits, so they are refused
const RESERVED = ['__proto__', 'constructor', 'prototype'];
// The variables' and rules' names, and the rule sets' names in use, checked before anything is worked out: none is
// one of RESERVED, and no two rule sets read as one name in an expression (pa-cf and pa_cf: pa_cf.k would read either)
function sameNames(ruleSets, vars) {
  for (const s of Object.keys(ruleSets))
    if (RESERVED.includes(s))
      throw fail(
        'var.name',
        `"${s}" can't be the name of a rule set: every object carries a ${s} of its own, so its rules would be lost. Rename the file`,
        'uses',
      );
  const where = [
    ...Object.keys(vars).map((k) => [k, `variables.${k}`]),
    ...Object.entries(ruleSets).flatMap(([s, rs]) => Object.keys(rs.rules).map((r) => [r, `rules.${s}.${r}`])),
  ];
  for (const [name, path] of where)
    if (RESERVED.includes(name))
      throw fail(
        'var.name',
        `"${name}" can't be the name of a variable or a rule: every object carries a ${name} of its own, so the value would be lost. Give it another name`,
        path,
      );
  const seen = new Map();
  for (const s of Object.keys(ruleSets)) {
    const key = s.replace(/_/g, '-');
    if (seen.has(key))
      throw fail(
        'rules.clash',
        `the rule sets "${seen.get(key)}" and "${s}" read as one name in an expression (a _ reads as a -), so ${s.replace(/-/g, '_')}.<rule> could mean either: use one of them, or rename one file`,
        'uses',
      );
    seen.set(key, s);
  }
}
// The name in list nearest to name, when it is near enough to be a typo of it (a letter or two different): or null
function nearest(name, list) {
  let best = null,
    bestCost = name.length <= 3 ? 2 : 3; // (one letter off in a short name, two in a longer one)
  for (const c of list) {
    const cost = distance(name, c);
    if (cost < bestCost) [best, bestCost] = [c, cost]; // (the first of the nearest wins a tie)
  }
  return best;
}
// How many letters to add, remove, change or swap round to make b of a
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}
const meant = (name, list) => {
  const n = nearest(name, list);
  return n ? ` (did you mean "${n}"?)` : '';
};
// Words a rule holds with no unit: one word of letters, digits and _, or several joined by hyphens (radial, t-slot,
// A2-70, slot-6-8020). Such a value that names nothing is text; any other that reads as an expression must work out.
const WORD = /^[a-z0-9_]+(?:-[a-z0-9_]+)*$/i;
const UNKNOWN = ['var.unknown', 'var.unknown-rule', 'var.unknown-set'];
// Whether text reads as an expression (whatever its names hold). A function given the wrong number of values
// (sind(30, 99)) is an expression written wrongly; one too long or deep to read is judged by its words alone (couldBe)
const reads = (src, sets) => {
  try {
    parse(src, setNames(sets));
    return true;
  } catch (e) {
    if (e.code === 'var.too-long') return couldBe(src, sets);
    return !!e.arity; // (else it doesn't: it is text)
  }
};
// Whether text could be an expression, read without working it out: every character is one an expression has, and no
// two names or numbers stand side by side (as words in a sentence do)
const couldBe = (src, sets) => {
  let t;
  try {
    t = tokens(String(src), setNames(sets));
  } catch {
    return false;
  }
  const operand = (k) => k.n != null || k.id != null;
  return !t.some((k, i) => i > 0 && operand(k) && operand(t[i - 1]));
};

/** The name a design gives the printer its project prints on, whichever that is: printer.line (resolve's printer option) */
export const PRINTER = 'printer';
// resolve(object, { sets, set }) -> { values, entries }
//   values:  { stem_arm: 1.27, x1c: { line: 0.42, … }, mx: { … } } for the design's main()
//   entries: every variable and every rule in the sets used, with its resolved value, for checks and the rules
//            card; a rule's entry has used: true if a variable refers to it
// object: { uses: ['x1c', 'mx'], variables: { name: { value, unit, rule, source, label, show, interface, tweak } } }
// display: { name: value } for a lighter on-screen copy only (fewer segments, no fine detail): not checked, and it
// wins over set, since it only changes what a screen draws.
// set: { name: value } overrides tweakable variables, within their tweak range, and the inputs below.
// Variables are numbers unless they say otherwise; these hold names or text, which the design reads and expressions
// can't use:
//   { "value": "grid", "choice": ["grid", "staggered-54"] }    one of a list
//   { "type": "text", "value": "", "max": 8 }                  free text, e.g. a keycap's legend
//   { "type": "anchor", "value": "mc" }                        one of 9 places on a face: tl tc tr, ml mc mr, bl bc br
//   { "type": "layout", "value": "grid", "choice": [...] }     a layout file in the project's layouts/ (or a built-in)
//   { "type": "problem", "value": "lever" }                   an optimisation problem in the project's problems/
/**
 * Every variable's value, and an entry for each variable and rule for checks and rule cards.
 * @param {DesignObject} object
 * printer: the name of the rule set "printer" stands for, where uses names it (the project's printer, as x1c): its rules
 * are then read as printer.<rule>, and the design reads them as values.printer. A set handed in as sets.printer wins.
 * @param {{ sets?: Record<string, RuleSet>, set?: Record<string, number | string>, display?: Record<string, number | string>, load?: (name: string) => RuleSet, printer?: string }} [opts]
 * @returns {{ values: Record<string, any>, entries: Entry[], deps: Record<string, string[]>, units: { name: string, path: string, message: string }[] }}
 *   deps: each name with the names its own expression reads; units: each variable whose expression mixes units, or
 *   comes to a unit other than the one it says (empty when they all agree)
 */
export function resolve(object, opts = {}) {
  wants(object != null, 'resolve', 'object', "give the design's JSON, { uses, variables }", object);
  wants(opts !== null, 'resolve', 'opts', OPTIONS, opts);
  const { sets = {}, set = {}, display = {}, load, printer } = opts;
  wants(
    !object.uses || Array.isArray(object.uses),
    'resolve',
    'uses',
    "uses is a list of rule sets' names",
    object.uses,
  );
  wants(set !== null, 'resolve', 'opts.set', 'set is an object, { name: value }, or left out', set);
  wants(display !== null, 'resolve', 'opts.display', 'display is an object, { name: value }, or left out', display);
  // Names are looked up as an object's own, never inherited: a name nobody defined (toString) is unknown, not
  // whatever every object happens to carry (and __proto__, constructor and prototype are refused as names: sameNames)
  const own = (o, k) => (o != null && Object.hasOwn(o, k) ? o[k] : undefined);
  const ruleSets = Object.fromEntries(
    (object.uses || []).map((u) => {
      // "printer" names the printer the caller says (a project's), read as printer.<rule>: unless a set of that name
      // is handed in, which is read as it is
      const alias = u === PRINTER && !own(sets, u);
      if (alias && printer == null)
        throw fail(
          'rules.missing',
          `"${PRINTER}" in uses names the project's printer, and none was named: give the printer option (the name of its rule set, as x1c), or hand a set in as sets.${PRINTER}`,
          'uses',
        );
      const s = alias ? own(sets, printer) || (load ? load(printer) : null) : own(sets, u) || (load ? load(u) : null);
      if (!s)
        throw fail(
          'rules.missing',
          alias
            ? `no rule set "${printer}" for the printer that "${PRINTER}" names (hand it in as sets.${printer}, or give a load function)`
            : `no rule set "${u}" (hand it in as sets.${u}, or give a load function)`,
          'uses',
        );
      if (typeof s.then === 'function')
        throw fail(
          'rules.async',
          `the load function gave a promise for "${u}": load must return the rule set itself (fetch it first, and hand it in as sets.${u})`,
          'uses',
        );
      if (!s.rules || typeof s.rules !== 'object')
        throw fail('rules.shape', `rule set "${alias ? printer : u}" has no "rules"`, 'uses');
      return [alias ? PRINTER : s.name || u, s];
    }),
  );
  const vars = object.variables || {};
  sameNames(ruleSets, vars);
  for (const name of Object.keys(ruleSets))
    if (own(vars, name) || own(vars, name.replace(/-/g, '_')))
      throw fail(
        'var.clash',
        `"${name}" is a rule set in uses and a variable too: rename the variable, so each name means one thing`,
        `variables.${own(vars, name) ? name : name.replace(/-/g, '_')}`,
      );
  // A name's value held to the names it may be. Where the fault is in the object's own JSON (the variable's value, or a
  // choice that is no list) the refusal says where; a wrong name handed in (set, display) has no place there
  const named = (name, d, v) => {
    try {
      return checkName(name, d, v);
    } catch (e) {
      if (e.code !== 'var.choice') e.path = `variables.${name}.choice`;
      else if (v === d.value) e.path = `variables.${name}.value`;
      throw e;
    }
  };
  // A tweak range's ends are plain numbers. An end written as an expression ("wall * 2") would be compared as text
  // below, and a number is never smaller or larger than text, so every value set would pass: refuse it by name, set or
  // not, as the object schema does (issue #756)
  for (const [k, d] of Object.entries(vars)) {
    if (!d || typeof d !== 'object' || d.tweak == null) continue;
    for (const end of ['min', 'max']) {
      const x = d.tweak[end];
      if (typeof x !== 'number' || !Number.isFinite(x))
        throw fail(
          'var.tweak',
          `${k}'s tweak range needs a plain number for its ${end}, not ${x === undefined ? 'nothing' : typeof x === 'string' ? JSON.stringify(x) : String(x)}: write the figure itself (an expression is not worked out there)`,
          `variables.${k}.tweak.${end}`,
        );
    }
  }
  for (const [k, v] of Object.entries(set)) {
    const d = own(vars, k);
    if (!d)
      throw fail(
        'set.unknown',
        `no variable "${k}" to set (variables: ${Object.keys(vars).join(', ')})`,
        `variables.${k}`,
      );
    if (isName(d)) {
      named(k, d, v);
      continue;
    }
    if (!d.tweak)
      throw fail(
        'set.fixed',
        `"${k}" is fixed by its rule; only variables with a tweak range can be set`,
        `variables.${k}.tweak`,
      );
    const n = decimal(v);
    if (!Number.isFinite(n) || n < d.tweak.min || n > d.tweak.max)
      throw fail(
        'set.range',
        `${k} must be a number from ${d.tweak.min} to ${d.tweak.max}${Number.isFinite(n) ? '' : ` (got ${typeof v === 'string' ? JSON.stringify(v) : String(v)}: write the number in figures, such as 12.5)`}`,
        `variables.${k}.tweak`,
      );
  }

  // deps: each name's own references (what its expression reads), for explaining a value; stack: whose expression is being read
  const done = new Map(),
    busy = new Set(),
    deps = new Map(),
    stack = [];
  const pathOf = (name) => (name.includes('.') ? `rules.${name}.value` : `variables.${name}.value`);
  const names = Object.keys(ruleSets); // (read as written in an expression: pla-prusament.strength_z, 28byj48.shaft_diameter)
  const ruleOf = (name) => {
    let [t, r] = name.split('.');
    if (!own(ruleSets, t)) t = t.replace(/_/g, '-');
    return ruleSets[t]?.rules[r];
  };
  const lookup = (name) => {
    if (stack.length) deps.get(stack[stack.length - 1]).add(name);
    if (done.has(name)) return done.get(name);
    if (busy.has(name)) throw fail('var.cycle', `"${name}" refers back to itself`, pathOf(name));
    busy.add(name);
    let src, where;
    if (name.includes('.')) {
      let [s, r, end, more] = name.split('.');
      if (more !== undefined || (end !== undefined && end !== 'low' && end !== 'high'))
        throw fail(
          'var.unknown-rule',
          `"${name}": a rule is named <set>.<rule>, with one dot, and the ends of its range <set>.<rule>.low and <set>.<rule>.high`,
        );
      if (!own(ruleSets, s) && own(ruleSets, s.replace(/_/g, '-'))) s = s.replace(/_/g, '-'); // mx_switch.housing_top reads the set named mx-switch (a - is a minus here)
      if (!own(ruleSets, s))
        throw fail(
          'var.unknown-set',
          `"${name}": rule set "${s}" isn't in uses (${names.join(', ') || 'none'})${meant(s, names)}`,
        );
      if (!own(ruleSets[s].rules, r))
        throw fail('var.unknown-rule', `"${name}": no rule "${r}" in ${s}${meant(r, Object.keys(ruleSets[s].rules))}`);
      // An end of the range a value is found in (pa_cf.strength.low): a number beside the value, in the same unit
      if (end !== undefined) {
        const d = ruleSets[s].rules[r],
          ranged = Object.entries(ruleSets[s].rules)
            .filter(([, x]) => typeof x[end] === 'number')
            .map(([k]) => k);
        busy.delete(name);
        if (typeof d[end] !== 'number')
          throw fail(
            'var.range',
            `"${name}": ${s}.${r} gives no ${end} (${ranged.length ? `the rules in ${s} with a range: ${ranged.join(', ')}` : `no rule in ${s} gives a range`}), so read its value, ${s}.${r}`,
            `rules.${s}.${r}`,
          );
        deps.set(name, new Set([`${s}.${r}`]));
        done.set(name, d[end]);
        return d[end];
      }
      src = ruleSets[s].rules[r].value;
      where = (n) => (n.includes('.') ? n : `${s}.${n}`); // a rule's names are its own set's
    } else {
      const d = own(vars, name);
      if (!d) throw fail('var.unknown', `no variable "${name}"${meant(name, Object.keys(vars))}`);
      const shown = Object.hasOwn(display, name),
        given = Object.hasOwn(set, name);
      if (isName(d)) {
        busy.delete(name);
        const c = named(name, d, shown ? display[name] : given ? set[name] : d.value);
        done.set(name, c);
        return c;
      }
      src = shown ? display[name] : given ? Number(set[name]) : d.value;
      where = (n) => n; // display: the screen's settings win
      if (src === undefined) throw fail('var.value', `"${name}" has no value`, `variables.${name}`);
      if (Array.isArray(src))
        throw fail(
          'var.list',
          `"${name}" is a list: only a rule in a rule set holds a list (a design reads it as v.<set>.<rule>)`,
          `variables.${name}.value`,
        );
    }
    let v;
    deps.set(name, new Set());
    stack.push(name);
    // A list rule: each entry through the same grammar, so the list is numbers by the time a design reads it
    const each = (x) => {
      if (typeof x !== 'number' && typeof x !== 'string')
        throw fail('var.expression', 'each entry of a list is a number or an expression');
      const n = evaluate(x, (k) => lookup(where(k)), { sets: names });
      if (Array.isArray(n)) throw fail('var.expression', 'holds a list inside a list');
      return n;
    };
    try {
      v = Array.isArray(src) ? src.map(each) : evaluate(src, (n) => lookup(where(n)), { sets: names });
      if (Array.isArray(v) && !v.length) throw fail('var.expression', 'is an empty list');
    } catch (e) {
      busy.delete(name);
      stack.pop();
      // A rule with words for a value and no unit (a bearing's "radial", a pinout) is text, read as it is: one word,
      // or words that don't read as an expression. One that does, and names something that isn't there, is a typo
      // ("lnie * 3"): refused by name, rather than handed to the design as text
      if (name.includes('.') && typeof src === 'string' && !ruleOf(name)?.unit) {
        if (WORD.test(src.trim()) || !reads(src, names)) {
          done.set(name, src);
          return src;
        }
        if (UNKNOWN.includes(e.code) && !e.path)
          throw fail(
            'var.unknown',
            `"${name}" = ${shortly(src)}: ${e.message.replace(/^"[^"]*": /, '')}. A rule with no unit is kept as text only when it is one word (radial, t-slot) or doesn't read as an expression: correct the name`,
            pathOf(name),
          );
      }
      // (another variable's wrong choice, met as this expression reads it, is this expression's fault to say)
      const code = !e.code || e.code === 'var.choice' ? 'var.expression' : e.code;
      const out =
        e.message.startsWith('"') || e.message.startsWith('no ')
          ? e
          : fail(code, `"${name}" = ${shortly(src)}: ${e.message}`);
      if (!out.path) out.path = pathOf(name); // the first expression that reads the bad name: where to fix it
      throw out;
    }
    stack.pop();
    busy.delete(name);
    done.set(name, v);
    return v;
  };

  const values = {},
    entries = [];
  for (const [name, d] of Object.entries(vars)) {
    values[name] = lookup(name);
    entries.push({
      name,
      ...d,
      value: values[name],
      expr: typeof d.value === 'string' ? d.value : undefined,
      set: Object.hasOwn(set, name),
    });
  }
  // Units: each variable's expression, its names' units mixed only where they agree, and coming to the unit it says
  const unitOf = (n) =>
    n.includes('.')
      ? (ruleSets[n.split('.')[0].replace(/_/g, '-')]?.rules[n.split('.')[1]]?.unit ??
        ruleSets[n.split('.')[0]]?.rules[n.split('.')[1]]?.unit)
      : vars[n]?.unit;
  const units = [];
  for (const [name, d] of Object.entries(vars)) {
    if (typeof d.value !== 'string' || isName(d)) continue;
    const r = unitsOf(d.value, unitOf, { sets: names }),
      said = parseUnit(d.unit);
    for (const p of r.problems)
      units.push({ name, path: `variables.${name}.value`, message: `"${name}" = ${d.value}: ${p}` });
    if (said && r.value && !sameUnit(said, r.value))
      units.push({
        name,
        path: `variables.${name}.unit`,
        message: `"${name}" comes to ${r.unit}, but its unit says ${showUnit(said)}`,
      });
  }
  const used = new Set([
    ...done.keys(),
    ...[...deps].filter(([k]) => k.split('.').length === 3).flatMap(([, v]) => [...v]),
  ]); // rules the variables actually refer to (directly or through other rules)
  for (const [s, rs] of Object.entries(ruleSets)) {
    values[s] = {};
    for (const [r, d] of Object.entries(rs.rules)) {
      values[s][r] = lookup(`${s}.${r}`);
      entries.push({
        name: `${s}.${r}`,
        ...d,
        value: values[s][r],
        expr: typeof d.value === 'string' ? d.value : undefined,
        used: used.has(`${s}.${r}`),
        ...(rs.private ? { private: true } : {}),
      });
    }
    if (rs.footprints) values[s].footprints = rs.footprints; // pad data for boards (v.esp32c6.footprints.module), as the set gives it
    if (rs.circuit) values[s].circuit = rs.circuit;
    const pinMaps = Object.entries(rs.rules).filter(([, d]) => d.pins); // rules' pin maps (package pin: name), as v.rp2040.pinMaps.gpio
    if (pinMaps.length) values[s].pinMaps = Object.fromEntries(pinMaps.map(([r, d]) => [r, d.pins])); // (camel case: no rule is named so) // a whole board's circuit, from cad clone (v.sea_picro.circuit), for @rulecad/pcb's clone()
  }
  return { values, entries, deps: Object.fromEntries([...deps].map(([k, v]) => [k, [...v]])), units };
}

// Round for display: at most 2 decimals, no trailing zeros.
/** A number to two decimals at most; a name as it is. @param {number | string} n @returns {string} */
// A published rule set, held to what makes it traceable: every value says what it is, how far to trust it, where it
// comes from and when it was checked. A set with "part" (a motor) uses the shared names in vocabulary (the rule sets'
// vocabulary.json), every required one, each in its unit; an older set says which of its rules is which in "interface".
// A vocabulary may also say what must hold between a part's figures, in "checks": { "<part>": [ … ] }, each one of
//   { "ascending": ["tap_drill", "major_diameter", "clearance"], "says": "…" }   the names it has, each larger than the last
//   { "near": "tap_drill", "to": "major_diameter - pitch", "within": "0.2 * pitch", "says": "…" }   expressions over its own rules
// and a field marked "list": true holds a list (the lengths a screw is sold in), which must ascend.
// A number may carry the range it is found in, "low" and "high" (a printed plastic's, which varies with the printer and
// the spool), each a number in its unit, low at most the value and high at least it.
// A check may say "when": { "mount_pattern": "square" }, and holds only where the set's rules have those values. Every
// set, with a part or without (a material, a printer), is held to the vocabulary's units, and to its "ranges": a rule
// by that name is in that unit and between low and high, so a density written in kg/m³ fails rather than weighing a
// part a thousand times over: { "density": { "unit": "g/cm³", "low": 0.01, "high": 23, "says": "…" } }.
// A source says something (not blank), and checked is a real day, no later than today. A variant is held to the same:
// its kind, its source and the day it was checked.
const KINDS = ['measured', 'spec', 'community', 'default', 'derived', 'estimate'];
const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const DAY = 86400000;
// What is wrong with a checked date, or nothing: the shape YYYY-MM-DD, a day the calendar has, and not after today
// (today by the clock of anywhere in the world, so a date written east of Greenwich passes)
function badDate(d, now = Date.now()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof d === 'string' ? d : '');
  if (!m) return `the date it was last checked, YYYY-MM-DD (got ${JSON.stringify(d)})`;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  if (new Date(t).toISOString().slice(0, 10) !== d) return `${d} is no day of the calendar`;
  if (t > now + DAY) return `${d} is after today: checked is the day it was last checked`;
  return '';
}
const said = (s) => typeof s === 'string' && s.trim() !== '';
// A rule set's checks that hold whatever its part: the vocabulary's ranges for a figure by its name
function rangeFindings(name, r, range, units, f) {
  if (!range || !finite(r.value)) return;
  const want = range.unit ?? null,
    got = r.unit === '' ? null : (r.unit ?? null);
  if (want !== got) {
    if (got == null || units.includes(got))
      f(
        'rules.unit',
        `${name} is ${want == null ? 'a plain number, with no unit' : `in ${JSON.stringify(want)}`}, not ${JSON.stringify(r.unit ?? null)}: ${range.says}`,
        name,
      );
  } else if (!(r.value >= range.low && r.value <= range.high))
    f(
      'rules.sense',
      `${name} (${r.value}${want ? ` ${want}` : ''}) is not between ${range.low} and ${range.high}: ${range.says}`,
      name,
      { value: r.value, low: range.low, high: range.high },
    );
}
// What people write where a rule set's unit is one of the list's: words for a plain number, and units of the same sort
// as one it has, each under the one to give instead. Read with no regard to case, spaces, dots or raised figures
const PLAIN_WORDS =
  'count counts number numbers quantity qty pcs pieces pc items each ea ratio fraction share factor multiplier coefficient scale none unitless dimensionless plain x -'.split(
    ' ',
  );
const SAME_SORT = {
  mm: 'cm m um µm μm nm km in inch inches ft mil thou millimetre millimetres millimeter millimeters',
  'mm²': 'cm2 m2 in2',
  'mm³': 'cm3 m3 ml l litre litres',
  deg: 'rad rads radian radians mrad grad gradians turn turns rev revs',
  MPa: 'pa kpa gpa psi ksi bar',
  g: 'mg oz gram grams',
  kg: 'lb lbs t tonne tonnes',
  N: 'kn mn lbf kgf newton newtons',
  'N m': 'ncm nmm kgcm ozin',
  s: 'ms us min mins minute minutes h hour hours sec secs second seconds',
  A: 'ma amp amps',
  V: 'mv kv volt volts',
  W: 'mw kw watt watts',
  degC: 'k f degf °f c celsius kelvin',
  '%': 'percent pct',
  Hz: 'khz mhz',
  ohm: 'ω ohms kohm',
  'g/cm³': 'kg/m3',
};
const plainly = (u) =>
  u
    .toLowerCase()
    .replace(/[\s·.*^]/g, '')
    .replace(/[²³⁴]/g, (c) => String(SUP[c]));
// What to write for a unit the list lacks, and always how a count, a ratio and an angle are given (issue #1191: a user
// who wrote count, ratio and rad was shown forty units, and not the empty one that two of the three wanted). In turn:
// a word for a plain number (ratio), the same unit written another way (mm2, Nm, N/mm²), a unit of the same sort (cm:
// its value is then worked out in mm), and the units a letter or two away (tooth: teeth)
function unitAdvice(r, units) {
  const unit = typeof r.unit === 'string' ? r.unit : '',
    got = `unit ${JSON.stringify(r.unit)} is not one a rule set takes`,
    quoted = (list) => list.map((u) => JSON.stringify(u)).join(', '),
    as = plainly(unit),
    power = parseUnit(unit),
    known = units.filter(Boolean);
  if (units.includes('') && PLAIN_WORDS.includes(as))
    return `${got}: give "unit": "", as a count or a ratio is a plain number, and say in its "rule" what it is of`;
  const same = known.find((u) => plainly(u) === as || (power && parseUnit(u) && sameUnit(parseUnit(u), power)));
  if (same) return `${got}: it is written ${quoted([same])}`;
  const sort = known.find((u) => SAME_SORT[u]?.split(' ').includes(as));
  if (sort === 'deg' && as.startsWith('rad') && finite(r.value))
    return `${got}: give the angle in "deg" (${r.value} rad is ${fmt((r.value * 180) / Math.PI)} deg)`;
  if (sort) return `${got}: give its value in ${quoted([sort])}`;
  const far = (u) =>
      distance(as, plainly(u)) /
      (Math.abs(as.length - plainly(u).length) > 2 ? 1 : Math.max(as.length, plainly(u).length)),
    near = known
      .filter((u) => far(u) <= 0.4)
      .sort((a, b) => far(a) - far(b))
      .slice(0, 3),
    usual = ['mm', 'deg', 'g', 'kg', 'N', 'N m', 'MPa', 's', 'V', 'A'].filter((u) => known.includes(u)),
    ways = [
      units.includes('') ? 'a count or a ratio has the unit ""' : '',
      known.includes('deg') ? 'an angle has "deg"' : '',
    ].filter(Boolean);
  return (
    got +
    (near.length ? `: the nearest ${near.length > 1 ? 'are' : 'is'} ${quoted(near)}` : '') +
    (!near.length && usual.length ? `: the usual ones are ${quoted(usual)}` : '') +
    (ways.length ? ` (${ways.join(', ')})` : '')
  );
}
/**
 * What is wrong with a rule set, read against the vocabulary it is written in (units, fields, parts and the ranges
 * values must fall in).
 * @param {RuleSet & { part?: string, interface?: Record<string, string> }} set
 * @param {{ units: string[], prefixes: string[], fields: Record<string, { unit?: string, choice?: string[], list?: boolean, points?: number }>, parts: Record<string, string[]>, checks?: Record<string, { when?: Record<string, unknown>, ascending?: string[], near?: string, to?: string, within?: string, says: string }[]>, ranges?: Record<string, { unit: string | null, low: number, high: number, says: string }> }} vocabulary
 * @returns {import('./finding-type.mjs').Finding[]} what's wrong with it: nothing, if it passes
 */
export function checkRuleSet(set, vocabulary) {
  wants(vocabulary != null, 'checkRuleSet', 'vocabulary', 'give the vocabulary, { units, fields, parts }', vocabulary);
  const out = [],
    f = (code, text, rule, values) =>
      out.push({ level: 'fail', code, text, ...(rule ? { rule } : {}), ...(values ? { values } : {}) }),
    { units, prefixes, fields, parts } = vocabulary,
    rules = set?.rules;
  if (!rules || typeof rules !== 'object' || !Object.keys(rules).length) {
    f('rules.shape', 'it has no rules');
    return out;
  }
  const given = (ok, field, want) =>
    wants(
      ok(vocabulary[field]),
      'checkRuleSet',
      `vocabulary.${field}`,
      `vocabulary.${field} is ${want}`,
      vocabulary[field],
    );
  given(Array.isArray, 'units', 'a list of units');
  if (set.part) {
    const object = (x) => x != null && typeof x === 'object';
    given(Array.isArray, 'prefixes', 'a list of what names start with');
    given(object, 'fields', 'an object, { name: { unit, choice, list } }');
    given(object, 'parts', 'an object, { part: [names] }');
    const names = parts[set.part];
    wants(
      !names || Array.isArray(names),
      'checkRuleSet',
      `vocabulary.parts.${set.part}`,
      `vocabulary.parts.${set.part} is a list of the rules it needs`,
      names,
    );
  }
  for (const [name, r] of Object.entries(rules)) {
    if (r == null) {
      f('rules.value', `${name} has no value`, name);
      continue;
    }
    const list = Array.isArray(r.value);
    if (!(list ? r.value.length && r.value.every(finite) : finite(r.value) || (typeof r.value === 'string' && r.value)))
      f(
        'rules.value',
        list ? `${name} is a list, so every entry is a number and there is at least one` : `${name} has no value`,
        name,
      );
    else if (list && fields?.[name]?.points) {
      const n = fields[name].points;
      if (r.value.length % n)
        f(
          'rules.list',
          `${name} is points of ${n} numbers each, one after another: ${r.value.length} numbers is not a whole number of them`,
          name,
        );
    } // (points: in the order they are, not ascending)
    else if (list) {
      const i = r.value.findIndex((x, k) => k && x <= r.value[k - 1]);
      if (i > 0)
        f('rules.order', `${name} is a list in ascending order: ${r.value[i]} follows ${r.value[i - 1]}`, name, {
          before: r.value[i - 1],
          after: r.value[i],
        });
    }
    if (!(typeof r.rule === 'string' && r.rule.length > 5))
      f('rules.says', `${name} doesn't say what it is ("rule")`, name);
    if (!KINDS.includes(r.kind))
      f('rules.kind', `${name}: kind ${JSON.stringify(r.kind)} is not one of ${KINDS.join(', ')}`, name);
    if (!said(r.source)) f('rules.source', `${name} has no source (say where its value comes from)`, name);
    for (const [k, ok] of [
      ['low', (v) => v <= r.value],
      ['high', (v) => v >= r.value],
    ]) {
      if (r[k] == null) continue;
      if (!finite(r[k]) || !finite(r.value))
        f(
          'rules.range',
          `${name}: ${k} is a number in the rule's unit, beside a number value (got ${JSON.stringify(r[k])})`,
          name,
        );
      else if (!ok(r[k]))
        f(
          'rules.range',
          `${name}: ${k} (${r[k]}) is ${k === 'low' ? 'above' : 'below'} its value (${r.value}): the range it is found in holds the value`,
          name,
          { value: r.value, [k]: r[k] },
        );
    }
    const date = badDate(r.checked);
    if (date) f('rules.checked', `${name}: checked is ${date}`, name);
    if (r.unit != null && !units.includes(r.unit)) f('rules.unit', `${name}: ${unitAdvice(r, units)}`, name);
    rangeFindings(name, r, vocabulary.ranges?.[name], units, f);
    if (set.part) {
      if ((typeof r.value === 'number' || list) && r.unit == null)
        f('rules.unit', `${name} is a number with no unit (give "unit", "" if it has none)`, name);
      const field = fields[name];
      if (prefixes.some((p) => name.startsWith(p)) && !field)
        f(
          'rules.name',
          `${name} is not in the vocabulary (a name starting ${prefixes.join(', ')} says how a part mounts, so everything reads it the same way)`,
          name,
        );
      if (field?.unit != null && r.unit !== field.unit)
        f('rules.unit', `${name} is in ${JSON.stringify(field.unit)}, not ${JSON.stringify(r.unit ?? null)}`, name);
      if (field?.choice && !field.choice.includes(r.value))
        f('rules.choice', `${name} is one of ${field.choice.join(', ')} (got ${JSON.stringify(r.value)})`, name);
      if (field && !!field.list !== list)
        f(
          'rules.list',
          field.list
            ? `${name} is a list: "value": [ … ] (got ${JSON.stringify(r.value)})`
            : `${name} is one value, not a list`,
          name,
        );
    }
  }
  if (set.part) {
    if (!parts[set.part])
      f('rules.part', `part ${JSON.stringify(set.part)} is not one of ${Object.keys(parts).join(', ')}`);
    else for (const name of parts[set.part]) if (!rules[name]) f('rules.missing', `a ${set.part} needs ${name}`, name);
    // What must hold between its figures: only over the numbers it has, so a size made without a head form passes
    const num = (name) => (finite(rules[name]?.value) ? rules[name].value : undefined);
    const work = (src) => {
      try {
        return evaluate(src, (n) => num(n) ?? NaN); // (a figure the set does not have: the sum comes to no number)
      } catch {
        return undefined;
      }
    };
    for (const c of vocabulary.checks?.[set.part] || []) {
      if (c.when && !Object.entries(c.when).every(([n, v]) => rules[n]?.value === v)) continue;
      if (c.ascending) {
        const have = c.ascending.filter((n) => num(n) !== undefined);
        for (let i = 1; i < have.length; i++)
          if (!(num(have[i]) > num(have[i - 1])))
            f(
              'rules.order',
              `${have[i]} (${num(have[i])}) is not larger than ${have[i - 1]} (${num(have[i - 1])}): ${c.says}`,
              have[i],
              { [have[i - 1]]: num(have[i - 1]), [have[i]]: num(have[i]) },
            );
      }
      if (c.near) {
        const v = num(c.near),
          to = work(c.to),
          within = work(c.within);
        if (v !== undefined && to !== undefined && within !== undefined && !(Math.abs(v - to) <= within + 1e-9))
          f('rules.near', `${c.near} (${v}) is not within ${fmt(within)} of ${c.to} (${fmt(to)}): ${c.says}`, c.near, {
            [c.near]: v,
            expected: to,
            within,
          });
      }
    }
  }
  for (const [shared, own] of Object.entries(set.interface || {})) {
    if (!fields[shared]) f('rules.name', `interface: ${shared} is not in the vocabulary`, own);
    if (!rules[own]) f('rules.interface', `interface: ${shared} names ${own}, which isn't one of its rules`, own);
  }
  for (const [name, v] of Object.entries(set.variants || {})) {
    if (!KINDS.includes(v.kind))
      f('rules.kind', `variant ${name}: kind ${JSON.stringify(v.kind)} is not one of ${KINDS.join(', ')}`);
    if (!said(v.source)) f('rules.source', `variant ${name} has no source (say where its values come from)`);
    const date = badDate(v.checked);
    if (date) f('rules.checked', `variant ${name}: checked is ${date}`);
    for (const rule of Object.keys(v.values || {}))
      if (!rules[rule]) f('rules.variant', `variant ${name} changes ${rule}, which isn't one of its rules`, rule);
  }
  return out;
}

/**
 * A value as a message says it: a number to two decimals at most, a list as its entries one after another, a name as
 * itself.
 */
export const fmt = (n) =>
  typeof n === 'number' ? String(Number(n.toFixed(2))) : Array.isArray(n) ? n.map(fmt).join(', ') : String(n); // choices are names; a list rule, each entry

// lint(source) -> [{ line, text, kind? }]: number literals in a design's code that should be variables. The rule:
//   - a number that measures (a size, an angle, a share) or counts (four legs) decides the part, so it is a variable that
//     says where it comes from. The code can't tell a 4 that counts from a 4 in mm, so both are listed
//   - 0, 1 and 2 pass, as halves, doubles and the next one along need them, but not in a sum made of them alone:
//     `(2 + 2) * 2` is an 8 by another name. Nor does `Math.PI / 4` pass: it is an angle of 45 degrees
//   - a number that only picks passes: a whole number alone in the brackets after a list, `list[3]`. The size it picks
//     is in the list, whose own numbers are still listed
//   - a number that only converts passes: the 180 of `Math.PI / 180` and `180 / Math.PI`, between degrees and radians,
//     and the 100 of a percentage in a message, `${(strain * 100).toFixed(1)}%`
//   - numbers in comments, strings and regex patterns are not read
// The code is read as tokens (a small tokeniser, so a // inside a string doesn't hide the rest of the line, code inside
// a template's ${…} is read as code, a regex's pattern is read as a pattern, and every way of writing a number is seen:
// 1e3, 0x1F, 1_000, .5), then each operator whose two sides are both small numbers is flagged.

// Words after which a / starts a regex, as after an operator (`return /x/.test(s)`), and after which a - is a sign
const KEYWORDS = new Set('return typeof instanceof in of new delete void throw case do else yield await'.split(' '));
// The operators, longest first, so `**` is read as one and not as two `*`
const OPERATORS = [
  '>>>=',
  '...',
  '===',
  '!==',
  '**=',
  '<<=',
  '>>=',
  '>>>',
  '&&=',
  '||=',
  '??=',
  '=>',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '??',
  '?.',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
  '**',
  '<<',
  '>>',
];
// How tightly each operator binds (JavaScript's own order); anything not here (brackets, commas, `=`, `?`) binds
// less tightly than all of them
const BINDS = {
  '**': 14,
  '*': 13,
  '/': 13,
  '%': 13,
  '+': 12,
  '-': 12,
  '<<': 11,
  '>>': 11,
  '>>>': 11,
  '<': 10,
  '>': 10,
  '<=': 10,
  '>=': 10,
  instanceof: 10,
  in: 10,
  '==': 9,
  '!=': 9,
  '===': 9,
  '!==': 9,
  '&': 8,
  '^': 7,
  '|': 6,
  '&&': 5,
  '||': 4,
  '??': 4,
};
const NUMBER =
  /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?)n?/;
const small = (t) => t.type === 'num' && (t.value === 0 || t.value === 1 || t.value === 2);

// A token that ends a value: after it a / divides and a - subtracts. After anything else (an operator, an opening
// bracket, a comma, a keyword such as return, or nothing at all) a / starts a regex and a - is a sign.
function endsValue(t) {
  if (!t) return false;
  if (t.type === 'name') return !KEYWORDS.has(t.text);
  if (t.type === 'op') return [')', ']', '}', '++', '--'].includes(t.text);
  return true; // a number, a string, a template or a regex
}

// Whether a number starts at i: a digit, or a . before one that isn't a property's (x.5 isn't code)
const startsNumber = (source, i) =>
  /\d/.test(source[i]) ||
  (source[i] === '.' && /\d/.test(source[i + 1] || '') && !/[\w$)\].]/.test(source[i - 1] || ''));
// The operator at i, the longest that fits (`a?.5:1` is a ? and a .5, not a ?.)
const operatorAt = (source, i) =>
  OPERATORS.find((o) => source.startsWith(o, i) && !(o === '?.' && /\d/.test(source[i + 2] || ''))) || source[i];
// The tokens of a design's code: { type: 'num' | 'name' | 'op' | 'str' | 'regex', text, value?, line, start, end }
function codeTokens(source) {
  const out = [],
    n = source.length,
    depth = []; // open template literals: the brace depth their ${ started at
  let line = 1,
    i = 0,
    braces = 0;
  const push = (type, start, text, extra) => out.push({ type, text, line, start, end: start + text.length, ...extra });
  const lines = (from, to) => {
    for (let k = from; k < to; k++) if (source[k] === '\n') line++;
  };
  const skipString = (q) => {
    const from = i;
    i++;
    while (i < n && source[i] !== q && source[i] !== '\n') i += source[i] === '\\' ? 2 : 1;
    i++;
    lines(from, Math.min(i, n));
    push('str', from, '');
  };
  // From just after a backtick (or the closing } of a ${…}) to the next ${ or the closing backtick
  const template = () => {
    const from = i;
    while (i < n) {
      const c = source[i];
      if (c === '\\') i += 2;
      else if (c === '`') {
        i++;
        break;
      } else if (c === '$' && source[i + 1] === '{') {
        i += 2;
        depth.push(braces);
        braces++;
        lines(from, i);
        push('op', i - 2, '${');
        return;
      } else i++;
    }
    lines(from, Math.min(i, n));
    push('str', from, '');
  };
  // A regex literal: to the closing / that is not escaped and not inside a [character class], then its flags. One that
  // reaches the end of the line first wasn't a regex: false, and the / is read as division
  const regex = () => {
    let k = i + 1,
      inClass = false;
    while (k < n && source[k] !== '\n') {
      const c = source[k];
      if (c === '\\') k++;
      else if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) {
        k++;
        while (k < n && /[\w$]/.test(source[k])) k++;
        push('regex', i, source.slice(i, k));
        i = k;
        return true;
      }
      k++;
    }
    return false;
  };
  while (i < n) {
    const c = source[i],
      next = source[i + 1];
    if (c === '\n') line++;
    if (/\s/.test(c)) {
      i++;
    } else if (c === '/' && next === '/') {
      while (i < n && source[i] !== '\n') i++;
    } else if (c === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2),
        stop = end < 0 ? n : end + 2;
      lines(i, stop);
      i = stop;
    } else if (c === '/' && !endsValue(out.at(-1)) && regex()) {
      // (read as a regex)
    } else if (c === '"' || c === "'") {
      skipString(c);
    } else if (c === '`') {
      i++;
      template();
    } else if (c === '}' && depth.length && braces - 1 === depth.at(-1)) {
      braces--;
      depth.pop();
      push('op', i, '}', { closes: true }); // (the end of a template's ${…})
      i++;
      template();
    } else if (/[\w$]/.test(c) && !/\d/.test(c)) {
      const from = i;
      while (i < n && /[\w$]/.test(source[i])) i++;
      push('name', from, source.slice(from, i)); // a name (x1, v2: not numbers)
    } else if (startsNumber(source, i)) {
      const text = source.slice(i).match(NUMBER)[0];
      push('num', i, text, { value: Number(text.replace(/_/g, '').replace(/n$/, '')) });
      i += text.length;
    } else {
      const op = operatorAt(source, i);
      if (c === '{') braces++;
      if (c === '}') braces--;
      push('op', i, op);
      i += op.length;
    }
  }
  return out;
}

// A number that may be written as it is: 0, 1 or 2, either sign
const writable = (value) => [0, 1, 2].includes(Math.abs(value));
const ARITH = {
  '**': (a, b) => a ** b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  '%': (a, b) => a % b,
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
};
// After this token, the number before it is taken by a member, a call or an index, not by the operator before it
const TAKEN = new Set(['.', '?.', '[', '(', '++', '--']);
const isOk = (x) => x?.type === 'num' && x.ok;
// Tokens from..to replaced by one number: what they come to
const put = (t, from, to, value, good) =>
  t.splice(from, to - from + 1, {
    type: 'num',
    ok: good,
    value,
    line: t[from].line,
    start: t[from].start,
    end: t[to].end,
  });
// A sign on a number: -2
function signAt(t, k) {
  const x = t[k],
    next = t[k + 1];
  if (!(x.text === '-' || x.text === '+') || endsValue(t[k - 1]) || !isOk(next) || t[k + 2]?.text === '**')
    return false;
  put(t, k, k + 1, x.text === '-' ? -next.value : next.value, true);
  return true;
}
// Brackets round a number: (2), not a call f(2)
function bracketsAt(t, k) {
  if (t[k].text !== '(' || endsValue(t[k - 1]) || !isOk(t[k + 1]) || t[k + 2]?.text !== ')') return false;
  put(t, k, k + 2, t[k + 1].value, true);
  return true;
}
// An operator on two numbers, when nothing to the left binds the first more tightly, nor anything to the right the
// second (** groups from the right, so an ** to its left doesn't take the number away from this one). A sum that comes
// to a number that may not be written, but for a half (`1 / 2`, as `v.w / 2`), is a finding.
function sumAt(source, t, k, found) {
  const x = t[k],
    prev = t[k - 1],
    next = t[k + 1];
  if (!(x.text in ARITH) || !isOk(prev) || !isOk(next)) return false;
  const before = BINDS[t[k - 2]?.text] || 0,
    after = BINDS[t[k + 2]?.text] || 0,
    binds = BINDS[x.text],
    right = x.text === '**';
  if ((right ? before > binds : before >= binds) || after > binds || (after === binds && right)) return false;
  const value = ARITH[x.text](prev.value, next.value),
    good = writable(value) || (x.text === '/' && next.value === 2);
  if (!good)
    found.push({ line: prev.line, text: source.slice(prev.start, next.end).replace(/\s+/g, ' '), at: prev.start });
  put(t, k - 1, k + 1, value, good);
  return true;
}
// The sums in the code made only of numbers that may be written (`(2 + 2) * 2`), which come to one that may not:
// { line, text, at }. Worked out a step at a time: wherever a sign, a pair of brackets or an operator stands on such
// numbers (or on what an earlier step made of them), it is replaced by the number it comes to, and the tokens just
// before it are looked at again. (`v.w - 2 * 2`: 2 * 2 is worked out first, so it is one; `v.w / 2 / 2` is
// `(v.w / 2) / 2`, so it isn't. A half of one passes, as a half of anything does: `1 / 2`.)
function smallSums(source, list) {
  const t = list.map((x) => (x.type === 'num' ? { ...x, ok: writable(x.value) } : x)),
    found = [];
  for (let k = 0; k < t.length;) {
    const stepped =
      t[k].type === 'op' &&
      !TAKEN.has(t[k + 2]?.text) &&
      (signAt(t, k) || bracketsAt(t, k) || sumAt(source, t, k, found));
    k = stepped ? Math.max(0, k - 2) : k + 1;
  }
  return found;
}

// The 100s that turn a share into a percentage in a message: a 100 multiplied (`share * 100`, `100 * share`) inside a
// template's ${…} that a % follows straight after its closing } (`${(strain * 100).toFixed(1)}%`). A unit conversion
// in a message, not a measurement. Each is known by its token's start.
function percents(source, t) {
  const open = [], // the ${…} being read: each one's 100s that are multiplied
    out = new Set();
  t.forEach((x, k) => {
    if (x.text === '${') open.push([]);
    else if (x.closes) {
      const hundreds = open.pop() || [];
      if (source[x.end] === '%') for (const at of hundreds) out.add(at);
    } else if (x.type === 'num' && x.value === 100 && open.length && (t[k - 1]?.text === '*' || t[k + 1]?.text === '*'))
      open.at(-1).push(x.start);
  });
  return out;
}

// Where the bracket closed at k opens, or -1
function opensAt(t, k) {
  for (let i = k, open = 0; i >= 0; i--) {
    if (t[i].text === ')' || t[i].text === ']' || t[i].text === '}') open++;
    else if ((t[i].text === '(' || t[i].text === '[' || t[i].text === '{' || t[i].text === '${') && !--open) return i;
  }
  return -1;
}
// Whether a [ after the token at k is an index into it, `list[`, `row(i)[`, `rows[1][` or `list?.[`, and not a list of
// its own, as after `return`, `export default`, `if (…)` or a block's }
function isList(t, k) {
  const x = t[k];
  if (!x) return false;
  if (x.type === 'name') return !KEYWORDS.has(x.text) && x.text !== 'default';
  if (x.text === ')') return !['if', 'for', 'while', 'with'].includes(t[opensAt(t, k) - 1]?.text);
  return x.type === 'str' || x.text === ']' || x.text === '?.';
}
// Whether the number at k only picks from a list: a whole number, alone in the brackets after it (`list[3]`)
const isIndex = (t, k) =>
  /^\d+$/.test(t[k].text) && t[k - 1]?.text === '[' && t[k + 1]?.text === ']' && isList(t, k - 2);
// Whether Math.PI starts at k
const isPi = (t, k) => t[k]?.text === 'Math' && t[k + 1]?.text === '.' && t[k + 2]?.text === 'PI';
// Whether the bracket closed at k holds one product, and no call's arguments: `(angle * Math.PI)`, not `f(a, b)` nor
// `(a + b)`. Gives where it opens, else -1
function productTo(t, k) {
  const from = opensAt(t, k);
  if (t[k]?.text !== ')' || from < 0 || endsValue(t[from - 1])) return -1;
  for (let i = k - 1; i > from; i--) {
    if (t[i].text === ')' || t[i].text === ']') i = opensAt(t, i);
    else if (t[i].type === 'op' && !['*', '.', '?.'].includes(t[i].text)) return -1;
  }
  return from;
}
// Whether the number at k is the 180 that turns degrees into radians, `Math.PI / 180` or `(angle * Math.PI) / 180`, or
// radians into degrees, `180 / Math.PI` or `(angle * 180) / Math.PI`
function isDegrees(t, k) {
  if (t[k].text !== '180') return false;
  const before = t[k - 1]?.text,
    after = t[k + 1]?.text;
  if (before === '/' && after !== '**') {
    if (isPi(t, k - 4)) return !['/', '%', '**'].includes(t[k - 5]?.text);
    const from = productTo(t, k - 2);
    for (let i = from + 1; from >= 0 && i < k - 2; i++) if (isPi(t, i)) return true;
  }
  if (['/', '%', '**'].includes(before)) return false;
  if (after === ')' && productTo(t, k + 1) >= 0) return t[k + 2]?.text === '/' && isPi(t, k + 3);
  return after === '/' && isPi(t, k + 2);
}
// What kind of number a listed one is, where the code shows it, so a finding can say what to write in its place: 'turn'
// divides Math.PI (`Math.PI / 4`), 'count' ends a loop (`for (let i = 0; i < 4; i++)`). Else undefined
function kindAt(t, k) {
  if (['<', '<='].includes(t[k - 1]?.text) && t[k - 3]?.text === ';' && t[k + 1]?.text === ';') return 'count';
  if (t[k - 1]?.text !== '/') return undefined;
  for (let i = k - 2; i >= 0; i--) {
    if (t[i].text === 'PI' && isPi(t, i - 2)) return 'turn';
    if (t[i].type !== 'num' && !['(', ')', '*', '/'].includes(t[i].text)) return undefined;
  }
  return undefined;
}

/**
 * Number literals in a design's code that should be variables: each but 0, 1 and 2, and each sum made of 0, 1 and 2
 * alone (`2 + 2`), with its line, in the order they come. Numbers in comments, strings and regex patterns are not read.
 * Two sorts pass, as they decide no size. One picks: a whole number alone in the brackets after a list (`list[3]`). One
 * converts: the 180 of `Math.PI / 180` or `180 / Math.PI`, and the 100 of a percentage in a message, multiplied inside a
 * template's ${…} with a % straight after it (`${(strain * 100).toFixed(1)}%`).
 * @param {string} source
 * @returns {{ line: number, text: string, kind?: 'sum' | 'turn' | 'count' }[]} kind: what the number is, where the code
 *   shows it: a sum of 0, 1 and 2 alone; a part of a turn (the 4 of `Math.PI / 4`); how often a loop runs
 */
export function lint(source) {
  wants(source != null, 'lint', 'source', "give the design's code, as text", source);
  const t = codeTokens(source),
    percent = percents(source, t),
    numbers = t.flatMap((x, k) =>
      x.type !== 'num' || small(x) || percent.has(x.start) || isIndex(t, k) || isDegrees(t, k)
        ? []
        : [{ line: x.line, text: x.text, at: x.start, kind: kindAt(t, k) }],
    ),
    sums = smallSums(source, t).map((x) => ({ ...x, kind: /** @type {const} */ ('sum') }));
  return [...numbers, ...sums]
    .sort((a, b) => a.line - b.line || a.at - b.at)
    .map(({ line, text, kind }) => ({ line, text, ...(kind ? { kind } : {}) }));
}

/**
 * The angles a design's code works out from written numbers alone, by Math.atan, atan2, asin or acos: `Math.atan(1)` is
 * 45 degrees, and nothing there says so. lint() lets them through, as their numbers are 0, 1 and 2, so cad check warns
 * of them. A quarter turn, a half or none (`Math.acos(0)`) is not listed, as `Math.PI / 2` is not.
 * @param {string} source
 * @returns {{ line: number, text: string }[]}
 */
export function unnamedAngles(source) {
  wants(source != null, 'unnamedAngles', 'source', "give the design's code, as text", source);
  const t = codeTokens(source),
    out = [];
  t.forEach((x, k) => {
    if (x.text !== 'Math' || t[k + 1]?.text !== '.' || !['atan', 'atan2', 'asin', 'acos'].includes(t[k + 2]?.text))
      return;
    if (t[k + 3]?.text !== '(') return;
    let end = k + 4;
    while (t[end]?.type === 'num' || ['-', '+', '*', '/', ','].includes(t[end]?.text)) end++;
    if (end === k + 4 || t[end]?.text !== ')') return; // (a name among them: what it comes from can be seen)
    const given = source
        .slice(t[k + 3].end, t[end].start)
        .split(',')
        .map(Number), // (a sum in them: NaN, so listed)
      quarters = Math[t[k + 2].text](...given) / (Math.PI / 2);
    if (Math.abs(quarters - Math.round(quarters)) < 1e-9) return;
    out.push({ line: x.line, text: source.slice(x.start, t[end].end).replace(/\s+/g, ' ') });
  });
  return out;
}

/**
 * The script a file says made it, from a first line `// generated: <script> …` (a path, relative to the file): or
 * null when its first line says no such thing. A made file's numbers come from the script that made it, so cad check
 * doesn't ask for them as variables, once it has seen that the script is there and writes the file.
 * @param {string} source
 * @returns {string | null}
 */
export function generatedBy(source) {
  wants(typeof source === 'string', 'generatedBy', 'source', "give the file's text", source);
  const m = /^\/\/ generated: (\S+)/.exec(source.split('\n', 1)[0]);
  return m ? m[1] : null;
}
