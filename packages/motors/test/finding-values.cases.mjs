// The cases finding-values.test.mjs runs (issue #479): mountModel on the kit's motors, plates and screws, so that each
// of the checks of a mount's plate and screws (mount.plate, mount.screw, mount.engagement) is given at each level it
// can be. finding-values.fixture.json holds each case's findings, { level, code, values, text }, as they were before
// those checks were cut into numbers, a verdict and a sentence.
import { motorModel, mountModel, load } from '../motors.mjs';

await load(); // (every rule set these cases read, before the first is made at import: issue #509)

const n17 = motorModel('nema17');

/** @type {[string, () => { findings: object[] }][]} each case's name and the call */
export const CASES = [
  ['nema17 plate 5', () => mountModel(n17, { plate: 5 })],
  ['nema17 plate 5 counterbore', () => mountModel(n17, { plate: 5, counterbore: true })],
  ['nema17 plate 2', () => mountModel(n17, { plate: 2 })],
  ['nema17 plate 2.6', () => mountModel(n17, { plate: 2.6 })],
  ['nema17 plate 6 M3x6', () => mountModel(n17, { plate: 6, screw: 'M3x6' })],
  ['nema17 plate 6 M3x8', () => mountModel(n17, { plate: 6, screw: 'M3x8' })],
  ['nema17 plate 6 M3x4', () => mountModel(n17, { plate: 6, screw: 'M3x4' })],
  ['nema17 plate 6 M3x6 counterbore', () => mountModel(n17, { plate: 6, screw: 'M3x6', counterbore: true })],
  ['nema17 plate 5 M3x12', () => mountModel(n17, { plate: 5, screw: 'M3x12' })],
  ['nema17 plate 5 M3x8 button', () => mountModel(n17, { plate: 5, screw: 'M3x8 button' })],
  ['nema17 plate 30', () => mountModel(n17, { plate: 30 })],
  ['nema17 plate 30 counterbore', () => mountModel(n17, { plate: 30, counterbore: true })],
  ['nema14 plate 4', () => mountModel(motorModel('nema14'), { plate: 4 })],
  ['nema14 plate 6 M3x6', () => mountModel(motorModel('nema14'), { plate: 6, screw: 'M3x6' })],
  ['28byj48 plate 6', () => mountModel(motorModel('28byj48'), { plate: 6 })],
  ['28byj48 plate 3', () => mountModel(motorModel('28byj48'), { plate: 3 })],
  ['n20 plate 3', () => mountModel(motorModel('n20'), { plate: 3 })],
  ['n20 plate 1', () => mountModel(motorModel('n20'), { plate: 1 })],
  ['n20 plate 6', () => mountModel(motorModel('n20'), { plate: 6 })],
  ['sg90 plate 3', () => mountModel(motorModel('sg90'), { plate: 3 })],
  ['mg90s plate 3', () => mountModel(motorModel('mg90s'), { plate: 3 })],
  ['bldc2204 plate 3', () => mountModel(motorModel('bldc2204'), { plate: 3 })],
  ['bldc2204 plate 2', () => mountModel(motorModel('bldc2204'), { plate: 2 })],
  ['bldc2204 plate 6', () => mountModel(motorModel('bldc2204'), { plate: 6 })],
  ['bldc2204 plate 6 outside', () => mountModel(motorModel('bldc2204'), { plate: 6, pose: 'outside' })],
];
