// mesh() and printable() read what differs from one kind of gear to the next from its entry in GEAR_KINDS (issue #886).
// They chose by chains of kind === 'internal' ? ... : kind === 'rack' ? ... : (an outer gear) and lists of the kinds'
// names, so someone adding a kind had to find each of them by hand. The figures are hand sums of standard gears.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mesh, printable, gearModel, internalModel, rackModel } from '../gears.mjs';
import { GEAR_KINDS } from '../kinds.mjs';

const pinion = gearModel({ module: 2, teeth: 20 }),
  seconds = {
    external: gearModel({ module: 2, teeth: 40 }),
    internal: internalModel({ module: 2, teeth: 60 }),
    rack: rackModel({ module: 2, teeth: 20 }),
  };
const near = (got, want, what) => assert.ok(Math.abs(got - want) < 1e-9, `${what}: ${got}, not ${want}`);

test('the modules of mesh() and printable() name no kind of gear', () => {
  for (const f of ['mesh.mjs', 'printing.mjs']) {
    const url = new URL(`../${f}`, import.meta.url);
    assert.ok(fs.existsSync(url), f);
    const code = fs
      .readFileSync(url, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*/g, '');
    assert.doesNotMatch(code, /'(external|internal|rack)'/, `${f}: put it in the kind's entry in GEAR_KINDS`);
  }
});

test('each kind says where it meshes with an outer gear, the room under the tips and where its teeth are', () => {
  assert.deepEqual(Object.keys(GEAR_KINDS), Object.keys(seconds));
  // a 20 tooth gear of module 2 is 40 mm across its pitch circle: 20 + 40, 60 - 20 and 20 mm of centre
  const centre = { external: 60, internal: 40, rack: 20 },
    ratio = { external: -0.5, internal: 1 / 3, rack: Math.PI * 40 };
  for (const [kind, K] of Object.entries(GEAR_KINDS)) {
    const b = seconds[kind],
      m = K.meets(pinion, b);
    near(m.need, centre[kind], `${kind}: the centre distance`);
    near(m.ratio, ratio[kind], `${kind}: the ratio`);
    // the clearance every gear is drawn with, a quarter of the module
    for (const room of K.room(pinion, b, m.need)) near(room, 0.5, `${kind}: the room under a tip`);
    assert.equal(K.rolls(pinion, b, m.need).crowded, false, kind);
    const [tip, root] = [K.tipAt(b), K.rootAt(b)];
    assert.ok(tip.length === 3 && root.length === 3, kind);
    const r = mesh(pinion, b);
    near(r.centre, centre[kind], `mesh, ${kind}`);
    assert.equal(r.kind, kind);
    assert.ok(!r.findings.some((f) => f.level === 'fail'), kind);
    assert.equal(printable(b, { line: 0.42, layer: 0.2 }).find((f) => f.code === 'gear.root').at[1], root[1], kind);
  }
});

test('the outer gear may be given second, and two that are not outer gears are refused', () => {
  near(mesh(seconds.internal, pinion).ratio, 3, 'the ring driving');
  near(mesh(seconds.rack, pinion).ratio, Math.PI * 40, "a rack's is mm a turn either way");
  assert.throws(() => mesh(seconds.rack, seconds.internal), /a rack and a internal don't mesh/);
});
