// @rulecad/model-link/matrix: the sums on 3 × 4 transforms (12 numbers, three rows of four) that place an assembly's
// items and move its joints (issue #491): one transform after another (mul), a rigid one undone (inv), and the turn
// an assembly's rotate gives (turn, about x, then y, then z, in degrees). @rulecad/cad and the model page use them; they
// are here, apart from the link's format, so the main entry stays the format and what is made from it.
export { mul, inv, turn } from './motion.mjs';
