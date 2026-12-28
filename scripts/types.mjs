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
import { shippedMatcher } from './shipped.mjs';
import { checkConsumer } from './types-consumer.mjs';
import { TYPED, anyInDeclaration, checkAny, declarationModules, declarationsIn, tscArgs } from './types-guard.mjs';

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

for (const dir of TYPED) {
  const folder = path.join('packages', dir),
    json = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8')),
    modules = declarationModules(folder).map((f) => path.join(folder, f));
  const plain = new Set(declarationsIn(folder, '.d.ts'));
  for (const stale of declarationsIn(folder)) fs.rmSync(stale); // a stale declaration beside a module it imports would be read as input
  execFileSync(process.execPath, tscArgs('node_modules/typescript/bin/tsc', modules, folder, folder), {
    stdio: 'inherit',
  });
  // (the compiler writes a .d.ts for a plain .js module that one loads, as pcb loads its vendored Gerber writer: that
  // is someone else's code, shipped as published, so what it wrote there goes)
  for (const made of declarationsIn(folder, '.d.ts')) if (!plain.has(made)) fs.rmSync(made);
  const ships = shippedMatcher(json);
  for (const m of modules) {
    const made = m.replace(/\.mjs$/, '.d.mts');
    if (!fs.existsSync(made)) throw new Error(`${made} wasn't made`);
    if (!ships(path.relative(folder, made).split(path.sep).join('/')))
      throw new Error(
        `${made} isn't in ${folder}/package.json's files (by name, folder or pattern), so it wouldn't be published`,
      );
    console.log(`  ${made}`);
  }
}

// No exported function may come out with `any` as a whole parameter or return type, beyond those listed when the
// guard came in (scripts/types-any-allowed.json, issue #463): a JSDoc block that has come away from its function, or a
// function given none, is what makes one.
const ALLOWED = path.join('scripts', 'types-any-allowed.json');
const found = TYPED.flatMap((dir) =>
  declarationsIn(path.join('packages', dir))
    .sort()
    .flatMap((f) => anyInDeclaration(fs.readFileSync(f, 'utf8'), f.split(path.sep).join('/'))),
);
const any = checkAny(found, JSON.parse(fs.readFileSync(ALLOWED, 'utf8')));
if (!any.ok) {
  if (any.added.length)
    console.error(
      `These exported functions come out as \`any\` in a whole parameter or return type:\n  ${any.added.join('\n  ')}\n` +
        'Give each a JSDoc block right above it with a @param for each parameter and a @returns (a comment or a const ' +
        'between the block and its function cuts it off), then run npm run types again.',
    );
  if (any.gone.length)
    console.error(
      `These are typed now, so take them off ${ALLOWED} (the list only shrinks):\n  ${any.gone.join('\n  ')}`,
    );
  process.exit(1);
}
console.log(`  no new \`any\` in an exported function (${found.length} left from before, listed in ${ALLOWED})`);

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
