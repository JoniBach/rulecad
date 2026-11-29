// A small closed shape for the model-link cases: a tetrahedron, 10 mm
import { fromTriangles } from '@rulecad/model-link';
export const tris = [
  [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
  ],
  [
    [0, 0, 0],
    [0, 10, 0],
    [0, 0, 10],
  ],
  [
    [0, 0, 0],
    [0, 0, 10],
    [10, 0, 0],
  ],
  [
    [10, 0, 0],
    [0, 0, 10],
    [0, 10, 0],
  ],
];
export const tet = (title) => ({ title, ...fromTriangles(tris) });
