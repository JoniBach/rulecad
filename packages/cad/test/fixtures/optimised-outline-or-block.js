import jscad from '@jscad/modeling'
export function main (v) { return v.problem === 'none' ? jscad.primitives.cuboid({ size: [40, 30, 4], center: [10, 0, 2] }) : jscad.extrusions.extrudeLinear({ height: 4 }, v.shapes.optimisedOutline(v.problems[v.problem])) }
