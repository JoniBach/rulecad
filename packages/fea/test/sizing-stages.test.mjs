// Frame sizing cut into stages (issue #477; the review's findings cq-numerical-4 and fea-9). sizing() was one long
// function; it is now a pipeline of named stages in sizing.mjs. Cutting it up must not change a single answer, and the
// one place it could is where the search meets a tie (two designs of one mass, two groups that help as much): so
// every sizing() call in frame-cases.mjs, and a set of ties, were run on the code before the cut and their results
// kept in sizing-stages.json. Each is run again here and must match: the choices, the total, how many designs were
// tried, what governs each group, and every check.
//
// To write the fixture again (only ever from code known to give the right answers):
//   RULECAD_SIZING_RECORD=1 node --test packages/fea/test/sizing-stages.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sizing, frame, subdivide } from '@rulecad/fea/frame';
import { readSizing, sizingDesigns, searchEvery, searchSteps, explainSizing, worstOf } from '../sizing.mjs';

const FIXTURE = new URL('./sizing-stages.json', import.meta.url);

// ---- the cases: frame-cases.mjs's sizing calls, as written there, then ties ----

const alu = { E: 70000, nu: 0.33, density: 2.7 };
const strong = { ...alu, strength: 205 };
const square = (b) => ({
  name: `bar ${b}`,
  section: { A: b * b, Iy: b ** 4 / 12, Iz: b ** 4 / 12, J: 0.141 * b ** 4, cy: b / 2, cz: b / 2 },
  material: strong,
});
// the 1000 mm beam on two supports, 1000 N at its middle, in two elements of one member
const beam = (of = 'beam', ids = ['l', 'r']) => ({
  nodes: { a: [0, 0, 0], m: [500, 0, 0], b: [1000, 0, 0] },
  elements: [
    { id: ids[0], ...(of ? { of } : {}), a: 'a', b: 'm', section: square(20).section, material: strong },
    { id: ids[1], ...(of ? { of } : {}), a: 'm', b: 'b', section: square(20).section, material: strong },
  ],
  supports: { a: { x: true, y: true, z: true, rx: true }, b: { y: true, z: true } },
  loads: [{ node: 'm', force: [0, 0, -1000] }],
});
// a table: legs 700 mm on pinned feet, a top ring of rails 600 by 400, 20 kg at each long rail's middle
const table = () => {
  const s0 = square(20).section,
    W = 600,
    D = 400,
    H = 700;
  const el = (id, of, a, b) => ({ id, of, a, b, section: s0, material: strong });
  return {
    nodes: {
      f1: [0, 0, 0],
      f2: [W, 0, 0],
      f3: [0, D, 0],
      f4: [W, D, 0],
      t1: [0, 0, H],
      t2: [W, 0, H],
      t3: [0, D, H],
      t4: [W, D, H],
      m1: [W / 2, 0, H],
      m2: [W / 2, D, H],
    },
    elements: [
      el('z1', 'z1', 'f1', 't1'),
      el('z2', 'z2', 'f2', 't2'),
      el('z3', 'z3', 'f3', 't3'),
      el('z4', 'z4', 'f4', 't4'),
      el('x1a', 'x1', 't1', 'm1'),
      el('x1b', 'x1', 'm1', 't2'),
      el('x2a', 'x2', 't3', 'm2'),
      el('x2b', 'x2', 'm2', 't4'),
      el('y1', 'y1', 't1', 't3'),
      el('y2', 'y2', 't2', 't4'),
    ],
    supports: { f1: 'pinned', f2: 'pinned', f3: 'pinned', f4: 'pinned' },
    gravity: [0, 0, -9.81],
    loads: [
      { node: 'm1', force: [0, 0, -196.2] },
      { node: 'm2', force: [0, 0, -196.2] },
    ],
  };
};
const tableOptions = (search, Hz = 2) => ({
  groups: { legs: ['z1', 'z2', 'z3', 'z4'], long: ['x1', 'x2'], short: ['y1', 'y2'] },
  choices: [10, 12, 15, 20, 25, 30, 35, 40].map(square),
  search,
  limits: {
    deflection: [
      { node: 'm1', limit: 600 / 360 },
      { node: 'm2', limit: 600 / 360 },
    ],
    stress: { margin: 2 },
    buckling: { factor: 2, euler: 1 },
    frequency: { Hz },
  },
  cases: [{ label: 'two 20 kg', inertia: { m1: 20, m2: 20 } }],
});
const plate = {
  name: 'plate 60 x 10',
  section: { A: 600, Iy: (60 * 10 ** 3) / 12, Iz: (10 * 60 ** 3) / 12, J: 0.291 * 60 * 10 ** 3, cy: 30, cz: 5 },
  material: strong,
};
const cantilever = (more = {}) => ({
  nodes: { a: [0, 0, 0], b: [500, 0, 0] },
  elements: [{ id: 'arm', a: 'a', b: 'b', section: square(20).section, material: strong }],
  supports: { a: 'fixed' },
  ...more,
});
// n beams side by side, each 1000 mm on two supports with its own load at its middle, one group each (g0, g1, ...)
const twins = (loads) => {
  const nodes = {},
    elements = [],
    supports = {};
  loads.forEach((P, k) => {
    Object.assign(nodes, { [`a${k}`]: [0, 100 * k, 0], [`m${k}`]: [500, 100 * k, 0], [`b${k}`]: [1000, 100 * k, 0] });
    for (const [a, b] of [
      [`a${k}`, `m${k}`],
      [`m${k}`, `b${k}`],
    ])
      elements.push({ id: `e${elements.length}`, of: `g${k}`, a, b, section: square(20).section, material: strong });
    Object.assign(supports, { [`a${k}`]: { x: true, y: true, z: true, rx: true }, [`b${k}`]: { y: true, z: true } });
  });
  return { nodes, elements, supports, loads: loads.map((P, k) => ({ node: `m${k}`, force: [0, 0, -P] })) };
};
const twinGroups = (n) => Object.fromEntries(Array.from({ length: n }, (_, k) => [`g${k}`, [`g${k}`]]));
const twinSags = (n, limit) => Array.from({ length: n }, (_, k) => ({ node: `m${k}`, limit }));
const flat = {
  name: 'flat',
  section: { A: 800, Iy: (40 * 20 ** 3) / 12, Iz: (20 * 40 ** 3) / 12, J: 0.229 * 40 * 20 ** 3, cy: 20, cz: 10 },
  material: strong,
};
const post = () => ({
  nodes: { f: [0, 0, 0], t: [0, 0, 500] },
  elements: [{ id: 'post', a: 'f', b: 't', section: square(20).section, material: strong }],
  supports: { f: 'fixed' },
  gravity: [-9.80665, 0, 0],
});
const postCases = [
  { label: 'weight' },
  { label: 'push', loads: [{ node: 't', force: [100, 0, 0] }], gravity: [0, 0, 0], limits: ['deflection'] },
];
const splice = (d) =>
  d.left === d.right ? [] : [{ where: 'the splice at m', why: `${d.left} on one side and ${d.right} on the other` }];
const tooSmall = (d) =>
  [d.left, d.right]
    .filter((c) => c === 'bar 20')
    .map((c) => ({ where: 'the splice at m', why: `${c} is too small for its plate` }));
const column = () => ({
  nodes: { a: [0, 0, 0], b: [0, 0, 1000] },
  elements: [{ id: 'c', a: 'a', b: 'b', section: square(20).section, material: strong }],
  supports: { a: 'fixed', b: { x: 0, y: 0 } },
  gravity: [0, 0, 0],
});
const columnCases = {
  push: { label: 'push', loads: [{ node: 'b', force: [0, 0, -2000] }] },
  side: { label: 'side', loads: [{ node: 'b', force: [0, 0, 0] }], limits: ['deflection'] },
};
const ch = (name, I, mass) => ({ name, section: { A: 100, Iy: I, Iz: I, J: I }, material: alu, mass });
const arm = () => ({
  nodes: { a: [0, 0, 0], b: [500, 0, 0] },
  elements: [{ id: 'arm', a: 'a', b: 'b', section: ch('x', 1000).section, material: alu }],
  supports: { a: 'fixed' },
  loads: [{ node: 'b', force: [0, 0, -100] }],
});
// an arm held at its root by a join whose spring grows as the cube of the bar's size (sizing-ends.test.mjs)
const springOf = (b) => 1.5e6 * (b / 20) ** 3,
  spring = (k) => ({ rx: k, ry: k, rz: k });
const sprung = {
  nodes: { a: [0, 0, 0], b: [300, 0, 0] },
  elements: [
    { id: 'arm', a: 'a', b: 'b', section: square(20).section, material: alu, ends: { a: spring(springOf(20)) } },
  ],
  supports: { a: 'fixed' },
};
// an L: the arm is sized; the post (no strength) and a strut (no strength, no section modulus) are outside every group
const ell = () => ({
  nodes: { a: [0, 0, 0], b: [0, 0, 500], c: [300, 0, 500], d: [0, 200, 500] },
  elements: [
    { id: 'post', a: 'a', b: 'b', section: square(20).section, material: alu },
    { id: 'arm', a: 'b', b: 'c', section: square(20).section, material: strong },
    { id: 'strut', a: 'b', b: 'd', section: { A: 100, Iy: 833, Iz: 833, J: 1400 }, material: alu },
  ],
  supports: { a: 'fixed' },
  loads: [{ node: 'c', force: [0, 0, -100] }],
});

const beamOptions = (limit, margin = 2) => ({
  groups: { beam: ['beam'] },
  choices: [40, 20, 50, 30].map(square),
  limits: { deflection: [{ node: 'm', limit }], stress: { margin } },
});
const refusals = {
  'unknown option': { shape: 1 },
  'no groups': { groups: {} },
  'a member in no element': { groups: { arm: ['leg'] } },
  'a member in two groups': { groups: { arm: ['arm'], also: ['arm'] } },
  'no choices': { choices: [] },
  'a section with Iy 0': { choices: [{ name: 'x', section: { A: 1, Iy: 0, Iz: 1, J: 1 } }] },
  'a choice listed twice': { choices: [square(20), square(20)] },
  'no limits': { limits: {} },
  'an unknown limit': { limits: { sag: 1 } },
  'a deflection limit at no node': { limits: { deflection: [{ node: 'q', limit: 1 }] } },
  'a deflection limit of 0': { limits: { deflection: [{ node: 'b', limit: 0 }] } },
  'a frequency floor below 0': { limits: { frequency: { Hz: -1 } } },
  'by cost with no costs': { by: 'cost' },
  'only names no choice': { only: { arm: ['bar 99'] } },
  'an unknown search': { search: 'all' },
};
const refusalOptions = { groups: { arm: ['arm'] }, choices: [square(20)], limits: { stress: { margin: 2 } } };
const postRefusals = {
  "a case's gravity a word": { cases: [{ label: 'x', gravity: 'down' }] },
  "a case's unknown limit": { cases: [{ label: 'x', limits: ['sag'] }] },
  'a deflection limit in no case': { limits: { deflection: [{ node: 't', limit: 1, cases: ['y'] }] } },
};

// a call of sizing(), kept to be made (and read by the stages one by one, below)
const size = (model, o) => ({ model, o });
/** Every case: a name, and the call of sizing() it makes (which may be refused). */
const CASES = {
  // frame-cases.mjs, test 1: the beam
  'beam: 2 mm sag, margin 2': () => size(beam(), beamOptions(2)),
  'beam: 5 mm sag, margin 2': () => size(beam(), beamOptions(5)),
  'beam: 5 mm sag, margin 4': () => size(beam(), beamOptions(5, 4)),
  'beam: nothing meets 2 mm': () =>
    size(beam(), {
      groups: { beam: ['beam'] },
      choices: [20, 30].map(square),
      limits: { deflection: [{ node: 'm', limit: 2 }] },
    }),
  "beam: a member's sag along it": () =>
    size(beam(), {
      groups: { beam: ['beam'] },
      choices: [40, 20, 50, 30].map(square),
      limits: { deflection: [{ member: 'beam', limit: 2 }] },
    }),
  // test 2: the table
  'table: every': () => size(table(), tableOptions('every')),
  'table: steps': () => size(table(), tableOptions('steps')),
  'table: every, 1 Hz': () => size(table(), tableOptions('every', 1)),
  // test 3: the plate, heavier and weaker
  ...Object.fromEntries(
    ['steps', 'every'].map((search) => [
      `plate: ${search}`,
      () =>
        size(beam('beam', ['beam1', 'beam2']), {
          groups: { beam: ['beam'] },
          choices: [square(20), plate, square(30)],
          search,
          limits: { deflection: [{ node: 'm', limit: 5 }] },
        }),
    ]),
  ),
  // test 4: a frequency floor, and stress in every model given
  'cantilever: 30 Hz': () =>
    size(cantilever(), {
      groups: { arm: ['arm'] },
      choices: [20, 30, 40].map(square),
      limits: { frequency: { Hz: 30 } },
      cases: [{ inertia: { b: 2 } }],
    }),
  'cantilever: stress, one model': () =>
    size(cantilever({ loads: [{ node: 'b', force: [0, 0, -200] }] }), {
      groups: { arm: ['arm'] },
      choices: [20, 30, 40].map(square),
      limits: { stress: { margin: 2 } },
    }),
  'cantilever: stress, two models': () =>
    size(
      [
        cantilever({ loads: [{ node: 'b', force: [0, 0, -200] }] }),
        cantilever({ loads: [{ node: 'b', force: [0, 0, -400] }] }),
      ],
      { groups: { arm: ['arm'] }, choices: [20, 30, 40].map(square), limits: { stress: { margin: 2 } } },
    ),
  // test 5: ties, a lone group's margin, the nearest design
  'twins: steps, tied for the worst': () =>
    size(twins([1000, 1000]), {
      groups: twinGroups(2),
      choices: [20, 25, 30, 35].map(square),
      search: 'steps',
      limits: { deflection: twinSags(2, 5) },
    }),
  "one twin: a lightest group's margin": () =>
    size(twins([500]), {
      groups: twinGroups(1),
      choices: [20, 25].map(square),
      limits: { deflection: twinSags(1, 12), stress: { margin: 1 } },
    }),
  'arm: nothing fits, the nearest by every limit': () =>
    size(arm(), {
      groups: { arm: ['arm'] },
      choices: [ch('light', 39683, 0.5), ch('heavy', 54113, 40)],
      search: 'every',
      limits: { deflection: [{ node: 'b', limit: 1 }], frequency: { Hz: 70 } },
    }),
  // test 6: refusals, by cost, a section turned
  ...Object.fromEntries(
    Object.entries(refusals).map(([name, change]) => [
      `refused: ${name}`,
      () => size(cantilever({ loads: [{ node: 'b', force: [0, 0, -10] }] }), { ...refusalOptions, ...change }),
    ]),
  ),
  'cantilever: by cost': () =>
    size(cantilever({ loads: [{ node: 'b', force: [0, 0, -10] }] }), {
      ...refusalOptions,
      by: 'cost',
      choices: [
        { ...square(20), cost: 9 },
        { ...square(30), cost: 4 },
      ],
    }),
  'cantilever: on edge': () =>
    size(cantilever({ loads: [{ node: 'b', force: [0, 0, -10] }] }), {
      groups: { arm: ['arm'] },
      choices: [flat, { ...flat, name: 'on edge', roll: 90 }],
      limits: { deflection: [{ node: 'b', limit: 0.05 }] },
    }),
  // test 7: fits, a case's own gravity and limits
  ...Object.fromEntries(
    ['every', 'steps'].map((search) => [
      `splice: ${search}`,
      () =>
        size(beam(null), {
          groups: { left: ['l'], right: ['r'] },
          choices: [20, 30, 40, 50].map(square),
          fits: splice,
          limits: { deflection: [{ node: 'm', limit: 2 }] },
          search,
        }),
    ]),
  ),
  'splice: steps from a start that does not fit': () =>
    size(beam(null), {
      groups: { left: ['l'], right: ['r'] },
      choices: [20, 30, 40, 50].map(square),
      fits: (d) => [...tooSmall(d), ...splice(d)],
      limits: { deflection: [{ node: 'm', limit: 5 }] },
      search: 'steps',
    }),
  'refused: nothing goes together': () =>
    size(beam(null), {
      groups: { left: ['l'], right: ['r'] },
      choices: [20, 30].map(square),
      fits: () => [{ where: 'm', why: 'nothing goes' }],
      limits: { deflection: [{ node: 'm', limit: 2 }] },
    }),
  'refused: fits returns a word': () =>
    size(beam(null), {
      groups: { left: ['l'], right: ['r'] },
      choices: [20].map(square),
      fits: () => 'yes',
      limits: { deflection: [{ node: 'm', limit: 2 }] },
    }),
  'refused: fits a number': () =>
    size(beam(null), {
      groups: { left: ['l'], right: ['r'] },
      choices: [20].map(square),
      fits: 1,
      limits: { deflection: [{ node: 'm', limit: 2 }] },
    }),
  'post: a sway held in its own case': () =>
    size(post(), {
      groups: { post: ['post'] },
      choices: [20, 30, 40, 50].map(square),
      cases: postCases,
      limits: { deflection: [{ node: 't', limit: 1, along: [1, 0, 0], cases: ['push'] }], stress: { margin: 100 } },
    }),
  'post: stress held in every case': () =>
    size(post(), {
      groups: { post: ['post'] },
      choices: [20, 30, 40, 50].map(square),
      cases: postCases.map(({ limits, ...c }) => c),
      limits: { deflection: [{ node: 't', limit: 1, along: [1, 0, 0], cases: ['push'] }], stress: { margin: 100 } },
    }),
  ...Object.fromEntries(
    Object.entries(postRefusals).map(([name, change]) => [
      `refused: ${name}`,
      () =>
        size(post(), {
          groups: { post: ['post'] },
          choices: [square(20)],
          limits: { deflection: [{ node: 't', limit: 1 }] },
          ...change,
        }),
    ]),
  ),
  // test 8: Euler, the cases either way round
  ...Object.fromEntries(
    [
      ['push', 'side'],
      ['side', 'push'],
    ].map((order) => [
      `column: Euler, ${order.join(' then ')}`,
      () =>
        size(column(), {
          groups: { c: ['c'] },
          choices: [square(20)],
          cases: order.map((k) => columnCases[k]),
          limits: { buckling: { factor: 2, euler: 1 } },
        }),
    ]),
  ),

  // ---- ties: where the order of the search decides ----
  // two choices the same in all but name: the first listed is taken, by either search
  ...Object.fromEntries(
    ['every', 'steps'].map((search) => [
      `tie: twin choices, ${search}`,
      () =>
        size(beam(), {
          groups: { beam: ['beam'] },
          choices: [square(20), { ...square(30), name: 'thirty a' }, { ...square(30), name: 'thirty b' }, square(40)],
          search,
          limits: { deflection: [{ node: 'm', limit: 5 }] },
        }),
    ]),
  ),
  // two groups the same, one load each: designs of one mass (bar 30 and bar 25, bar 25 and bar 30) side by side
  ...Object.fromEntries(
    ['every', 'steps'].map((search) => [
      `tie: twin beams, ${search}`,
      () =>
        size(twins([1000, 1000]), {
          groups: twinGroups(2),
          choices: [20, 25, 30, 35].map(square),
          search,
          limits: { deflection: twinSags(2, 5) },
        }),
    ]),
  ),
  // three groups tied for the worst, by steps: which group steps first
  'tie: three twin beams, steps': () =>
    size(twins([1000, 1000, 1000]), {
      groups: twinGroups(3),
      choices: [20, 25, 30, 35, 40].map(square),
      search: 'steps',
      limits: { deflection: twinSags(3, 5) },
    }),
  // the same, by every design (125 of them)
  'tie: three twin beams, every': () =>
    size(twins([1000, 1000, 1000]), {
      groups: twinGroups(3),
      choices: [20, 25, 30, 35, 40].map(square),
      search: 'every',
      limits: { deflection: twinSags(3, 5) },
    }),
  // unequal loads, so steps go up past the lightest and come down again: the groups of one weight in the way down
  'tie: three beams, unequal, steps': () =>
    size(twins([1000, 600, 1000]), {
      groups: twinGroups(3),
      choices: [10, 20, 25, 30, 35, 40, 50].map(square),
      search: 'steps',
      limits: { deflection: twinSags(3, 4) },
    }),
  // a beam cut at m into two halves of different lengths, each its own group, by steps: on the way down the heavier
  // half is tried first, and which comes down first decides how many designs are solved (tried)
  ...Object.fromEntries(
    [
      [400, 1],
      [600, 3],
    ].map(([x, limit]) => [
      `tie: unequal halves, ${x} mm, steps`,
      () =>
        size(
          { ...beam(null), nodes: { a: [0, 0, 0], m: [x, 0, 0], b: [1000, 0, 0] } },
          {
            groups: { left: ['l'], right: ['r'] },
            choices: [20, 25, 30, 35, 40, 45, 50, 60].map(square),
            search: 'steps',
            limits: { deflection: [{ node: 'm', limit }] },
          },
        ),
    ]),
  ),
  // a section and the same turned a quarter, one weight: the tip sags 0.223 mm flat and 0.056 mm on edge, so at
  // 0.06 mm only on edge passes, and at 0.3 mm both do (the first listed is taken)
  ...Object.fromEntries(
    ['every', 'steps'].flatMap((search) =>
      [0.06, 0.3].map((limit) => [
        `tie: flat and on edge, ${limit} mm, ${search}`,
        () =>
          size(cantilever({ loads: [{ node: 'b', force: [0, 0, -10] }] }), {
            groups: { arm: ['arm'] },
            choices: [square(20), flat, { ...flat, name: 'on edge', roll: 90 }, square(40)],
            search,
            limits: { deflection: [{ node: 'b', limit }] },
          }),
      ]),
    ),
  ),
  // by cost, two choices of one cost and different masses
  'tie: one cost, two masses': () =>
    size(beam(), {
      groups: { beam: ['beam'] },
      by: 'cost',
      choices: [
        { ...square(30), cost: 5 },
        { ...square(40), cost: 5 },
        { ...square(50), cost: 9 },
      ],
      limits: { deflection: [{ node: 'm', limit: 2 }] },
    }),
  // nothing fits, and two designs come equally near: the first is kept
  ...Object.fromEntries(
    ['every', 'steps'].map((search) => [
      `tie: equally near, ${search}`,
      () =>
        size(beam(), {
          groups: { beam: ['beam'] },
          choices: [square(20), { ...square(30), name: 'thirty a' }, { ...square(30), name: 'thirty b' }],
          search,
          limits: { deflection: [{ node: 'm', limit: 1 }] },
        }),
    ]),
  ),

  // ---- the other ways in: each design's own ends, a member held, members left unchecked ----
  'ends: each design on its own spring': () =>
    size(sprung, {
      groups: { g: ['arm'] },
      choices: [10, 20, 30].map((b) => ({ ...square(b), material: { ...alu, strength: 200 } })),
      cases: [{ label: 'tip', loads: [{ node: 'b', force: [0, 0, -2] }] }],
      ends: (d) => ({ arm: { a: spring(springOf(Number(d.g.replace('bar ', '')))) } }),
      limits: { deflection: [{ node: 'b', limit: 0.5, along: [0, 0, -1] }], stress: { margin: 2 } },
    }),
  'held: a stub on a rail': () =>
    size(
      {
        ...beam('rail', ['r1', 'r2']),
        nodes: { ...beam().nodes, s: [500, 0, -60] },
        elements: [
          ...beam('rail', ['r1', 'r2']).elements,
          { id: 'stub', a: 'm', b: 's', section: square(20).section, material: strong },
        ],
      },
      {
        groups: { rail: ['rail'], stub: ['stub'] },
        choices: [10, 20, 30, 40].map(square),
        limits: {
          deflection: [
            { member: 'stub', limit: 0.01, along: [0, 0, -1], held: [0] },
            { node: 'm', limit: 3 },
          ],
        },
      },
    ),
  'unchecked: members outside every group': () =>
    size(ell(), { groups: { arm: ['arm'] }, choices: [10, 20, 30].map(square), limits: { stress: { margin: 2 } } }),
  'only: each group its own list': () =>
    size(table(), {
      ...tableOptions('steps'),
      only: { legs: ['bar 20', 'bar 25', 'bar 30'], short: ['bar 10', 'bar 40'] },
    }),
};

// ---- what is kept of a result ----

const check = (c) => c && { ...c };
const summary = (call) => {
  let r;
  try {
    const { model, o } = call();
    r = sizing(model, o);
  } catch (e) {
    if (!String(e.code).startsWith('fea.')) throw e; // (a fault in this file, not a refusal)
    return { refused: e.code, message: e.message };
  }
  return {
    ok: r.ok,
    by: r.by,
    search: r.search,
    tried: r.tried,
    total: r.total,
    groups: r.groups.map((g) => ({ ...g, governs: check(g.governs) })),
    checks: r.checks.map(check),
    unchecked: r.unchecked,
    worst: check(r.worst),
    sections: r.model.elements.map((e) => [e.id, e.section, e.roll ?? null, e.ends ?? null]),
  };
};

// numbers within a billionth of each other, everything else the same
const same = (got, want, path) => {
  if (typeof want === 'number' && typeof got === 'number') {
    const tol = 1e-9 * Math.max(1, Math.abs(want));
    assert.ok(Math.abs(got - want) <= tol || got === want, `${path}: ${got}, before the cut ${want}`);
    return;
  }
  if (want === null || typeof want !== 'object') return assert.equal(got, want, path);
  assert.equal(typeof got, 'object', `${path}: ${JSON.stringify(got)}, before the cut ${JSON.stringify(want)}`);
  assert.ok(got !== null, `${path} is null, before the cut ${JSON.stringify(want)}`);
  assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), `${path}: its keys`);
  for (const k of Object.keys(want)) same(got[k], want[k], `${path}.${k}`);
};

if (process.env.RULECAD_SIZING_RECORD) {
  const out = Object.fromEntries(Object.entries(CASES).map(([name, run]) => [name, summary(run)]));
  // (through JSON and back, as the test reads it: an Infinity or a NaN would not survive, and is refused here)
  const text = JSON.stringify(out, null, 1);
  assert.deepEqual(JSON.parse(text), out, 'the results go into JSON unchanged');
  fs.writeFileSync(FIXTURE, text + '\n');
}
const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

test('the fixture holds every case, and only these', () => {
  assert.deepEqual(Object.keys(fixture).sort(), Object.keys(CASES).sort());
});
for (const [name, run] of Object.entries(CASES))
  test(`sizing as before the cut: ${name}`, () => same(summary(run), fixture[name], name));

// ---- each stage on its own ----

// a case's request, read, by its name above
const OPTIONS = Object.fromEntries(
  Object.entries(CASES).map(([name, call]) => [
    name,
    () => {
      const { model, o } = call();
      return readSizing(model, o);
    },
  ]),
);
const beamRequest = (more = {}) => readSizing(beam(), { ...beamOptions(2), ...more });
// the solver, counting its solves
const counting = () => {
  const n = { frame: 0 };
  return {
    n,
    solver: {
      frame: (m) => {
        n.frame++;
        return frame(m);
      },
      subdivide,
    },
  };
};
// every design of a request, in the order the walk makes them (the first group's choices slowest)
const allDesigns = (req) => req.groups.reduce((all, g) => all.flatMap((p) => g.list.map((_, i) => [...p, i])), [[]]);

test("reading: each group's choices lightest first, the search by how many designs there are, nothing solved", () => {
  const req = beamRequest();
  assert.deepEqual(
    req.groups[0].list.map((c) => c.name),
    ['bar 20', 'bar 30', 'bar 40', 'bar 50'],
  );
  assert.equal(req.groups[0].length, 1000);
  // 1000 mm of bar 40 at 2.7 g/cm³: 1600 mm² x 1000 mm x 2.7e-6 kg/mm³
  assert.ok(Math.abs(req.groups[0].price(req.groups[0].list[2]) - 4.32) < 1e-12);
  assert.equal(req.search, 'every');
  assert.equal(beamRequest({ every: 3 }).search, 'steps');
  assert.deepEqual(
    req.cases.map((c) => c.label),
    ['as given'],
  );
  // a member's deflection limit read: where it starts, which way it runs, and the stretch held
  const [d] = readSizing(beam(), {
    ...beamOptions(2),
    limits: { deflection: [{ member: 'beam', limit: 2 }] },
  }).deflection;
  assert.deepEqual([d.start, d.dir, d.from, d.to], [[0, 0, 0], [1, 0, 0], 0, 1000]);
  // what is wrong is refused by reading alone
  assert.throws(
    () => readSizing(beam(), { ...beamOptions(2), only: { beam: ['bar 99'] } }),
    (e) => e.code === 'fea.frame.input',
  );
});

test('evaluating: each design is solved once; a quick look stops at the first stage that breaks a limit, and its worst is never more than the whole', () => {
  const req = readSizing(table(), tableOptions('every')),
    { n, solver } = counting(),
    d = sizingDesigns(req, solver);
  const light = [0, 0, 0],
    heavy = [4, 4, 4];
  const quick = d.evaluate(light, true);
  assert.equal(quick.complete, false, 'bar 10 throughout breaks a limit in statics');
  assert.equal(n.frame, 1, 'statics alone solved');
  const whole = d.evaluate(light);
  assert.ok(whole.complete && !whole.ok && worstOf(quick.checks).ratio <= worstOf(whole.checks).ratio);
  assert.equal(d.tried(), 2, 'the quick look and the whole design');
  const solves = n.frame;
  d.evaluate(light);
  d.evaluate(light, true);
  assert.deepEqual([d.tried(), n.frame], [2, solves], 'each asked again from the store');
  assert.ok(d.evaluate(heavy).ok, 'bar 25 throughout meets every limit');
  assert.ok(d.measure(heavy) > d.measure(light));
});

// What searchEvery skips, against every design solved whole: the lightest that meets the limits is the one taken
// (the first of equal mass, in the walk's order), a design a quick look cut short never passes, and where none
// passes the nearest is taken.
for (const name of [
  'beam: 2 mm sag, margin 2',
  'plate: every',
  'tie: twin choices, every',
  'tie: twin beams, every',
  'tie: three twin beams, every',
  'tie: flat and on edge, 0.3 mm, every',
  'tie: equally near, every',
  'held: a stub on a rail',
  'arm: nothing fits, the nearest by every limit',
  'post: stress held in every case',
])
  test(`searching every design: what it skips is never lighter and passing (${name})`, () => {
    const req = OPTIONS[name]();
    assert.equal(req.search, 'every');
    const found = searchEvery(req, sizingDesigns(req, { frame, subdivide }));
    const look = sizingDesigns(req, { frame, subdivide }),
      all = allDesigns(req).filter((p) => look.fitting(p));
    const whole = new Map(all.map((p) => [p.join(','), look.evaluate(p)]));
    for (const p of all) {
      const quick = sizingDesigns(req, { frame, subdivide }).evaluate(p, true),
        w = whole.get(p.join(','));
      if (!quick.ok) assert.equal(w.ok, false, `${p}: cut short, and it passes whole`);
      assert.ok((worstOf(quick.checks)?.ratio ?? 0) <= (worstOf(w.checks)?.ratio ?? 0) + 1e-15, `${p}: quick worst`);
    }
    const mass = look.measure(found.pick);
    if (found.ok) {
      assert.ok(whole.get(found.pick.join(',')).ok);
      // none lighter passes; of those as light, none listed before it passes
      const before = all.slice(
        0,
        all.findIndex((p) => p.join(',') === found.pick.join(',')),
      );
      for (const p of all)
        if (look.measure(p) < mass || (look.measure(p) === mass && before.includes(p)))
          assert.equal(whole.get(p.join(',')).ok, false, `${p} is no heavier and passes`);
    } else {
      assert.ok(all.every((p) => !whole.get(p.join(',')).ok));
      const nearest = Math.min(...all.map((p) => worstOf(whole.get(p.join(',')).checks).ratio));
      assert.equal(worstOf(whole.get(found.pick.join(',')).checks).ratio, nearest);
    }
  });

test('searching by steps: the design meets the limits, no one group can come down alone, and every design is no lighter', () => {
  for (const name of ['table: steps', 'tie: three beams, unequal, steps', 'tie: three twin beams, steps']) {
    const req = OPTIONS[name](),
      d = sizingDesigns(req, { frame, subdivide }),
      found = searchSteps(req, d);
    assert.ok(found.ok && d.evaluate(found.pick).ok, name);
    req.groups.forEach((g, k) => {
      for (let i = 0; i < found.pick[k]; i++) {
        const q = Object.assign([...found.pick], { [k]: i });
        if (d.measure(q) < d.measure(found.pick)) assert.equal(d.evaluate(q).ok, false, `${name}: ${q} passes`);
      }
    });
    if (name === 'table: steps') {
      const every = sizing(table(), tableOptions('every'));
      assert.ok(d.measure(found.pick) >= every.total - 1e-12);
    }
  }
});

test("explaining: each group's governing limit is one its next lighter choice breaks, the others as chosen", () => {
  for (const name of ['table: every', 'tie: three beams, unequal, steps', 'held: a stub on a rail']) {
    const req = OPTIONS[name](),
      d = sizingDesigns(req, { frame, subdivide }),
      found = req.search === 'every' ? searchEvery(req, d) : searchSteps(req, d),
      r = explainSizing(req, d, found);
    r.groups.forEach((g, k) => {
      if (!g.governs) return;
      const at = req.groups[k].list.findIndex((c) => c.name === g.governs.lighter),
        lighter = d.evaluate(Object.assign([...found.pick], { [k]: at }));
      const broken = lighter.checks.find((c) => c.limit === g.governs.limit && c.where === g.governs.where);
      assert.ok(broken && broken.ratio > 1 && broken.ratio === g.governs.broken, `${name}: ${g.name}`);
      assert.ok(g.margin >= 1, `${name}: ${g.name} inside its limit as chosen`);
    });
    assert.equal(r.tried, d.tried());
  }
});
