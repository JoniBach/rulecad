// A board's view whose name is 5 MB of text: the page used to take it and lay it out as a tab
import { tet } from './_model.mjs';
export default { model: { ...tet('board'), views: [['x'.repeat(5e6), '<svg xmlns="http://www.w3.org/2000/svg"/>']] } };
