// cad's tests of two small edits that wrote what the next cad check refuses, or what a printer cannot use (issue
// #868): cad plates named a plate without looking for an object of that name, and a filament could be given AMS slot
// 99 or 0. And cad plates wrote over, or removed, an assembly it had not made (issue #998), and packed a plate edited
// by hand again whenever any file of the project changed (issue #1106), and wrote fields the plate's own schema did not
// have (issue #1147). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shapeOf } from '../lib/plate-record.mjs';
import { nearParts } from '../lib/plate-near.mjs';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, BOX, CAD } from './helpers.mjs';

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
    names();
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

// The files of the assemblies folder by name, each as it is written, to hold a run to leaving them byte for byte
const held = (ws) => {
  const dir = path.join(ws, 'projects/home/assemblies');
  return Object.fromEntries(fs.readdirSync(dir).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
};
const names = (cad, ref = 'home/box') => cad.json('plates', ref, '--json').plates.map((p) => p.name);

test('cad plates and cad kit: an assembly made by hand, broken or whole, keeps its file, and the plate takes the next free name', () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    const hand = (name, text) => fs.writeFileSync(path.join(ws, `projects/home/assemblies/${name}.json`), text);
    hand('box-base-1', '{ "title": "My own", "kind": "fit",\n   "items": [{ "id": "a", "object": "block" }] }\n');
    hand('box-base-2', '{ "title": "Half typed", ');
    // (letters in another case are the same file on a Mac's disc and on Windows)
    hand('Box-Base-3', '{ "title": "In capitals", "items": [] }');
    const before = held(ws);
    assert.deepEqual(names(cad), ['box-base-4']);
    const { 'box-base-4.json': plate, ...rest } = held(ws);
    assert.deepEqual(rest, before, 'every file that was there is as it was');
    assert.equal(JSON.parse(plate).packed.of, 'box');
    assert.deepEqual(names(cad), ['box-base-4'], 'run again, the plate keeps its name');
    // cad kit writes its plates the same way
    fs.rmSync(path.join(ws, 'projects/home/assemblies/box-base-4.json'));
    const kit = cad.json('kit', 'home/box', '--json');
    assert.deepEqual(
      kit.plates.map((p) => p.name),
      ['box-base-4'],
    );
    const { 'box-base-4.json': again, ...left } = held(ws);
    assert.ok(again);
    assert.deepEqual(left, before);
  } finally {
    done();
  }
});

test("cad plates and cad kit: another assembly's plate of the same name is left alone", () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    // the assembly box with a block in two filaments, and the assembly box-base with one in legend: each names its
    // first plate box-base-legend-1
    const filament = (name) => ({ parts: { body: { filament: name } } });
    object(ws, 'home/tag', { ...block, ...filament('legend') }, BOX);
    const two = BOX.replace(/return ([^\n]+?);?\s*\}\s*$/, 'const made = $1; return { body: made, mark: made } }\n');
    assert.notEqual(two, BOX, 'the block is given a second part');
    object(ws, 'home/both', { ...block, parts: { body: {}, mark: { filament: 'legend' } } }, two);
    const assembly = (name, of) =>
      write(ws, `projects/home/assemblies/${name}.json`, {
        title: name,
        kind: 'fit',
        items: [{ id: 'a', object: of }],
      });
    assembly('box', 'both');
    assembly('box-base', 'tag');
    assert.deepEqual(names(cad), ['box-base-legend-1']);
    const first = held(ws)['box-base-legend-1.json'];
    assert.deepEqual(names(cad, 'home/box-base'), ['box-base-legend-2']);
    assert.equal(held(ws)['box-base-legend-1.json'], first, "box's plate is as it was");
    fs.rmSync(path.join(ws, 'projects/home/assemblies/box-base-legend-2.json'));
    assert.deepEqual(
      cad.json('kit', 'home/box-base', '--json').plates.map((p) => p.name),
      ['box-base-legend-2'],
    );
    assert.equal(held(ws)['box-base-legend-1.json'], first, 'and cad kit leaves it too');
    // each assembly's plate then stands under its own name
    assert.deepEqual(names(cad), ['box-base-legend-1']);
    assert.deepEqual(names(cad, 'home/box-base'), ['box-base-legend-2']);
  } finally {
    done();
  }
});

test("cad plates: a plate copied to a name of the person's own is theirs: never replaced or removed as the parts change", () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    assert.deepEqual(names(cad), ['box-base-1']);
    const dir = path.join(ws, 'projects/home/assemblies');
    fs.copyFileSync(path.join(dir, 'box-base-1.json'), path.join(dir, 'my-bed.json'));
    const mine = held(ws)['my-bed.json'];
    cad('set', 'home/block', 'h=14');
    const r = cad.json('plates', 'home/box', '--json');
    assert.deepEqual(
      r.plates.map((p) => p.name),
      ['box-base-1'],
    );
    assert.deepEqual(r.removed, []);
    assert.equal(held(ws)['my-bed.json'], mine);
  } finally {
    done();
  }
});

test('cad plates: a plate an older cad wrote, with no material, is still its own: packed again under its name', () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    names(cad);
    const plate = JSON.parse(held(ws)['box-base-1.json']);
    delete plate.packed.material;
    write(ws, 'projects/home/assemblies/box-base-1.json', plate);
    cad('set', 'home/block', 'h=14');
    assert.deepEqual(names(cad), ['box-base-1']);
    assert.deepEqual(assemblies(ws), ['box-base-1.json', 'box.json']);
    assert.equal(JSON.parse(held(ws)['box-base-1.json']).packed.material, 'pla', 'written anew');
  } finally {
    done();
  }
});

test("cad plates: once the project's material changes, the plate is written under its name and is there after the run", () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    names(cad);
    cad('set', 'home', 'material=PETG');
    const r = cad.json('plates', 'home/box', '--json');
    assert.deepEqual([r.plates.map((p) => p.name), r.removed], [['box-base-1'], []]);
    assert.equal(JSON.parse(held(ws)['box-base-1.json']).packed.material, 'petg');
  } finally {
    done();
  }
});

test('cad plates: a plate with an item added by hand stands, as edited, until a part on it changes', () => {
  const { ws, cad, done } = workspace();
  try {
    home(ws);
    names(cad);
    const plate = JSON.parse(held(ws)['box-base-1.json']);
    plate.items.push({ id: 'extra', object: 'block', at: [60, 60, 0] });
    write(ws, 'projects/home/assemblies/box-base-1.json', plate);
    const edited = held(ws)['box-base-1.json'];
    assert.deepEqual(names(cad), ['box-base-1']);
    assert.equal(held(ws)['box-base-1.json'], edited);
  } finally {
    done();
  }
});

// ---------- plates edited by hand (issue #1106) ----------
// The project home with a second part, a lid as big as asked, both in the assembly box; and its plates' files read and edited
function pair(ws, { side = 20, second = true } = {}) {
  home(ws);
  object(ws, 'home/lid', { variables: { ...block.variables, w: mm(side, 'Width'), d: mm(side, 'Depth') } }, BOX);
  if (side > 100)
    object(ws, 'home/block', { variables: { ...block.variables, w: mm(side, 'Width'), d: mm(side, 'Depth') } }, BOX);
  if (second) both(ws);
}
const both = (ws, change = (a) => a) =>
  write(
    ws,
    'projects/home/assemblies/box.json',
    change({
      title: 'Box',
      kind: 'fit',
      items: [
        { id: 'block', object: 'block' },
        { id: 'lid', object: 'lid', at: [300, 0, 0] },
      ],
    }),
  );
const at = (ws, name) => path.join(ws, `projects/home/assemblies/${name}.json`);
// (written as a person's editor might, not as cad writes it, so a file that is written again shows)
function edit(ws, name, change) {
  const plate = JSON.parse(fs.readFileSync(at(ws, name), 'utf8'));
  change(plate);
  const text = `${JSON.stringify(plate, null, 4)}\n\n`;
  fs.writeFileSync(at(ws, name), text);
  return text;
}
const read = (ws, name) => fs.readFileSync(at(ws, name), 'utf8');
const item = (plate, id) => plate.items.find((x) => x.id === id);
const rule = (ws, name, value) => {
  const file = path.join(ws, 'rules/x1c.json'),
    set = JSON.parse(fs.readFileSync(file, 'utf8'));
  set.rules[name].value = value;
  fs.writeFileSync(file, JSON.stringify(set, null, 2));
};
const run = (cad, ...more) => cad.json('plates', 'home/box', ...more, '--json');

test('cad plates: a plate edited by hand stands as edited while anything else in the project comes, changes or goes', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    // moved, turned, and a copy added
    const mine = edit(ws, 'box-base-1', (p) => {
      item(p, 'block').at = [-60, -60, 0];
      item(p, 'lid').rotate = [0, 0, 90];
      p.items.push({ id: 'spare', object: 'block', at: [60, 60, 0] });
    });
    const other = (name) => at(ws, name),
      project = path.join(ws, 'projects/home');
    const steps = {
      'an assembly is added': () => write(ws, 'projects/home/assemblies/other.json', { title: 'Other', items: [] }),
      'it is renamed': () => fs.renameSync(other('other'), other('another')),
      'it is removed': () => fs.rmSync(other('another')),
      'an object is added': () => object(ws, 'home/peg', block, BOX),
      'it is renamed ': () => {
        for (const end of ['js', 'json'])
          fs.renameSync(path.join(project, `objects/peg.${end}`), path.join(project, `objects/pin.${end}`));
      },
      'it is removed ': () => {
        for (const end of ['js', 'json']) fs.rmSync(path.join(project, `objects/pin.${end}`));
      },
      'a note is written, and the part has a new title': () => {
        fs.writeFileSync(path.join(project, 'NOTES.md'), 'Printed on Tuesday.\n');
        const file = path.join(project, 'objects/block.json');
        fs.writeFileSync(
          file,
          JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), title: 'Another title' }),
        );
      },
      'the assembly places its parts elsewhere': () =>
        both(ws, (a) => ({ ...a, items: a.items.map((x) => ({ ...x, at: [0, 90, 5] })).reverse() })),
    };
    for (const [what, change] of Object.entries(steps)) {
      change();
      const r = run(cad);
      assert.equal(read(ws, 'box-base-1'), mine, `${what}: the edit is there, byte for byte`);
      assert.deepEqual([r.repacked, r.removed, r.kept, r.off], [[], [], [], []], what);
      assert.deepEqual(
        r.plates.map((p) => [p.name, p.stood, p.edited, p.parts.map((x) => x.id)]),
        [['box-base-1', true, true, ['block', 'lid']]],
        what,
      );
    }
    assert.match(cad('plates', 'home/box'), /box-base-1 \(as edited by hand\)/);
  } finally {
    done();
  }
});

test('cad plates and cad kit: an edited plate on which a part changes is packed again, and kept under a name of its own', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    const kept = (n) => path.join(ws, `projects/home/assemblies/edited/box-base-1-edited-${n}.json`),
      move = (x) => edit(ws, 'box-base-1', (p) => (item(p, 'lid').at = [x, 60, 0]));
    // a plate as cad wrote it is packed again with nothing kept
    cad('set', 'home/block', 'h=12');
    assert.deepEqual([run(cad)].map((r) => [r.repacked, r.kept])[0], [['box-base-1'], []]);
    assert.ok(!fs.existsSync(path.dirname(kept(1))));
    // the name taken by a file of the person's own is passed over, and that file left
    write(ws, 'projects/home/assemblies/edited/Box-Base-1-Edited-1.json', 'mine');
    const first = move(60);
    cad('set', 'home/block', 'h=14');
    const said = cad('plates', 'home/box');
    assert.match(said, /box-base-1 was edited by hand, and could not stand: block has changed/);
    assert.match(said, /kept as it was in projects.home.assemblies.edited.box-base-1-edited-2\.json/);
    assert.equal(fs.readFileSync(kept(2), 'utf8'), first, 'the edited plate, byte for byte');
    assert.notDeepEqual(item(JSON.parse(read(ws, 'box-base-1')), 'lid').at, [60, 60, 0]);
    // the next time, another name; --json names both. And the assembly's own values for the part count as the part
    const second = move(50);
    both(ws, (a) => ({ ...a, items: a.items.map((x) => (x.id === 'lid' ? { ...x, set: { h: 7 } } : x)) }));
    const r = run(cad);
    assert.deepEqual(
      r.kept.map((k) => ({ ...k, file: k.file.replaceAll('\\', '/') })),
      [
        {
          plate: 'box-base-1',
          file: 'projects/home/assemblies/edited/box-base-1-edited-3.json',
          why: 'lid has changed',
          edited: true,
        },
      ],
    );
    assert.deepEqual([r.repacked, r.removed], [['box-base-1'], []]);
    // cad kit keeps one the same way, here with every part of the plate gone to another plastic
    const third = move(40);
    cad('set', 'home', 'material=PETG');
    const kit = cad.json('kit', 'home/box', '--json');
    assert.deepEqual(
      kit.kept.map((k) => [k.plate, k.why]),
      [['box-base-1', 'block is now in petg']],
    );
    assert.deepEqual(
      [2, 3, 4].map((n) => fs.readFileSync(kept(n), 'utf8')),
      [first, second, third],
      'none is written over',
    );
    assert.equal(fs.readFileSync(path.join(path.dirname(kept(1)), 'Box-Base-1-Edited-1.json'), 'utf8').trim(), 'mine');
    // the kept ones are no assemblies of the project, so nothing on them is counted beside the plate in their place
    assert.deepEqual(
      assemblies(ws).filter((f) => f.endsWith('.json')),
      ['box-base-1.json', 'box.json'],
    );
    assert.equal(cad.run('check', 'home/box-base-1-edited-2').status, 1, 'a kept plate is not one cad check knows');
    // moved back into assemblies/, one is the person's own, and is left alone
    fs.renameSync(kept(4), at(ws, 'box-base-1-edited-4'));
    cad('set', 'home/block', 'h=16');
    run(cad);
    assert.equal(read(ws, 'box-base-1-edited-4'), third);
  } finally {
    done();
  }
});

test('cad plates: an edited plate is kept, with the reason, when a part on it leaves the assembly, outgrows the bed or changes its filament', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    const again = (change, status = 0) => {
      const mine = edit(ws, 'box-base-1', (p) => (item(p, 'block').at = [40, 40, 0]));
      change();
      const r = cad.run('plates', 'home/box', '--json');
      assert.equal(r.status, status, r.out);
      assert.equal(r.json.kept.length, 1, r.out);
      assert.equal(fs.readFileSync(path.join(ws, r.json.kept[0].file), 'utf8'), mine);
      return [r.json.kept[0].why, r.json.plates.map((p) => [p.name, p.parts.map((x) => x.id).sort()])];
    };
    const left = [['box-base-1', ['block']]],
      whole = [['box-base-1', ['block', 'lid']]];
    assert.deepEqual(
      again(() => both(ws, (a) => ({ ...a, items: a.items.slice(0, 1) }))),
      ['lid is no longer a printed part of box', left],
    );
    both(ws);
    // (the lid is new to the assembly again: it goes on a plate of its own, and both are one once those are gone)
    assert.equal(run(cad).plates.length, 2);
    for (const f of ['box-base-1', 'box-base-2']) fs.rmSync(at(ws, f));
    assert.deepEqual(
      run(cad).plates.map((p) => [p.name, p.parts.map((x) => x.id)]),
      whole,
    );
    assert.deepEqual(
      again(() =>
        both(ws, (a) => ({
          ...a,
          items: a.items.map((x) => (x.id === 'lid' ? { ...x, set: { w: 190, d: 190 } } : x)),
        })),
      ),
      ['lid has changed', whole],
    );
    rule(ws, 'bed', 180);
    assert.deepEqual(
      again(() => {}, 1),
      ['lid is now bigger than the bed takes', left],
    );
    // the last part of the plate in the other filament: the plate goes, and the edited one is kept all the same
    assert.deepEqual(
      again(() => object(ws, 'home/block', { ...block, parts: { body: { filament: 'legend' } } }, BOX), 1),
      ['block is now in the filament legend', [['box-legend-1', ['block']]]],
    );
    assert.ok(!fs.existsSync(at(ws, 'box-base-1')));
  } finally {
    done();
  }
});

test('cad plates: a part taken off a plate by hand, or moved to another, is packed on no plate twice, and is followed where it went', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, { side: 150 }); // (a plate each)
    assert.deepEqual(
      run(cad).plates.map((p) => [p.name, p.parts.map((x) => x.id)]),
      [
        ['box-base-1', ['block']],
        ['box-base-2', ['lid']],
      ],
    );
    const on = (r) => r.plates.map((p) => [p.name, p.parts.map((x) => x.id)]);
    // smaller now, so both fit on one
    for (const name of ['block', 'lid']) cad('set', `home/${name}`, 'w=40', 'd=40');
    run(cad);
    assert.deepEqual(on(run(cad)), [['box-base-1', ['block', 'lid']]]);
    // the lid taken off: it is on no plate, which is said, and another change does not bring it back
    edit(ws, 'box-base-1', (p) => p.items.splice(p.items.indexOf(item(p, 'lid')), 1));
    write(ws, 'projects/home/assemblies/other.json', { title: 'Other', items: [] });
    let r = run(cad);
    assert.deepEqual([on(r), r.off], [[['box-base-1', ['block']]], [{ part: 'lid', plate: 'box-base-1' }]]);
    assert.match(cad('plates', 'home/box'), /lid is on no plate: it was taken off box-base-1 by hand/);
    // the kit's own page says it too: that is what the builder reads
    cad('kit', 'home/box');
    assert.match(
      fs.readFileSync(path.join(ws, 'exports/home/box-kit/README.md'), 'utf8'),
      /^lid is on none of these plates: it was taken off box-base-1 by hand\./m,
    );
    // nor does a change to the lid itself, which is not on the plate; one to the block packs the plate again, whole
    cad('set', 'home/lid', 'h=12');
    const without = read(ws, 'box-base-1');
    r = run(cad);
    assert.deepEqual([on(r), r.repacked, read(ws, 'box-base-1')], [[['box-base-1', ['block']]], [], without]);
    cad('set', 'home/block', 'h=12');
    r = run(cad);
    assert.deepEqual([on(r), r.off, r.kept.length], [[['box-base-1', ['block', 'lid']]], [], 1]);
    // a part new to the assembly that a person puts on the plate themselves is not packed on a second one
    object(ws, 'home/peg', block, BOX);
    const three = (a) => ({ ...a, items: [...a.items, { id: 'peg', object: 'peg', at: [0, 300, 0] }] });
    both(ws, three);
    const placed = edit(ws, 'box-base-1', (p) => p.items.push({ id: 'peg', object: 'peg', at: [80, 80, 0] }));
    r = run(cad);
    assert.deepEqual(on(r), [['box-base-1', ['block', 'lid', 'peg']]]);
    assert.deepEqual(JSON.parse(read(ws, 'box-base-1')).items, JSON.parse(placed).items);
    // and is followed from then on
    cad('set', 'home/peg', 'h=12');
    assert.deepEqual(
      run(cad).kept.map((k) => k.why),
      ['peg has changed'],
    );
  } finally {
    done();
  }
});

test('cad plates: a part moved by hand from one plate to the other stays there, and the emptied plate goes', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, { side: 120 });
    // (two of 120 mm go two to a bed's width with none to spare for a third: here, one more part makes a second plate)
    const items = ['a', 'b', 'c', 'd', 'e'].map((id, n) => ({ id, object: 'block', at: [n * 200, 0, 0] }));
    both(ws, (a) => ({ ...a, items }));
    const on = (r) => r.plates.map((p) => [p.name, p.parts.map((x) => x.id).join('')]);
    assert.deepEqual(on(run(cad)), [
      ['box-base-1', 'abcd'],
      ['box-base-2', 'e'],
    ]);
    // d and e change places: neither plate is packed again
    const swap = (from, to) => (p) => {
      const i = p.items.findIndex((x) => x.id === from);
      p.items[i] = { ...p.items[i], id: to };
    };
    edit(ws, 'box-base-1', swap('d', 'e'));
    edit(ws, 'box-base-2', swap('e', 'd'));
    let r = run(cad);
    assert.deepEqual(
      [on(r), r.repacked, r.kept, r.off],
      [
        [
          ['box-base-1', 'abce'],
          ['box-base-2', 'd'],
        ],
        [],
        [],
        [],
      ],
    );
    // d goes back beside e, off the bed's edge by its own size, and box-base-2 is left with nothing: it goes
    edit(ws, 'box-base-2', (p) => (p.items = []));
    edit(ws, 'box-base-1', (p) => p.items.push({ id: 'd', object: 'block', at: [0, 0, 20] }));
    r = run(cad);
    assert.deepEqual([on(r), r.removed, r.kept], [[['box-base-1', 'abced']], ['box-base-2'], []]);
    // a change to d alone is now a change to box-base-1
    both(ws, (a) => ({ ...a, items: items.map((x) => (x.id === 'd' ? { ...x, set: { h: 5 } } : x)) }));
    r = run(cad);
    assert.deepEqual(
      r.kept.map((k) => [k.plate, k.why]),
      [['box-base-1', 'd has changed']],
    );
    assert.deepEqual(
      on(r)
        .map(([, ids]) => [...ids].sort().join(''))
        .join('')
        .split('')
        .sort()
        .join(''),
      'abcde',
    );
  } finally {
    done();
  }
});

test('cad plates: a part put back on a plate by hand after it changed is no change to the plate', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    let lid;
    edit(ws, 'box-base-1', (p) => {
      lid = item(p, 'lid');
      p.items = p.items.filter((x) => x !== lid);
    });
    assert.deepEqual(run(cad).off, [{ part: 'lid', plate: 'box-base-1' }]);
    cad('set', 'home/lid', 'h=12');
    assert.deepEqual(run(cad).off, [{ part: 'lid', plate: 'box-base-1' }]);
    edit(ws, 'box-base-1', (p) => p.items.push({ ...lid, at: [60, 60, 0] }));
    let r = run(cad);
    assert.deepEqual([r.repacked, r.kept, r.off], [[], [], []]);
    // it is known by what it is now
    cad('set', 'home/lid', 'h=14');
    r = run(cad);
    assert.deepEqual(
      r.kept.map((k) => k.why),
      ['lid has changed'],
    );
  } finally {
    done();
  }
});

test('cad plates: a part moved to another plate is held to that one alone, whatever the plate it left knew of it', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, { side: 120 });
    const ids = ['a', 'b', 'c', 'd', 'e'],
      place = (h) =>
        both(ws, (a) => ({
          ...a,
          items: ids.map((id, n) => ({
            id,
            object: 'block',
            at: [n * 200, 0, 0],
            ...(h && id === 'd' ? { set: { h } } : {}),
          })),
        })),
      move = () => {
        edit(ws, 'box-base-1', (p) => (p.items = p.items.filter((x) => x.id !== 'd')));
        edit(ws, 'box-base-2', (p) => p.items.push({ id: 'd', object: 'block', at: [60, 60, 0] }));
      };
    place();
    run(cad);
    move();
    assert.deepEqual(run(cad).repacked, []);
    // d changes, and changes back: the plate it is on is packed again both times
    place(5);
    assert.deepEqual(run(cad).repacked, ['box-base-2']);
    assert.deepEqual(item(JSON.parse(read(ws, 'box-base-2')), 'd').set, { h: 5 });
    place();
    assert.deepEqual(run(cad).repacked, ['box-base-2']);
    assert.equal(item(JSON.parse(read(ws, 'box-base-2')), 'd').set, undefined);
    // the plate it went to deleted: it is packed anew, not called taken off the first
    fs.rmSync(at(ws, 'box-base-2'));
    const r = run(cad);
    assert.deepEqual(
      [r.off, r.plates.map((p) => [p.name, p.parts.map((x) => x.id)])],
      [
        [],
        [
          ['box-base-1', ['a', 'b', 'c']],
          ['box-base-2', ['d', 'e']],
        ],
      ],
    );
  } finally {
    done();
  }
});

test('cad plates: a part put on a plate by hand with other values than the assembly gives it is not taken as the part', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    object(ws, 'home/peg', block, BOX);
    both(ws, (a) => ({
      ...a,
      items: [...a.items, { id: 'peg', object: 'peg', set: { h: 60 }, at: [0, 300, 0] }],
    }));
    edit(ws, 'box-base-1', (p) => p.items.push({ id: 'peg', object: 'peg', at: [80, 80, 0] }));
    assert.deepEqual(
      run(cad).kept.map((k) => k.why),
      ['peg is not as box has it now'],
    );
    assert.deepEqual(item(JSON.parse(read(ws, 'box-base-1')), 'peg').set, { h: 60 });
    // named as the assembly names it, it is
    const mine = edit(ws, 'box-base-1', (p) => (item(p, 'peg').at = [80, 80, 0]));
    assert.deepEqual(run(cad).kept, []);
    assert.equal(read(ws, 'box-base-1'), mine);
  } finally {
    done();
  }
});

test('cad plates: a plate that could not be written is kept once, and a file where the kept ones go is refused by name', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    const folder = path.join(ws, 'projects/home/assemblies/edited'),
      mine = edit(ws, 'box-base-1', (p) => (item(p, 'lid').at = [60, 60, 0]));
    fs.writeFileSync(folder, 'a file');
    // (nothing to keep: it is not looked at)
    assert.deepEqual(run(cad).kept, []);
    cad('set', 'home/block', 'h=12');
    const r = cad.run('plates', 'home/box', '--json');
    assert.deepEqual([r.status, r.json.error.code], [1, 'design.link'], r.out);
    assert.equal(read(ws, 'box-base-1'), mine);
    // kept by a run that was cut short before it wrote the new plate
    fs.rmSync(folder);
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, 'box-base-1-edited-1.json'), mine);
    assert.equal(path.basename(run(cad).kept[0].file), 'box-base-1-edited-1.json');
    assert.deepEqual(fs.readdirSync(folder), ['box-base-1-edited-1.json']);
  } finally {
    done();
  }
});

test('cad plates: with another printer or another gap, an edited plate stands while it fits the bed, and is checked again', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    const first = JSON.parse((run(cad), read(ws, 'box-base-1')));
    // a plate as cad wrote it is laid out again for the bed there is now
    rule(ws, 'bed', 240);
    let r = run(cad);
    assert.deepEqual([r.repacked, r.kept], [['box-base-1'], []]);
    assert.notDeepEqual(JSON.parse(read(ws, 'box-base-1')).items, first.items);
    assert.deepEqual(run(cad).repacked, []);
    // an edited one stands on a bed it fits, and its checks are run for that printer; with none changed they are not
    const mine = edit(ws, 'box-base-1', (p) => {
      item(p, 'block').at = [-50, -50, 0];
      item(p, 'lid').at = [80, 80, 0];
    });
    assert.deepEqual(run(cad).checks, []);
    rule(ws, 'bed', 200);
    r = run(cad);
    assert.equal(read(ws, 'box-base-1'), mine);
    assert.deepEqual([r.repacked, r.kept, r.checks.map((c) => c.name)], [[], [], ['box-base-1']]);
    // a wider gap the printer asks for: the same
    rule(ws, 'print_gap', 2);
    r = run(cad);
    assert.ok(r.gap > 2);
    assert.equal(read(ws, 'box-base-1'), mine);
    const near = (x) => x.checks[0].findings.filter((f) => f.code === 'plate.near');
    assert.deepEqual(near(r), [], 'its parts are far apart');
    // where its parts stand nearer than that printer needs, it stands, and that is said with both gaps
    const tight = edit(ws, 'box-base-1', (p) => {
      item(p, 'block').at = [-10, 0, 0];
      item(p, 'lid').at = [11, 0, 0];
    });
    r = run(cad);
    assert.equal(read(ws, 'box-base-1'), tight);
    assert.deepEqual(
      near(r).map((f) => [f.code, f.level, f.refs.items, f.values.need, +f.values.gap.toFixed(3)]),
      [['plate.near', 'warn', ['block', 'lid'], 2.3, 1]],
    );
    assert.equal(r.plates[0].gap, 0.84);
    const said = cad('plates', 'home/box');
    assert.match(said, /^home\/box: 1 plate$/m, "the new gap is not said to be the plate's");
    assert.match(said, /box-base-1 \(as edited by hand, laid out 0\.84 mm apart\)/);
    assert.match(said, /block and lid are 1 mm apart .* needs 2\.3 mm/);
    edit(ws, 'box-base-1', (p) => {
      item(p, 'block').at = [-50, -50, 0];
      item(p, 'lid').at = [80, 80, 0];
    });
    // on a bed it does not fit, it is packed again and kept
    rule(ws, 'bed', 170);
    r = run(cad);
    assert.deepEqual(
      r.kept.map((k) => k.why),
      ['lid is off the 170 mm bed'],
    );
    // and a gap asked for on the command line is given: that is what was asked
    edit(ws, 'box-base-1', (p) => (item(p, 'lid').at = [50, 50, 0]));
    r = run(cad, '--gap', '7');
    assert.deepEqual(
      r.kept.map((k) => k.why),
      ['the gap is now 7 mm'],
    );
    // another printer that draws the parts the same, and whose bed takes the plate
    edit(ws, 'box-base-1', (p) => p.items.forEach((x, n) => (x.at = [n * 50, 0, 0])));
    cad('set', 'home', 'printer=mk4');
    r = run(cad);
    assert.equal(r.bed, 210);
    assert.deepEqual([r.repacked, r.kept], [[], []]);
    // one of the same bed and gap: its other rules may differ, so the plate is checked for it, edited or not
    fs.copyFileSync(path.join(ws, 'rules/mk4.json'), path.join(ws, 'rules/mine.json'));
    fs.rmSync(at(ws, 'box-base-1'));
    for (const how of [() => run(cad), () => edit(ws, 'box-base-1', (p) => (p.note = 'mine'))]) {
      how();
      cad('set', 'home', 'printer=mk4');
      assert.deepEqual([run(cad)].map((x) => [x.repacked, x.checks.length])[0], [[], 0]);
      cad('set', 'home', 'printer=mine');
      r = run(cad);
      assert.deepEqual([r.repacked, r.checks.map((c) => c.name)], [[], ['box-base-1']]);
    }
  } finally {
    done();
  }
});

test('cad plates: an edited plate whose name an object takes is moved to a free name as it is', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    const mine = edit(ws, 'box-base-1', (p) => (item(p, 'lid').at = [60, 60, 0]));
    object(ws, 'home/box-base-1', block, BOX);
    const r = run(cad);
    assert.deepEqual(
      [r.plates.map((p) => p.name), r.renamed, r.removed, r.kept],
      [['box-base-2'], [{ from: 'box-base-1', to: 'box-base-2' }], ['box-base-1'], []],
    );
    assert.deepEqual(assemblies(ws), ['box-base-2.json', 'box.json']);
    assert.equal(read(ws, 'box-base-2'), mine);
  } finally {
    done();
  }
});

// A plate as cad 0.23 and earlier left it: each part by its build's hash, and no word of the bed or of what was written
function olden(ws, name, change = () => {}) {
  return edit(ws, name, (p) => {
    const { of, filament, material, gap, parts } = p.packed;
    p.note = `Generated by cad plates from ${of}. Hand edits are replaced when a part on it changes.`;
    p.packed = {
      of,
      filament,
      material,
      gap,
      parts: Object.fromEntries(Object.keys(parts).map((id) => [id, 'a1'.repeat(32)])),
    };
    change(p);
  });
}
const but = (text) => {
  const { packed: _, ...rest } = JSON.parse(text);
  return rest;
};

test('cad plates: a plate from an earlier cad stands on the first run, edited or not, and is given the record it lacks', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    // as that cad packed it: nothing but "packed" is touched, and once a part changes nothing is kept
    let was = olden(ws, 'box-base-1');
    let r = run(cad);
    assert.deepEqual([r.repacked, r.kept, r.plates[0].stood], [[], [], true]);
    assert.deepEqual(but(read(ws, 'box-base-1')), but(was));
    assert.ok(read(ws, 'box-base-1').startsWith(was.slice(0, was.indexOf('"packed"'))), 'as it was written');
    const settled = read(ws, 'box-base-1');
    run(cad);
    assert.equal(read(ws, 'box-base-1'), settled, 'once');
    cad('set', 'home/block', 'h=12');
    r = run(cad);
    assert.deepEqual([r.repacked, r.kept], [['box-base-1'], []]);
    // edited, it stands too; cad cannot tell that it was, so once a part changes it is kept, and that is said
    was = olden(ws, 'box-base-1', (p) => (item(p, 'lid').at = [60, 60, 0]));
    r = run(cad);
    assert.deepEqual([r.repacked, r.kept], [[], []]);
    assert.deepEqual(but(read(ws, 'box-base-1')), but(was));
    cad('set', 'home/block', 'h=14');
    r = run(cad);
    assert.deepEqual(
      r.kept.map((k) => [k.plate, k.why, k.edited]),
      [['box-base-1', 'block has changed', null]],
    );
    // where the assembly has given the part other values since, or a part no longer has its room, it is packed again
    olden(ws, 'box-base-1');
    both(ws, (a) => ({ ...a, items: a.items.map((x) => ({ ...x, set: { h: 7 } })) }));
    assert.deepEqual(
      run(cad).kept.map((k) => k.why),
      ['block is not as box has it now'],
    );
    olden(ws, 'box-base-1', (p) => p.items.forEach((x, n) => (x.at = [n * 35, 0, 0])));
    cad('set', 'home/block', 'w=60', 'd=60');
    assert.deepEqual(
      run(cad).kept.map((k) => k.why),
      ['its parts are now too near each other'],
    );
    // also where they do not overlap, but stand nearer than prints apart (0.6 mm: print_gap, and the spread each side)
    const apart = (gap) => {
      const wide = Object.fromEntries(run(cad).plates[0].parts.map((x) => [x.id, x.w]));
      olden(ws, 'box-base-1', (p) => {
        item(p, 'block').at = [0, 0, 0];
        item(p, 'lid').at = [(wide.block + wide.lid) / 2 + gap, 0, 0];
      });
      const now = run(cad);
      // (the first run checks it: which printer it was last checked for, that cad did not note)
      return [now.kept.map((k) => k.why), now.checks.length];
    };
    assert.deepEqual(apart(0.7), [[], 1]);
    assert.deepEqual(apart(0.3), [['its parts are now too near each other'], 1]);
  } finally {
    done();
  }
});

// ---------- cad check of a plate (issue #1128) ----------
const nearSaid = (findings) => findings.filter((f) => f.code === 'plate.near');
const firstLayer = (findings) => findings.filter((f) => f.code === 'print.first-layer').map((f) => f.level);

test('cad check of a plate: two parts nearer than the printer needs are warned of, as cad plates says it', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    run(cad);
    const check = () => cad.findings('check', 'home/box-base-1', '--json'),
      apart = (gap) =>
        edit(ws, 'box-base-1', (p) => {
          item(p, 'block').at = [-10, 0, 0];
          item(p, 'lid').at = [10 + gap, 0, 0];
        });
    let said = check();
    assert.deepEqual([nearSaid(said), firstLayer(said)], [[], ['pass', 'pass']], 'as cad packed it');
    // at the printer's gap (0.6 mm: print_gap, and the spread each side), then nearer
    apart(0.6);
    assert.deepEqual(nearSaid(check()), []);
    apart(0.04);
    assert.deepEqual(run(cad).checks, [], 'cad plates looks at an edited plate only where something else has changed');
    said = check();
    assert.deepEqual(
      nearSaid(said).map((f) => [f.level, f.refs.items, f.values.need, +f.values.gap.toFixed(3)]),
      [['warn', ['block', 'lid'], 0.6, 0.04]],
    );
    assert.deepEqual(firstLayer(said), [], 'the word that nothing stands too near is not given beside it');
    const r = cad.run('check', 'home/box-base-1');
    assert.equal(r.status, 0, 'a warning, as cad plates gives it');
    assert.match(r.out, /block and lid are 0\.04 mm apart .* needs 0\.6 mm/);
    // the printer the project names, and the same from both commands, with nothing else to say of the plate
    rule(ws, 'print_gap', 2);
    const wrong = (findings) => findings.filter((f) => f.level !== 'pass'),
      plates = wrong(run(cad).checks[0].findings);
    assert.deepEqual(
      plates.map((f) => [f.code, f.values?.need]),
      [['plate.near', 2.3]],
    );
    assert.deepEqual(wrong(check()), plates);
  } finally {
    done();
  }
});

test('cad check and cad plates: parts meant to touch, or printed as one, are not said to be too near', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    // one object of two bodies, 0.04 mm apart
    object(
      ws,
      'home/twin',
      block,
      `import jscad from '@jscad/modeling'
export function main (v) {
  const half = (x) => jscad.primitives.cuboid({ size: [v.w, v.d, v.h], center: [x, 0, v.h / 2] })
  return { left: half(0), right: half(v.w + 0.04) }
}
`,
    );
    // two blocks side by side, by 0.04 mm: `a` on the left
    const two = (n, more = {}) => [
        { id: `${n}-a`, object: 'block', at: [-100, 0, 0], ...more },
        { id: `${n}-b`, object: 'block', at: [-79.96, 0, 0], ...more },
      ],
      put = (name, a) => write(ws, `projects/home/assemblies/${name}.json`, { title: name, ...a }),
      check = (name) =>
        nearSaid(cad.findings('check', `home/${name}`, '--json'))
          .map((f) => f.refs.items.join(' '))
          .sort();
    // an assembly that is not a plate: its gaps are its fits' to judge
    put('unit', { kind: 'fit', items: two('u') });
    assert.deepEqual(check('unit'), []);
    put('bed', { kind: 'plate', items: two('p') });
    assert.deepEqual(check('bed'), ['p-a p-b']);
    // what is put on a plate as one thing keeps its own gaps; what the plate itself lays beside it is looked at
    const row = (y) => ({ at: [0, y, 0] });
    const one = {
      kind: 'plate',
      items: [
        { id: 'twin', object: 'twin', ...row(-90) },
        { id: 'unit', assembly: 'unit', ...row(-40) },
        { id: 'bed', assembly: 'bed', ...row(10) },
        { id: 'next', object: 'block', at: [-59.92, -40, 0] },
      ],
    };
    put('one', one);
    assert.deepEqual(check('one'), ['bed.p-a bed.p-b', 'unit.u-b next']);
    put('one', { ...one, fits: [{ a: 'bed.p-a', b: 'bed.p-b', overlap: 'allowed' }] });
    assert.deepEqual(check('one'), ['unit.u-b next']);
    // two the plate says meet, by a fit or as printed in place, and two whose fit asks for a gap, be it a small one
    const pairs = ['press', 'over', 'held', 'near', 'free', 'gap', 'small', 'inplace'];
    put('meets', {
      kind: 'plate',
      items: pairs.flatMap((n, k) =>
        two(n).map((x) => ({ ...x, at: [x.at[0] + 60 * (k % 3), -90 + 45 * Math.floor(k / 3), 0] })),
      ),
      printInPlace: ['inplace-a', 'inplace-b'],
      fits: [
        { a: 'press-a', b: 'press-b.body', min: -0.1 },
        { a: 'over-b', b: 'over-a', overlap: 'allowed' },
        { a: 'held-a', b: 'held-b', fastens: true, fastener: 'glue' },
        { a: 'near-a', b: 'near-b', max: 0.1 },
        { a: 'free-a', b: 'free-b', note: 'no range' },
        { a: 'gap-a', b: 'gap-b', min: 0.02, max: 5 },
        { a: 'small-a', b: 'small-b', min: 0.02, max: 0.5 },
      ],
    });
    assert.deepEqual(check('meets'), ['free-a free-b', 'gap-a gap-b', 'small-a small-b']);
    // where two that are meant to be near are the only ones, nothing is warned of, nor is it said that none are near
    put('fitted', { kind: 'plate', items: two('f'), fits: [{ a: 'f-a', b: 'f-b', max: 0.1 }] });
    const fitted = cad.findings('check', 'home/fitted', '--json');
    assert.deepEqual([nearSaid(fitted), firstLayer(fitted)], [[], []]);
    // and two a joint holds together
    put('hinge', {
      kind: 'plate',
      items: [
        { id: 'leaf', object: 'block', at: [0, 0, 0] },
        { id: 'pin', object: 'block' },
        { id: 'other', object: 'block', at: [0, 20.04, 0] },
      ],
      joints: [
        {
          id: 'turn',
          type: 'revolute',
          parent: { item: 'leaf', at: [10.04, 0, 0] },
          child: { item: 'pin', at: [-10, 0, 0] },
          min: 0,
          max: 90,
        },
      ],
    });
    assert.deepEqual(check('hinge'), ['leaf other', 'pin other']);
    // cad plates, of a plate edited to say so: the same
    run(cad);
    edit(ws, 'box-base-1', (p) => {
      item(p, 'block').at = [-10, 0, 0];
      item(p, 'lid').at = [10.04, 0, 0];
      p.printInPlace = ['block', 'lid'];
    });
    rule(ws, 'print_gap', 2);
    for (const said of [run(cad).checks[0].findings, cad.findings('check', 'home/box-base-1', '--json')])
      assert.deepEqual([nearSaid(said), firstLayer(said)], [[], []]);
  } finally {
    done();
  }
});

test('two parts of a plate too near to print apart: measured between their outlines, on the first layer and further up', () => {
  // a box from x0 to x1, 10 mm deep, from z0 to z1, as triangles
  const box = (x0, x1, z0 = 0, z1 = 4, y0 = 0, y1 = 10) => {
      const v = (n) => [n & 1 ? x1 : x0, n & 2 ? y1 : y0, n & 4 ? z1 : z0];
      return [
        [0, 2, 3, 1],
        [4, 5, 7, 6],
        [0, 1, 5, 4],
        [2, 6, 7, 3],
        [0, 4, 6, 2],
        [1, 3, 7, 5],
      ].flatMap(([a, b, c, d]) => [
        [v(a), v(b), v(c)],
        [v(a), v(c), v(d)],
      ]);
    },
    printer = { print_gap: 0.3, foot: 0.15, layer: 0.2 },
    near = (a, b) =>
      nearParts(new Map(Object.entries({ a, b })), printer).map((x) => [
        +x.gap.toFixed(3),
        x.need,
        +x.at[2].toFixed(3),
      ]);
  const one = box(0, 10);
  assert.deepEqual(near(one, box(10.6, 20)), [], 'as far apart as it needs');
  assert.deepEqual(near(one, box(10.5, 20)), [[0.5, 0.6, 0.1]]);
  assert.deepEqual(near(one, box(5, 20, 0, 4, 5, 15)), [[0, 0.6, 0.1]], 'one through the other');
  // corner to corner, where the boxes round them are nearer than the parts
  assert.deepEqual(near(one, box(10.4, 20, 0, 4, 10.5, 20)), [], '0.64 mm apart, 0.4 and 0.5 each way');
  // a rim further up needs the print gap alone (issue #1153)
  const rim = (x, foot = 12) => [...box(foot, 20), ...box(x, 20, 2, 4)];
  assert.deepEqual(near(one, rim(10.1)), [[0.1, 0.3, 2.1]]);
  assert.deepEqual(near(one, rim(10.3)), []);
  // told where they are furthest short of what they need there: the rim here, and the first layer there
  assert.deepEqual(near(one, rim(10.1, 10.5)), [[0.1, 0.3, 2.1]]);
  assert.deepEqual(near(one, rim(10.25, 10.35)), [[0.35, 0.6, 0.1]]);
  // two that lean together, from 10 mm apart on the bed to 0.04 mm in the last layer
  const lean = (tris, by) => tris.map((t) => t.map(([x, y, z]) => [x + (by * z) / 3.9, y, z]));
  assert.deepEqual(near(lean(one, 4.98), lean(box(20, 30), -4.98)), [[0.04, 0.3, 3.9]]);
});

test('two parts of a plate that lean together are warned of at the height they nearly touch', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws);
    // 20 mm square on the bed, and its right side 5 mm further out at the top than at the foot
    object(
      ws,
      'home/leaning',
      block,
      `import jscad from '@jscad/modeling'
export function main (v) {
  const at = (x, z) => jscad.primitives.cuboid({ size: [v.w, v.d, 0.01], center: [x, 0, z] })
  return jscad.hulls.hull(at(0, 0.005), at(5, v.h - 0.005))
}
`,
    );
    const plate = (gap) =>
      write(ws, 'projects/home/assemblies/lean.json', {
        title: 'Lean',
        kind: 'plate',
        items: [
          { id: 'left', object: 'leaning', at: [-15 - gap / 2, 0, 0] },
          { id: 'right', object: 'leaning', rotate: [0, 0, 180], at: [15 + gap / 2, 0, 0] },
        ],
      });
    plate(0.04);
    const said = cad.findings('check', 'home/lean', '--json'),
      [f] = nearSaid(said);
    assert.deepEqual([f?.level, f?.refs.items, f?.values.need], ['warn', ['left', 'right'], 0.3]);
    assert.ok(f.values.gap >= 0.04 && f.values.gap < 0.2, `${f.values.gap} mm in the last layer`);
    assert.match(f.text, /^at z \d+\.\d+, left and right are /);
    assert.ok(firstLayer(said).length > 0, 'the first layer has its own word still: they are 10 mm apart there');
    plate(0.4);
    assert.deepEqual(nearSaid(cad.findings('check', 'home/lean', '--json')), []);
  } finally {
    done();
  }
});

test('what a plate remembers a part by: its shape, whatever order it is built in, and how the plate names it', () => {
  const faces = [
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    ],
    part = { object: 'block', set: { w: 1, h: 2 }, filament: 'base' },
    was = shapeOf(part, [{ triangles: faces }]);
  assert.equal(
    shapeOf({ ...part, set: { h: 2, w: 1 }, variant: undefined }, [{ role: 'part', triangles: [...faces].reverse() }]),
    was,
  );
  const nudged = (by) => faces.map((t) => t.map((v) => v.map((x) => x + by)));
  assert.equal(shapeOf(part, [{ triangles: nudged(-1e-9) }]), was, 'a last figure rounded otherwise');
  for (const [what, p, body] of [
    ['a corner', part, { triangles: nudged(0.001) }],
    ['a support', part, { triangles: faces, role: 'support' }],
    ["a body's filament", part, { triangles: faces, filament: 'legend' }],
    ['the filament', { ...part, filament: 'legend' }, { triangles: faces }],
    ['a value', { ...part, set: { w: 1, h: 3 } }, { triangles: faces }],
    ['the object', { ...part, object: 'lid' }, { triangles: faces }],
    ['the variant', { ...part, variant: 'tall' }, { triangles: faces }],
  ])
    assert.notEqual(shapeOf(p, [body]), was, what);
});

test("cad check takes the plates cad plates writes of the bench's belt axis and of each guide's printed parts, and still refuses a name misspelt in one", () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  try {
    const bench = fileURLToPath(new URL('../../examples/bench/projects/axes', CAD));
    fs.cpSync(bench, path.join(ws, 'projects/axes'), { recursive: true });
    const beam = (id, y, profile) => ({ id, beam: { profile }, from: [0, y, 0], to: [400, y, 0] });
    write(ws, 'projects/axes/assemblies/guides.json', {
      title: 'Guides',
      kind: 'fit',
      items: [
        beam('x1', 0, '2020-misumi-hfs5'),
        beam('x2', 200, '2040-openbuilds'),
        // (as guide.jig says to write it, for the rail)
        { id: 'jig', fitting: { kind: 'rail-jig', profile: '2020-misumi-hfs5', rail: 'rail-mgn7' }, at: 'x1.top@375' },
        { id: 'shoe', fitting: { kind: 'slider', profile: '2020-misumi-hfs5', mode: 'in' }, at: 'x1.bottom@100' },
        {
          id: 'chain',
          fitting: {
            kind: 'drag-chain-end',
            profile: '2020-misumi-hfs5',
            holes: [
              [-6, 0],
              [6, 0],
            ],
            screw: 'M3',
          },
          at: 'x1.front@200',
        },
      ],
      fits: [{ a: ['jig', 'shoe', 'chain'], b: 'x1', fastens: true, overlap: 'allowed' }],
      guides: [
        { kind: 'rail', rail: 'rail-mgn7', on: 'x1.top', from: 100, length: 200, nut: 'printed' },
        { kind: 'wheels', wheel: 'v-wheel-solid', on: 'x2.top', from: 50, length: 300 },
      ],
    });
    const fails = (ref) => cad.findings('check', ref, '--json').filter((x) => x.level === 'fail');
    const kinds = [];
    for (const name of ['x-belt', 'guides'])
      for (const p of cad.json('plates', `axes/${name}`, '--json').plates) {
        assert.deepEqual(fails(`axes/${p.name}`), [], `${p.name} checks clean`);
        const file = JSON.parse(fs.readFileSync(path.join(ws, `projects/axes/assemblies/${p.name}.json`), 'utf8'));
        kinds.push(...file.items.map((it) => it.fitting.kind));
      }
    assert.deepEqual(kinds.sort(), [
      'belt-clamp',
      'belt-idler',
      'belt-plate',
      'drag-chain-end',
      'nut-carrier',
      'rail-jig',
      'slider',
      'wheel-plate',
    ]);
    // a name misspelt by hand is refused, saying those there are
    const plate = path.join(ws, 'projects/axes/assemblies/x-belt-base-1.json');
    fs.writeFileSync(plate, fs.readFileSync(plate, 'utf8').replace('"carriageDepth"', '"cariageDepth"'));
    cad.refused(/g2-clamp: no option "cariageDepth": it takes .*carriageDepth/, 'check', 'axes/x-belt-base-1');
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
