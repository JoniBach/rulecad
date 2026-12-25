// One registry of finding codes per package (issue #503). A finding's code (print.bridge, lamina.seat, fasten.stack)
// is the one key a program has for it that stays the same whatever the words say: an agent acts on it, and an editor
// would hang help on it. So each package that gives codes lists them in its own codes.mjs, each with what it means and
// what to do about it, and this script holds each list to its package's source: a code the source gives that the list
// lacks fails, and so does a code the list holds that the source no longer gives. It also writes the documents made
// from the lists, between marker comments: the table of lamina codes in the flexures README, the list in the Checks
// section of cad's README, and the page of every code, docs/guides/finding-codes.md, which the site builds as a page.
//
// What a package gives is read from the modules it ships (the "files" of its package.json; not its tests, its
// templates or what it bundles from others), parsed as JavaScript rather than searched as text. A code is
//   code: 'lamina.seat'                       a property named code, in a finding or an error
//   f('fail', 'text', 'lamina.seat')          an argument, in the place of a parameter named code (or one the function
//   new CadError('edit.part', ...)            puts in a property named code), to a function of the module's own, one
//   refuse('fixing.size', ...)                it imports from another of the kit's modules, or one of that name in the
//                                             same package (flexures hands its f round each stage of a check)
//   { code = 'flexure.material' } = {}        the default of a parameter named code
//   { name: 'stack', codes: ['fasten.stack'] } a list of the codes a stage may give (fixings' screw check)
// and where that place holds a choice (a ? 'x' : 'y', e.code || 'chain.input'), each string in it. A code built from
// parts (`gait.${k}`) is a pattern, gait.*: the registry covers it with an entry of that name, or with codes it would
// match. A helper that builds its code round the one it is given (refuse = (code) => refuseAny(`fea.frame.${code}`))
// builds it round each code it is called with. A code passed on from elsewhere (code: e.code) is the giver's. The level
// a code is given at is read where it is written beside it ({ level: 'fail', code }, f('warn', text, code)); a code an
// error carries is 'refused'.
//
// A registry is packages/<name>/codes.mjs, which exports `codes`:
//   { 'lamina.seat': { levels: ['info', 'pass', 'fail'], meaning: '...', fix: '...', anchor?: '#...' } }
// levels: the levels it is given at ('pass', 'info', 'warn', 'fail', or 'refused' for an error that refuses the
// input), each level the source is seen to give it at among them; meaning: what it says, in plain words; fix: what to
// do when it fails or warns (for a note, what to read it for); anchor: a heading of the package's README that says
// more. It imports nothing, so a program, a page or an editor can read it anywhere, and each package ships it, as
// <package>/codes.
//
//   node scripts/codes.mjs              the problems, then a tally by package (exit 1 when there are problems)
//   node scripts/codes.mjs --json       { packages: { name: { given, registered } }, problems }
//   node scripts/codes.mjs --write      writes the documents made from the registries afresh
//   node scripts/codes.mjs --list <p>   the codes package <p> gives: each with its levels and the files that give it
//
// scripts/check-codes.mjs is the other half for cad: whether a test builds each code's fault. test/codes.test.mjs holds
// this one.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { shippedMatcher } from './shipped.mjs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The levels an entry may name: a finding's four, and 'refused' for an error that refuses the input. */
export const LEVELS = ['pass', 'info', 'warn', 'fail', 'refused'];

// A code: lower-case words joined by dots, each word letters, digits and hyphens (fasten.stack, inplace.first-layer,
// svg.viewBox), or one word (overlap, loop, schema), as scripts/check-codes.mjs reads them. A pattern has a * for each
// part that is built.
const CODE = /^[a-z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*(?:\.[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*)*$/;
const isCode = (c) =>
  !NOT_CODES.has(c) && (CODE.test(c) || (c.includes('*') && CODE.test(c.replace(/\*/g, 'x')) && !c.startsWith('*')));
// Words in a code's place that are not codes: the levels (where a helper takes the level first), and the field types
// of a table in cad's sandbox.mjs ({ code: 'string' })
const NOT_CODES = new Set(['fail', 'warn', 'pass', 'info', 'string', 'number', 'boolean', 'object']);
// Modules a package ships that give no codes of their own: the finding type every package copies, the registry itself,
// and code it bundles (three.js, the vendored gerber writer); cad's templates are designs, not cad
const SKIP = [/(^|\/)finding-type\.mjs$/, /(^|\/)codes\.mjs$/, /(^|\/)vendor\//, /\.min\.js$/, /^templates\//];
// The names of the parameters a helper takes a level and a text in
const LEVEL_PARAM = /^(level|lv)$/,
  TEXT_PARAM = /^(text|txt|message|msg|why|reason|said)$/;

/**
 * The packages of the repository, by folder name, with the modules each ships.
 * @param {string} [root]
 * @returns {Map<string, string[]>} name → module paths from the repository's root
 */
export function packageSources(root = ROOT) {
  const out = new Map();
  const dirs = fs
    .readdirSync(path.join(root, 'packages'))
    .filter((d) => fs.existsSync(path.join(root, 'packages', d, 'package.json')))
    .sort();
  for (const d of dirs) {
    const base = path.join(root, 'packages', d),
      shipped = shippedMatcher(JSON.parse(fs.readFileSync(path.join(base, 'package.json'), 'utf8')));
    const files = fs
      .readdirSync(base, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && /\.(mjs|js)$/.test(e.name))
      .map((e) =>
        path
          .relative(base, path.join(e.parentPath ?? e.path, e.name))
          .split(path.sep)
          .join('/'),
      )
      .filter((f) => !f.includes('node_modules/') && shipped(f) && !SKIP.some((re) => re.test(f)))
      .sort()
      .map((f) => `packages/${d}/${f}`);
    out.set(d, files);
  }
  // What a build copies in from other packages and git ignores (the viewer's site/robots/, site/printcheck.mjs) is
  // theirs, not the package's own: left in, the viewer would seem to give robots' and printcheck's codes once it is built
  const ignored = ignoredBy(root, [...out.values()].flat());
  if (ignored.size)
    for (const [d, files] of out)
      out.set(
        d,
        files.filter((f) => !ignored.has(f)),
      );
  return out;
}

/**
 * The files git ignores among the given ones (paths from the root); none where the root is not in a git checkout.
 * @param {string} root @param {string[]} files
 * @returns {Set<string>}
 */
function ignoredBy(root, files) {
  if (!files.length) return new Set();
  const r = spawnSync('git', ['check-ignore', '--stdin'], { cwd: root, input: files.join('\n'), encoding: 'utf8' });
  // exit 0: some are ignored; 1: none are; anything else (not a checkout, no git): nothing can be said
  if (r.status !== 0) return new Set();
  return new Set(r.stdout.split('\n').filter(Boolean));
}

const parse = (file, text) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const nameOf = (n) => (n && (ts.isIdentifier(n) || ts.isStringLiteral(n)) ? n.text : null);
const isExported = (n) => !!n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const pkgOf = (file) => file.split('/')[1];

/**
 * @typedef {{ at: number, wrap: [string, string] | null, level: number, fixed: string[], text: number, refusal: boolean }} Helper
 *   at: the place of its code; wrap: what it builds round the code it is given; level, text: the places of its level
 *   and its words (-1 where it takes none); fixed: the levels it gives where it takes none; refusal: whether it makes
 *   an error rather than a finding
 */

/**
 * The functions of one module that take a code, by name, and the names the module exports.
 * @param {ts.SourceFile} sf
 */
function helpersOf(sf) {
  /** @type {Map<string, Helper[]>} */
  const local = new Map(),
    exported = new Set();
  const add = (name, fn, refusalClass = false) => {
    if (!name || !fn.parameters) return;
    const params = fn.parameters.map((p) => (ts.isIdentifier(p.name) ? p.name.text : null));
    let at = params.indexOf('code');
    let wrap = null,
      refusal = refusalClass;
    let fixed = [];
    const look = (n) => {
      // a parameter the function puts in a property named code: (c) => ({ code: c })
      if (at < 0 && ts.isPropertyAssignment(n) && nameOf(n.name) === 'code' && ts.isIdentifier(n.initializer))
        at = params.indexOf(n.initializer.text);
      // the level the object it makes holds, where it is written there: ({ level: 'fail', code, text })
      if (ts.isObjectLiteralExpression(n)) {
        const props = n.properties.filter((q) => q.name && nameOf(q.name));
        const lv = props.find((q) => nameOf(q.name) === 'level' && ts.isPropertyAssignment(q));
        if (lv && props.some((q) => nameOf(q.name) === 'code')) fixed.push(...valuesOf(lv.initializer));
      }
      if (ts.isTemplateExpression(n) && n.templateSpans.length === 1) {
        const e = n.templateSpans[0].expression;
        if (ts.isIdentifier(e) && e.text === 'code') wrap = [n.head.text, n.templateSpans[0].literal.text];
      }
      if (ts.isThrowStatement(n)) refusal = true;
      if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && /Error$/.test(n.expression.text)) refusal = true;
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && /^refus/.test(n.expression.text)) refusal = true;
      ts.forEachChild(n, look);
    };
    if (fn.body) look(fn.body);
    if (at < 0) return;
    const level = params.findIndex((p) => p && LEVEL_PARAM.test(p));
    if (!local.has(name)) local.set(name, []);
    local.get(name).push({
      at,
      wrap,
      level,
      fixed: level < 0 ? fixed.filter((l) => LEVELS.includes(l)) : [],
      text: params.findIndex((p) => p && TEXT_PARAM.test(p)),
      refusal: level < 0 && refusal,
    });
  };
  const visit = (n) => {
    if (ts.isFunctionDeclaration(n) && n.name) {
      add(n.name.text, n);
      if (isExported(n)) exported.add(n.name.text);
    } else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      const init = n.initializer;
      if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) add(n.name.text, init);
      const stmt = n.parent?.parent;
      if (stmt && ts.isVariableStatement(stmt) && isExported(stmt)) exported.add(n.name.text);
    } else if (ts.isClassDeclaration(n) && n.name) {
      const ctor = n.members.find((m) => ts.isConstructorDeclaration(m)),
        error = !!n.heritageClauses?.some((h) => h.types.some((t) => /Error$/.test(t.expression.getText(sf))));
      if (ctor) add(n.name.text, ctor, error);
      if (isExported(n)) exported.add(n.name.text);
    } else if (ts.isExportDeclaration(n) && !n.moduleSpecifier && n.exportClause && ts.isNamedExports(n.exportClause)) {
      for (const e of n.exportClause.elements) exported.add(e.name.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { local, exported };
}

/**
 * The names a module imports from others, and those it passes on from others (export { x } from './y.mjs'): local
 * name → [the module it comes from, as written, and the name it has there]; '*' → the modules it passes on whole.
 * @param {ts.SourceFile} sf
 */
function importsOf(sf) {
  const imports = new Map(),
    passes = new Map(),
    whole = [];
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s) && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings))
      for (const e of s.importClause.namedBindings.elements)
        imports.set(e.name.text, [s.moduleSpecifier.text, (e.propertyName ?? e.name).text]);
    if (ts.isExportDeclaration(s) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier)) {
      if (s.exportClause && ts.isNamedExports(s.exportClause))
        for (const e of s.exportClause.elements)
          passes.set(e.name.text, [s.moduleSpecifier.text, (e.propertyName ?? e.name).text]);
      else if (!s.exportClause) whole.push(s.moduleSpecifier.text);
    }
  }
  return { imports, passes, whole };
}

/**
 * The module an import names, by its path from the root: a path from the importing module, or one of the kit's
 * packages by name (@rulecad/fea, @rulecad/fea/frame), through its package.json's exports; null for anything else.
 * @param {string} from the importing module @param {string} spec @param {string} root
 */
function resolve(from, spec, root) {
  if (spec.startsWith('.')) return path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  const m = spec.match(/^@rulecad\/([a-z0-9-]+)(\/.*)?$/);
  if (!m) return null;
  const file = path.join(root, 'packages', m[1], 'package.json');
  if (!fs.existsSync(file)) return null;
  const { exports: ex, main } = JSON.parse(fs.readFileSync(file, 'utf8')),
    key = m[2] ? `.${m[2]}` : '.';
  const map = typeof ex === 'string' || (ex && !Object.keys(ex).some((k) => k.startsWith('.'))) ? { '.': ex } : ex;
  let to = map?.[key] ?? (key === '.' ? main : undefined);
  if (to && typeof to === 'object') to = to.default ?? to.import;
  return typeof to === 'string' ? path.posix.join('packages', m[1], to) : null;
}

/**
 * The helpers that take a code in the kit's modules: lookup(module, name) for one a module exports (following the
 * names it passes on from others), byName(package, name) for one of that name anywhere in a package.
 * @param {string} [root]
 */
export function sharedHelpers(root = ROOT) {
  const modules = new Map(),
    named = new Map();
  for (const files of packageSources(root).values())
    for (const file of files) {
      const sf = parse(file, fs.readFileSync(path.join(root, file), 'utf8'));
      const { local, exported } = helpersOf(sf);
      modules.set(file, { local, exported, ...importsOf(sf) });
      for (const [name, at] of local) {
        const key = `${pkgOf(file)}/${name}`;
        named.set(key, [...(named.get(key) ?? []), ...at]);
      }
    }
  /** @returns {Helper[] | undefined} */
  const lookup = (file, name, depth = 0) => {
    const m = file && modules.get(file);
    if (!m || depth > 8) return undefined;
    if (m.exported.has(name) && m.local.has(name)) return m.local.get(name);
    const via = m.passes.get(name) ?? (m.exported.has(name) ? m.imports.get(name) : undefined);
    if (via) return lookup(resolve(file, via[0], root), via[1], depth + 1);
    for (const spec of m.whole) {
      const h = lookup(resolve(file, spec, root), name, depth + 1);
      if (h) return h;
    }
    return undefined;
  };
  return { lookup, byName: (pkg, name) => named.get(`${pkg}/${name}`) };
}

/**
 * The constant an identifier names, where it is a const of a block round it (const level = ok ? 'pass' : 'fail'):
 * its value, or undefined where it is a parameter, a let or not found.
 * @param {ts.Identifier} id
 */
function constOf(id) {
  for (let p = id.parent; p; p = p.parent) {
    if (ts.isFunctionLike(p) && p.parameters?.some((q) => ts.isIdentifier(q.name) && q.name.text === id.text)) return;
    const statements = ts.isBlock(p) || ts.isSourceFile(p) || ts.isCaseClause(p) ? p.statements : null;
    for (const st of statements ?? [])
      if (ts.isVariableStatement(st) && st.declarationList.flags & ts.NodeFlags.Const)
        for (const d of st.declarationList.declarations)
          if (ts.isIdentifier(d.name) && d.name.text === id.text) return d.initializer;
  }
}

/**
 * The strings an expression can come to: each one it can be, a built one as a pattern with * for each part built.
 * A template built round a helper's own code (`fea.frame.${code}`) is no code of its own: the helper's calls give it.
 * @param {ts.Expression | undefined} e
 * @returns {string[]}
 */
function valuesOf(e, depth = 0) {
  if (!e || depth > 6) return [];
  if (ts.isParenthesizedExpression(e)) return valuesOf(e.expression, depth);
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return [e.text];
  if (ts.isTemplateExpression(e)) {
    if (e.templateSpans.every((s) => ts.isIdentifier(s.expression) && s.expression.text === 'code')) return [];
    return [e.head.text + e.templateSpans.map((s) => '*' + s.literal.text).join('')];
  }
  if (ts.isConditionalExpression(e)) return [...valuesOf(e.whenTrue, depth + 1), ...valuesOf(e.whenFalse, depth + 1)];
  if (ts.isBinaryExpression(e)) {
    const k = e.operatorToken.kind;
    if (k === ts.SyntaxKind.BarBarToken || k === ts.SyntaxKind.QuestionQuestionToken)
      return [...valuesOf(e.left, depth + 1), ...valuesOf(e.right, depth + 1)];
    return [];
  }
  if (ts.isIdentifier(e)) return valuesOf(constOf(e), depth + 1);
  return [];
}

/**
 * @typedef {{ files: string[], levels: Set<string>, texts: string[] }} Given
 *   files: the modules that give it; levels: the levels it is seen given at; texts: its words where they are written
 *   beside it (for a person writing its entry)
 */

/**
 * The codes the given modules give; a built one as a pattern (gait.*).
 * @param {string[]} files module paths from the root
 * @param {{ root?: string, shared?: ReturnType<typeof sharedHelpers> }} [options]
 * @returns {Map<string, Given>} code → what gives it, in code order
 */
export function codesIn(files, { root = ROOT, shared = sharedHelpers(root) } = {}) {
  /** @type {Map<string, Given>} */
  const found = new Map();
  for (const file of files) {
    const sf = parse(file, fs.readFileSync(path.join(root, file), 'utf8'));
    const give = (code, levels = [], text) => {
      if (!isCode(code)) return;
      if (!found.has(code)) found.set(code, { files: [], levels: new Set(), texts: [] });
      const g = found.get(code);
      if (!g.files.includes(file)) g.files.push(file);
      for (const l of levels) if (LEVELS.includes(l)) g.levels.add(l);
      const said = text?.getText(sf).replace(/\s+/g, ' ').slice(0, 220);
      if (said && g.texts.length < 3 && !g.texts.includes(said)) g.texts.push(said);
    };
    const { local } = helpersOf(sf),
      { imports } = importsOf(sf);
    const helper = (name) =>
      local.get(name) ??
      (imports.has(name)
        ? shared.lookup(resolve(file, imports.get(name)[0], root), imports.get(name)[1])
        : undefined) ??
      shared.byName(pkgOf(file), name);
    // the level and words of the object a code: property stands in; an error's object ({ code } given to
    // Object.assign(new Error(text), ...), or thrown) is refused
    const besideCode = (obj) => {
      // (a shorthand { level } is read as the const it names)
      const prop = (k) => {
        const p = obj.properties.find(
          (q) => (ts.isPropertyAssignment(q) || ts.isShorthandPropertyAssignment(q)) && nameOf(q.name) === k,
        );
        return p && (ts.isPropertyAssignment(p) ? p.initializer : p.name);
      };
      const levels = valuesOf(prop('level'));
      let text = prop('text') ?? prop('message');
      const call = obj.parent;
      if (!prop('level') && call && ts.isCallExpression(call) && call.expression.getText(sf) === 'Object.assign') {
        const first = call.arguments[0];
        if (first && ts.isNewExpression(first) && /Error$/.test(first.expression.getText(sf))) {
          levels.push('refused');
          text ??= first.arguments?.[0];
        }
      }
      // an object of extras handed to a call that takes the level and the words beside it: f('warn', text, null,
      // { code: 'frame.stress' }), as frames' check gives them
      if (!prop('level') && call && ts.isCallExpression(call) && call.arguments.includes(obj)) {
        const lv = call.arguments.flatMap((a) => valuesOf(a)).filter((v) => LEVELS.includes(v));
        if (lv.length && call.arguments.length >= 3) levels.push(...lv);
        text ??= call.arguments.find(
          (a) => a !== obj && (ts.isTemplateExpression(a) || (ts.isStringLiteral(a) && a.text.includes(' '))),
        );
      }
      for (let p = obj.parent; p && !ts.isFunctionLike(p); p = p.parent)
        if (ts.isThrowStatement(p) && !prop('level')) levels.push('refused');
      return { levels, text };
    };
    const visit = (n) => {
      // code: '...'
      if (ts.isPropertyAssignment(n) && nameOf(n.name) === 'code') {
        const { levels, text } = ts.isObjectLiteralExpression(n.parent) ? besideCode(n.parent) : { levels: [] };
        for (const c of valuesOf(n.initializer)) give(c, levels, text);
      }
      // codes: ['fasten.stack', ...], the codes a stage may give
      if (ts.isPropertyAssignment(n) && nameOf(n.name) === 'codes' && ts.isArrayLiteralExpression(n.initializer))
        for (const el of n.initializer.elements) for (const c of valuesOf(el)) give(c);
      // a parameter named code, with a default: { code = 'flexure.material' } or (code = 'x')
      if ((ts.isBindingElement(n) || ts.isParameter(n)) && ts.isIdentifier(n.name) && n.name.text === 'code')
        for (const c of valuesOf(n.initializer)) give(c);
      // a call to a helper that takes a code: f(level, text, 'lamina.seat'), new CadError('edit.part', ...)
      if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && ts.isIdentifier(n.expression)) {
        const args = n.arguments ?? [];
        for (const h of helper(n.expression.text) ?? []) {
          const levels = h.refusal ? ['refused'] : h.level >= 0 ? valuesOf(args[h.level]) : h.fixed;
          for (const c of valuesOf(args[h.at]))
            give(h.wrap ? h.wrap[0] + c + h.wrap[1] : c, levels, h.text >= 0 ? args[h.text] : undefined);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return new Map([...found].sort(([a], [b]) => a.localeCompare(b)));
}

/** A pattern (gait.*) as a regular expression for the codes it would match. @param {string} p */
const patternRe = (p) => new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-zA-Z0-9_.-]+')}$`);

/**
 * Each package's registry: its codes.mjs's `codes`, or null where it has none.
 * @param {string} name the package's folder @param {string} [root]
 * @returns {Promise<Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }> | null>}
 */
export async function registryOf(name, root = ROOT) {
  const file = path.join(root, 'packages', name, 'codes.mjs');
  if (!fs.existsSync(file)) return null;
  const { codes } = await import(pathToFileURL(file).href);
  return codes;
}

// GitHub's anchor for a heading: lower case, punctuation but - and _ gone, each space a -
const slug = (h) =>
  h
    .trim()
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
/** The anchors of a Markdown file's headings. @param {string} text */
export const anchorsOf = (text) =>
  new Set(
    text
      .replace(/```[\s\S]*?```/g, '')
      .split('\n')
      .filter((l) => /^#{1,6}\s/.test(l))
      .map((l) => '#' + slug(l.replace(/^#+\s*/, ''))),
  );

/**
 * One package's codes against its registry: what is wrong with either.
 * @param {string} name @param {Map<string, Given>} given @param {Awaited<ReturnType<typeof registryOf>>} registry
 * @param {{ root?: string }} [options]
 * @returns {string[]} the problems
 */
export function compare(name, given, registry, { root = ROOT } = {}) {
  const problems = [],
    where = `packages/${name}/codes.mjs`;
  if (!registry) {
    if (given.size)
      problems.push(
        `@rulecad/${name} gives ${given.size} codes (${[...given.keys()].slice(0, 4).join(', ')}, ...) but has no ${where}: add one`,
      );
    return problems;
  }
  if (!given.size) problems.push(`${where} lists codes, but the package gives none: take it away`);
  const json = JSON.parse(fs.readFileSync(path.join(root, 'packages', name, 'package.json'), 'utf8'));
  if (!shippedMatcher(json)('codes.mjs'))
    problems.push(`${where} is not in the package's files (package.json), so it would not be published: add it`);
  const readme = path.join(root, 'packages', name, 'README.md'),
    anchors = fs.existsSync(readme) ? anchorsOf(fs.readFileSync(readme, 'utf8')) : new Set();
  const patterns = [...given.keys()].filter((c) => c.includes('*'));
  const keys = Object.keys(registry);
  for (const [code, g] of given) {
    if (code.includes('*')) {
      const re = patternRe(code);
      if (!(code in registry) && !keys.some((k) => re.test(k)))
        problems.push(
          `${code} (built in ${g.files.join(', ')}) matches no entry in ${where}: add the codes it builds, or an entry named ${code}`,
        );
      continue;
    }
    const e = registry[code];
    if (!e) {
      problems.push(`${code} (${g.files.join(', ')}) has no entry in ${where}: add one, with its meaning and fix`);
      continue;
    }
    const missing = [...g.levels].filter((l) => !e.levels?.includes(l));
    if (missing.length)
      problems.push(`${code}: the source gives it at ${missing.join(', ')}, which its entry's levels lack`);
  }
  for (const [code, e] of Object.entries(registry)) {
    const isGiven = given.has(code) || (!code.includes('*') && patterns.some((p) => patternRe(p).test(code)));
    if (!isGiven)
      problems.push(`${code} is in ${where}, but @rulecad/${name} no longer gives it: take it out, or say where it is`);
    if (!e || typeof e !== 'object') {
      problems.push(`${code}: its entry is not an object`);
      continue;
    }
    if (!Array.isArray(e.levels) || !e.levels.length || !e.levels.every((l) => LEVELS.includes(l)))
      problems.push(`${code}: levels must be a list of ${LEVELS.join(', ')}`);
    for (const k of ['meaning', 'fix'])
      if (typeof e[k] !== 'string' || e[k].trim().length < 8) problems.push(`${code}: its ${k} is missing`);
    if (e.anchor != null && !anchors.has(e.anchor))
      problems.push(`${code}: its anchor ${e.anchor} is no heading of packages/${name}/README.md`);
    const extra = Object.keys(e).filter((k) => !['levels', 'meaning', 'fix', 'anchor'].includes(k));
    if (extra.length) problems.push(`${code}: its entry has ${extra.join(', ')}, which a registry entry does not`);
  }
  return problems;
}

/**
 * Every package's codes against its registry, and whether the documents made from them are current.
 * @param {{ root?: string }} [options]
 */
export async function guard({ root = ROOT } = {}) {
  const shared = sharedHelpers(root),
    packages = {},
    problems = [];
  for (const [name, files] of packageSources(root)) {
    const given = codesIn(files, { root, shared }),
      registry = await registryOf(name, root);
    if (!given.size && !registry) continue;
    packages[name] = { given, registry };
    problems.push(...compare(name, given, registry, { root }));
  }
  for (const d of documents(packages, root)) {
    if (d.marker && d.now != null && !(d.now.includes(START(d.marker)) && d.now.includes(END)))
      problems.push(`${d.file} has lost its markers for the ${d.marker} codes: put back ${START(d.marker)} and ${END}`);
    else if (d.now !== d.written)
      problems.push(`${d.file} is not as the registries give it: run node scripts/codes.mjs --write`);
  }
  return { packages, problems };
}

// ---- the documents made from the registries ----

const START = (what) =>
    `<!-- codes: ${what}, written by node scripts/codes.mjs --write from codes.mjs; do not edit -->`,
  END = '<!-- /codes -->';
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const levelsSaid = (ls) => ls.map((l) => (l === 'refused' ? 'refused' : l)).join(', ');

/** The page of every code. @param {Record<string, { registry: any }>} packages */
function codesPage(packages) {
  const out = [
    "<!-- written by node scripts/codes.mjs --write from each package's codes.mjs; do not edit by hand -->",
    '# Finding codes',
    '',
    'Every check in rulecad gives its findings in one shape: a level (`pass`, `info`, `warn` or `fail`), words for',
    'people, and a code for programs, which stays the same whatever the words say. An input a library cannot work with',
    'is refused with an error that carries a code too. This page lists every code each library gives: what it means,',
    'and what to do when it fails or warns. A code given only as `info` is a note to read, not a fault.',
    '',
    "A program reads the same list from the library itself: `import { codes } from '@rulecad/flexures/codes'` (each",
    "library's `codes`, keyed by code). `cad check --json` gives `{ level, text, code, refs }` for each finding.",
    '',
    'A code written with `*` is built from parts: `gait.*` is `gait.` and the name of the figure refused.',
    '',
  ];
  for (const [name, { registry }] of Object.entries(packages).sort(([a], [b]) => a.localeCompare(b))) {
    if (!registry) continue;
    out.push(`## @rulecad/${name}`, '', '| Code | Levels | What it means | What to do |', '|---|---|---|---|');
    for (const [code, e] of Object.entries(registry).sort(([a], [b]) => a.localeCompare(b))) {
      const more = e.anchor ? ` ([more](../../packages/${name}/README.md${e.anchor}))` : '';
      out.push(`| \`${code}\` | ${levelsSaid(e.levels)} | ${cell(e.meaning)}${more} | ${cell(e.fix)} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

/** The flexures README's table of lamina codes. @param {any} registry */
function laminaTable(registry) {
  const rows = Object.entries(registry ?? {})
    .filter(([c]) => c.startsWith('lamina.'))
    .sort(([a], [b]) => a.localeCompare(b));
  return [
    '| Code | Levels | What it checks | What to do |',
    '|---|---|---|---|',
    ...rows.map(([c, e]) => `| \`${c}\` | ${levelsSaid(e.levels)} | ${cell(e.meaning)} | ${cell(e.fix)} |`),
  ].join('\n');
}

// The codes cad check gives each object, in the order it checks them, for the Checks section of cad's README: cad's
// own, then the print checks it runs through @rulecad/printcheck (its findings: not the refusals of its Web Worker
// entry, worker.*, which cad check never gives)
export const CAD_CHECKS = [
  ['cad', 'schema'],
  ['cad', 'units'],
  ['cad', 'var.no-rule'],
  ['cad', 'vars.literal'],
  ['cad', 'lint.numbers'],
  ['cad', 'object.no-name'],
  ['cad', 'print.reference'],
  ['printcheck', '*'],
  ['cad', 'poses'],
];

/** cad's Checks list. @param {Record<string, { registry: any }>} packages */
function cadChecks(packages) {
  const out = [];
  for (const [pkg, which] of CAD_CHECKS) {
    const reg = packages[pkg]?.registry ?? {},
      codes =
        which === '*'
          ? Object.keys(reg)
              .filter((c) => !c.startsWith('worker.'))
              .sort()
          : [which];
    for (const c of codes) {
      const e = reg[c];
      if (e) out.push(`- **\`${c}\`** (${levelsSaid(e.levels)}): ${e.meaning} ${e.fix}`);
    }
  }
  return out.join('\n');
}

/** A text with what lies between its markers for `what` written afresh; the text as it is where it has none. */
function between(text, what, body) {
  const t = text.replace(/\r\n/g, '\n'),
    a = t.indexOf(START(what)),
    b = t.indexOf(END, a);
  if (a < 0 || b < 0) return t;
  return t.slice(0, a) + START(what) + '\n' + body + '\n' + t.slice(b);
}

/**
 * The documents made from the registries: each file, its text now, and its text as written from them.
 * @param {Record<string, { registry: any }>} packages @param {string} [root]
 * @returns {{ file: string, now: string | null, written: string, marker?: string }[]}
 */
export function documents(packages, root = ROOT) {
  // (a checkout that turns line endings to CRLF, as on Windows, reads the same as one that does not)
  const read = (f) =>
    fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n') : null;
  const out = [];
  const page = 'docs/guides/finding-codes.md';
  out.push({ file: page, now: read(page), written: codesPage(packages) + '\n' });
  const flex = 'packages/flexures/README.md',
    flexNow = read(flex);
  if (flexNow != null)
    out.push({
      file: flex,
      now: flexNow,
      written: between(flexNow, 'lamina', laminaTable(packages.flexures?.registry)),
      marker: 'lamina',
    });
  const cad = 'packages/cad/README.md',
    cadNow = read(cad);
  if (cadNow != null)
    out.push({ file: cad, now: cadNow, written: between(cadNow, 'checks', cadChecks(packages)), marker: 'checks' });
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    const want = args[args.indexOf('--list') + 1],
      files = packageSources().get(want);
    if (!files) throw new Error(`no package ${want}`);
    for (const [c, g] of codesIn(files))
      console.log(
        `${c}  [${[...g.levels].join(' ')}]  ${g.files.map((f) => f.replace(`packages/${want}/`, '')).join(', ')}` +
          (args.includes('--texts') ? g.texts.map((t) => `\n    ${t}`).join('') : ''),
      );
    process.exit(0);
  }
  let r = await guard();
  if (args.includes('--write')) {
    for (const d of documents(r.packages))
      if (d.now !== d.written) fs.writeFileSync(path.join(ROOT, d.file), d.written);
    r = await guard();
  }
  if (args.includes('--json'))
    console.log(
      JSON.stringify(
        {
          packages: Object.fromEntries(
            Object.entries(r.packages).map(([n, p]) => [
              n,
              { given: [...p.given.keys()], registered: Object.keys(p.registry ?? {}) },
            ]),
          ),
          problems: r.problems,
        },
        null,
        2,
      ),
    );
  else {
    for (const p of r.problems) console.log(`✗ ${p}`);
    for (const [n, p] of Object.entries(r.packages))
      console.log(`@rulecad/${n}: ${p.given.size} codes given, ${Object.keys(p.registry ?? {}).length} registered`);
  }
  process.exitCode = r.problems.length ? 1 : 0;
}
