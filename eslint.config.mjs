// The lint rules for rulecad's own code (`npm run lint`, run in CI after the format check). A small set: names declared
// and never used, empty blocks (an empty catch hides a failure: say in a comment why it is safe to ignore), an object
// with the same key twice (the first value is silently lost), a name that hides one from an outer scope, and a cap on
// how many paths a function can take (complexity 30), so new functions stay small enough to read and test. In cad's
// lib, a copy of one of its shared helpers (lib/helpers.mjs: mm, top, isNamed, the vector sums) fails too. In fea,
// flexures and topopt, a refusal thrown as a plain Error, without refuse's code, fails.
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

// cad's shared helpers (packages/cad/lib/helpers.mjs), as the lint finds a copy of one: a function declared, or a
// name given a function, with one of their names
const ANYWHERE = '/^(mm|mm2|isNamed|top|dot)$/',
  TOP_LEVEL = '/^(sub|add|scale|cross|unit|norm)$/',
  FN = '[init.type=/^(ArrowFunctionExpression|FunctionExpression)$/]',
  copy = (name) => `cad's lib takes ${name} from lib/helpers.mjs: import it from there rather than writing a copy`;
const SHARED_HELPERS = [
  { selector: `FunctionDeclaration[id.name=${ANYWHERE}]`, message: copy('it') },
  { selector: `VariableDeclarator[id.name=${ANYWHERE}]${FN}`, message: copy('it') },
  { selector: `Program > FunctionDeclaration[id.name=${TOP_LEVEL}]`, message: copy('the vector sums') },
  {
    selector: `Program > VariableDeclaration > VariableDeclarator[id.name=${TOP_LEVEL}]${FN}`,
    message: copy('the vector sums'),
  },
  {
    selector: `Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[id.name=${TOP_LEVEL}]${FN}`,
    message: copy('the vector sums'),
  },
  {
    selector: `Program > ExportNamedDeclaration > FunctionDeclaration[id.name=${TOP_LEVEL}]`,
    message: copy('the vector sums'),
  },
];

// A refusal thrown as a plain Error, with no code for a program to read: `throw new Error(..)`, `throw Error(..)`, and
// the same of TypeError and RangeError
const UNCODED = '[callee.name=/^(Error|TypeError|RangeError)$/]',
  uncoded =
    "throw through refuse(code, text, { field, got }) from '@rulecad/fea', so the refusal carries a code, the field " +
    'at fault and what it got, not a plain Error';
const UNCODED_THROWS = [
  { selector: `ThrowStatement > NewExpression${UNCODED}`, message: uncoded },
  { selector: `ThrowStatement > CallExpression${UNCODED}`, message: uncoded },
];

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
    // @rulecad/fixings, and fea's two largest modules, keep every line within the formatter's 120 columns (comments,
    // texts and patterns too, which the formatter leaves as they are): a long finding is written in pieces joined by +. A test's title stays on one
    // line, as the formatter would otherwise move the whole test in.
    files: ['packages/fixings/**/*.mjs', 'packages/fea/fea.mjs', 'packages/fea/layout.mjs'],
    rules: { 'max-len': ['error', { code: 120, ignorePattern: '^\\s*(test|describe|it)\\(' }] },
  },
  {
    // cad's small shared helpers are written once, in packages/cad/lib/helpers.mjs (issue #469): copies in single files
    // had drifted apart. A function of one of their names anywhere else in cad's lib fails: mm, mm2, isNamed, top and
    // dot in any scope, and the vector sums at a module's top level (inside a function, add, scale or cross name
    // other things: a list's adder, a bar's scale, a 2D turn). A plain value of the name (const top = path.resolve(..))
    // is not a copy and passes.
    files: ['packages/cad/lib/**/*.mjs'],
    ignores: ['packages/cad/lib/helpers.mjs'],
    rules: { 'no-restricted-syntax': ['error', ...SHARED_HELPERS] },
  },
  {
    // In @rulecad/fea, @rulecad/flexures and @rulecad/topopt every refusal goes through fea's one helper, refuse(code,
    // text, { field, got }), so a program can tell what was refused and why without matching the words (issue #481):
    // a plain `throw new Error(..)` in their shipped modules fails. Their tests, and the cases and suite only the tests
    // read, may throw as they like; refuse.mjs itself makes the error. flexures' seal.mjs is @rulecad/shapes' own, kept
    // line for line (shapes does not depend on fea), and refuses only a solid the package built itself.
    files: ['packages/fea/**/*.mjs', 'packages/flexures/**/*.mjs', 'packages/topopt/**/*.mjs'],
    ignores: [
      'packages/*/test.mjs',
      'packages/*/test/**',
      'packages/fea/backend-suite.mjs',
      'packages/fea/*-cases.mjs',
      'packages/fea/refuse.mjs',
      'packages/flexures/seal.mjs',
    ],
    rules: { 'no-restricted-syntax': ['error', ...UNCODED_THROWS] },
  },
];
