// cad plates and cad kit held to cad list (issue #1158): every part the list counts as printed is on a plate, or is
// named as left off with the reason. The printed fittings and beams of an assembly inside another were left out without
// a word, and so were a printed beam's copies, a levelling foot's pad inside another assembly, and, in a kit, a part
// bigger than the bed. What an edit to a plate does is in plates-names.test.mjs. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, runNode, BOX, CAD } from './helpers.mjs';
import { validate, schema } from '../lib/schema.mjs';

const mm = (value, rule) => ({ value, unit: 'mm', rule, tweak: { min: 1, max: 900 } });
const block = { variables: { w: mm(20, 'Width'), d: mm(20, 'Depth'), h: mm(10, 'Height') } };
const PROFILE = '2020-misumi-hfs5';
const beam = (id, from, to, profile = PROFILE) => ({ id, beam: { profile }, from, to });
const x1 = beam('x1', [0, 0, 0], [400, 0, 0]);
// An assembly of the project home
const assembly = (ws, name, a) =>
  write(ws, `projects/home/assemblies/${name}.json`, { title: name, kind: 'fit', ...a });
const readPlate = (ws, name) =>
  JSON.parse(fs.readFileSync(path.join(ws, `projects/home/assemblies/${name}.json`), 'utf8'));

// The bench's kit of fittings for a 2020 beam, each an item of its own (issue #1158's case)
const KIT = JSON.parse(
  fs.readFileSync(new URL('../../examples/bench/projects/fittings/assemblies/kit-2020.json', CAD), 'utf8'),
);

// Assemblies that between them have a printed part from each thing that makes one: an item's own, a guide, a join, a
// generated frame, a panel, a mount, a run of wire, a repeat
const MAKERS = {
  kit: { items: KIT.items.filter((it) => /-[12]$/.test(it.id)) },
  objects: {
    items: [
      { id: 'block', object: 'block', repeat: { x: { count: 2, step: 40 } } },
      { id: 'tall', object: 'block', set: { h: 30 }, at: [0, 60, 0] },
      { id: 'bar', object: 'metal', at: [0, 120, 0] },
    ],
  },
  // printed beams: one drilled by a number of the assembly's own, and one repeated
  beams: {
    items: [
      { id: 'block', object: 'block', at: [0, 200, 0] },
      {
        id: 'post',
        beam: {
          profile: 'profile-1515-printed',
          length: 'block.w * 3',
          printed: { pose: 'lying' },
          ops: [{ op: 'drill', at: 'top@20', diameter: 'block.w / 5' }],
        },
      },
      {
        id: 'leg',
        beam: { profile: 'profile-1515-printed', length: 50, printed: true },
        at: [100, 0, 0],
        repeat: { x: { count: 2, step: 40 } },
      },
    ],
  },
  // fittings of their own, a pad with the foot, and a clip repeated
  fittings: {
    items: [
      x1,
      { id: 'foot', fitting: { kind: 'levelling-foot', profile: PROFILE }, at: 'x1.a' },
      {
        id: 'clip',
        fitting: { kind: 'cable-clip', profile: PROFILE },
        at: [60, 60, 0],
        repeat: { x: { count: 2, step: 40 } },
      },
    ],
  },
  joins: {
    items: [
      beam('x1', [0, 0, 0], [300, 0, 0]),
      beam('y1', [10, 0, 10], [10, 0, 210]),
      beam('x2', [300, 0, 0], [600, 0, 0]),
    ],
    joins: [
      { kind: 'gusset', a: 'y1.a', b: 'x1.top@10', fitting: 'printed' },
      { kind: 'splice', a: 'x2.a', b: 'x1.b', fitting: 'printed' },
    ],
  },
  rail: {
    items: [x1],
    guides: [{ kind: 'rail', rail: 'rail-mgn7', on: 'x1.top', length: 200, from: 100, nut: 'printed' }],
  },
  belt: {
    items: [x1],
    guides: [
      { kind: 'rail', rail: 'rail-mgn12', carriage: 'MGN12H', on: 'x1.top', from: 100, length: 200, nut: 'drop-in' },
      { kind: 'belt', guide: 'g1', motor: { model: 'nema17' }, accel: 3000 },
    ],
  },
  services: {
    items: [
      beam('rail', [0, 0, 0], [400, 0, 0]),
      { id: 'psu', bought: 'supply-24v', variant: 'LRS-50-24', mount: { on: 'rail.top@-90' } },
    ],
    wires: [{ from: 'rail.a', to: 'rail.b', via: [{ along: 'rail.front', from: 20, to: 380 }] }],
  },
  frame: {
    frame: {
      ...{ kind: 'portal', profile: PROFILE, inside: [200, 200], feet: 'levelling', caps: false },
      supports: { 'z1.a': 'fixed', 'z2.a': 'fixed' },
    },
  },
};
// (what each has to have among its printed parts, so that a maker that makes nothing here is seen)
const MADE = {
  kit: ['bracket-1', 'foot-2-pad', 'cap-1', 'clip-1', 'carrier-2'],
  objects: ['block-1', 'tall'],
  beams: ['post', 'leg-0', 'leg-1'],
  fittings: ['foot', 'foot-pad', 'clip-1'],
  joins: ['y1-x1-gusset', 'x2-x1-splice'],
  rail: ['g1-nuts'],
  belt: ['g2-plate'],
  services: ['psu-mount', 'w1-clip-2'],
  frame: ['foot-z1-pad'],
};

// What cad list counts as printed of each assembly named, and the plates cad plates makes of it, in a process of its own
// (a file, not node -e: a worker thread a design's finite elements start takes its parent's -e as its own)
function laidOut(ws, refs, options = {}) {
  fs.writeFileSync(
    path.join(ws, 'probe.mjs'),
    `
    const lib = (f) => import(${JSON.stringify(new URL('./lib/', CAD).href)} + f);
    const { buildAssembly } = await lib('assembly.mjs'), { platesOf } = await lib('plates.mjs'),
      { shoppingList } = await lib('list.mjs');
    const out = {};
    for (const ref of ${JSON.stringify(refs)}) {
      const s = await buildAssembly(ref),
        r = await platesOf(s, ${JSON.stringify(options)}).catch((e) => {
          if (e.code !== 'plates.empty') throw e;
          return { plates: [], left: e.left };
        });
      out[ref] = { printed: shoppingList(s).printed, plates: r.plates, left: r.left };
    }
    console.log(JSON.stringify(out));
    `,
  );
  return JSON.parse(
    runNode('list and lay out each', [path.join(ws, 'probe.mjs')], {
      cwd: ws,
      env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
    }),
  );
}

test('every part cad list counts as printed is on a plate, at any depth and for each thing that makes one, under a name of its own', () => {
  const { ws, done } = workspace();
  try {
    object(ws, 'home/block', block, BOX);
    object(ws, 'home/metal', { ...block, material: 'aluminium' }, BOX);
    for (const [name, a] of Object.entries(MAKERS)) {
      assembly(ws, name, a);
      // the same assembly twice in another: once in one more between them, once by itself
      assembly(ws, `${name}-mid`, { items: [{ id: 'in', assembly: name }] });
      assembly(ws, `${name}-twice`, {
        items: [
          { id: 'one', assembly: `${name}-mid` },
          { id: 'two', assembly: name, at: [0, 0, 1000] },
        ],
      });
    }
    const seen = laidOut(
      ws,
      Object.keys(MAKERS).flatMap((name) => [`home/${name}`, `home/${name}-twice`]),
      { write: true },
    );
    const parts = (r) => r.plates.flatMap((p) => p.parts),
      sum = (list) => list.reduce((t, x) => t + x.grams, 0);
    for (const name of Object.keys(MAKERS)) {
      const own = seen[`home/${name}`],
        twice = seen[`home/${name}-twice`];
      for (const id of MADE[name])
        assert.ok(
          own.printed.some((x) => x.id === id),
          `${name} has ${id}`,
        );
      for (const [ref, r] of Object.entries({ [name]: own, [`${name}-twice`]: twice })) {
        assert.deepEqual(
          parts(r)
            .map((p) => p.from ?? p.id)
            .sort(),
          r.printed.map((x) => x.id).sort(),
          `${ref}: what is listed as printed is what the plates hold, each once`,
        );
        const ids = parts(r).map((p) => p.id);
        assert.equal(new Set(ids).size, ids.length, `${ref}: no two parts share a name`);
        assert.ok(Math.abs(sum(r.plates) - sum(r.printed)) < 0.01, `${ref}: the plates weigh what the list does`);
      }
      // the parts of each copy are the assembly's own: as many, named by the way to them, of the same size
      const size = (p) => `${p.w} x ${p.d}`,
        of = (way, sep) => own.printed.map((x) => `${way}${sep}${x.id}`);
      assert.deepEqual(twice.printed.map((x) => x.id).sort(), [...of('one.in', '.'), ...of('two', '.')].sort());
      assert.deepEqual(
        parts(twice)
          .map((p) => p.id)
          .sort(),
        [...of('one_in', '_'), ...of('two', '_')].sort(),
      );
      const sizes = new Map(parts(own).map((p) => [p.id, size(p)]));
      for (const p of parts(twice)) assert.equal(size(p), sizes.get(p.id.replace(/^(one_in|two)_/, '')), p.id);
      // and each file is in a form an assembly's file takes
      for (const p of [...own.plates, ...twice.plates])
        assert.deepEqual(validate(readPlate(ws, p.name), schema('assembly')), [], `${p.name}: by its schema`);
      assert.deepEqual([own.left, twice.left], [[], []], `${name}: none is left off`);
    }
  } finally {
    done();
  }
});

test("cad plates, cad check of the plate and cad kit take fittings two assemblies down, a levelling foot's pad with its foot", () => {
  const { ws, cad, done } = workspace();
  try {
    const of = ['foot-1', 'cap-1', 'clip-1', 'carrier-1'],
      items = KIT.items.filter((it) => of.includes(it.id)),
      ids = [...of, 'foot-1-pad'].map((id) => `box.kit.${id}`).sort();
    assembly(ws, 'kit', { items });
    assembly(ws, 'hold', { items: [{ id: 'kit', assembly: 'kit' }] });
    assembly(ws, 'deep', { items: [{ id: 'box', assembly: 'hold' }] });
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: [] });
    const [own] = cad.json('plates', 'home/kit', '--json').plates,
      list = cad.json('list', 'home/deep', '--json');
    assert.deepEqual(list.printed.map((x) => x.id).sort(), ids);
    const r = cad.json('plates', 'home/deep', '--json');
    assert.deepEqual(
      r.plates.map((p) => [p.name, p.grams, p.parts.map((x) => x.from).sort()]),
      [['deep-base-1', own.grams, ids]],
    );
    const plate = cad.findings('check', 'home/deep-base-1', '--json');
    assert.deepEqual(
      plate.filter((x) => x.level === 'fail'),
      [],
    );
    // the kit: its plate, with every part named, and the pad said to go with its foot
    const kit = cad.json('kit', 'home/deep', '--json');
    assert.deepEqual([kit.plates.map((p) => p.parts), kit.left], [[5], []]);
    assert.ok(kit.files.includes('print/deep-base-1.3mf'));
    const page = fs.readFileSync(path.join(ws, 'exports/home/deep-kit/README.md'), 'utf8');
    for (const id of ids) assert.ok(page.includes(id.replaceAll('.', '_')), id);
    assert.match(page, /box\.kit\.foot-1-pad is printed beside the part it goes with \(box\.kit\.foot-1\)/);
    // run again, the plate stands
    const again = cad.json('plates', 'home/deep', '--json');
    assert.deepEqual([again.repacked, again.plates[0].stood], [[], true]);
    // cad check weighs the pad with the rest (beside a bought beam: it weighs a machine, not a plate)
    assembly(ws, 'rail', { items: [x1, { id: 'foot', fitting: items[0].fitting, at: 'x1.a' }] });
    assembly(ws, 'stand', { items: [{ id: 'in', assembly: 'rail' }] });
    const mass = cad.run('check', 'home/stand', '--json').json.findings.find((x) => x.code === 'mass.parts');
    assert.deepEqual(Object.keys(mass.values.parts).sort(), ['in.foot', 'in.foot-pad']);
  } finally {
    done();
  }
});

test('cad plates: parts whose names on a plate would be one are told apart, and the order the items are written in moves none', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/block', block, BOX);
    const sized = (id, h, y) => ({ id, object: 'block', set: { h }, at: [0, y, 0] });
    assembly(ws, 'inner', { items: [sized('b', 11, 0), sized('b_c', 12, 40)] });
    assembly(ws, 'inner-b', { items: [sized('c', 13, 0)] });
    const items = [
      { id: 'a', assembly: 'inner' },
      { id: 'a_b', assembly: 'inner-b', at: [100, 0, 0] },
      sized('a_b_c-2', 14, 200),
    ];
    assembly(ws, 'outer', { items });
    const heights = () => {
      const r = cad.json('plates', 'home/outer', '--json');
      return Object.fromEntries(r.plates.flatMap((p) => readPlate(ws, p.name).items.map((it) => [it.id, it.set.h])));
    };
    // (a.b_c and a_b.c are both a_b_c, and a_b_c-2 is an item's own)
    const want = { a_b: 11, a_b_c: 12, 'a_b_c-3': 13, 'a_b_c-2': 14 };
    assert.deepEqual(heights(), want);
    assert.deepEqual(
      cad.findings('check', 'home/outer-base-1', '--json').filter((x) => x.level === 'fail'),
      [],
    );
    assembly(ws, 'outer', { items: [...items].reverse() });
    assert.deepEqual(heights(), want);
    // an item of the assembly's own keeps its name
    assembly(ws, 'outer', { items: [...items, sized('a_b_c', 15, 300)] });
    assert.deepEqual(heights(), { ...want, a_b_c: 15, 'a_b_c-3': 12, 'a_b_c-4': 13 });
    // in words a numbered name is said with that id, and no other is
    const named = 'a_b, a_b_c-2, a_b_c-4 (a_b.c in cad list), a_b_c-3 (a.b_c in cad list), a_b_c';
    assert.ok(cad('plates', 'home/outer').includes(`: ${named}\n`));
    cad('kit', 'home/outer');
    const page = () => fs.readFileSync(path.join(ws, 'exports/home/outer-kit/README.md'), 'utf8');
    assert.ok(page().includes(`| ${named} |`), page());
    // one taken off by hand is said by its id in cad list too
    const plate = readPlate(ws, 'outer-base-1');
    plate.items = plate.items.filter((it) => it.id !== 'a_b_c-4');
    write(ws, 'projects/home/assemblies/outer-base-1.json', plate);
    assert.deepEqual(cad.json('plates', 'home/outer', '--json').off, [
      { part: 'a_b_c-4', from: 'a_b.c', plate: 'outer-base-1' },
    ]);
    const off = /a_b_c-4 \(a_b\.c in cad list\) is on (?:no plate|none of these plates): it was taken off/;
    assert.match(cad('plates', 'home/outer'), off);
    cad('kit', 'home/outer');
    assert.match(page(), off);
  } finally {
    done();
  }
});

test("cad list and cad check of a plate count what is on it: a numbered foot brings no pad beside the plate's own", () => {
  const { ws, cad, done } = workspace();
  try {
    const foot = (id) => ({ id, fitting: { kind: 'levelling-foot', profile: PROFILE } });
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: [] });
    assembly(ws, 'inner', { items: [foot('foot')] });
    assembly(ws, 'feet', {
      items: [
        { ...foot('a_foot'), at: [80, 0, 0] },
        { id: 'a', assembly: 'inner' },
      ],
    });
    const list = (name) => cad.json('list', `home/${name}`, '--json'),
      [plate] = cad.json('plates', 'home/feet', '--json').plates,
      ids = ['a_foot', 'a_foot-2', 'a_foot-pad', 'a_foot-pad-2'],
      on = list('feet-base-1');
    assert.deepEqual(plate.parts.map((x) => x.id).sort(), ids);
    assert.deepEqual(on.printed.map((x) => x.id).sort(), ids);
    assert.ok(Math.abs(on.totals.printedGrams - list('feet').totals.printedGrams) < 0.11, 'the plate weighs its parts');
    // (one taken off by hand is not on it, and not counted)
    const file = readPlate(ws, 'feet-base-1');
    write(ws, 'projects/home/assemblies/feet-base-1.json', {
      ...file,
      items: file.items.filter((it) => it.id !== 'a_foot-pad'),
    });
    assert.deepEqual(
      list('feet-base-1')
        .printed.map((x) => x.id)
        .sort(),
      ['a_foot', 'a_foot-2', 'a_foot-pad-2'],
    );
  } finally {
    done();
  }
});

test('cad plates: a plate from before stands as edited, and the parts inside another assembly go on one of their own', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/block', block, BOX);
    const clips = (kind) => assembly(ws, 'clips', { items: [{ id: 'clip', fitting: { kind, profile: PROFILE } }] });
    clips('cable-clip');
    const own = { id: 'block', object: 'block' };
    assembly(ws, 'box', { items: [own] });
    cad('plates', 'home/box');
    // (moved by hand: an earlier cad wrote a plate of the block alone for the assembly below too)
    const file = path.join(ws, 'projects/home/assemblies/box-base-1.json'),
      plate = readPlate(ws, 'box-base-1');
    plate.items[0].at = [50, 50, 0];
    write(ws, 'projects/home/assemblies/box-base-1.json', plate);
    const mine = fs.readFileSync(file, 'utf8');
    assembly(ws, 'box', { items: [own, { id: 'in', assembly: 'clips', at: [60, 0, 0] }] });
    const run = () => {
      const r = cad.json('plates', 'home/box', '--json');
      return [r.plates.map((p) => [p.name, p.parts.map((x) => x.id)]), r.repacked, r.kept];
    };
    const both = [
      ['box-base-1', ['block']],
      ['box-base-2', ['in_clip']],
    ];
    assert.deepEqual(run(), [both, ['box-base-2'], []]);
    assert.equal(fs.readFileSync(file, 'utf8'), mine, 'the edited plate, byte for byte');
    assert.deepEqual(run(), [both, [], []], 'and both stand');
    // the inner assembly's fitting changes: its plate alone is packed again
    clips('end-cap');
    assert.deepEqual(run(), [both, ['box-base-2'], []]);
    assert.equal(fs.readFileSync(file, 'utf8'), mine);
  } finally {
    done();
  }
});

// A block with two holes down through it for an M8, as v.fixings draws them
const holed = (h, hole) => `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  return v.ops.subtract(cuboid({ size: [40, 20, ${h}], center: [0, 0, ${h / 2}] }), ...[-12, 12].map((x) => v.fixings.hole('M8', { ${hole}, at: [x, 0, ${h}] })))
}
`;

test('cad plates and cad kit name each printed part that goes on no plate, with why: one bigger than the bed, a printed bolt', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/block', block, BOX);
    const big = { id: 'long', object: 'block', set: { w: 400 } };
    assembly(ws, 'big', { items: [{ id: 'block', object: 'block', at: [0, 60, 0] }, big] });
    assembly(ws, 'only', { items: [big] });
    const why = 'it is bigger than the 256 mm bed takes with 0.84 mm left at each edge (254.32 mm)',
      left = [{ part: 'long', why }];
    const r = cad.run('plates', 'home/big', '--json');
    assert.equal(r.status, 1, 'a part too big still fails the run');
    assert.deepEqual(r.json.left, left);
    assert.deepEqual(
      r.json.plates.map((p) => p.parts.map((x) => x.id)),
      [['block']],
    );
    for (const name of ['big', 'only']) {
      assert.deepEqual(cad.json('kit', `home/${name}`, '--json').left, left, name);
      const page = fs.readFileSync(path.join(ws, `exports/home/${name}-kit/README.md`), 'utf8');
      assert.ok(page.includes(`long is on no plate of this kit: ${why}.`), page);
    }
    assert.match(cad('kit', 'home/big'), /long is on no plate: it is bigger than the 256 mm bed takes/);
    // one as wide as a plate has room for goes on, and one a little wider, narrower than the bed still, is told why not
    const wide = (id, w, y) => ({ id, object: 'block', set: { w }, at: [0, y, 0] });
    assembly(ws, 'edge', { items: [wide('fits', 254.32, 0), wide('edge', 254.34, 60)] });
    const edge = cad.run('plates', 'home/edge', '--json').json;
    assert.deepEqual(
      [edge.plates.flatMap((p) => p.parts.map((x) => x.id)), edge.left, edge.findings.map((x) => x.text)],
      [
        ['fits'],
        [{ part: 'edge', why }],
        [
          'edge (block) is 254.34 × 20 mm: bigger than the 256 mm bed takes with 0.84 mm left at each edge (254.32 mm), so it has no plate: split it or turn it',
        ],
      ],
    );
    // inside another assembly it has its id in cad list, in the finding too
    assembly(ws, 'crate', { items: [{ id: 'in', assembly: 'big' }] });
    const crate = cad.run('plates', 'home/crate', '--json').json;
    assert.deepEqual([crate.left, crate.findings.map((x) => x.refs.item)], [[{ part: 'in.long', why }], ['in.long']]);
    // two printed bolts, which cad list has among the printed parts, by themselves and inside another assembly
    const anchors = { h1: { at: [-12, 0, 6], axis: [0, 0, 1] }, h2: { at: [12, 0, 6], axis: [0, 0, 1] } },
      threads = (material) => {
        object(ws, 'home/base', { uses: ['x1c'], material }, holed(24, "kind: 'thread', depth: 22"));
        object(ws, 'home/bracket', { uses: ['x1c'], material, anchors }, holed(6, 'depth: 6'));
      };
    threads('pla');
    assembly(ws, 'joint', {
      items: [
        { id: 'base', object: 'base' },
        { id: 'bracket', object: 'bracket', at: [0, 0, 24] },
      ],
      fits: [{ a: 'bracket', b: 'base', min: 0, max: 0.05 }],
      fasten: [{ screw: 'M8 hex printed', through: ['bracket'], into: 'base', at: ['bracket.h1', 'bracket.h2'] }],
    });
    assembly(ws, 'held', { items: [{ id: 'j', assembly: 'joint' }] });
    for (const name of ['joint', 'held']) {
      const bolt = cad.json('list', `home/${name}`, '--json').printed.find((x) => x.bolt),
        said = cad.json('kit', `home/${name}`, '--json');
      assert.match(bolt.id, /^M8x\d+ hex printed$/);
      assert.deepEqual(
        said.left.map((x) => [x.part, x.count]),
        [[bolt.id, 2]],
      );
      assert.match(said.left[0].why, /a printed bolt, and a plate takes none/);
      assert.equal(said.plates[0].parts, 2);
      const page = fs.readFileSync(path.join(ws, `exports/home/${name}-kit/README.md`), 'utf8');
      assert.match(page, /hex printed \(2 of them\) is on no plate of this kit: it is a printed bolt/);
    }
    assert.match(cad('plates', 'home/held'), /hex printed \(2 of them\) is on no plate: it is a printed bolt/);
    // with nothing else printed there is no plate, and the refusal names them
    threads('aluminium');
    cad.refused(/nothing printed to put on a plate; M8x\d+ hex printed: it is a printed bolt/, 'plates', 'home/joint');
  } finally {
    done();
  }
});

// The examples whose parts go on by the way above: a printed fitting, a printed beam, an assembly inside another, and
// parts printed together in place, which the list gives one row. Every other example has objects of its own alone, but
// thin-picro/macropad-front, whose keys are assemblies as launcher/exit's pistol is: it takes minutes to build
const EXAMPLES = {
  'examples/bench': [
    ...['fittings/kit-2020', 'axes/x-belt', 'benchmarks/joint-test', 'benchmarks/beam-test'],
    ...['launcher/exit', 'benchmarks/shoulder-pip-drive'],
  ],
  'packages/create-rulecad/machines/frame': ['frame/box'],
};

test('the examples with printed fittings, printed beams, an assembly inside or parts printed in place: each part cad list counts as printed is on a plate or named as left off', () => {
  for (const [from, refs] of Object.entries(EXAMPLES)) {
    const { ws, done } = workspace();
    try {
      const own = (f) => !/(^|[\\/])(node_modules|\.cache|exports)$/.test(f);
      fs.cpSync(fileURLToPath(new URL(`../../${from}`, CAD)), ws, { recursive: true, filter: own });
      const seen = laidOut(ws, refs);
      for (const ref of refs) {
        const r = seen[ref];
        assert.ok(r.printed.length, ref);
        assert.deepEqual(
          [...r.plates.flatMap((p) => p.parts.map((x) => x.from ?? x.id)), ...r.left.map((x) => x.part)].sort(),
          r.printed.flatMap((x) => x.inPlace ?? [x.id]).sort(),
          `${from}, ${ref}`,
        );
      }
    } finally {
      done();
    }
  }
});
