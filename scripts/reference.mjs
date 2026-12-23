#!/usr/bin/env node
// A package's reference: every name each of its entries exports, with its signature as the type declarations give it
// (scripts/types.mjs makes those from the same JSDoc) and the first sentence of its JSDoc. The docs site renders one
// page of it per package (docs/build.mjs, at docs/<package>/reference/), and test/exports-documented.test.mjs fails for
// an export that neither its README names nor this gives a sentence for. It reads the modules themselves with the
// TypeScript compiler, as scripts/types.mjs does, so it needs no declarations made first and writes nothing.
//   node scripts/reference.mjs <package folder name> ...   prints the reference as JSON (every package with none)
//   reference(dir)        { name, entries: [{ name, file, exports: [{ name, kind, signature, summary }] }] }
//   referencePackages()   the packages that have a reference: every package whose entries are modules
//   firstSentence(text)   the first sentence of a JSDoc comment's text
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// The data (rules: JSON files only), the site (viewer) and the workspace maker (create-rulecad, a command) have no
// modules to import; every other package has a reference.
const NO_MODULES = ['rules', 'viewer', 'create-rulecad'];

/** The packages that have a reference, by folder name, sorted. @returns {string[]} */
export function referencePackages() {
  return fs
    .readdirSync(path.join(ROOT, 'packages'))
    .filter((p) => !NO_MODULES.includes(p) && fs.existsSync(path.join(ROOT, 'packages', p, 'package.json')))
    .sort();
}

/**
 * What a package offers to be imported: each name in its exports (the main entry under the package's own name) with
 * the module it points at. A pattern export ("./*") names files, not modules, and is left out.
 * @param {string} dir the package's folder name
 * @returns {{ name: string, file: string }[]} file: from the package's folder, without a leading ./
 */
export function packageEntries(dir) {
  const pj = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', dir, 'package.json'), 'utf8'));
  const target = (v) => (typeof v === 'string' ? v : v.default);
  const map =
    typeof pj.exports === 'string'
      ? { '.': pj.exports }
      : pj.exports && !Object.keys(pj.exports).some((k) => k.startsWith('.'))
        ? { '.': pj.exports }
        : (pj.exports ?? { '.': pj.main ?? 'index.js' });
  return Object.entries(map)
    .filter(([k, v]) => !k.includes('*') && /\.m?js$/.test(target(v) ?? ''))
    .map(([k, v]) => ({
      name: k === '.' ? pj.name : `${pj.name}/${k.slice(2)}`,
      file: target(v).replace(/^\.\//, ''),
    }));
}

/**
 * The first sentence of a JSDoc comment's text: up to the first full stop, question or exclamation mark followed by a
 * space or the end (a full stop inside a figure, 0.4 mm, or after e.g. does not end it), on one line.
 * @param {string} text the comment's text, without its tags
 * @returns {string} the sentence, or '' when there is none
 */
export function firstSentence(text) {
  const flat = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = flat.match(/^.*?(?<!\b(?:e\.g|i\.e|etc|vs|cf))[.?!](?=\s|$)/);
  return (m ? m[0] : flat).trim();
}

const PRINT = ts.TypeFormatFlags.NoTruncation;
const LONG = 400; // a signature longer than this is cut, with … at the cut: the declaration has it whole

// (a type from another module is printed as import("/its/path").Name: the name alone says it, and no path on this
// machine belongs on a page)
const cut = (s) => {
  const t = s.replace(/import\("[^"]*"\)\./g, '');
  return t.length > LONG ? `${t.slice(0, LONG - 1)}…` : t;
};

/**
 * The text of a JSDoc block on `export { name }`, which the compiler does not give the name (it gives it to none).
 * @param {ts.Symbol} sym @returns {string}
 */
const onExport = (sym) => {
  const host = sym.declarations?.find((d) => ts.isExportSpecifier(d))?.parent?.parent;
  return host
    ? ts
        .getJSDocCommentsAndTags(host)
        .map((d) => (ts.isJSDoc(d) ? (ts.getTextOfJSDocComment(d.comment) ?? '') : ''))
        .join(' ')
    : '';
};

/**
 * One export as the reference shows it.
 * @param {ts.TypeChecker} checker @param {ts.Symbol} sym the exported name's symbol
 * @returns {{ name: string, kind: string, signature: string, summary: string }}
 */
function describe(checker, sym) {
  const name = sym.getName(),
    real = sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
  const decl = real.valueDeclaration ?? real.declarations?.[0];
  const type = decl ? checker.getTypeOfSymbolAtLocation(real, decl) : checker.getDeclaredTypeOfSymbol(real);
  const calls = type.getCallSignatures(),
    isClass = !!(real.flags & ts.SymbolFlags.Class);
  const kind = isClass ? 'class' : calls.length ? 'function' : 'value';
  const signature = isClass
    ? `class ${name}`
    : calls.length
      ? calls.map((s) => `${name}${checker.signatureToString(s, decl, PRINT)}`).join('\n')
      : `const ${name}: ${checker.typeToString(type, decl, PRINT)}`;
  // the comment on the name where it is exported, else where it is made (a name passed on from another module)
  const docs = [
    ...[sym, real].map((s) => ts.displayPartsToString(s.getDocumentationComment(checker))),
    onExport(sym),
  ].find((t) => t.trim());
  return { name, kind, signature: cut(signature), summary: firstSentence(docs) };
}

/**
 * A package's reference.
 * @param {string} dir the package's folder name
 * @returns {{ name: string, entries: { name: string, file: string, exports: { name: string, kind: string, signature: string, summary: string }[] }[] }}
 */
export function reference(dir) {
  const folder = path.join(ROOT, 'packages', dir),
    list = packageEntries(dir),
    files = list.map((e) => path.join(folder, e.file));
  const program = ts.createProgram(files, {
    allowJs: true,
    checkJs: false,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    types: [],
  });
  const checker = program.getTypeChecker();
  const entries = list.map((e, i) => {
    const source = program.getSourceFile(files[i]),
      mod = source && checker.getSymbolAtLocation(source);
    const exports = mod
      ? checker
          .getExportsOfModule(mod)
          // values only: a @typedef is a type for editors, and nothing a program can import at run time
          .filter((s) => {
            const r = s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
            return !!(r.flags & ts.SymbolFlags.Value);
          })
          .map((s) => describe(checker, s))
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];
    return { name: e.name, file: e.file, exports };
  });
  return { name: JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8')).name, entries };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2);
  console.log(JSON.stringify((dirs.length ? dirs : referencePackages()).map(reference), null, 2));
}
