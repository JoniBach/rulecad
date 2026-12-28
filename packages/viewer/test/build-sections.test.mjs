// The build page and the link checker agree on what a link's build page must hold (issue #657). @rulecad/model-link
// checks a link's `build` against BUILD_SECTIONS (fields-machine.mjs), a table of what this page's build page takes
// apart: each list it goes through, each object it reads a field of, each number it does sums on. The table was kept
// by hand, with nothing to tie it to site/build-page.mjs: a field the page came to take apart went unchecked (a link
// without it passed the check, and the page failed on it), and one the page stopped reading stayed required.
//
// Here the page's own buildPage() is run, in a stand-in for the browser's document, over a build page with every
// section and field in it. The build is handed over inside a recorder, which notes each thing the page takes apart
// and how: as a list (its length, an item, a join), as an object (a field of it), or as a number or a piece of text
// (a method of it, such as toFixed). The test fails where the page takes apart something the table does not hold in
// that shape, and where the table holds something the page never reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, fromTriangles } from '@rulecad/model-link';
import { BUILD_SECTIONS } from '../../model-link/fields-machine.mjs';
import { standIn, HOOKS } from './build-page-stand-in.mjs';

// ---------- a build page with everything in it ----------
// Every section, and in each every field the page reads; where the page says one thing or another by a field (in
// hand or not, written or not, a homing switch or none), a row of each.
const FULL = {
  list: {
    bought: [
      { qty: 2, set: 'nema17', variant: '48 mm', have: true, part: 'stepper motor', items: ['x-motor', 'y-motor'] },
      { qty: 1, set: 'gt2-belt', part: 'belt', items: ['x-belt'] },
    ],
    fasteners: [
      { qty: 8, fastener: 'M3 cap 12', mass: 0.9, packs: 1, spare: 42, from: ['x-motor to plate', 'lid to box'] },
      { qty: 4, fastener: 'M5 button 10', from: ['bracket to beam'] },
    ],
    wires: [
      { length: 420, gauge: 'AWG 22', runs: ['x-motor to board'] },
      { length: 180, runs: ['endstop to board'] },
    ],
    printed: [
      { grams: 31.5, minutes: 96, id: 'plate' },
      { grams: 8, minutes: 25, id: 'foot', material: 'TPU' },
    ],
    unprinted: [{ grams: 2644, material: 'al6061', id: 'base' }],
    totals: {
      material: 'PETG',
      printedGrams: 31.5,
      minutes: 96,
      unprintedGrams: 2644,
      fixingsGrams: 12.4,
      machineGrams: 870,
      noMassFor: ['x-belt'],
      pack: { size: 50 },
    },
    cut: {
      marks: [
        {
          mark: 'A',
          count: 2,
          profile: '2020',
          length: 300,
          grams: 141,
          ops: ['tap M5 at each end'],
          items: ['x1', 'x2'],
        },
        { mark: 'B', count: 1, profile: '2020', length: 150, ops: [], items: ['y1'] },
      ],
      stock: [
        {
          label: '2020 slot 6',
          profile: '2020',
          buy: [{ count: 1, length: 1000 }],
          bars: [
            {
              length: 1000,
              cuts: [
                { mark: 'A', length: 300, item: 'x1' },
                { mark: 'A', length: 300, item: 'x2' },
              ],
              offcut: 381,
            },
          ],
        },
      ],
      rules: { kerf: { value: 3, unit: 'mm' }, trim: { value: 10, unit: 'mm' } },
    },
  },
  beams: {
    sheets: [
      { mark: 'A', items: ['x1', 'x2'], written: true, file: 'beams/A.svg' },
      { mark: 'B', items: ['y1'], written: false, file: 'beams/B.svg' },
    ],
  },
  plates: {
    bed: 256,
    gap: 4,
    plates: [
      {
        name: 'plate-1',
        filament: 'PETG',
        grams: 31.5,
        minutes: 96,
        parts: [{ id: 'plate', x: 10, y: 12, w: 80, d: 60 }],
      },
    ],
  },
  wires: [
    {
      id: 'w1',
      from: 'x-motor',
      to: 'board',
      length: 420,
      gauge: 'AWG 22',
      conductors: 4,
      colour: 'black',
      connectors: ['JST-XH 4', 'JST-PH 6'],
      pins: 'X',
      current: 1.234,
      why: 'the motor at its rated current',
    },
    {
      id: 'w2',
      from: 'endstop',
      to: 'board',
      length: 180,
      conductors: 2,
      connectors: 'soldered',
      current: 0.01,
      why: 'a switch',
    },
  ],
  order: {
    steps: [
      { n: 1, items: ['x1'], object: 'beam', dir: [0, 0, 1], fasteners: [] },
      {
        n: 2,
        items: ['plate'],
        object: 'plate',
        dir: [0, 0, 1],
        load: ['slide two M5 nuts into the slot of x1'],
        fasteners: [
          {
            fit: 'plate to x1',
            fastener: 'M5 button 10',
            count: 2,
            key: '3 mm hex key',
            tighten: { torque: 2.4, given: false },
          },
        ],
      },
    ],
  },
  frame: {
    steps: [
      { n: 1, kind: 'cut', text: 'Cut the bars to the cut list' },
      {
        n: 2,
        kind: 'side',
        text: 'Build side 1 flat on the bench',
        lines: ['x1 to y1 (2 × M5 button 10) with a 3 mm hex key, to 2.4 N m at most (half what the seat takes)'],
        shown: ['x1', 'y1'],
        now: ['y1'],
        dir: [0, 1, 0],
      },
    ],
    notFlat: [{ name: 'the back', why: 'its bars cross those of side 1' }],
    torques: [
      {
        kind: 'corner bracket',
        joins: 4,
        fasteners: ['M5 button 10'],
        key: '3 mm hex key',
        torque: 2.4,
        why: 'at most: half what the seat takes',
      },
    ],
    bays: [{ name: 'the front', width: 300, height: 150, diagonal: 335.4, accept: 0.8 }],
  },
  machine: {
    kinematics: 'cartesian',
    tool: 'pen',
    task: { speed: 60, accuracy: 0.2, accel: 800 },
    axes: [
      {
        name: 'x',
        model: 'NEMA 17, 48 mm',
        stepsPerUnit: 80,
        unit: 'mm',
        limits: [0, 220],
        maxRate: 9600,
        microsteps: 16,
        ratio: 1,
        homing: { endstop: 'x-min', direction: -1 },
      },
      {
        name: 'y',
        model: 'NEMA 17, 48 mm',
        stepsPerUnit: 80,
        unit: 'mm',
        limits: [0, 180],
        maxRate: 9600,
        microsteps: 16,
        ratio: 1,
      },
    ],
  },
};
// The same, where no order of assembly and no build of the frame could be found: each says why in place of its steps
const STUCK = {
  order: { stuck: { text: 'plate cannot go on: x1 is in its way' } },
  frame: { stuck: { text: 'no side of this frame can be built flat' } },
};

// What the page takes apart only after asking what it is, so a link need not say: the path, how, and why
const ASKED_FIRST = {
  'wires[].connectors': ['list', 'the page asks whether it is a list (Array.isArray) before it joins it'],
};

// ---------- the recorder ----------
// build, wrapped: everything read from it is noted by its path (list.bought[].items), a list's items as [], and
// what is taken apart by how. A number or a piece of text is handed over as an object that stands for it in sums and
// in text, and notes any method called on it; true, false and nothing are handed over as they are.
function recorder(build) {
  const read = new Set(),
    taken = new Map(),
    sections = new Set();
  const take = (path, how) => taken.set(path, (taken.get(path) ?? new Set()).add(how));
  const wrap = (value, path) => {
    read.add(path);
    if (Array.isArray(value))
      return new Proxy(value, {
        get(list, key, self) {
          if (typeof key !== 'string') return Reflect.get(list, key, self);
          take(path, 'list');
          return /^\d+$/.test(key) ? wrap(list[key], `${path}[]`) : Reflect.get(list, key, self);
        },
      });
    if (value && typeof value === 'object')
      return new Proxy(value, {
        get(object, key) {
          if (typeof key !== 'string') return object[key];
          take(path, 'object');
          return wrap(object[key], `${path}.${key}`);
        },
      });
    if (typeof value === 'number' || typeof value === 'string') {
      const boxed = Object(value);
      return new Proxy(boxed, {
        get(_, key) {
          if (key === Symbol.toPrimitive || key === 'valueOf') return () => value;
          if (key === 'toString') return () => String(value);
          if (typeof key !== 'string') return boxed[key];
          take(path, typeof value === 'number' ? 'num' : 'text');
          return typeof boxed[key] === 'function' ? boxed[key].bind(boxed) : boxed[key];
        },
      });
    }
    return value;
  };
  const root = new Proxy(build, {
    get(object, key) {
      if (typeof key !== 'string') return object[key];
      sections.add(key);
      return wrap(object[key], key);
    },
  });
  return { root, read, taken, sections };
}

// The page made from a build, and every step's button pressed (a step's parts are read when it is shown)
async function walk(build, record = recorder(build)) {
  const { box, buildPage } = await standIn();
  buildPage({ build: record.root }, HOOKS());
  for (const button of box.querySelectorAll('ol.steps button')) button.onclick?.();
  return { ...record, box };
}

// ---------- the table, as paths ----------
// What a table holds, by path: 'list', 'object', or what a single value must be ('num', 'text', 'cell')
function held(table) {
  const out = new Map();
  const add = (spec, path) => {
    const list = Array.isArray(spec),
      fields = !list && typeof spec === 'object';
    out.set(path, list ? 'list' : fields || spec === 'obj' ? 'object' : spec);
    if (list) add(spec[0], `${path}[]`);
    if (fields) for (const [key, inner] of Object.entries(spec)) add(inner, `${path}.${key.replace(/\?$/, '')}`);
  };
  for (const [name, spec] of Object.entries(table)) add(spec, name);
  return out;
}

// Where the page and a table disagree: what the page takes apart that the table does not hold in that shape
// (unchecked), and what the table holds that the page never reads (unread)
function disagreements(table, walks) {
  const holds = held(table),
    unchecked = new Set(),
    unread = [];
  for (const { taken, sections } of walks) {
    for (const name of sections) if (!(name in table)) unchecked.add(`${name}: a section the page reads`);
    for (const [path, hows] of taken)
      for (const how of hows) {
        if (holds.get(path) === how || ASKED_FIRST[path]?.[0] === how) continue;
        unchecked.add(`${path}: the page takes it apart as ${how}, the table holds ${holds.get(path) ?? 'nothing'}`);
      }
  }
  for (const [path, kind] of holds) {
    const apart = kind === 'list' || kind === 'object';
    const used = walks.some((w) => (apart ? w.taken.get(path)?.has(kind) : w.read.has(path)));
    if (!used) unread.push(`${path}: held as ${kind}, and the page never ${apart ? 'takes it apart' : 'reads it'}`);
  }
  return { unchecked: [...unchecked].sort(), unread };
}

const walks = async () => [await walk(FULL), await walk(STUCK)];

test('the build page here is one the link checker takes, and the page shows every part of it', async () => {
  const tri = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ];
  for (const build of [FULL, STUCK]) {
    const model = await decode(await encode({ title: 'a full build page', ...fromTriangles([tri]), build }));
    assert.deepEqual(model.build, build, 'the link carries the build page whole');
  }
  const { box } = await walk(FULL);
  assert.doesNotMatch(box.textContent, /Couldn't make this part of the page/, 'no part of the page failed');
  const titles = box.querySelectorAll('section h2').map((h) => h.textContent);
  assert.deepEqual(titles, [
    'What to buy',
    'Cut list',
    'Plates',
    'Wiring',
    'Assembly',
    'Building the frame',
    'Machine settings',
  ]);
  // each plastic's parts under its own heading (issue #995), and what is not printed apart from them
  assert.deepEqual(
    box
      .querySelectorAll('section h3')
      .map((h) => h.textContent)
      .filter((t) => /print/i.test(t)),
    ['Printed (PETG)', 'Printed (TPU)', 'Not printed'],
  );
  assert.match(box.textContent, /2644 g not printed, 12\.4 g of fixings/);
  const stuck = await walk(STUCK);
  assert.match(stuck.box.textContent, /x1 is in its way/);
  assert.match(stuck.box.textContent, /no side of this frame can be built flat/);
});

test('everything the build page takes apart is held in BUILD_SECTIONS, and everything held there is read', async () => {
  const { unchecked, unread } = disagreements(BUILD_SECTIONS, await walks());
  assert.deepEqual(
    unchecked,
    [],
    'site/build-page.mjs takes these apart and BUILD_SECTIONS (packages/model-link/fields-machine.mjs) does not hold them, so a link without them passes the check and the page fails on it: add them to the table',
  );
  assert.deepEqual(
    unread,
    [],
    'BUILD_SECTIONS holds these and site/build-page.mjs never reads them, so a link is refused for want of something the page has no use for: take them off the table (or add them to the full build page at the top of this test, if the page reads them only for some builds)',
  );
});

test('the comparison finds a field the page takes apart that a table has lost', async () => {
  const { 'steps?': steps, ...order } = BUILD_SECTIONS.order;
  const [{ fasteners: _lost, ...step }] = steps;
  const table = { ...BUILD_SECTIONS, order: { ...order, 'steps?': [step] } };
  const { unchecked, unread } = disagreements(table, await walks());
  assert.deepEqual(unchecked, [
    'order.steps[].fasteners: the page takes it apart as list, the table holds nothing',
    'order.steps[].fasteners[].tighten: the page takes it apart as object, the table holds nothing',
    'order.steps[].fasteners[]: the page takes it apart as object, the table holds nothing',
  ]);
  assert.deepEqual(unread, []);
});

test('the comparison finds a number the page does sums on that a table holds as anything', async () => {
  const table = { ...BUILD_SECTIONS, wires: ['obj'] };
  const { unchecked } = disagreements(table, await walks());
  assert.deepEqual(unchecked, ['wires[].current: the page takes it apart as num, the table holds nothing']);
});

test('the comparison finds a field a table holds that the page never reads, and a section it does not know', async () => {
  const more = { ...BUILD_SECTIONS, plates: { ...BUILD_SECTIONS.plates, 'trays?': ['cell'] } };
  const { unread } = disagreements(more, await walks());
  assert.deepEqual(unread, [
    'plates.trays: held as list, and the page never takes it apart',
    'plates.trays[]: held as cell, and the page never reads it',
  ]);
  const { machine: _gone, ...rest } = BUILD_SECTIONS;
  const { unchecked } = disagreements(rest, await walks());
  assert.ok(unchecked.includes('machine: a section the page reads'), unchecked.join('\n'));
});

test('what the page asks about before taking apart is still so', async () => {
  const [{ taken }] = await walks();
  for (const [path, [how, why]] of Object.entries(ASKED_FIRST))
    assert.ok(
      taken.get(path)?.has(how),
      `${path} is no longer taken apart as ${how} (${why}): take it off ASKED_FIRST`,
    );
});

test('a link whose cut list lacks the kerf or the trim is refused when read, as the page would fail on it', async () => {
  const tri = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ];
  for (const lost of ['kerf', 'trim']) {
    const { [lost]: _, ...rules } = FULL.list.cut.rules;
    const build = { list: { ...FULL.list, cut: { ...FULL.list.cut, rules } } };
    await assert.rejects(
      encode({ title: `no ${lost}`, ...fromTriangles([tri]), build }),
      (e) => {
        assert.match(e.message, /broken build page: its part "What to buy" is not in the form the page reads/);
        assert.match(e.message, new RegExp(`build\\.list\\.cut\\.rules\\.${lost}`));
        return true;
      },
      `a cut list with no ${lost}`,
    );
  }
});
