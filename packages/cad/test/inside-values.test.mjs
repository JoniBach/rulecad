// Values an assembly gives the items of another assembly it holds (issue #1183): an item's "set" and "from", a pose, a
// layout and --set reach the part inside, its plate and the cut list, or are refused by the field that gives them.
// Before, all but a layout's were dropped without a word: the parts came out at their usual size and cad check passed.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, write, testDesign, BOX } from './helpers.mjs';
import { buildAssembly, assemblyOverrides, shapes } from '../lib/assembly.mjs';
import { readProblem } from '../lib/optimise.mjs';
import { openWorkspace, withWorkspace } from '../lib/workspace.mjs';

const mm = (value) => ({ value, unit: 'mm', rule: 'A size', tweak: { min: 1, max: 400 } });
const PROFILE = '2020-misumi-hfs5';
// A workspace with a block of 20 x 20 x 20 mm, and an assembly `stand` of it with a beam as long as the block is wide,
// ten times over
function stands() {
  const w = workspace();
  object(w.ws, 'home/block', { variables: { w: mm(20), d: mm(20), h: mm(20) } }, BOX);
  const at = openWorkspace(w.ws),
    assembly = (name, a) =>
      write(w.ws, `projects/home/assemblies/${name}.json`, {
        title: name,
        kind: 'fit',
        ...(a.items ? a : { items: a }),
      });
  assembly('stand', [
    { id: 'block', object: 'block' },
    { id: 'rail', beam: { profile: PROFILE, length: 'block.w * 10' }, at: [0, 100, 0] },
  ]);
  assembly('holder', [{ id: 'mid', assembly: 'stand', set: { 'block.w': 30 } }]);
  const build = (name, given = {}, opts = {}) => buildAssembly(`home/${name}`, [], given, { workspace: at, ...opts });
  return { ...w, at, assembly, build };
}
// A part's size as it is drawn, by its item: [x, y, z] in mm
function sizeOf(s, id) {
  const pts = s.parts.find((p) => p.leaf === id).triangles.flat();
  return [0, 1, 2].map((k) => {
    const v = pts.map((p) => p[k]);
    return +(Math.max(...v) - Math.min(...v)).toFixed(3);
  });
}
const widthOf = (s, id) => sizeOf(s, id)[0];

test('a value set on an item that is an assembly reaches the item inside: by set, by from, and two assemblies deep', async () => {
  const { assembly, build, done } = stands();
  try {
    assembly('set', [{ id: 'l', assembly: 'stand', set: { block: { w: 16 } } }]);
    const s = await build('set');
    assert.deepEqual(sizeOf(s, 'l.block'), [16, 20, 20]);
    assert.equal(s.values.l.block.w, 16, 'and what the assembly outside reads of it');
    assembly('from', [
      { id: 'post', object: 'block', set: { h: 25 } },
      { id: 'l', assembly: 'stand', from: { 'block.w': 'post.h / 2', block: { d: 'post.h + 1' } } },
    ]);
    assert.deepEqual(sizeOf(await build('from'), 'l.block'), [12.5, 26, 20]);
    // two deep: given from outside, and as the assembly between gives it
    assembly('deep', [
      { id: 'a', assembly: 'holder', set: { 'mid.block.w': 33 } },
      { id: 'b', assembly: 'holder' },
      { id: 'c', assembly: 'holder', from: { 'mid.block.w': 'a.mid.block.w + 1' } },
    ]);
    const deep = await build('deep');
    assert.deepEqual(
      ['a', 'b', 'c'].map((id) => widthOf(deep, `${id}.mid.block`)),
      [33, 30, 34],
    );
  } finally {
    done();
  }
});

test('what wins where several give one value is the same on an assembly as on an object', async () => {
  const { ws, assembly, build, done } = stands();
  try {
    write(ws, 'projects/home/layouts/pos.json', { rows: [['A']] });
    // each row gives the same variable in one more way, by the name an object's item and an assembly's item take
    const rows = (name) => [
      { set: { [name]: 11 } },
      { set: { [name]: 11 }, from: { [name]: '6 + 6' } },
      { set: { [name]: 11 }, from: { [name]: '6 + 6' }, posed: 13 },
      { set: { [name]: 11 }, from: { [name]: '6 + 6' }, posed: 13, given: 14 },
      { set: { [name]: 11 }, posed: 13, given: 14, repeat: { layout: 'pos', step: 50, each: { [name]: 15 } } },
    ];
    for (const [what, item, name, leaf] of [
      ['an object', { object: 'block' }, 'w', 'l'],
      ['an assembly', { assembly: 'stand' }, 'block.w', 'l.block'],
    ]) {
      const got = [];
      for (const { posed, given, ...more } of rows(name)) {
        assembly('one', {
          items: [{ id: 'l', ...item, ...more }],
          ...(posed ? { poses: { up: { [`l.${name}`]: posed } } } : {}),
        });
        const s = await build('one', given ? { l: { [name]: given } } : {});
        got.push(widthOf(s, more.repeat ? leaf.replace(/^l/, 'l-0-0') : leaf));
      }
      assert.deepEqual(got, [11, 12, 13, 14, 15], what);
    }
    // an assembly's own "set", and its own pose, give way to what the one outside gives
    assembly('one', {
      items: [{ id: 'l', assembly: 'stand', set: { 'block.w': 11 } }],
      poses: { up: { 'l.block.w': 13 } },
    });
    assembly('out', [
      { id: 'o', assembly: 'one', set: { 'l.block.w': 17 } },
      { id: 'p', assembly: 'one' },
    ]);
    const out = await build('out');
    assert.deepEqual([widthOf(out, 'o.l.block'), widthOf(out, 'p.l.block')], [17, 13]);
  } finally {
    done();
  }
});

test('copies with different values share no shape, no line of the list and no plate entry, and copies alike share theirs', async () => {
  const { ws, cad, assembly, build, done } = stands();
  try {
    assembly('three', [
      { id: 'a', assembly: 'stand', set: { 'block.w': 16 } },
      { id: 'b', assembly: 'stand', set: { 'block.w': 24 }, at: [300, 0, 0] },
      { id: 'c', assembly: 'stand', set: { block: { w: 16 } }, at: [600, 0, 0] },
    ]);
    const s = await build('three'),
      shape = (id) => s.parts.find((p) => p.leaf === id).shape;
    assert.equal(shapes(s.parts).shapes.length, 4, 'two blocks and two beams');
    assert.equal(shape('a.block'), shape('c.block'));
    assert.notEqual(shape('a.block'), shape('b.block'));
    const list = cad.json('list', 'home/three', '--json'),
      grams = Object.fromEntries(list.printed.map((p) => [p.id, p.grams]));
    // 16, 24 and 16 mm by 20 by 20 of PLA
    assert.equal(grams['a.block'], grams['c.block']);
    assert.ok(Math.abs(grams['b.block'] / grams['a.block'] - 1.5) < 0.02, JSON.stringify(grams));
    // the beams, as long as ten times each block's width
    assert.deepEqual(
      list.cut.marks.map((m) => [m.length, [...m.items].sort()]).sort((x, y) => x[0] - y[0]),
      [
        [160, ['a.rail', 'c.rail']],
        [240, ['b.rail']],
      ],
    );
    cad('plates', 'home/three');
    const plate = JSON.parse(fs.readFileSync(path.join(ws, 'projects/home/assemblies/three-base-1.json'), 'utf8'));
    assert.deepEqual(Object.fromEntries(plate.items.map((it) => [it.id, it.set])), {
      a_block: { w: 16 },
      b_block: { w: 24 },
      c_block: { w: 16 },
    });
  } finally {
    done();
  }
});

test("a pose that sets a variable inside an assembly draws the part so there, prints it as at rest, and reads the item's own variables at rest", async () => {
  const { ws, cad, assembly, build, done } = stands();
  try {
    assembly('bends', {
      items: [
        { id: 'l', assembly: 'stand', set: { 'block.w': 16 } },
        { id: 'b', object: 'block', set: { w: 16 }, at: [300, 0, 0] },
      ],
      poses: {
        bent: { 'l.block.w': 'l.block.w + 5', 'b.w': 'b.w + 5' },
        rest: {},
      },
    });
    const s = await build('bends'), // (the first pose is the one drawn)
      widths = (x) => ['l.block', 'b'].map((id) => widthOf(x, id));
    assert.deepEqual(widths(s), [21, 21]);
    assert.deepEqual(widths(s.at('rest')), [16, 16]);
    assert.deepEqual(widths(s.at('bent')), [21, 21]);
    cad('plates', 'home/bends');
    const plate = JSON.parse(fs.readFileSync(path.join(ws, 'projects/home/assemblies/bends-base-1.json'), 'utf8'));
    assert.deepEqual(Object.fromEntries(plate.items.map((it) => [it.id, it.set])), {
      l_block: { w: 16 },
      b: { w: 16 },
    });
  } finally {
    done();
  }
});

test('a name no item inside has, and a value none takes, are refused with a code and the field that gives them', async () => {
  const { ws, assembly, build, done } = stands();
  try {
    write(ws, 'projects/home/layouts/pos.json', { rows: [['A']] });
    const l = (more, item = { assembly: 'stand' }) => ({ items: [{ id: 'l', ...item, ...more }] }),
      pose = (sets) => ({ ...l({}), poses: { rest: {}, up: sets } }),
      layout = (more) => l({ repeat: { layout: 'pos', step: 50, ...more } });
    for (const [a, at, says] of [
      [l({ set: { 'blok.w': 16 } }), 'items[0].set["blok.w"]', /no item "blok" \(did you mean "block"\?\)/],
      [l({ set: { block: { wide: 16 } } }), 'items[0].set.block.wide', /has no variable "wide" \(variables: w, d, h\)/],
      [l({ set: { 'block.w': 900 } }), 'items[0].set["block.w"]', /is 900: w must be a number from 1 to 400/],
      [l({ set: { 'block.w': '2 * 8' } }), 'items[0].set["block.w"]', /An expression goes in the item's "from"/],
      [l({ from: { 'block.w': '2 * 800' } }), 'items[0].from["block.w"]', /is 1600: w must be/],
      [l({ from: { 'block.x': '2' } }), 'items[0].from["block.x"]', /has no variable "x"/],
      [l({ set: { w: 16 } }), 'items[0].set.w', /as <item>\.<variable>/],
      [l({ set: { 'block.w': 16, block: { w: 17 } } }), 'items[0].set.block.w', /gives block\.w twice/],
      [l({ set: { 'rail.length': 16 } }), 'items[0].set["rail.length"]', /rail is a beam, which takes no value/],
      [l({ set: { 'mid.w': 1 } }, { assembly: 'holder' }), 'items[0].set["mid.w"]', /as mid\.<item>\.<variable>/],
      [
        l({ set: { 'mid.block.wide': 1 } }, { assembly: 'holder' }),
        'items[0].set["mid.block.wide"]',
        /stand's item block \(block\) has no variable "wide"/,
      ],
      // in a layout and in a pose too, one that is not drawn among them
      [layout({ each: { 'blok.w': 3 } }), 'items[0].repeat.each["blok.w"]', /no item "blok"/],
      [layout({ rows: { 'block.w': [900] } }), 'items[0].repeat.rows["block.w"]', /w must be a number/],
      [pose({ 'l.block.wide': 3 }), 'poses.up["l.block.wide"]', /has no variable "wide"/],
      [pose({ 'l.block.w': 900 }), 'poses.up["l.block.w"]', /w must be a number/],
      [pose({ 'm.w': 3 }), 'poses.up["m.w"]', /no item "m"/],
      // and a field the item's kind does not read
      [l({ variant: 'wide' }), 'items[0].variant', /"variant" is not read on an assembly/],
      [l({ set: { length: 9 } }, { beam: { profile: PROFILE, length: 50 } }), 'items[0].set', /not read on a beam/],
      [l({ from: { width: '9' } }, { bought: '608zz' }), 'items[0].from', /not read on a bought part/],
    ]) {
      assembly('bad', a);
      await assert.rejects(
        () => build('bad'),
        (e) => {
          assert.equal(e.code, 'assembly.set', `${JSON.stringify(a)}: ${e.message}`);
          assert.equal(e.path, at);
          assert.equal(e.file, path.join('projects', 'home', 'assemblies', 'bad.json'));
          assert.match(e.message, says);
          return true;
        },
      );
    }
    // a copy's name, where the item's is asked
    assembly('row', [{ id: 'key', object: 'block', repeat: { x: { count: 2, step: 40 } } }]);
    assembly('bad', l({ set: { 'key-1.w': 9 } }, { assembly: 'row' }));
    await assert.rejects(() => build('bad'), /key-1 is a copy of row's item key.*name key/);
  } finally {
    done();
  }
});

test('--set, cad set, cad add and cad remove read a value inside an assembly as cad check does', async () => {
  const { ws, at, cad, assembly, build, done } = stands();
  try {
    assembly('out', [{ id: 'l', assembly: 'stand', set: { 'block.w': 16 } }]);
    const given = (set) => withWorkspace(at, () => assemblyOverrides('home/out', set));
    assert.equal(widthOf(await build('out', given({ 'l.block.w': '18' })), 'l.block'), 18);
    assert.throws(() => given({ 'l.blok.w': '18' }), /--set l\.blok\.w=18: the assembly stand has no item "blok"/);
    assert.throws(() => given({ 'l.w': '18' }), /as l\.<item>\.<variable>/);
    assert.throws(() => given({ 'l.rail.length': '18' }), /rail is a beam/);
    // a text variable's value stays as it is typed, an assembly deep as on an object
    object(
      ws,
      'home/tag',
      { variables: { w: mm(9), d: mm(9), h: mm(9), says: { value: 'A', type: 'text', rule: 'Its word' } } },
      BOX,
    );
    assembly('tags', [{ id: 'tag', object: 'tag' }]);
    cad(
      'add',
      'item',
      'home/out',
      '--id',
      't',
      '--assembly',
      'tags',
      '--at',
      '90,0,0',
      '--set',
      'tag.says=007,tag.w=12',
    );
    const file = path.join(ws, 'projects/home/assemblies/out.json'),
      items = () => JSON.parse(fs.readFileSync(file, 'utf8')).items;
    assert.deepEqual(items()[1].set, { 'tag.says': '007', 'tag.w': 12 });
    cad('set', 'home/out', 't.set["tag.w"]=13');
    assert.equal(items()[1].set['tag.w'], 13);
    const before = fs.readFileSync(file, 'utf8');
    cad.refused(
      /has no variable "wide"/,
      'add',
      'item',
      'home/out',
      '--id',
      'u',
      '--assembly',
      'tags',
      '--set',
      'tag.wide=1',
    );
    cad.refused(/w must be a number from 1 to 400/, 'set', 'home/out', 't.set["tag.w"]=1300');
    assert.equal(fs.readFileSync(file, 'utf8'), before, 'nothing written');
    // a variable set from outside, written either way, or worked out with from, is not taken out of its object
    assembly('reads', [
      { id: 'a', assembly: 'tags', set: { tag: { w: 12 } } },
      { id: 'b', assembly: 'tags', from: { 'tag.w': '3 * 4' } },
      { id: 'c', object: 'tag', from: { w: '3 * 4' } },
    ]);
    const { refs } = cad.run('remove', 'home/tag', 'w', '--json').json.error;
    for (const r of [
      'item a of home/reads sets tag.w',
      'item b of home/reads sets tag.w (from)',
      'item c of home/reads sets w (from)',
    ])
      assert.ok(refs.includes(r), `${r}, in ${refs.join('; ')}`);
  } finally {
    done();
  }
});

test('a problem placed in an assembly is read where an assembly inside it draws the same problem, by its own value or one it is given', async () => {
  const { ws, at, assembly, done } = stands();
  try {
    const problem = { type: 'problem', value: 'none' };
    object(
      ws,
      'home/plate',
      { variables: { problem }, anchors: { pivot: { at: [0, 0, 4] } } },
      testDesign('optimised-outline-or-block'),
    );
    object(ws, 'home/bar', { anchors: { end: { at: [0, 0, 0] } } }, testDesign('bar-20x4x4'));
    write(ws, 'projects/home/problems/plate.json', {
      title: 'The plate under the bar',
      uses: ['x1c'],
      material: 'pla',
      thickness: 4,
      cell: 1,
      volume: 0.4,
      steps: 30,
      in: { assembly: 'bench', item: 'plate' },
      space: { at: [10, 0], size: [40, 30] },
      supports: [
        { joint: 'hinge', r: 2 },
        { at: [28, -10], r: 2 },
      ],
      loads: [{ at: [14, 14], r: 1.5, force: [0, -10] }],
    });
    const plate = { id: 'plate', object: 'plate', set: { problem: 'plate' } };
    assembly('drawn', [plate]);
    assembly('plain', [{ id: 'plate', object: 'plate' }]);
    for (const spare of [{ assembly: 'drawn' }, { assembly: 'plain', set: { 'plate.problem': 'plate' } }]) {
      assembly('bench', {
        items: [plate, { id: 'bar', object: 'bar' }, { id: 'spare', ...spare, at: [0, 90, 0] }],
        joints: [{ id: 'hinge', type: 'revolute', parent: 'plate.pivot', child: 'bar.end', min: 0, max: 90 }],
      });
      const r = await withWorkspace(at, () => readProblem('home', 'plate'));
      assert.deepEqual(r.problem.supports[0].at, [0, 0], JSON.stringify(spare));
    }
  } finally {
    done();
  }
});
