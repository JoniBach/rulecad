// What every package gives to be imported, entry by entry (issue #491, review finding architecture-15). In November
// 2026 the packages' entries gave 858 names between them, some of them helpers that became public by accident
// (flexures' need, robots' refuse and zeros): each such name is one a design can come to rely on, and so one the kit
// has to keep. This test holds every entry and subpath of every package to the names listed in entry-names.json, so a
// name added or taken away is a choice made on purpose and seen in review, never a side effect of moving code.
//
// When you add or take away an export on purpose, write the list again and read its difference before committing:
//   RULECAD_WRITE_ENTRY_NAMES=1 node --test test/entry-names.test.mjs
// A name taken away is a change for anyone upgrading: say so in the package's change note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, entries } from './browser-promise.mjs';

const LIST = path.join(ROOT, 'test', 'entry-names.json');

// Every package's entries, as a program would import them, with the names each gives, A to Z
async function now() {
  const out = {};
  const packages = fs
    .readdirSync(path.join(ROOT, 'packages'))
    .filter((p) => fs.existsSync(path.join(ROOT, 'packages', p, 'package.json')))
    .sort();
  for (const p of packages)
    for (const { name, file } of entries(p)) {
      if (!file.endsWith('.mjs')) continue; // (a package that is a command, or only a site, offers nothing to import)
      const mod = await import(pathToFileURL(path.join(ROOT, 'packages', p, file)).href);
      out[name] = Object.keys(mod).sort();
    }
  return out;
}

test('every entry of every package gives exactly the names listed in entry-names.json', async () => {
  const found = await now();
  if (process.env.RULECAD_WRITE_ENTRY_NAMES) fs.writeFileSync(LIST, `${JSON.stringify(found, null, 2)}\n`);
  const listed = JSON.parse(fs.readFileSync(LIST, 'utf8'));
  const changes = [];
  for (const entry of new Set([...Object.keys(listed), ...Object.keys(found)])) {
    if (!(entry in found)) changes.push(`${entry}: listed, but no package has this entry now`);
    else if (!(entry in listed)) changes.push(`${entry}: a new entry, not listed`);
    else {
      const added = found[entry].filter((n) => !listed[entry].includes(n)),
        gone = listed[entry].filter((n) => !found[entry].includes(n));
      if (added.length) changes.push(`${entry}: exports ${added.join(', ')}, not listed`);
      if (gone.length) changes.push(`${entry}: no longer exports ${gone.join(', ')}`);
    }
  }
  assert.deepEqual(
    changes,
    [],
    'what the packages export has changed. If you meant it, write the list again ' +
      '(RULECAD_WRITE_ENTRY_NAMES=1 node --test test/entry-names.test.mjs), and say in the change note what a design ' +
      'that used a name taken away should use now',
  );
});

test('the list names every entry once, its names A to Z', () => {
  const listed = JSON.parse(fs.readFileSync(LIST, 'utf8'));
  for (const [entry, names] of Object.entries(listed)) {
    assert.deepEqual(names, [...names].sort(), `${entry}: the names are kept A to Z`);
    assert.equal(new Set(names).size, names.length, `${entry}: a name is listed twice`);
  }
});
