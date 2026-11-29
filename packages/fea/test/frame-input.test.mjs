// What a frame refuses before it solves (issue #370; the review's findings fea-2 and fea-6). Sizing with a stress
// limit used to pass over, without a word, a choice whose material had no strength or whose section had no section
// modulus: the lightest section came back as meeting every limit (a 5 mm bar at 96,000 MPa called ok). And frame()
// and its solves took any key, so `load:` for `loads:` gave a frame that did not move, which reads as perfectly stiff.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frame, statics, buckling, modes, sizing } from '@rulecad/fea/frame';

const E = 70000,
  mat = { E, nu: 0.33, density: 2.7 };
const sec = { A: 400, Iy: 13333, Iz: 13333, J: 22500, cy: 10, cz: 10 };
// a 1 m cantilever, fixed at a, 2 kN down at its tip b
const cantilever = (more = {}) => ({
  nodes: { a: [0, 0, 0], b: [1000, 0, 0] },
  elements: [{ id: 'beam', a: 'a', b: 'b', section: sec, material: mat }],
  supports: { a: 'fixed' },
  loads: [{ node: 'b', force: [0, 0, -2000] }],
  ...more,
});
// a square bar b mm across, with a strength (MPa) or none, and with its fibre distances (cy, cz) or not
const bar = (b, strength, fibres = true) => ({
  name: `bar ${b}`,
  section: {
    A: b * b,
    Iy: b ** 4 / 12,
    Iz: b ** 4 / 12,
    J: 0.141 * b ** 4,
    ...(fibres ? { cy: b / 2, cz: b / 2 } : {}),
  },
  material: { E, nu: 0.33, density: 2.7, ...(strength ? { strength } : {}) },
});
const sizes = [5, 10, 20, 40, 50];
const size = (choices, more = {}) =>
  sizing(cantilever(), { groups: { g: ['beam'] }, choices, limits: { stress: { margin: 2 } }, ...more });
const refused = (fn, code, words) =>
  assert.throws(fn, (e) => {
    assert.equal(e.code, code, e.message);
    for (const w of [words].flat()) assert.match(e.message, w);
    return true;
  });

test('sizing with a stress limit and strengths throughout finds the bar that meets it', () => {
  // 2 kN at 1 m bends it by 2e6 N·mm at the root; over a 50 mm bar's section modulus, 50³/6 mm³, that is 96 MPa, and twice that is under 200
  const r = size(sizes.map((b) => bar(b, 200)));
  assert.equal(r.ok, true);
  assert.equal(r.groups[0].choice, 'bar 50');
  assert.ok(r.checks.some((c) => c.limit === 'stress'));
});

test('sizing with a stress limit refuses a choice whose material has no strength, by name', () => {
  refused(() => size(sizes.map((b) => bar(b, b === 20 ? 0 : 200))), 'fea.frame.material', [/bar 20/, /strength/]);
  refused(() => size(sizes.map((b) => bar(b, 0))), 'fea.frame.material', /bar 5/);
});

test('sizing with a stress limit refuses a choice whose section has no section modulus, by name', () => {
  refused(() => size(sizes.map((b) => bar(b, 200, b !== 40))), 'fea.frame.section', [/bar 40/, /cy/, /Wy/]);
  // a section modulus given as Wy and Wz is enough
  const W = (b) => {
    const c = bar(b, 200, false);
    return { ...c, section: { ...c.section, Wy: b ** 3 / 6, Wz: b ** 3 / 6 } };
  };
  assert.equal(size(sizes.map(W)).groups[0].choice, 'bar 50');
});

test("a choice with no material of its own takes the member's, and its strength", () => {
  const plain = sizes.map((b) => {
    const { material, ...c } = bar(b, 200);
    return c;
  });
  // the member's material has no strength: refused
  refused(() => size(plain), 'fea.frame.material', /bar 5/);
  // with one, the choice is sized against it
  const strong = sizing(
    cantilever({ elements: [{ id: 'beam', a: 'a', b: 'b', section: sec, material: { ...mat, strength: 200 } }] }),
    { groups: { g: ['beam'] }, choices: plain, limits: { stress: { margin: 2 } } },
  );
  assert.equal(strong.groups[0].choice, 'bar 50');
});

test('only the choices a group may take are asked for a strength, and only under a stress limit', () => {
  const list = [...sizes.map((b) => bar(b, 200)), bar(80, 0)];
  assert.equal(size(list, { only: { g: sizes.map((b) => `bar ${b}`) } }).groups[0].choice, 'bar 50');
  // with no stress limit a strength is not needed
  const r = sizing(cantilever(), {
    groups: { g: ['beam'] },
    choices: sizes.map((b) => bar(b, 0, false)),
    limits: { deflection: [{ node: 'b', limit: 5 }] },
  });
  assert.equal(typeof r.ok, 'boolean');
});

test('a misspelt model key is refused, with the right one', () => {
  const { loads, ...rest } = cantilever();
  refused(() => statics({ ...rest, load: loads }), 'fea.frame.input', [/"load"/, /"loads"/]);
  refused(() => frame({ ...cantilever(), support: { a: 'fixed' } }), 'fea.frame.input', /"supports"/);
  refused(() => frame({ ...cantilever(), gravty: [0, 0, -9.81] }), 'fea.frame.input', /"gravity"/);
});

test('a misspelt key on an element or a load is refused, with the right one', () => {
  refused(
    () =>
      frame(
        cantilever({ elements: [{ id: 'beam', a: 'a', b: 'b', section: sec, material: mat, end: { a: 'pinned' } }] }),
      ),
    'fea.frame.input',
    [/beam/, /"end"/, /"ends"/],
  );
  refused(
    () => statics(cantilever({ loads: [{ node: 'b', force: [0, 0, -2000], moments: [0, 1000, 0] }] })),
    'fea.frame.input',
    [/"moments"/, /"moment"/],
  );
  refused(
    () => statics(cantilever({ loads: [{ element: 'beam', spread: [0, 0, -1], axis: 'local' }] })),
    'fea.frame.input',
    [/"axis"/, /"axes"/],
  );
});

test('frame() refuses an option it does not know', () => {
  refused(() => frame(cantilever(), { sheer: false }), 'fea.frame.input', [/"sheer"/, /"shear"/]);
  // as before, shear: false is taken
  assert.ok(frame(cantilever(), { shear: false }).freedoms > 0);
});

test('each solve refuses an option it does not know', () => {
  const f = frame(cantilever());
  // the typo that used to solve the model's own loads instead
  refused(() => f.statics({ load: [{ node: 'b', force: [0, 0, -1] }] }), 'fea.frame.input', [/statics/, /"loads"/]);
  refused(() => f.statics({ sample: 21 }), 'fea.frame.input', /"samples"/);
  refused(() => f.modes({ cont: 3 }), 'fea.frame.input', [/modes/, /"count"/]);
  refused(() => f.modes({ loads: [] }), 'fea.frame.input', /modes/);
  const column = {
    nodes: { a: [0, 0, 0], b: [0, 0, 1000] },
    elements: [{ id: 'c', a: 'a', b: 'b', section: sec, material: mat }],
    supports: { a: 'fixed' },
    loads: [{ node: 'b', force: [0, 0, -1000] }],
  };
  refused(() => frame(column).buckling({ counts: 2 }), 'fea.frame.input', [/buckling/, /"count"/]);
  // what they do take still works
  assert.ok(
    f.statics({ loads: [{ node: 'b', force: [0, 0, -1] }], samples: 3, gravity: [0, 0, 0], masses: {} }).deflection
      .most > 0,
  );
  assert.equal(f.modes({ count: 2 }).frequencies.length, 2);
  assert.equal(frame(column).buckling({ count: 1, loads: column.loads }).factors.length, 1);
});

test("statics, buckling and modes as one call take frame()'s options and the solve's, and refuse others", () => {
  assert.ok(statics(cantilever(), { shear: false, samples: 5 }).deflection.most > 0);
  assert.equal(modes(cantilever(), { shear: true, count: 1 }).frequencies.length, 1);
  refused(() => statics(cantilever(), { sheer: false }), 'fea.frame.input', /"shear"/);
  refused(() => modes(cantilever(), { counts: 1 }), 'fea.frame.input', /"count"/);
  const column = {
    nodes: { a: [0, 0, 0], b: [0, 0, 1000] },
    elements: [{ id: 'c', a: 'a', b: 'b', section: sec, material: mat }],
    supports: { a: 'fixed' },
    loads: [{ node: 'b', force: [0, 0, -1000] }],
  };
  assert.equal(buckling(column, { shear: false, count: 1 }).factors.length, 1);
  refused(() => buckling(column, { samples: 3 }), 'fea.frame.input', /buckling/);
});

test('sizing refuses a misspelt key in a load case or a limit', () => {
  const choices = sizes.map((b) => bar(b, 200));
  refused(
    () => size(choices, { cases: [{ label: 'push', load: [{ node: 'b', force: [0, 0, -2000] }] }] }),
    'fea.frame.input',
    [/push/, /"load"/, /"loads"/],
  );
  refused(
    () => sizing(cantilever(), { groups: { g: ['beam'] }, choices, limits: { stress: { margn: 2 } } }),
    'fea.frame.input',
    /"margin"/,
  );
  refused(
    () => sizing(cantilever(), { groups: { g: ['beam'] }, choices, limits: { deflection: [{ node: 'b', limt: 1 }] } }),
    'fea.frame.input',
    /"limit"/,
  );
  refused(
    () => sizing(cantilever(), { groups: { g: ['beam'] }, choices, limits: { buckling: { factor: 2, eular: 1 } } }),
    'fea.frame.input',
    /"euler"/,
  );
});
