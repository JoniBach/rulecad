// Refused input carries a code, the field refused and the value it got, through @rulecad/fea's one refuse() (issue
// #481, Hardening 6.16). Before, flexures threw 211 plain errors with no code, kept nine refusal helpers of its own
// (some put the code in the message, some in a property, origami and folding built the error and left the throwing to
// each caller), and its lower-level helpers (beamSystem, equilibrium, energyOf, fixedLoads, shapeOf, snapCurve,
// combine, place, report, lamina, meander, beamProfile) gave JavaScript's own TypeErrors for null. The models whose
// print checks came back through a separate function (the lattice block, rotating squares and the two four-bars) now
// give their findings themselves, the printer optional.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as f from '@rulecad/flexures';
import { refuse } from '@rulecad/fea';
import { beamProfile } from '../core.mjs'; // (internal since Hardening 6.19)

// Exports that take no input to refuse: said shows any value; laminaCache takes any key (none: the default cache);
// snapPin, snapPinModel and snapSocket are @rulecad/fixings's, passed on as they are
const NO_INPUT = new Set(['said', 'laminaCache', 'snapPin', 'snapPinModel', 'snapSocket']);

// Refused through refuse(): an Error with a code, the field it names and the value it got, never one of JavaScript's
// own (a TypeError from reading a property of null). Waits for a promise (lamina is async).
async function refused(what, run, { code, field } = {}) {
  let err = null;
  try {
    await run();
  } catch (e) {
    err = e;
  }
  assert.ok(err, `${what}: taken without a word`);
  assert.ok(
    !(err instanceof TypeError || err instanceof RangeError),
    `${what}: JavaScript's own error: ${err.message}`,
  );
  assert.equal(typeof err.code, 'string', `${what}: no code (${err.message})`);
  assert.match(err.code, /^[a-z]+\.[a-z.-]+$/, `${what}: ${err.code}`);
  assert.equal(typeof err.field, 'string', `${what}: no field (${err.code}: ${err.message})`);
  assert.ok('got' in err, `${what}: no got`);
  assert.doesNotMatch(err.message, /^[a-z]+\.[a-z.-]+: /, `${what}: the code is not in the words as well`);
  if (code) assert.equal(err.code, code, `${what}: ${err.message}`);
  if (field) assert.equal(err.field, field, `${what}: ${err.message}`);
  return err;
}

const pla = f.flexureMaterial({ modulus: 2680, strength: 39, name: 'PLA', density: 1.24 });
const printer = { line: 0.42, layer: 0.2 };

test('every function the package exports refuses null, and an empty object, with a code and a field', async () => {
  const fns = Object.entries(f).filter(([k, v]) => typeof v === 'function' && !NO_INPUT.has(k));
  assert.ok(fns.length > 140, `${fns.length} functions`);
  for (const [name, fn] of fns) {
    await refused(`${name}(null)`, () => fn(null));
    // (a few take everything as optional, so an empty object is a design: those are let pass)
    let made = null;
    try {
      made = fn({});
      if (made && typeof made.then === 'function') made = await made;
    } catch (e) {
      await refused(`${name}({})`, () => {
        throw e;
      });
    }
  }
});

test("the lower-level helpers refuse null by name (the issue's comment, from Hardening 9.9)", async () => {
  const calls = {
    beamSystem: () => f.beamSystem(null),
    equilibrium: () => f.equilibrium(null),
    energyOf: () => f.energyOf(null),
    fixedLoads: () => f.fixedLoads(null),
    shapeOf: () => f.shapeOf(null),
    snapCurve: () => f.snapCurve(null),
    combine: () => f.combine(null),
    place: () => f.place(null, /** @type {any} */ ({})),
    report: () => f.report(null),
    lamina: () => f.lamina(null),
    meander: () => f.meander(null),
    beamProfile: () => beamProfile(null),
  };
  for (const [name, run] of Object.entries(calls)) await refused(name, run);
  // and their second arguments: a system from beamSystem, then a state that is not one
  const sys = f.beamSystem({
    bodies: { ground: { at: [0, 0], fixed: true }, shuttle: { at: [40, 0] } },
    beams: [
      {
        name: 'leaf',
        path: [
          [0, 0],
          [40, 0],
        ],
        thickness: 0.84,
        width: 6,
        E: 2100,
        from: 'ground',
        to: 'shuttle',
      },
    ],
  });
  await refused('energyOf(sys, null)', () => f.energyOf(sys, null), { field: 'q' });
  await refused('shapeOf(sys, null)', () => f.shapeOf(sys, null), { field: 'q' });
  await refused('fixedLoads(sys, null)', () => f.fixedLoads(sys, null), { field: 'q' });
  await refused('place(module, null)', () => f.place(/** @type {any} */ ({ name: 'x' }), null));
});

test('a size that is not a number is refused as not a number, carrying the value as it was given', async () => {
  const e = await refused('leafModel NaN', () => f.leafModel({ length: NaN, thickness: 1, width: 8 }, pla), {
    code: 'flexure.size',
    field: 'length',
  });
  assert.ok(Number.isNaN(e.got));
  assert.match(e.message, /not a number/);
  const left = await refused('leafModel no width', () => f.leafModel({ length: 20, thickness: 1 }, pla), {
    code: 'flexure.size',
    field: 'width',
  });
  assert.equal(left.got, undefined);
  assert.match(left.message, /width is needed/);
  await refused('leaf "8"', () => f.leaf(/** @type {any} */ ({ length: 20, thickness: 1, width: '8' })), {
    code: 'flexure.size',
    field: 'width',
  });
  await refused('ratchet teeth 0', () => f.ratchetWheel({ teeth: 0, radius: 12, height: 1.2, width: 8 }), {
    code: 'flexure.count',
    field: 'teeth',
  });
});

test('the material and the printer are refused by field, with the code the check asks for', async () => {
  await refused('no material', () => f.leafModel({ length: 20, thickness: 1, width: 8 }), {
    code: 'flexure.material',
    field: 'material',
  });
  const percent = await refused(
    'a limit as a percent',
    () => f.leafModel({ length: 20, thickness: 1, width: 8 }, { E: 2680, strainLimit: 2 }),
    { code: 'flexure.material', field: 'material.strainLimit' },
  );
  assert.equal(percent.got, 2);
  const block = { slant: 10, upright: 15, angle: -20, thickness: 0.84, depth: 6, across: 2, rows: 4, plate: 3 };
  await refused('no printer', () => f.latticeFindings(block, /** @type {any} */ (undefined)), {
    code: 'lattice.printer',
    field: 'printer',
  });
  const rule = await refused('a line as a rule', () => f.printerOf('check', { line: 'line', layer: 0.2 }), {
    code: 'flexure.printer',
    field: 'printer.line',
  });
  assert.equal(rule.got, 'line');
});

test('origami and folding throw their refusals with a code, as every other module does', async () => {
  await refused('miura', () => f.miura({ a: 10, b: 10, angle: 60, rows: 0, columns: 2 }), {
    code: 'miura.count',
    field: 'rows',
  });
  await refused('kresling sides', () => f.kreslingModel({ sides: 2, radius: 10, height: 10, twist: 30 }), {
    code: 'kresling.sides',
    field: 'sides',
  });
  await refused('fold sheet', () => f.foldSheet({ thickness: 0, panels: {}, hinges: [] }), {
    code: 'fold.thickness',
    field: 'thickness',
  });
});

test("the package's modules refuse through @rulecad/fea's refuse: no helper of their own, no plain Error", () => {
  const dir = new URL('../', import.meta.url);
  // (seal.mjs is @rulecad/shapes' own, kept line for line, test/closed.test.mjs: shapes does not depend on fea, and
  // seal's one refusal is of a solid built by the package itself, never of a caller's input)
  const modules = fs.readdirSync(dir).filter((n) => n.endsWith('.mjs') && n !== 'test.mjs' && n !== 'seal.mjs');
  assert.ok(modules.length > 40);
  for (const name of modules) {
    const code = fs
      .readFileSync(new URL(name, dir), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /new Error\(/, `${name} makes an Error of its own`);
    assert.doesNotMatch(code, /(?:const|function)\s+refuse\s*[=(]/, `${name} has a refuse of its own`);
  }
  // and the one it imports is fea's
  assert.equal(typeof refuse, 'function');
});

test('the models whose print checks were separate give their findings, the printer optional', () => {
  // the lattice block
  const block = { slant: 10, upright: 15, angle: -20, thickness: 0.84, depth: 6, across: 2, rows: 4, plate: 3 };
  const lattice = f.latticeBlockModel({ ...block, travel: 0.5 }, pla);
  assert.ok(
    lattice.findings.some((x) => x.code === 'lattice.slender'),
    "its cell's findings are there too",
  );
  assert.ok(Array.isArray(lattice.findings));
  assert.ok(!lattice.findings.some((x) => x.code === 'lattice.lines'), 'no printer: no lines checked');
  assert.ok(lattice.findings.some((x) => x.code === 'lattice.strain'));
  const printed = f.latticeBlockModel({ ...block, travel: 0.5 }, pla, { printer });
  assert.deepEqual(
    printed.findings,
    f.latticeFindings({ ...block, travel: 0.5 }, printer, pla, printed),
    'with a printer, as latticeFindings gives them',
  );
  // rotating squares
  const sheet = { pitch: 10, neck: 0.84, slot: 1.68, depth: 2, across: 6, rows: 6, stretch: 0.4 };
  const squares = f.rotatingSquaresModel(sheet, pla, { printer });
  assert.deepEqual(squares.findings, f.kirigamiFindings(sheet, printer, pla, squares));
  assert.ok(f.rotatingSquaresModel(sheet, pla).findings.some((x) => x.code === 'kirigami.strain'));
  // the tube four-bar
  const tube = {
    radius: 20,
    wall: 2.5,
    height: 20,
    joints: [200, 140, 60, -20],
    hinge: { flex: 8, thickness: 0.84 },
    turn: -4.4,
  };
  const four = f.tubeFourBarModel(tube, pla, { printer });
  assert.deepEqual(four.findings, f.tubeFourBarFindings(tube, printer, pla, four));
  assert.ok(Array.isArray(f.tubeFourBarModel(tube, pla).findings));
});

test("what gears refuses in a split tooth gear comes through with gears' own code, field and value", async () => {
  const gear = { module: 2, teeth: 24, width: 6 };
  const few = await refused('4 teeth', () => f.splitToothGearModel({ ...gear, teeth: 4 }, pla), {
    code: 'gears.input',
    field: 'teeth',
  });
  assert.equal(few.got, 4);
  assert.equal(few.message, 'splitToothGearModel: teeth is a whole number of 6 or more (got 4)');
  // (its field was the first word of the message, "8")
  const undercut = await refused('8 teeth', () => f.splitToothGearModel({ ...gear, teeth: 8 }, pla), {
    code: 'gears.fit',
    field: 'shift',
  });
  assert.match(undercut.message, /^splitToothGearModel: 8 teeth at 20° are undercut/);
});
