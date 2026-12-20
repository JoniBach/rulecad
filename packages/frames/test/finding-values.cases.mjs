// The cases finding-values.test.mjs runs (issue #479): railModel's findings of a rail cut to length (guide.holes,
// guide.end, guide.travel) and guideFit's on the kit's beams (guide.fit), the slot nuts and printed carriers its screws
// go into among them. finding-values.fixture.json holds each case's findings, { level, code, values, text }, as they
// were before those checks were cut into numbers, a verdict and a sentence.
import { railModel, guideFit } from '../frames.mjs';

const rail = (set, o) => railModel(set, o);

/** @type {[string, () => { findings: object[] }][]} each case's name and the call */
export const CASES = [
  ['mgn12 300', () => rail('rail-mgn12', { length: 300 })],
  ['mgn12 305', () => rail('rail-mgn12', { length: 305 })],
  ['mgn12 300 two carriages', () => rail('rail-mgn12', { length: 300, carriages: 2 })],
  ['mgn12 300 MGN12H', () => rail('rail-mgn12', { length: 300, variant: 'MGN12H' })],
  ['mgn12 350 MGN12C', () => rail('rail-mgn12', { length: 350, variant: 'MGN12C' })],
  ['mgn9 340 MGN9C', () => rail('rail-mgn9', { length: 340, variant: 'MGN9C' })],
  ['mgn7 200', () => rail('rail-mgn7', { length: 200 })],
  ['mgn15 200', () => rail('rail-mgn15', { length: 200 })],
  ['fit mgn12 2020 top', () => guideFit(rail('rail-mgn12', { length: 300 }), '2020-misumi-hfs5', { face: 'top' })],
  [
    'fit mgn12 2020 from 20 on 400',
    () => guideFit(rail('rail-mgn12', { length: 300 }), '2020-misumi-hfs5', { face: 'top', from: 20, beam: 400 }),
  ],
  [
    'fit mgn12 2020 past its end',
    () => guideFit(rail('rail-mgn12', { length: 300 }), '2020-misumi-hfs5', { from: 200, beam: 400 }),
  ],
  ['fit mgn7 2020', () => guideFit(rail('rail-mgn7', { length: 200 }), '2020-misumi-hfs5')],
  [
    'fit mgn7 2020 printed',
    () => guideFit(rail('rail-mgn7', { length: 200 }), '2020-misumi-hfs5', { from: 100, beam: 400, nut: 'printed' }),
  ],
  ['fit mgn12 1515 printed', () => guideFit(rail('rail-mgn12', { length: 200 }), '1515-openbeam', { nut: 'printed' })],
  ['fit mgn12 1515', () => guideFit(rail('rail-mgn12', { length: 200 }), '1515-openbeam')],
  ['fit mgn15 4040', () => guideFit(rail('rail-mgn15', { length: 200 }), '4040-misumi-hfs8')],
  [
    'fit mgn15 4040 printed',
    () => guideFit(rail('rail-mgn15', { length: 200 }), '4040-misumi-hfs8', { nut: 'printed' }),
  ],
  ['fit mgn15 2020', () => guideFit(rail('rail-mgn15', { length: 200 }), '2020-misumi-hfs5')],
  ['fit mgn9 2020', () => guideFit(rail('rail-mgn9', { length: 200 }), '2020-misumi-hfs5')],
  [
    'fit mgn12 2020 drop-in',
    () => guideFit(rail('rail-mgn12', { length: 200 }), '2020-misumi-hfs5', { nut: 'drop-in' }),
  ],
  ['fit mgn12 2020 hammer', () => guideFit(rail('rail-mgn12', { length: 200 }), '2020-misumi-hfs5', { nut: 'hammer' })],
  ['fit mgn12 1515 hammer', () => guideFit(rail('rail-mgn12', { length: 200 }), '1515-openbeam', { nut: 'hammer' })],
  ['fit mgn7 1515', () => guideFit(rail('rail-mgn7', { length: 200 }), '1515-openbeam')],
  ['fit mgn15 1515', () => guideFit(rail('rail-mgn15', { length: 200 }), '1515-openbeam')],
];
