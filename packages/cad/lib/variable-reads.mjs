// Where a design's code reads one of its variables, for cad remove (issue #1000). It used to look for `v.<name>` written
// out in the design's own .js, so it missed a variable read in a file the design imports, one unpacked into a name of
// its own (`const { h } = v`, `main ({ h })`), and one read from a copy (`{ ...v.pip }`), which has no guard: the part
// came out another shape with nothing said.
//
// The code is read, never run. The values main(v) is given are followed through it: into the names they are given,
// the patterns they are unpacked by, the objects they are copied into, and the functions of the project they are
// handed to, in the design's own file and in those it imports. Each place that reads the variable is a `read`. Where
// the values go somewhere the reading cannot follow (a function of a package, a list, a key worked out as it runs),
// that place is `lost`: the variable may be read there, so the caller refuses and says where, rather than guess.
import path from '#path';
import { pathToFileURL, fileURLToPath } from '#url';
import { readOwnText } from './host.mjs';
import { realOf, importsIn } from './design-reads.mjs';
import { moduleOf, patternOf, is, isWord, isName, isKeyword, isAssignment, endsValue } from './code-tokens.mjs';

/** @typedef {import('./code-tokens.mjs').Fn} Fn */
/** @typedef {import('./code-tokens.mjs').Binding} Binding */
/**
 * A module as it is followed: moduleOf's reading, the file it is, and where it really is.
 * @typedef {NonNullable<ReturnType<typeof moduleOf>> & { file: string, real: string }} Module
 */

// What stands beside a value and makes something else of it: a sum, a comparison
const SUMS = '+ - * / % ** & | ^ << >> >>> == != === !== < > <= >= ++ --'.split(' ');
// What hands on the value of one of its sides
const EITHER = ['||', '??', '&&', '?', ':'];
// A list's functions that hand each of its entries to the function given
const EACH = ['map', 'flatMap', 'forEach', 'filter', 'some', 'every', 'find', 'findIndex'];

/**
 * The places a design's code reads a variable: those that read it, and those cad cannot follow its values past, each by
 * its file and line, in the order of the files (the design's own first) and lines.
 * @param {string} js the design's .js @param {string} project its project's folder
 * @param {string[]} steps where the variable is in what main is given: ['h'] for v.h, ['pip', 'gap'] for v.pip.gap
 * @returns {{ file: string, line: number, lost: boolean }[]}
 */
export function variableReads(js, project, steps) {
  const files = new Map([js, ...importsIn(js, project)].map((f) => [realOf(path.resolve(f)), f])),
    modules = new Map(),
    found = new Map(),
    seen = new Set();
  const note = (file, line, lost) => {
    const key = `${file}\0${line}`;
    // (a line that reads it and is lost too is one that reads it)
    if (!found.has(key) || !lost) found.set(key, { file, line, lost });
  };
  /** @returns {Module | null} */
  const moduleAt = (real) => {
    if (!modules.has(real)) {
      const m = moduleOf(readOwnText(real));
      if (!m) note(files.get(real), 1, true); // (it can't be read as code)
      modules.set(real, m && { ...m, file: files.get(real), real });
    }
    return modules.get(real);
  };
  // the module of the project an import leads to, or null (a package's, or data)
  const importOf = (m, spec) => {
    if (!/^\.\.?\//.test(spec ?? '')) return null;
    const real = realOf(fileURLToPath(new URL(spec, pathToFileURL(m.real))));
    return files.has(real) && /\.[cm]?[jt]s$/i.test(real) ? moduleAt(real) : null;
  };
  const kit = { note, seen, moduleAt, importOf, everyModule: () => [...files.keys()].map(moduleAt).filter(Boolean) };
  const own = moduleAt(realOf(path.resolve(js)));
  if (own) {
    const main = exportedFn(kit, own, 'main');
    if (main) intoFunction(kit, main.m, main.fn, 0, steps);
    else note(own.file, own.tokens.find((k) => k.v === 'main')?.line ?? 1, true); // (made by a call, say)
  }
  const order = [...files.values()];
  return [...found.values()].sort((a, b) => order.indexOf(a.file) - order.indexOf(b.file) || a.line - b.line);
}

const lost = (kit, m, i) => kit.note(m.file, m.tokens[i].line, true);
const read = (kit, m, i) => kit.note(m.file, m.tokens[i].line, false);
// Whether something was followed already: `what` at a word of a module, with these steps still to go
const again = (kit, m, what, i, steps) => {
  const key = JSON.stringify([m.real, what, i, steps]);
  if (kit.seen.has(key)) return true;
  kit.seen.add(key);
  return false;
};

// ---------- what a name stands for ----------

/** The function a module exports under a name, through its re-exports. @returns {{ m: Module, fn: Fn } | null} */
function exportedFn(kit, m, name, depth = 0) {
  if (depth > 20) return null;
  const x = m.exports.get(name);
  if (x?.fn) return { m, fn: x.fn };
  if (x?.spec) {
    const from = kit.importOf(m, x.spec);
    return from && exportedFn(kit, from, x.name, depth + 1);
  }
  if (x?.local) {
    const b = m.bindings.find((y) => y.name === x.local && y.from === 0 && y.to === m.last);
    return b ? fnOf(kit, m, b, depth + 1) : null;
  }
  for (const spec of m.stars) {
    const from = kit.importOf(m, spec),
      hit = from && exportedFn(kit, from, name, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/** The function a declared name stands for, or null: none, or one that may change. @returns {{ m: Module, fn: Fn } | null} */
function fnOf(kit, m, b, depth = 0) {
  if (depth > 20) return null;
  if (b.from_) {
    const from = b.from_.name && kit.importOf(m, b.from_.spec);
    return from ? exportedFn(kit, from, b.from_.name, depth + 1) : null;
  }
  if (usesOf(m, b).some((i) => isAssignment(m.tokens[i + 1]))) return null;
  if (b.fn) return { m, fn: b.fn };
  if (b.init && b.init[0] === b.init[1] && isName(m.tokens[b.init[0]])) {
    const other = m.bindingAt(b.init[0]);
    return other && other !== b ? fnOf(kit, m, other, depth + 1) : null;
  }
  return null;
}

/** The words that use a declared name (not the one that declares it, nor a key or a field called the same). */
function usesOf(m, b) {
  const { tokens, declared } = m,
    out = [];
  for (let i = b.from; i <= b.to; i++) {
    if (tokens[i].t !== 'id' || tokens[i].v !== b.name || declared.has(i)) continue;
    if (is(tokens[i - 1], '.', '?.') || (is(tokens[i + 1], ':') && m.isKeyColon(i + 1))) continue;
    if (m.bindingAt(i) === b) out.push(i);
  }
  return out;
}

// ---------- where the values go ----------
// `steps` is always what is left between the value at hand and the variable: for v, ['pip', 'gap']; for v.pip, ['gap']

/** The values are given a name: each use of it is followed. */
function intoName(kit, m, b, steps) {
  if (again(kit, m, 'name', b.at, steps)) return;
  if (b.exported && !b.fn) lost(kit, m, b.at); // (another file may read it from there)
  for (const i of usesOf(m, b)) if (!is(m.tokens[i + 1], '=')) follow(kit, m, i, i, steps);
}

/** The values are given to what stands at a word: a name, or a pattern that unpacks them. */
function intoTarget(kit, m, at, steps) {
  const k = m.tokens[at];
  if (is(k, '{')) intoPattern(kit, m, at, steps);
  else if (isName(k) && !is(m.tokens[at - 1], '.', '?.')) {
    const b = m.bindingAt(at);
    if (b) intoName(kit, m, b, steps);
    else lost(kit, m, at);
  } else lost(kit, m, at);
}

/** The values are unpacked by a pattern: { h }, { h: high = 5 }, { pip: { gap } }, { ...rest }. */
function intoPattern(kit, m, o, steps) {
  const [step, ...left] = steps;
  let taken = false;
  for (const e of patternOf(m, o)) {
    if (e.rest) {
      if (!taken) intoTarget(kit, m, e.target, steps);
    } else if (e.key === null) lost(kit, m, e.at);
    else if (e.key === step) {
      taken = true;
      if (left.length) intoTarget(kit, m, e.target, left);
      else read(kit, m, e.at);
    }
  }
}

/** The values are handed to a function, as its `n`th argument. */
function intoFunction(kit, m, fn, n, steps) {
  const { tokens } = m,
    all = fn.params.findIndex(([a]) => is(tokens[a], '...'));
  if (all >= 0 && all <= n) return lost(kit, m, fn.params[all][0]);
  if (!fn.arrow && !again(kit, m, 'arguments', fn.start, steps))
    for (let i = fn.body[0]; i <= fn.body[1]; i++)
      if (isWord(tokens[i], 'arguments') && !is(tokens[i - 1], '.')) lost(kit, m, i);
  if (fn.params[n]) intoTarget(kit, m, fn.params[n][0], steps);
  return undefined;
}

/** A function gives the values back: every call of it is followed as the values themselves. */
function outOf(kit, m, i, steps) {
  const fn = m.fns
    .filter((f) => f.body[0] <= i && i <= f.body[1])
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
  if (!fn?.binding) return lost(kit, m, i); // (one with no name: given to another function, say)
  if (again(kit, m, 'returned', fn.start, steps)) return undefined;
  let called = false;
  for (const other of kit.everyModule())
    for (const b of other.bindings) {
      if (fnOf(kit, other, b)?.fn !== fn) continue;
      for (const u of usesOf(other, b)) {
        called = true;
        const o = u + 1,
          // (an async function's values come with await alone: a promise of them is not followed)
          given = !fn.async || isWord(other.tokens[u - 1], 'await');
        if (is(other.tokens[o], '(') && given) follow(kit, other, u, other.match.get(o), steps);
        else if (!isAssignment(other.tokens[o])) lost(kit, other, u);
      }
    }
  if (!called) lost(kit, m, i); // (main itself, or one called some way not seen)
  return undefined;
}

/** The value written from one word to another holds the variable, `steps` further in: what is done with it? */
function follow(kit, m, from, to, steps) {
  const { tokens } = m,
    next = tokens[to + 1],
    prev = tokens[from - 1];
  if (!m.breaks(to + 1)) {
    if (is(next, '.', '?.', '[')) return member(kit, m, from, to, steps);
    if (isWord(prev, 'in')) return inValues(kit, m, from, steps);
    if (is(next, '(', '`{')) return lost(kit, m, to);
    if (is(next, ...SUMS) || is(next, '&&', '?') || isWord(next, 'in', 'instanceof')) return undefined;
  }
  if (m.breaks(from)) return undefined;
  if (isWord(prev, 'await')) return follow(kit, m, from - 1, to, steps);
  if (is(prev, ...SUMS, '!', '~') || isWord(prev, 'typeof', 'void', 'delete', 'instanceof')) return undefined;
  if (isWord(prev, 'in')) return inValues(kit, m, from, steps); // (at the end of a line)
  // `{ v }`: a key of an object, called as the name is
  const o = m.parent[from];
  if (from === to && is(tokens[o], '{') && is(prev, '{', ',') && is(next, '}', ',') && isObject(m, o))
    return follow(kit, m, o, m.match.get(o), [tokens[from].v, ...steps]);
  const ternary = is(prev, ':') && !m.isKeyColon(from - 1);
  if (is(next, '||', '??') || ternary || (is(prev, ...EITHER) && !is(prev, ':')))
    return whole(kit, m, m.exprStart(from), m.exprEnd(m.exprStart(from)), steps);
  return whole(kit, m, from, to, steps);
}

// `'h' in v` reads h; a name worked out, and `for (const k in v)`, may
function inValues(kit, m, from, steps) {
  const left = m.tokens[from - 2];
  if (left?.t !== 'str' || is(m.tokens[from - 3], '+')) return lost(kit, m, from);
  return left.v === steps[0] ? read(kit, m, from) : undefined;
}

// Whether a { opens an object, and not a block of code
function isObject(m, o) {
  const p = m.tokens[o - 1];
  if (!p || m.breaks(o) || is(p, ';', '{', '}', ')', '=>')) return false;
  return !isWord(p, 'else', 'do', 'try', 'finally') && !(isName(p) && !isWord(p, 'of'));
}

/** `v.h`, `v['h']`, `v[k]`: one step further in. */
function member(kit, m, from, to, steps) {
  const { tokens, match } = m;
  let i = to + 1;
  if (is(tokens[i], '?.') && is(tokens[i + 1], '[')) i++;
  let keys, end;
  if (is(tokens[i], '[')) {
    end = match.get(i);
    keys = keysAt(m, i + 1, end - 1);
  } else if (tokens[i + 1]?.t === 'id') {
    end = i + 1;
    keys = [tokens[end].v];
    if (keys[0] === 'hasOwnProperty') return lost(kit, m, end);
  } else return lost(kit, m, i);
  const [step, ...left] = steps;
  if (keys.includes(step)) {
    if (left.length) follow(kit, m, from, end, left);
    else read(kit, m, end);
  } else if (keys.some((k) => k instanceof RegExp && k.test(step))) lost(kit, m, i);
  return undefined;
}

/**
 * What a key worked out as the code runs may be: its texts where the code writes them out, and a pattern (of any text,
 * where nothing is known of it) otherwise.
 * @param {Module} m @param {number} a its first word @param {number} b its last @returns {(string | RegExp)[]}
 */
function keysAt(m, a, b, depth = 0) {
  const { tokens, match, parent } = m,
    any = [/^/];
  if (depth > 5 || b < a) return any;
  const at = (v) => {
    for (let i = a; i <= b; i++) if (is(tokens[i], v) && parent[i] === parent[a]) return i;
    return -1;
  };
  const q = at('?');
  if (q > 0) {
    const c = m.exprEnd(q + 1) + 1;
    return [...keysAt(m, q + 1, c - 1, depth + 1), ...keysAt(m, c + 1, b, depth + 1)];
  }
  if (a === b && ['str', 'num'].includes(tokens[a].t)) return [tokens[a].v];
  if (is(tokens[a], '`{') && match.get(a) === b) {
    const texts = [];
    for (let i = a + 1; i < b; i++) if (tokens[i].t === 'chunk' && parent[i] === a) texts.push(tokens[i].v);
    return [texts.length === 1 ? texts[0] : patternFrom(texts)];
  }
  // 'module_' + size: what is written out, with anything between
  if (tokens[a].t === 'str' && is(tokens[a + 1], '+')) return [patternFrom([tokens[a].v, ''])];
  if (tokens[b].t === 'str' && is(tokens[b - 1], '+')) return [patternFrom(['', tokens[b].v])];
  if (a !== b || !isName(tokens[a])) return any;
  const k = m.bindingAt(a);
  if (!k || usesOf(m, k).some((i) => isAssignment(tokens[i + 1]) || is(tokens[i + 1], '++', '--'))) return any;
  if (k.init) return keysAt(m, k.init[0], k.init[1], depth + 1);
  const list = k.each ? k.each[0] : listGiven(m, k);
  if (list == null || !is(tokens[list], '[') || (k.each && match.get(list) !== k.each[1])) return any;
  return m.entries(list).flatMap(([x, y]) => keysAt(m, x, y, depth + 1));
}
const patternFrom = (texts) =>
  new RegExp(`^${texts.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^]*')}$`);

// The list whose entries a function's first name takes one by one: ['w', 'd'].map((k) => ...)
function listGiven(m, b) {
  const { tokens, match } = m;
  if (!b.param || b.param[1] !== 0) return null;
  const o = b.param[0].start - 1;
  const called = is(tokens[o], '(') && isWord(tokens[o - 1], ...EACH) && is(tokens[o - 2], '.');
  return called && is(tokens[o - 3], ']') ? match.get(o - 3) : null;
}

/** The values are the whole of an expression: what is it written as part of? */
function whole(kit, m, from, to, steps) {
  const { tokens, parent, match } = m,
    p = from - 1,
    prev = tokens[p],
    o = parent[from],
    holder = tokens[o];
  if (!prev || m.breaks(from) || is(prev, ';', '}', ')', '${') || isWord(prev, 'else', 'do', 'case')) return undefined;
  if (is(prev, '=>') || isWord(prev, 'return')) return outOf(kit, m, from, steps);
  if (is(prev, '...')) return is(holder, '{') ? spread(kit, m, from, o, steps) : lost(kit, m, from);
  if (is(prev, ':')) return keyed(kit, m, p, o, steps);
  if (isAssignment(prev)) return assigned(kit, m, p, to, steps);
  if (is(prev, '{')) return undefined; // (a statement that does nothing with it)
  if (!is(prev, '(', ',') || !is(holder, '(')) return lost(kit, m, from);
  if (endsValue(tokens[o - 1]) || is(tokens[o - 1], '?.')) return argument(kit, m, from, o, steps);
  if (isWord(tokens[o - 1], 'if', 'while', 'switch')) return undefined;
  if (!is(prev, '(') || match.get(o) !== to + 1 || isKeyword(tokens[o - 1])) {
    // (typeof (v), return (v) and await (v): brackets round it, after a word)
    const round =
      is(prev, '(') && match.get(o) === to + 1 && isWord(tokens[o - 1], 'return', 'await', 'typeof', 'case');
    if (!round) return lost(kit, m, from);
  }
  return follow(kit, m, o, match.get(o), steps);
}

/** `{ ...v }`: a copy, which has all of it but what the object gives itself further on. */
function spread(kit, m, from, o, steps) {
  const { tokens } = m;
  const own = m.entries(o).some(([a]) => a > from && !is(tokens[a], '...', '[') && tokens[a].v === steps[0]);
  if (!own) follow(kit, m, o, m.match.get(o), steps);
}

/** `{ pip: v }`: one step further from it, under the key. */
function keyed(kit, m, colon, o, steps) {
  const { tokens } = m;
  if (!m.isKeyColon(colon)) return lost(kit, m, colon);
  if (!is(tokens[colon - 1], ']')) return follow(kit, m, o, m.match.get(o), [tokens[colon - 1].v, ...steps]);
  const [key, ...more] = keysAt(m, m.match.get(colon - 1) + 1, colon - 2);
  if (more.length || typeof key !== 'string') return lost(kit, m, colon);
  return follow(kit, m, o, m.match.get(o), [key, ...steps]);
}

/** `p = v`, `const { h } = v`, `a.b = v`; and what the giving is itself part of. */
function assigned(kit, m, eq, to, steps) {
  const { tokens } = m;
  if (!is(tokens[eq], '=', '||=', '&&=', '??=')) return undefined;
  const start = is(tokens[eq - 1], '}', ']') ? m.match.get(eq - 1) : eq - 1;
  if (is(tokens[start], '[') && endsValue(tokens[start - 1])) return lost(kit, m, eq); // (a[k] = v)
  intoTarget(kit, m, start, steps);
  // (as in `return p = v`, and `box(p = v)`, where p is not itself declared there, as a function's own names are)
  const before = tokens[start - 1],
    handed = is(before, '(', ',') && is(tokens[m.parent[start]], '(') && !m.declared.has(start);
  if (handed || is(before, '=', '=>', '?', ':', '||', '??', '&&') || isWord(before, 'return'))
    whole(kit, m, m.exprStart(start), to, steps);
  return undefined;
}

/** `box(v, 3)`: into the function called, where it is one of the project's. */
function argument(kit, m, from, o, steps) {
  const { tokens, match } = m,
    args = m.entries(o),
    n = args.findIndex(([a]) => a === from);
  const c = is(tokens[o - 1], '?.') ? o - 2 : o - 1,
    field = is(tokens[c - 1], '.', '?.');
  if (n < 0 || args.slice(0, n).some(([a]) => is(tokens[a], '...')) || !isName(tokens[c])) return lost(kit, m, from);
  const holder = field && isName(tokens[c - 2]) && !is(tokens[c - 3], '.', '?.') ? tokens[c - 2].v : null,
    held = holder && m.bindingAt(c - 2);
  if (field) {
    if (holder === 'console' && !held) return undefined; // (printed, and nothing is made of it)
    if (holder === 'Object' && !held && ['assign', 'freeze'].includes(tokens[c].v)) {
      // (a copy, as { ...v } is, or the same: it goes into the first, and is what the call gives)
      const [a, b] = args[0];
      if (n > 0 && a === b && isName(tokens[a])) intoTarget(kit, m, a, steps);
      return follow(kit, m, c - 2, match.get(o), steps);
    }
    const whose = held?.from_ && held.from_.name === null ? kit.importOf(m, held.from_.spec) : null,
      f = whose && exportedFn(kit, whose, tokens[c].v);
    return f ? intoFunction(kit, f.m, f.fn, n, steps) : lost(kit, m, from);
  }
  const b = m.bindingAt(c),
    f = b && fnOf(kit, m, b);
  if (!f || isWord(tokens[c - 1], 'new')) return lost(kit, m, from);
  return intoFunction(kit, f.m, f.fn, n, steps);
}
