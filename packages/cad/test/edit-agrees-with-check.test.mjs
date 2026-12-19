// cad's edit commands refuse what the next cad check would refuse (issue #529): a value that is no number, a rule its
// set does not have or a set the assembly does not use, an object that is not in the project, and what the build's own
// first steps refuse (a guide's stretch past its beam's end), each named with the file and the place in it, with
// nothing written. cad new --assembly writes the project's printer in uses, cad add pose takes id= for its name, cad
// remove takes an object's variable out, and the README's block of edit commands, replayed, ends in assemblies that
// pass cad check. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, CAD } from './helpers.mjs';
import { fileURLToPath } from 'node:url';

// A run that must be refused: its error as --json prints it, which names the file and the place in it
const refused = (r, code) => {
  assert.notEqual(r.status, 0, `an edit that should be refused went through:\n${r.out}`);
  const e = r.json?.error;
  assert.ok(e, `the refusal printed no error:\n${r.out}`);
  assert.equal(e.code, code, r.out);
  assert.ok(e.file && e.path, `the refusal names its file and place: ${JSON.stringify(e)}`);
  return e;
};

test('cad set and cad add refuse a number the build cannot read, and a guide the build refuses, naming the file and place', () => {
  const { ws, cad, done } = workspace();
  const box = path.join(ws, 'projects/bench/assemblies/box.json'),
    read = () => fs.readFileSync(box, 'utf8');
  try {
    cad('new', 'bench', '--printer', 'x1c');
    cad(
      'new',
      'bench/box',
      '--assembly',
      '--frame',
      'box',
      '--inside',
      '300,300,350',
      '--profile',
      '2020-misumi-hfs5',
      '--join',
      'blind',
    );
    cad(
      'add',
      'guide',
      'bench/box',
      '--kind',
      'rail',
      'rail=rail-mgn12',
      'carriage=MGN12H',
      'on=x3.top',
      'from=25',
      'length=250',
    );
    cad('add', 'load', 'bench/box', '--mass', '5', '--at', 'x3.top@50%');
    const kept = read();
    // the schema's bounds: a rail's carriages, a mass above 0
    let e = refused(cad.run('set', 'bench/box', 'guides.0.carriages=99', '--json'), 'schema');
    assert.match(e.path, /guides\[0\]\.carriages/);
    e = refused(cad.run('set', 'bench/box', 'loads.0.mass=-8', '--json'), 'schema');
    assert.match(e.path, /loads\[0\]\.mass/);
    // a mass that is no number and names nothing: the build reads it as a name, and there is none
    e = refused(cad.run('set', 'bench/box', 'loads.0.mass=abc', '--json'), 'edit.rule');
    assert.equal(e.path, 'loads.0.mass');
    assert.match(e.message, /"abc": no item or rule set "abc"/);
    // a rule its set does not have, with the name meant; and one that works out below the schema's bound
    e = refused(cad.run('set', 'bench/box', 'loads.0.mass=printer.lyer', '--json'), 'edit.rule');
    assert.match(e.message, /printer has no rule "lyer" \(did you mean "layer"\?\)/);
    e = refused(cad.run('set', 'bench/box', 'loads.0.mass=0 - printer.layer', '--json'), 'edit.rule');
    assert.match(e.message, /should be more than 0/);
    assert.match(
      cad('set', 'bench/box', 'loads.0.mass=printer.layer * 20', '--dry-run'),
      /would be set loads\.0\.mass/,
    );
    // what the build's own first step refuses: a guide's stretch past its beam's end
    e = refused(cad.run('set', 'bench/box', 'guides.0.length=400', '--json'), 'edit.build');
    assert.equal(e.path, 'guides.0');
    assert.match(e.message, /the rail runs from 25 to 425 mm along x3, which is 300 mm long/);
    // and taking out the rule set the mass reads leaves it naming a set the assembly does not use
    cad('set', 'bench/box', 'loads.0.mass=printer.layer * 20');
    e = refused(cad.run('set', 'bench/box', 'uses=[]', '--json'), 'edit.rule');
    assert.equal(e.path, 'loads.0.mass');
    assert.match(e.message, /no item or rule set "printer"/);
    assert.equal(JSON.parse(read()).loads[0].mass, 'printer.layer * 20', 'nothing written by the refusals');
    assert.notEqual(read(), kept, 'the edits that pass are written');
  } finally {
    done();
  }
});

test('cad add item refuses an object the project does not have, naming the one meant; cad new --assembly uses the printer, so a fit reads its rules', () => {
  const { ws, cad, done } = workspace();
  const file = (f) => path.join(ws, 'projects', f);
  try {
    cad('new', 'boardbox/base');
    // the printer the project prints on is in uses, as the template's assemblies have it
    cad('new', 'boardbox/case', '--assembly');
    assert.deepEqual(JSON.parse(fs.readFileSync(file('boardbox/assemblies/case.json'), 'utf8')).uses, ['printer']);
    let e = refused(
      cad.run('add', 'item', 'boardbox/case', '--id', 'b2', '--object', 'bsae', '--dry-run', '--json'),
      'edit.object',
    );
    assert.equal(e.path, 'items.0.object');
    assert.match(e.message, /no object "bsae" in boardbox \(did you mean "base"\?\) \(objects: base\)/);
    e = refused(cad.run('add', 'item', 'boardbox/case', '--id', 'b2', '--object', 'nothere', '--json'), 'edit.object');
    assert.match(e.message, /no object "nothere" in boardbox/);
    e = refused(
      cad.run('add', 'item', 'boardbox/case', '--id', 'b2', '--object', 'base', '--variant', 'tall', '--json'),
      'edit.object',
    );
    assert.match(e.message, /base has no variant "tall" \(variants: none\)/);
    e = refused(cad.run('add', 'item', 'boardbox/case', '--id', 'b2', '--assembly', 'lid', '--json'), 'edit.object');
    assert.match(e.message, /no assembly "lid" in boardbox/);
    cad('add', 'item', 'boardbox/case', '--id', 'a', '--object', 'base');
    cad('add', 'item', 'boardbox/case', '--id', 'b', '--object', 'base', '--at', '100,0,0');
    // a range from the printer's rules goes through, and a rule the printer has not is refused by name
    const fit = ['add', 'fit', 'boardbox/case', '--a', 'a.body', '--b', 'b.body', '--max', 'printer.fit'];
    e = refused(cad.run(...fit, '--min', 'printer.lift', '--json'), 'edit.rule');
    assert.equal(e.path, 'fits.0.min');
    assert.match(e.message, /printer has no rule "lift"/);
    // an item's own value is the build's to read: it is not refused here
    assert.match(cad(...fit, '--min', 'a.width - 40'), /added a fit/);
    const check = cad.findings('check', 'boardbox/case', '--json');
    assert.ok(
      !check.some((f) => f.level === 'fail' && /printer|no item or rule set|isn't a number/.test(f.text)),
      JSON.stringify(check.filter((f) => f.level === 'fail')),
    );
    // a part the item has not, written by hand: cad check lists the item's parts
    const caseFile = file('boardbox/assemblies/case.json'),
      a = JSON.parse(fs.readFileSync(caseFile, 'utf8'));
    a.fits.push({ a: 'a.lid', b: 'b.body', min: 0, max: 100 });
    fs.writeFileSync(caseFile, JSON.stringify(a, null, 2));
    const missing = cad.findings('check', 'boardbox/case', '--json').find((f) => f.code === 'fit.missing');
    assert.equal(missing?.level, 'fail');
    assert.match(missing.text, /no such a\.lid \(a's parts: a\.body\)/);
  } finally {
    done();
  }
});

test('cad add pose takes id= for its name, and cad remove takes a variable out of an object unless something reads it', () => {
  const { ws, cad, done } = workspace();
  const tray = path.join(ws, 'projects/home/objects/tray.json');
  try {
    cad('new', 'home/tray');
    cad('new', 'home/lid', '--assembly');
    cad('add', 'item', 'home/lid', '--id', 'base', '--object', 'tray');
    cad('add', 'item', 'home/lid', '--id', 'lid', '--object', 'tray', '--at', '0,0,20');
    cad('add', 'joint', 'home/lid', '--id', 'hinge', '--type', 'revolute', '--parent', 'base', '--child', 'lid');
    assert.match(cad('add', 'pose', 'home/lid', 'id=open', 'hinge=90'), /added a pose/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(ws, 'projects/home/assemblies/lid.json'), 'utf8')).poses, {
      open: { hinge: 90 },
    });
    cad.refused(/give the pose's name once/, 'add', 'pose', 'home/lid', '--name', 'shut', 'id=open', 'hinge=0');
    // a variable nothing reads goes; one the shape or another variable reads stays, naming what reads it
    cad('set', 'home/tray', '--new', 'lip=3', '--unit', 'mm', '--rule', 'A lip to hold the soap');
    cad('set', 'home/tray', '--new', 'rim=lip * 2', '--unit', 'mm', '--rule', 'Twice the lip');
    let r = cad.run('remove', 'home/tray', 'lip', '--json');
    let e = refused(r, 'var.referenced');
    assert.equal(e.path, 'variables.lip');
    assert.match(e.message, /rim reads lip/);
    r = cad.run('remove', 'home/tray', 'width', '--json');
    e = refused(r, 'var.referenced');
    assert.match(e.message, /tray\.js reads v\.width/);
    refused(cad.run('remove', 'home/tray', 'nope', '--json'), 'var.unknown');
    assert.match(cad('remove', 'home/tray', 'rim', '--dry-run'), /would be removed variables\.rim/);
    assert.ok(JSON.parse(fs.readFileSync(tray, 'utf8')).variables.rim, 'the dry run wrote nothing');
    assert.match(cad('remove', 'home/tray', 'rim'), /removed variables\.rim/);
    assert.match(cad('remove', 'home/tray', 'lip'), /removed variables\.lip/);
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(tray, 'utf8')).variables), [
      'width',
      'depth',
      'height',
      'chamfer',
    ]);
    assert.doesNotMatch(cad('check', 'home/tray'), /✗/);
  } finally {
    done();
  }
});

// The block of edit commands in the README, as written: each must go through, and the assemblies it leaves must pass
// cad check (as TUTORIAL.md is replayed in examples.test.mjs)
test("the README's block of edit commands, replayed, ends in assemblies that pass cad check", () => {
  const readme = fs.readFileSync(fileURLToPath(new URL('./README.md', CAD)), 'utf8').replace(/\r\n/g, '\n');
  const block = [...readme.matchAll(/^```sh\n([\s\S]*?)^```$/gm)]
    .map((m) => m[1])
    .find((b) => b.includes('npx cad new bench --title'));
  assert.ok(block, 'the README has its block of edit commands');
  const lines = block
    .split('\n')
    .map((l) => l.replace(/\s+#.*$/, '').trim())
    .filter((l) => l.startsWith('npx cad '));
  assert.ok(lines.length >= 10, lines.join('\n'));
  const { cad, done } = workspace();
  try {
    for (const line of lines) {
      // (words as the shell reads them: '…' and "…" each one word, their quotes taken off)
      const args = [...line.slice('npx cad '.length).matchAll(/'([^']*)'|"([^"]*)"|(\S+)/g)].map(
        (x) => x[1] ?? x[2] ?? x[3],
      );
      cad(...args);
    }
    const refs = [...new Set(lines.map((l) => /\b(bench\/[a-z-]+)\b/.exec(l)?.[1]).filter(Boolean))];
    assert.deepEqual(refs.sort(), ['bench/box', 'bench/rig']);
    for (const ref of refs) {
      const bad = cad.findings('check', ref, '--json').filter((f) => f.level === 'fail');
      assert.deepEqual(bad, [], `${ref}: ${bad.map((f) => f.text).join('\n')}`);
    }
  } finally {
    done();
  }
});

// What was wrong before an edit is left to cad check, but a second copy of it is the edit's own; a plate reads its
// printer's rules without a uses of its own (as the build reads it); and a released object's variants are its
// release's, not the working copy's (review of #529)
test("an edit's second copy of a problem already there is refused, a plate reads its printer's rules, and a pinned release's variant is left to cad check", () => {
  const { ws, cad, done } = workspace();
  const file = (f) => path.join(ws, 'projects/bench/assemblies', f);
  try {
    cad('new', 'bench', '--printer', 'x1c');
    cad('new', 'bench/base');
    cad('new', 'bench/a', '--assembly');
    cad('add', 'item', 'bench/a', '--id', 'b', '--object', 'base');
    // a load's mass written by hand that names nothing: an edit elsewhere is not refused for it, a second one is
    const a = JSON.parse(fs.readFileSync(file('a.json'), 'utf8'));
    a.loads = [{ mass: 'abc', at: 'b.body' }];
    fs.writeFileSync(file('a.json'), JSON.stringify(a, null, 2));
    assert.match(cad('set', 'bench/a', 'title=A', '--dry-run'), /would be set title/);
    let e = refused(cad.run('add', 'load', 'bench/a', '--mass', 'abc', '--at', 'b.body', '--json'), 'edit.rule');
    assert.equal(e.path, 'loads.1.mass');
    assert.match(e.message, /"abc": no item or rule set "abc"/);
    // (and the one the edit wrote is the one named, where the same problem is in an entry it left alone)
    cad('set', 'bench/a', 'loads.0.mass=3');
    fs.writeFileSync(
      file('a.json'),
      JSON.stringify(
        {
          ...JSON.parse(fs.readFileSync(file('a.json'), 'utf8')),
          loads: [
            { mass: 3, at: 'b.body' },
            { mass: 'abc', at: 'b.body' },
          ],
        },
        null,
        2,
      ),
    );
    e = refused(cad.run('set', 'bench/a', 'loads.0.mass=abc', '--json'), 'edit.rule');
    assert.equal(e.path, 'loads.0.mass');
    // a plate is checked as a print on the project's printer: its rules read without a uses
    fs.writeFileSync(
      file('p.json'),
      JSON.stringify({ title: 'p', kind: 'plate', items: [{ id: 'b', object: 'base', at: [0, 0, 0] }] }, null, 2),
    );
    assert.match(cad('set', 'bench/p', 'b.at=[0,0,"x1c.layer * 2"]', '--dry-run'), /would be set/);
    e = refused(cad.run('set', 'bench/p', 'b.at=[0,0,"x1c.lyer * 2"]', '--json'), 'edit.rule');
    assert.match(e.message, /x1c has no rule "lyer"/);
    // a variant of a pinned release is that release's: not held to the working copy's variants (none here)
    assert.match(cad('add', 'item', 'bench/a', '--id', 'c', '--object', 'base@1.0.0:tall', '--dry-run'), /would add/);
    refused(cad.run('add', 'item', 'bench/a', '--id', 'c', '--object', 'base:tall', '--json'), 'edit.object');
  } finally {
    done();
  }
});
