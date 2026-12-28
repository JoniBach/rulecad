// No package says another's refusal again by taking its words apart with a regular expression (issue #482). A caught
// refusal leads with the name of the function that refused ("nutFor: no M8 nut ..."); a caller that says it under its
// own name takes that off with reason(e, 'nutFor') and refuses again with passOn, which keeps the code
// (@rulecad/fixings/internal, and cad's lib/helpers.mjs). A replace() of a name at the front of a message fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, packageSources } from '../scripts/codes.mjs';

// `message`, then with no other call between them a .replace whose pattern is one word, or a choice of words, at the
// start of the text and a colon: /^nutFor: /, /^(plate|bracket): /, /^\w+: /, /^magnet\w*: /, /^[^:]*: /
const STRIPS = /\bmessage\b[^;(]*?\.replace\(\s*\/\^(?:\(?(?:\w|\\w|[|+*])+\)?|\[\^:\][+*]): \//g;

test('the pattern finds the ways a name was stripped, and passes over other rewrites', () => {
  const finds = (s) => [...s.matchAll(STRIPS)].length;
  for (const s of [
    "String(e.message).replace(/^nutFor: /, '')",
    "String(e?.message ?? e).replace(\n  /^(plate|bracket): /, '')",
    "e.message.replace(/^\\w+: /, '')",
    "e.message.replace(/^magnet\\w*: /, '')",
    "String(e.message).replace(/^[^:]*: /, '')",
  ])
    assert.equal(finds(s), 1, s);
  // (a quoted name a rule's own check leads with, and words of the caller's own)
  for (const s of ['e.message.replace(/^"[^"]*": /, \'\')', "e.message.replace(/^not changed: /, 'not made: ')"])
    assert.equal(finds(s), 0, s);
});

test('no shipped module strips a function name from a caught refusal with a regular expression', () => {
  const found = [];
  for (const files of packageSources().values())
    for (const file of files)
      for (const m of fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(STRIPS))
        found.push(`${file}: ${m[0].replace(/\s+/g, ' ')}`);
  assert.deepEqual(found, []);
});
