// Refused input carries a code, the field refused and the value it got, through one helper, refuse() (issue #481,
// Hardening 6.16). Before, fea's solver and grid threw plain errors (19 of them) and gave JavaScript's own TypeErrors
// for input that was not an object at all, and a frame's messages printed NaN as "null": a program could tell which
// field was wrong only by reading English.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fea from '@rulecad/fea';
import { groundStructure, nodeGrid, layout } from '@rulecad/fea/layout';
import { elementMatrices, frame } from '@rulecad/fea/frame';
import { backendFor } from '@rulecad/fea/threads';

const { refuse, said, grid } = fea;

// Refused through refuse(): an Error with a code of fea's, the field it names and the value it got, never one of
// JavaScript's own (a TypeError from reading a property of null)
function refused(what, run, { code, field, got } = {}) {
  let err = null;
  try {
    run();
  } catch (e) {
    err = e;
  }
  assert.ok(err, `${what}: taken without a word`);
  assert.ok(
    !(err instanceof TypeError || err instanceof RangeError),
    `${what}: JavaScript's own error: ${err.message}`,
  );
  assert.equal(typeof err.code, 'string', `${what}: no code (${err.message})`);
  assert.match(err.code, /^fea\.[a-z.-]+$/, what);
  assert.equal(typeof err.field, 'string', `${what}: no field (${err.code}: ${err.message})`);
  assert.ok('got' in err, `${what}: no got`);
  if (code) assert.equal(err.code, code, `${what}: ${err.message}`);
  if (field) assert.equal(err.field, field, `${what}: ${err.message}`);
  if (arguments[2] && 'got' in arguments[2]) assert.deepEqual(err.got, got, what);
  return err;
}

test('refuse throws an Error with the code, field and value given, and the words as its message', () => {
  const e = refused('refuse', () => refuse('fea.grid', 'nx is a whole number', { field: 'nx', got: 2.5, near: 2 }), {
    code: 'fea.grid',
    field: 'nx',
    got: 2.5,
  });
  assert.equal(e.message, 'nx is a whole number');
  assert.equal(e.near, 2);
  // a value left out is carried as left out
  assert.equal(refused('got nothing', () => refuse('fea.grid', 'give nx', { field: 'nx' })).got, undefined);
});

test('said shows NaN as not a number and a value left out as nothing, where JSON would show both as null', () => {
  assert.equal(said(NaN), 'NaN, not a number');
  assert.equal(said(undefined), 'nothing');
  assert.equal(said(null), 'null');
  assert.equal(said([1, NaN, Infinity]), '[1,NaN,Infinity]');
  assert.equal(said('mg'), '"mg"');
  const loop = {};
  loop.self = loop;
  assert.equal(said(loop), 'an object it cannot show');
});

test('every public function given null, or an empty object, is refused with a code and a field', () => {
  const g = grid({ nx: 4, ny: 2, h: 1 });
  const calls = {
    'grid(null)': () => grid(/** @type {any} */ (null)),
    'grid({})': () => grid(/** @type {any} */ ({})),
    'analyse(null)': () => fea.analyse(/** @type {any} */ (null)),
    'analyse({})': () => fea.analyse(/** @type {any} */ ({})),
    'solve(null)': () => fea.solve(/** @type {any} */ (null), /** @type {any} */ ({})),
    'solve(g)': () => fea.solve(g, /** @type {any} */ (undefined)),
    'pattern(null)': () => fea.pattern(/** @type {any} */ (null)),
    'assemble(null)': () => fea.assemble(/** @type {any} */ (null), /** @type {any} */ (null), null, null, null),
    'blockInverses(null)': () => fea.blockInverses(/** @type {any} */ (null), /** @type {any} */ (null), null, null),
    'centreStress(null)': () => fea.centreStress(/** @type {any} */ (null), 0.3, 2),
    'vonMises(null)': () => fea.vonMises(/** @type {any} */ (null), 2),
    'stress(null)': () => fea.stress(/** @type {any} */ (null), null, null, 0.3),
    'surfaceStress(null)': () => fea.surfaceStress(/** @type {any} */ (null), null, null, 0.3),
    'thinShare(null)': () => fea.thinShare(/** @type {any} */ (null), null),
    'besideHolds(null)': () => fea.besideHolds(/** @type {any} */ (null), null, null),
    'positions(null)': () => fea.positions(/** @type {any} */ (null)),
    'positions({})': () => fea.positions(/** @type {any} */ ({})),
    'cellStiffness(NaN)': () => fea.cellStiffness(NaN),
    'groundStructure(null)': () => groundStructure(/** @type {any} */ (null)),
    'nodeGrid(null)': () => nodeGrid(/** @type {any} */ (null)),
    'layout(null)': () => layout(/** @type {any} */ (null)),
    'elementMatrices(null)': () => elementMatrices(/** @type {any} */ (null), /** @type {any} */ (null), 10),
    'frame(null)': () => frame(/** @type {any} */ (null)),
    'backendFor(null)': () => backendFor(/** @type {any} */ (null)),
  };
  for (const [what, run] of Object.entries(calls)) refused(what, run);
});

test('a grid refuses each size by name, and says NaN is not a number', () => {
  const e = refused('nx NaN', () => grid({ nx: NaN, ny: 2 }), { code: 'fea.grid', field: 'nx' });
  assert.ok(Number.isNaN(e.got));
  assert.match(e.message, /not a number/);
  refused('ny 2.5', () => grid({ nx: 2, ny: 2.5 }), { code: 'fea.grid', field: 'ny', got: 2.5 });
  refused('nz 0', () => grid({ nx: 2, ny: 2, nz: -1 }), { code: 'fea.grid', field: 'nz', got: -1 });
  refused('h 0', () => grid({ nx: 2, ny: 2, h: 0 }), { code: 'fea.grid', field: 'h', got: 0 });
  assert.match(refused('h NaN', () => grid({ nx: 2, ny: 2, h: NaN }), { field: 'h' }).message, /not a number/);
});

test("solve and analyse refuse each slip by the field's name", () => {
  const g = grid({ nx: 4, ny: 2, h: 1 }),
    ke = fea.cellStiffness(0.3),
    fixed = new Uint8Array(g.dofs).fill(1),
    load = new Float64Array(g.dofs),
    scale = new Float64Array(g.cells).fill(1);
  const good = { scale, ke, fixed, loads: [load] };
  refused('method', () => fea.solve(g, { ...good, method: /** @type {any} */ ('lu') }), { field: 'method', got: 'lu' });
  refused('tol', () => fea.solve(g, { ...good, method: 'cg', tol: NaN }), { field: 'tol' });
  refused('maxIter', () => fea.solve(g, { ...good, maxIter: 0 }), { field: 'maxIter', got: 0 });
  refused('scale', () => fea.solve(g, { ...good, scale: new Float64Array(3) }), { field: 'scale' });
  refused('scale 0', () => fea.solve(g, { ...good, scale: new Float64Array(g.cells) }), { field: 'scale[0]', got: 0 });
  refused('fixed', () => fea.solve(g, { ...good, fixed: new Uint8Array(3) }), { field: 'fixed' });
  refused('nothing held', () => fea.solve(g, { ...good, fixed: new Uint8Array(g.dofs) }), { field: 'fixed' });
  refused('load', () => fea.solve(g, { ...good, loads: [new Float64Array(3)] }), { field: 'loads[0]' });
  const nan = new Float64Array(g.dofs);
  nan[3] = NaN;
  refused('load NaN', () => fea.solve(g, { ...good, loads: [nan] }), { field: 'loads[0]' });
  refused('springs', () => fea.solve(g, { ...good, springs: new Float64Array(3) }), { field: 'springs' });
  refused('ke', () => fea.solve(g, { ...good, ke: new Float64Array(64).fill(NaN) }), { field: 'ke' });
  const density = new Float64Array(g.cells).fill(1),
    material = { E: 2000, nu: 0.3 },
    job = { grid: g, density, material, fixed, loads: [load] };
  refused('E', () => fea.analyse({ ...job, material: { E: NaN, nu: 0.3 } }), { field: 'material.E' });
  refused('nu', () => fea.analyse({ ...job, material: { E: 2000, nu: 0.7 } }), { field: 'material.nu', got: 0.7 });
  refused('thickness', () => fea.analyse({ ...job, thickness: 0 }), { field: 'thickness', got: 0 });
  refused('density', () => fea.analyse({ ...job, density: new Float64Array(2) }), { field: 'density' });
  refused('density 2', () => fea.analyse({ ...job, density: new Float64Array(g.cells).fill(2) }), {
    field: 'density[0]',
    got: 2,
  });
  refused('penal', () => fea.analyse({ ...job, penal: 0.5 }), { field: 'penal', got: 0.5 });
});

test('a material giving one figure twice, differently, is refused with a code', () => {
  refused('E and modulus', () => fea.material({ E: 2000, modulus: 3000 }), { code: 'fea.material', field: 'E' });
});

test("a frame's refusals carry a field too, and print NaN as NaN, not null", () => {
  const e = refused(
    'a node at NaN',
    () =>
      frame({
        nodes: { a: [0, 0, 0], b: [NaN, 0, 0] },
        elements: [{ a: 'a', b: 'b', section: { A: 1, Iy: 1, Iz: 1, J: 1 }, material: { E: 1, nu: 0.3 } }],
        supports: [],
        loads: [],
      }),
    { code: 'fea.frame.node' },
  );
  assert.match(e.message, /\[NaN,0,0\]/);
  assert.doesNotMatch(e.message, /null/);
  assert.equal(e.field, 'nodes.b');
});
