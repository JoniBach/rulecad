// The check that the type declarations scripts/types.mjs makes can be used: a TypeScript project that imports every
// export of every typed package, compiled as strictly as a careful user would (--strict, and the declarations
// themselves checked: no --skipLibCheck). Before, the declarations were only made, never read, so one that named a
// type that does not exist, or left out an option a function takes, went out unseen (issue #457). The TypeScript
// examples in the packages' READMEs (```ts blocks) are compiled the same way, each as a file of its own, so that what
// a README shows a TypeScript user compiles.
//   checkConsumer(root, dirs)   after the declarations are made: { ok, output, files }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/**
 * The names a package is imported by: its own name, and its name with each subpath its package.json "exports" opens
 * (`@rulecad/fea/threads`). A pattern (`./*`) and a JSON file are left out: neither is a module with types.
 * @param {{ name: string, exports?: unknown, main?: string }} json the package's package.json
 * @returns {string[]} the names, the package's own first
 */
export function exportSpecifiers(json) {
  const { name, exports } = json;
  if (exports == null || typeof exports === 'string' || Array.isArray(exports)) return [name];
  const keys = Object.keys(/** @type {object} */ (exports));
  if (!keys.some((k) => k.startsWith('.'))) return [name]; // conditions only ({ types, default }): the package itself
  return keys
    .filter((k) => k.startsWith('.') && !k.includes('*') && !k.endsWith('.json'))
    .sort((a, b) => (a === '.' ? -1 : b === '.' ? 1 : a.localeCompare(b)))
    .map((k) => (k === '.' ? name : `${name}${k.slice(1)}`));
}

/**
 * A TypeScript module that imports everything each name gives, so that the compiler reads every declaration behind it.
 * @param {string[]} specifiers the names to import, as exportSpecifiers gives them
 * @returns {string} the module's source
 */
export function consumerSource(specifiers) {
  const lines = ['// Made by scripts/types-consumer.mjs: every export of every typed package, read by the compiler.'];
  specifiers.forEach((s, i) => lines.push(`import * as m${i} from '${s}';`));
  lines.push(`export { ${specifiers.map((_, i) => `m${i}`).join(', ')} };`, '');
  return lines.join('\n');
}

/**
 * The TypeScript examples in a Markdown page: each block fenced as ```ts, ```typescript or ```mts, at the start of a
 * line or indented under a list item (as cad's README has them), the indent taken off its lines.
 * @param {string} markdown the page
 * @returns {string[]} each block's code, without its fences
 */
export function readmeBlocks(markdown) {
  const out = [];
  for (const m of markdown
    .replace(/\r\n/g, '\n')
    .matchAll(/^([ \t]*)```(?:ts|typescript|mts)[ \t]*\n([\s\S]*?)^\1```[ \t]*$/gm)) {
    const indent = m[1];
    out.push(m[2].replace(/^.*$/gm, (line) => (line.startsWith(indent) ? line.slice(indent.length) : line)));
  }
  return out;
}

/**
 * The files a strict consumer of these packages is made of: consumer.mts, importing every export of each, and a file
 * for each TypeScript block in each package's README (and in the repository's own README), named for where it came from.
 * @param {string} root the repository's folder @param {string[]} dirs the typed packages' folders under packages/
 * @returns {Record<string, string>} file name to source
 */
export function consumerFiles(root, dirs) {
  const specifiers = [],
    files = {};
  const blocks = (page, stem) => {
    if (!fs.existsSync(page)) return;
    readmeBlocks(fs.readFileSync(page, 'utf8')).forEach((code, i) => {
      files[`readme-${stem}-${i + 1}.mts`] =
        `// From ${path.relative(root, page)}, TypeScript block ${i + 1}\n${code}\nexport {};\n`;
    });
  };
  for (const dir of dirs) {
    const folder = path.join(root, 'packages', dir);
    specifiers.push(...exportSpecifiers(JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'))));
    blocks(path.join(folder, 'README.md'), dir);
  }
  blocks(path.join(root, 'README.md'), 'rulecad');
  return { 'consumer.mts': consumerSource(specifiers), ...files };
}

/**
 * Compiles a strict consumer of the packages, in a folder of its own under the system's temporary folder that reaches
 * the repository's node_modules (where the workspace's packages are linked), and removes the folder after.
 * @param {string} root the repository's folder, with node_modules installed and the declarations made
 * @param {string[]} dirs the typed packages' folders under packages/
 * @param {{ types?: string[], lib?: string[] }} [o] the type packages the consumer has (Node's, as the declarations
 *   use it) and its standard library (the compiler's own for the target, the browser's included, when not given)
 * @returns {{ ok: boolean, output: string, files: string[] }} ok: no error; output: the compiler's messages
 */
export function checkConsumer(root, dirs, { types = ['node'], lib } = {}) {
  const made = consumerFiles(root, dirs),
    // its real path (macOS reaches its temporary folder through a link, Windows by a short name), as the compiler
    // names files from it
    tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-types-')));
  try {
    // a junction on Windows, which needs no special right to make
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'junction');
    for (const [name, source] of Object.entries(made)) fs.writeFileSync(path.join(tmp, name), source);
    // as strict as a careful project: strict, and the declarations read too (skipLibCheck off)
    const compilerOptions = {
      noEmit: true,
      strict: true,
      skipLibCheck: false,
      target: 'es2022',
      module: 'nodenext',
      types,
      ...(lib ? { lib } : {}),
      pretty: false,
    };
    fs.writeFileSync(path.join(tmp, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: Object.keys(made) }));
    const run = spawnSync(
      process.execPath,
      [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '--project', 'tsconfig.json'],
      { cwd: tmp, encoding: 'utf8' },
    );
    if (run.error) throw run.error;
    // the files named from the repository rather than the temporary folder, so the messages say where to look: the
    // compiler names them relative to the folder it runs in, with forward slashes on every system
    const up = path.relative(tmp, fs.realpathSync.native(root)).split(path.sep).join('/') + '/';
    const output = `${run.stdout}${run.stderr}`
      .split(up)
      .join('')
      .split(tmp + path.sep)
      .join('');
    return { ok: run.status === 0, output, files: Object.keys(made) };
  } finally {
    // the link first, on its own, so that removing the folder can never reach through it into the installed packages
    const link = path.join(tmp, 'node_modules');
    if (fs.lstatSync(link, { throwIfNoEntry: false })) fs.unlinkSync(link);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
