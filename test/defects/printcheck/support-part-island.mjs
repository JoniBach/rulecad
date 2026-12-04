// A block with a slot through it and a boss hanging from the slot's roof, on a breakaway support that is a part of its
// own (a design's "role": "support" part, as cad passes it). Parts printed together are sliced one by one, so the
// support is not among the block's layers: the boss's first layer had nothing seen under it.
import { printer } from './_mesh.mjs';
import { hung, pillar } from './_hung.mjs';
const support = pillar(5.8);
export default {
  triangles: [...hung, ...support],
  printer,
  options: {
    parts: [
      { triangles: hung, role: 'part' },
      { triangles: support, role: 'support' },
    ],
  },
};
