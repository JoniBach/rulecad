// Seeded defects for the edit commands (issue #390): cad set, cad add, cad new and cad move, each given an edit that is
// wrong in one way and refused by its code, with nothing written. The edit that is right, beside each, must go through.
// Three refusals no command line can reach (an unknown kind of entry, an edit that would break the file's JSON, a path
// through something that is not an object) are held at the library itself, in a workspace of their own.
// scripts/check-codes.mjs lists every finding code cad gives that still has no such case. The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, CAD } from './helpers.mjs';

// A run that must be refused, and its error as --json prints it ({ code, message })
const refused = (r) => {
  assert.notEqual(r.status, 0, `an edit that should be refused went through:\n${r.out}`);
  assert.ok(r.json?.error, `the refusal printed no error:\n${r.out}`);
  return r.json.error;
};

test('cad set, add, new and move refuse a wrong edit by its code and write nothing; the right edit beside each goes through', () => {
  const { ws, cad, done } = workspace();
  const file = (f) => path.join(ws, 'projects', f),
    read = (f) => fs.readFileSync(file(f), 'utf8');
  try {
    cad('new', 'home/tray');
    cad('new', 'home/pair', '--assembly');
    cad('add', 'item', 'home/pair', '--id', 'a', '--object', 'tray');
    cad('add', 'item', 'home/pair', '--id', 'b', '--object', 'tray', '--at', '100,0,0');
    const pair = read('home/assemblies/pair.json'),
      tray = read('home/objects/tray.json');

    // an assembly that is not there
    let e = refused(cad.run('add', 'item', 'home/missing', '--id', 'a', '--object', 'tray', '--json'));
    assert.equal(e.code, 'assembly.missing');
    // a project that is not there
    e = refused(cad.run('set', 'nope', 'title=A shelf', '--json'));
    assert.equal(e.code, 'project.missing');
    // an id the assembly has already
    e = refused(cad.run('add', 'item', 'home/pair', '--id', 'a', '--object', 'tray', '--json'));
    assert.equal(e.code, 'edit.duplicate');
    // a fasten with no screw, and a new variable with no rule
    e = refused(cad.run('add', 'fasten', 'home/pair', '--through', 'a', '--into', 'b', '--at', 'a.top', '--json'));
    assert.equal(e.code, 'edit.incomplete');
    e = refused(cad.run('set', 'home/tray', 'extra=1', '--new', '--json'));
    assert.equal(e.code, 'edit.incomplete');
    // a value outside the variable's range
    e = refused(cad.run('set', 'home/tray', 'width=-5', '--json'));
    assert.equal(e.code, 'set.range', 'out of range has one code, the one cad check --set gives (issue #504)');
    // a value that starts like JSON and is not
    e = refused(cad.run('set', 'home/pair', 'title={nope', '--json'));
    assert.equal(e.code, 'edit.value');
    // a value the schema refuses (a title is text)
    e = refused(cad.run('set', 'home/pair', 'title=5', '--json'));
    assert.equal(e.code, 'schema');
    // no holes fit to put a fasten in place of
    e = refused(cad.run('add', 'fasten', 'home/pair', '--from-fits', '--json'));
    assert.equal(e.code, 'edit.nothing');
    // an assembly of a kind other than fit
    e = refused(cad.run('new', 'home/arm', '--assembly', '--kind', 'mechanism', '--json'));
    assert.equal(e.code, 'edit.kind');
    assert.equal(fs.existsSync(file('home/assemblies/arm.json')), false);
    assert.equal(read('home/assemblies/pair.json'), pair, 'nothing written to the assembly');
    assert.equal(read('home/objects/tray.json'), tray, 'nothing written to the object');

    // an id two lists share, then a joint given to cad move
    cad('add', 'joint', 'home/pair', '--id', 'a', '--type', 'fixed', '--parent', 'b.top', '--child', 'a.bottom');
    e = refused(cad.run('set', 'home/pair', 'a.at=[1,0,0]', '--json'));
    assert.equal(e.code, 'edit.ambiguous');
    cad('set', 'home/pair', 'items.0.at=[1,0,0]'); // (the same edit, said which)
    cad('set', 'home/pair', 'joints.0.id=hold');
    e = refused(cad.run('move', 'home/pair', 'hold', '--at', '1,2,3', '--json'));
    assert.equal(e.code, 'edit.move');
    cad('move', 'home/pair', 'b', '--at', '120,0,0');

    // a beam a generated frame makes, which is not in the file to change
    cad(
      'new',
      'frm/box',
      '--assembly',
      '--frame',
      'box',
      '--inside',
      '300,300,300',
      '--profile',
      '2020-misumi-hfs5',
      '--join',
      'blind',
    );
    e = refused(cad.run('set', 'frm/box', 'x1.roll=90', '--json'));
    assert.equal(e.code, 'edit.generated');

    // a file that is not JSON: refused, read or edited
    fs.writeFileSync(file('home/project.json'), '{bad');
    e = refused(cad.run('set', 'home', 'title=A shelf', '--json'));
    assert.equal(e.code, 'json');
    assert.equal(read('home/project.json'), '{bad');
  } finally {
    done();
  }
});

test('the edits no command line reaches are refused by their code: an unknown kind of entry, JSON the edit would break, a path through a value', async () => {
  const { ws, cad, done } = workspace();
  const was = process.cwd();
  try {
    cad('new', 'home/tray');
    cad('new', 'home/pair', '--assembly');
    process.chdir(ws); // (the workspace is the folder cad runs in)
    const { addToAssembly, setInAssembly } = await import(new URL('./lib/edit.mjs', CAD).href);
    const { setAt, appendAt } = await import(new URL('./lib/jsonedit.mjs', CAD).href);
    const before = fs.readFileSync(path.join(ws, 'projects/home/assemblies/pair.json'), 'utf8');
    assert.throws(() => addToAssembly('home/pair', 'thing', { id: 'x' }), { code: 'edit.what' });
    assert.ok(addToAssembly('home/pair', 'item', { id: 'x', object: 'tray' }, { dryRun: true }).findings.length);
    // (a value with nothing in it is no JSON: the edit is refused before it is written)
    assert.throws(() => setInAssembly('home/pair', { title: undefined }), { code: 'edit.broken' });
    assert.equal(setInAssembly('home/pair', { title: 'A pair' }, { dryRun: true }).written, false);
    assert.equal(fs.readFileSync(path.join(ws, 'projects/home/assemblies/pair.json'), 'utf8'), before);
    // a key added under a number, and an entry added to what is not a list
    assert.throws(() => setAt('{ "a": 1 }', ['a', 'b'], 2), { code: 'edit.path' });
    assert.throws(() => appendAt('{ "a": 1 }', ['a'], 2), { code: 'edit.path' });
    assert.deepEqual(JSON.parse(setAt('{ "a": {} }', ['a', 'b'], 2)), { a: { b: 2 } });
  } finally {
    process.chdir(was);
    done();
  }
});
