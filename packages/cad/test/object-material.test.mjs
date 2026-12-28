// A part that names its own material ("material" in its object's json) is judged and weighed in that material, not in
// the project's plastic (issue #995). Before, only the screw check read a part's own material: the fixings a design
// draws, its snap pins, the pins a fit names, the motors' mounts, the weights, the minutes, the price and the plates
// all took the project's, so a pin printed in PLA in a PETG project passed at a strain only PETG takes, and an
// aluminium plate was listed as a print in PLA. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { relClose, firstByCode } from '../../../test/assert.mjs';
import jscad from '@jscad/modeling';
import { motorModel } from '@rulecad/motors';
import { placeItems, jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { workspace, object, write, testDesign, fastened } from './helpers.mjs';
import { motorChecks, shaftFit } from '../lib/motors.mjs';
import { linkFE } from '../lib/loads.mjs';
import { gripChecks } from '../lib/grip.mjs';
import { designFixings } from '../lib/fixings.mjs';

const num = (value, rule = 'A figure of this test') => ({ value, unit: 'mm', rule });
// A block w by d by h mm, of `material` where one is given, else of the project's
const block = (ws, ref, [w, d, h], material, more = {}) =>
  object(
    ws,
    ref,
    { ...(material ? { material } : {}), variables: { w: num(w), d: num(d), h: num(h) }, ...more },
    `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.d, v.h], center: [0, 0, v.h / 2] }) }
`,
  );
const project = (ws, name, material, objects) =>
  write(ws, `projects/${name}/project.json`, { name, ...(material ? { material } : {}), objects });
// The items laid side by side, 100 mm apart unless told, each { id, object } or an object's name
const laid = (ws, name, items, more = {}) =>
  write(ws, `projects/${name}/assemblies/all.json`, {
    title: 'The parts side by side',
    kind: 'fit',
    items: items.map((it, i) => ({ at: [100 * i, 0, 0], ...(typeof it === 'string' ? { id: it, object: it } : it) })),
    ...more,
  });
const printed = (list) => Object.fromEntries(list.printed.map((p) => [p.id, p]));

// ---------- what a design draws itself ----------
const pinned = (ws, ref, material) =>
  object(
    ws,
    ref,
    { ...(material ? { material } : {}), variables: { lip: num(0.5, 'How far the barb stands out') } },
    `export function main (v) { return v.flexures.snapPin({ diameter: 4, length: 6, lip: v.lip }) }
`,
  );
const strain = (cad, ref) => firstByCode(cad.findings('check', ref, '--json'), 'pin.strain');

test('a snap pin a PLA object of a PETG project draws is held to the strain PLA takes, and the same pin with no material of its own to PETG', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PETG', ['own', 'plain']);
    pinned(ws, 'demo/own', 'PLA');
    pinned(ws, 'demo/plain');
    const own = strain(cad, 'demo/own'),
      plain = strain(cad, 'demo/plain');
    // (the strain lies between what the two plastics take, or the test tells nothing)
    assert.ok(plain.values.strain > 0.032 && plain.values.strain < 0.0413, plain.text);
    assert.equal(own.level, 'fail', own.text);
    assert.equal(own.values.permissible, 0.032);
    assert.match(own.text, /pla may take 3\.2%/);
    assert.equal(plain.level, 'pass', plain.text);
    assert.match(plain.text, /petg may take 4\.13%/);
  } finally {
    done();
  }
});

// A block whose height is what v.fixings says of its plastic, so its shape says which one it read: the force in N an
// M3 thread 6 mm deep strips at, over 100
const byFixings = (ws, ref, material) =>
  object(
    ws,
    ref,
    { ...(material ? { material } : {}), variables: { w: num(10) } },
    `import jscad from '@jscad/modeling'
export function main (v) {
  const h = v.fixings.stripping('M3', { depth: 6 }).strip / 100
  return jscad.primitives.cuboid({ size: [v.w, v.w, h], center: [0, 0, h / 2] })
}
`,
  );

test("v.fixings in a design reads the object's own material, and a build kept for one material is not used for another", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PLA', ['own', 'plain']);
    laid(ws, 'demo', ['own', 'plain']);
    const heights = () => {
      const p = printed(cad.json('list', 'demo/all', '--json'));
      return { own: p.own.volume / 100, plain: p.plain.volume / 100 };
    };
    byFixings(ws, 'demo/own');
    byFixings(ws, 'demo/plain');
    const before = heights();
    assert.equal(before.own, before.plain, 'both in the project PLA');
    // the same object again, now said to be PETG: nothing else of it changed, so only its material can remake it
    byFixings(ws, 'demo/own', 'PETG');
    const after = heights();
    assert.equal(after.plain, before.plain);
    assert.ok(after.own < after.plain * 0.95, `a thread in PETG strips sooner than in PLA: ${JSON.stringify(after)}`);
    // and back, and then by the project
    byFixings(ws, 'demo/own');
    assert.deepEqual(heights(), before);
    project(ws, 'demo', 'PETG', ['own', 'plain']);
    byFixings(ws, 'demo/own', 'PLA');
    assert.deepEqual(heights(), { own: before.own, plain: after.own });
  } finally {
    done();
  }
});

test("a material v.fixings cannot read is said, and the project's plastic stands in for it", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PETG', ['odd', 'read']);
    pinned(ws, 'demo/odd', 'unobtainium');
    pinned(ws, 'demo/read', 'PLA+ (black)');
    const f = cad.findings('check', 'demo/odd', '--json'),
      said = firstByCode(f, 'object.material');
    assert.equal(said?.level, 'warn', JSON.stringify(f));
    assert.match(said.text, /"unobtainium"/);
    assert.match(said.text, /petg/i);
    assert.match(firstByCode(f, 'pin.strain').text, /petg may take/);
    // (a name is read one way, as the screw check reads it: its words, where the whole of it is no name)
    const plus = cad.findings('check', 'demo/read', '--json');
    assert.equal(firstByCode(plus, 'object.material').level, 'info');
    assert.match(firstByCode(plus, 'object.material').text, /"PLA\+ \(black\)", read as pla: the rest of the name/);
    assert.match(firstByCode(plus, 'pin.strain').text, /pla may take 3\.2%/);
  } finally {
    done();
  }
});

// A block with a dowel's hole and a magnet pressed in, a printed bolt worked out and a snap pin beside it: each function
// of v.fixings that is handed the part's material for its strength
const drawnIn = (ws, ref, material) =>
  object(
    ws,
    ref,
    { ...(material ? { material } : {}), uses: ['x1c'], variables: { h: num(12) } },
    `import jscad from '@jscad/modeling'
export function main (v) {
  const block = jscad.primitives.cuboid({ size: [40, 40, v.h], center: [0, 0, v.h / 2] })
  v.fixings.printedBoltModel('M8x20 hex printed')
  return v.ops.union(
    v.ops.subtract(block, v.fixings.pinHole('dowel 3x6', { fit: 'press', depth: 6, at: [-12, -12, v.h] }), v.fixings.magnetSeat('disc magnet 8x3', { fit: 'press', at: [10, 10, v.h] })),
    jscad.transforms.translate([60, 0, 0], v.flexures.snapPin({ diameter: 4, length: 6, lip: 0.5 })),
  )
}
`,
  );

test('a part of "plastic" is of the project\'s plastic, and a project of "plastic" prints PLA: both build and are judged', () => {
  const { ws, cad, done } = workspace();
  const checked = (material) => {
    drawnIn(ws, 'demo/a', material);
    const f = cad.findings('check', 'demo/a', '--json');
    return (code) => firstByCode(f, code) ?? assert.fail(`${code}: ${JSON.stringify(f)}`);
  };
  try {
    project(ws, 'demo', 'PETG', ['a']);
    for (const said of ['plastic', 'Plastic (any)']) {
      const of = checked(said);
      assert.match(of('object.material').text, /names no plastic: it is judged and weighed as petg, the project's/);
      assert.equal(of('object.material').level, 'info');
      assert.match(of('pin.strength').text, /petg\.strength_z/);
      assert.match(of('magnet.wall').text, /petg\.strength 34 MPa/);
      assert.match(of('bolt.strength').text, /printed bolt in petg/);
      assert.equal(of('pin.strain').level, 'pass', of('pin.strain').text);
      assert.match(of('pin.strain').text, /petg may take 4\.13%/);
    }
    laid(ws, 'demo', ['a']);
    assert.equal(printed(cad.json('list', 'demo/all', '--json')).a.material, 'petg');
    project(ws, 'demo', 'plastic', ['a']);
    const of = checked();
    assert.match(of('pin.strength').text, /pla\.strength_z/);
    assert.match(of('pin.strain').text, /pla may take 3\.2%/);
  } finally {
    done();
  }
});

test('what is drawn in a metal part is judged in that metal, never in PLA, and where no alloy is named it is said not to be', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PETG', ['a']);
    drawnIn(ws, 'demo/a', 'al6061');
    const alloy = cad.findings('check', 'demo/a', '--json');
    assert.match(firstByCode(alloy, 'pin.strength').text, /al6061\.strength 276 MPa/);
    assert.equal(firstByCode(alloy, 'magnet.wall').level, 'fail', 'a press sized for a plastic splits aluminium');
    assert.match(firstByCode(alloy, 'pin.strain').text, /al6061 may take/);
    // (a bolt is printed whatever part it is drawn for: in the project's plastic)
    assert.match(firstByCode(alloy, 'bolt.strength').text, /printed bolt in petg/);
    // (and what the kit does not do for a metal is said: it draws the part as a print)
    assert.match(
      firstByCode(alloy, 'object.material').text,
      /al6061 is a metal, and the part is still drawn and checked/,
    );
    for (const said of ['aluminium', 'stainless steel']) {
      drawnIn(ws, 'demo/a', said);
      const f = cad.findings('check', 'demo/a', '--json');
      for (const code of ['pin.strength', 'magnet.wall', 'magnet.pullout', 'pin.strain']) {
        const x = firstByCode(f, code);
        assert.equal(x?.level, 'info', `${said} ${code}: ${x?.text}`);
        assert.match(x.text, /is not judged: no strength is known for (aluminium|steel): name the alloy/);
      }
      assert.ok(!f.some((x) => /\bpla\b|no material "/.test(x.text)), 'no word of PLA, and no lookup error');
    }
  } finally {
    done();
  }
});

test('a snap joint round a lid is refused in a metal part by name, not sized for PLA', () => {
  const lid = { diameter: 40, wall: 2, skirt: 2, lidEnd: 1.5, boxEnd: 3 },
    drawn = (material) => designFixings({ material }).fixings.annularSnapModel(lid);
  assert.equal(drawn('petg').material, 'petg');
  assert.throws(() => drawn('al6061'), /two printed plastic parts; al6061 is a aluminium/);
  assert.throws(() => drawn('aluminium'), /two printed plastic parts; aluminium is a aluminium/);
});

test("a filled plastic is not passed off as the plain one, and PA-CF is the kit's pa_cf", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PLA', ['a']);
    pinned(ws, 'demo/a', 'PETG-CF');
    const petg = cad.findings('check', 'demo/a', '--json');
    assert.equal(firstByCode(petg, 'object.material')?.level, 'info');
    assert.match(firstByCode(petg, 'object.material').text, /"PETG-CF", read as petg: the rest of the name is not/);
    for (const said of ['PA-CF', 'pa cf', 'pa_cf']) {
      pinned(ws, 'demo/a', said);
      const f = cad.findings('check', 'demo/a', '--json');
      assert.equal(firstByCode(f, 'object.material'), undefined, said);
      assert.match(firstByCode(f, 'pin.strain').text, /pa_cf may take/, said);
    }
  } finally {
    done();
  }
});

// ---------- weights, minutes, price, plates ----------
test('two parts alike but for their material get different grams, each at its own density, and each plastic its own price', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PLA', ['one', 'two']);
    block(ws, 'demo/one', [40, 40, 10]);
    block(ws, 'demo/two', [40, 40, 10], 'PETG');
    laid(ws, 'demo', ['one', 'two']);
    const l = cad.json('list', 'demo/all', '--json'),
      p = printed(l);
    relClose(p.one.grams, 16 * 1.24, 0.01);
    relClose(p.two.grams, 16 * 1.27, 0.01);
    assert.equal(p.one.material, 'pla');
    assert.equal(p.two.material, 'petg');
    assert.equal(l.totals.printedGrams, +(p.one.grams + p.two.grams).toFixed(1));
    // (each set's price a kilogram: PLA 13.99, PETG 12.99)
    relClose(l.cost.printed, (p.one.grams * 13.99 + p.two.grams * 12.99) / 1000, 0.02);
    const text = cad('list', 'demo/all');
    assert.match(text, /^Printed \(pla\)\n.*\bone$/m);
    assert.match(text, /^Printed \(petg\)\n.*\btwo$/m);
  } finally {
    done();
  }
});

test('an aluminium part is listed apart: weighed as aluminium, saying whose density, and not timed, priced or plated as a print', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PLA', ['foot', 'plate']);
    block(ws, 'demo/foot', [40, 40, 10]);
    block(ws, 'demo/plate', [100, 50, 6], 'aluminium');
    laid(ws, 'demo', ['foot', 'plate']);
    const l = cad.json('list', 'demo/all', '--json');
    assert.deepEqual(Object.keys(printed(l)), ['foot'], 'only the foot is printed');
    assert.equal(l.unprinted.length, 1);
    const [plate] = l.unprinted;
    assert.equal(plate.id, 'plate');
    assert.equal(plate.material, 'aluminium');
    relClose(plate.grams, 30 * 2.7, 0.005);
    assert.equal(plate.minutes, undefined);
    assert.match(plate.assumed, /al6061/);
    assert.equal(l.totals.printedGrams, printed(l).foot.grams);
    assert.equal(l.totals.minutes, printed(l).foot.minutes);
    assert.equal(l.totals.unprintedGrams, plate.grams);
    assert.equal(l.totals.machineGrams, +(l.totals.printedGrams + plate.grams).toFixed(1));
    relClose(l.cost.printed, (l.totals.printedGrams * 13.99) / 1000, 0.05);
    const text = cad('list', 'demo/all');
    assert.match(text, /Not printed/);
    assert.match(text, /81 g\s+aluminium\s+plate/);
    assert.match(text, /2\.7 g\/cm³/);
    // (the plates: the foot's alone)
    const plates = cad.json('plates', 'demo/all', '--json').plates;
    assert.deepEqual(
      plates.map((p) => [p.material, p.parts.map((x) => x.id)]),
      [['pla', ['foot']]],
    );
    // (the kit: a part on no plate is not left out of it without a word)
    cad('kit', 'demo/all');
    const kit = fs.readFileSync(path.join(ws, 'exports/demo/all-kit/README.md'), 'utf8');
    assert.match(kit, /## Made another way[^#]*\| plate \| aluminium \| 81 \|/);
  } finally {
    done();
  }
});

test('a material with no figure known is weighed at the one assumed, and the list and the finding say so', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PLA', ['one', 'two']);
    block(ws, 'demo/one', [40, 40, 10]);
    block(ws, 'demo/two', [40, 40, 10], 'unobtainium');
    laid(ws, 'demo', ['one', { id: 'two', object: 'two', at: undefined }], {
      joints: [{ id: 'turn', type: 'revolute', parent: 'one.top', child: 'two.foot', range: [-90, 90] }],
    });
    for (const n of ['one', 'two']) {
      const file = path.join(ws, `projects/demo/objects/${n}.json`),
        o = JSON.parse(fs.readFileSync(file, 'utf8'));
      write(ws, `projects/demo/objects/${n}.json`, {
        ...o,
        anchors: { top: { at: [0, 0, 10] }, foot: { at: [0, 0, 0] } },
      });
    }
    const l = cad.json('list', 'demo/all', '--json'),
      p = printed(l);
    relClose(p.two.grams, 16 * 1.25, 0.01);
    assert.match(p.two.assumed, /unobtainium/);
    assert.equal(p.one.assumed, undefined);
    assert.match(cad('list', 'demo/all'), /no density known for unobtainium: 1\.25 g\/cm³ assumed/);
    const mass = firstByCode(cad.findings('check', 'demo/all', '--json'), 'mass.parts');
    assert.match(mass.text, /no density known for unobtainium: 1\.25 g\/cm³ assumed/);
    relClose(mass.values.parts.two, 20, 0.01);
  } finally {
    done();
  }
});

test('each plate is one plastic, and a kept plate is packed again when a part on it changes its material', () => {
  const { ws, cad, done } = workspace();
  const plates = () =>
    cad
      .json('plates', 'demo/all', '--json')
      .plates.map((p) => [p.name, p.material, p.parts.map((x) => x.id).sort()])
      .sort((a, b) => a[0].localeCompare(b[0]));
  try {
    project(ws, 'demo', 'PLA', ['one', 'two']);
    block(ws, 'demo/one', [40, 40, 10]);
    block(ws, 'demo/two', [40, 40, 10]);
    laid(ws, 'demo', ['one', 'two']);
    assert.deepEqual(plates(), [['all-base-1', 'pla', ['one', 'two']]]);
    block(ws, 'demo/two', [40, 40, 10], 'PETG'); // (its shape is as it was: only its material changed)
    assert.deepEqual(plates(), [
      ['all-base-1', 'pla', ['one']],
      ['all-petg-base-1', 'petg', ['two']],
    ]);
  } finally {
    done();
  }
});

// ---------- what an assembly checks ----------
// Two plates 5 mm thick with dowel holes, held together by two 3x6 dowels under a load
function dowelled(ws, materials) {
  project(ws, 'demo', 'PLA', ['a', 'b']);
  for (const [i, name] of ['a', 'b'].entries())
    object(
      ws,
      `demo/${name}`,
      { ...(materials[i] ? { material: materials[i] } : {}), uses: ['x1c'], variables: { h: num(3) } },
      `import jscad from '@jscad/modeling'
export function main (v) {
  const plate = jscad.primitives.cuboid({ size: [30, 15, v.h], center: [0, 0, v.h / 2] })
  return v.ops.subtract(plate, ...[-10, 10].map((x) => v.fixings.pinHole('dowel 3x6', { fit: 'press', depth: v.h, through: true, at: [x, 0, v.h] })))
}
`,
    );
  write(ws, 'projects/demo/assemblies/all.json', {
    title: 'Two plates on dowels',
    kind: 'fit',
    items: [
      { id: 'a', object: 'a', at: [0, 0, 3] },
      { id: 'b', object: 'b' },
    ],
    fits: [{ a: 'a', b: 'b', fastener: { pin: 'dowel 3x6', count: 2, load: 40 }, note: 'the plates' }],
  });
}

test('a pin a fit names bears on the weaker of the two parts it is in, each in its own material', () => {
  const { ws, cad, done } = workspace();
  const load = () => {
    const f = cad.findings('check', 'demo/all', '--json');
    return firstByCode(f, 'fit.pin.load') ?? assert.fail(JSON.stringify(f.filter((x) => x.level !== 'pass')));
  };
  try {
    dowelled(ws, []);
    const pla = load();
    dowelled(ws, ['PETG', 'PETG']);
    const petg = load();
    assert.ok(petg.values.bearing < pla.values.bearing, `${petg.values.bearing} N under ${pla.values.bearing} N`);
    // one of each, either way round: the weaker plastic of the two
    for (const m of [
      ['PETG', null],
      [null, 'PETG'],
    ]) {
      dowelled(ws, m);
      const f = load();
      assert.equal(f.values.bearing, petg.values.bearing, f.text);
      assert.match(f.text, /petg\./);
    }
  } finally {
    done();
  }
});

test("a pilot measured for one plastic is drawn in a part of it, and the screw check knows it for that part's pilot", () => {
  const { ws, done } = workspace();
  try {
    const { write: joint, check } = fastened(ws),
      end = () => check().of('fasten.end')[0],
      set = path.join(ws, 'rules/x1c.json');
    joint();
    check(); // (the printer's set is copied into the workspace's rules by the first check)
    const x1c = JSON.parse(fs.readFileSync(set, 'utf8'));
    x1c.rules.pilot_m3_petg = { ...x1c.rules.pilot_m3, value: 2.7, rule: 'An M3 pilot in PETG, of this test' };
    fs.writeFileSync(set, JSON.stringify(x1c));
    const base = path.join(ws, 'projects/demo/objects/base.json'),
      plain = JSON.parse(fs.readFileSync(base, 'utf8'));
    assert.match(end().text, /2\.9 mm as drawn \(x1c\.pilot_m3, measured\)/);
    // a PETG part of a PLA project, and then the whole project in PETG
    write(ws, 'projects/demo/objects/base.json', { ...plain, material: 'PETG' });
    assert.equal(end().level, 'pass', end().text);
    assert.match(end().text, /2\.7 mm as drawn \(x1c\.pilot_m3_petg, measured\)/);
    write(ws, 'projects/demo/objects/base.json', plain);
    write(ws, 'projects/demo/project.json', { name: 'demo', material: 'PETG', objects: ['base', 'bracket'] });
    assert.equal(end().level, 'pass', end().text);
    assert.match(end().text, /x1c\.pilot_m3_petg/);
    // and a pilot the design asks for in PLA by name is still a pilot
    const js = path.join(ws, 'projects/demo/objects/base.js');
    fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace("kind: 'pilot',", "kind: 'pilot', material: 'pla',"));
    assert.equal(end().level, 'pass', end().text);
    assert.match(end().text, /2\.9 mm as drawn \(x1c\.pilot_m3, measured\)/);
  } finally {
    done();
  }
});

test("a printed bolt in a thread printed in the part strips at the weaker of the two: its own plastic and the part's", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws, 'demo', 'PLA', ['base', 'bracket']);
    const draw = (material) =>
      object(
        ws,
        'demo/base',
        { uses: ['x1c'], ...(material ? { material } : {}), variables: { h: num(24) } },
        `import jscad from '@jscad/modeling'
export function main (v) {
  const block = jscad.primitives.cuboid({ size: [30, 30, v.h], center: [0, 0, v.h / 2] })
  return v.ops.subtract(block, v.fixings.hole('M8', { kind: 'thread', depth: 5, at: [0, 0, v.h] }))
}
`,
      );
    object(
      ws,
      'demo/bracket',
      { uses: ['x1c'], anchors: { h1: { at: [0, 0, 6], axis: [0, 0, 1] } }, variables: { h: num(6) } },
      `import jscad from '@jscad/modeling'
export function main (v) { return v.ops.subtract(jscad.primitives.cuboid({ size: [30, 30, v.h], center: [0, 0, v.h / 2] }), v.fixings.hole('M8', { depth: v.h, at: [0, 0, v.h] })) }
`,
    );
    const bolted = (more, torque) =>
      write(ws, 'projects/demo/assemblies/all.json', {
        title: 'A bracket on a printed bolt',
        kind: 'fit',
        items: [
          { id: 'base', object: 'base' },
          { id: 'bracket', object: 'bracket', at: [0, 0, 24] },
        ],
        fits: [{ a: 'bracket', b: 'base', min: 0, max: 0.05 }],
        fasten: [{ screw: 'M8x10 hex printed', through: ['bracket'], into: 'base', at: ['bracket.h1'], ...torque }],
        ...more,
      });
    bolted({ gravity: [0, 0, 1], loads: [{ mass: 5, at: 'bracket.h1' }] });
    const load = () => {
      const f = cad.findings('check', 'demo/all', '--json');
      return (
        f.find((x) => x.code === 'fasten.load' && x.values?.margin != null) ??
        assert.fail(f.map((x) => `${x.level} ${x.code} ${x.text}`).join('\n'))
      );
    };
    draw();
    const pla = load();
    assert.match(pla.text, /\(strip\)/, pla.text);
    draw('PETG');
    const petg = load();
    assert.ok(petg.values.margin < pla.values.margin, `${petg.text}\n${pla.text}`);
    assert.match(petg.text, /\(strip, the part's teeth in petg\)/);
    // (a metal's thread outlasts the bolt's own)
    draw('al6061');
    assert.ok(load().values.margin >= pla.values.margin);
    // and turned to a torque, the same teeth hold its clamp: in a bolt of PA-CF, a base of PETG strips where one of the
    // bolt's own plastic does not
    project(ws, 'demo', 'PA_CF', ['base', 'bracket']);
    bolted({}, { torque: 1.2 });
    const turned = () => firstByCode(cad.findings('check', 'demo/all', '--json'), 'fasten.torque');
    draw();
    const own = turned();
    assert.equal(own.level, 'pass', own.text);
    draw('PETG');
    const weak = turned();
    assert.equal(weak.level, 'fail', weak.text);
    assert.match(weak.text, /\(strip, the part's teeth in petg\)/);
    // (by the two shear strengths, 23 MPa across PETG's layers and 64 across PA-CF's, over the nut's teeth and the bolt's)
    relClose(weak.values.breaking / own.values.breaking, (23 / 64) * (52.49 / 50.19), 0.002);
    assert.ok(weak.values.most < own.values.most);
    draw('al6061');
    assert.equal(turned().values.breaking, own.values.breaking);
  } finally {
    done();
  }
});

// ---------- an arm: its links, its clip, its motors ----------
test("an arm's links bend and weigh in their own materials, and its clip is held to its own strength", () => {
  const { ws, cad, done } = workspace();
  const link = (name, material) =>
    object(
      ws,
      `demo/${name}`,
      {
        engine: 'manifold',
        ...(material ? { material } : {}),
        anchors: { base: { at: [0, 0, 0], axis: [0, 1, 0] }, tip: { at: ['long', 0, 0], axis: [0, 1, 0] } },
        variables: { long: num(150), wide: num(6), thick: num(8) },
      },
      testDesign('plate-wide'),
    );
  const clip = (material) =>
    object(
      ws,
      'demo/clip',
      { ...(material ? { material } : {}), variables: { foot: num(6), pad: num(2) } },
      testDesign('foot-pad'),
    );
  try {
    project(ws, 'demo', 'PLA', ['upper', 'fore', 'clip']);
    write(ws, 'projects/demo/assemblies/arm.json', {
      title: 'Arm',
      kind: 'fit',
      gravity: [0, 0.7, -1],
      items: [
        { id: 'c1', object: 'clip', at: [0, 0, -200] },
        { id: 'upper', object: 'upper' },
        { id: 'fore', object: 'fore' },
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
          support: { clips: ['c1'], pitch: 40, cell: 1 },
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
        payload: 0.02,
      },
    });
    const run = () => {
      const f = cad.findings('check', 'demo/arm', '--json'),
        rows = firstByCode(f, 'link.deflection').values.rows;
      return {
        bends: Object.fromEntries(rows.map((r) => [r.link, r.deflection])),
        clip: f.find((x) => x.code === 'joint.moment' && x.refs.clips),
        lifts: f.find((x) => x.code === 'motor.torque' && x.refs.joint === 'elbow').values.counted.parts * 1000,
      };
    };
    link('upper');
    link('fore');
    clip();
    const pla = run();
    link('fore', 'PETG');
    clip('PETG');
    const petg = run();
    relClose(petg.lifts / pla.lifts, 1.27 / 1.24, 0.001);
    // (the same link under a load 1.5% of its own weight more, on 1810 MPa in place of 2680)
    relClose(petg.bends.fore / pla.bends.fore, 2680 / 1810, 0.02);
    relClose(petg.bends.upper, pla.bends.upper, 0.02);
    assert.equal(pla.clip.values.strength, 39);
    assert.equal(petg.clip.values.strength, 34);
    // a clip of a metal that names no alloy: its strength is not known, and is not guessed
    clip('aluminium');
    const f = cad.findings('check', 'demo/arm', '--json');
    assert.ok(
      f.some(
        (x) => x.code === 'joint.moment' && /clip c1 is not judged: no strength is known for aluminium/.test(x.text),
      ),
      f
        .filter((x) => x.code === 'joint.moment')
        .map((x) => x.text)
        .join('\n'),
    );
  } finally {
    done();
  }
});

const trianglesOf = (g, at = (p) => p) =>
  jscad.geometries.geom3
    .toPolygons(g)
    .flatMap((p) => p.vertices.slice(2).map((_, k) => [0, k + 1, k + 2].map((i) => at([...p.vertices[i]]))));

test('a link bolted up of two materials bends as stiffly, along its length, as what it is made of there', () => {
  // A bar 60 × 8 × 8 mm held at one end and pushed at the other, half of it 2000 MPa and half 1000 MPa. By the beam's
  // sum, d = F / 3I × [(L³ - (L/2)³) / E at the root + (L/2)³ / E at the tip]: with the softer half at the tip 1.125
  // times the drop of a bar all of 2000 MPa, and with it at the root 1.875 times
  const half = (x) => trianglesOf(jscad.primitives.cuboid({ size: [30, 8, 8], center: [x, 0, 0] })),
    halves = [half(15), half(45)],
    bar = halves.flat(),
    drop = (...E) =>
      linkFE(
        bar,
        [0, 0, 0],
        [60, 0, 0],
        [0, 0, -1],
        Math.max(...E),
        0.3,
        2,
        E[0] === E[1] ? undefined : halves.map((t, k) => ({ count: t.length, E: E[k] })),
      ).deflection;
  const all = drop(2000, 2000);
  relClose(drop(2000, 1000) / all, 1.125, 0.05);
  relClose(drop(1000, 2000) / all, 1.875, 0.05);
});

const helpers = { placeItems, jointValues, mul };
const own = (id, material) => ({ id, role: 'part', built: { object: { material } } });
test("a gripper's leaves are bent in the material its part names", () => {
  const leaves = (material) => {
    const found = gather((f) =>
      gripChecks(
        {
          a: {
            task: {
              tool: 'jaws.tip',
              grip: { servo: 's', horn: 12, leaf: { length: 30, thickness: 1, width: 8 }, travel: 5, friction: 0.4 },
            },
          },
          motion: { drives: [{ id: 's', model: { type: 'servo', figures: { stall_torque: { value: 0.1765 } } } }] },
          objects: [own('jaws', material)],
          task: { payload: 0.05, accel: 500 },
          num: (x) => x,
          project: null,
        },
        f,
      ),
    );
    return firstByCode(found, 'tool.strain').text;
  };
  assert.notEqual(leaves('PETG'), leaves(), 'PETG takes another strain than PLA');
  assert.match(leaves('PETG'), /petg/i);
  assert.throws(() => leaves('aluminium'), /no strength is known for aluminium/);
});

const gather = (run) => {
  const found = [];
  run((level, text, card, extra = {}) => found.push({ level, text, ...extra }));
  return found;
};

test("a motor's mount is judged by the plate's own material: its strength, its stiffness and the heat it takes", () => {
  // A NEMA 17 on a horizontal axis, its plate 5 mm thick with the motor's holes, turning an arm of the project's PLA
  const AXIS = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0],
    world = (p) => [p[0], p[2], -p[1]],
    I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
    model = motorModel('nema17'),
    { cuboid, cylinder } = jscad.primitives,
    { side, holes } = model.mount;
  const plate = jscad.booleans.subtract(
    cuboid({ size: [50, 80, 5], center: [0, -15, 2.5 * side] }),
    ...holes.map(([x, y]) => cylinder({ radius: 1.7, height: 12, center: [x, y, 0], segments: 24 })),
    cylinder({ radius: 12, height: 12, segments: 32 }),
  );
  const checks = (material) =>
    gather((f) =>
      motorChecks(
        {
          motion: {
            items: [['m', ...AXIS], ['arm'], ['plate', ...I]],
            joints: [{ id: 'j', type: 'revolute', parent: -1, child: 1, a: AXIS, b: I, dofs: [[-180, 180, 0]] }],
            drives: [{ item: 0, id: 'm', model, spec: { model: 'nema17', drives: 'j', deflection: 0.5 }, joint: 'j' }],
            loads: [],
            gravity: [0, 0, -1],
            meshes: [],
          },
          a: {},
          parts: [
            { item: 'arm', leaf: 'arm', triangles: trianglesOf(cuboid({ size: [100, 20, 10], center: [62, 20, 0] })) },
            { item: 'plate', leaf: 'plate', triangles: trianglesOf(plate, world) },
          ],
          objects: [own('arm'), own('plate', material)],
          fits: [{ a: 'm', b: 'plate', fastens: true }],
          project: null,
        },
        f,
        helpers,
        'pla',
      ),
    );
  const said = (found, re) => found.filter((x) => re.test(x.text)).map((x) => x.text);
  const pla = checks(),
    petg = checks('PETG');
  assert.equal(said(pla, /under PLA's 39 MPa/).length, 2, pla.map((x) => x.text).join('\n'));
  assert.equal(said(petg, /under PETG's 34 MPa/).length, 2, petg.map((x) => x.text).join('\n'));
  const bends = (found) =>
    found.find((x) => x.code === 'motor.mount' && x.values?.deflection != null).values.deflection;
  relClose(bends(petg) / bends(pla), 2680 / 1810, 0.03);
  const heat = (found) => firstByCode(found, 'motor.heat').values.softening;
  assert.ok(heat(petg) > heat(pla), `${heat(petg)} °C over ${heat(pla)} °C`);
  // a plate of a metal that names no alloy: not judged by a plastic's strength, and that is said
  const metal = checks('aluminium');
  assert.equal(said(metal, /not judged .*no strength is known for aluminium/).length, 1);
  assert.equal(said(metal, /PLA's/).length, 0);
  // one that names it is judged by it
  assert.equal(said(checks('aluminium 6061'), /under AL6061's 276 MPa/).length, 2);
  // "plastic" is the project's, and judged by it whole
  assert.deepEqual(
    checks('plastic').map((x) => x.text),
    pla.map((x) => x.text),
  );
  // a plastic with no softening point known: the heat is said not to be checked, not passed over
  const soft = firstByCode(checks('TPU'), 'motor.heat');
  assert.equal(soft?.level, 'info');
  assert.match(soft.text, /TPU gives no softening point to check that against/);
});

test("a hub pressed on a motor's shaft is held to its own material's strength", () => {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
    { cylinder } = jscad.primitives;
  // (turned a little, so that no ray of the check's, one every 5°, runs through a corner of it)
  const ring = jscad.transforms.rotateZ(
    0.02,
    jscad.booleans.subtract(
      cylinder({ radius: 8, height: 4, center: [0, 0, 15], segments: 50 }),
      cylinder({ radius: 2.38, height: 6, center: [0, 0, 15], segments: 50 }),
    ),
  );
  const press = (material) =>
    firstByCode(
      gather((f) =>
        shaftFit(
          { a: 'hub', b: 'm', shaft: 'press' },
          {
            motion: {
              items: [
                ['m', ...I],
                ['hub', ...I],
              ],
              joints: [],
              drives: [{ item: 0, id: 'm', model: motorModel('sg90'), spec: { model: 'sg90' }, joint: null }],
              loads: [],
              meshes: [],
            },
            a: {},
            parts: [{ item: 'hub', leaf: 'hub', triangles: trianglesOf(ring) }],
            objects: [own('hub', material)],
            fits: [],
          },
          f,
          { ...helpers, materialName: 'pla', holeComp: 0.1 },
        ),
      ),
      'shaft.hoop',
    );
  // (the wall is stretched to much the same share of its length, so to a stress as the plastic is stiff)
  const pla = press(),
    petg = press('PETG'),
    stress = (x) => Number(/to ([\d.]+) MPa/.exec(x.text)[1]);
  assert.match(pla.text, /PLA('s| takes) 39 MPa/);
  assert.match(petg.text, /PETG('s| takes) 34 MPa/);
  relClose(stress(petg) / stress(pla), 1810 / 2680, 0.03);
  assert.match(press('steel').text, /not judged: no strength is known for steel/);
});
