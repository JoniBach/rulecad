// The same wheel, film and all, on a 6 mm shaft: 0.25 mm too wide all round its 5.5 mm bore, down the wheel's 20 mm.
// That is a real overlap, of the ring between a 32-sided 6 mm round and a 5.5 mm one: 89.742 mm³, film or no film.
import { wheel, shaft } from './_wheel.mjs';
export default { a: wheel(), b: shaft(6) };
