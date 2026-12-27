// What a module of the kit imports, and all that those import in turn, read from the sources with a parser. The guard
// on the packages a sandboxed design may import (sandbox-docs.test.mjs, issue #511) walks each allowed name with it.
// This file is not a test itself.
//
// A module passes the walk when nothing it loads, itself or through another module or package of the kit:
// - imports one of Node's own modules (node:fs, fs, node:child_process, node:worker_threads, net and the rest);
// - imports as it runs, with import(). One of a name worked out as it runs (import(x)) could load anything. One of a
//   name written out (import('@rulecad/rules/m3.mjs')) loads that module and no other, so the walk follows it as it
//   follows an import statement, but says which file has it: the caller lets it through by name, or not at all;
// - imports a package from outside the kit (the caller says which of those a design may already import);
// - reaches for Node or the network by a name every module has without an import: require, process, Buffer, fetch,
//   WebSocket, EventSource, XMLHttpRequest, Worker, SharedWorker or importScripts. The sandbox's runner takes these
//   from a design before it runs, but a package the runner itself loads first could have kept one;
// - uses import.meta for anything but its url (resolve, dirname, filename), or takes it apart, keeps it or passes it on
//   (const { resolve } = import.meta), where what is asked of it can't be read here;
// - uses the global object itself any other way than by a name written out (const g = globalThis; globalThis[name]):
//   what it takes from it then can't be read here. Its other names, global, self and window, count as it does. A file
//   may give self or window to something of its own (fea does), and there the name is that thing's;
// - makes code from text as it runs (eval, Function): such code could import anything, and no walk can read it;
// - is found through a package whose exports choose a file by who asks ("import", "require", "node", "browser"): the
//   walk would then read one file and a design be handed another. The kit's packages name one file for each export
//   ("default", beside its "types"), and the walk holds them to that.
// The source is read as a syntax tree (TypeScript's parser, as scripts/codes.mjs reads the kit), so a name in a comment,
// a string or a JSDoc type is not taken for code.
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules, createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** The repository's root folder. */
export const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const PACKAGES = path.join(REPO, 'packages');

/**
 * The kit's packages: each one's name, with its folder and its package.json.
 * @returns {Record<string, { dir: string, json: any }>}
 */
export function kitPackages() {
  const out = {};
  for (const d of fs.readdirSync(PACKAGES).sort()) {
    const file = path.join(PACKAGES, d, 'package.json');
    if (!fs.existsSync(file)) continue;
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    out[json.name] = { dir: path.join(PACKAGES, d), json };
  }
  return out;
}

/**
 * What a package offers to be imported by name, from its exports: each name ('@rulecad/fea', '@rulecad/fea/frame')
 * with the file it leads to, and `pattern` for an export that names files by a pattern ("./*"), which has no list.
 * `chosen` is true for an export that chooses its file by who asks (any condition but "types" and "default", or a
 * "default" that is not one file's name): it has no one file to read, so `file` is null. null for a package with no
 * exports at all: any file of it could be named.
 * @param {{ dir: string, json: any }} pkg
 * @returns {{ name: string, entry: string, file: string | null, pattern: boolean, chosen: boolean }[] | null}
 */
export function exported({ dir, json }) {
  const e = json.exports;
  if (e == null) return null;
  const map = typeof e === 'string' || !Object.keys(e).some((k) => k.startsWith('.')) ? { '.': e } : e;
  return Object.entries(map).map(([entry, to]) => {
    const plain =
        typeof to === 'string' ||
        (!!to &&
          typeof to === 'object' &&
          typeof to.default === 'string' &&
          Object.keys(to).every((k) => k === 'types' || k === 'default')),
      target = typeof to === 'string' ? to : to?.default,
      pattern = entry.includes('*');
    return {
      name: entry === '.' ? json.name : `${json.name}/${entry.slice(2)}`,
      entry,
      file: pattern || !plain ? null : path.join(dir, target),
      pattern,
      chosen: !plain,
    };
  });
}

const isNodes = (spec) => spec.startsWith('node:') || builtinModules.includes(spec);
// The package a bare name belongs to: '@rulecad/fea/frame' -> '@rulecad/fea', 'earcut/src' -> 'earcut'
const packageOf = (spec) =>
  spec
    .split('/')
    .slice(0, spec.startsWith('@') ? 2 : 1)
    .join('/');

/** The names that reach for Node or the network with no import, or make code from text (the top of this file). */
export const REACHES = Object.freeze([
  'require',
  'process',
  'Buffer',
  'fetch',
  'WebSocket',
  'EventSource',
  'XMLHttpRequest',
  'Worker',
  'SharedWorker',
  'importScripts',
  'eval',
  'Function',
]);
const GLOBALS = ['globalThis', 'self', 'window', 'global'];
// (those of them a file may give to something of its own)
const OWN = ['self', 'window'];

// Where a file gives a name of OWN to something of its own: the name, with the piece of the source it stands for that
// in. The nearest block, loop, function or catch round it is taken, and never more (a var reaches further than that:
// a use out there is then taken for the global object, which refuses it rather than lets it by).
function ownNames(tree) {
  const own = [];
  const scoped = (n) => {
    while (!(
      ts.isSourceFile(n) ||
      ts.isBlock(n) ||
      ts.isFunctionLike(n) ||
      ts.isCatchClause(n) ||
      ts.isCaseBlock(n) ||
      ts.isForStatement(n) ||
      ts.isForInStatement(n) ||
      ts.isForOfStatement(n)
    ))
      n = n.parent;
    return n;
  };
  const visit = (n) => {
    const name = /** @type {any} */ (n).name;
    if (
      name &&
      ts.isIdentifier(name) &&
      OWN.includes(name.text) &&
      (ts.isVariableDeclaration(n) ||
        ts.isBindingElement(n) ||
        ts.isParameter(n) ||
        ts.isFunctionDeclaration(n) ||
        ts.isClassDeclaration(n) ||
        ts.isImportClause(n) ||
        ts.isImportSpecifier(n) ||
        ts.isNamespaceImport(n))
    )
      own.push({ name: name.text, within: scoped(n.parent) });
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return own;
}

/**
 * What one module's source imports and reaches for.
 * @param {string} source the module's text
 * @param {string} [file] its name, for the parser
 * @returns {{ imports: string[], later: string[], computed: string[], reaches: string[] }} imports: every name it
 *   imports, by a statement or by import() of a name written out; later: those among them it imports by import();
 *   computed: each import() of anything else, as written; reaches: the names of REACHES it uses, import.meta.resolve
 *   and the like, 'import.meta' where it uses that other than by a name written out, and 'globalThis' where it uses
 *   the global object so, by any of its names
 */
export function scan(source, file = 'module.mjs') {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const imports = [],
    later = [],
    computed = [],
    reaches = new Set();
  // (an expression without the brackets round it: (globalThis).Worker, as a JSDoc cast writes it)
  const bare = (e) => {
    while (ts.isParenthesizedExpression(e)) e = e.expression;
    return e;
  };
  // (a name used as a name: not the x of a.x or of { x: 1 }, which is some object's own field, unless that object is
  // the global one, globalThis.fetch)
  const used = (n) => {
    const p = n.parent;
    if (ts.isPropertyAccessExpression(p) && p.name === n) {
      const of = bare(p.expression);
      return ts.isIdentifier(of) && GLOBALS.includes(of.text);
    }
    if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p)) && p.name === n)
      return false;
    if (ts.isBindingElement(p) && p.propertyName === n) return false;
    return true;
  };
  // (globalThis.x and globalThis['x'] name what they take, which is looked for below; anything else hides it)
  const hides = (n) => {
    let e = n;
    while (ts.isParenthesizedExpression(e.parent)) e = e.parent;
    const p = e.parent;
    if (ts.isPropertyAccessExpression(p) && p.expression === e) return false;
    return !(ts.isElementAccessExpression(p) && p.expression === e && ts.isStringLiteralLike(p.argumentExpression));
  };
  // (what is asked of import.meta, by a name written out: null where it is used any other way)
  const asked = (n) => {
    let e = n;
    while (ts.isParenthesizedExpression(e.parent)) e = e.parent;
    const p = e.parent;
    if (ts.isPropertyAccessExpression(p)) return p.name.text;
    if (ts.isElementAccessExpression(p) && p.expression === e && ts.isStringLiteralLike(p.argumentExpression))
      return p.argumentExpression.text;
    return null;
  };
  // (self or window where the file has given the name to something of its own)
  const own = ownNames(tree);
  const itsOwn = (n) =>
    own.some(({ name, within }) => {
      if (name !== n.text) return false;
      for (let at = n; at; at = at.parent) if (at === within) return true;
      return false;
    });
  const visit = (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier)
      imports.push(/** @type {any} */ (n.moduleSpecifier).text);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [name] = n.arguments;
      if (name && (ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name))) {
        imports.push(name.text);
        later.push(name.text);
      } else computed.push(n.getText().replace(/\s+/g, ' ').slice(0, 80));
    } else if (ts.isIdentifier(n) && REACHES.includes(n.text) && used(n)) reaches.add(n.text);
    else if (ts.isIdentifier(n) && GLOBALS.includes(n.text) && used(n) && hides(n) && !itsOwn(n))
      reaches.add('globalThis');
    else if (
      ts.isElementAccessExpression(n) &&
      ts.isIdentifier(bare(n.expression)) &&
      GLOBALS.includes(/** @type {any} */ (bare(n.expression)).text) &&
      ts.isStringLiteralLike(n.argumentExpression) &&
      REACHES.includes(n.argumentExpression.text)
    )
      reaches.add(n.argumentExpression.text);
    else if (ts.isMetaProperty(n) && n.keywordToken === ts.SyntaxKind.ImportKeyword) {
      const name = asked(n);
      if (name !== 'url') reaches.add(name ? `import.meta.${name}` : 'import.meta');
    }
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return { imports, later, computed, reaches: [...reaches].sort() };
}

// Whether the export a name of a kit package leads through chooses its file by who asks (exported's `chosen`): for a
// name no export gives, or a pattern's, whether any export of the package does
const chosenBy = (pkg, spec) => {
  const offered = exported(pkg) ?? [],
    entry = offered.find((e) => e.name === spec);
  return entry && !entry.pattern ? entry.chosen : offered.some((e) => e.chosen);
};
const scanned = new Map();
const scanFile = (file) => {
  if (!scanned.has(file)) scanned.set(file, scan(fs.readFileSync(file, 'utf8'), file));
  return scanned.get(file);
};
// Where a name leads from a file, as Node finds it there (through the package's exports), found once
const found = new Map();
const leads = (file, spec) => {
  const key = `${file}\0${spec}`;
  if (!found.has(key)) found.set(key, fs.realpathSync(createRequire(file).resolve(spec)));
  return found.get(key);
};
const rel = (file) => path.relative(REPO, file).split(path.sep).join('/');

/**
 * Everything a module loads, and what in it a design may not be handed.
 * @param {string} file the module's file
 * @param {{ kit?: Record<string, { dir: string, json: any }> }} [o] kit: the kit's packages (kitPackages())
 * @returns {{ files: string[], node: string[], computed: string[], later: Record<string, string[]>,
 *   outside: Record<string, string[]>, reaches: Record<string, string[]>, lost: string[] }} files: every file of the kit it loads, from the
 *   repository's root; node: each import of one of Node's modules ('packages/fea/threads.mjs imports node:os');
 *   computed: each import() of a name worked out as it runs; later: each file that imports by import() of a name
 *   written out, with those names (each is followed); outside: each package from outside the kit, with the
 *   files that import it; reaches: each file that reaches for Node or the network with no import, with the names it
 *   uses; lost: an import the walk could not follow (a name its package does not export, a file that is not there)
 */
export function walk(file, { kit = kitPackages() } = {}) {
  const files = new Set(),
    node = [],
    computed = [],
    later = {},
    outside = {},
    reaches = {},
    lost = [],
    todo = [file];
  while (todo.length) {
    const f = todo.pop();
    if (files.has(f)) continue;
    files.add(f);
    if (!fs.existsSync(f)) {
      lost.push(`${rel(f)} is not there`);
      continue;
    }
    if (f.endsWith('.json')) continue; // (data, with no code to run)
    const has = scanFile(f);
    for (const text of has.computed) computed.push(`${rel(f)}: ${text}`);
    if (has.later.length) later[rel(f)] = has.later;
    if (has.reaches.length) reaches[rel(f)] = has.reaches;
    for (const spec of has.imports) {
      if (isNodes(spec)) node.push(`${rel(f)} imports ${spec}`);
      else if (spec.startsWith('./') || spec.startsWith('../')) todo.push(path.resolve(path.dirname(f), spec));
      else if (spec.startsWith('#') || spec.startsWith('/') || /^[a-z][a-z+.-]*:/i.test(spec))
        // (a name the package maps itself, or a path or URL from nowhere in particular: not followed, so not passed)
        lost.push(`${rel(f)} imports ${spec}, which the walk does not follow`);
      else if (!Object.hasOwn(kit, packageOf(spec))) (outside[packageOf(spec)] ??= []).push(rel(f));
      else if (chosenBy(kit[packageOf(spec)], spec))
        lost.push(`${rel(f)} imports ${spec}, which its package exports by who asks: the walk reads one file`);
      else {
        try {
          todo.push(leads(f, spec));
        } catch (e) {
          lost.push(`${rel(f)} imports ${spec}: ${/** @type {Error} */ (e).message.split('\n')[0]}`);
        }
      }
    }
  }
  return {
    files: [...files].map(rel).sort(),
    node: node.sort(),
    computed: computed.sort(),
    later,
    outside: Object.fromEntries(
      Object.keys(outside)
        .sort()
        .map((k) => [k, [...new Set(outside[k])].sort()]),
    ),
    reaches,
    lost: lost.sort(),
  };
}
