// The launcher project names the plastic and the strain limit its in-line action, the one it leads with, is built to
// (issue #882). The project said PLA and its README a 2% limit, both the old pinned-cartridge pistol's, so a reader of
// either was told the wrong plastic. The pistol's own objects stay the PLA records they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { shaped } from '../examples/bench/projects/launcher/objects/inline-spring.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const HOME = 'examples/bench/projects/launcher';
const json = (f) => JSON.parse(read(f));

test("the launcher's project prints in its in-line action's plastic", () => {
  const inline = json(`${HOME}/objects/inline.json`).material;
  assert.equal(inline, 'PETG');
  assert.equal(json(`${HOME}/project.json`).material, inline);
  for (const o of ['action', 'barrel', 'disc', 'frame', 'magazine', 'pin', 'sled'])
    assert.equal(json(`${HOME}/objects/${o}.json`).material, 'PLA', `${o} is the pistol's, printed in PLA`);
});

test("the README gives the in-line action's strain limit, from PETG's rules, and says whose the 2% is", () => {
  const petg = json('packages/rules/petg.json').rules;
  const { safety } = json(`${HOME}/objects/inline.json`).variables;
  const limit = petg.strength.value / petg.modulus.value / safety.value;
  assert.ok(Math.abs(JSON.parse(shaped.job).limit - limit) < 1e-9, 'the springs were shaped to that limit');
  const words = read(`${HOME}/README.md`).replace(/\s+/g, ' ');
  const percent = (limit * 100).toFixed(2);
  assert.ok(
    words.includes(`The in-line action prints in PETG, whose limit is ${percent}%`),
    `the README gives ${percent}%`,
  );
  assert.ok(!words.includes('- `strain_limit` is 2%'), "the pistol's 2% is not given as the launcher's");
});
