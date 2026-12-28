import jscad from '@jscad/modeling'
const { cylinder } = jscad.primitives
// A ring on the bed, bored through; wide: a pocket this far across in its top, deep down from there (none where 0)
export function main (v) {
  const bore = cylinder({ radius: v.bore / 2, height: v.tall + 2, center: [0, 0, v.tall / 2], segments: 72 })
  const pocket = v.wide ? [cylinder({ radius: v.wide / 2, height: v.deep + 1, center: [0, 0, v.tall - v.deep + (v.deep + 1) / 2], segments: 72 })] : []
  return jscad.booleans.subtract(cylinder({ radius: v.outer / 2, height: v.tall, center: [0, 0, v.tall / 2], segments: 72 }), bore, ...pocket)
}
