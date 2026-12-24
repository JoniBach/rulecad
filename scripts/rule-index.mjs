#!/usr/bin/env node
// The index of the rule sets each of @rulecad/fixings, @rulecad/frames and @rulecad/motors reads (issue #509): its
// rule-index.mjs, one line per set, giving the set's part, the thread it is for (a thread set) and its variants' names
// (a motor's), with its module of @rulecad/rules as an import() that runs only when the set is loaded. The package's
// calls read a set once `await <package>.load([...])` has loaded it (packages/fixings/rule-sets.mjs), so a page fetches
// only the sets it uses, and a bundler, seeing each import() written out, puts each set in a file of its own. The
// indexes are committed, so the repository's own tests and imports need no step before them; test/rule-index.test.mjs
// fails when one reads otherwise than this script makes it. A set is found only as a key of its package's index, never
// by a path built from a name, so a name the index does not hold loads nothing. It writes cad's kit-sets.mjs too: cad
// imports every set the three packages read and hands them in (adoptRuleSets) before any design runs, so a design
// needs no load step and cad's code stays synchronous.
//   node scripts/rule-index.mjs           writes the indexes (after adding a set to @rulecad/rules, commit them)
//   node scripts/rule-index.mjs --check   lists the indexes that are out of step, and fails if any is
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RULES = path.join(ROOT, 'packages', 'rules');

/**
 * The sets each package reads: the sets named, in that order, then every other set of the parts named, by name.
 * @type {Record<string, { says: string, parts: string[], names?: string[] }>}
 */
export const PACKAGES = {
  fixings: {
    says: 'the threads @rulecad/fixings sizes a fixing from',
    parts: ['thread'],
    // (in the order threads() lists them: metric, inch, then the screws for plastic, each smallest first)
    names: [
      'm1_6',
      'm2',
      'm2_5',
      'm3',
      'm4',
      'm5',
      'm6',
      'm8',
      'm10',
      'm12',
      'unc_4_40',
      'unc_6_32',
      'unc_8_32',
      'unc_10_24',
      'unf_10_32',
      'unc_1_4_20',
      'unc_5_16_18',
      'unc_3_8_16',
      'pt_k22',
      'pt_k25',
      'pt_k30',
      'pt_k35',
      'pt_k40',
      'pt_k50',
    ],
  },
  motors: {
    says: 'the motors and stepper drivers @rulecad/motors models',
    parts: ['motor', 'driver'],
    // (in the order motors() lists them)
    names: ['nema17', 'nema14', '28byj48', 'n20', 'sg90', 'mg90s', 'bldc2204'],
  },
  frames: {
    says:
      'every profile, slot family, slot nut, bought fitting, rail, V-wheel and eccentric spacer in @rulecad/rules (and ' +
      'the bearings the wheels run on), the rods, linear bearings, lead screws and nuts, couplers, motors and switches ' +
      'a rod guide and its drive read, the belts, pulleys and idlers a belt drive reads, the threads their bores tap to and the materials they name',
    parts: [
      'profile',
      'slot',
      'slot_nut',
      'fitting',
      'rail',
      'wheel',
      'eccentric',
      'rod',
      'linear_bearing',
      'nut',
      'leadscrew',
      'coupler',
      'switch',
      'belt',
      'pulley',
      'idler',
    ],
    names: [
      // the materials the profiles and printed parts name
      'al6000-item',
      'al6005a-8020',
      'al6060-rexroth',
      'al6063-t5',
      'al6063-t66',
      'al6n01-t5',
      's275',
      'pla',
      'petg',
      // the threads a profile's bores tap to and a fitting's screws are
      'm1_6',
      'm2',
      'm2_5',
      'm3',
      'm4',
      'm5',
      'm6',
      'm8',
      'm10',
      'm12',
      'unc_4_40',
      'unc_6_32',
      'unc_8_32',
      'unc_10_24',
      'unf_10_32',
      'unc_1_4_20',
      'unc_5_16_18',
      'unc_3_8_16',
      // the bearings a V-wheel and a rod guide's lead screw run on, and the motors a drive is planned round
      'bearing-625',
      'bearing-mr105',
      'bearing-608',
      '28byj48',
      'nema14',
      'nema17',
    ],
  },
};

// A set's name, as an index holds it: lower-case letters, digits, _ . and -, starting with a letter or a digit (never
// __proto__, a path or an address)
const NAME = /^[a-z0-9][a-z0-9_.-]*$/;

/** The rule sets of @rulecad/rules (its .json files that are sets), by name. @returns {Map<string, object>} */
export function ruleSets(dir = RULES) {
  const out = new Map();
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith('.json') || f === 'package.json' || f === 'vocabulary.json') continue;
    const set = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (set && typeof set === 'object' && set.rules) out.set(f.replace(/\.json$/, ''), set);
  }
  return out;
}

/**
 * A package's index, as its rule-index.mjs reads.
 * @param {string} pkg fixings, frames or motors @param {Map<string, object>} [sets] @returns {string}
 */
export function ruleIndex(pkg, sets = ruleSets()) {
  const p = PACKAGES[pkg];
  if (!p) throw new Error(`no package "${pkg}" reads rule sets by an index: ${Object.keys(PACKAGES).join(', ')}`);
  for (const n of p.names ?? []) if (!sets.has(n)) throw new Error(`${pkg}: @rulecad/rules has no set ${n}`);
  const names = [
    ...(p.names ?? []),
    ...[...sets.entries()].filter(([n, s]) => p.parts.includes(s.part) && !p.names?.includes(n)).map(([n]) => n),
  ];
  const parts = new Set(names.map((n) => sets.get(n).part).filter(Boolean));
  const lines = names.map((n) => {
    const s = sets.get(n);
    if (!NAME.test(n) || s.name !== n) throw new Error(`${n}.json: a set's name is its file's name, in ${NAME}`);
    if (parts.has(n)) throw new Error(`${pkg}: ${n} is both a set and a part, so load('${n}') could mean either`);
    const thread = s.part === 'thread' && typeof s.rules.thread?.value === 'string' ? s.rules.thread.value : null;
    const variants = s.variants && typeof s.variants === 'object' ? Object.keys(s.variants) : [];
    return (
      `  ${JSON.stringify(n)}: { part: ${JSON.stringify(s.part ?? null)}, ` +
      (thread ? `thread: ${JSON.stringify(thread)}, ` : '') +
      (variants.length ? `variants: ${JSON.stringify(variants)}, ` : '') +
      `load: () => import('@rulecad/rules/${n}.mjs') },`
    );
  });
  return (
    `// Made by scripts/rule-index.mjs in the rulecad repository: ${p.says}, by name.\n` +
    `// Each set's module is imported only when the set is loaded (await ${pkg}.load([...])), so a page fetches only the\n` +
    `// sets it uses. Do not edit this file: run the script again after adding a set to @rulecad/rules.\n` +
    `/**\n * @type {Readonly<Record<string, import('${pkg === 'fixings' ? './rule-sets.mjs' : '@rulecad/fixings/internal'}').IndexEntry>>}\n */\n` +
    `export const INDEX = Object.freeze({\n${lines.join('\n')}\n});\n`
  );
}

/** Where a package's index is written. @param {string} pkg @returns {string} */
export const indexFile = (pkg) => path.join(ROOT, 'packages', pkg, 'rule-index.mjs');
/** Where cad's import of every set the three packages read is written. */
export const KIT_SETS = path.join(ROOT, 'packages', 'cad', 'lib', 'kit-sets.mjs');

/**
 * cad's kit-sets.mjs: every set any of the three indexes holds, imported by name, and handed to their catalogues.
 * @param {Map<string, object>} [sets] @returns {string}
 */
export function kitSets(sets = ruleSets()) {
  const names = [
    ...new Set(
      Object.keys(PACKAGES).flatMap((pkg) => [...ruleIndex(pkg, sets).matchAll(/^ {2}"([^"]+)":/gm)].map((m) => m[1])),
    ),
  ].sort();
  const id = (n) => `s_${n.replace(/[^\w]/g, '_')}`;
  return (
    '// Made by scripts/rule-index.mjs in the rulecad repository. Do not edit this file: run the script again after adding\n' +
    '// a set to @rulecad/rules.\n' +
    '//\n' +
    '// Every rule set @rulecad/fixings, @rulecad/frames and @rulecad/motors read, imported and handed to their catalogues\n' +
    '// (issue #509). Those packages load a set only when asked (await frames.load([...])), so a page that draws one slot\n' +
    '// nut fetches three sets, not three hundred. cad is not such a page: a design names its profiles, threads and motors\n' +
    "// as it runs (v.frames.profileModel('profile-2020-misumi-hfs5')), with no load step of its own, and cad's commands\n" +
    "// read whatever a project names. So every module of cad's that calls the three packages imports this one, and every\n" +
    '// design and command works as it did. A design may still call v.frames.load and the like: a set held already is not\n' +
    "// fetched again, and a name the package's index does not hold is refused, as it is anywhere. The sets are imported\n" +
    '// as written here, not awaited, so cad loads as it did wherever it is loaded (the sandbox, a browser, a loader\n' +
    '// without top-level await).\n' +
    "import { adoptRuleSets } from '@rulecad/fixings/internal';\n" +
    names.map((n) => `import ${id(n)} from '@rulecad/rules/${n}.mjs';\n`).join('') +
    '\n' +
    `adoptRuleSets([\n${names.map((n) => `  ${id(n)},\n`).join('')}]);\n`
  );
}

/**
 * The indexes (and cad's kit-sets.mjs) that read otherwise than they should: each with the text it should hold.
 * @returns {{ pkg: string, file: string, text: string }[]}
 */
export function outOfStep() {
  const sets = ruleSets();
  return [
    ...Object.keys(PACKAGES).map((pkg) => ({ pkg, file: indexFile(pkg), text: ruleIndex(pkg, sets) })),
    { pkg: 'cad', file: KIT_SETS, text: kitSets(sets) },
  ].filter((x) => !fs.existsSync(x.file) || fs.readFileSync(x.file, 'utf8').replace(/\r\n/g, '\n') !== x.text);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check'),
    wrong = outOfStep();
  for (const w of wrong) {
    if (check) console.error(`${path.relative(ROOT, w.file)}: out of step with @rulecad/rules`);
    else fs.writeFileSync(w.file, w.text);
  }
  if (check && wrong.length) {
    console.error('Run `node scripts/rule-index.mjs` to write the rule set indexes again, and commit them.');
    process.exit(1);
  }
  if (!check) console.error(`${wrong.length} rule set index${wrong.length === 1 ? '' : 'es'} written`);
}
