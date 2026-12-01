// cad uses what the user gave it (issue #384): --set on an assembly builds its items at the given values or refuses an
// unknown name, cad list's minutes come from the project's own printer, and cad set keeps a text variable's value as
// typed. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

// A tray (cad new's box: width 40, depth 30, tweak 10 to 200) placed twice in an assembly, home/pair
function pair(ws, cad) {
  cad('new', 'home/tray');
  fs.mkdirSync(path.join(ws, 'projects/home/assemblies'), { recursive: true });
  fs.writeFileSync(
    path.join(ws, 'projects/home/assemblies/pair.json'),
    JSON.stringify({
      title: 'Pair',
      kind: 'fit',
      items: [
        { id: 'a', object: 'tray' },
        { id: 'b', object: 'tray', at: [300, 0, 0] },
      ],
    }),
  );
}
const gramsOf = (l, id) => l.printed.find((p) => p.id === id).grams;

test('--set item.variable=value on an assembly builds that item at the value', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, cad);
    const before = cad.json('list', 'home/pair', '--json'),
      after = cad.json('list', 'home/pair', '--set', 'a.width=80', '--json');
    // a is twice as wide, so twice the plastic; b, not named, is as it was
    assert.ok(
      gramsOf(after, 'a') > gramsOf(before, 'a') * 1.8,
      `a: ${gramsOf(before, 'a')} g to ${gramsOf(after, 'a')} g`,
    );
    assert.equal(gramsOf(after, 'b'), gramsOf(before, 'b'));
    // the check builds at the value too: its title says what was set, and a value outside the tweak range is refused
    assert.match(cad('check', 'home/pair', '--set', 'a.width=80'), /Pair \(a\.width=80\)/);
    cad.refused(/a\.width|width/, 'check', 'home/pair', '--set', 'a.width=500');
  } finally {
    done();
  }
});

test('--set on an assembly refuses a name that is not an item and a variable by name', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, cad);
    cad.refused(/--set nonsense=1: .*<item>\.<variable>/, 'check', 'home/pair', '--set', 'nonsense=1');
    cad.refused(
      /--set c\.width=1: home\/pair has no item "c" \(items: a, b\)/,
      'check',
      'home/pair',
      '--set',
      'c.width=1',
    );
    cad.refused(
      /--set a\.nonsense=1: item a \(tray\) has no variable "nonsense" \(variables: width, depth, height, chamfer\)/,
      'check',
      'home/pair',
      '--set',
      'a.nonsense=1',
    );
    cad.refused(/c\.width/, 'list', 'home/pair', '--set', 'c.width=1');
  } finally {
    done();
  }
});

test("cad list's minutes follow the project's printer, and say so", () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, cad);
    const before = cad.json('list', 'home/pair', '--json');
    // a printer as the X1C but a quarter of its flow: each print takes four times as long
    const x1c = JSON.parse(fs.readFileSync(path.join(ws, 'rules/x1c.json'), 'utf8'));
    x1c.name = 'slow';
    x1c.rules.print_flow.value /= 4;
    fs.writeFileSync(path.join(ws, 'rules/slow.json'), JSON.stringify(x1c, null, 2));
    const project = path.join(ws, 'projects/home/project.json');
    fs.writeFileSync(project, JSON.stringify({ ...JSON.parse(fs.readFileSync(project, 'utf8')), printer: 'slow' }));
    const after = cad.json('list', 'home/pair', '--json');
    const a0 = before.printed.find((p) => p.id === 'a').minutes,
      a1 = after.printed.find((p) => p.id === 'a').minutes;
    assert.ok(a0 > 0);
    assert.ok(Math.abs(a1 - 4 * a0) <= 2, `minutes ${a0} on the X1C, ${a1} on a printer of a quarter the flow`);
    assert.equal(after.totals.printer, 'slow');
    assert.match(
      cad('list', 'home/pair'),
      /about \d+ min of printing \(an estimate from volume and slow's flow, 3 mm³\/s\)/,
    );
    // a printer whose rule set gives no flow: the usual 12 mm³/s, said to be assumed
    delete x1c.rules.print_flow;
    fs.writeFileSync(path.join(ws, 'rules/slow.json'), JSON.stringify(x1c, null, 2));
    assert.equal(cad.json('list', 'home/pair', '--json').totals.flowAssumed, true);
    assert.match(cad('list', 'home/pair'), /slow gives no print_flow: 12 mm³\/s assumed/);
  } finally {
    done();
  }
});

test("cad list says when the material's density was assumed", () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, cad);
    const project = path.join(ws, 'projects/home/project.json');
    fs.writeFileSync(
      project,
      JSON.stringify({ ...JSON.parse(fs.readFileSync(project, 'utf8')), material: 'unobtainium' }),
    );
    assert.match(cad('list', 'home/pair'), /no density known for unobtainium: 1\.25 g\/cm³ assumed/);
  } finally {
    done();
  }
});

test('cad set keeps text as typed for a text variable and a choice of strings, and a number choice as a number', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'home/tag');
    const file = path.join(ws, 'projects/home/objects/tag.json'),
      o = JSON.parse(fs.readFileSync(file, 'utf8'));
    o.variables.legend = { value: 'A', type: 'text', max: 3, rule: 'What the tag says' };
    o.variables.style = { value: 'plain', choice: ['plain', '007', '1'], rule: 'How the tag looks' };
    o.variables.turn = { value: 0, choice: [0, 90], rule: 'Which way it faces' };
    fs.writeFileSync(file, JSON.stringify(o, null, 2));
    const value = (k) => JSON.parse(fs.readFileSync(file, 'utf8')).variables[k].value;
    cad('set', 'home/tag', 'legend=007');
    assert.equal(value('legend'), '007');
    cad('set', 'home/tag', 'legend=1e3');
    assert.equal(value('legend'), '1e3');
    cad('set', 'home/tag', 'style=007');
    assert.equal(value('style'), '007');
    cad('set', 'home/tag', 'style=1');
    assert.equal(value('style'), '1');
    cad('set', 'home/tag', 'turn=90');
    assert.equal(value('turn'), 90);
    cad('set', 'home/tag', 'width=50');
    assert.equal(value('width'), 50);
  } finally {
    done();
  }
});

test("--set on an assembly reaches the link, as an object's does", async () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, cad);
    // the link says what was set, so its page and downloads are not taken for the file's own
    const { decode } = await import('@rulecad/model-link'),
      out = cad('link', 'home/pair', '--set', 'a.width=80,b.depth=20', '--long'),
      m = await decode(out.match(/view\s+(\S+)/)[1].split('#m=')[1]);
    assert.equal(m.set, 'a.width=80,b.depth=20');
  } finally {
    done();
  }
});

test('the commands that build an assembly as its file says refuse --set by name', () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, cad);
    // cad kit, plates and order would pass a --set over
    for (const cmd of ['kit', 'plates', 'order'])
      cad.refused(/takes no --set/, cmd, 'home/pair', '--set', 'a.width=80');
  } finally {
    done();
  }
});

test("cad add item --set keeps text as typed for the object's text variable", () => {
  const { ws, cad, done } = workspace();
  try {
    pair(ws, cad);
    const file = path.join(ws, 'projects/home/objects/tray.json'),
      o = JSON.parse(fs.readFileSync(file, 'utf8'));
    o.variables.legend = { value: 'A', type: 'text', max: 3, rule: 'What the tray says' };
    fs.writeFileSync(file, JSON.stringify(o, null, 2));
    cad('add', 'item', 'home/pair', '--id', 'c', '--object', 'tray', '--at', '600,0,0', '--set', 'legend=007,width=50');
    const items = JSON.parse(fs.readFileSync(path.join(ws, 'projects/home/assemblies/pair.json'), 'utf8')).items;
    assert.deepEqual(items.find((it) => it.id === 'c').set, { legend: '007', width: 50 });
  } finally {
    done();
  }
});
