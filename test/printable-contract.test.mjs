// One way to ask any part "does it print?" (#490): every package that exports `printable` takes it as
// printable(model, printer?) and answers with findings in the kit's one shape (scripts/finding-type.mjs). What a
// check needs beyond the printer (a gear's width, a flexure's material and travel) is carried in the model. The forms
// that took more arguments (gears' width, flexures' material and model) still work for one release, and give the
// same findings. topopt's density clean-up, which is not a finding check, is printableDensities.
import test from 'node:test';
import assert from 'node:assert/strict';

// (fixings, frames and motors load their rule sets when asked, issue #509: every one is loaded here, as cad loads them)
await Promise.all(['fixings', 'frames', 'motors'].map(async (p) => (await import(`@rulecad/${p}`)).load()));

const LEVELS = ['pass', 'info', 'warn', 'fail'];
const PRINTER = { line: 0.42, layer: 0.2, wall_min: 0.84 };
const PLA = { E: 2680, nu: 0.36, strainLimit: 0.02, name: 'PLA' };

// A finding in the one shape: a level of the four, words, and a code naming what was checked
function shaped(found, what) {
  assert.ok(Array.isArray(found), `${what}: printable gave ${typeof found}, not a list of findings`);
  assert.ok(found.length > 0, `${what}: printable gave no findings`);
  for (const f of found) {
    assert.ok(f && typeof f === 'object', `${what}: a finding is ${f}`);
    assert.ok(LEVELS.includes(f.level), `${what}: level ${f.level} is not one of ${LEVELS.join(', ')}`);
    assert.equal(typeof f.text, 'string', `${what}: a finding has no words`);
    assert.ok(f.text.length > 0, `${what}: a finding has empty words`);
    assert.equal(typeof f.code, 'string', `${what}: a finding has no code (${f.text})`);
    if (f.at !== undefined)
      assert.ok(typeof f.at === 'string' || Array.isArray(f.at), `${what}: at is a point or a named place`);
  }
  return found;
}

// One model from each package, as printable(model, printer) takes it
const PARTS = {
  gears: async () => {
    const { gearModel } = await import('@rulecad/gears');
    return gearModel({ module: 1, teeth: 20, width: 6 });
  },
  motors: async () => {
    const { motorModel } = await import('@rulecad/motors');
    return motorModel('nema17');
  },
  fixings: async () => {
    const { holeModel } = await import('@rulecad/fixings');
    return holeModel('M3', { kind: 'clearance', printer: PRINTER });
  },
  frames: async () => {
    const { beamModel } = await import('@rulecad/frames');
    return beamModel('2020-generic', { length: 200 });
  },
  flexures: async () => {
    const { leafModel } = await import('@rulecad/flexures');
    const p = { length: 40, thickness: 1.26, width: 8 };
    return { ...p, travel: 5, material: PLA, model: leafModel(p, PLA) };
  },
};

for (const [name, make] of Object.entries(PARTS))
  test(`${name}: printable(model, printer) gives findings in the kit's one shape`, async () => {
    const { printable } = await import(`@rulecad/${name}`);
    assert.equal(typeof printable, 'function', `@rulecad/${name} exports no printable`);
    shaped(printable(await make(), PRINTER), name);
  });

test('gears: the width is read from the model, as the old third argument gave it', async () => {
  const { gearModel, wormModel, printable } = await import('@rulecad/gears');
  const odd = gearModel({ module: 1, teeth: 20, width: 6.1 });
  assert.equal(odd.width, 6.1);
  const layers = (found) => found.find((f) => f.code === 'gear.layers');
  assert.equal(layers(printable(odd, PRINTER))?.level, 'warn', 'a width of 30.5 layers is named');
  assert.equal(layers(printable(gearModel({ module: 1, teeth: 20, width: 6 }), PRINTER)), undefined);
  // the old form, kept for one release, gives the same findings
  const plain = gearModel({ module: 1, teeth: 20 });
  assert.equal(plain.width, undefined, 'a model drawn with no width carries none');
  assert.deepEqual(printable(plain, PRINTER, 6.1), printable(odd, PRINTER));
  // a worm's length is its width as it prints
  const w = wormModel({ module: 1.5, length: 30 });
  assert.equal(w.length, 30);
  assert.deepEqual(printable(w, PRINTER), printable(wormModel({ module: 1.5 }), PRINTER, 30));
  assert.throws(() => gearModel({ module: 1, teeth: 20, width: -1 }), /width/);
});

test('flexures: the material, the travel and the flexure model are read from the part, as the old arguments gave them', async () => {
  const { leafModel, printable } = await import('@rulecad/flexures');
  const p = { length: 40, thickness: 1.26, width: 8, travel: 5 },
    m = leafModel(p, PLA);
  const one = printable({ ...p, material: PLA, model: m }, PRINTER);
  assert.ok(
    one.some((f) => f.code === 'flexure.strain'),
    'the strain at its travel is checked',
  );
  assert.deepEqual(one, printable(p, PRINTER, PLA, m), 'the old form, kept for one release, gives the same');
  const far = printable({ ...p, travel: 40, material: PLA, model: m }, PRINTER);
  assert.equal(far.find((f) => f.code === 'flexure.strain').level, 'fail');
});

test('motors: printable takes a catalogue name, as fixings does, and so does mountModel', async () => {
  const { motorModel, mountModel, printable } = await import('@rulecad/motors');
  assert.deepEqual(printable('nema17', PRINTER), printable(motorModel('nema17'), PRINTER));
  assert.deepEqual(mountModel('nema17', { plate: 4 }), mountModel(motorModel('nema17'), { plate: 4 }));
  assert.throws(() => mountModel('nema99', { plate: 4 }), /no motor "nema99"/);
  // and so does the drawing of its curve, titled with the motor's name
  const { torqueCurve } = await import('@rulecad/motors/diagram');
  assert.equal(torqueCurve('nema17'), torqueCurve(motorModel('nema17')));
});

test('topopt: the density clean-up is printableDensities, and the old name is the same function for one release', async () => {
  const topopt = await import('@rulecad/topopt');
  assert.equal(typeof topopt.printableDensities, 'function');
  assert.equal(topopt.printable, topopt.printableDensities);
  const size = { nx: 2, ny: 1, nz: 2 },
    d = Float64Array.from([0, 0, 1, 0]); // a cell hanging in mid-air
  assert.equal(topopt.printableDensities(size, d, { up: '+z' }).emptied, 1);
});
