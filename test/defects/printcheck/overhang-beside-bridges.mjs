// A wedge leaning 60° from upright joined to a block with fifteen bridged slots: the bridges' area was taken off the
// whole part's sliced overhang, hiding the wedge's.
import jscad from '@jscad/modeling';
import { printer, trianglesOf } from './_mesh.mjs';
import { block, wedge, ribbed } from './_overhangs.mjs';
export default () => ({
  triangles: trianglesOf(jscad.booleans.union(wedge(), ribbed(), block([0, 20, 0], [40, 24, 2]))),
  printer,
});
