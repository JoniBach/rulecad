// A lead screw's efficiency in cad is the t8-screw rule set's (issue #525): tan(a) / tan(a + atan(f / cos 15°)), a the
// lead angle at the 7 mm pitch diameter, f 0.15, so 66.1%, 52.4% and 36.4% at leads of 8, 4 and 2 mm, the last the
// only one that holds with the power off. Before, cad worked it at the 8 mm outside diameter with no flank angle and
// a friction of 0.2 where none was given (64.7%, 50.3% and 34.2% at the set's friction), and @rulecad/frames passed
// the screw guide only the outside diameter. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { motorModel } from '@rulecad/motors';
import { rodsLayout } from '@rulecad/frames';
import { motorDrives, MOTOR_CHECK } from '../lib/motors.mjs';
import { workspace, write, BIN } from './helpers.mjs';

const T8 = JSON.parse(fs.readFileSync(new URL('../../rules/t8-screw.json', import.meta.url), 'utf8'));
// the set's efficiency_note, at its own friction: lead (mm) to efficiency, and whether it locks
const SET = [
  [8, 0.661, false],
  [4, 0.524, false],
  [2, 0.364, true],
];

// The slide a motor item's "leadscrew" gives the joint it drives, as an assembly's build works it out
function slideOf(leadscrew) {
  const joints = [{ id: 's', type: 'prismatic', dofs: [[0, 100, 0]] }],
    model = motorModel('28byj48');
  motorDrives(
    { joints: [{ id: 's' }] },
    [[{ motor: { model: '28byj48', drives: 's', leadscrew } }, { id: 'm', src: { motor: model } }]],
    joints,
    Number,
  );
  return joints[0].slide;
}

test("a T8 lead screw's efficiency in cad is the t8-screw set's, at the set's friction and each of its leads", () => {
  assert.equal(T8.rules.friction_coefficient.value, 0.15);
  for (const [lead, want, locks] of SET) {
    // as the screw guide hands it on: the set's lead, outside and pitch diameters, flank and friction
    const L = rodsLayout('2020-misumi-hfs5', {
        screw: 't8-lead',
        given: { sets: { 't8-lead': { ...T8, rules: { ...T8.rules, lead: { ...T8.rules.lead, value: lead } } } } },
      }).screw,
      s = slideOf({
        lead: L.lead,
        diameter: L.d,
        pitch_diameter: L.pitch_diameter,
        flank: L.flank,
        friction: L.friction,
      });
    assert.deepEqual([L.pitch_diameter, L.flank, L.friction], [7, 15, 0.15], "the layout hands on the set's figures");
    assert.ok(Math.abs(s.efficiency - want) < 5e-4, `lead ${lead}: ${s.efficiency} against the set's ${want}`);
    assert.equal(s.locks != null, locks, `lead ${lead}: ${s.locks ?? 'back-drives'}`);
    assert.deepEqual(s.figures, [], "every figure is the set's: no working figure of the kit");
  }
});

test("a hand-written lead screw with only its lead takes the T8's figures from MOTOR_CHECK, and names them", () => {
  for (const [lead, want] of SET) {
    const s = slideOf({ lead });
    assert.ok(Math.abs(s.efficiency - want) < 5e-4, `lead ${lead}: ${s.efficiency} against the set's ${want}`);
    assert.deepEqual(s.figures, [
      'MOTOR_CHECK.screw_diameter',
      'MOTOR_CHECK.screw_pitch',
      'MOTOR_CHECK.screw_friction',
      'MOTOR_CHECK.screw_flank',
    ]);
  }
  // the outside diameter given, the pitch diameter is a T8's pitch under it; the friction given is the drive's own
  const s = slideOf({ lead: 8, diameter: 8, friction: 0.15 });
  assert.ok(Math.abs(s.efficiency - 0.661) < 5e-4, `${s.efficiency}`);
  assert.deepEqual(s.figures, ['MOTOR_CHECK.screw_pitch', 'MOTOR_CHECK.screw_flank']);
  assert.equal(MOTOR_CHECK.screw_friction.value, T8.rules.friction_coefficient.value, "the default is the set's");
  // a square thread (flank 0) at the pitch diameter given
  const sq = slideOf({ lead: 8, pitch_diameter: 7, flank: 0, friction: 0.15 }),
    a = Math.atan(8 / (Math.PI * 7));
  assert.ok(Math.abs(sq.efficiency - Math.tan(a) / Math.tan(a + Math.atan(0.15))) < 1e-12);
  assert.throws(
    () => slideOf({ lead: 8, flank: 90 }),
    /"leadscrew\.flank" is the lead screw.s flank angle, 0° to under 90° \(got 90\)/,
  );
});

test("a screw guide's motor drives its carriage at the t8-screw set's efficiency", () => {
  const { ws, done } = workspace();
  try {
    write(ws, 'projects/z/project.json', { name: 'z', material: 'PLA', objects: [] });
    write(ws, 'projects/z/assemblies/axis.json', {
      title: 'Z',
      kind: 'fit',
      items: [{ id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [0, 0, 200] }],
      guides: [
        { kind: 'rods', on: 'x1.top', from: 60, length: 101 },
        { kind: 'screw', guide: 'g1', screw: 't8-screw', motor: { model: '28byj48', microsteps: 1 } },
      ],
    });
    // (a file, not node -e: a worker thread the motor's finite elements start takes its parent's -e as its own)
    const lib = pathToFileURL(path.join(path.dirname(BIN), '../lib/assembly.mjs')).href;
    write(
      ws,
      'probe.mjs',
      `const { buildAssembly } = await import(${JSON.stringify(lib)});
      const s = await buildAssembly('z/axis'), j = s.motion.joints.find((x) => x.type === 'prismatic');
      console.log(JSON.stringify({ efficiency: j.slide.efficiency, locks: j.slide.locks, figures: j.slide.figures }));
      process.exit(0);`,
    );
    const r = JSON.parse(
      execFileSync(process.execPath, [path.join(ws, 'probe.mjs')], {
        cwd: ws,
        encoding: 'utf8',
        env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
      }),
    );
    assert.ok(Math.abs(r.efficiency - 0.661) < 5e-4, `${r.efficiency} against the set's 66.1%`);
    assert.equal(r.locks, null);
    assert.deepEqual(
      r.figures,
      [],
      'the set gives every figure: the pitch diameter, the flank of its Tr thread and its friction',
    );
  } finally {
    done();
  }
});
