// cad's tests of drafts in cad rules check: figures cad measure read off a model are estimates that warn until they are
// renamed, --rules needs --source, and a draft left as it was written fails (issue #387). The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, railPart, CAD } from './helpers.mjs';

// The helpers' rail part as a binary STL: plate, key, notch, key, plate along x
async function railStl(file) {
  const tris = await railPart(),
    bin = Buffer.alloc(84 + tris.length * 50);
  bin.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) =>
    t.forEach((v, j) => v.forEach((x, k) => bin.writeFloatLE(x, 84 + i * 50 + 12 + j * 12 + k * 4))),
  );
  fs.writeFileSync(file, bin);
}
const read = (ws, set) => JSON.parse(fs.readFileSync(path.join(ws, 'rules', `${set}.json`), 'utf8'));
const write = (ws, set, json) => fs.writeFileSync(path.join(ws, 'rules', `${set}.json`), JSON.stringify(json, null, 2));
const draftsOf = (findings) => findings.filter((x) => x.code === 'rules.draft');
// cad rules check <set> --json: the set's findings, the exit status held to them (1 when one fails, else 0)
const checked = (cad, set) => {
  const r = cad.run('rules', 'check', set, '--json'),
    { findings } = JSON.parse(r.stdout)[0];
  assert.equal(r.status, findings.some((x) => x.level === 'fail') ? 1 : 0, `cad rules check ${set}'s exit status`);
  return findings;
};

test('cad measure --rules: needs --source, writes estimates, and rules check warns of each placeholder name until it is renamed', async () => {
  const { ws, cad, done } = workspace();
  try {
    await railStl(path.join(ws, 'rail.stl'));
    // no --source: refused, and nothing written
    cad.refused(/--rules needs --source/, 'measure', 'rail.stl', '--no-pictures', '--rules', 'rail');
    assert.equal(fs.existsSync(path.join(ws, 'rules', 'rail.json')), false);
    cad.refused(/--rules needs --source/, 'measure', 'rail.stl', '--no-pictures', '--rules', 'rail', '--source', ' ');
    const said = cad('measure', 'rail.stl', '--no-pictures', '--rules', 'rail', '--source', 'https://example.com/rail');
    assert.match(said, /kind estimate: rename them/);
    const set = read(ws, 'rail');
    for (const [k, r] of Object.entries(set.rules)) {
      assert.equal(r.kind, 'estimate', `${k} is an estimate, read off someone else's model`);
      assert.equal(r.source, 'https://example.com/rail', `${k} says where it was read`);
    }
    // it passes, but says every placeholder name that is left, by name
    const findings = checked(cad, 'rail'),
      [draft] = draftsOf(findings);
    assert.equal(draft?.level, 'warn', 'a measured placeholder warns');
    assert.deepEqual(draft.refs.rules, Object.keys(set.rules));
    assert.match(cad('rules', 'check', 'rail'), /WARN .*placeholder names cad measure gave them.*\(rules\.draft\)/);
    // renamed for what they are, and checked: nothing left to say
    const renamed = { ...set, rules: { rail_length: { ...set.rules.size_x, kind: 'measured' } } };
    write(ws, 'rail', renamed);
    assert.deepEqual(draftsOf(checked(cad, 'rail')), []);
    // renamed but still an estimate: the name is no longer a placeholder, so it is not said either
    renamed.rules.rail_length.kind = 'estimate';
    write(ws, 'rail', renamed);
    assert.deepEqual(draftsOf(checked(cad, 'rail')), []);
  } finally {
    done();
  }
});

test('cad rules check fails a draft left as it was written, and warns of one partly filled', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('rules', 'draft', 'profile', 'mine');
    const untouched = cad.refused('rules.draft', 'rules', 'check', 'mine');
    assert.match(untouched, /FAIL {2}every figure it needs is still the draft's/);
    assert.match(untouched, /0 of 1 rule sets pass/);
    const [draft] = draftsOf(checked(cad, 'mine'));
    assert.equal(draft.level, 'fail');
    // one required figure filled from the sheet: a warning, naming the rest, and it passes
    const set = read(ws, 'mine');
    Object.assign(set.rules.width, {
      value: 20,
      kind: 'spec',
      source: 'Maker catalogue, page 4',
      checked: '2026-11-20',
    });
    write(ws, 'mine', set);
    const partly = checked(cad, 'mine'),
      [left] = draftsOf(partly);
    assert.equal(left.level, 'warn');
    assert.ok(!left.refs.rules.includes('width'));
    assert.ok(!partly.some((x) => x.level === 'fail' && x.code === 'rules.draft'));
    // a draft from a PDF's text, untouched, is placeholders too
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>stream\nBT (Shaft 5 mm, torque 0.59 N m) Tj ET\nendstream\nendobj\n');
    fs.writeFileSync(path.join(ws, 'sheet.pdf'), pdf);
    cad('rules', 'draft', 'sheet', '--from', 'sheet.pdf');
    cad.refused(/FAIL {2}every figure it needs is still the draft's/, 'rules', 'check', 'sheet');
    // a part's set with no rules at all is said to have none, not taken for a draft (nor a crash looking for one)
    write(ws, 'bare', { name: 'bare', part: 'motor' });
    cad.refused(/FAIL {2}it has no rules {2}\(rules\.shape\)/, 'rules', 'check', 'bare');
  } finally {
    done();
  }
});

test('the rules schema asks every rule and variant for its kind, source and checked date; a design using a set without them is warned, as cad rules check fails it', async () => {
  const { validate, schema, ruleSetSchemaFindings } = await import('../lib/schema.mjs');
  const kit = (name) => JSON.parse(fs.readFileSync(new URL(`../rules/${name}.json`, CAD), 'utf8'));
  const problems = (set) => validate(set, schema('rules')).map((x) => `${x.path}: ${x.message}`);
  for (const name of ['nema17', 'm3', 'pla', 'supply-24v', 'rail-mgn12'])
    assert.deepEqual(problems(kit(name)), [], name);
  const m3 = kit('m3');
  delete m3.rules.clearance.kind;
  delete m3.rules.pitch.source;
  delete m3.rules.tap_drill.checked;
  m3.rules.head.kind = 'guess';
  m3.rules.head.checked = '6 March';
  m3.rules.head.source = ' ';
  const [first] = Object.keys(m3.variants);
  delete m3.variants[first].checked;
  m3.variants[first].kind = 'hunch';
  assert.deepEqual(problems(m3).sort(), [
    'rules.clearance: needs "kind"',
    `rules.head.checked: "6 March" isn't in the expected form: the day it was last checked against its source, YYYY-MM-DD`,
    'rules.head.kind: should be one of "measured", "spec", "community", "default", "derived", "estimate" (got "guess")',
    `rules.head.source: " " isn't in the expected form: where it comes from: a datasheet and its page, a standard, a measurement (not blank)`,
    'rules.pitch: needs "source"',
    'rules.tap_drill: needs "checked"',
    `variants.${first}.kind: should be one of "measured", "spec", "community", "default", "derived", "estimate" (got "hunch")`,
    `variants.${first}: needs "checked"`,
  ]);
  // in cad check of a design that uses it, what is missing of its trace warns; a stray field still fails, as before
  m3.rules.clearance.colour = 'red';
  const levels = ruleSetSchemaFindings(m3, 'rules/m3.json').map((x) => `${x.level} ${x.refs.path}`);
  assert.ok(levels.includes('warn rules.clearance') && levels.includes(`warn variants.${first}`), levels.join('; '));
  assert.ok(levels.includes('fail rules.clearance.colour'), levels.join('; '));
});
