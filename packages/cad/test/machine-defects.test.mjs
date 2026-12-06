// Seeded defects for machines (issue #390), beside machine.test.mjs: a drawing with no strokes and one larger than the
// sheet, a task whose tool is on no chain of joints, a part riding the arm that weighs nothing known, a leg that hits
// its own thigh through the gait, a wire run under a device's mount, and eight axes for a streamer that steps three.
// Each gives its code at fail or warn; the same machine made right passes. scripts/check-codes.mjs lists every finding
// code cad gives that still has no such case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, ROOT_MODULES, CAD } from './helpers.mjs';

const levels = (xs) => xs.map((x) => x.level);
const LINK =
  "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, v.thick, v.thick], center: [v.long / 2, 0, v.thick / 2] }) }\n";

// A two-link arm on two NEMA 17s drawing on an A5 sheet (as machine.test.mjs's), with items added and the task changed
function arm(ws, { task = {}, items = [] } = {}) {
  object(
    ws,
    'home/link',
    {
      engine: 'manifold',
      anchors: { base: { at: [0, 0, 0], axis: [0, 0, 1] }, tip: { at: ['long', 0, 0], axis: [0, 0, 1] } },
      variables: {
        long: { value: 150, unit: 'mm', rule: 'Long', tweak: { min: 20, max: 400 } },
        thick: { value: 5, unit: 'mm', rule: 'Thick' },
      },
    },
    LINK,
  );
  write(ws, 'projects/home/assemblies/arm.json', {
    title: 'Arm',
    kind: 'fit',
    items: [
      { id: 'upper', object: 'link' },
      { id: 'fore', object: 'link' },
      { id: 'm0', motor: { model: 'nema17', drives: 'shoulder', speed: 300, microsteps: 16 }, at: [0, 0, 0] },
      { id: 'm1', motor: { model: 'nema17', drives: 'elbow', speed: 300, microsteps: 16 }, at: [0, 0, -50] },
      ...items,
    ],
    joints: [
      { id: 'shoulder', type: 'revolute', parent: { at: [0, 0, 30] }, child: 'upper.base', min: -130, max: 130 },
      { id: 'elbow', type: 'revolute', parent: 'upper.tip', child: 'fore.base', min: -150, max: 150 },
    ],
    fits: [
      { a: 'upper', b: 'fore', overlap: 'allowed', silent: true },
      { a: 'm0', b: 'upper', overlap: 'allowed', silent: true },
      { a: 'm1', b: 'fore', overlap: 'allowed', silent: true },
    ],
    task: { tool: 'fore.tip', sheet: { size: 'a5', at: [180, 0, 30] }, speed: 50, accuracy: 0.6, ...task },
  });
}

test('cad plot fails a drawing with no strokes and one larger than the sheet; a square on the sheet is planned', () => {
  const { ws, cad, done } = workspace();
  try {
    arm(ws);
    const svg = (name, body, size = [148, 210]) =>
      fs.writeFileSync(
        path.join(ws, name),
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size[0]}mm" height="${size[1]}mm" viewBox="0 0 ${size[0]} ${size[1]}">${body}</svg>`,
      );
    svg('blank.svg', '');
    svg('big.svg', '<rect id="huge" x="10" y="10" width="380" height="380" fill="none"/>', [400, 400]);
    svg('square.svg', '<rect id="sq" x="24" y="55" width="100" height="100" fill="none"/>');
    const of = (file, code) => cad.findings('plot', 'home/arm', file, '--json').filter((x) => x.code === code);
    assert.deepEqual(levels(of('blank.svg', 'plot.empty')), ['fail']);
    const off = of('big.svg', 'plot.sheet');
    assert.deepEqual(levels(off), ['fail'], JSON.stringify(off));
    assert.equal(off[0].refs.stroke, 'huge');
    const square = cad.findings('plot', 'home/arm', 'square.svg', '--json');
    assert.deepEqual(
      square.filter((x) => x.code === 'plot.empty' || x.code === 'plot.sheet'),
      [],
      JSON.stringify(square),
    );
    assert.deepEqual(levels(square.filter((x) => x.code === 'plot.time')), ['info']);
  } finally {
    done();
  }
});

test('a reference riding the arm warns that it weighs nothing known; the arm alone weighs all it carries', () => {
  const { ws, cad, done } = workspace();
  try {
    arm(ws);
    const check = (code) => cad.findings('check', 'home/arm', '--json').filter((x) => x.code === code);
    assert.deepEqual(levels(check('joint.moment.mass')), []);
    assert.deepEqual(levels(check('task.time')), ['info'], 'how long a move across the task takes');
    // a camera drawn as a reference (a bought thing with no mass given) on the forearm's tip
    object(
      ws,
      'home/camera',
      { role: 'reference', variables: { w: { value: 20, unit: 'mm', rule: 'W' } } },
      "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }\n",
    );
    arm(ws, { items: [{ id: 'cam', object: 'camera', at: 'fore.tip' }] });
    const mass = check('joint.moment.mass');
    assert.deepEqual(levels(mass), ['warn'], JSON.stringify(mass));
    assert.deepEqual(mass[0].refs.items, ['cam']);
  } finally {
    done();
  }
});

test('a task whose tool is on no chain of joints fails task.chain, at lib/task.mjs (cad check refuses it before, a follow-up)', async () => {
  // (cad check reads the task's chain for the loads' poses before the task's own checks, so a tool on no chain is
  // refused there with the robots library's words: the finding is held here, as the assembly's check calls it)
  const { taskChecks } = await import(new URL('./lib/task.mjs', CAD).href);
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
    found = [],
    f = (level, text, card, extra = {}) => found.push({ level, text, ...extra });
  const s = {
    project: 'home',
    name: 'arm',
    motion: { items: [['spare', ...I]], joints: [], marks: [], drives: [], loads: [] },
    task: { item: 0, point: [10, 0, 0], sheet: { size: 'a5', at: [180, 0, 30] } },
  };
  taskChecks(s, f);
  const chain = found.filter((x) => x.code === 'task.chain');
  assert.deepEqual(levels(chain), ['fail'], JSON.stringify(found));
  assert.match(chain[0].text, /^task: chainFromMotion: item "spare" has no joint/);
});

test('a leg whose shin hits its thigh through the gait fails gait.sweep; with the knee let overlap, nothing collides', () => {
  const { ws, cad, done } = workspace();
  try {
    object(
      ws,
      'home/link',
      {
        engine: 'manifold',
        anchors: { base: { at: [0, 0, 0], axis: [0, 1, 0] }, tip: { at: ['long', 0, 0], axis: [0, 1, 0] } },
        variables: { long: { value: 80, unit: 'mm', rule: 'Long' } },
      },
      "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, 6, 6], center: [v.long / 2, 0, 0] }) }\n",
    );
    const leg = (fits) =>
      write(ws, 'projects/home/assemblies/leg.json', {
        title: 'Leg',
        kind: 'fit',
        items: [
          { id: 'thigh', object: 'link' },
          { id: 'shin', object: 'link' },
        ],
        joints: [
          {
            id: 'h',
            type: 'revolute',
            parent: { at: [0, 0, 0], axis: [0, 1, 0] },
            child: 'thigh.base',
            min: 40,
            max: 140,
            value: 90,
          },
          { id: 'k', type: 'revolute', parent: 'thigh.tip', child: 'shin.base', min: -150, max: 0, value: -30 },
        ],
        fits,
        gait: {
          legs: ['shin.tip'],
          pattern: { duty: 0.6, phase: [0] },
          stride: 20,
          lift: 10,
          period: 2,
          height: 120,
          mass: 0.75,
          clearance: 8,
        },
      });
    // the two links share the knee: written with nothing to say they may, they hit there all through the cycle
    leg([]);
    const sweep = () => cad.run('check', 'home/leg', '--json').json?.findings?.filter((x) => x.code === 'gait.sweep');
    assert.deepEqual(levels(sweep()), ['fail'], JSON.stringify(sweep()));
    leg([{ a: 'thigh', b: 'shin', overlap: 'allowed' }]);
    assert.deepEqual(levels(sweep()), ['pass']);
  } finally {
    done();
  }
});

test("a wire run along the face a device's mount sits on warns wire.run; along another face it is clipped all the way", () => {
  const { ws, cad, done } = workspace();
  try {
    // the bench arm's shield and power wire (examples/bench arm/arm), the shield and a supply mounted on a 400 mm rail of
    // 2020 (as machine.test.mjs's services test mounts them)
    const bench = JSON.parse(
        fs.readFileSync(
          path.join(path.dirname(ROOT_MODULES), 'examples/bench/projects/arm/assemblies/arm.json'),
          'utf8',
        ),
      ),
      { at: _at, ...shield } = bench.items.find((x) => x.id === 'shield'),
      power = bench.wires.find((w) => w.id === 'power');
    write(ws, 'projects/rack/project.json', { name: 'rack', material: 'PLA', objects: [] });
    const rack = (face) =>
      write(ws, 'projects/rack/assemblies/rack.json', {
        title: 'rack',
        kind: 'fit',
        items: [
          { id: 'rail', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [400, 0, 0] },
          { ...shield, mount: { on: 'rail.top@100' } },
          { id: 'psu', bought: 'supply-24v', variant: 'LRS-50-24', mount: { on: 'rail.top@-90' } },
        ],
        wires: [{ ...power, via: [{ along: `rail.${face}`, from: 300, to: 60 }] }],
      });
    const runs = () => cad.findings('check', 'rack/rack', '--json').filter((x) => x.code === 'wire.run');
    rack('top');
    const under = runs().filter((x) => x.level === 'warn');
    assert.ok(
      under.some((x) => /passes shield-mount/.test(x.text)),
      JSON.stringify(runs()),
    );
    rack('front');
    assert.deepEqual(levels(runs()), ['info']);
  } finally {
    done();
  }
});

test('eight axes for a streamer that steps three: cad plot warns stream.axes (the bench quadruped on the Uno and shield)', () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  const bench = fileURLToPath(new URL('../../examples/bench/', CAD));
  try {
    for (const d of ['rules', 'projects/leg']) fs.cpSync(path.join(bench, d), path.join(ws, d), { recursive: true });
    // the quadruped without its Mega 2560: the streamer is the Uno's, under a CNC shield (machine.test.mjs holds the
    // Mega's eight slots)
    const file = path.join(ws, 'projects/leg/assemblies/quadruped.json'),
      a = JSON.parse(fs.readFileSync(file, 'utf8'));
    a.items = a.items.filter((x) => x.bought !== 'arduino-mega-2560');
    a.wires = (a.wires ?? []).filter((w) => !/mega/.test(`${w.from} ${w.to}`));
    fs.writeFileSync(file, JSON.stringify(a));
    const axes = cad.findings('plot', 'leg/quadruped', '--json').filter((x) => x.code === 'stream.axes');
    assert.deepEqual(levels(axes), ['warn'], JSON.stringify(axes));
    assert.deepEqual(axes[0].values, { axes: 8, streamer: 3 });
  } finally {
    done();
  }
});
