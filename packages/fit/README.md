# @rulecad/fit

Do these parts fit? `closest()` measures the smallest gap between two meshes, in millimetres: a keycap's slot around
a switch stem, a board inside its case. A grid of cells keeps it fast enough to check every key of a keyboard. Only
dependency: `@rulecad/printcheck`'s `bounds`.

```js
import { closest } from '@rulecad/fit';

// two meshes as triangles, [[[x, y, z] ×3], …] in mm: here two 10 mm squares, one 0.05 mm above the other
const square = (z) => [[[0, 0, z], [10, 0, z], [10, 10, z]], [[0, 0, z], [10, 10, z], [0, 10, z]]];
const capTriangles = square(0.05), stemTriangles = square(0);

const gap = closest(capTriangles, stemTriangles);   // 0.05: a press fit? a slide fit? compare with your printer's rules
closest(capTriangles, stemTriangles, 5);            // look up to 5 mm away (default 2); farther is Infinity
```

A JSCAD solid becomes such a list with `triangles()` from `@rulecad/printcheck` (it reads the solid as plain data):

```js
import jscad from '@jscad/modeling';
import { triangles } from '@rulecad/printcheck';
import { closest } from '@rulecad/fit';

const stem = jscad.primitives.cuboid({ size: [4, 4, 4], center: [0, 0, 2] });          // its top at z 4
const cap = jscad.primitives.cuboid({ size: [10, 10, 2], center: [0, 0, 5.15] });       // its underside at z 4.15
console.log(closest(triangles(cap), triangles(stem)).toFixed(2), 'mm');
```

```text
0.15 mm
```

It measures from each mesh's corners to the other's faces, and from each mesh's edges to the other's edges (Ericson,
Real-Time Collision Detection 5.1.5 and 5.1.9), so the nearest two faces can be is found even where two edges pass
each other mid-span. Two solids that run into each other have no gap, however far their corners are from each other's
faces: `closest` is 0 for them, and `closestAt` says `overlap: true` and where (`overlapAt(a, b)` on its own). They run
into each other when an edge of one passes through a face of the other, a corner of one is inside the other, or a
point just inside a face of one is inside the other: the last finds solids that share face planes, such as two boxes
half into each other on one plane, or a part placed twice. Touching faces are not an overlap, and neither is a corner
lying on the other's surface (a lid exactly the size of its cavity, a pin resting on a floor). How much they overlap
needs a CAD kernel's booleans, so that stays out of this package; with JSCAD it's `measureVolume(intersect(a, b))`.

The package's types (`fit.d.mts`) name all of this for TypeScript and for an editor's hints:

```ts
import { closestAt } from '@rulecad/fit';
import type { Face } from '@rulecad/fit';

declare const peg: Face[], plate: Face[]; // yours: each mesh's triangles
const near = closestAt(peg, plate, 5);
if (near.overlap) console.log('they run into each other at', near.at);
else console.log(`${near.gap} mm apart, nearest at`, near.at);
```

Two smaller tools, for checks of your own (cad's assembly checks use both):

- `inside(faces, point)`: is a point inside a closed solid? True or false, by counting how many of its faces a
  straight line out from the point passes through: an odd number means inside. The shape comes first, as every
  package's `inside` takes it; the old order, `inside(point, faces)`, is still read for one release.
- `distanceToFace(point, face)`: how far a point is from one face (a polygon), in mm, to its nearest point, inside it
  or on its edge.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
