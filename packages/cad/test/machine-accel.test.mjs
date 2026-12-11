// cad machine writes the acceleration cad check plans from the motors' limits, and the checks that work out loads
// return what they work out rather than writing it on the assembly, so they give the same findings in any order
// (issue #471). Before, the planned acceleration was written onto the assembly by the check (s.task.accel), and cad
// machine, which never runs the check, wrote the default 500 mm/s², even for an arm whose motors stall. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { workspace, write, object, CAD, ROOT_MODULES } from './helpers.mjs';

// The review's two-link arm (scratch/cad-assembly/wsclip): two 150 mm links on two NEMA 17s, a sheet to draw on
const LINK =
  "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long + 20, v.wide, v.thick], center: [v.long / 2, 0, 0] }) }\n";
const CLIP =
  "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.foot, v.foot, v.pad], center: [0, 0, v.pad / 2] }) }\n";

function arm(ws, name, payload, task = {}) {
  object(
    ws,
    'home/link',
    {
      engine: 'manifold',
      anchors: { base: { at: [0, 0, 0], axis: [0, 1, 0] }, tip: { at: ['long', 0, 0], axis: [0, 1, 0] } },
      variables: {
        long: { value: 150, unit: 'mm', rule: 'Long', tweak: { min: 20, max: 400 } },
        wide: { value: 12, unit: 'mm', rule: 'Wide', tweak: { min: 2, max: 30 } },
        thick: { value: 8, unit: 'mm', rule: 'Thick' },
      },
    },
    LINK,
  );
  object(
    ws,
    'home/clip',
    {
      variables: { foot: { value: 6, unit: 'mm', rule: 'Foot' }, pad: { value: 2, unit: 'mm', rule: 'Pad' } },
    },
    CLIP,
  );
  write(ws, `projects/home/assemblies/${name}.json`, {
    title: 'Arm',
    kind: 'fit',
    gravity: [0, 0.7, -1],
    items: [
      { id: 'base', object: 'clip', at: [0, 0, -200] },
      { id: 'upper', object: 'link', set: { wide: 6 } },
      { id: 'fore', object: 'link', set: { wide: 6 } },
      { id: 'm0', motor: { model: 'nema17', drives: 'shoulder', speed: 200 }, at: [0, 60, 0], rotate: [90, 0, 0] },
      { id: 'm1', motor: { model: 'nema17', drives: 'elbow', speed: 200 }, at: [150, 60, 0], rotate: [90, 0, 0] },
    ],
    joints: [
      {
        id: 'shoulder',
        type: 'revolute',
        parent: { at: [0, 0, 0], axis: [0, 1, 0] },
        child: 'upper.base',
        min: -130,
        max: 130,
      },
      { id: 'elbow', type: 'revolute', parent: 'upper.tip', child: 'fore.base', min: -150, max: 150 },
    ],
    fits: [
      { a: 'upper', b: 'fore', min: -1000, silent: true },
      { a: 'm0', b: 'upper', min: -1000, silent: true },
      { a: 'm1', b: 'fore', min: -1000, silent: true },
    ],
    task: {
      tool: 'fore.tip',
      sheet: { size: [60, 60], at: [200, 0, 80], normal: [0, 1, 0] },
      speed: 20,
      payload,
      ...task,
    },
  });
}

test('cad machine gives the acceleration cad check plans from the motors, and refuses an arm whose motors stall, by name', () => {
  const { ws, cad, done } = workspace();
  try {
    // a light payload: the check plans 0.7 of the worst the motors give at the tool
    arm(ws, 'light', 0.02);
    const time = cad.findings('check', 'home/light', '--json').find((x) => x.code === 'task.time');
    assert.ok(time.values.accel > 5000, `planned at ${time.values.accel} mm/s²`);
    assert.ok(Math.abs(time.values.accel - 0.7 * time.values.limit) < 1e-6 * time.values.limit, 'at 0.7 of the limit');
    const m = cad.json('machine', 'home/light', '--json');
    assert.ok(
      Math.abs(m.task.accel - time.values.accel) < 1e-6 * time.values.accel,
      `cad machine says ${m.task.accel} mm/s², cad check plans ${time.values.accel}`,
    );

    // the task's own acceleration, where it gives one, is what both use
    arm(ws, 'given', 0.02, { accel: 2000 });
    assert.equal(cad.findings('check', 'home/given', '--json').find((x) => x.code === 'task.time').values.accel, 2000);
    assert.equal(cad.json('machine', 'home/given', '--json').task.accel, 2000);

    // half a kilogram at the tool: both motors stall, the check says so, and cad machine refuses rather than describe
    // a machine that cannot move, naming the joints
    arm(ws, 'heavy', 0.5);
    const stalls = cad
      .findings('check', 'home/heavy', '--json')
      .filter((x) => x.code === 'motor.accel' && x.level === 'fail')
      .map((x) => x.refs.joint);
    assert.deepEqual(stalls.sort(), ['elbow', 'shoulder']);
    const out = cad.refused(/stall/, 'machine', 'home/heavy', '--json');
    assert.match(out, /shoulder/);
    assert.match(out, /elbow/);
    assert.ok(!fs.existsSync(path.join(ws, 'exports/home/heavy.machine.json')), 'no description written');
  } finally {
    done();
  }
});

test('the belt, motor and load checks give the same findings run alone, in either order, and the motor diagram counts the belt', () => {
  const { ws, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    write(
      ws,
      'projects/frame/assemblies/x-belt.json',
      fs.readFileSync(
        path.join(path.dirname(ROOT_MODULES), 'examples/bench/projects/axes/assemblies/x-belt.json'),
        'utf8',
      ),
    );
    const lib = (f) => JSON.stringify(pathToFileURL(fileURLToPath(new URL(`./lib/${f}`, CAD))).href);
    const script = `
      import { buildAssembly } from ${lib('assembly.mjs')};
      import { beltLoads } from ${lib('belts.mjs')};
      import { guideFindings } from ${lib('guides.mjs')};
      import { motorChecks } from ${lib('motors.mjs')};
      import { loadChecks } from ${lib('loads.mjs')};
      import { motorWork } from ${lib('motorsvg.mjs')};
      import { materialOf } from ${lib('list.mjs')};
      import { placeItems, jointValues, mul } from '@rulecad/model-link';
      const helpers = { placeItems, jointValues, mul };
      async function run(order) {
        const s = await buildAssembly('frame/x-belt'), out = {};
        const sink = (k) => (level, text, card, extra = {}) =>
          (out[k] ??= []).push({ level, text, code: extra.code, values: extra.values ?? null });
        const steps = {
          belts: () => guideFindings(s, sink('belts'), beltLoads(s, helpers)),
          motors: () => motorChecks(s, sink('motors'), helpers, materialOf(s.project), beltLoads(s, helpers)),
          loads: () => loadChecks(s, sink('loads'), helpers),
        };
        for (const k of order) steps[k]();
        return out;
      }
      const a = await run(['belts', 'motors', 'loads']), b = await run(['loads', 'motors', 'belts']);
      const work = motorWork(await buildAssembly('frame/x-belt'));
      console.log(JSON.stringify({ a, b, work: work.map((w) => ({ joint: w.joint, needed: w.needed, margin: w.margin })) }));
      process.exit(0); // (the checks' worker threads would keep it running)`;
    const { a, b, work } = JSON.parse(
      execFileSync(process.execPath, [(write(ws, 'orders.mjs', script), path.join(ws, 'orders.mjs'))], {
        cwd: ws,
        encoding: 'utf8',
        maxBuffer: 1 << 26,
      }),
    );
    assert.ok(
      a.belts?.some((x) => x.code === 'belt.tension'),
      'the belt is checked',
    );
    assert.ok(
      a.motors?.some((x) => x.code === 'motor.torque'),
      'the motor is checked',
    );
    assert.deepEqual(b.belts, a.belts, 'the belt findings');
    assert.deepEqual(b.motors, a.motors, 'the motor findings');
    assert.deepEqual(b.loads, a.loads, 'the load findings');
    // the belt's push at 3000 mm/s² is in what the motor works against, in the check and in the diagram alike
    const tension = a.belts.find((x) => x.code === 'belt.tension');
    assert.match(tension.text, /at 3000 mm\/s²/);
    const torque = a.motors.find((x) => x.code === 'motor.torque' && x.values?.available != null);
    assert.match(torque.text, /the belt's push/);
    assert.equal(work.length, 1);
    assert.ok(
      Math.abs(work[0].margin - torque.values.margin) < 1e-9,
      `${work[0].margin} against ${torque.values.margin}`,
    );
  } finally {
    done();
  }
});
