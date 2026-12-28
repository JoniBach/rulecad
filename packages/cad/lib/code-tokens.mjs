// A JavaScript module read as its words, with what lib/variable-reads.mjs asks of them: which bracket closes which,
// where a name is declared and how far it reaches, which functions there are, and what the module imports and exports.
// Not a full parser: it reads code as designs are written, and never runs it. What it cannot make out it leaves out,
// and the caller takes a name it finds nothing for as one it cannot follow, never as one that does no harm.

/**
 * A word of the code. `t`: id (a name or a keyword), num, str (`v` its text), re, chunk (a stretch of a template
 * string) or p (punctuation; a template string opens as "`{" and closes as "`}", and a value put into it opens as
 * "${"). `nl`: it starts a line. `field`: it is a field's name (`v.case`), so never a keyword.
 * @typedef {{ t: string, v: string, line: number, nl: boolean, field?: boolean }} Token
 */

// Words that are never a name of the design's own
const KEYWORDS = new Set(
  (
    'break case catch class const continue debugger default delete do else export extends false finally for function if ' +
    'import in instanceof let new null return super switch this throw true try typeof var void while with yield await'
  ).split(' '),
);
/** Whether a word is a keyword. @param {Token | undefined} k */
export const isKeyword = (k) => k?.t === 'id' && !k.field && KEYWORDS.has(k.v);
/** Whether a word is a name. @param {Token | undefined} k */
export const isName = (k) => k?.t === 'id' && !isKeyword(k);
/** Whether a word is this punctuation, or one of these. @param {Token | undefined} k @param {...string} vs */
export const is = (k, ...vs) => k?.t === 'p' && vs.includes(k.v);
/** Whether a word is this keyword, or one of these. @param {Token | undefined} k @param {...string} vs */
export const isWord = (k, ...vs) => k?.t === 'id' && vs.includes(k.v) && !(k.field && KEYWORDS.has(k.v));

const VALUES = ['this', 'super', 'null', 'true', 'false'];
/** Whether a value may end at a word (so that a / after it divides). @param {Token | undefined} k */
export const endsValue = (k) =>
  !!k &&
  (k.t === 'p' ? [')', ']', '}', '`}'].includes(k.v) : k.t !== 'chunk' && (!isKeyword(k) || VALUES.includes(k.v)));
// Whether a value, or a statement, may start at a word that follows a whole value on the line before
const startsValue = (k) =>
  k.t === 'p' ? ['{', '!', '~', '++', '--'].includes(k.v) : k.t !== 'chunk' && !isWord(k, 'in', 'instanceof', 'of');

/** Whether a { opens an object, and not a block of code or a class. @param {Token[]} tokens @param {number} o */
export function opensObject(tokens, o) {
  const p = tokens[o - 1];
  if (!p || (tokens[o].nl && endsValue(p)) || is(p, ';', '{', '}', ')', '=>')) return false;
  return !isWord(p, 'else', 'do', 'try', 'finally') && !(isName(p) && !isWord(p, 'of'));
}

const UNARY = ['typeof', 'void', 'delete', 'await', 'new', 'in', 'instanceof'];
const ASSIGNS = ['=', '+=', '-=', '*=', '/=', '%=', '**=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??='];
/** Whether a word gives a value to what is before it (=, +=, ...). @param {Token | undefined} k */
export const isAssignment = (k) => is(k, ...ASSIGNS);

const PUNCTUATION =
  '>>>= ... === !== **= <<= >>= >>> &&= ||= ??= => == != <= >= && || ?? ?. ++ -- += -= *= /= %= &= |= ^= << >> **'.split(
    ' ',
  );
// Whether a / after the words so far divides, and does not start a regular expression. `opener`: where the bracket the
// last word closes was opened
function divides(out, opener) {
  const k = out.at(-1);
  if (is(k, '++', '--')) return !k.nl && endsValue(out.at(-2)); // (n++ / 2)
  if (is(k, '}')) return opensObject(out, opener); // (after a block, a statement starts)
  if (!is(k, ')')) return endsValue(k);
  const before = out[opener - 1]; // (if (wide) /x/.test(name))
  return !isWord(before, 'if', 'while', 'for', 'with') && !(isWord(before, 'await') && isWord(out[opener - 2], 'for'));
}

// What the escapes of a text stand for: '\x68' is h
const ESCAPED = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0', '\n': '', '\r\n': '' };
const unescaped = (text) =>
  text.replace(/\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]{1,6})\}|(\r\n|[^]))/g, (_, x, u, point, one) =>
    one === undefined ? String.fromCodePoint(Math.min(parseInt(x ?? u ?? point, 16), 0x10ffff)) : (ESCAPED[one] ?? one),
  );

const OPENS = { '(': ')', '[': ']', '{': '}', '${': '}', '`{': '`}' };

/**
 * A module's words, comments left out, or null where it cannot be read as code (a string or a comment with no end, a
 * name written with an escape).
 * @param {string} text @returns {Token[] | null}
 */
export function tokensOf(text) {
  const out = [],
    braces = [], // each { that is open: whether it holds a value put into a template string
    open = []; // each bracket that is open, by its word
  let i = text.startsWith('#!') ? text.indexOf('\n') : 0,
    line = 1,
    nl = true,
    opener = -1; // where the bracket closed last was opened
  if (i < 0) return out;
  const push = (t, v) => {
    if (t === 'p' && Object.hasOwn(OPENS, v)) open.push(out.length);
    else if (t === 'p' && Object.values(OPENS).includes(v)) opener = open.pop() ?? -1;
    out.push({ t, v, line, nl, ...(t === 'id' && is(out.at(-1), '.', '?.') ? { field: true } : {}) });
    nl = false;
  };
  // from after the ` or the } of a value put into it, to the end of the template string or its next value; false: no end
  const template = () => {
    const from = i;
    for (; i < text.length; i++) {
      if (text[i] === '\\') i++;
      else if (text[i] === '`') {
        push('chunk', unescaped(text.slice(from, i)));
        push('p', '`}');
        i++;
        return true;
      } else if (text[i] === '$' && text[i + 1] === '{') {
        push('chunk', unescaped(text.slice(from, i)));
        push('p', '${');
        braces.push(true);
        i += 2;
        return true;
      }
      if (text[i] === '\n') line++;
    }
    return false;
  };
  while (i < text.length) {
    const c = text[i],
      rest = text.slice(i, i + 4);
    let m;
    if (/\s/.test(c)) {
      if (c === '\n') {
        line++;
        nl = true;
      }
      i++;
    } else if (rest.startsWith('//')) {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (rest.startsWith('/*')) {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) return null;
      const lines = text.slice(i, end).split('\n').length - 1;
      line += lines;
      nl ||= lines > 0;
      i = end + 2;
    } else if (c === '"' || c === "'") {
      m = /^(['"])((?:\\[^]|(?!\1)[^\\\n])*)\1/.exec(text.slice(i));
      if (!m) return null;
      push('str', unescaped(m[2]));
      line += m[0].split('\n').length - 1;
      i += m[0].length;
    } else if (c === '`') {
      push('p', '`{');
      i++;
      if (!template()) return null;
    } else if (c === '}' && braces.pop()) {
      push('p', '}');
      i++;
      if (!template()) return null;
    } else if ((m = /^#?[\p{L}$_][\p{L}\p{N}$_\u200c\u200d]*/u.exec(text.slice(i, i + 200)))) {
      push('id', m[0]);
      i += m[0].length;
    } else if (
      (m = /^(?:0[xob][\da-f_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:e[+-]?\d+)?)n?/i.exec(text.slice(i, i + 200)))
    ) {
      push('num', m[0]);
      i += m[0].length;
    } else if (c === '/' && !divides(out, opener)) {
      m = /^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/\w*/.exec(text.slice(i, i + 4000));
      if (!m) return null;
      push('re', m[0]);
      i += m[0].length;
    } else if (c === '\\') {
      return null; // (a name written with an escape: v.\u0068)
    } else {
      const long = PUNCTUATION.find((x) => rest.startsWith(x) && !(x === '?.' && /\d/.test(rest[2] ?? '')));
      if (c === '{') braces.push(false);
      push('p', long ?? c);
      i += (long ?? c).length;
    }
  }
  return out;
}

/**
 * @typedef {{ start: number, end: number, params: [number, number][], body: [number, number], block: boolean,
 *   arrow: boolean, async: boolean, generator: boolean, binding: Binding | null }} Fn a function: its first and last
 *   word, each parameter's, its body's, and the name it is declared under
 * @typedef {{ name: string, at: number, from: number, to: number, fn: Fn | null, init: [number, number] | null,
 *   param: [Fn, number] | null, each: [number, number] | null, exported: boolean,
 *   from_: { spec: string, name: string | null } | null }} Binding a name declared: at which word, how far it reaches,
 *   and the function, the value or the import it stands for (from_.name null: the whole module, import * as)
 */

/**
 * A module read for its names: see the note at the top. Null where it cannot be read as code.
 * @param {string} text
 */
export function moduleOf(text) {
  const tokens = tokensOf(text);
  if (!tokens) return null;
  const match = new Map(), // a bracket's other end, both ways
    parent = [], // the innermost bracket open at each word
    open = [];
  for (const [i, k] of tokens.entries()) {
    if (is(k, ')', ']', '}', '`}')) {
      const o = open.pop();
      if (o === undefined || OPENS[tokens[o].v] !== k.v) return null;
      match.set(o, i);
      match.set(i, o);
    }
    parent[i] = open.at(-1) ?? -1;
    if (k.t === 'p' && Object.hasOwn(OPENS, k.v)) open.push(i);
  }
  if (open.length) return null;
  const last = tokens.length - 1;
  // a line that ends a statement with no semicolon: a whole value, then on the next line what cannot go on from it
  const breaks = (i) => i > 0 && i <= last && tokens[i].nl && endsValue(tokens[i - 1]) && startsValue(tokens[i]);
  // the last word of the expression that starts at `i` (no comma of its own; a ? takes its :)
  const exprEnd = (i) => {
    let asked = 0,
      j = i;
    for (; j <= last; j++) {
      const k = tokens[j];
      if (j > i && breaks(j)) break;
      if (match.get(j) > j) j = match.get(j);
      else if (is(k, ',', ';', ')', ']', '}', '`}')) break;
      else if (is(k, '?')) asked++;
      else if (is(k, ':') && asked-- <= 0) break;
    }
    return j - 1;
  };
  // whether a : stands after a key of an object ({ a: 1 }), not in an a ? b : c
  const isKeyColon = (i) => {
    const key = is(tokens[i - 1], ']') ? match.get(i - 1) : i - 1;
    return is(tokens[parent[i]], '{') && is(tokens[key - 1], '{', ',') && parent[key] === parent[i];
  };
  // the first word of the expression a word is in (the whole of it: of a ? b : c, from a)
  const exprStart = (i) => {
    let j = i;
    while (j > 0 && !breaks(j)) {
      const p = j - 1,
        k = tokens[p];
      if (match.get(p) < p) j = match.get(p);
      else if (match.has(p) || is(k, ',', ';', '=>', '...') || isAssignment(k)) break;
      else if (is(k, ':') && isKeyColon(p)) break;
      else if (isKeyword(k) && !VALUES.includes(k.v) && !UNARY.includes(k.v)) break;
      else j = p;
    }
    return j;
  };
  // the last word of the statement that starts at `i`
  const statementEnd = (i) => {
    if (is(tokens[i], '{')) return match.get(i);
    if (isWord(tokens[i], 'for', 'while', 'if')) {
      let o = i + 1;
      while (o < last && !is(tokens[o], '(')) o++;
      const end = statementEnd(match.get(o) + 1);
      return isWord(tokens[end + 1], 'else') ? statementEnd(end + 2) : end;
    }
    let j = i;
    for (; j <= last; j++) {
      if (j > i && breaks(j)) break;
      if (match.get(j) > j) j = match.get(j);
      else if (is(tokens[j], ';', ')', ']', '}')) break;
    }
    return j - 1;
  };
  // the comma-parted entries inside a bracket, each its first and last word
  const entries = (o) => {
    const out = [],
      end = match.get(o);
    let from = o + 1;
    for (let j = o + 1; j <= end; j++) {
      if (j === end || is(tokens[j], ',')) {
        if (j > from) out.push([from, j - 1]);
        from = j + 1;
      } else if (match.get(j) > j) j = match.get(j);
    }
    return /** @type {[number, number][]} */ (out);
  };
  const m = { tokens, match, parent, last, breaks, exprStart, exprEnd, isKeyColon, entries };
  return { ...m, ...namesOf(m, statementEnd) };
}

/**
 * The entries of a destructuring pattern ({ a, b: c = 1, ...rest } or [a, b]): the key each reads (null: worked out as
 * it runs, or a list's place), the word its target starts at, and whether it takes the rest.
 * @param {{ tokens: Token[], match: Map<number, number>, entries: (o: number) => [number, number][] }} m
 * @param {number} o the pattern's opening bracket
 */
export function patternOf({ tokens, match, entries }, o) {
  const list = is(tokens[o], '[');
  return entries(o).map(([a]) => {
    if (is(tokens[a], '...')) return { key: null, at: a, target: a + 1, rest: true };
    if (list) return { key: null, at: a, target: a, rest: false };
    const worked = is(tokens[a], '['),
      after = worked ? match.get(a) + 1 : a + 1,
      only = worked && after === a + 3 && tokens[a + 1].t === 'str' ? tokens[a + 1].v : null;
    return { key: worked ? only : tokens[a].v, at: a, target: is(tokens[after], ':') ? after + 1 : a, rest: false };
  });
}

// The functions, the names and the imports and exports of a module
function namesOf(m, statementEnd) {
  const { tokens, match, parent, last, exprEnd, entries } = m,
    fns = [],
    bindings = [],
    declared = new Set(), // the words that declare a name
    classes = new Set(), // the { of each class's body
    exports = new Map(), // name → { local } | { spec, name }
    stars = []; // the modules it exports whole (export * from)
  const bind = (name, at, inner, to, more = {}) => {
    // (a var of the name of the function's own parameter is that parameter)
    const fn = fns.find((f) => f.block && f.body[0] === inner),
      own = fn && bindings.find((b) => b.name === name && b.to === to && fn.start <= b.from && b.from < inner);
    const from = own ? own.from : inner;
    const b = {
      name,
      at,
      from,
      to,
      fn: null,
      init: null,
      param: null,
      each: null,
      exported: false,
      from_: null,
      ...more,
    };
    bindings.push(b);
    declared.add(at);
    return b;
  };
  // every name a target (a name, or a pattern) declares
  const bindTarget = (at, from, to, more) => {
    if (isName(tokens[at])) bind(tokens[at].v, at, from, to, more);
    else if (is(tokens[at], '{', '['))
      for (const e of patternOf(m, at)) bindTarget(e.target, from, to, { exported: more?.exported });
  };
  // how far a name declared at a word reaches: the block it is in, or a for's head and body
  const reach = (i) => {
    const o = parent[i];
    if (o < 0) return [0, last];
    if (is(tokens[o], '(')) return [o, statementEnd(match.get(o) + 1)];
    return [o, match.get(o)];
  };
  const addFn = (start, o, body, more) => {
    const block = is(tokens[body], '{'),
      end = block ? match.get(body) : exprEnd(body),
      single = isName(tokens[o]);
    const fn = {
      start,
      end,
      params: single ? [[o, o]] : entries(o),
      body: [body, end],
      block,
      arrow: false,
      async: isWord(tokens[start], 'async'),
      generator: false,
      binding: null,
      ...more,
    };
    fns.push(fn);
    fn.params.forEach(([a], n) => bindTarget(is(tokens[a], '...') ? a + 1 : a, o, end, { param: [fn, n] }));
    return fn;
  };
  // whether a function's word stands as a statement of its own (a declaration), not as a value
  const isStatement = (i) => {
    const p = tokens[i - 1];
    return !p || is(p, ';', '}', ')') || isWord(p, 'export', 'default', 'else') || m.breaks(i) || (is(p, '{') && i > 0);
  };
  // function box (v) { ... }, with a name or none
  const addWritten = (i) => {
    const start = isWord(tokens[i - 1], 'async') ? i - 1 : i;
    let o = i + 1;
    const generator = is(tokens[o], '*');
    if (generator) o++;
    const named = isName(tokens[o]) ? o++ : null;
    const fn = addFn(start, o, match.get(o) + 1, { generator });
    if (named == null) return;
    const [from, to] = isStatement(start) ? reach(start) : [start, fn.end];
    fn.binding = bind(tokens[named].v, named, from, to, { fn });
  };
  // draw (v) { ... } in an object or a class, by a name, a text or a key worked out; `o` its first (
  const addMethod = (o) => {
    const start = is(tokens[o - 1], ']') ? match.get(o - 1) : o - 1,
      k = tokens[start],
      holder = parent[start];
    if (!is(tokens[holder], '{') || !(classes.has(holder) || opensObject(tokens, holder))) return; // (draw(v), then a block)
    const star = is(tokens[start - 1], '*'),
      written = isWord(k, 'function') || isWord(tokens[start - (star ? 2 : 1)], 'function');
    if (written || (k.t === 'p' && !is(k, '[')) || isWord(k, 'if', 'for', 'while', 'switch', 'with')) return;
    addFn(start, o, match.get(o) + 1, { generator: star });
  };
  for (let i = 0; i <= last; i++) {
    if (!isWord(tokens[i], 'class') || is(tokens[i + 1], ':')) continue;
    let o = i + 1;
    while (o < last && !is(tokens[o], '{')) o = match.get(o) > o ? match.get(o) + 1 : o + 1;
    classes.add(o);
  }
  for (let i = 0; i <= last; i++) {
    const k = tokens[i];
    if (isWord(k, 'function') && !is(tokens[i - 1], '.', '?.')) addWritten(i);
    else if (is(k, '=>')) {
      const o = is(tokens[i - 1], ')') ? match.get(i - 1) : i - 1;
      addFn(isWord(tokens[o - 1], 'async') ? o - 1 : o, o, i + 1, { arrow: true });
    } else if (is(k, '(') && is(tokens[match.get(i) + 1], '{') && !is(tokens[i - 1], '=>')) {
      // a method, or a catch and what it caught
      if (isWord(tokens[i - 1], 'catch')) bindTarget(i + 1, i, match.get(match.get(i) + 1));
      else if (i > 0) addMethod(i);
    } else if (isWord(k, 'class') && isName(tokens[i + 1])) {
      bind(tokens[i + 1].v, i + 1, ...reach(i));
    }
  }
  const fnAt = new Map(fns.map((f) => [f.start, f]));
  // const, let and var: each name, with the value it is given; a for's own takes each entry of what it goes through
  // (a var reaches the whole of the function it is in, not its block alone)
  const reachOfVar = (i) => {
    const inside = fns.filter((f) => f.block && f.start < i && i < f.end).sort((a, b) => b.start - a.start)[0];
    return inside ? inside.body : [0, last];
  };
  const declare = (i) => {
    const [from, to] = isWord(tokens[i], 'var') ? reachOfVar(i) : reach(i),
      exported = isWord(tokens[i - 1], 'export');
    for (let j = i + 1; j <= last;) {
      const at = j;
      j = is(tokens[at], '{', '[') ? match.get(at) + 1 : at + 1;
      if (isWord(tokens[j], 'of', 'in')) {
        const each = isWord(tokens[j], 'of') ? [j + 1, match.get(parent[i]) - 1] : null;
        return bindTarget(at, from, to, { each });
      }
      let init = null;
      if (is(tokens[j], '=')) {
        init = [j + 1, exprEnd(j + 1)];
        j = init[1] + 1;
      }
      const f = init && fnAt.get(init[0]);
      const fn = f && f.end === init[1] && isName(tokens[at]) ? f : null;
      bindTarget(at, from, to, { init: isName(tokens[at]) ? init : null, fn, exported });
      if (fn) fn.binding = bindings.at(-1);
      if (!is(tokens[j], ',')) return undefined;
      j++;
    }
    return undefined;
  };
  // import a, { b as c } from 'x' and import * as d from 'x'
  const imported = (i) => {
    let j = i + 1;
    const found = [];
    for (; j <= last && tokens[j].t !== 'str'; j++) {
      if (is(tokens[j], '{')) {
        for (const [a, b] of entries(j)) found.push([b, tokens[a].v]);
        j = match.get(j);
      } else if (is(tokens[j], '*')) {
        j += 2;
        found.push([j, null]);
      } else if (isName(tokens[j]) && !isWord(tokens[j], 'from')) found.push([j, 'default']);
    }
    for (const [at, name] of found) bind(tokens[at].v, at, 0, last, { from_: { spec: tokens[j]?.v, name } });
  };
  const exported = (i) => {
    const next = tokens[i + 1];
    if (is(next, '{')) {
      const end = match.get(i + 1),
        spec = isWord(tokens[end + 1], 'from') ? tokens[end + 2].v : null;
      for (const [a, b] of entries(i + 1)) {
        exports.set(tokens[b].v, spec ? { spec, name: tokens[a].v } : { local: tokens[a].v });
        for (let j = a; j <= b; j++) declared.add(j); // (a name given away here is not read here)
      }
    } else if (is(next, '*')) {
      if (isWord(tokens[i + 2], 'from')) stars.push(tokens[i + 3].v);
    } else if (isWord(next, 'default')) {
      const fn = fnAt.get(i + 2);
      exports.set('default', fn ? { fn } : { local: isName(tokens[i + 2]) ? tokens[i + 2].v : null });
      if (isName(tokens[i + 2])) declared.add(i + 2);
    }
  };
  for (let i = 0; i <= last; i++) {
    const k = tokens[i];
    if (is(tokens[i - 1], '.', '?.') || is(tokens[i + 1], ':')) continue; // (a key or a field called so)
    if (isWord(k, 'const', 'let', 'var')) declare(i);
    else if (isWord(k, 'import') && !is(tokens[i + 1], '(', '.')) imported(i);
    else if (isWord(k, 'export')) exported(i);
  }
  settleExports(m, bindings, exports);
  const byName = Map.groupBy(bindings, (b) => b.name);
  /** The declaration a name used at a word stands for: the innermost that reaches it. */
  const bindingAt = (i) =>
    (byName.get(tokens[i].v) ?? [])
      .filter((b) => b.from <= i && i <= b.to)
      .sort((a, b) => a.to - a.from - (b.to - b.from))[0] ?? null;
  return { fns, classes, bindings, declared, exports, stars, bindingAt };
}

// The names a module exports where it declares them (export const h = 5), and which of its names are exported
function settleExports({ tokens, last }, bindings, exports) {
  for (const b of bindings) {
    const top = b.from === 0 && b.to === last && !b.from_ && !b.param;
    const start = b.fn ? b.fn.start : b.at;
    if (top && (b.exported || isWord(tokens[start - 1], 'export'))) exports.set(b.name, { local: b.name });
  }
  for (const b of bindings)
    if ([...exports.values()].some((x) => x.local === b.name) && b.from === 0) b.exported = true;
}
