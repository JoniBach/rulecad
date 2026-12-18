// cad rules list and find: the kit's rule sets listed and searched from their files (issue #528), the README's table
// of them written from the same list, a misspelt set's name answered with the nearest and a few close ones (not all
// of them), and cad rules draw writing its drawing where the other commands write theirs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace } from './helpers.mjs';
import { tableIn, written } from '../../../scripts/rules-table.mjs';

const KIT = fileURLToPath(new URL('../../rules/', import.meta.url));
const kitSets = () =>
  fs
    .readdirSync(KIT)
    .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json'].includes(f))
    .map((f) => f.slice(0, -5))
    .sort();

test('cad rules list: every set of the kit, each with its part and what it is; a word and --part narrow it; --json', () => {
  const { cad, done } = workspace();
  try {
    const all = cad.json('rules', 'list', '--json');
    assert.deepEqual(all.map((s) => s.name).sort(), kitSets(), 'every set in the kit, once');
    const nema = all.find((s) => s.name === 'nema17');
    assert.equal(nema.part, 'motor');
    assert.match(nema.what, /NEMA 17/);
    assert.ok(nema.rules > 20, 'its rules counted');
    assert.equal(
      Object.values(nema.kinds).reduce((a, b) => a + b, 0),
      nema.rules,
      'each rule counted under its kind',
    );
    // printed: one line a set, its name, part and what it is, then how many
    const out = cad('rules', 'list');
    assert.match(out, /^nema17 {2}motor {2}.*NEMA 17/m);
    assert.match(out, new RegExp(`${all.length} rule sets`));
    // a word and a part
    const motors = cad.json('rules', 'list', 'nema', '--part', 'motor', '--json');
    assert.deepEqual(motors.map((s) => s.name).sort(), ['nema14', 'nema17']);
    const printed = cad('rules', 'list', 'nema', '--part', 'motor');
    assert.match(printed, /^nema14 {2}motor/m);
    assert.match(printed, /^nema17 {2}motor/m);
    assert.match(printed, /2 of \d+ rule sets/);
    // find is list with a word; the word is held to the name, the part and what the set says it is
    const profiles = cad.json('rules', 'find', '2020', '--part', 'profile', '--json');
    assert.ok(profiles.length >= 8, 'the 2020 profiles');
    assert.ok(profiles.every((s) => s.part === 'profile' && /2020/.test(s.name + s.what)));
    assert.ok(cad.json('rules', 'find', 'MISUMI', '--json').some((s) => s.name === 'slot-nut-6-misumi-m3-drop-in'));
    cad.refused(/usage: cad rules find <word>/, 'rules', 'find');
    // a part nobody has, and a word nothing matches: said, with what was meant
    cad.refused(/no rule set is of part "motr" \(did you mean "motor"\?\)/, 'rules', 'list', '--part', 'motr');
    cad.refused(/no rule set matches "nema71" \(did you mean "nema17"\?\)/, 'rules', 'list', 'nema71');
  } finally {
    done();
  }
});

test("cad rules list shows a workspace's own sets, and its copies of the kit's, as its own", () => {
  const { ws, cad, done } = workspace();
  try {
    fs.mkdirSync(path.join(ws, 'rules'));
    const set = (name, part) => ({
      _doc: `My own ${name}. Measured on the bench.`,
      name,
      ...(part ? { part } : {}),
      rules: { body_width: { value: 42, unit: 'mm', rule: 'Its width', kind: 'measured', checked: '2026-12-18' } },
    });
    fs.writeFileSync(path.join(ws, 'rules', 'mine.json'), JSON.stringify(set('mine', 'motor')));
    fs.writeFileSync(path.join(ws, 'rules', 'nema17.json'), JSON.stringify(set('nema17', 'motor')));
    const motors = cad.json('rules', 'list', '--part', 'motor', '--json');
    const mine = motors.find((s) => s.name === 'mine'),
      copy = motors.filter((s) => s.name === 'nema17');
    assert.equal(mine.own, true);
    assert.equal(mine.what, 'My own mine.');
    assert.deepEqual(mine.kinds, { measured: 1 });
    assert.equal(copy.length, 1, 'a copy is listed once, as the one a design reads');
    assert.equal(copy[0].own, true);
    assert.match(
      cad('rules', 'list', 'mine'),
      /^mine {2}motor {2}My own mine\. {2}1 rule: 1 measured {2}\(yours, in rules\/\)/m,
    );
  } finally {
    done();
  }
});

test("a misspelt set's name gets the nearest name and at most ten close ones, not every set in the kit", () => {
  const { ws, cad, done } = workspace();
  try {
    const out = cad.refused(/no rule set "2020-misumi-hfs5"/, 'rules', 'draw', '2020-misumi-hfs5');
    assert.match(out, /did you mean "profile-2020-misumi-hfs5"\?/);
    const close = out.match(/others close to it: ([^.]*)\./);
    assert.ok(close, `a short list of close names:\n${out}`);
    assert.ok(close[1].split(', ').length <= 9, `at most ten in all: ${close[1]}`);
    assert.ok(close[1].split(', ').includes('profile-2040-misumi-hfs5'), 'its neighbours in the series');
    assert.ok(out.length < 1000, `a short answer (${out.length} characters):\n${out}`);
    assert.match(out, /cad rules list/, 'and where to look for the rest');
    assert.equal(fs.existsSync(path.join(ws, '2020-misumi-hfs5.svg')), false);
    // one letter out: the one meant
    cad.refused(/no rule set "nema71" \(did you mean "nema17"\?\)/, 'rules', 'check', 'nema71');
    // nothing like it: no guess, still short
    const none = cad.refused(/no rule set "zzzzzzzzzzzz"/, 'rules', 'draw', 'zzzzzzzzzzzz');
    assert.doesNotMatch(none, /did you mean/);
    assert.ok(none.length < 400, none);
  } finally {
    done();
  }
});

test("cad rules draw writes its drawing in .preview/rules/, beside the other commands' pictures; --out still chooses", () => {
  const { ws, cad, done } = workspace();
  try {
    assert.match(cad('rules', 'draw', 'nema17'), /drew \.preview\/rules\/nema17\.svg/);
    assert.match(fs.readFileSync(path.join(ws, '.preview', 'rules', 'nema17.svg'), 'utf8'), /^<svg/);
    assert.equal(fs.existsSync(path.join(ws, 'nema17.svg')), false, 'not in the folder it was run from');
    cad('rules', 'draw', 'nema17', '--out', 'here.svg');
    assert.match(fs.readFileSync(path.join(ws, 'here.svg'), 'utf8'), /^<svg/);
  } finally {
    done();
  }
});

test("the README's table of rule sets is the one cad rules list gives: every set, its part and its count", () => {
  const readme = fs.readFileSync(path.join(KIT, 'README.md'), 'utf8');
  const now = tableIn(readme);
  assert.ok(now, 'the README has the table between its markers');
  assert.equal(now, written(), "the README's table is stale: run node scripts/rules-table.mjs");
  for (const name of kitSets()) assert.ok(now.includes(`| \`${name}\` |`), `${name} has a row`);
});
