import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cylinder({ radius: v.d / 2, height: 40, center: [0, 0, 20] }) }
