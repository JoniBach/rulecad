import jscad from '@jscad/modeling'
export function main (v) { console.log(`booleans by ${v.ops.engine}`); return v.ops.union(jscad.primitives.cuboid({ size: [4, 4, 4] })) }
