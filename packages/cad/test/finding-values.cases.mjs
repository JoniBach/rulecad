// The values finding-values.test.mjs hands cad's named sentences (issue #479): the fasten check's words where no screw
// into a slot nut is sold (slotNoneSays), a planetary's (planetPhaseSays, planetaryRatioSays, secondRingSays) and a
// fit's (fitSays). finding-values.fixture.json holds the words each gave, recorded from the expressions they were cut
// out of, before they were.
const gap = (id, ok, g) => ({ id, ok, gap: g });
const deep = (id, ok, depth, volume, more = {}) => ({ id, ok, depth, volume, ...more });
const fit = (key, results, lo, hi, more = {}) => {
  const off = results.filter((r) => !r.ok),
    worst = off[0] ?? results[0];
  return { key, worst, results, off, lo, hi, allowed: false, doubted: false, where: {}, advice: '', ...more };
};

export const CASES = {
  // [joint, slot, the window of lengths]
  slotNone: [
    [
      { fx: { printed: false, thread: 'M5' }, form: 'cap', washer: null },
      { part: 'plate', seat: 1.8, lip: 1.8 },
      { lo: 9.234, hi: 9.611, need: 4, grip: 5.2, shorter: 8, longer: 10 },
    ],
    [
      { fx: { printed: false, thread: 'M5' }, form: 'button', washer: { diameter: 10 } },
      { part: 'bracket', seat: 3.25, lip: 1.8 },
      { lo: 12.5, hi: 12.9, need: 4, grip: 8.3, shorter: 12, longer: null },
    ],
    [
      { fx: { printed: false, thread: 'M4' }, form: 'cap', washer: null },
      { part: 'plate', seat: 1.8, lip: 1.8 },
      { lo: 5.1, hi: 5.6, need: 3.2, grip: 2, shorter: null, longer: 6 },
    ],
    [
      { fx: { printed: true, thread: 'M6' }, form: 'hex', washer: null },
      { part: 'foot', seat: 2.2, lip: 2.2 },
      { lo: 10.2, hi: 10.8, need: 5, grip: 4.12, shorter: 10, longer: 11 },
    ],
  ],
  // [planet, its place round the sun in radians, planets, sun's teeth, ring's teeth]
  phase: [
    ['p2', (2 * Math.PI) / 3, 3, 18, 54],
    ['planet-b', Math.PI / 2, 4, 20, 61],
    ['p3', (4 * Math.PI) / 3, 3, 17, 55],
  ],
  ratio: [
    { drive: 'sun', third: 'carrier', held: 'ring', k: 0.25, opposite: false },
    { drive: 'carrier', third: 'sun', held: 'ring', k: 4.000000001, opposite: false },
    { drive: 'sun', third: 'ring', held: 'carrier', k: -0.3333333333, opposite: true },
  ],
  second: [
    { drive: 'sun', k: 0.0123456789, opposite: true, efficiency: 0.8123 },
    { drive: 'carrier', k: -0.05, opposite: false, efficiency: 0.6 },
  ],
  fit: [
    fit('pin in hole', [gap('pin', true, 0.21)], 0.1, 0.3),
    fit('lid on box', [gap('lid#1', true, 0.2), gap('lid#2', false, 0.6)], 0.1, 0.3, {
      where: { near: 'hinge', distance: 4.25 },
    }),
    fit('arm apart', [gap('arm', false, Infinity)], -Infinity, 2),
    fit('arm anywhere', [gap('arm', true, Infinity)], -Infinity, Infinity),
    fit('peg press', [deep('peg', true, 0.08, 1.234, { rough: true })], -0.1, 0),
    fit('peg too deep', [deep('peg', false, 0.3, 5, { doubt: true })], -0.1, -0.05, {
      doubted: true,
      advice: 'To measure exactly, install Manifold',
    }),
    fit('clip overlap', [deep('clip', false, 0.5, 2)], 0, 1),
    fit('shaft through', [deep('shaft', true, 2, 30)], -Infinity, Infinity, { allowed: true }),
    fit('press range', [deep('a', false, 0.02, 0.1)], -0.2, -0.05),
    fit('press min', [deep('b', false, 0.4, 3), deep('c', false, 0.3, 2)], -0.2, 0.3),
  ],
};
