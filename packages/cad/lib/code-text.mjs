// Code as it runs, for the keys of cad's slow caches (an optimisation's densities, a fitting's finite-element results):
// a module's text without its lines that are only a comment (// ..., or a /* ... */ or /** ... */ block) and without
// blank lines. Rewording a comment, or spacing the code out, then keeps a key and the minutes of work kept under it;
// any change to the code itself moves it. A comment after code on the same line stays in: telling it apart from a
// string that holds // would take a parser, and a key that moves now and then is only slower, never wrong.
// (@rulecad/frames has its own copy for fittingCode, as it runs in a browser and does not depend on cad.)

/**
 * A module's code without the lines that are only a comment and without blank lines.
 * @param {string} text the module's text, or a function's (fn.toString())
 * @returns {string}
 */
export function codeOnly(text) {
  let inComment = false;
  return String(text)
    .split('\n')
    .filter((line) => {
      const t = line.trim();
      // (a block comment's lines, kept only where code follows its end on the same line)
      if (inComment || t.startsWith('/*')) {
        const end = t.indexOf('*/', inComment ? 0 : 2);
        inComment = end < 0;
        return !inComment && t.slice(end + 2).trim() !== '';
      }
      return t !== '' && !t.startsWith('//');
    })
    .join('\n');
}

// A top-level statement starts at the line's first column (the code is laid out by Prettier: what continues it is
// indented, but for the bracket that closes it); a declaration's names are on its first line, and a `const` that
// declares several gives each of the others at the start of a line of its own, indented two spaces
const DECLARES = /^(?:export\s+)?(?:async\s+)?(?:function\*?\s*([\w$]+)|class\s+([\w$]+)|(?:const|let|var)\s+([\w$]+))/;

/**
 * A module's top-level declarations, each by every name it declares: { name: the declaration's text }. A `const` that
 * declares several names (`const a = 1,\n  b = 2;`) is one declaration, under each of them. Comments and imports
 * declare nothing.
 * @param {string} text the module's text, laid out as Prettier lays it out
 * @returns {Map<string, string>}
 */
export function topLevel(text) {
  const out = new Map(),
    blocks = [];
  for (const line of String(text).split('\n')) {
    const starts = line !== '' && !/^[\s})\]]/.test(line);
    if (starts || !blocks.length) blocks.push([line]);
    else blocks.at(-1).push(line);
  }
  for (const lines of blocks) {
    const m = DECLARES.exec(lines[0]);
    if (!m) continue;
    const names = [m[1] ?? m[2] ?? m[3]];
    if (m[3]) for (const l of lines.slice(1)) names.push(...(/^ {2}([\w$]+)\s*=(?!=)/.exec(l)?.slice(1) ?? []));
    for (const n of names) out.set(n, lines.join('\n'));
  }
  return out;
}

/**
 * The code of some of a module's top-level declarations, by name (topLevel): each declaration once, in the module's
 * order, without its comment lines and blank lines (codeOnly). For the keys of cad's kept results that are worked out
 * by a few functions of a larger module: a change to those functions moves the key, and a change elsewhere in the
 * module (a check's wording) does not.
 * @param {string} text the module's text
 * @param {string[]} names the declarations' names
 * @param {string} [where] the module's name, for the error when a name is not declared in it
 * @returns {string}
 */
export function declarations(text, names, where = 'the module') {
  const all = topLevel(text),
    picked = new Set();
  for (const n of names) {
    if (!all.has(n)) throw new Error(`${where} has no top-level declaration called ${n}`);
    picked.add(all.get(n));
  }
  const order = [...new Set(all.values())];
  return codeOnly(order.filter((b) => picked.has(b)).join('\n'));
}
