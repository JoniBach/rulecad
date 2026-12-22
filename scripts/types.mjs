#!/usr/bin/env node
// Type declarations for editors (autocomplete, hover docs), made from the packages' JSDoc: <name>.d.mts beside each
// module. The code stays plain JavaScript; these are generated before publishing and never committed. First it copies
// the one Finding type into the packages that give findings (committed, unlike the declarations).
// Then it checks them as a user's project would read them: a strict TypeScript consumer of every export of every
// typed package, and the TypeScript examples in their READMEs, compiled with the declarations checked too (no
// --skipLibCheck); any error fails the run (scripts/types-consumer.mjs).
//   node scripts/types.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { shippedModules } from './shipped.mjs';
import { checkConsumer } from './types-consumer.mjs';

// The kit's one Finding type (scripts/finding-type.mjs) is copied into each package that gives findings, as
// finding-type.mjs beside its modules, so that every package has it without depending on another for it. The copies
// are committed and shipped; test/findings-shape.test.mjs fails when one differs from the source. A package that comes
// to declare findings is added here.
const FINDINGS = [
  'cad',
  'fea',
  'fixings',
  'flexures',
  'frames',
  'gears',
  'model-link',
  'motors',
  'pcb',
  'printcheck',
  'robots',
  'variables',
];
const findingType = fs.readFileSync(path.join('scripts', 'finding-type.mjs'), 'utf8');
for (const dir of FINDINGS) {
  const copy = path.join('packages', dir, 'finding-type.mjs');
  if (!fs.existsSync(copy) || fs.readFileSync(copy, 'utf8') !== findingType) {
    fs.writeFileSync(copy, findingType);
    console.log(`  ${copy} (copied from scripts/finding-type.mjs)`);
  }
}

const TYPED = [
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
];
for (const dir of TYPED) {
  // every module the package ships (its main entry, what that imports, and extras under their own paths such as fea's ./threads)
  const modules = shippedModules(path.join('packages', dir)).map((f) => path.join('packages', dir, f)),
    folder = path.join('packages', dir);
  for (const stale of fs.readdirSync(folder)) if (stale.endsWith('.d.mts')) fs.rmSync(path.join(folder, stale)); // a stale declaration beside a module it imports would be read as input
  execFileSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc',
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
      '--outDir',
      folder,
    ],
    { stdio: 'inherit' },
  );
  for (const m of modules) {
    const made = m.replace(/\.mjs$/, '.d.mts');
    if (!fs.existsSync(made)) throw new Error(`${made} wasn't made`);
    const { files } = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8')),
      name = path.basename(made);
    if (!files.includes(name) && !files.includes('*.d.mts'))
      throw new Error(
        `${made} isn't in ${folder}/package.json's files (by name or *.d.mts), so it wouldn't be published`,
      );
    console.log(`  ${made}`);
  }
}

// Making a declaration only proves the compiler can write one (it is made with --skipLibCheck, as each package's are
// made apart from the rest): a strict consumer reading them all proves they can be used.
const consumer = checkConsumer(process.cwd(), TYPED);
if (!consumer.ok) {
  console.error(consumer.output);
  console.error(
    `The declarations above do not compile in a strict TypeScript project (${consumer.files.join(', ')}): ` +
      'put right the JSDoc they are made from (a type named that does not exist, or an option a function reads ' +
      'that its @param leaves out) and run npm run types again.',
  );
  process.exit(1);
}
console.log(`  a strict consumer of every typed package compiles (${consumer.files.join(', ')})`);
