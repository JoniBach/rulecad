// What scripts/types.mjs makes declarations for, and the guard it runs over them: an exported function whose whole
// parameter or whole return type comes out as `any` (issue #463). That is what a detached or missing JSDoc block
// gives: topopt's `discretise(p: any): any`, before. An `any` deeper inside a type (Record<string, any>, any[]) is not
// counted here: only a type that is nothing but `any`. The ones there were when the guard came in are listed in
// scripts/types-any-allowed.json; the list may only shrink: a new one fails the run, and one put right must be taken
// off the list (the run says which).
//   TYPED                            the packages, in the order their declarations are made
//   declarationModules(folder)       a package's modules its declarations are made from
//   tscArgs(tsc, modules, folder, outDir)   the compiler's arguments that make them
//   anyInDeclaration(source, file)   the exported functions in one .d.mts with `any` as a whole parameter or return
//   checkAny(found, allowed)         { ok, added, gone } against the list
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { shippedModules } from './shipped.mjs';

// The packages that get declarations, in the order they are made: a package after the packages it imports, so that
// its declarations name theirs (cad imports nearly all of them and pcb, so it is last).
export const TYPED = [
  'variables',
  'fea',
  'topopt',
  'keyboard-layout',
  'printcheck',
  'fit',
  'model-link',
  'versions',
  'shapes',
  'flexures',
  'smooth',
  'gears',
  'motors',
  'robots',
  'fixings',
  'frames',
  'pcb',
  'cad',
];

/**
 * The modules a package's declarations are made from: every module it ships by name or pattern (its main entry, what
 * that imports, and extras under their own paths such as fea's ./threads), and every module its "exports" opens (cad
 * ships its lib/ folder whole and opens a module of it per subpath). The compiler makes one for each module these
 * import too.
 * @param {string} folder the package's folder
 * @returns {string[]} module paths relative to it, with / between folders, sorted
 */
export function declarationModules(folder) {
  const { exports } = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'));
  const targets =
    typeof exports === 'string'
      ? [exports]
      : Object.values(exports ?? {}).flatMap((v) => (typeof v === 'string' ? [v] : v?.default ? [v.default] : []));
  return [
    ...new Set([
      ...shippedModules(folder),
      ...targets.filter((f) => f.endsWith('.mjs')).map((f) => f.replace(/^\.\//, '')),
    ]),
  ].sort();
}

/**
 * The declaration files in a folder and the folders in it (node_modules left out).
 * @param {string} dir @param {string} [ending] the files' ending ('.d.mts', the kit's own)
 * @returns {string[]} their paths
 */
export function declarationsIn(dir, ending = '.d.mts') {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.name === 'node_modules'
        ? []
        : e.isDirectory()
          ? declarationsIn(path.join(dir, e.name), ending)
          : e.name.endsWith(ending)
            ? [path.join(dir, e.name)]
            : [],
    );
}

/**
 * The compiler's arguments that make declarations for modules: from their JSDoc, each beside where its module sits
 * under the package's folder (lib/assembly.mjs to lib/assembly.d.mts), written under outDir.
 * @param {string} tsc the compiler's script @param {string[]} modules their paths
 * @param {string} folder the package's folder @param {string} outDir where they go (the package's folder itself)
 * @returns {string[]} the arguments for node
 */
export function tscArgs(tsc, modules, folder, outDir) {
  return [
    tsc,
    ...modules,
    '--allowJs',
    '--declaration',
    '--emitDeclarationOnly',
    '--skipLibCheck',
    '--types',
    'node',
    '--target',
    'es2022',
    '--module',
    'nodenext',
    '--rootDir',
    folder,
    '--outDir',
    outDir,
  ];
}

const isAny = (node) => node?.kind === ts.SyntaxKind.AnyKeyword;
const exported = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

/**
 * The exported functions in a declaration file whose whole parameter or whole return type is `any`, one entry each:
 * `<file>: <name>(<parameter>)` for a parameter, `<file>: <name>() returns` for the return. A parameter given as a
 * pattern ({ a, b }) is named by its place (#1, #2). Exported functions only (`export function`, and an exported
 * const whose type is a function).
 * @param {string} source the declaration file's text
 * @param {string} file how to name the file in the entries (packages/topopt/regions.d.mts)
 * @returns {string[]} the entries, in the order they come in the file
 */
export function anyInDeclaration(source, file) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, false, ts.ScriptKind.TS);
  const out = [];
  const signature = (name, sig) => {
    sig.parameters.forEach((p, i) => {
      if (isAny(p.type)) out.push(`${file}: ${name}(${ts.isIdentifier(p.name) ? p.name.text : `#${i + 1}`})`);
    });
    if (isAny(sig.type)) out.push(`${file}: ${name}() returns`);
  };
  for (const node of sf.statements) {
    if (!exported(node)) continue;
    if (ts.isFunctionDeclaration(node) && node.name) signature(node.name.text, node);
    else if (ts.isVariableStatement(node))
      for (const d of node.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.type && ts.isFunctionTypeNode(d.type)) signature(d.name.text, d.type);
  }
  return out;
}

/**
 * The entries found against the list of those allowed: new ones fail, and so do listed ones no longer found, so that
 * the list keeps to what there is and only shrinks.
 * @param {string[]} found every entry, from anyInDeclaration over every declaration made
 * @param {string[]} allowed the list (scripts/types-any-allowed.json)
 * @returns {{ ok: boolean, added: string[], gone: string[] }} added: found but not allowed; gone: allowed, not found
 */
export function checkAny(found, allowed) {
  const has = new Set(found),
    may = new Set(allowed);
  const added = [...has].filter((e) => !may.has(e)),
    gone = [...may].filter((e) => !has.has(e));
  return { ok: !added.length && !gone.length, added, gone };
}
