// cad's tests of two small edits that wrote what the next cad check refuses, or what a printer cannot use (issue
// #868): cad plates named a plate without looking for an object of that name, and a filament could be given AMS slot
// 99 or 0. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, write, BOX } from './helpers.mjs';

// A project, home, with a block, an assembly of it (box) and two filaments
const mm = (value, rule) => ({ value, unit: 'mm', rule, tweak: { min: 1, max: 200 } });
const block = { variables: { w: mm(20, 'Width'), d: mm(20, 'Depth'), h: mm(10, 'Height') } };
function home(ws, { slot = 2 } = {}) {
  object(ws, 'home/block', block, BOX);
  const file = path.join(ws, 'projects/home/project.json'),
    project = JSON.parse(fs.readFileSync(file, 'utf8'));
  write(ws, 'projects/home/project.json', {
    ...project,
    material: 'PLA',
    filaments: { base: { slot: 1 }, legend: { slot } },
  });
  write(ws, 'projects/home/assemblies/box.json', {
    title: 'Box',
    kind: 'fit',
    items: [{ id: 'block', object: 'block' }],
  });
}
const assemblies = (ws) => fs.readdirSync(path.join(ws, 'projects/home/assemblies')).sort();

test('cad plates: beside an object named like its first plate, the plate takes the next free number, and nothing clashes', () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    // an object with the name cad plates would give the assembly's first plate: <assembly>-<filament>-1
    object(ws, 'home/box-base-1', block, BOX);
    const r = cad.json('plates', 'home/box', '--json');
    assert.deepEqual(
      r.plates.map((p) => p.name),
      ['box-base-2'],
      'the first free number',
    );
    assert.deepEqual(assemblies(ws), ['box-base-2.json', 'box.json'], 'no plate written under the name of the object');
    // the object and the plate are each still read by their names: neither hides the other
    const codes = (ref) => cad.findings('check', ref, '--json').map((x) => x.code);
    assert.ok(!codes('home/box-base-1').includes('name.clash'));
    assert.ok(!codes('home/box-base-2').includes('name.clash'));
    // run again: the plate keeps its name, and still none takes the object's
    assert.deepEqual(
      cad.json('plates', 'home/box', '--json').plates.map((p) => p.name),
      ['box-base-2'],
    );
    assert.deepEqual(assemblies(ws), ['box-base-2.json', 'box.json']);
  } finally {
    done();
  }
});

test('cad plates: a plate written before an object took its name is packed again under a free name, and the old file goes', () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    assert.deepEqual(
      cad.json('plates', 'home/box', '--json').plates.map((p) => p.name),
      ['box-base-1'],
      'with no object in the way, the first plate is number 1, as before',
    );
    // an object is then given the plate's name, and the block changes, so its plate is packed again
    write(ws, 'projects/home/objects/box-base-1.json', {
      name: 'box-base-1',
      title: 'A part',
      version: '0.1.0',
      ...block,
    });
    write(ws, 'projects/home/objects/box-base-1.js', BOX);
    const b = JSON.parse(fs.readFileSync(path.join(ws, 'projects/home/objects/block.json'), 'utf8'));
    b.variables.h.value = 12;
    write(ws, 'projects/home/objects/block.json', b);
    const r = cad.json('plates', 'home/box', '--json');
    assert.deepEqual(
      r.plates.map((p) => p.name),
      ['box-base-2'],
    );
    assert.deepEqual(r.removed, ['box-base-1']);
    assert.deepEqual(assemblies(ws), ['box-base-2.json', 'box.json']);
  } finally {
    done();
  }
});

test('cad plates: a plate nothing on which has changed is written under a free name too, once an object has its name', () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    // (a printed clip on a rail: unlike an object's, its build does not change when the project gets another object)
    write(ws, 'projects/home/assemblies/box.json', {
      title: 'Box',
      kind: 'fit',
      items: [
        { id: 'rail', beam: { profile: '2020-misumi-hfs5', length: 200 } },
        { id: 'c', fitting: { kind: 'cable-clip', profile: '2020-misumi-hfs5' }, at: 'rail.top@100' },
      ],
    });
    const names = () => cad.json('plates', 'home/box', '--json').plates.map((p) => p.name);
    assert.deepEqual(names(), ['box-base-1']);
    const file = path.join(ws, 'projects/home/assemblies/box-base-1.json');
    names(); // (the first run copies the printer's rule set in, so the plate is packed again once more)
    const was = fs.statSync(file).mtimeMs;
    names();
    assert.equal(fs.statSync(file).mtimeMs, was, 'the plate stands: nothing on it has changed');
    write(ws, 'projects/home/objects/box-base-1.json', { name: 'box-base-1', version: '0.1.0', ...block });
    write(ws, 'projects/home/objects/box-base-1.js', BOX);
    assert.deepEqual(names(), ['box-base-2'], 'the plate does not stand under the name of the object');
    assert.deepEqual(assemblies(ws), ['box-base-2.json', 'box.json']);
  } finally {
    done();
  }
});

test("a filament's AMS slot is a whole number from 1 to 16: cad set refuses 99 and 0, and cad check fails a file that holds one", () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    const file = path.join(ws, 'projects/home/project.json'),
      slot = () => JSON.parse(fs.readFileSync(file, 'utf8')).filaments.legend.slot;
    for (const [given, limit] of [
      ['99', /at most 16 \(got 99\)/],
      ['0', /at least 1 \(got 0\)/],
    ]) {
      const r = cad.run('set', 'home', `filaments.legend.slot=${given}`, '--json');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.json.error.code, 'schema');
      assert.equal(r.json.error.path, 'filaments.legend.slot', 'the field is named');
      assert.match(r.json.error.message, limit);
      assert.equal(slot(), 2, 'and nothing is written');
    }
    // the ends of the range are taken
    for (const given of [16, 1]) {
      cad('set', 'home', `filaments.legend.slot=${given}`);
      assert.equal(slot(), given);
    }
    // a file edited by hand to a slot no AMS has: cad check fails it, naming the field
    home(ws, { slot: 99 });
    const bad = cad.findings('check', 'home/block', '--json').filter((x) => x.level === 'fail');
    assert.deepEqual(
      bad.map((x) => x.code),
      ['schema'],
    );
    assert.match(bad[0].text, /filaments\.legend\.slot.*at most 16 \(got 99\)/);
    assert.equal(bad[0].refs.path, 'filaments.legend.slot');
    // and so does the check of an assembly of the project
    const inAssembly = cad.findings('check', 'home/box', '--json').filter((x) => x.level === 'fail');
    assert.deepEqual(
      inAssembly.map((x) => [x.code, x.refs.path]),
      [['schema', 'filaments.legend.slot']],
    );
  } finally {
    done();
  }
});
