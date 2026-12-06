// A block of the frame 0.33 mm above the leaf, over its middle: bending up, the leaf presses on it, so its force rises
// past what is asked (the physics used to let the leaf pass through the frame it is rooted on)
import { rootedLeaf } from './_rooted-leaf.mjs';
export default () => rootedLeaf([[12, 0.75, 20, 3.9]]);
