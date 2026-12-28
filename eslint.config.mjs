// The lint rules for rulecad's own code (`npm run lint`, run in CI after the format check). A small set: names declared
// and never used, empty blocks (an empty catch hides a failure: say in a comment why it is safe to ignore), an object
// with the same key twice (the first value is silently lost), a name that hides one from an outer scope, and a cap on
// how many paths a function can take (complexity 30), so new functions stay small enough to read and test. In cad's
// lib, a copy of one of its shared helpers (lib/helpers.mjs: mm, top, isNamed, the vector sums) fails too. In every
// library, a refusal thrown as a plain Error, with no code for a program to read, fails. And a name used that nothing
// defines fails (no-undef, issue #875): a removed import left seven names undefined in one module, and only the tests
// caught it, so code no test reaches would have shipped broken. The names a program is given without defining them
// are listed below, for the pages and workers a browser runs and for everything else, which Node runs.
//
// Code that broke these rules before they came in is listed, per file and rule, in eslint-suppressions.json, so only
// new code is held to them. The list holds only shadowed names, complexity, and the plain throws of the libraries that
// have still to move onto a code (#1002): the unused names, empty blocks and repeated keys were all put right (#489),
// and test/lint-clean.test.mjs fails if one is listed again. When you fix one of those, `npm run lint` says so: run `npm run lint -- --prune-suppressions` to take it off the list. Never add to
// that list by hand.
//
// The files linted are the ones the formatter lays out (.mjs and .js under packages, test, scripts and docs), less
// what .prettierignore leaves out: the designs copied into workspaces and made files. The examples (examples/) are
// read too, though the formatter leaves them in the designs' own style: for an unused name and an empty block only
// (issue #658). Makers copy the examples, and a name worked out and never used there may be a step that was lost.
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
// the same of TypeError and RangeError. The message names the helper of the package it is in.
const UNCODED = '[callee.name=/^(Error|TypeError|RangeError)$/]';
const uncodedThrows = (helper) => {
  const message =
    `throw through ${helper}, so the refusal carries a code, the field at fault and what it got, ` +
    'not a plain Error';
  return [
    { selector: `ThrowStatement > NewExpression${UNCODED}`, message },
    { selector: `ThrowStatement > CallExpression${UNCODED}`, message },
  ];
};

// How each library refuses, by its folder: the helper it throws through. fea's is the first, and most take it; a library
// that does not depend on fea takes a nearer one or keeps its own, all of one shape (test/refusal-shape.test.mjs)
const REFUSE = 'refuse(code, text, { field, got })',
  REFUSES = {
    [`${REFUSE} from '@rulecad/fea'`]: ['fea', 'flexures', 'topopt', 'frames', 'gears', 'smooth', 'pcb'],
    [`${REFUSE} in util.mjs (refused in rule-sets.mjs)`]: ['fixings'],
    [`${REFUSE} from '@rulecad/fixings/internal'`]: ['motors'],
    [`${REFUSE} from '@rulecad/variables'`]: ['shapes'],
    [`${REFUSE} in variables.mjs`]: ['variables'],
    [`${REFUSE} in fit.mjs`]: ['fit'],
    [`${REFUSE} in versions.mjs`]: ['versions'],
    [`${REFUSE} in keyboard-layout.mjs`]: ['keyboard-layout'],
    [`${REFUSE} in refuse.mjs`]: ['model-link'],
    'refusal(code, text) in kinematics.mjs': ['robots'],
    // (printcheck has none yet: it gets one when it is next changed)
    'a refuse of its own (Object.assign(new Error(text), { code, field, got }), as fit.mjs has)': ['printcheck'],
  };

// The examples' designs and scripts, and what cad makes in an example's workspace when it is run there (each
// workspace's .gitignore leaves the same folders out; .cache is in .prettierignore already)
export const EXAMPLES = ['examples/**/*.mjs', 'examples/**/*.js'];
const EXAMPLES_MADE = ['examples/**/.preview/**', 'examples/**/exports/**', 'examples/**/.versions/**'];

// The names code may use without defining them, beyond the language's own (Map, Promise, globalThis: ESLint knows
// those from ecmaVersion). They are written out here, only the ones the code uses, rather than taken whole from a
// package: a browser gives every page many more, everyday words among them (name, event, status, length, top), and
// allowing them all would pass the very slip this rule is for. A new one is added here, with the code that first
// needs it, in the list for where that code runs.
/** In Node (22.13 and later, the lowest the kit runs on) and in browsers alike. */
const SHARED_GLOBALS = [
  'AbortController',
  'Blob',
  'CompressionStream',
  'DecompressionStream',
  'MessageChannel',
  'ReadableStream',
  'Response',
  'TextDecoder',
  'TextEncoder',
  'URL',
  'URLSearchParams',
  'WebAssembly',
  'WebSocket',
  'atob',
  'btoa',
  'clearInterval',
  'clearTimeout',
  'console',
  'fetch',
  'performance',
  'setInterval',
  'setTimeout',
  'structuredClone',
];
/** In Node only. */
const NODE_GLOBALS = ['Buffer', 'process', 'setImmediate'];
/** In a browser only: a page's, and a Web Worker's (onmessage, postMessage). */
const BROWSER_GLOBALS = [
  'CustomEvent',
  'DOMPoint',
  'ImageData',
  'ResizeObserver',
  'Worker',
  'addEventListener',
  'devicePixelRatio',
  'dispatchEvent',
  'document',
  'history',
  'innerHeight',
  'innerWidth',
  'localStorage',
  'location',
  'matchMedia',
  'navigator',
  'postMessage',
  'removeEventListener',
  'requestAnimationFrame',
  'window',
];
/** A worker sets this one: `onmessage = (e) => { .. }`. */
const BROWSER_SET = ['onmessage'];
const readonly = (names) => Object.fromEntries(names.map((name) => [name, 'readonly']));

/**
 * The code a browser runs, not Node: the docs site's pages and demos, the viewer's page and its workers, and the Web
 * Worker entries of printcheck, fit, fea and topopt (with the module they are all made from). It gets the browser's
 * names and not Node's; every other file gets Node's and not the browser's.
 */
export const BROWSER_FILES = [
  'docs/src/**',
  'packages/viewer/site/**',
  'packages/*/worker.mjs',
  'packages/*/worker-body.mjs',
  'packages/*/worker-protocol.mjs',
  'scripts/worker-protocol.mjs',
];

export default [
  { ignores: [...prettierIgnores().filter((line) => line !== '**/examples/**'), ...EXAMPLES_MADE] },
  {
    // The examples keep the designs' own style, and their code is part of each example's build key, so they are held
    // to the two rules whose fault is a mistake rather than a matter of style: a name declared and never used, and an
    // empty block. Nothing here lays them out, and the other rules (a shadowed name, complexity) are not asked of them.
    files: EXAMPLES,
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      'no-empty': 'error',
    },
  },
  {
    files: ['**/*.mjs', '**/*.js'],
    ignores: EXAMPLES,
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      // `const { drop, ...rest } = o` is the plain way to leave a key out, so `drop` counts as used there
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      'no-empty': 'error',
      'no-dupe-keys': 'error',
      'no-shadow': 'error',
      complexity: ['error', 30],
      // a name used that nothing defines: an import removed or never written (`typeof x` may still ask after one)
      'no-undef': 'error',
    },
  },
  {
    files: ['**/*.mjs', '**/*.js'],
    ignores: BROWSER_FILES,
    languageOptions: { globals: readonly([...SHARED_GLOBALS, ...NODE_GLOBALS]) },
  },
  {
    files: BROWSER_FILES,
    languageOptions: {
      globals: {
        ...readonly([...SHARED_GLOBALS, ...BROWSER_GLOBALS]),
        ...Object.fromEntries(BROWSER_SET.map((name) => [name, 'writable'])),
      },
    },
  },
  {
    // @rulecad/fixings, and fea's two largest modules, keep every line within the formatter's 120 columns (comments,
    // texts and patterns too, which the formatter leaves as they are): a long finding is written in pieces joined by +.
    // A test's title stays on one line, as the formatter would otherwise move the whole test in.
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
  // In every library a refusal goes through its one helper, refuse(code, text, { field, got }), so a program can tell what
  // was refused and why without matching the words (issues #481, #1002): a plain `throw new Error(..)` in a shipped
  // module fails. Their tests, and the cases and suite only the tests read, may throw as they like; a refuse.mjs itself
  // makes the error. Of the others, cad throws its CadError, the viewer is a page and create-rulecad a command.
  ...Object.entries(REFUSES).map(([helper, names]) => ({
    files: names.map((name) => `packages/${name}/**/*.mjs`),
    ignores: [
      'packages/*/test.mjs',
      'packages/*/test/**',
      'packages/*/refuse.mjs',
      'packages/fea/backend-suite.mjs',
      'packages/fea/*-cases.mjs',
      'packages/flexures/seal.mjs',
    ],
    rules: { 'no-restricted-syntax': ['error', ...uncodedThrows(helper)] },
  })),
];
