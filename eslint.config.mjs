// The lint rules for rulecad's own code (`npm run lint`, run in CI after the format check). A small set: names declared
// and never used, empty blocks (an empty catch hides a failure: say in a comment why it is safe to ignore), an object
// with the same key twice (the first value is silently lost), a name that hides one from an outer scope, and a cap on
// how many paths a function can take (complexity 30), so new functions stay small enough to read and test.
//
// Code that broke these rules before they came in is listed, per file and rule, in eslint-suppressions.json, so only
// new code is held to them. The list holds only shadowed names and complexity: the unused names, empty blocks and
// repeated keys were all put right (#489), and test/lint-clean.test.mjs fails if one is listed again. When you fix one
// of those, `npm run lint` says so: run `npm run lint -- --prune-suppressions` to take it off the list. Never add to
// that list by hand.
//
// The files linted are the ones the formatter lays out (.mjs and .js under packages, test, scripts and docs), less
// what .prettierignore leaves out: the designs copied into workspaces, the examples and made files.
import { readFileSync } from 'node:fs';

/**
 * The patterns in .prettierignore, as ESLint's ignore patterns (a gitignore-style line: `dir/` is that folder at any
 * depth when it has no other slash, and at the root when it has one; a line starting `!` brings a file back).
 * @param {string} [text] the lines, by default those of .prettierignore beside this file
 * @returns {string[]}
 */
export function prettierIgnores(text = readFileSync(new URL('./.prettierignore', import.meta.url), 'utf8')) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((whole) => {
      const back = whole.startsWith('!'),
        line = back ? whole.slice(1) : whole;
      const folder = line.endsWith('/');
      const path = folder ? line.slice(0, -1) : line;
      const anchored = path.includes('/') ? path.replace(/^\//, '') : `**/${path}`;
      return `${back ? '!' : ''}${folder ? `${anchored}/**` : anchored}`;
    });
}

export default [
  { ignores: prettierIgnores() },
  {
    files: ['**/*.mjs', '**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      // `const { drop, ...rest } = o` is the plain way to leave a key out, so `drop` counts as used there
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      'no-empty': 'error',
      'no-dupe-keys': 'error',
      'no-shadow': 'error',
      complexity: ['error', 30],
    },
  },
  {
    // @rulecad/fixings keeps every line within the formatter's 120 columns (comments, texts and patterns too, which
    // the formatter leaves as they are): a long finding is written in pieces joined by +. A test's title stays on one
    // line, as the formatter would otherwise move the whole test in.
    files: ['packages/fixings/**/*.mjs'],
    rules: { 'max-len': ['error', { code: 120, ignorePattern: '^\\s*(test|describe|it)\\(' }] },
  },
];
