// Issue #483: each flexure kind used to need an entry in five to seven lists kept by hand across the package (its
// ports, its centre lines, the kinds that draw their own rounds, those with blocks of their own, those that move as a
// leaf), two of them the same list typed twice. A kind left off one silently got another kind's rounds, blocks and
// legs. Now one registry (kinds.mjs) holds every slot for every kind, every stage reads it, and a kind with no entry
// is refused by name.
import test from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { KINDS, SLOTS, kindOf } from '../kinds.mjs';
import { ports, models } from '../compose.mjs';
import { centrelines } from '../physics.mjs';
import { lamina } from '../lamina.mjs';

const { polygon } = jscad.primitives;
const rect = (x0, y0, x1, y1) =>
  polygon({
    points: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  });

// The catalogue: every kind a lamina mechanism or a report can name, as the package had them before the registry
const CATALOGUE = [
  'curve',
  'waveSpring',
  'pivotPair',
  'leaf',
  'fixedGuided',
  'parallelGuide',
  'compoundGuide',
  'foldedGuide',
  'serpentine',
  'notchHinge',
  'ellipticalHinge',
  'filletHinge',
  'hyperbolicHinge',
  'spiralSpring',
  'pinnedLeaf',
  'cartwheel',
  'livingHinge',
  'letJoint',
  'bistable',
  'constantForce',
  'contactLeaf',
  'parallelogram',
  'tweezers',
  'snapHook',
];
// The lists the registry replaced, as they were (plane.mjs's OWN_ROUNDS, lamina.mjs's OWN_BLOCKS, the same 15 kinds;
// plane.mjs's LEAFLIKE; physics.mjs's kinds with centre lines): the registry must give every kind what they gave it
const OLD_OWN = [
  'parallelGuide',
  'compoundGuide',
  'foldedGuide',
  'serpentine',
  'snapHook',
  'notchHinge',
  'ellipticalHinge',
  'filletHinge',
  'hyperbolicHinge',
  'spiralSpring',
  'pinnedLeaf',
  'livingHinge',
  'cartwheel',
  'letJoint',
  'bistable',
];
const OLD_LEAFLIKE = ['leaf', 'snapHook', 'contactLeaf'];
const OLD_LINES = [
  'leaf',
  'contactLeaf',
  'snapHook',
  'fixedGuided',
  'parallelGuide',
  'pivotPair',
  'waveSpring',
  'curve',
  'serpentine',
];

const TYPES = {
  shape: 'function',
  model: 'function',
  ports: 'function',
  centrelines: 'function or null',
  ownBlocks: 'boolean',
  ownRounds: 'boolean',
  leafLike: 'boolean',
};

test('every kind in the catalogue has an entry, and every entry has every slot filled', () => {
  assert.deepEqual(Object.keys(KINDS).sort(), [...CATALOGUE].sort(), 'the registry holds the catalogue, no more');
  assert.deepEqual([...SLOTS].sort(), Object.keys(TYPES).sort());
  for (const [kind, entry] of Object.entries(KINDS)) {
    assert.deepEqual(Object.keys(entry).sort(), [...SLOTS].sort(), `${kind}: its slots`);
    for (const slot of SLOTS) {
      const v = entry[slot];
      if (TYPES[slot] === 'function or null')
        assert.ok(v === null || typeof v === 'function', `${kind}.${slot}: a function, or null for none`);
      else assert.equal(typeof v, TYPES[slot], `${kind}.${slot}`);
    }
    // A kind with blocks of its own is rounded into them already
    if (entry.ownBlocks) assert.ok(entry.ownRounds, `${kind}: blocks of its own and so rounds of its own`);
  }
});

test('the registry gives each kind what the lists it replaced gave it', () => {
  for (const kind of CATALOGUE) {
    const k = KINDS[kind];
    assert.equal(k.ownBlocks, OLD_OWN.includes(kind), `${kind}: blocks of its own`);
    assert.equal(k.ownRounds, OLD_OWN.includes(kind) || kind === 'curve', `${kind}: rounds of its own`);
    assert.equal(k.leafLike, OLD_LEAFLIKE.includes(kind), `${kind}: moves as a leaf`);
    assert.equal(k.centrelines !== null, OLD_LINES.includes(kind), `${kind}: has centre lines`);
  }
  assert.deepEqual(Object.keys(models).sort(), [...CATALOGUE].sort(), "compose's models are the registry's");
  for (const kind of CATALOGUE) assert.equal(models[kind], KINDS[kind].model, kind);
});

test('centrelines() is null for a kind with none, and its lines for a kind with them', () => {
  assert.equal(centrelines('notchHinge', { radius: 3, neck: 0.84, width: 8 }), null);
  assert.equal(centrelines('compoundGuide', { length: 30, thickness: 1.26, width: 8, gap: 12 }), null);
  const g = centrelines('parallelGuide', { length: 30, thickness: 1, gap: 10, width: 8 });
  assert.deepEqual(
    g.map((c) => c.path),
    [
      [
        [0, 5.5],
        [30, 5.5],
      ],
      [
        [0, -5.5],
        [30, -5.5],
      ],
    ],
  );
});

test('a kind with no registry entry is refused, not given default ports, rounds, blocks or legs', async () => {
  const refused = (e) => e.code === 'flexure.kind' && /curvedLeaf/.test(e.message);
  assert.throws(() => kindOf('curvedLeaf'), refused);
  assert.throws(
    () => kindOf('toString'),
    (e) => e.code === 'flexure.kind',
    'not something every object has',
  );
  assert.throws(() => ports('curvedLeaf', { length: 30, thickness: 1, width: 8 }), refused);
  assert.throws(() => ports('spring', {}), /no ports for spring/);
  // centrelines() used to answer null for any name it didn't know, the same answer as a notch's: the mechanism was
  // left unsolved with no word of why
  assert.throws(() => centrelines('curvedLeaf', { length: 30, thickness: 1 }), refused);
  // curvedLeaf has a generator and a model in core.mjs, but no entry: a lamina refuses it by name
  await assert.rejects(
    lamina({
      height: 5,
      gap: 0.4,
      material: { E: 2000, strainLimit: 0.03, name: 'test' },
      ground: [rect(-10, -5, 0, 5)],
      bodies: { b: rect(30, -5, 40, 5) },
      joints: { j: { kind: 'curvedLeaf', params: { length: 30, thickness: 1, rise: 2 }, from: 'ground', to: 'b' } },
      states: { rest: {} },
    }),
    (e) => e.code === 'flexure.kind' && /no flexure "curvedLeaf": give one of .*leaf/.test(e.message),
  );
});

test('a joint drawn by its own shape, with no kind, is checked as one leg, not asked for a kind it has none of', async () => {
  // Before the registry, the free check asked centrelines() for its legs with no kind and no parameters, and stopped
  // with "Cannot read properties of null"
  const m = await lamina({
    height: 5,
    gap: 0.4,
    material: { E: 2000, strainLimit: 0.03, name: 'test' },
    ground: [rect(-10, -5, 0, 5)],
    bodies: { b: rect(30, -5, 40, 5) },
    joints: { j: { shape: rect(-1, -0.5, 31, 0.5), axis: [0, 1], from: 'ground', to: 'b' } },
    states: { rest: {} },
  });
  const free = m.findings.filter((x) => x.code === 'lamina.free');
  assert.deepEqual(
    free.map((x) => x.level),
    ['pass'],
    'it prints free',
  );
});
