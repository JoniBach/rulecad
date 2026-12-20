// Every rule set the kit carries can be read from an expression by its name as written (28byj48.shaft_diameter,
// pla-prusament.strength_z), its rules resolve with nothing kept as text that reads as an expression, and no two files
// have names that an expression would read as one (a-b.json and a_b.json): issue #539.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { resolve } from '@rulecad/variables';

const root = fileURLToPath(new URL('../../../', import.meta.url));
// The folders of rule sets: the published ones, and those the examples and the machine templates carry beside them
const folders = [
  'packages/rules',
  ...['examples', 'packages/create-rulecad/machines'].flatMap((top) =>
    fs
      .readdirSync(root + top)
      .filter((e) => fs.existsSync(`${root}${top}/${e}/rules`))
      .map((e) => `${top}/${e}/rules`),
  ),
];
const setsIn = (folder) =>
  fs
    .readdirSync(root + folder)
    .filter((f) => f.endsWith('.json') && f !== 'vocabulary.json' && f !== 'package.json')
    .map((f) => ({ file: `${folder}/${f}`, name: f.replace(/\.json$/, '') }));
const read = (file) => JSON.parse(fs.readFileSync(root + file, 'utf8'));

test('no two rule files read as one name in an expression (a _ reads as a -)', () => {
  const published = setsIn('packages/rules');
  for (const folder of folders) {
    // (a workspace copies the published sets it uses into its rules/ folder, beside its own)
    const all = [...new Map([...published, ...setsIn(folder)].map((s) => [s.name, s])).values()],
      seen = new Map();
    for (const s of all) {
      const key = s.name.replace(/_/g, '-');
      assert.ok(!seen.has(key), `${s.file} and ${seen.get(key)} read as one name in an expression`);
      seen.set(key, s.file);
    }
  }
});

test('every rule set in the kit resolves, and is read from an expression by its name as written', () => {
  let count = 0;
  for (const folder of folders)
    for (const { file, name } of setsIn(folder)) {
      const set = read(file);
      if (!set.rules) continue; // (not a rule set)
      // (with the other sets its rules read, x1c.layer, as a design that uses it names them too, anywhere in an expression: face + gearbox.bridge_low)
      const others = [...JSON.stringify(set.rules).matchAll(/(?<![\w.-])([a-z][\w-]*)\.[a-z_]/gi)]
          .map((m) => m[1])
          .filter(
            (n) =>
              n !== name &&
              setsIn(folder)
                .concat(setsIn('packages/rules'))
                .some((s) => s.name === n),
          ),
        uses = [name, ...new Set(others)],
        load = (n) => read(setsIn(folder).find((s) => s.name === n)?.file ?? `packages/rules/${n}.json`);
      const { values } = resolve({ uses }, { sets: { [name]: set }, load });
      const rule = Object.keys(set.rules).find((r) => typeof values[set.name || name][r] === 'number');
      if (!rule) continue; // (a set of names alone: nothing to work out with)
      const got = resolve({ uses, variables: { x: { value: `${name}.${rule} * 1` } } }, { sets: { [name]: set }, load })
        .values.x;
      assert.equal(got, values[set.name || name][rule], `${file}: ${name}.${rule}`);
      count++;
    }
  assert.ok(count > 250, `${count} rule sets read`);
  // the two the review named: a set that starts with a digit, and one with hyphens
  const stepper = read('packages/rules/28byj48.json');
  assert.equal(
    resolve(
      { uses: ['28byj48'], variables: { x: { value: '28byj48.shaft_diameter' } } },
      { sets: { '28byj48': stepper } },
    ).values.x,
    stepper.rules.shaft_diameter.value,
  );
  const pla = read('packages/rules/pla-prusament.json');
  assert.equal(
    resolve(
      { uses: ['pla-prusament'], variables: { x: { value: 'pla-prusament.strength_z' } } },
      { sets: { 'pla-prusament': pla } },
    ).values.x,
    pla.rules.strength_z.value,
  );
});
