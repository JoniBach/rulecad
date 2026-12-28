// The field table's nodes for an assembly's motion and a machine's link (@rulecad/model-link): motion, task, steps,
// wires and the build page. The rest of the table is in fields.mjs, the node kinds in nodes.mjs.
import { LIMITS } from './model.mjs';
import { S, numbers, opt, nums, xyz, frame12, whole } from './nodes.mjs';
import { JOINTS, jointType } from './motion.mjs';

// ---------- motion ----------
// Joints between items, so a page (or a tool) can move them: an assembly's hinges, rails and ball joints.
//   motion: { items: [[name, …12?]], joints: [joint], poses: { name: { joint: value } }, pose?, part: [item per place],
//             sequence?: { period, names: [joint], q: [values per frame], kind? } (a gait, played), allow?: [[place, place]],
//             swap?: { pose: [[place, place]] } }
//   An item with 12 numbers sits there (a 3 × 4 transform by rows, as in place); one without is placed by the joint
//   whose child it is. part[n] is the item place n moves with (-1: it never moves); allow pairs may overlap (press fits).
//   pose: the pose the page opens in. swap: in a pose, each part (its place) is drawn as another (a "pose" part's
//   place): the shape it takes there.
//   joint: { id, type, parent (item, -1 the world), child (item), a (the parent's anchor, 12 numbers, in its own
//   frame), b (the child's anchor), dofs: [[min, max, value]], label?, follow?: [joint id, ratio, offset],
//   path?: [[x, y, z], …], cone?, step? (a slider's step) }. At value 0 the child's anchor lies on the parent's.
//   Types, their dofs and the fields each needs: see JOINTS (motion.mjs).
const items = (cx) => cx.root.motion.items.length;
const placeNode = S.int({
  min: 0,
  test: (i, cx) => (i < cx.places ? '' : `must be a place from 0 to ${cx.places - 1}`),
});
const pair = S.tuple([placeNode, placeNode], { why: 'must be two places' });
const poseName = (n, cx) =>
  cx.root.motion.poses && Object.hasOwn(cx.root.motion.poses, n) ? '' : "must name one of the motion's poses";
const jointId = (n, cx) =>
  cx.root.motion.joints.some((j) => j.id === n) ? '' : "must name one of the motion's joints";
const joint = S.obj(
  {
    id: S.text(),
    type: S.text({
      test: (type) => (jointType(type) ? '' : `must be one of the joint types: ${Object.keys(JOINTS).join(', ')}`),
    }),
    parent: S.int({ min: -1 }),
    child: S.int({ min: 0 }),
    a: frame12,
    b: frame12,
    dofs: S.list(nums(3, 'must be three numbers: the least, the most and the value')),
    'label?': S.text(),
    'follow?': S.tuple([S.text(), opt(S.num()), opt(S.num())], { why: 'must be a joint, a ratio and an offset' }),
    'path?': S.list(xyz, { least: 2, most: LIMITS.places }),
    'cone?': S.num(),
    'step?': S.num(),
  },
  {
    why: 'must be a joint: its id, type, parent, child, anchors and values',
    test: (j, cx) => {
      const n = items(cx);
      if (j.parent >= n)
        return { at: ['parent'], why: `must be one of the ${n} items (0 to ${n - 1}), or -1, the world` };
      if (j.child >= n) return { at: ['child'], why: `must be one of the ${n} items (0 to ${n - 1})` };
      const t = jointType(j.type),
        k = t.dofs.length;
      if (j.dofs.length !== k)
        return { at: ['dofs'], why: `must be ${k} [least, most, value] for a ${j.type} joint, not ${j.dofs.length}` };
      const missing = (t.needs ?? []).find((f) => j[f] == null);
      if (missing) return { at: [missing], why: `is missing: a ${j.type} joint needs its ${missing}` };
      return '';
    },
  },
);
export const motionNode = S.obj(
  {
    items: S.list(S.tuple([S.text()], { rest: S.num() }), {
      most: LIMITS.places,
      test: (list) => {
        const k = list.findIndex((x) => x.length !== 1 && x.length !== 13);
        return k < 0 ? '' : { at: [k], why: 'must be a name alone, or a name and 12 numbers' };
      },
    }),
    joints: S.list(joint, { most: LIMITS.places }),
    'poses?': S.map(S.map(S.any([S.num(), S.list(S.num())], { why: 'must be a number, or a list of numbers' }))),
    'pose?': S.text({ test: poseName }),
    part: S.list(
      S.int({
        min: -1,
        test: (i, cx) => (i < items(cx) ? '' : `must be one of the ${items(cx)} items, or -1 (it never moves)`),
      }),
      {
        test: (list, cx) =>
          list.length === cx.places ? '' : `must name an item for each of the ${cx.places} places, not ${list.length}`,
      },
    ),
    'allow?': S.list(pair),
    'swap?': S.map(S.list(pair), {
      test: (swap, cx) => {
        const k = Object.keys(swap).find((n) => poseName(n, cx));
        return k == null ? '' : { at: [k], why: "must be one of the motion's poses" };
      },
    }),
    'sequence?': S.obj({
      'kind?': S.text(), // (what the sequence is: 'gait', in links from earlier versions of cad)
      names: S.list(S.text({ test: jointId })),
      q: S.list(S.list(S.num()), {
        most: LIMITS.places,
        test: (q, cx) => {
          const n = cx.up[cx.up.length - 1].names.length,
            k = q.findIndex((row) => row.length !== n);
          return k < 0 ? '' : { at: [k], why: `must be ${numbers(n)}, one for each joint named` };
        },
      }),
      period: S.num({ above: 0 }),
    }),
  },
  { why: 'must be the motion: its items, joints and the item each place moves with' },
);

// ---------- a machine's link ----------
//   task: { tool, item, point: [x, y, z], plane: { at, u, v, n, width, height }, elbow?, speed?, accuracy?, deflection?,
//           terms?: [[joint index in the chain, name, degrees, kind]], loads?: [{ item (index), at: [x, y, z], mass } |
//           { joint, value }], gravity?: [x, y, z], torque?: [{ joint, available }], heat?: { motor, case, softening } }:
//     the tool's anchor as chainFromMotion takes it (@rulecad/robots), the plane the pen moves on, and what the margins
//     read at each pose: error terms (degrees) carried to the tool, masses carried beyond each joint, what each motor gives.
//   steps: a step file from cad plot, cut down by compactSteps: { name?, machine?, names, spu, start, b, drawn }.
//     b: blocks, [kind, milliseconds, stroke, …axis steps]; kind 0 travel, 1 draw, 2 pen up, 3 pen down (those last two
//     are only [kind, milliseconds]). drawn: lines, [stroke, [x, y, z, …] in 0.01 mm, [predicted error in microns, per
//     point] | null], stroke matching a block's.
//   wires: [[id, [[item (index, -1 fixed), x, y, z], …]]], routes drawn faint, moving with their items; never parts.
//   build: the build page's content, read as text and numbers (the shopping list, plates, wiring, steps, settings).
//   show (optional): 'built', an assembly shown as the thing built: its references drawn solid, as its parts are.
export const taskNode = S.obj({
  tool: S.text(),
  item: S.text(),
  point: xyz,
  plane: S.obj({
    at: xyz,
    u: xyz,
    v: xyz,
    n: xyz,
    width: S.num({ above: 0 }),
    height: S.num({ above: 0 }),
  }),
  'elbow?': S.one(['left', 'right']),
  'speed?': S.num(),
  'accuracy?': S.num(),
  'deflection?': S.num(),
  'terms?': S.list(S.tuple([S.int(), S.text(), S.num(), S.text()]), {
    why: 'must be a list of [joint, name, degrees, kind]',
  }),
  'loads?': S.list(
    S.any([S.obj({ joint: S.text(), value: S.num() }), S.obj({ item: S.int(), at: xyz, mass: S.num() })], {
      why: 'must be a load: { item, at, mass }, or { joint, value }',
    }),
  ),
  'gravity?': xyz,
  'torque?': S.list(S.obj({ joint: S.text(), available: S.num() })),
  'heat?': S.obj({ motor: S.text(), case: S.num(), softening: S.num() }),
});
export const stepsNode = S.obj(
  {
    'name?': S.text(),
    'machine?': S.text(),
    names: S.list(S.text()),
    spu: S.list(S.num()),
    start: S.list(S.num()),
    b: S.list(S.tuple([S.int({ min: 0, max: 3 }), whole], { rest: whole })),
    drawn: S.list(
      S.tuple(
        [
          whole,
          S.list(whole),
          S.any([S.one([null]), S.list(whole)], { why: 'must be a list of whole numbers, or null' }),
        ],
        {
          why: 'must be a line: its stroke, its points and their errors (or null)',
          test: (d) =>
            d[1].length % 3
              ? { at: [1], why: 'must hold three numbers for each point' }
              : d[2] && d[2].length !== d[1].length / 3
                ? { at: [2], why: `must be ${numbers(d[1].length / 3)}, one for each point` }
                : '',
        },
      ),
    ),
  },
  {
    test: (x) => {
      const n = x.names.length;
      if (x.spu.length !== n) return { at: ['spu'], why: `must be ${numbers(n)}, one for each axis` };
      if (x.start.length !== n) return { at: ['start'], why: `must be ${numbers(n)}, one for each axis` };
      const k = x.b.findIndex((r) => r.length !== (r[0] < 2 ? n + 3 : 2));
      return k < 0
        ? ''
        : {
            at: ['b', k],
            why: x.b[k][0] < 2 ? `must be a kind, a time, a stroke and ${n} axis steps` : 'must be a kind and a time',
          };
    },
  },
);
export const wiresNode = S.list(
  S.tuple([S.text(), S.list(nums(4, 'must be four numbers: an item, then x, y and z'))]),
  {
    why: 'must be a list of [id, points]',
  },
);

// The build page's known sections, by the shape the page reads them in: a list is [item], an object { field }, a
// field ending in ? may be missing (or null). 'obj' is any object, 'num' a number, 'text' text, 'cell' what a table
// cell shows (text, a number, true or false, or nothing). Only what the page takes apart is held here: the rest is
// written as text, so it is data (no unknown fields inside a section). A section may instead be { error } (what cad
// couldn't make), or null.
// Kept in step with the page by a test (issue #657): packages/viewer/test/build-sections.test.mjs makes the viewer's
// build page (site/build-page.mjs) from a full build and fails on a list, an object or a number the page takes apart
// that is not held here, and on one held here that the page never reads. Change the two together.
const cells = ['cell'];
/**
 * The build page's sections, each by the shape the model page reads it in: what decode() and encode() hold a link's
 * `build` to. A list is `[item]`, an object `{ field }` (a field ending in `?` may be missing or null), and `'obj'`,
 * `'num'`, `'text'` and `'cell'` are any object, a number, text and what a table cell shows.
 * @type {Record<string, any>}
 */
export const BUILD_SECTIONS = {
  list: {
    'bought?': [{ items: cells }],
    'fasteners?': [{ from: cells }],
    'wires?': [{ runs: cells }],
    'printed?': ['obj'],
    'unprinted?': ['obj'],
    totals: { 'pack?': 'obj', 'noMassFor?': cells },
    'cut?': {
      marks: [{ ops: cells, items: cells }],
      stock: [{ buy: ['obj'], bars: [{ cuts: ['obj'] }] }],
      rules: { kerf: 'obj', trim: 'obj' },
    },
  },
  beams: { 'sheets?': [{ items: cells }] },
  plates: { plates: [{ parts: ['obj'] }] },
  wires: [{ current: 'num' }],
  order: {
    'stuck?': { text: 'text' },
    'steps?': [{ items: cells, 'load?': cells, fasteners: [{ 'tighten?': 'obj' }] }],
  },
  frame: {
    'stuck?': { text: 'text' },
    'steps?': [{ 'lines?': cells, 'shown?': cells, 'now?': cells }],
    'notFlat?': ['obj'],
    'torques?': [{ fasteners: cells }],
    'bays?': ['obj'],
  },
  machine: { task: 'obj', axes: [{ limits: cells, 'homing?': 'obj' }] },
};
const BUILD_TITLES = {
  list: 'What to buy',
  beams: 'Cut-and-drill sheets',
  plates: 'Plates',
  wires: 'Wiring',
  order: 'Assembly',
  frame: 'Building the frame',
  machine: 'Machine settings',
};
const section = (spec) =>
  spec === 'text'
    ? S.text()
    : spec === 'num'
      ? S.num()
      : spec === 'cell'
        ? S.any([S.one([null]), S.text(), S.num(), S.one([true, false])])
        : spec === 'obj'
          ? S.obj({}, { open: true })
          : Array.isArray(spec)
            ? S.list(section(spec[0]))
            : S.obj(Object.fromEntries(Object.entries(spec).map(([k, s]) => [k, section(s)])), { open: true });
export const buildNode = S.all(
  [
    S.data({
      says: `broken build page at {path}: it holds something other than text and numbers, or a piece of text longer than a link may hold (${LIMITS.text} characters)`,
    }),
    S.obj(
      Object.fromEntries(
        Object.entries(BUILD_SECTIONS).map(([k, spec]) => [
          `${k}?`,
          S.any([S.obj({ error: S.text() }, { open: true }), section(spec)], {
            says: `broken build page: its part "${BUILD_TITLES[k]}" is not in the form the page reads, at {path} (the link may be damaged, or made by another version of cad)`,
          }),
        ]),
      ),
    ),
  ],
  { why: 'must be the build page, its parts by name' },
);
