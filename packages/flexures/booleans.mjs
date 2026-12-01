// JSCAD's booleans, each solid they give back with its seams joined (seal.mjs), so every flexure drawn with them is a
// closed solid that Manifold reads and slicers need not repair. 2D shapes pass through as JSCAD gives them.
import jscad from '@jscad/modeling';
import { seal } from './seal.mjs';

const closed = (g) => (jscad.geometries.geom3.isA(g) ? seal(g) : g);
/** JSCAD's union, a solid's seams joined. @param {...any} shapes @returns {object} */
export const union = (...shapes) => closed(jscad.booleans.union(...shapes));
/** JSCAD's subtract, a solid's seams joined. @param {...any} shapes @returns {object} */
export const subtract = (...shapes) => closed(jscad.booleans.subtract(...shapes));
