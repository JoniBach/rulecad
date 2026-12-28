// Screw dimensions typed by hand, counted by place: what the fixings migration (docs/fixings-and-frames.md, section 3)
// moves onto @rulecad/fixings. Each migration step lowers the count, and test/fixings-inventory.test.mjs fails if it
// rises, so a new design can't quietly type a screw's hole again.
//
// What counts, in a design's variables and rules (an object's .json in a workspace's projects/, its variables and its
// own rules; a workspace's rule sets, rules/*.json; or a block of JSON in a document):
//   named  a variable whose rule names a thread ("M3 clearance", "an M3x8 cap screw", "the 6-32 screw's head"): the
//          measure of 2026-11-14
//   reads  a variable whose rule names none, but whose value reads a thread set by hand (m3.head + 2 * x1c.fit)
//   typed  a variable that names neither, holding a typed figure from 1.4 to 13 mm (on its own, or at the start of a
//          sum: 2.4 + x1c.hole_comp), whose rule says it is a pilot, a clearance, an insert's or a nut's hole, a
//          counterbore or a countersink, or speaks of a hole or bore and a screw or bolt together (a typed 2.9
//          "self-tapping pilot", "the hole the lid's screw cuts its thread in")
// and in code (a workspace project's .js and .mjs, every package's but rules' and fixings', where screw sizes live, and
// the documents' own demos in docs/src; a minified library, three.min.js, left out):
//   code   a size from 1.4 to 13 mm across, comments and text left out, typed as a radius or a diameter
//          (cylinder({ radius: 1.25 })), as r or d in a call that makes a round or a hole (cylinder({ r: 1.25 }),
//          hole({ d: 2.9 })), as a default parameter (radius = 1.25), in a name or a key that says it is a hole
//          (const pilot_d = 2.5, a table's clearance: 3.4), or held in any other name and read as a radius or a
//          diameter (const SMALL = 2.5, then radius: SMALL / 2; (r = 1.25) => cylinder({ r }))
//   table  a thread set imported by a package other than rules and fixings: a private screw table
// A variable an object's design passes into a v.fixings call (v.fixings.hole('M3', { depth: v.pilot_depth })) is
// counted as moved, judged one by one, whether passed directly, through names the design gives it (as many deep as
// it likes) or taken apart from v (const { thick } = v; const { fixings: f } = v calls it too): a mention of v.fixings elsewhere in the design, a comment
// included, moves no other variable. A document's JSON block for an object whose design, in the same section, reads
// v.fixings is passed over whole (a document's design is an illustration, read in its section).
//
//   node scripts/fixings-inventory.mjs            the count by place, then the total
//   node scripts/fixings-inventory.mjs --list     every variable counted, by place
//   node scripts/fixings-inventory.mjs --json     the count as JSON
//   node scripts/fixings-inventory.mjs --record   writes the count to test/fixings-inventory.json (after a migration step)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from './started.mjs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const RECORD = path.join(ROOT, 'test', 'fixings-inventory.json');
export const KINDS = ['named', 'reads', 'typed', 'code', 'table'];

// A thread named in words: metric M1.6 to M12 (alone, or with a length: M3x8, M3 × 10), and the inch sizes the kit has
// sets for
export const THREAD =
  /\bM(?:1\.6|2\.5|[2-8]|10|12)(?:\b|(?=[xX×]\d))|(?:^|[^\w/.-])(?:4-40|6-32|8-32|10-24|10-32|1\/4-20|5\/16-18|3\/8-16)\b/;
// A thread set read in an expression: m3.clearance, unc_6_32.head
export const SET_READ = /\b(?:m1_6|m2_5|m[2-68]|m1[02]|un[cf]_\w+?|pt_k\d+)\.[a-z_]/;
const SET_FILE = /^(?:m1_6|m2_5|m[2-68]|m1[02]|un[cf]_\w+|pt_k\d+)$/;
const HOLE_WORDS = /pilot|self-tap|clearance|insert|\bnut\b|tapped|screw hole|counterbore|countersink/i;
// A rule that speaks of a hole and of the screw or bolt in it, in either order: "the hole the lid's screw cuts its
// thread in", "the bolt's hole"
const SCREW_HOLE =
  /\b(?:hole|bore)s?\b.*\b(?:screw|bolt)(?:s|'s|s')?\b|\b(?:screw|bolt)(?:s|'s|s')?\b.*\b(?:hole|bore)s?\b/i;
// A hole's depth, not its size across: a variable named for a depth or a length (pilot_depth, pilot_len) whose rule
// says so too ("deep enough for the bridge's screw"). How deep a pilot goes is the design's to choose from the screw's
// length; its width is what v.fixings gives.
const DEPTH_NAME = /(?:^|_)(?:depth|len|length)$/,
  DEPTH_RULE = /\b(?:depth|deep)\b/i;
// A screw's size, 1.4 to 13 mm: the smallest pilot to the largest clearance the kit's sets hold
const inRange = (n) => n >= 1.4 && n <= 13;

/**
 * The figure a value starts with: the value when it is a number, or the number a written expression starts with when
 * a sum follows it ('2.4 + x1c.hole_comp' gives 2.4). A number times something ('2 * x1c.layer') is a multiple, not
 * a size, and gives null.
 * @param {unknown} value @returns {number | null}
 */
export function leadingFigure(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return null;
  const m = value.match(/^\s*\(?\s*(\d+(?:\.\d+)?|\.\d+)(?![\w.])\s*(?:$|[+\-)])/);
  return m ? Number(m[1]) : null;
}

/**
 * Which kind of hand-typed screw dimension a variable is, if it is one.
 * @param {{ value?: unknown, unit?: string, rule?: string }} v a variable or a rule, as written in its .json
 * @param {string} [name] the variable's name: one named for a depth, whose rule speaks of one, is no typed size
 * @returns {'named' | 'reads' | 'typed' | null}
 */
export function kindOf(v, name = '') {
  if (!v || typeof v !== 'object') return null;
  const rule = typeof v.rule === 'string' ? v.rule : '',
    value = v.value;
  if (THREAD.test(rule)) return 'named';
  if (typeof value === 'string' && SET_READ.test(value)) return 'reads';
  if (isTypedHole(value, v.unit, rule) && !(DEPTH_NAME.test(name) && DEPTH_RULE.test(rule))) return 'typed';
  return null;
}

// A typed figure in a screw's range, in millimetres (or with no unit given), under a rule that says it is a hole for
// a screw
function isTypedHole(value, unit, rule) {
  const n = leadingFigure(value);
  if (n == null || !inRange(n)) return false;
  if (typeof unit === 'string' && unit !== '' && unit !== 'mm') return false;
  return HOLE_WORDS.test(rule) || SCREW_HOLE.test(rule);
}

// Words after which a / starts a regular expression, not a division: return /'/.test(s)
const BEFORE_REGEX = new Set([
  'return',
  'typeof',
  'case',
  'in',
  'of',
  'void',
  'delete',
  'throw',
  'new',
  'else',
  'do',
  'yield',
  'await',
]);

/**
 * A design's code with its comments, strings and regular expressions blanked to spaces (lines and columns kept), so
 * what is matched in it is code: a mention of v.fixings in a comment moves nothing. A template string's ${...} parts
 * are code and kept.
 * @param {string} js @returns {string}
 */
export function codeOnly(js) {
  const n = js.length,
    blank = (s) => s.replace(/[^\n]/g, ' '),
    out = [],
    templates = []; // for each template string open around the code here, how many braces deep the code is
  let i = 0,
    last = '', // the last character of code, to tell a regular expression from a division
    word = ''; // the last word of code, for a regular expression after return, typeof and the like
  const quoted = (q) => {
    let j = i + 1;
    while (j < n && js[j] !== q && js[j] !== '\n') j += js[j] === '\\' ? 2 : 1;
    return Math.min(j + 1, n);
  };
  const regexEnd = () => {
    let j = i + 1,
      inClass = false;
    while (j < n && js[j] !== '\n' && (inClass || js[j] !== '/')) {
      if (js[j] === '\\') j++;
      else if (js[j] === '[') inClass = true;
      else if (js[j] === ']') inClass = false;
      j++;
    }
    while (j + 1 < n && /\w/.test(js[j + 1])) j++; // its flags
    return Math.min(j + 1, n);
  };
  // the rest of a template string from i (just past a ` or a }), up to its end or its next ${
  const templateRun = () => {
    let j = i;
    while (j < n && js[j] !== '`' && !(js[j] === '$' && js[j + 1] === '{')) j += js[j] === '\\' ? 2 : 1;
    if (j >= n) return { end: n, open: false };
    return js[j] === '`' ? { end: j + 1, open: false } : { end: j + 2, open: true };
  };
  const template = () => {
    const r = templateRun();
    out.push(blank(js.slice(i, r.end)));
    i = r.end;
    if (r.open) templates.push(0);
    last = r.open ? '{' : '`';
    word = '';
  };
  while (i < n) {
    const c = js[i],
      d = js[i + 1];
    let end = -1;
    if (c === '/' && d === '/') end = js.indexOf('\n', i) < 0 ? n : js.indexOf('\n', i);
    else if (c === '/' && d === '*') end = js.indexOf('*/', i + 2) < 0 ? n : js.indexOf('*/', i + 2) + 2;
    else if (c === "'" || c === '"') end = quoted(c);
    else if (c === '/' && (last === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || BEFORE_REGEX.has(word)))
      end = regexEnd();
    if (end >= 0) {
      out.push(blank(js.slice(i, end)));
      if (c === "'" || c === '"' || (c === '/' && d !== '/' && d !== '*')) [last, word] = ['x', ''];
      i = end;
      continue;
    }
    if (c === '`') {
      out.push(' ');
      i++;
      template();
      continue;
    }
    if (templates.length && c === '{') templates[templates.length - 1]++;
    if (templates.length && c === '}') {
      if (templates[templates.length - 1] === 0) {
        templates.pop();
        out.push(' ');
        i++;
        template();
        continue;
      }
      templates[templates.length - 1]--;
    }
    out.push(c);
    if (!/\s/.test(c)) {
      word = /[\w$]/.test(c) && /[\w$]/.test(last) ? word + c : /[\w$]/.test(c) ? c : '';
      last = c;
    }
    i++;
  }
  return out.join('');
}

// The text inside the brackets that open at i (js[i] is '('), as far as their match
function bracketed(code, i) {
  let depth = 0;
  for (let j = i; j < code.length; j++) {
    if (code[j] === '(') depth++;
    else if (code[j] === ')' && --depth === 0) return code.slice(i + 1, j);
  }
  return code.slice(i + 1);
}

/**
 * The variables a design passes into a v.fixings call: each v.<name> written in its arguments, directly or through
 * names the design gave it, as many deep as it likes (const t = v.thick, u = t + 1, then v.fixings.hole('M3',
 * { depth: u })), or taken apart from v (const { thick, pilot: p } = v). A name bound to v.fixings
 * (const f = v.fixings, const { fixings: f } = v) calls it too. Comments and strings are left out.
 * @param {string} js an object's design (.js) @returns {Set<string>} the variables' names
 */
export function fixingsInputs(js) {
  const code = codeOnly(js),
    callers = ['v\\.fixings'],
    locals = new Map(), // each name the design gives: the variables (v.<name>) and the other names its value reads
    out = new Set();
  const give = (name, vars, names = []) => {
    const was = locals.get(name) || { vars: [], names: [] };
    locals.set(name, { vars: [...was.vars, ...vars], names: [...was.names, ...names] });
  };
  for (const m of code.matchAll(/(?:\b(?:const|let|var)\s+|,\s*)(\w+)\s*=\s*v\.fixings\b(?!\s*\.)/g))
    callers.push(m[1]);
  // (a name given a value: const t = v.thick, u = t + 1; each name in the value is followed later)
  for (const m of code.matchAll(/(?:\b(?:const|let|var)\s+|,\s*)(\w+)\s*=(?![=>])([^,;\n]*)/g))
    give(
      m[1],
      [...m[2].matchAll(/(?<![\w.$])v\.(\w+)/g)].map((x) => x[1]),
      [...m[2].matchAll(/(?<![\w.$])([A-Za-z_$][\w$]*)(?![\w$])/g)].map((x) => x[1]).filter((x) => x !== m[1]),
    );
  // (names taken apart from v: const { thick, pilot_d: p, height = 3 } = v)
  for (const m of code.matchAll(/\b(?:const|let|var)\s*\{([^{}]*)\}\s*=\s*v\b(?!\s*\.)/g))
    for (const part of m[1].split(',')) {
      const p = part.match(/^\s*([\w$]+)\s*(?::\s*([\w$]+))?/);
      // (const { fixings: f } = v names a caller, as const f = v.fixings does)
      if (p && p[1] === 'fixings') callers.push(p[2] || p[1]);
      else if (p) give(p[2] || p[1], [p[1]]);
    }
  // every variable a name reads, through as many names as lead to it
  const reads = (name, seen = new Set()) => {
    if (seen.has(name) || !locals.has(name)) return [];
    seen.add(name);
    const l = locals.get(name);
    return [...l.vars, ...l.names.flatMap((n) => reads(n, seen))];
  };
  const call = new RegExp(`(?<![\\w.])(?:${callers.join('|')})(?:\\s*\\.\\s*\\w+)+\\s*\\(`, 'g');
  for (const m of code.matchAll(call)) {
    const args = bracketed(code, m.index + m[0].length - 1);
    for (const x of args.matchAll(/(?<![\w.])v\.(\w+)/g)) if (x[1] !== 'fixings') out.add(x[1]);
    // (a name read in the arguments, not an object's key: { d: 3 } passes no local named d)
    for (const x of args.matchAll(/(?<![\w.$])([A-Za-z_$][\w$]*)(?![\w$])(?!\s*:)/g))
      for (const name of reads(x[1])) out.add(name);
  }
  return out;
}

// A figure typed in code, and what may follow it: nothing, or a halving (2.9 / 2) before the end of the value or a sum
// (a figure times or over anything else is worked out, not typed)
const FIGURE = String.raw`(\d+(?:\.\d+)?|\.\d+)(?![\w.])(\s*\/\s*2(?![\w.]))?(?=\s*(?:[,;})\]\n+-]|$))`;
// A name for a hole's size: a radius or a diameter written out, or a hole word alone or with a size after it (pilot,
// clearance, pilot_d, holeRadius, tap_dia). A depth or a length (pilot_depth) is no size across; tap alone is the work
// of tapping (a time), not a size.
const SIZE_NAME =
  /^(?:dia|radius|diameter|(?:[a-z]+_?)?(?:(?:pilot|clearance|insert|hole|counterbore|countersink)(?:_?(?:d|r|dia|diameter|radius|size))?|tap(?:ped)?_?(?:d|r|dia|diameter|radius|size)))$/i;
// The short names, r and d: a size only as a key in a call that makes a round shape or a hole (cylinder({ r: 1.25 }),
// hole({ d: 2.9 })), or when a figure held in one is read as a radius or a diameter. Elsewhere they are a figure's
// decimal places (toFixed(d)), a side (r: right) or a loop's count.
const SHORT_NAME = /^[rd]$/;
// A call makes a round or a hole when a word of its name says so (cylinder, cylinderElliptic, drillHole, pilot_hole):
// whole words, so spin, string or discard are not read as pin, ring or disc
const ROUND_WORD =
  /^(?:cylinders?|circles?|holes?|bores?|discs?|disks?|rings?|pins?|pegs?|boss(?:es)?|pilots?|clearances?|counterbores?|countersinks?|counter|sinks?|taps?)$/i;
const roundName = (call) => call.split(/[_$]|(?<=[a-z0-9])(?=[A-Z])/).some((w) => ROUND_WORD.test(w));
// Of the names, the ones that give a radius, half the hole across: r, radius, pilot_r, holeRadius, pilotR
const isRadius = (name) => /(?:^r|_r|radius)$/i.test(name) || /[a-z0-9]R$/.test(name);
// A name given a value in code (const r = 1.25, let a = 2, b = 3), a default parameter ((radius = 1.25) =>) or a
// default in a name taken apart ({ pin = 1.75 } = p): its name, = and the figure, the name not a member's (o.r = 1)
const BINDING = new RegExp(String.raw`(?<![\w.$])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*` + FIGURE, 'g');
// An object's key typed with a figure (radius: 1.25, d: 2.9, clearance: 3.4)
const KEY = new RegExp(String.raw`(?<![\w.$])([A-Za-z_$][\w$]*)\s*:\s*` + FIGURE, 'g');
// An object's key reading a name, alone or halved (radius: PILOT / 2)
const KEY_NAME =
  /(?<![\w.$])([A-Za-z_$][\w$]*)\s*:\s*([A-Za-z_$][\w$]*)(?![\w$.(])(\s*\/\s*2(?![\w.]))?(?=\s*(?:[,;})\]\n+-]|$))/g;

// The innermost bracket open round the place i in code ('{' for the r in cylinder({ r })), or ''
function openerOf(code, i) {
  let depth = 0;
  for (let j = i - 1; j >= 0; j--) {
    const c = code[j];
    if (c === ')' || c === '}' || c === ']') depth++;
    else if (c === '(' || c === '{' || c === '[') {
      if (depth === 0) return c;
      depth--;
    }
  }
  return '';
}

// The name of the call whose brackets hold the place i in code, as written ('cylinder' for the r in
// cylinder({ r: 1 }), 'v.fixings.hole' for the d in v.fixings.hole('M3', { d: 3 })), or ''
function callAround(code, i) {
  let depth = 0;
  for (let j = i - 1; j >= 0; j--) {
    const c = code[j];
    if (c === ')' || c === '}' || c === ']') depth++;
    // (an object or a list the place is in, at depth 0: go on out to the call round it)
    else if (c === '{' || c === '[') depth = Math.max(0, depth - 1);
    else if (c === '(') {
      if (depth === 0) return code.slice(0, j).match(/((?:[\w$]+\s*\.\s*)*[\w$]+)\s*$/)?.[1] || '';
      depth--;
    }
  }
  return '';
}

/**
 * The screw-sized figures a piece of code types as a hole's size, comments and text left out: an object's key or a
 * name that says it is a radius, a diameter or a hole (radius: 1.25, clearance: 3.4, a default parameter radius = 1.25,
 * const pilot_d = 2.5), a short key in a call that makes a round shape (cylinder({ r: 1.25 }), hole({ d: 2.9 })), or a
 * figure held in a name of any other kind and read as a radius or a diameter (const PILOT = 2.5, then
 * radius: PILOT / 2). A figure held in a name is counted once, on the line that types it, however often it is read.
 * @param {string} js @returns {{ name: string, value: number, line: number }[]} name: as written (radius: 1.25,
 *   radius = 1.25, radius: PILOT / 2); value: the figure typed
 */
export function codeSizes(js) {
  const code = codeOnly(js),
    out = [],
    held = new Map(); // each name that says nothing of holes, its figures on their own: const PILOT = 2.5
  const lineOf = (i) => code.slice(0, i).split('\n').length;
  // the hole's size across, which is what the range is for: radius: 1.25 is a 2.5 mm hole
  const across = (name, value, halved) => (isRadius(name) && !halved ? 2 * value : value);
  const add = (name, value, halved, at, written) => {
    if (inRange(across(name, value, halved))) out.push({ name: written, value, line: lineOf(at) });
  };
  const written = (m, sep) => `${m[1]}${sep}${m[2]}${m[3] ? ' / 2' : ''}`;
  for (const m of code.matchAll(BINDING)) {
    if (SIZE_NAME.test(m[1])) add(m[1], Number(m[2]), m[3], m.index, written(m, ' = '));
    // (held only when the figure stands alone: const w = 1.9 + 2 * 2.2 is worked out)
    else if (!m[3] && /^\s*(?:[,;})\]\n]|$)/.test(code.slice(m.index + m[0].length)))
      held.set(m[1], [...(held.get(m[1]) || []), { value: Number(m[2]), at: m.index }]);
  }
  // (a short key in a v.fixings call is none of its options: the thread sizes the hole)
  const roundCall = (at) => {
    const call = callAround(code, at);
    return roundName(call.split('.').pop()) && !/\bfixings\s*\./.test(call);
  };
  const sizeKey = (name, at) => SIZE_NAME.test(name) || (SHORT_NAME.test(name) && roundCall(at));
  for (const m of code.matchAll(KEY))
    if (sizeKey(m[1], m.index)) add(m[1], Number(m[2]), m[3], m.index, written(m, ': '));
  const read = new Set();
  for (const m of code.matchAll(KEY_NAME)) {
    const all = held.get(m[2]);
    if (!all || !sizeKey(m[1], m.index)) continue;
    // (the figure read is the one given last before it, or the first given after it in a function further down)
    const h = all.findLast((b) => b.at < m.index) || all[0];
    if (read.has(h) || !inRange(across(m[1], h.value, m[3]))) continue;
    read.add(h);
    out.push({ name: written(m, ': '), value: h.value, line: lineOf(h.at) });
  }
  // (a key written short, reading a name of the same spelling: const r = 1.25 or (r = 1.25) =>, then cylinder({ r }))
  for (const m of code.matchAll(/[{,]\s*([A-Za-z_$][\w$]*)(?=\s*[,}])/g)) {
    const at = m.index + m[0].length - m[1].length,
      all = held.get(m[1]);
    if (!all || openerOf(code, at) !== '{' || !sizeKey(m[1], at)) continue;
    const h = all.findLast((b) => b.at < at) || all[0];
    if (read.has(h) || !inRange(across(m[1], h.value, false))) continue;
    read.add(h);
    out.push({ name: `{ ${m[1]} }`, value: h.value, line: lineOf(h.at) });
  }
  return out.sort((a, b) => a.line - b.line);
}

const ARM = 'examples/bench/projects/arm/objects/',
  LEG = 'examples/bench/projects/leg/objects/',
  BENCH = 'examples/bench/projects/bench/objects/',
  BENCHMARKS = 'examples/bench/projects/benchmarks/objects/',
  MACHINES = 'packages/create-rulecad/machines/',
  EXAMPLES = 'packages/cad/EXAMPLES.md';
// One reason for the same variable in several files: each a path, or [a document, its JSON block's path]
const keep = (name, why, ...where) =>
  where.map((w) => (Array.isArray(w) ? { file: w[0], block: w[1], name, why } : { file: w, name, why }));

// Screw sizes that stay typed on purpose, each with its reason (Fixings 3.9, #239). The inventory counts none of them
// (--list shows them apart), and test/fixings-inventory.test.mjs holds each to a variable (or, in code, a figure as
// written) still in its file, so a reason can't outlive what it was given for. An entry for code keeps one figure
// so written in its file (count: more), so a second one added is counted.
export const DELIBERATE = [
  {
    file: 'examples/thin-picro/projects/thin-picro/objects/module.json',
    name: 'hole_d',
    why: "The module is a drop-in for a Raspberry Pi Pico, so its two holes are the Pico's 2.1 mm, and cases made for a Pico fit it. It goes through v.pcb.mountHole('M2', ..., { d }), which reads the M2 set and refuses a hole that would not pass the screw; the set's clearance (2.4 mm) would move the fab drill",
  },
  {
    file: 'examples/thin-picro/projects/thin-picro/objects/module.json',
    name: 'hole_keepout',
    why: "A router keepout round each hole, not a hole: the rule names the M2 head only to say why it is under the head's radius (wider crowds the tracks to the right-hand pins, so a nylon screw or washer is asked for)",
  },
  {
    file: 'examples/bench/projects/benchmarks/objects/servo-arm.json',
    name: 'slot',
    why: "The screws a servo horn comes with are self-tapping screws sized by the horn's holes, no thread a fixings set holds; the slot takes them wherever the holes fall. Moving it to the M2 clearance would widen a printed slot for a screw nobody named",
  },
  {
    file: 'packages/cad/EXAMPLES.md',
    block: 'rules/rpi4.json',
    name: 'mount_hole_diameter',
    why: "A bought board's own holes, 2.7 mm as the maker's product brief draws them, in the board's rule set: a fact about the Raspberry Pi 4, never a hole a printed part gets. The frames device mount reads it to choose the largest thread it passes from @rulecad/fixings (M2.5), whose set sizes the pilots in the printed mount",
  },
  {
    file: 'examples/bench/projects/benchmarks/objects/servo-arm.json',
    name: 'middle',
    why: "Room over the horn's middle for its screw's head and a driver, not a hole the screw passes: the horn screw goes into the servo's spline, and sg90.horn_screw names it",
  },
  // Found when the inventory began reading every variable of an object that reads v.fixings, workspace rule sets and
  // code (Hardening 5.9, #454). Each is a depth, a position, a count, a part's size round a hole, or no screw's hole at
  // all; none is a hole's size a design could take from v.fixings. Kept as they are so that no printed size moves.
  ...keep(
    'sink',
    "How far a screw's head sits into the boss, chosen so an M3x12 engages the whole flange and stops short of the planets: a seat's depth set by the screw's length, not a hole's size; the counterbore itself comes from v.fixings",
    `${ARM}forearm.json`,
    `${LEG}shin.json`,
    `${MACHINES}arm/projects/arm/objects/forearm.json`,
    `${MACHINES}leg/projects/leg/objects/shin.json`,
    [EXAMPLES, 'projects/arm/objects/forearm.json'],
    [EXAMPLES, 'projects/leg/objects/shin.json'],
  ),
  ...keep(
    'pilot_depth',
    "How deep the pilot goes, chosen from the length of the screw that joins the next part: a depth, not a size across. The pilot's width comes from v.fixings by the thread (holeModel('M3', { kind: 'pilot' }))",
    `${ARM}spindle.json`,
    `${LEG}spindle.json`,
    `${MACHINES}arm/projects/arm/objects/spindle.json`,
    `${MACHINES}leg/projects/leg/objects/spindle.json`,
    [EXAMPLES, 'projects/arm/objects/spindle.json'],
    [EXAMPLES, 'projects/leg/objects/spindle.json'],
    `${BENCHMARKS}fit-bar.json`,
    `${BENCHMARKS}mesh-rig.json`,
    `${BENCHMARKS}shoulder-housing.json`,
  ),
  ...keep(
    'relief_w',
    "The width of a groove the cap heads sit in, the head's 5.5 mm with 0.75 mm either side: a part's size round the heads, not a hole a screw passes, written in the leg's three copies alike",
    `${LEG}shin.json`,
    `${MACHINES}leg/projects/leg/objects/shin.json`,
    [EXAMPLES, 'projects/leg/objects/shin.json'],
  ),
  ...keep(
    'screw_y',
    "Where the screws sit along the beam, matching the side plate's beam_y: a position, not a hole's size; the holes themselves come from v.fixings",
    `${LEG}beam.json`,
    [EXAMPLES, 'projects/leg/objects/beam.json'],
  ),
  ...keep(
    'hub',
    'The size of a plate or hub over a motor\'s screws ("square, over the four M3 holes", "round the N20\'s face"): a part\'s size, with the holes in it from v.fixings or the motor\'s own rule set',
    `${BENCHMARKS}dial.json`,
    [EXAMPLES, 'projects/home/objects/winder-base.json'],
  ),
  ...keep(
    'rows',
    'A count of rows on the fit bar (plain holes, D-bores, pilots), not a size: its rule names pilots only to say what the rows hold',
    `${BENCHMARKS}fit-bar.json`,
  ),
  ...keep(
    'pilots',
    "A count of pilots on the coupon for each thread, the kit's figure and two steps either side, not a size: every pilot's width comes from v.fixings",
    `${BENCHMARKS}fixings-coupon.json`,
  ),
  ...keep(
    'pinch',
    "Where the clamp's M4 screw crosses the slit, past the bore and its plastic: a position worked out from the bore, not a hole's size",
    `${BENCHMARKS}joint-gauge.json`,
  ),
  ...keep(
    'shank',
    "The M4 screw's shank, used only in the sum for how hard it bears on the plate (pressure = pull / (shank × thick)): a figure in a strength check, never a hole cut in a part",
    `${BENCHMARKS}nut-puller.json`,
  ),
  ...keep(
    'plate',
    "The thickness of each post's top under the motor, one and a half of its screws' diameters as v.motors' mountModel asks: a thickness, not a hole",
    `${BENCHMARKS}pip.json`,
  ),
  ...keep(
    'post_r',
    "The size of each post along its window, the screw's hole with two lines of wall either side: a part's size round the hole, which itself comes from v.fixings",
    `${BENCHMARKS}pip.json`,
  ),
  ...keep(
    'bore',
    "The bore for the plate's 3 mm pin with a line's clearance so a gear turns on it: a plain pin, no screw, so no thread set has a figure for it",
    'examples/bench/projects/gears/objects/sampler-gear.json',
    'examples/bench/projects/gears/objects/sampler-gears.json',
  ),
  ...keep(
    'gauge_y',
    "Where the dial gauge's tip rests, over the middle of the load bolt's head: a position, worked out in the object's variables from the M4 set's head height (a variable's sum reads rule sets and can't call v.fixings)",
    `${BENCH}gauge-arm.json`,
  ),
  ...keep(
    'gauge_x',
    "Where the dial gauge's tip rests, over the middle of the load bolt's head beside the boss: a position, worked out from the M4 set's head height (a variable's sum reads rule sets and can't call v.fixings)",
    `${BENCH}reach-arm.json`,
  ),
  ...keep(
    'height',
    "The rig wall's height, so the gauge arm on top clears the load bolt's head: a part's size, worked out from the M4 set's head (a variable's sum reads rule sets and can't call v.fixings)",
    `${BENCH}rig.json`,
  ),
  ...keep(
    'boss5',
    "The radius of the solid boss round each fixing bolt's hole, in the bench's rule set: the plastic round the hole, not the hole, which comes from v.fixings",
    'examples/bench/rules/bench.json',
  ),
  ...keep(
    'boss4',
    "The radius of the solid boss round the load bolt's hole, in the bench's rule set: the plastic round the hole, not the hole, which comes from v.fixings",
    'examples/bench/rules/bench.json',
  ),
  ...keep(
    'clamp_pilot',
    "The hole for the pen's clamp screw in the PETG holder. v.fixings has an M3 pilot measured in PLA and none in PETG, so it warns of one asked for in PETG (hole.material). The arm's rule set holds the figure as an estimate instead, which cad check says and cad measured settles (#995)",
    'examples/bench/rules/arm.json',
    'packages/create-rulecad/machines/arm/rules/arm.json',
    [EXAMPLES, 'rules/arm.json'],
  ),
  // figures in a package's code, by the figure as written
  ...keep(
    'radius: 3',
    "The rounded end of the click mechanism's shuttle tab, as wide as the tab: a shape, not a hole. The base's screw hole beside it is an M3 clearance from @rulecad/fixings",
    'packages/flexures/clicks.mjs',
  ),
  ...keep(
    'radius: 1.5',
    "The hole in the force gauge's tab for a string or a hook to pull it by: no screw goes in it, so no thread set has a figure for it",
    'packages/flexures/elements.mjs',
  ),
  ...keep(
    'radius: 1',
    "A cylinder of radius 1 that ellipticalHinge stretches into the notch's ellipse (scale([a, b, 1])): a unit shape, never a hole",
    'packages/flexures/core.mjs',
  ),
  ...keep(
    'radius: 2',
    "A picture of a bought anchor fitting's post, drawn for the frame's view: never a hole a printed part gets",
    'packages/frames/bought.mjs',
  ),
  ...keep(
    'radius: 5.7',
    "A picture of a bought levelling foot's nut, drawn for the frame's view: never a hole a printed part gets",
    'packages/frames/bought.mjs',
  ),
  ...keep(
    'radius: 3',
    "A picture of a bought levelling foot's threaded stem, drawn for the frame's view: never a hole a printed part gets",
    'packages/frames/bought.mjs',
  ),
  // Found when the inventory began reading short keys, default parameters, figures held in a name and the documents'
  // demos (Hardening 10.110, #873): rounds, knobs, bosses and pins of filament, no screw's hole. Kept as they are so
  // that no printed size moves.
  ...keep(
    'radius: knobR',
    "The round knob on the bistable's strip that the frame's catch rides over: a shape, whose size the catch's hole follows with a fit, not a screw's hole",
    'packages/flexures/bistables.mjs',
  ),
  ...keep(
    'radius: r',
    "A round where the post's inner side meets the frame's top, so no inside corner is square: a fillet, not a hole",
    'packages/flexures/bistables.mjs',
  ),
  ...keep(
    'radius: fr',
    'A round at the foot of each anchor block of the click mechanism, so no inside corner is square: a fillet, not a hole',
    'packages/flexures/clicks.mjs',
  ),
  ...keep(
    'radius: boss',
    "The boss round the crank joint of constantForce, a default an option can change: the plastic round a pin's hole, not the hole",
    'packages/flexures/core.mjs',
  ),
  {
    ...keep(
      'radius: pin / 2',
      'The hole for a pin of 1.75 mm filament through constantForce and ratchetWheel, a default an option can change: no screw goes in it, so no thread set has a figure for it',
      'packages/flexures/core.mjs',
    )[0],
    count: 2,
  },
  ...keep(
    'radius: peg / 2',
    'The live page of @rulecad/fit shows a 5 mm peg in a hole to measure the gap between them: a plain peg, no screw',
    'docs/src/demos/fit.mjs',
  ),
  ...keep(
    'radius: 2.5',
    'The live page of @rulecad/model-link cuts a row of 5 mm holes in a tag to have a model to pack into a link: a picture, no screw goes in them',
    'docs/src/demos/model-link.mjs',
  ),
];

// Files that import thread sets by name and are no screw table: a generated index of every rule set a package reads,
// one import() per set so a bundler can see them and a page fetches only those it loads (issue #509), holding no
// figure of its own and choosing no screw by thread. (fixings' own index is a size table already: packages/fixings/.)
export const CATALOGUES = [
  {
    file: 'packages/frames/rule-index.mjs',
    why: "Every profile, slot, slot nut, thread and material set @rulecad/frames reads, by name, each imported when it is loaded (made by scripts/rule-index.mjs): its threads are the ones profiles' bores tap to, read as sets, with no figure typed here.",
  },
  {
    file: 'packages/cad/lib/kit-sets.mjs',
    why: 'Every set the three indexes hold, imported by name and handed to their catalogues before any design runs (made by scripts/rule-index.mjs): a list of names, with no figure typed here.',
  },
  {
    file: 'packages/motors/rule-index.mjs',
    why: 'Every motor and driver set @rulecad/motors reads, by name, each imported when it is loaded (made by scripts/rule-index.mjs): no thread set, and no figure typed here.',
  },
];

// Places swept for screw sizes typed in code, and what was found (Fixings 3.9, #239). None is counted: none types a
// hole a printed part gets for a screw.
export const SWEPT = [
  {
    place: 'packages/gears',
    why: "No screws: spur, helical, bevel and worm take a bore and a flat for a shaft, sized by the design. The arm's sun grips its shaft by the flat in its hub, with no set screw",
  },
  {
    place: 'packages/flexures',
    why: "snapPin and snapSocket size a peg from snapPinModel's forces, not from a thread. Where a snap pin does a screw's job (the tensioner pawl's root on the frame's two push pins, the launcher's pin), it is chosen to need no hardware, and its 2.5 mm shaft is no screw's",
  },
  {
    place: 'packages/keyboard-layout',
    why: "Key positions only: no holes. A keyboard board's corner holes are pcb's mountHole('M2', { set: v.m2 }), which reads the M2 set; a case reads them through pcb.holes() and fastens with fasten",
  },
  {
    place: 'packages/viewer',
    why: 'Shows the screws cad order names (count, name, key, torque) and draws no sizes of its own',
  },
  {
    place: 'packages/cad/lib/bought.mjs',
    why: 'A bought switch drawn with its own holes, 2.4 mm where its rule set gives none: a picture of the part, never a hole a printed part gets',
  },
  {
    place: 'packages/cad/lib/sheet.mjs',
    why: "A nut's data-sheet drawing marks its flange holes 3.5 mm where its rule set gives none: a drawing of the bought nut, never a hole a printed part gets",
  },
  {
    place: 'examples/bench/projects/arm/objects/zcar.json',
    why: "The T8 nut's flange holes read t8_nut.mount_hole_diameter, the bought nut's own rule set, through shapes' nutTrapCut: no thread typed by hand",
  },
];
// The entry in DELIBERATE for a variable (by its file, its name and, in a document, its JSON block's path), or for a
// figure in code (by its file and the figure as written, radius: 3)
const deliberate = (file, name, block) =>
  DELIBERATE.find((d) => d.file === file && d.name === name && (d.block || '') === (block || ''));

const variablesOf = (o) => ({
  ...(o && typeof o.variables === 'object' ? o.variables : {}),
  ...(o && typeof o.rules === 'object' ? o.rules : {}),
});

// The counted variables of an object or a rule set: each kept on purpose, or passed into v.fixings, left out
function variableItems(o, where, inputs = new Set()) {
  const out = [];
  for (const [name, v] of Object.entries(variablesOf(o))) {
    const kind = kindOf(v, name);
    if (kind && !inputs.has(name)) out.push({ ...where, name, kind, value: v.value, rule: v.rule });
  }
  return out;
}

// The variables a document's JSON blocks hold. A block that doesn't parse (a fragment, an edit) is read by its rule
// strings alone, so only its named ones count. A block for an object whose design, in the same section, passes a
// variable into v.fixings has that variable passed over.
function documentItems(file, text) {
  const out = [];
  for (const section of text.replace(/\r\n/g, '\n').split(/^(?=## )/m)) {
    const blocks = [...section.matchAll(/^```(\w*)[ \t]*(\S*)[^\n]*\n([\s\S]*?)^```/gm)].map((m) => ({
      lang: m[1],
      path: m[2],
      body: m[3],
    }));
    const designs = new Map(
      blocks.filter((b) => /\.js$/.test(b.path)).map((b) => [b.path.replace(/\.js$/, ''), fixingsInputs(b.body)]),
    );
    for (const b of blocks) if (b.lang === 'json') out.push(...documentBlockItems(file, b, designs));
  }
  return out;
}

function documentBlockItems(file, b, designs) {
  let o = null;
  try {
    o = JSON.parse(b.body);
  } catch {
    // (a block that isn't JSON: its thread names are read from the text below)
  }
  const where = { file, block: b.path };
  if (o) return variableItems(o, where, designs.get(b.path.replace(/\.json$/, '')));
  const out = [];
  for (const m of b.body.matchAll(/"(\w+)":\s*\{[^{}]*?"rule":\s*"([^"]*)"/g))
    if (THREAD.test(m[2])) out.push({ ...where, name: m[1], kind: 'named', rule: m[2] });
  return out;
}

// An object's variables and its own rules, less those its design (the .js beside it) passes into v.fixings
function objectItems(f, place, read, have) {
  const design = f.replace(/\.json$/, '.js'),
    js = have.has(design) ? read(design) : null;
  let o;
  try {
    o = JSON.parse(read(f));
  } catch {
    return []; // (a broken .json is cad check's to name)
  }
  return variableItems(o, { place, file: f }, js ? fixingsInputs(js) : undefined);
}

// A workspace's rule set: its rules, which any design in the workspace may read
function ruleSetItems(f, place, read) {
  let o;
  try {
    o = JSON.parse(read(f));
  } catch {
    return [];
  }
  return variableItems({ rules: o?.rules }, { place, file: f });
}

// A package's or a project's code: the screw-sized figures it types as a radius or a diameter
function codeItems(f, place, read) {
  return codeSizes(read(f) || '').map((x) => ({ place, file: f, kind: 'code', ...x }));
}

// A package's private screw tables: the thread sets it imports by name
function tableItems(f, place, read) {
  const text = read(f) || '',
    out = [];
  // (a set imported as its .json or as the module made from it, m3.mjs, issue #508: the same table either way; and
  // imported when it is asked for, import('@rulecad/rules/m3.mjs') as the indexes do, issue #509)
  for (const s of text.matchAll(
    /^\s*import\s+\w+\s+from\s+'@rulecad\/rules\/([\w-]+)\.(?:json|mjs)'|\bimport\(\s*'@rulecad\/rules\/([\w-]+)\.(?:json|mjs)'/gm,
  ))
    if (SET_FILE.test(s[1] ?? s[2])) out.push({ place, file: f, name: s[1] ?? s[2], kind: 'table' });
  return out;
}

const isTest = (f) => /(^|\/)test\/|(^|\/)test[^/]*\.mjs$|\.test\.mjs$/.test(f);
// The kit's own size tables: rules' thread sets, the fixings package that reads them, and the generated catalogues
const isSizeTable = (f) => /^packages\/(?:rules|fixings)\//.test(f) || CATALOGUES.some((c) => c.file === f);

/**
 * What a file is to the inventory, and so how it is read: an object, a rule set, a document, or code.
 * @param {string} f a path relative to the root @returns {{ read: string, place: string } | null} read: object,
 *   rules, document, code or package (code and its thread-set imports); place: where it is counted
 */
export function placeOf(f) {
  let m;
  if ((m = f.match(/^((?:.*\/)?projects\/[^/]+)\/objects\/[^/]+\.json$/))) return { read: 'object', place: m[1] };
  if (!f.startsWith('packages/rules/') && (m = f.match(/^((?:.*\/)?rules)\/[^/]+\.json$/)))
    return { read: 'rules', place: m[1] };
  if (/\.md$/.test(f)) return { read: 'document', place: f };
  // (a minified copy of another library, three.min.js, is no design's code)
  if (!/\.m?js$/.test(f) || /\.min\.js$/.test(f) || isTest(f) || isSizeTable(f)) return null;
  if ((m = f.match(/^packages\/([^/]+)\//)))
    return { read: /\.mjs$/.test(f) ? 'package' : 'code', place: `packages/${m[1]}` };
  if ((m = f.match(/^((?:.*\/)?projects\/[^/]+)\//))) return { read: 'code', place: m[1] };
  // (the documents' own pages and demos, read as a package is: what a reader copies from them is a design)
  if (f.startsWith('docs/src/')) return { read: 'package', place: 'docs/src' };
  return null;
}

// Every counted item a file holds, by how placeOf says it is read
function itemsOf(f, read, have) {
  const p = placeOf(f);
  if (!p) return [];
  if (p.read === 'object') return objectItems(f, p.place, read, have);
  if (p.read === 'rules') return ruleSetItems(f, p.place, read);
  if (p.read === 'document') {
    const text = read(f);
    return text ? documentItems(f, text).map((x) => ({ place: f, ...x })) : [];
  }
  const code = codeItems(f, p.place, read);
  return p.read === 'package' ? [...code, ...tableItems(f, p.place, read)] : code;
}

// The items DELIBERATE keeps, each with its reason, apart from those counted. An entry for a figure in code keeps as
// many of it in that file as its count says (one when it gives none), so a second one added is counted.
function sortOut(all) {
  const items = [],
    kept = [],
    used = new Map();
  for (const x of all) {
    const d = deliberate(x.file, x.name, x.block),
      n = used.get(d) || 0,
      most = x.kind === 'code' ? (d?.count ?? 1) : Infinity;
    if (d && n < most) {
      used.set(d, n + 1);
      kept.push({ ...x, why: d.why });
    } else items.push(x);
  }
  return { items, kept };
}

/**
 * The files the inventory reads: what git tracks, and new files it doesn't ignore.
 * @param {string} [root] @returns {string[]} paths relative to root, with forward slashes
 */
export function filesOf(root = ROOT) {
  return execFileSync('git', ['ls-files', '-co', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  })
    .split('\n')
    .filter((f) => f && !f.includes('node_modules/'));
}

/**
 * Every hand-typed screw dimension, and the count by place.
 * @param {{ root?: string, files?: string[], read?: (file: string) => string | null }} [o] files: relative paths (git's,
 *   by default); read: a file's text (null when gone)
 * @returns {{ places: Record<string, Record<string, number>>, objects: Record<string, number>, total: Record<string, number>, named: number, items: object[], deliberate: object[] }}
 *   places: each kind's count by place (a workspace's project or rules, a document, a package); objects: the objects,
 *   blocks, rule sets or code files counted in each place; total: each kind over every place; named: the objects and
 *   blocks with a named one; deliberate: the ones DELIBERATE keeps, each with its reason (why), counted nowhere
 */
export function inventory({ root = ROOT, files = filesOf(root), read } = {}) {
  read ||= (f) => {
    try {
      return fs.readFileSync(path.join(root, f), 'utf8');
    } catch {
      return null;
    }
  };
  const have = new Set(files);
  const { items, kept } = sortOut(files.flatMap((f) => itemsOf(f, read, have)));
  const places = {},
    objects = {},
    seen = {},
    named = new Set(),
    total = Object.fromEntries(KINDS.map((k) => [k, 0]));
  for (const x of items) {
    (places[x.place] ||= Object.fromEntries(KINDS.map((k) => [k, 0])))[x.kind]++;
    total[x.kind]++;
    const whose = `${x.file}|${x.block || ''}`;
    if (x.kind === 'named') named.add(whose);
    if (!(seen[x.place] ||= new Set()).has(whose)) {
      seen[x.place].add(whose);
      objects[x.place] = (objects[x.place] || 0) + 1;
    }
  }
  const sorted = Object.fromEntries(Object.entries(places).sort(([a], [b]) => a.localeCompare(b)));
  return { places: sorted, objects, total, named: named.size, items, deliberate: kept };
}

/**
 * Where the count differs from the record: each place and kind that rose or fell.
 * @param {{ places: Record<string, Record<string, number>> }} now @param {{ places: Record<string, Record<string, number>> }} record
 * @returns {{ place: string, kind: string, was: number, now: number }[]}
 */
export function against(now, record) {
  const out = [];
  for (const place of new Set([...Object.keys(record.places || {}), ...Object.keys(now.places)]))
    for (const kind of KINDS) {
      const was = record.places?.[place]?.[kind] || 0,
        is = now.places[place]?.[kind] || 0;
      if (was !== is) out.push({ place, kind, was, now: is });
    }
  return out;
}

const sum = (c) => KINDS.reduce((t, k) => t + (c[k] || 0), 0);
function table(r) {
  const lines = [`${'place'.padEnd(52)} ${KINDS.map((k) => k.padStart(6)).join(' ')}  objects`];
  for (const [p, c] of Object.entries(r.places))
    lines.push(
      `${p.padEnd(52)} ${KINDS.map((k) => String(c[k] || '').padStart(6)).join(' ')}  ${String(r.objects[p]).padStart(7)}`,
    );
  lines.push(
    `${'total'.padEnd(52)} ${KINDS.map((k) => String(r.total[k]).padStart(6)).join(' ')}  ${String(Object.values(r.objects).reduce((a, b) => a + b, 0)).padStart(7)}`,
  );
  lines.push(
    `(${r.total.named} named, in ${r.named} objects and document blocks; ${r.deliberate.length} kept on purpose, each with its reason: --list)`,
  );
  return lines.join('\n');
}

if (startedDirectly(import.meta.url)) {
  const r = inventory(),
    flag = (f) => process.argv.includes(f);
  if (flag('--json')) console.log(JSON.stringify({ places: r.places, objects: r.objects, total: r.total }, null, 2));
  else if (flag('--list')) {
    for (const x of r.items)
      console.log(
        `${x.place}  ${x.kind}  ${x.block ? `${x.block} ` : ''}${x.name} = ${JSON.stringify(x.value)}${x.rule ? `  "${x.rule}"` : ''}`,
      );
    for (const x of r.deliberate) console.log(`${x.place}  kept  ${x.name} = ${JSON.stringify(x.value)}: ${x.why}`);
    console.log(table(r));
  } else console.log(table(r));
  if (flag('--record')) {
    fs.writeFileSync(
      RECORD,
      JSON.stringify(
        {
          _doc: 'Screw dimensions typed by hand, by place: scripts/fixings-inventory.mjs counts them and test/fixings-inventory.test.mjs fails if a count rises. Each fixings migration step lowers them: node scripts/fixings-inventory.mjs --record',
          places: r.places,
          total: r.total,
        },
        null,
        2,
      ) + '\n',
    );
    console.log(`recorded ${sum(r.total)} in ${path.relative(ROOT, RECORD)}`);
  }
}
