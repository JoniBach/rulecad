import jscad from '@jscad/modeling'
import { twice } from './size.mjs'
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, twice(v.w), v.w] }) }
