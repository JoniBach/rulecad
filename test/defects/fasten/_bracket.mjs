// A bracket screwed to a base by two M3 cap screws, each part drawn with v.fixings, as cad's fasten tests draw it:
// the cases change where the bracket stands and how deep the base is across its screws
const size = {
  width: { value: 40, unit: 'mm', rule: 'Room for two screws' },
  depth: { value: 20, unit: 'mm', rule: 'A screw and its walls', tweak: { min: 2, max: 40 } },
  pitch: { value: 24, unit: 'mm', rule: 'Between the screws' },
};
const base = `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [v.width, v.depth, v.tall], center: [0, 0, v.tall / 2] })
  return v.ops.subtract(block, ...[-1, 1].map((s) => v.fixings.hole('M3', { kind: 'pilot', depth: v.hole_depth, at: [s * v.pitch / 2, 0, v.tall] })))
}
`;
const bracket = `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const plate = cuboid({ size: [v.width, v.depth, v.thick], center: [0, 0, v.thick / 2] })
  return v.ops.subtract(plate, ...[-1, 1].map((s) => v.fixings.hole('M3', { depth: v.thick, at: [s * v.pitch / 2, 0, v.thick] })))
}
`;
// The base with its two holes drawn by hand, `bore` mm across as drawn (a polygon of `sides`, sized so the hole
// measures its own size), not from v.fixings: a hole a little off the thread's figure, still taken for a pilot
const boredBase = `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [v.width, v.depth, v.tall], center: [0, 0, v.tall / 2] })
  const r = v.bore / 2 / Math.cos(Math.PI / v.sides)
  return v.ops.subtract(block, ...[-1, 1].map((s) => cylinder({ radius: r, height: v.hole_depth, segments: v.sides, center: [s * v.pitch / 2, 0, v.tall - v.hole_depth / 2] })))
}
`;
/**
 * The workspace: the bracket `air` mm over the base, the base `depth` mm deep across its screws; with `bore`, the
 * base's two holes drawn by hand that many mm across
 */
export const bracketOnBase = ({ air = 0, depth = 20, bore = null } = {}) => ({
  ref: 'demo/joint',
  files: {
    'projects/demo/project.json': { name: 'demo', material: 'PLA', objects: ['base', 'bracket'] },
    'projects/demo/objects/base.json': {
      name: 'base',
      title: 'base',
      version: '0.1.0',
      uses: ['x1c'],
      variables: {
        ...size,
        tall: { value: 'x1c.layer * 60', unit: 'mm', rule: 'Whole layers' },
        hole_depth: { value: 9, unit: 'mm', rule: 'The thread engaged and room at the tip' },
        ...(bore == null
          ? {}
          : {
              bore: { value: bore, unit: 'mm', rule: 'The hole as drawn' },
              sides: { value: 64, unit: 'sides', rule: 'Enough that the hole measures its own size' },
            }),
      },
    },
    'projects/demo/objects/base.js': bore == null ? base : boredBase,
    'projects/demo/objects/bracket.json': {
      name: 'bracket',
      title: 'bracket',
      version: '0.1.0',
      uses: ['x1c'],
      anchors: {
        h1: { at: ['-pitch / 2', 0, 'thick'], axis: [0, 0, 1] },
        h2: { at: ['pitch / 2', 0, 'thick'], axis: [0, 0, 1] },
      },
      variables: { ...size, thick: { value: 'x1c.layer * 25', unit: 'mm', rule: 'Whole layers' } },
    },
    'projects/demo/objects/bracket.js': bracket,
    'projects/demo/assemblies/joint.json': {
      title: 'Bracket on its base',
      kind: 'fit',
      items: [
        { id: 'base', object: 'base', set: { depth } },
        { id: 'bracket', object: 'bracket', at: [0, 0, air ? `base.tall + ${air}` : 'base.tall'] },
      ],
      fasten: [{ screw: 'M3 cap', through: ['bracket'], into: 'base', at: ['bracket.h1', 'bracket.h2'] }],
    },
  },
});

/** A 300 mm beam with a printed gusset screwed into its top slot at `at` mm, its one screw 22 mm further along */
export const gussetOnBeam = (at) => ({
  ref: 'frame/one',
  files: {
    'projects/frame/project.json': { name: 'frame', title: 'A beam', material: 'PLA', objects: [] },
    'projects/frame/assemblies/one.json': {
      title: 'One beam',
      kind: 'fit',
      items: [
        { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [300, 0, 0] },
        { id: 'gp', fitting: { kind: 'gusset', profile: '2020-misumi-hfs5', count: 1 }, at: `x1.top@${at}` },
      ],
      fasten: [{ screw: 'M5 cap', through: ['gp'], into: 'x1.top', at: ['gp.b1'], note: 'one screw' }],
    },
  },
});
