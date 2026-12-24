#!/usr/bin/env node
// Every rule set of @rulecad/rules comes in two forms with the same figures: its .json file, which is the one written
// by hand, and a .mjs module made from it here, whose default export is the same object (issue #508). The libraries
// import the .mjs form: a JSON module (import … with { type: 'json' }) does not load through the common CDNs, esm.sh
// and jsDelivr's +esm, which drop the import's attribute, while a plain module loads everywhere. The modules are
// committed, so the repository's own tests and imports need no step before them, and packages/rules/test/modules.test.mjs
// fails when one is missing, left over, or reads otherwise than its .json makes it.
//   node scripts/rule-modules.mjs           writes the modules beside the sets (after changing a set, commit both)
//   node scripts/rule-modules.mjs --check   lists what is out of step, and fails if anything is
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The rules package's folder. */
export const RULES = fileURLToPath(new URL('../packages/rules/', import.meta.url));
// The folders of it whose .json files are data (the sets, the vocabulary they are written in, the outlines beside them)
const FOLDERS = ['.', 'outlines'];
// Its .json files that are no data: npm's, which the package needs as it is
const NOT_DATA = ['package.json'];

/**
 * The .json data files of the rules package, by their paths in it.
 * @param {string} [dir] the package's folder @returns {string[]}
 */
export function dataFiles(dir = RULES) {
  return FOLDERS.flatMap((sub) =>
    fs.existsSync(path.join(dir, sub))
      ? fs
          .readdirSync(path.join(dir, sub))
          .filter((f) => f.endsWith('.json') && !NOT_DATA.includes(f))
          .map((f) => (sub === '.' ? f : `${sub}/${f}`))
      : [],
  ).sort();
}

/**
 * The module made from a data file: a line saying where it comes from, then the same object as its default export.
 * Throws for a key a module would read otherwise than JSON does (__proto__ sets an object's prototype in a module).
 * @param {string} file its path in the package (m3.json) @param {string} text its contents @returns {string}
 */
export function ruleModule(file, text) {
  const data = JSON.parse(text);
  const proto = (v) =>
    v && typeof v === 'object' && (Object.hasOwn(v, '__proto__') || Object.values(v).some((x) => proto(x)));
  if (proto(data))
    throw new Error(`${file} has a key named __proto__, which a module cannot hold as JSON does: give it another name`);
  const name = path.posix.basename(file);
  return `// Made from ${name} by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads\n// everywhere a page or a CDN can load one. Change ${name}, not this file, and run the script again.\nexport default ${JSON.stringify(data, null, 2)};\n`;
}

/**
 * What is out of step: each data file's module that is missing or reads otherwise, and each module left with no data
 * file beside it.
 * @param {string} [dir] the package's folder
 * @returns {{ file: string, module: string, problem: 'missing' | 'differs' | 'left over', text?: string }[]}
 *   text: the module as it should read
 */
export function outOfStep(dir = RULES) {
  const out = [];
  const data = dataFiles(dir);
  for (const file of data) {
    const module = file.replace(/\.json$/, '.mjs'),
      at = path.join(dir, module),
      text = ruleModule(file, fs.readFileSync(path.join(dir, file), 'utf8'));
    if (!fs.existsSync(at)) out.push({ file, module, problem: 'missing', text });
    else if (fs.readFileSync(at, 'utf8').replace(/\r\n/g, '\n') !== text)
      out.push({ file, module, problem: 'differs', text });
  }
  const made = new Set(data.map((f) => f.replace(/\.json$/, '.mjs')));
  for (const sub of FOLDERS)
    if (fs.existsSync(path.join(dir, sub)))
      for (const f of fs.readdirSync(path.join(dir, sub))) {
        const module = sub === '.' ? f : `${sub}/${f}`;
        if (f.endsWith('.mjs') && f !== 'test.mjs' && !made.has(module))
          out.push({ file: module.replace(/\.mjs$/, '.json'), module, problem: 'left over' });
      }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check'),
    wrong = outOfStep();
  for (const w of wrong) {
    if (check) console.error(`packages/rules/${w.module}: ${w.problem}`);
    else if (w.problem === 'left over') fs.rmSync(path.join(RULES, w.module));
    else fs.writeFileSync(path.join(RULES, w.module), w.text);
  }
  if (check && wrong.length) {
    console.error("Run `node scripts/rule-modules.mjs` to make the rule sets' modules again, and commit them.");
    process.exit(1);
  }
  if (!check) console.error(`${wrong.length} rule set module${wrong.length === 1 ? '' : 's'} written or removed`);
}
