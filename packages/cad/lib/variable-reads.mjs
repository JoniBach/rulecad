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
//
// Three rare things are not seen. Code kept in a text (eval) is not read. Where an object has an h of its own and the
// values are put over it by a second object (`{ ...base, ...v }`), base's functions are taken to read base's own h. And
// a function an object gets from another (`{ ...v, ...methods }`) is not followed where it hands on the whole of `this`.
import path from '#path';
import { pathToFileURL, fileURLToPath } from '#url';
import { readOwnText } from './host.mjs';
import { realOf, importsIn } from './design-reads.mjs';
import {
  moduleOf,
  patternOf,
  is,
  isWord,
  isName,
  isKeyword,
  isAssignment,
  endsValue,
  opensObject,
} from './code-tokens.mjs';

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
    for (const m of kit.everyModule()) looseThis(kit, m, steps);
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
  if (x?.fn) return x.fn.binding && isChanged(m, x.fn.binding) ? null : { m, fn: x.fn };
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
  if (isChanged(m, b)) return null;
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
    const used = m.bindingAt(i);
    if (used && isSame(used, b)) out.push(i);
  }
  return out;
}
// Whether two declarations are of one name (var p = 1; var p = 2)
const isSame = (a, b) => a.name === b.name && a.from === b.from && a.to === b.to;

/** Whether a name may stand for something else than it is declared with: it is declared twice, or given a value. */
function isChanged(m, b) {
  const { tokens } = m;
  if (m.bindings.some((x) => x !== b && isSame(x, b))) return true;
  return usesOf(m, b).some(
    (i) =>
      isAssignment(tokens[i + 1]) || is(tokens[i + 1], '++', '--') || is(tokens[i - 1], '++', '--') || isGiven(m, i),
  );
}
// Whether what starts at a word is given a value by a pattern, or by a for that declares nothing:
// [k] = ['h'], ({ a: k } = all), for (k of ['h'])
function isGiven(m, i) {
  const { tokens, match, parent } = m,
    end = match.get(i) ?? i,
    o = parent[i];
  if (isWord(tokens[end + 1], 'of', 'in') && is(tokens[i - 1], '(') && isWord(tokens[i - 2], 'for', 'await'))
    return true;
  if (!is(tokens[o], '{', '[') || !patternOf(m, o).some((e) => e.target === i)) return false;
  if (is(tokens[o], '[') && endsValue(tokens[o - 1]) && !m.breaks(o)) return false; // (a[k] = 1 gives k nothing)
  return is(tokens[match.get(o) + 1], '=') || isGiven(m, o);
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
  // (one with no name, given to another function, say; or a generator, whose values come by next())
  if (!fn?.binding || fn.generator) return lost(kit, m, i);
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

/** The first word of the function whose `this` a word has, and the bracket that function is written in; null: none. */
function thisAt(m, i) {
  const fn = m.fns
    .filter((f) => !f.arrow && f.start <= i && i <= f.end)
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
  const inClass = [...m.classes].some((o) => o < i && i < m.match.get(o) && (!fn || o > fn.start));
  return fn && !inClass ? { fn, o: m.parent[fn.start] } : null;
}
const isThis = (m, i) => isWord(m.tokens[i], 'this');

/** The values are in an object written out: its own functions read them as `this.h`. */
function intoThis(kit, m, o, steps) {
  if (again(kit, m, 'this', o, steps)) return;
  for (let i = o + 1; i < m.match.get(o); i++) if (isThis(m, i) && thisAt(m, i)?.o === o) follow(kit, m, i, i, steps);
}

/**
 * A `this.h` in a function that may be made the values' own, though not where they are followed: one declared by
 * itself and put in later (`p.tall = function () { return this.h }`), or one of an object that has no h of its own and
 * so gets it from another (`{ ...v, ...methods }`). Each is `lost`. A class's functions read what `new` was given.
 */
function looseThis(kit, m, steps) {
  const { tokens } = m,
    last = steps.at(-1);
  const loose = { ...kit, seen: new Set(), note: (file, line, isLost) => isLost || kit.note(file, line, true) };
  for (let i = 0; i <= m.last; i++) {
    const at = isThis(m, i) ? thisAt(m, i) : null;
    if (!at || m.classes.has(at.o)) continue;
    const inObject = is(tokens[at.o], '{') && opensObject(tokens, at.o);
    if (inObject && m.entries(at.o).some(([a]) => tokens[a].v === last)) continue;
    // (an object made by `new` of a function: this.h = 5)
    const makes = (j) => isThis(m, j) && tokens[j + 2]?.v === last && is(tokens[j + 3], '=');
    if (!inObject && tokens.some((_, j) => at.fn.start < j && j < at.fn.end && makes(j))) continue;
    for (let end = i; ; end += 2) {
      for (const n of steps.keys()) follow(loose, m, i, end, steps.slice(n));
      if (!is(tokens[end + 1], '.', '?.') || !isName(tokens[end + 2])) break;
    }
  }
}

/** The value written from one word to another holds the variable, `steps` further in: what is done with it? */
function follow(kit, m, from, to, steps) {
  const { tokens } = m,
    next = tokens[to + 1],
    prev = tokens[from - 1];
  if (is(tokens[from], '{') && m.match.get(from) === to) intoThis(kit, m, from, steps);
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
  if (from === to && is(tokens[o], '{') && is(prev, '{', ',') && is(next, '}', ',') && opensObject(tokens, o))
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

// What every object has that gives it back, or looks a key up in it
const OF_ALL = ['hasOwnProperty', 'propertyIsEnumerable', 'valueOf'];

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
    if (OF_ALL.includes(keys[0])) return lost(kit, m, end);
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
  if (['||', '??', '&&', ','].some((v) => at(v) > 0)) return any;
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
  if (!k || isChanged(m, k)) return any;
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
  if (!b.param || b.param[1] !== 0 || b.param[0].binding) return null; // (one with a name may be called again)
  const o = b.param[0].start - 1;
  const called = is(tokens[o], '(') && isWord(tokens[o - 1], ...EACH) && is(tokens[o - 2], '.');
  if (!called || !is(tokens[o - 3], ']')) return null;
  const list = match.get(o - 3);
  return endsValue(tokens[list - 1]) && !m.breaks(list) ? null : list; // (rows[1].map: an entry of a list, not a list)
}

/** The values are the whole of an expression: what is it written as part of? */
function whole(kit, m, from, to, steps) {
  const { tokens, parent, match } = m,
    p = from - 1,
    prev = tokens[p],
    o = parent[from],
    holder = tokens[o];
  if (!prev || m.breaks(from) || is(prev, ';', '}', ')') || isWord(prev, 'else', 'do', 'case')) return undefined;
  // (put in a text, nothing is read; put in one that a function is given (draw`${v}`), it may be)
  if (is(prev, '${')) return endsValue(tokens[parent[p] - 1]) ? lost(kit, m, from) : undefined;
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
  if (tokens[colon - 1].v === '__proto__') return lost(kit, m, colon); // (what the object has not, it reads from there)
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
    param = m.fns.some((f) => f.params.some(([a]) => a === start)),
    handed = is(before, '(', ',') && is(tokens[m.parent[start]], '(') && !param;
  if (handed || is(before, '=', '=>', '?', ':', '||', '??', '&&') || isWord(before, 'return'))
    whole(kit, m, m.exprStart(start), to, steps);
  return undefined;
}

/** Whether a name stands for an object written out where it is declared, so that each name it has is one followed. */
function isOwnObject(m, i) {
  const b = m.bindingAt(i),
    [a, end] = b?.init ?? [];
  return !!b?.init && is(m.tokens[a], '{') && m.match.get(a) === end && !isChanged(m, b);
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
      if (n > 0 && a === b && isName(tokens[a]) && isOwnObject(m, a)) intoTarget(kit, m, a, steps);
      else if (n > 0 && !(is(tokens[a], '{') && match.get(a) === b)) lost(kit, m, a); // (another name may have it)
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
