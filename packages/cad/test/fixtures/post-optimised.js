import jscad from '@jscad/modeling'
const { rotateY, translate } = jscad.transforms
export function main (v) { const s = v.problems ? v.shapes.optimisedSolid(v.problems[v.problem], { ops: v.ops }) : jscad.primitives.cuboid({ size: [v.w, v.w, v.h], center: [0, 0, v.h / 2] }); return v.side ? translate([0, 0, v.lift], rotateY(Math.PI / 2, s)) : s }
