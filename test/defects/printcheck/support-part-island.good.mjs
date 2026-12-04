// The same block with its support three layers (0.6 mm) short of the boss: more than the printer's support_gap, so
// nothing holds the boss.
import { printer } from './_mesh.mjs';
import { hung, pillar } from './_hung.mjs';
const support = pillar(5.4);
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
