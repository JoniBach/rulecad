// The cases finding-values.test.mjs runs (issue #479): calls of fixings' strength checks (stripping, preload,
// torqueFor, seating, screwLoad) and of printedBoltModel, taken from the package's own tests and added to so that each
// of their findings is given at each level it can be. finding-values.fixture.json holds each case's findings, { level,
// code, values, text }, as they were before the checks were cut into numbers, a verdict and a sentence.
import {
  stripping,
  preload,
  torqueFor,
  seating,
  screwLoad,
  printedBoltModel,
  holeModel,
  DEFAULTS,
} from '../fixings.mjs';
import abs from '@rulecad/rules/abs.json' with { type: 'json' };

const pilot = (t) => holeModel(t, { kind: 'pilot' }),
  tap = (t) => holeModel(t, { kind: 'tap' });

/** @type {[string, () => { findings: object[] }][]} each case's name and the call */
export const CASES = [
  // stripping
  ['stripping M3 6 mm pla', () => stripping('M3', { depth: 6, material: 'pla' })],
  ['stripping M3 6 mm PLA by its name in capitals', () => stripping('M3', { depth: 6, material: 'PLA' })],
  ['stripping M3 6 mm petg', () => stripping('M3', { depth: 6, material: 'petg' })],
  ['stripping M3 6 mm pa_cf', () => stripping('M3', { depth: 6, material: 'pa_cf' })],
  ['stripping M3 6 mm al6061', () => stripping('M3', { depth: 6, material: 'al6061' })],
  ['stripping M3 6 mm abs set', () => stripping('M3', { depth: 6, material: abs })],
  ['stripping M3 6 mm abs in sets', () => stripping('M3', { depth: 6, material: 'abs', sets: { abs } })],
  ['stripping M3 2 mm pla', () => stripping('M3', { depth: 2, material: 'pla' })],
  ['stripping M3 20 mm al6061', () => stripping('M3', { depth: 20, material: 'al6061' })],
  ['stripping M3 stainless', () => stripping('M3', { depth: 6, material: 'pla', screw: 'stainless' })],
  ['stripping M3 proof 830', () => stripping('M3', { depth: 6, material: 'pla', proof: 830 })],
  ['stripping M3 hole 2.5', () => stripping('M3', { depth: 6, material: 'pla', hole: 2.5 })],
  ['stripping M3 hole 2.9', () => stripping('M3', { depth: 6, material: 'pla', hole: 2.9 })],
  ['stripping M3 hole 2', () => stripping('M3', { depth: 6, material: 'pla', hole: 2 })],
  ['stripping M3 pilot', () => stripping('M3', { depth: 6, material: 'pla', hole: pilot('M3') })],
  ['stripping M3 tap', () => stripping('M3', { depth: 6, material: 'pla', hole: tap('M3') })],
  [
    'stripping M8 printed thread',
    () => stripping('M8', { depth: 12, material: 'pla', hole: holeModel('M8', { kind: 'thread' }) }),
  ],
  [
    'stripping M8 thread for a bought screw',
    () => stripping('M8', { depth: 12, material: 'pla', hole: holeModel('M8', { kind: 'thread', mate: 'bought' }) }),
  ],
  ['stripping M8 8 mm pla', () => stripping('M8', { depth: 8, material: 'pla' })],
  ['stripping 1/4-20 10 mm pla', () => stripping('1/4-20', { depth: 10, material: 'pla' })],
  ['stripping M8 nut printed', () => stripping('M8 nut printed', { depth: 8, material: 'pla' })],
  ['stripping M3 petg load 300', () => stripping('M3', { depth: 6, material: 'petg', load: 300 })],
  ['stripping M3 petg load 400', () => stripping('M3', { depth: 6, material: 'petg', load: 400 })],
  ['stripping M3 petg load 700', () => stripping('M3', { depth: 6, material: 'petg', load: 700 })],
  ['stripping M3 petg load 2000', () => stripping('M3', { depth: 6, material: 'petg', load: 2000 })],
  // preload and torqueFor
  ['preload M3 500 N·mm', () => preload('M3', { torque: 500 })],
  ['preload M3 500 N·mm K 0.15', () => preload('M3', { torque: 500, K: 0.15 })],
  ['preload M3 1700 N·mm', () => preload('M3', { torque: 1700 })],
  ['preload M3 2000 N·mm', () => preload('M3', { torque: 2000 })],
  ['preload M3 2500 N·mm', () => preload('M3', { torque: 2500 })],
  ['preload M3 force 833.3 N', () => preload('M3', { force: 833.3 })],
  ['preload M3 stainless', () => preload('M3', { torque: 500, screw: 'stainless' })],
  ['preload M3 proof 830', () => preload('M3', { torque: 500, proof: 830 })],
  ['preload M10 40000 N·mm', () => preload('M10', { torque: 40000 })],
  ['preload 1/4-20 5000 N·mm', () => preload('1/4-20', { torque: 5000 })],
  ['torqueFor M3 2188.4 N', () => torqueFor('M3', { force: 2188.4 })],
  // seating
  ['seating M3 pla 300 N', () => seating('M3', { material: 'pla', force: 300 })],
  ['seating M3 pla 150 N', () => seating('M3', { material: 'pla', force: 150 })],
  ['seating M3 pla 1 N', () => seating('M3', { material: 'pla', force: 1 })],
  ['seating M3 pla 1000 N', () => seating('M3', { material: 'pla', force: 1000 })],
  ['seating M3 pla 3000 N', () => seating('M3', { material: 'pla', force: 3000 })],
  ['seating M3 pla fully', () => seating('M3', { material: 'pla' })],
  ['seating M3x10 cap pla fully', () => seating('M3x10 cap', { material: 'pla' })],
  ['seating M3 al6061 fully', () => seating('M3', { material: 'al6061' })],
  ['seating M3 pla 250 N·mm', () => seating('M3', { material: 'pla', torque: 250 })],
  ['seating M3 pla 500 N·mm', () => seating('M3', { material: 'pla', torque: 500 })],
  ['seating M3 pla 500 N·mm K 0.15', () => seating('M3', { material: 'pla', torque: 500, K: 0.15 })],
  ['seating M3 close hole', () => seating('M3', { material: 'pla', force: 300, hole: 'close' })],
  ['seating M3 loose hole', () => seating('M3', { material: 'pla', force: 300, hole: 'loose' })],
  ['seating M3 printer hole_comp', () => seating('M3', { material: 'pla', force: 300, printer: { hole_comp: 0.3 } })],
  ['seating M3 button 300 N', () => seating('M3', { head: 'button', material: 'pla', force: 300 })],
  ['seating M3 cap 300 N', () => seating('M3', { head: 'cap', material: 'pla', force: 300 })],
  ['seating M3 countersunk 300 N', () => seating('M3', { head: 'countersunk', material: 'pla', force: 300 })],
  ['seating M3 hex 500 N', () => seating('M3', { head: 'hex', material: 'pla', force: 500 })],
  ['seating M6 hex 300 N', () => seating('M6', { head: 'hex', material: 'pla', force: 300 })],
  ['seating 1/4-20 UNC hex 100 N', () => seating('1/4-20 UNC', { head: 'hex', material: 'pla', force: 100 })],
  ['seating M8 printed bolt 500 N', () => seating('M8x20 hex printed', { material: 'pla', force: 500 })],
  ['seating M8 printed bolt 5000 N', () => seating('M8x20 hex printed', { material: 'pla', force: 5000 })],
  // screwLoad
  [
    'screwLoad M3 0 N pull, 30 N shear, pla',
    () => screwLoad('M3', { tension: 0, shear: 30, depth: 6, material: 'pla' }),
  ],
  [
    'screwLoad M3 5 N pull, 30 N shear, petg 8 mm',
    () => screwLoad('M3', { tension: 5, shear: 30, depth: 8, material: 'petg' }),
  ],
  ['screwLoad M3 350 N pull, pla', () => screwLoad('M3', { tension: 350, depth: 5, material: 'pla' })],
  ['screwLoad M3 600 N pull, pla', () => screwLoad('M3', { tension: 600, depth: 5, material: 'pla' })],
  ['screwLoad M3 1000 N pull, pla', () => screwLoad('M3', { tension: 1000, depth: 5, material: 'pla' })],
  ['screwLoad M3 20 N pull, hole 2.9', () => screwLoad('M3', { tension: 20, depth: 6, material: 'pla', hole: 2.9 })],
  [
    'screwLoad M3 20 N pull, pilot',
    () => screwLoad('M3', { tension: 20, depth: 6, material: 'pla', hole: pilot('M3') }),
  ],
  ['screwLoad M3 0 N, torque 595', () => screwLoad('M3', { tension: 0, depth: 6, material: 'pla', torque: 595 })],
  [
    'screwLoad M3 1 N, 30 N shear, torque 595',
    () => screwLoad('M3', { tension: 1, shear: 30, depth: 6, material: 'pla', torque: 595 }),
  ],
  ['screwLoad M3 0 N on a nut, most 600', () => screwLoad('M3', { tension: 0, shear: 0, end: 'nut', most: 600 })],
  ['screwLoad M3 10 N into an insert', () => screwLoad('M3', { tension: 10, end: 'insert' })],
  ['screwLoad M3 nothing said of its thread', () => screwLoad('M3', { tension: 10, shear: 5 })],
  [
    'screwLoad M3 1000 N pull, 500 N shear, nut, torque 1000',
    () => screwLoad('M3', { tension: 1000, shear: 500, end: 'nut', torque: 1000 }),
  ],
  [
    'screwLoad M3 2 kg, torque 200',
    () => screwLoad('M3', { tension: 2 * 9.80665, depth: 5, material: 'pla', torque: 200 }),
  ],
  [
    'screwLoad M3 2 kg, 5 N shear, most 553',
    () => screwLoad('M3', { tension: 2 * 9.80665, shear: 5, depth: 5, material: 'pla', most: 553 }),
  ],
  [
    'screwLoad M3 friction 0.5',
    () => screwLoad('M3', { tension: 10, shear: 30, depth: 6, material: 'pla', friction: 0.5 }),
  ],
  ['screwLoad M3 K 0.15', () => screwLoad('M3', { tension: 10, shear: 30, depth: 6, material: 'pla', K: 0.15 })],
  [
    'screwLoad M3 preload past the strip',
    () => screwLoad('M3', { tension: 10, depth: 2, material: 'pla', torque: 1300 }),
  ],
  ['screwLoad M3 nothing pulls', () => screwLoad('M3', { tension: 0, shear: 0, end: 'nut' })],
  ['screwLoad M3 tension below 0 read as 0', () => screwLoad('M3', { tension: -5, end: 'nut' })],
  // printedBoltModel
  [
    'printedBoltModel M5 fine printer',
    () => printedBoltModel('M5x20 hex printed', { printer: { name: 'fine', layer: 0.12 } }),
  ],
  ['printedBoltModel M6', () => printedBoltModel('M6x20 hex printed')],
  ['printedBoltModel M8', () => printedBoltModel('M8x20 hex printed')],
  ['printedBoltModel M8 load 200', () => printedBoltModel('M8x20 hex printed', { load: 200 })],
  ['printedBoltModel M8 load 1000', () => printedBoltModel('M8x20 hex printed', { load: 1000 })],
  ['printedBoltModel M8 load 1500', () => printedBoltModel('M8x20 hex printed', { load: 1500 })],
  ['printedBoltModel M8 petg', () => printedBoltModel('M8x20 hex printed', { material: 'petg' })],
  ['printedBoltModel M8 petg lying', () => printedBoltModel('M8x20 hex printed', { material: 'petg', axis: 'x' })],
  ['printedBoltModel M8 steel nut', () => printedBoltModel('M8x20 hex printed', { nut: 'steel' })],
  ['printedBoltModel M8 set screw', () => printedBoltModel('M8x20 set printed')],
  ['printedBoltModel M8 plain bolt named', () => printedBoltModel('M8x20 hex')],
  [
    'printedBoltModel M8 own set without strength_z',
    () =>
      printedBoltModel('M8x20 hex printed', {
        material: {
          name: 'mine',
          rules: { strength: { value: 40 }, modulus: { value: 2500 }, density: { value: 1.2 } },
        },
      }),
  ],
];

/** The load margin the cases' verdicts are read against, for the tests' hand sums. */
export const WANT = DEFAULTS.load_margin.value;
