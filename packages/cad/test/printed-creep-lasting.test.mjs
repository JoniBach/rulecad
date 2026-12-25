// A printed beam's sag after creep is worked out under the loads that last (issue #646). Creep takes months: a belt's
// push or a motor's reaction while it accelerates lasts a moment, yet the sag after creep was worked out under those too,
// so a beam failed on a push that creeps nothing. A load a person says on a joint gives no time, so it is taken to last.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { byCode, relClose } from '../../../test/assert.mjs';
import { workspace, write, runNode, BIN } from './helpers.mjs';

const LIB = pathToFileURL(path.join(path.dirname(BIN), '../lib/assembly.mjs')).href;

// The findings of these assemblies of one workspace, by name, read by the library in one process
function probed(ws, assemblies) {
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  for (const [n, x] of Object.entries(assemblies)) write(ws, `projects/frame/assemblies/${n}.json`, x);
  const out = runNode(
    'the frames read by the library',
    [
      '--input-type=module',
      '-e',
      `const { buildAssembly, checkAssembly } = await import(${JSON.stringify(LIB)});
      const out = {};
      for (const n of ${JSON.stringify(Object.keys(assemblies))})
        out[n] = checkAssembly(await buildAssembly('frame/' + n)).filter((f) => /^(frame|beam)[.]/.test(f.code));
      console.log(JSON.stringify(out));`,
    ],
    { cwd: ws, env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
  );
  return JSON.parse(out);
}

// A 2020 beam 300 mm long fixed at its end a, a stub on a hinge at its free end turning about its side (world y), and a
// NEMA 17 there. Where the motor drives the hinge its torque is held at the beam's end while the stub speeds up
const arm = ({ printed, drives = false, loads = [], frame = {} }) => ({
  title: 'Arm',
  kind: 'fit',
  items: [
    {
      id: 'x1',
      beam: printed ? { profile: '2020-printed', printed: true } : { profile: '2020-misumi-hfs5' },
      from: [0, 0, 300],
      to: [300, 0, 300],
    },
    { id: 'h', beam: { profile: '2020-misumi-hfs5', length: 50 } },
    { id: 'm2', motor: { model: 'nema17', ...(drives ? { drives: 'hinge' } : {}) }, at: 'x1.top@300' },
  ],
  joints: [
    {
      id: 'hinge',
      type: 'revolute',
      parent: { item: 'x1', at: [0, 10, 300], axis: [1, 0, 0] },
      child: { item: 'h', at: [0, 0, 25], axis: [0, 0, 1] },
      min: 0,
      max: 90,
    },
  ],
  loads,
  frame: { supports: { 'x1.a': 'fixed' }, points: ['x1.top@300'], ...frame },
});

test("a printed beam's sag after creep leaves out a motor's brief push and keeps a load said on a joint", () => {
  const { ws, done } = workspace();
  try {
    const r = probed(ws, {
      still: arm({ printed: true }),
      driven: arm({ printed: true, drives: true }),
      said: arm({ printed: true, loads: [{ joint: 'hinge', torque: 0.5 }] }),
    });
    const tip = (n) => byCode(r[n], 'frame.deflection').find((x) => x.refs.where === 'x1.top@300');
    const still = tip('still'),
      driven = tip('driven'),
      said = tip('said');
    // the motor's torque sags the tip further at once, and its sag after creep is the still arm's: weights alone
    assert.ok(driven.values.sag > still.values.sag * 1.2, `${driven.values.sag} against ${still.values.sag} mm`);
    relClose(driven.values.creep, still.values.creep, 0.001, 'the sag after creep, on the weights alone');
    // the solve says which loads are brief
    assert.deepEqual(
      byCode(r.driven, 'frame.solve')[0].refs.onJoints.map((x) => x.brief),
      [true],
    );
    // a load a person says on the joint may be held: it creeps, the whole sag over the modulus's share of 0.5
    relClose(said.values.creep, said.values.sag / 0.5, 0.01, 'the sag after creep under the load said');
    assert.equal(byCode(r.said, 'frame.solve')[0].refs.onJoints[0].brief, undefined);
  } finally {
    done();
  }
});

test('beams tried printed: one that holds its weight after creep is not failed on a motor push that lasts a moment', () => {
  const { ws, done } = workspace();
  try {
    const tried = (drives, limit) => arm({ printed: false, drives, frame: { printed: 'petg', limit } });
    const of = (r) => byCode(r, 'beam.printable').find((x) => x.refs.beam === 'x1');
    // the sags of the printed beam at once and after creep, read with no limit to speak of
    const free = probed(ws, { still: tried(false, 100), driven: tried(true, 100) }),
      still = of(free.still).values,
      driven = of(free.driven).values;
    relClose(driven.creepSag, still.creepSag, 0.001, 'the sag after creep, on the weights alone');
    // a limit between the push's sag at once and that sag doubled by creep, and over the weights' after creep
    const limit = Math.max(driven.sag, still.creepSag) * 1.05;
    assert.ok(limit < driven.sag * 2, `the push crept would break ${limit} mm`);
    const held = of(probed(ws, { held: tried(true, limit) }).held);
    assert.ok(held.values.margins.creepSag >= 1, held.text);
    assert.ok(held.values.margins.deflection >= 1, held.text);
  } finally {
    done();
  }
});
