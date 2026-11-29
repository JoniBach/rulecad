// simulate()'s documentation says only what it reads: lamina reads the hand's force (spec.physics.force) itself, so
// simulate has no force option, and its JSDoc is written once, just above it (an editor shows the block nearest the
// function, and the types are made from it).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../physics.mjs', import.meta.url), 'utf8');

/** The JSDoc block just above `export function <name>`. */
function docOf(name) {
  const at = source.indexOf(`export function ${name}(`);
  assert.ok(at > 0, `physics.mjs exports ${name}`);
  const before = source.slice(0, at).trimEnd();
  assert.ok(before.endsWith('*/'), `${name} has a JSDoc block just above it`);
  return { doc: before.slice(before.lastIndexOf('/**')), line: source.slice(at, source.indexOf('\n', at)) };
}

test('simulate: neither its JSDoc nor its options list a force it never reads', () => {
  const { doc, line } = docOf('simulate');
  assert.doesNotMatch(doc, /\bforce\b/, 'the JSDoc lists no force option');
  assert.doesNotMatch(line, /\bforce\b/, 'the options take no force');
});

test("simulate's JSDoc is written once, not also left above systemOf", () => {
  const blocks = source.match(/\/\*\*[\s\S]*?\*\//g) ?? [];
  assert.equal(blocks.filter((b) => /The mechanism, solved through its sequence/.test(b)).length, 1);
  assert.doesNotMatch(source, /\*\/\s*\/\*\*/, 'no JSDoc block is followed straight by another');
});
