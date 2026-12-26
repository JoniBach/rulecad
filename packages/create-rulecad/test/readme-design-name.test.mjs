// The design a new workspace's README suggests making is not one the tutorial makes (issue #883): it suggested
// home/hook, and the tutorial, followed next, wrote its own home/hook over the maker's design.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const newIn = (text) => [...text.matchAll(/^npx cad new (\S+)/gm)].map((m) => m[1]);

test("the template README's suggested design is not one TUTORIAL.md or EXAMPLES.md makes", () => {
  const suggested = newIn(read('../template/README.md'));
  assert.ok(suggested.length >= 1, 'the README suggests a design to make');
  for (const doc of ['TUTORIAL.md', 'EXAMPLES.md']) {
    const text = read(`../../cad/${doc}`);
    // a design is made by cad new, or by a block named for its file (```json projects/home/objects/screw.json)
    const files = [...text.matchAll(/^```\S+ projects\/([^/\s]+)\/(?:objects|assemblies)\/([^/\s]+)\.\w+$/gm)];
    const made = new Set([...newIn(text), ...files.map((m) => `${m[1]}/${m[2]}`)]);
    assert.ok(made.size >= 3, `${doc} makes designs (${[...made].join(', ')})`);
    for (const name of suggested) assert.ok(!made.has(name), `${doc} makes ${name}, which the README suggests`);
  }
});
