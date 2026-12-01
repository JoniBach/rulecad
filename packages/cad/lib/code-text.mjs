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
