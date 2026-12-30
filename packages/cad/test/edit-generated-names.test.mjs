// Edit validation and the names a build makes (issue #472): an edit may name an item or joint the build makes from an
// entry and the file never holds (a guide's g1-carriage-1, a panel's door-hinge, a mount's psu-mount, a join's
// y1-x1-bracket). lib/edit.mjs madeBy reads those names from the tables of the modules that make them
// (lib/made-names.mjs). Here a set of small assemblies is built that makes every kind of such name, and each name a build
// makes must be one madeBy accepts; and each ending in every maker's table must be one a build makes, so a table entry
// the build no longer makes fails too. The same builds are laid out as cad plates lays them, and each plate file it
// writes, and each generated frame cad frame --expand writes out, is held to the schema cad check reads it by (issue
// #1147). The shared helpers are in ./helpers.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, runNode, CAD } from './helpers.mjs';

const lib = (f) => import(new URL(`./lib/${f}`, CAD).href);

const beam = (id, from, to, profile = '2020-misumi-hfs5') => ({ id, beam: { profile }, from, to });
const x1 = beam('x1', [0, 0, 0], [400, 0, 0]);
const bay = [
  beam('x1', [0, 0, 0], [400, 0, 0]),
  beam('x2', [0, 0, 300], [400, 0, 300]),
  beam('z1', [10, 0, 10], [10, 0, 290]),
  beam('z2', [390, 0, 10], [390, 0, 290]),
];
const panel = (id, extra) => ({
  id,
  panel: { sheet: 'acrylic', thickness: 3, bay: ['x1', 'z2', 'x2', 'z1'], out: [0, -1, 0], ...extra },
});
const printed = (id, from, to) => ({ id, beam: { profile: '2020-misumi-hfs5', printed: true }, from, to });
const across = (kind, fitting, profile) => ({
  items: [beam('x1', [0, 0, 0], [300, 0, 0], profile), beam('y1', [150, 0, 10], [150, 0, 210], profile)],
  joins: [{ kind, a: 'y1.a', b: 'x1.top@150', fitting }],
});
const psu = { bought: 'supply-24v', variant: 'LRS-50-24' };
// each kind of name a build makes, in assemblies the kit's own tests build (fittings, guides, machine)
const FIXTURES = {
  // a rods guide with its endstop, driven by a lead screw on its supports
  rods: {
    items: [beam('x1', [0, 0, 0], [0, 0, 200])],
    guides: [
      { kind: 'rods', on: 'x1.top', from: 60, length: 101, endstop: { at: 'x1.front@84' } },
      { kind: 'screw', guide: 'g1', screw: 't8-screw', motor: { model: '28byj48', microsteps: 1 } },
    ],
  },
  // a rail screwed into hex nuts in a printed strip
  rail: {
    items: [x1],
    guides: [{ kind: 'rail', rail: 'rail-mgn7', on: 'x1.top', length: 200, from: 100, nut: 'printed' }],
  },
  wheels: {
    items: [beam('x1', [0, 0, 0], [400, 0, 0], '2040-openbuilds')],
    guides: [{ kind: 'wheels', wheel: 'v-wheel-solid', wheels: 4, pitch: 60, on: 'x1.top', from: 50, length: 300 }],
  },
  // a slider, and a printed levelling foot on the beam's end
  slider: {
    items: [x1, { id: 'foot', fitting: { kind: 'levelling-foot', profile: '2020-misumi-hfs5' }, at: 'x1.a' }],
    guides: [{ kind: 'slider', mode: 'over', on: 'x1.top.1', from: 100, length: 200, size: 40 }],
  },
  // a rail's carriage driven by a belt
  belt: {
    items: [x1],
    guides: [
      { kind: 'rail', rail: 'rail-mgn12', carriage: 'MGN12H', on: 'x1.top', from: 100, length: 200, nut: 'drop-in' },
      { kind: 'belt', guide: 'g1', motor: { model: 'nema17' }, accel: 3000 },
    ],
  },
  bay: { items: [...bay, panel('front', {})] },
  door: { items: [...bay, panel('door', { door: { hinge: 'z1', latch: true, catch: true } })] },
  plates: {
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
  bracket: across('bracket', 'printed'),
  // printed beams, which go on a plate with the operations their join puts on them
  beams: {
    items: [printed('x1', [0, 0, 0], [200, 0, 0]), printed('y1', [100, 0, 10], [100, 0, 120])],
    joins: [{ kind: 'blind', a: 'y1.a', b: 'x1.top@100' }],
  },
  hidden: across('hidden', 'fitting-motedis-inner-20-b6', '2020-motedis-b6'),
  anchor: across('anchor', 'fitting-misumi-hmj5'),
  // a supply on its printed mount on the beam rail, and a wire along rail's slot held by clips
  services: {
    items: [beam('rail', [0, 0, 0], [400, 0, 0]), { id: 'psu', ...psu, mount: { on: 'rail.top@-90' } }],
    wires: [{ from: 'rail.a', to: 'rail.b', via: [{ along: 'rail.front', from: 20, to: 380 }] }],
  },
  repeats: {
    items: [
      { id: 'r', ...psu, at: [0, 0, 0], repeat: { x: { count: 2, step: 300 }, y: { count: 2, step: 300 } } },
      { id: 's', ...psu, at: [0, 900, 0], repeat: { x: { count: 2, step: 300 } } },
    ],
  },
};

// what each fixture's build makes that its file does not hold: { <fixture>: { items, joints } }, and the plates cad
// writes of it, each as read back from its file: { <fixture>: { <plate>: file } }
let made = null,
  plates = null,
  ws = null,
  done = null;
before(() => {
  ({ ws, done } = workspace());
  const at = (f) => path.join(ws, 'projects/fx', f);
  fs.mkdirSync(at('assemblies'), { recursive: true });
  fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'fx', material: 'PLA', objects: [] }));
  for (const [name, a] of Object.entries(FIXTURES))
    fs.writeFileSync(at(`assemblies/${name}.json`), JSON.stringify({ title: name, kind: 'fit', ...a }));
  // (the probe is a file, not node -e: a worker thread a motor's finite elements start takes its parent's -e as its own).
  // A joint whose id ends in @ is a placed item's own link to where it is placed, which no file or edit names.
  fs.writeFileSync(
    path.join(ws, 'probe.mjs'),
    `
    const lib = (f) => import(${JSON.stringify(new URL('./lib/', CAD).href)} + f);
    const { buildAssembly } = await lib('assembly.mjs'), { companions } = await lib('fittings.mjs');
    const { platesOf } = await lib('plates.mjs'), fs = await import('node:fs');
    const out = {};
    for (const name of ${JSON.stringify(Object.keys(FIXTURES))}) {
      const s = await buildAssembly('fx/' + name);
      out[name] = {
        items: [...new Set([...s.items.map((i) => i.id), ...companions(s).map((c) => c.id)])],
        joints: s.motion.joints.map((j) => j.id).filter((j) => !j.endsWith('@')),
        plates: {},
      };
      try {
        for (const p of (await platesOf(s, { write: true })).plates)
          out[name].plates[p.name] = JSON.parse(fs.readFileSync('projects/fx/assemblies/' + p.name + '.json', 'utf8'));
      } catch (e) {
        if (e.code !== 'plates.empty') throw e; // (bought parts alone: nothing to print)
      }
    }
    console.log(JSON.stringify(out));
    `,
  );
  const built = JSON.parse(
    runNode('build the fixtures', [path.join(ws, 'probe.mjs')], {
      cwd: ws,
      env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
    }),
  );
  plates = Object.fromEntries(Object.entries(built).map(([name, b]) => [name, b.plates]));
  made = Object.fromEntries(
    Object.entries(built).map(([name, b]) => {
      const own = FIXTURES[name],
        items = new Set((own.items || []).map((x) => x.id)),
        joints = new Set((own.joints || []).map((x) => x.id));
      return [name, { items: b.items.filter((n) => !items.has(n)), joints: b.joints.filter((n) => !joints.has(n)) }];
    }),
  );
});
after(() => done?.());

test('every item and joint the build makes from an entry is a name edit validation accepts, and rail-3 is none for the beam rail', async () => {
  const { knownOf, madeBy } = await lib('edit.mjs');
  const refused = {};
  for (const [name, { items, joints }] of Object.entries(made)) {
    const mb = madeBy(knownOf(FIXTURES[name]));
    const no = [...items.filter((n) => !mb.item(n)), ...joints.filter((n) => !mb.joint(n)).map((n) => `joint ${n}`)];
    if (no.length) refused[name] = no;
  }
  assert.deepEqual(refused, {}, 'names a build makes that edit validation refuses');
  // every kind is there: the fixtures make each of these
  const all = Object.values(made).flatMap((m) => [...m.items, ...m.joints]);
  for (const n of ['g1', 'g1-nuts', 'g1-carriage-1', 'g1-1', 'g2-support-b', 'door-hinge', 'front-bay', 'foot-pad'])
    assert.ok(all.includes(n), `a fixture makes ${n}`);
  for (const n of ['psu-mount', 'w1-clip-2', 'y1-x1-bracket', 'y1-x1-hidden', 'r-1-0', 's-1', 'front-clip-14'])
    assert.ok(all.includes(n), `a fixture makes ${n}`);
  // a name that only starts with an item's id and a dash is not that item's: rail is one beam, and makes no rail-3
  const mb = madeBy(knownOf(FIXTURES.services));
  assert.deepEqual(
    [mb.item('rail-3'), mb.item('rail-mount'), mb.item('psu-mount'), mb.item('w1-clip-3')],
    [false, false, true, true],
  );
  // a guide's names are its own kind's: a rail guide makes no belt, a belt guide no carriage
  const belt = madeBy(knownOf(FIXTURES.belt));
  assert.deepEqual(
    [belt.item('g1-belt'), belt.item('g2-carriage-1'), belt.item('g2-belt'), belt.joint('g2-1')],
    [false, false, true, false],
  );
});

test("every ending in each maker's table of names is one a build of the fixtures makes", async () => {
  const { knownOf } = await lib('edit.mjs');
  const { madeMatcher } = await lib('made-names.mjs');
  const { GUIDE_NAMES } = await lib('guides.mjs'),
    { PANEL_NAMES } = await lib('panels.mjs'),
    { MOUNT_NAMES } = await lib('services.mjs'),
    { WIRE_NAMES } = await lib('wires.mjs'),
    { FOOT_NAMES, JOIN_NAMES } = await lib('fittings.mjs'),
    { REPEAT_NAMES } = await lib('assembly.mjs');
  // for each table, the entries whose names it makes in a fixture: (known) => ids
  const of = (wanted) => (known) => known.items.filter((it) => it?.id != null && wanted(it)).map((it) => it.id);
  const tables = [
    ['REPEAT_NAMES', REPEAT_NAMES, of((it) => it.repeat != null)],
    ['MOUNT_NAMES', MOUNT_NAMES, of((it) => it.mount != null)],
    ['PANEL_NAMES', PANEL_NAMES, of((it) => it.panel != null)],
    ['FOOT_NAMES', FOOT_NAMES, of((it) => it.fitting?.kind === 'levelling-foot')],
    ['JOIN_NAMES', JOIN_NAMES, (known) => known.joins.map((j) => `${j.a.split(/[.@]/)[0]}-${j.b.split(/[.@]/)[0]}`)],
    ['WIRE_NAMES', WIRE_NAMES, (known) => known.wires],
    ...Object.entries(GUIDE_NAMES).map(([kind, t]) => [
      `GUIDE_NAMES.${kind}`,
      t,
      (known) => known.guides.filter((g) => known.guideKinds[g] === kind),
    ]),
  ];
  const missing = [];
  for (const [what, table, owners] of tables)
    for (const list of /** @type {const} */ (['items', 'joints']))
      for (const [key, ending] of Object.entries(table[list] || {})) {
        const one = madeMatcher({ [list]: { [key]: ending }, renumbered: table.renumbered }, list);
        const seen = Object.entries(made).some(([name, m]) => {
          const ids = owners(knownOf(FIXTURES[name]));
          return m[list].some((n) => ids.some((id) => one(n, id)));
        });
        if (!seen) missing.push(`${what}.${list}.${key} ("${ending}")`);
      }
  assert.deepEqual(missing, [], 'table entries no build of the fixtures makes');
});

test('every plate cad plates writes of the fixtures is a file its own schema takes', async () => {
  const { validate, schema } = await lib('schema.mjs');
  const refused = {},
    on = new Set();
  for (const files of Object.values(plates))
    for (const [name, file] of Object.entries(files)) {
      const bad = validate(file, schema('assembly'));
      if (bad.length) refused[name] = bad.map((x) => `${x.path}: ${x.message}`);
      for (const it of file.items) on.add(it.fitting?.kind ?? (it.beam ? 'beam' : 'object'));
    }
  assert.deepEqual(refused, {}, 'plates cad wrote that cad check refuses');
  // what the fixtures' plates hold: every printed part that a join, a guide, a panel, a mount, a wire or a foot adds
  assert.deepEqual([...on].sort(), [
    'beam',
    'belt-clamp',
    'belt-idler',
    'belt-plate',
    'bracket',
    'cable-clip',
    'device-mount',
    'endstop-mount',
    'gusset',
    'handle',
    'hinge',
    'latch',
    'levelling-foot',
    'magnet-catch',
    'motor-plate',
    'nut-carrier',
    'panel-clip',
    'rod-carriage',
    'rod-holder',
    'slider',
    'splice',
    'wheel-plate',
  ]);
});

test('every generated frame cad frame --expand writes out is a file its own schema takes', async () => {
  const { validate, schema } = await lib('schema.mjs'),
    { expandFrame } = await lib('framegen.mjs'),
    { FRAME_KINDS } = await import('@rulecad/frames');
  const joins = [
    ['2020-misumi-hfs5', 'blind'],
    ['2020-misumi-hfs5', { kind: 'gusset', fitting: 'printed', nut: 'drop-in' }],
    ['2020-motedis-b6', { kind: 'hidden', fitting: 'fitting-motedis-inner-20-b6' }],
    ['2020-misumi-hfs5', { kind: 'cube', estimate: true }],
  ];
  const feet = [null, 'levelling', 'fitting-motedis-foot-m6-d19', { kind: 'castor', holes: [40, 40], thread: 'M6' }];
  const refused = {},
    wrote = new Set();
  for (const kind of Object.keys(FRAME_KINDS))
    for (const [profile, join] of joins)
      for (const foot of join.kind === 'cube' && kind !== 'table' && kind !== 'portal' ? [null] : feet) {
        const flat = kind === 'portal',
          closed = ['box', 'shelf'].includes(kind) && join.kind !== 'cube';
        const frame = {
          kind,
          inside: flat ? [300, 300] : [400, 400, 400],
          profile,
          join,
          caps: true,
          ...(foot ? { feet: foot } : {}),
          ...(flat ? { supports: { 'z1.a': 'fixed', 'z2.a': 'fixed' } } : {}),
          ...(closed ? { panels: { sheet: 'acrylic', thickness: 3 }, braces: ['back'] } : {}),
        };
        const asked = { title: 'f', kind: 'fit', frame };
        // (as the file has it: what JSON leaves out, a field set to undefined, is not in it)
        const written = JSON.parse(JSON.stringify(expandFrame(asked, Number).a));
        const bad = [asked, written].flatMap((a) => validate(a, schema('assembly')));
        if (bad.length) refused[JSON.stringify(frame)] = bad.map((x) => `${x.path}: ${x.message}`);
        for (const list of ['items', 'joins', 'fasten', 'joints']) if (written[list]?.length) wrote.add(list);
      }
  assert.deepEqual(refused, {}, 'frames cad wrote out that cad check refuses');
  assert.deepEqual([...wrote].sort(), ['fasten', 'items', 'joins', 'joints']);
});

test('madeName builds a name from an ending and refuses one its table does not hold', async () => {
  const { madeName, madeMatcher } = await lib('made-names.mjs');
  assert.equal(madeName('g1', 'carriage-#', 2), 'g1-carriage-2');
  assert.equal(madeName('key', '#-#', 0, 3), 'key-0-3');
  assert.equal(madeName('g1', ''), 'g1');
  assert.throws(() => madeName('g1', undefined), /no such ending/);
  const m = madeMatcher({ items: { clip: 'clip', hinge: 'hinge-#' }, renumbered: true });
  assert.deepEqual(
    ['front-clip', 'front-clip-2', 'front-hinge-1-2', 'front-hinge', 'front-clipx', 'front'].map((n) => m(n, 'front')),
    [true, true, true, false, false, false],
  );
});
