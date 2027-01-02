# @rulecad/fea

How far a part bends under load. Finite elements on a grid of cells, each with its own stiffness: flat parts loaded
in their own plane (2D, plane stress, square cells) and solid parts (3D, cubes). Plain JavaScript in typed arrays, no dependencies: it runs in browsers
and Node alike. Units are millimetres and newtons, so Young's modulus is in MPa and movement in mm.

Frames of beams joined at nodes have their own solver, `@rulecad/fea/frame`: see [Frames of beams](#frames-of-beams).
Which members such a frame should have, and how thick, is found by `@rulecad/fea/layout`: see
[Frame layout](#frame-layout-which-members-and-how-thick).
The geometry and small solves the kit's libraries share are `@rulecad/fea/geom`: see
[Shared geometry and small solves](#shared-geometry-and-small-solves).

```js
import { grid, analyse } from '@rulecad/fea';

const g = grid({ nx: 100, ny: 10, h: 1 });          // 100 × 10 cells of 1 mm
const fixed = new Uint8Array(g.dofs), load = new Float64Array(g.dofs);
for (let j = 0; j <= 10; j++) { fixed[2 * g.node(0, j)] = 1; fixed[2 * g.node(0, j) + 1] = 1; } // hold the left edge
load[2 * g.node(100, 5) + 1] = -10;                 // 10 N down at the right end
const r = analyse({ grid: g, density: new Float64Array(1000).fill(1), material: { E: 2680, nu: 0.36 }, thickness: 5, fixed, loads: [load] });
r.u[0];            // each node's movement: x at 2n, y at 2n + 1
r.compliance[0];   // the load times how far it moved (N·mm): lower is stiffer
r.stress[0];       // each cell's von Mises stress (MPa) at its centre: reads bending stress low (see How fine a grid)
r.surface[0];      // each solid cell's von Mises stress (MPa) at the part's surface: use this for strength
r.findings;        // [{ level, text, code, values, at, box }]: a warning where the peak stress is in a member under 8 cells through
r.deflection[0];   // { most, at }: the largest movement of solid material, and where
r.thin;            // { share, cells }: how much of the part is in members under 4 cells thick (thinShare), where a cell's stiffness is rough
r.adrift[0];       // the share of the part on pieces not joined to anything held, or moved without limit: 0 when it is all one
r.warning;         // only where a long, thin part has so many cells that even its quickest solve is slow: which grid, and what to do
```

- **Material:** `{ E, nu }` in MPa, or a material from `@rulecad/rules` as it is: its values' `{ modulus, poisson }`,
  or the rule set itself. `material(m)` gives the one shape every model of the kit reads, with both spellings set
  (`material({ modulus: 2680, poisson: 0.36 })` is `{ modulus: 2680, poisson: 0.36, E: 2680, nu: 0.36 }`), and refuses
  a material that gives the modulus both ways, differently. `analyse`, `frame` and `layoutFrame` read their material
  through it, as do `@rulecad/topopt`, `@rulecad/gears`' `toothStress` and `@rulecad/flexures`' models.
- **Sizes left out:** a grid with no `h` has cells of 1 mm, and a flat part analysed with no `thickness` is 1 mm thick.
  Give both for a real part: at half the thickness it bends twice as far.
- **3D:** give the grid `nz` too (`grid({ nx, ny, nz, h })`) and every node has x, y and z.
- **Cells:** 4-node squares (bilinear, integrated at 2 × 2 Gauss points) or 8-node cubes (trilinear, 2 × 2 × 2). Each cell's density, 0 to 1, scales its
  stiffness (by `density ** penal`), so the same code analyses a part, a part filling only some of its thickness, and
  a topology optimisation's in-between designs.
- **Solvers:**
  - `direct`: a banded Cholesky factorisation. Exact; quick for 2D grids up to about 100,000 cells and small 3D ones.
  - `cg`: conjugate gradients with a diagonal preconditioner.
  - `mg`: conjugate gradients with a multigrid preconditioner, the default in 3D. Coarser grids halve each side. Each
    coarse cell's matrix is built from its children's exactly (Galerkin), so it stays accurate when cells'
    stiffnesses differ a millionfold, as they do in topology optimisation. A cantilever of 16,000 cubes takes 9
    iterations, where plain `cg` takes 371. The coarsest grid is solved directly, which is nearly all the work where
    that grid is still large: ended at its first odd side, a 41 × 21 × 21 cantilever took 164 s and 850 MB, against one
    second at 40 × 20 × 20. So a grid with an odd side is padded on its far sides with empty cells
    (no stiffness, no loads, every node only they touch held) to sides of a multiple of 2, 4 or 8, whichever is
    estimated quickest; the answer, and everything `analyse` reads from it, is handed back on the grid given, the same
    to the solver's tolerance. That 41 × 21 × 21 cantilever now takes under two seconds. A thin grid (a bar or plate a
    few cells through) is quick to solve directly however long it is, so it is not padded; nor is a grid whose sides
    are all even. A coarser grid that comes to an odd side (25 × 13 × 13, under 50 × 26 × 26) is halved rounding up, its
    last cells half empty, where that is estimated quicker than solving it directly: that cantilever took about 9 s
    ended there, and takes about 2 s halved on, its answer the same to the solver's tolerance. What is left is a part so
    long and thin that solving it directly is its quickest way, yet with so many cells that it takes seconds
    (1,900 × 15 × 1): there `solve` and `analyse` give a `warning` naming the grid. Larger cells are quicker. `solve`
    also gives `levels`, the number of grids.
- **Solving again:** `solve(...)` returns `again(loads)`, which solves more right-hand sides on the same matrix,
  reusing its factorisation or preconditioner: an adjoint, for a gradient.
- **What is refused:** each input that is wrong is said by name before anything is solved: a cell side `h` that is
  not a number above 0, a solver tolerance `tol` outside above 0 to 0.1 (at 1 or not a number, the iterative solvers
  stopped before their first step and every node stayed at 0), a `maxIter` that is not a whole number from 1, and a
  `penal` below 1. `analyse` throws with code `fea.unheld` when over half the part can slide or turn, and when a load
  acts on a piece not joined to anything held (it named no fault before, and the piece moved billions of millimetres).
  A piece counts as joined through cells stiffer than a millionth of solid, so a light load on a loose piece of a
  stiff part is caught as well as a heavy one. A loose piece carrying no load, such as a disc lying in a mechanism, is
  left to the caller; `adrift` gives the share of the part on such pieces, or that moved without limit. A solve
  that finds the part not held still throws with the same code, and one with nothing held at all with
  `fea.supports`.
- **How a refusal is thrown:** `refuse(code, text, { field, got })`, from the main entry, throws an `Error` with the
  text as its message and `code` (such as `fea.grid`), `field` (the input at fault: `nx`, `material.E`, `loads[0]`)
  and `got` (what was given there) on it; more keys may follow. Every refusal of this package, and of
  `@rulecad/flexures` and `@rulecad/topopt`, goes through it, so tell refusals apart by `e.code` and `e.field`, not by
  their words. `said(value)` writes a value as the messages do: NaN as `NaN, not a number`, a missing one as
  `nothing`, anything longer than 200 characters cut short. Null or an empty object given to a public function is
  refused this way, not met as JavaScript's own `TypeError`.
- **Stress at the surface:** `stress` is read at each cell's centre, half a cell inside the part. In bending the
  stress peaks at the surface, so in a member n cells through the centre stress reads low by about one cell's share:
  27 to 30% low at 4 cells, 10% at 10. `surface` (and `surfaceStress(g, u, modulus, nu, density)`, which also gives
  each node's value) reads each cell at its corners and averages each stress component over the solid cells round
  each node. At a corner it takes two thirds of what the cell's strains say and one third of the stress that
  reproduces the forces on the cell's corners: square cells bend a little too stiffly, so their strains alone read
  low (6% at 4 cells in 3D), and the second reading errs the other way by about twice as much. A cell under half
  density keeps its centre stress. `analyse` adds a warning to `findings` (code `fea.coarse-stress`) for each load
  whose peak surface stress is in a member under 8 cells through, counted along the directions the stress changes
  fastest there (the shortest of them). At a sharp inside corner, or a curved edge stepped into cells, the peak keeps rising as cells shrink:
  the stress concentrates there beyond what any grid settles on, so read it with care (a real part has a fillet).
- **Stress at a point:** `centreStress(h, nu, dim)` is the matrix from a cell's movements to the stress at its centre
  (for Young's modulus 1), and `vonMises(s, dim, grad)` gives von Mises stress and, optionally, its gradient. Stress
  limits in @rulecad/topopt use both, so they read each cell at its centre, for the gradient (topopt's README says
  why); the kit's strength checks read `surface`.
- **Backends:** the few operations `cg` repeats (the stiffness product, its diagonal, dot products) sit behind a small
  interface. `jsBackend`, plain JavaScript in 64-bit floats, is the reference; a WebGPU or TensorFlow.js backend
  implements the same and passes `backend-suite.mjs` in this repository. The matrix is assembled in blocks (a node's
  rows: a 3 × 3 block for each node it shares a cell with), so a product is a plain sweep, and multigrid's sweeps are
  symmetric Gauss-Seidel through those blocks. A backend's operator may also have `smooth(scale, fixed, r, x)`: one
  symmetric sweep on `K x = r`, in place, fixed unknowns left as they are. Multigrid smooths with it where it is there,
  and with damped Jacobi sweeps (more iterations) where it isn't; it must be symmetric, since multigrid preconditions
  conjugate gradients, and `backend-suite.mjs` checks that and the iterations. `blockInverses` gives the nodes'
  diagonal blocks inverted, for a backend's own sweep. A backend of one's own can build on the same matrix:
  `pattern(g)` is its shape for a grid (for each node, the nodes it shares a cell with, and where each sits in its
  row), worked out once a grid, and `assemble(g, pattern(g), cellMatrices, ke, scale, into)` fills in its values,
  from each cell's own matrix or from one cell matrix times each cell's scale. The threads backend is built on both.
- **Threads:** `import { threadsBackend, backendFor } from '@rulecad/fea/threads'` (Node only) shares each product,
  and multigrid's sweep, over the machine's cores: over worker threads, one fewer than the machine's cores and at most 8 (`FEA_THREADS` to say
  how many, 1 to 8), and the calling thread, which takes a share as large as theirs. The rest is as `jsBackend`. Its sweep
  is the same symmetric Gauss-Seidel in colours: the nodes in 8 sets by whether each coordinate is odd or even (4 in
  2D), no two of a set sharing a cell, each set shared over the threads, from the all-odd set down and back. It takes
  no more than one multigrid iteration over `jsBackend`'s. A grid under 4,096 nodes is worked on the calling thread
  (the same sums, so the same answer), where handing it over costs more than the work.
- **Which to use:** `backendFor(grid)` gives the threads backend from 8,000 cells in 3D and 50,000 in 2D, and
  `jsBackend` below, by size alone (the two smooth in different orders, so their answers differ in the last digits:
  by size, a grid gets the same answer on every machine). cad uses it. Measured on an 8-core laptop at a load of 2 to
  3 (other work running), a cantilever held at one end solved with `mg`, seven threads; first solve (starting the
  threads) and the best of three after (measured before the calling thread took a share of its own):

  | grid | cells | `jsBackend` | threads, first | threads, after | most memory, js against threads |
  |---|---|---|---|---|---|
  | 32 × 16 × 16 | 8,192 | 0.44 s, 10 iterations | 0.73 s | 0.34 s, 10 iterations | 170 against 279 MB |
  | 40 × 20 × 20 | 16,000 | 0.84 s, 9 | 1.10 s | 0.60 s, 10 | 277 against 370 MB |
  | 64 × 32 × 32 | 65,536 | 3.60 s, 10 | 2.80 s | 2.05 s, 10 | 633 against 903 MB |
  | 256 × 128 (2D) | 32,768 | 0.38 s, 9 | 0.74 s | 0.36 s, 9 | |
  | 512 × 256 (2D) | 131,072 | 1.54 s, 9 | 1.78 s | 1.07 s, 9 | |

  An optimisation solves many times, so the after column is what counts there: 15 steps of a 3D bracket in
  @rulecad/topopt, 16 × 16 × 40 cells, took 22.0 s and 233 MB with `jsBackend`, 12.6 s and 381 MB with threads; at
  16 × 16 × 28 cells 9.4 s against 7.3 s; at 12 × 12 × 24 4.2 s against 3.8 s. The sizes chosen are where threads pay
  in an optimisation; a single solve just above them pays a few tenths of a second, once, to start the threads. A quiet machine may move them: time it there
  with nothing else running.
- **A worker that stops:** a worker thread that fails, exits, or stops answering for 10 seconds (the system stopping
  it, out of memory say, leaves no word) stops the solve with an `Error` with code `fea.thread`, naming the worker and
  what happened; the next solve starts new workers. The workers keep the arrays of the four grids used
  last (three past a sixteenth of the machine's memory) and let the rest go. On Node 20, below the kit's floor, a
  product now and then came out wrong when the workers let go of an old operator's shared memory (a few solves in
  sixty, more with more threads, none on Node 22 or 24), so there it is plain JavaScript under another name (its
  `name` says so).

Tested against beam theory with shear (Timoshenko's, `F L³ / 3 E I + F L / κ G A`): a cantilever's tip moves within
1% of it in 2D at 10 cells through, and within 3% in 3D at 8, never more. The surface stress of a cantilever 4, 8 or
10 cells deep is tested within 5% of `M c / I` at mid-span and a beam's depth from the support, in 2D and 3D (it
comes within 2%); right at a clamped edge the stress concentrates, and beam theory doesn't hold.
Multigrid is tested against the direct solver with stiffnesses a millionfold apart.

**How fine a grid.** The cells are exact for a part that only stretches, and converge on beam theory with shear
(Timoshenko's) as they shrink. What matters is how many cells cross the depth of whatever bends:

| Cells through the depth | Too stiff by, 2D | Too stiff by, 3D | `stress` (cell centres) reads low by | `surface` is out by |
|---|---|---|---|---|
| 1 | about 32% | about 36% | about 94% | about 24% low |
| 2 | about 11% | about 13% | about 55% | about 5% low |
| 4 | about 3% | about 4.3% | about 27% (29% in 3D) | under 1% |
| 8 | about 1% | about 1.7% | about 13% | about 1% high |
| 10 | under 1% | | about 10% | about 1% high |
| 20 | under 0.5% | | about 5% | under 1% high |

So give every member that bends at least four cells, read its strength from `surface`, not `stress`, and check a
final shape on cells half the size: if the stiffness or the peak stress moves by more than a few percent, the grid
was too coarse. (Stiffness measured on cantilevers and a simply supported beam, in 2D and 3D; stress on a cantilever
100 × 10 mm at mid-span, against `M c / I`, in 2D, and in 3D where they differ.)

## Frames of beams

`@rulecad/fea/frame` solves a frame as beams joined at nodes: how far it moves under load, what each beam carries,
the load at which it buckles and the frequencies it rings at. A frame of aluminium extrusion or tube would need
millions of cubes, nearly all of them empty; as beams it has a few hundred unknowns and solves in milliseconds, so a
machine's frame can be checked at every pose. It is its own entry of the package, with no dependencies, and runs in
browsers and Node alike.

```js
import { frame, subdivide } from '@rulecad/fea/frame';

const model = {
  nodes: { footA: [0, 0, 0], topA: [0, 0, 400], topB: [600, 0, 400], footB: [600, 0, 0] },   // mm
  sections: { bar2020: { A: 400, Iy: 13333, Iz: 13333, J: 22500, Asy: 333, Asz: 333, cy: 10, cz: 10 } },
  materials: { aluminium: { E: 69000, nu: 0.33, density: 2.7 } },
  elements: [
    { id: 'legA', a: 'footA', b: 'topA', section: 'bar2020', material: 'aluminium' },
    { id: 'beam', a: 'topA', b: 'topB', section: 'bar2020', material: 'aluminium', ends: { a: { ry: 2e6, rz: 2e6 }, b: { ry: 2e6, rz: 2e6 } } },
    { id: 'legB', a: 'footB', b: 'topB', section: 'bar2020', material: 'aluminium' },
  ],
  supports: { footA: 'fixed', footB: 'fixed' },
  loads: [{ node: 'topA', force: [50, 0, 0] }, { element: 'beam', spread: [0, 0, -0.2] }],
  gravity: [0, 0, -9.81],
  masses: { topB: 1.5 },
};

const f = frame(model);                  // read, checked and factorised once
const s = f.statics();
s.displacements.topA;                    // [x, y, z, rx, ry, rz]: 0.40 mm sideways
s.reactions.footA;                       // the force (N) and moment (N·mm) the support gives the frame
s.elements[1].peak.My;                   // { value, x }: the beam's largest moment about its own y, and where along it
s.elements[1].stress.peak;               // 5.6 MPa
const fine = frame(subdivide(model, 4)); // every member in four pieces, for buckling and modes
fine.buckling().factors[0];              // 181: the loads times this buckle the frame
fine.modes({ count: 3 }).frequencies;    // [26.7, 36.6, 66.9] Hz
```

**The model** is plain data, so an assembly can write it and a file can hold it.

| Part | Shape | Notes |
|---|---|---|
| `nodes` | `{ name: [x, y, z] }`, or a list of positions named by place | mm |
| `elements` | `[{ id, a, b, section, material, roll, up, ends }]` | From node `a` to node `b`. `section` and `material` are objects, or names in the model's `sections` and `materials` |
| a section | `{ A, Iy, Iz, J, Asy, Asz, cy, cz }` | Area (mm²); second moments about the element's own y and z, and the torsion constant (mm⁴); shear areas (mm², leave out for no shear deformation); the distances to the furthest fibre along y and z (mm), or the section moduli `Wy` and `Wz` (mm³), for stress |
| a material | `{ E, nu, density }` | MPa; Poisson's ratio (or `G` in MPa); g/cm³, as the kit's material rule sets give it. A rule set's `{ modulus, poisson }`, or the rule set itself, is read the same (`material()`) |
| `ends` | `{ a, b }`, each `'rigid'`, `'pinned'`, `'ball'` or `{ rx, ry, rz }` | How each end is joined to its node: each rotation `'rigid'`, `'free'`, or a spring's stiffness in N·mm/rad, about the element's own axes. `'pinned'` frees both bending rotations and still carries twist; `'ball'` frees all three |
| `supports` | `{ node: 'fixed' }`, `'pinned'`, or `{ x, y, z, rx, ry, rz }` | Each freedom `true` (held), left out (free), or a spring to ground in N/mm or N·mm/rad |
| `loads` | `{ node, force, moment }` or `{ element, spread, axes }` | N and N·mm in global axes; a spread load is N per mm of the element's length, in `'global'` axes or the element's `'local'` ones |
| `gravity` | `[0, 0, -9.81]` | N/kg, the same number as m/s². It acts on every element's mass and every lumped mass |
| `masses` | `{ node: kg }` | Lumped masses: weight under gravity, inertia in modes |

**An element's own axes.** x runs from `a` to `b`. z is the part of `up` square to the element, and `up` is global
+Z unless the element gives another (for an element along Z it is global +X). y = z × x. `roll`, in degrees, then
turns y and z about x. `Iy` resists bending that moves the beam along its z, `Iz` along its y. Every element's
result carries its `axes`, so nothing has to be guessed.

**What each solve returns.**

- `frame(model, { shear })` reads and checks the model, assembles and factorises it, and returns `{ statics,
  buckling, modes, combine, freedoms, nodes, loose, mechanisms }`. `shear: false` ignores the shear areas. `statics(model)`, `buckling(model)`
  and `modes(model)` do it in one call. A model with `loose: 'hold'` is solved even where part of it can move with
  nothing resisting (a frame in one plane on pinned feet sways out of that plane; a beam pinned at both ends spins on
  its axis): each such freedom is held, `loose` names it by node, `mechanisms` gives the way the frame moves there
  (each node's six, its largest movement 1: the portal's feet still and its top moving across its plane), and a solve whose loads would do work moving the
  frame that way is refused (`fea.frame.mechanism`, with `driven: true`). The modes count those freedoms free:
  each way that moves mass unresisted comes back as a mode of 0 Hz, marked `free: true`, and the rest are the
  frame's own, whichever freedom was held. They are the modes of `K + s M` (s the held frame's lowest eigenvalue),
  which has the same shapes as `K` against `M` with every eigenvalue raised by s. Buckling gives a factor of 0 when
  the loads lean the frame the way it is free (its squeezed members turning with it, `vᵀ B v > 0` for that way v,
  B the geometric stiffness's negative): the frame tips over under any share of its loads before anything buckles,
  and `tipped` names the freedoms. When the loads pull it back (a frame hanging from its pins), the factors are of the
  frame as it swings there, and `rests` names the freedoms. When the loads leave that way alone (a strut spinning on
  its axis), no factor depends on it. Where the loads pull the frame back by less than the axial forces alone tell,
  as the shears in its members push it over, the first factor may be less than is found. `least` is then the least it
  may be, and 0 where that is not found either: a frame is not shown to hold on a factor whose `least` is too low.
- `statics({ loads, gravity, masses, samples })`: `displacements` and `reactions` by node, each `[x, y, z, rx, ry,
  rz]` in global axes; `deflection: { most, node }`; and `elements`, each with its `length`, `axes`, the `ends`
  forces its nodes put on it (local axes), `axial` (its mean axial force, tension positive), and `along`: at each
  station `x`, the axial force `N`, shears `Vy` and `Vz`, torque `T`, moments `My` and `Mz`, and the movement `d`
  in global axes. The stations are `samples` evenly spaced (11) plus the points where each moment peaks, so `peak`
  (each quantity's largest value and where) is exact for the loads supported. `stress` is the largest
  `|N|/A + |My|/Wy + |Mz|/Wz` along the element, in MPa, where it is, and the bending part alone. Given other
  loads, it solves another load case on the same factorisation.
- `buckling({ count })`: `factors`, lowest first, and `modes`, each `{ factor, shape }`: the loads times the factor
  buckle the frame into the shape (by node, largest movement 1). `statics` is the solve it came from. The first
  factor is always quick; more of them cost more when slender members are in tension.
- `modes({ count })`: `frequencies` in Hz, lowest first, and `modes`, each `{ frequency, shape }` (and `free: true`
  on a mode of 0 Hz where the frame moves with nothing resisting).
- `combine(parts)`: many load cases that are sums of a few loads, for the price of the few. `parts` is
  `{ name: { loads, gravity, masses } }`, each solved once (nothing is taken from the model where one is left out), and
  a sum is how many times it takes each part, `{ weights: 1, push: -1 }`. `statics(sum, { samples })` gives what
  `statics` gives for the sum's loads. `soonest(sums)` gives the sum that buckles the frame soonest: `at`, its place in
  the list, its `factors` and `modes`, and how many `solves` and `tests` that took (`null` where no sum squeezes
  anything). Where sums tip the frame over, `tipping` gives their places. Where the loads of some sums alone hold the
  frame up one way, as it hangs from its pins, `resting` gives the places of those, and `least` the least that any sum's
  factor may be, where that is less than is found. Buckling is no sum of the parts, so it
  solves the sums that could be worst, and rules the rest out many at a time (Buckling many load cases, below).
  `under(sums, limit, { most })` gives every sum that buckles the frame at a factor under `limit`: `found`, each `{
  at, factor }`, one for each way they squeeze it, and apart from them those that tip it over (`tipping`) and those whose factor may be less than is found (`unsure`). It stops
  after `most` solves, and `whole` is false where it did.
- `sizing(model, o)`: each group of members given the lightest section from a list that meets limits on
  deflection, stress, buckling and frequency (below).
- `subdivide(model, pieces)` cuts every element into equal pieces. One element cannot bow between its own ends, so
  buckling and modes want members in pieces: a pinned column's Euler load is 22% out with one element, 0.8% with
  two and 0.05% with four. Statics is exact with one.
  An element with `whole: true` is left in one piece: a short rigid link does not bow, and cut up it is so stiff that
  a soft sway of the frame can be lost in the rounding.
  A load spread along an element goes with its pieces: the model's own, and one given to a solve of the cut frame by
  the name the element had before (each piece keeps the names it was cut from, as `cutFrom`).
  The pieces of `x` are `x/1`, `x/2` and on, and so are the nodes made in it. Where the frame has one of those names
  already, they are `x//1`, `x//2` and on, so no load, support or mass lands on what it was not meant for. A `cutFrom`
  that is no list of names, or that names an element still in the frame, is refused (`fea.frame.input`).

**Refusals.** What is wrong with a model is said by name before any solve, as an `Error` with a `code`: a node
that does not exist (`fea.frame.node`), an element of no length (`fea.frame.length`), a section property that is
not above 0 (`fea.frame.section`), a material (`fea.frame.material`), an `up` along the element
(`fea.frame.axes`), a joint or support it cannot read (`fea.frame.join`, `fea.frame.support`), a load or mass
(`fea.frame.load`, `fea.frame.mass`), nothing held (`fea.frame.unheld`), a mechanism (`fea.frame.mechanism`, with
`loose`: the freedoms nothing resists, by node), and buckling with nothing in compression
(`fea.frame.compression`). A node that every element end is pinned to has rotations nothing turns: they are held
still and reported as 0, and a moment put on one is refused. A key that the model, an element, a load, `frame()`'s
options or a solve's options do not have is refused too (`fea.frame.input`, with the nearest key it has as
`suggest`): `statics({ load: [...] })` for `loads` would otherwise solve the model's own loads, and a model with
`load` for `loads` would not move at all, which reads as a perfectly stiff frame. `frame()` takes `shear`;
`statics` takes `loads`, `gravity`, `masses` and `samples`; `buckling` `count`, `loads`, `gravity` and `masses`;
`modes` `count` and `masses`; and `statics(model, o)`, `buckling(model, o)` and `modes(model, o)` take `shear` as
well as their solve's.

**Buckling many load cases.** Eight loads that may each act either way are 256 cases. A frame's first factor is over λ
exactly where `K + λ Kg` still has a Cholesky factor. Kg only falls as any element is squeezed more: its geometric
stiffness is its axial force times a matrix that is never negative (a slope squared, added up along it). So take many
sums at once, and for each element the most that any of them squeezes it. Where the frame holds λ under that, it holds λ
under every one of them, and one test has ruled them all out. Where it does not, the list is cut in two at the element
that tells most, and each half is tested. A sum left by itself is solved. The sum to solve next is the one that comes to
the most in the shape of the worst so far (Rayleigh's quotient), so the worst is met within a few solves. Sums that
squeeze every element alike (loads that only bend the frame) are judged once. Two factors within a billionth of each
other count as the same, and the first in the list is given.

With `loose: 'hold'` a test also reads each way the frame moves unresisted, under the loads it tests. A way the loads
leave alone may stay held: no factor depends on it. A way they hold up (a frame that hangs from its pins) is not held
in the test, as the frame can buckle by swinging that way. Loads that lean the frame over rule nothing out: the list is
split.

**A frame that hangs.** Let V be the ways the frame moves unresisted (`K V = 0`) that the loads hold up, so that
`G = Vᵀ B V` is negative definite, with `B = −Kg`. As the frame buckles into a shape z it also gives along V, by
`c = −G⁻¹ Vᵀ B z`, which costs least. Put back in, that is the frame held still at those freedoms, with
`B − B V G⁻¹ Vᵀ B` for B: a plain buckling problem of full rank. Its factors are those that the frame tends to on ever
weaker springs there. The ways are judged together, as two that the loads each hold up can tip the frame over together.

**Units.** mm, N, MPa, rad, N·mm; springs in N/mm and N·mm/rad; masses in kg, densities in g/cm³, gravity in N/kg;
frequencies in Hz. In the modal solve stiffness is N/mm and mass kg. A newton is a kg·m/s² and lengths are mm, so
N/mm ÷ kg = 1000 s⁻²: the frequency is `√(1000 λ) / 2π`, with λ the eigenvalue of the stiffness against the mass
in kg. A test holds this against the textbook formula worked in SI units.

**Formulas.** Each bending plane of an element has the freedoms `[v1, θ1, v2, θ2]`, with L its length and ξ = x/L.

| What | Formula | Source |
|---|---|---|
| Shear parameter | `Φ = 12 E I / (G As L²)`, one for each bending plane; 0 with no shear area, which is Euler-Bernoulli's beam | Przemieniecki, eq. 5.116 |
| Bending stiffness | `E I / ((1 + Φ) L³) × [[12, 6L, −12, 6L], [6L, (4 + Φ) L², −6L, (2 − Φ) L²], [−12, −6L, 12, −6L], [6L, (2 − Φ) L², −6L, (4 + Φ) L²]]` | Przemieniecki, eq. 5.116 |
| Stretch and twist | `(E A / L) × [[1, −1], [−1, 1]]` and `(G J / L) × [[1, −1], [−1, 1]]` | Przemieniecki, chapter 5 |
| Shape functions | Deflection `N = [2ξ³ − 3ξ² − Φξ + 1 + Φ, L (ξ³ − (2 + Φ/2) ξ² + (1 + Φ/2) ξ), −(2ξ³ − 3ξ² − Φξ), L (ξ³ − (1 − Φ/2) ξ² − (Φ/2) ξ)] / (1 + Φ)`; the section's rotation `R = [6 (ξ² − ξ) / L, 3ξ² − (4 + Φ) ξ + 1 + Φ, −6 (ξ² − ξ) / L, 3ξ² − (2 − Φ) ξ] / (1 + Φ)` | Friedman and Kosmatka |
| Geometric stiffness | `P ∫ N′ᵀ N′ dx` for an axial force P, tension positive. With Φ = 0: `(P / 30 L) × [[36, 3L, −36, 3L], [3L, 4L², −3L, −L²], [−36, −3L, 36, −3L], [3L, −L², −3L, 4L²]]` | McGuire, Gallagher and Ziemian, chapter 9; Cook et al. |
| Consistent mass | `ρ A ∫ Nᵀ N dx + ρ I ∫ Rᵀ R dx` (the second term is rotary inertia). With Φ = 0 the first is `(ρ A L / 420) × [[156, 22L, 54, −13L], [22L, 4L², 13L, −3L²], [54, 13L, 156, −22L], [−13L, −3L², −22L, 4L²]]`; stretch and twist are `(ρ A L / 6) × [[2, 1], [1, 2]]` and the same with `Iy + Iz` for A | Przemieniecki, chapter 11; Cook et al. |
| A spread load w | End forces `w L / 2` and end moments `± w L² / 12`; the deflection between the ends adds `w x² (L − x)² / 24 E I + w x (L − x) / 2 G As` | Roark's, table 8.1 |
| A spring k or a release (k = 0) at an end | With s the sprung rotations: `K − K_s (K_ss + k)⁻¹ K_sᵀ`, and loads `f − K_s (K_ss + k)⁻¹ f_s`. Exact, and nothing is subtracted from a large number however stiff the spring | Static condensation: Cook et al.; member releases and semi-rigid joints: McGuire, Gallagher and Ziemian |
| Mass and geometric stiffness behind a spring or release | `Tᵀ M T` with `T = I − E_s (K_ss + k)⁻¹ K_sᵀ`: the beam's end follows its nodes as it would at rest | Guyan |
| Buckling | `(K + λ Kg) φ = 0`, Kg from each element's mean axial force in the static solve | McGuire, Gallagher and Ziemian, chapter 9 |
| Modes | `K φ = ω² M φ`, frequency `ω / 2π` | Przemieniecki, chapter 12; Bathe, chapter 11 (subspace iteration) |
| Forces along an element | From the forces F on end a and the spread load w: `N = −(Fx + wx x)`, `Vy = −(Fy + wy x)`, `My = −(My_a + Fz x + wz x² / 2)`, `Mz = −Mz_a + Fy x + wy x² / 2`: the part of the beam beyond x acting on the part before it | Statics |
| Stress | `abs(N) / A + abs(My) / Wy + abs(Mz) / Wz`, with `Wy = Iy / cz` and `Wz = Iz / cy` | Roark's, chapter 8 |

The matrix is stored row by row from each row's first non-zero to its diagonal, with the nodes ordered to keep
rows short (reverse Cuthill-McKee), and factorised by Cholesky. Buckling and modes use subspace iteration with the
small problems solved by Jacobi rotations; buckling first brackets its lowest factor between a shift that
factorises and one that does not, so factors of the loads reversed are never taken for it.

**Tested** against closed forms, each within 1%, most to rounding: a cantilever's tip deflection and rotation
with and without shear; a simply supported and a fixed-fixed beam under a spread load; a portal frame's sway and
foot moments by slope-deflection; a bar's twist; Euler's load for pinned-pinned and fixed-free columns (0.003% with
eight elements), and Engesser's with shear; the first frequencies of a cantilever and a simply supported beam
(0.02% and 0.04%); a heavy tip mass as one mass on a spring; a cantilever on a sprung joint, `P L³ / 3 E I + P L²
/ k`, a stiff spring against rigid and a soft one against pinned; the same cantilever along every axis and rolled;
a two-bar truss. Against this package's voxel solver on a cantilever three times as long as deep, the tip agrees
within 2.7% (the voxels are the stiffer: eight cubes through the depth, and a root clamped over its whole face).
A braced box of 50 beams (108 unknowns) solves statically in about 3 ms on a laptop.

**Limits.**

- Linear and small-displacement: stiffness does not change as the frame moves, and buckling is the linear
  (eigenvalue) kind, an upper bound on what a real, imperfect frame carries.
- Prismatic, straight members joined at their centroids: no tapers, no curved members, no offsets or rigid ends at
  joints.
- Torsion is St Venant's only: no warping stiffness, so an open thin-walled section twists more here than it
  would. No shear lag.
- Buckling is by bending under axial force: no torsional or lateral-torsional buckling, and bending moments do not
  enter the geometric stiffness.
- Joint springs are rotational and linear, at element ends; a joint's play, slip and preload are outside it.
- Stress is axial plus bending at the extreme corner, right for rectangular sections and extrusions and on the
  safe side for round ones; shear and torsion stresses are left out, as is anything local to a joint or a hole.
- Loads spread along an element are even along it; a load part-way along needs a node there. No temperature loads
  and no moved supports.
- Behind a spring or a release, mass and geometric stiffness are reduced as at rest (Guyan's reduction), which
  is why buckling and modes want members cut into pieces.

### Sizing: the lightest sections that meet the limits

`sizing(model, o)` chooses a section for each group of members (members that must match: a pair of rails, four
posts) from a list, so the frame meets its limits for the least mass, or the least cost where every choice gives
one. Each design is the same frame with its groups' sections, materials and rolls changed, solved under every load
case. A frame of tubes from a layout optimiser and a frame of extrusions from an assembly go through the same solver
and the same limits. Any option it does not take is refused by name (`fea.frame.input`).

```js
import { sizing } from '@rulecad/fea/frame';

const bar = (b) => ({ name: `bar ${b}`, section: { A: b * b, Iy: b ** 4 / 12, Iz: b ** 4 / 12, J: 0.141 * b ** 4, cy: b / 2, cz: b / 2 },
  material: { E: 70000, nu: 0.33, density: 2.7, strength: 205 } });
// a table: four 700 mm legs on pinned feet and a ring of rails 600 x 400 mm joined rigidly, its own weight
// and 20 kg at the middle of each long rail (nodes m1 and m2)
const [W, D, H] = [600, 400, 700];
const nodes = { f1: [0, 0, 0], f2: [W, 0, 0], f3: [0, D, 0], f4: [W, D, 0], t1: [0, 0, H], t2: [W, 0, H], t3: [0, D, H], t4: [W, D, H],
  m1: [W / 2, 0, H], m2: [W / 2, D, H] };
const { section, material } = bar(20), el = (id, a, b, of = id) => ({ id, of, a, b, section, material });
const model = {
  nodes,
  elements: [el('z1', 'f1', 't1'), el('z2', 'f2', 't2'), el('z3', 'f3', 't3'), el('z4', 'f4', 't4'),       // legs
    el('x1a', 't1', 'm1', 'x1'), el('x1b', 'm1', 't2', 'x1'), el('x2a', 't3', 'm2', 'x2'), el('x2b', 'm2', 't4', 'x2'), // long rails, in halves
    el('y1', 't1', 't3'), el('y2', 't2', 't4')],                                                          // short rails
  supports: { f1: 'pinned', f2: 'pinned', f3: 'pinned', f4: 'pinned' },
  gravity: [0, 0, -9.81],
  loads: [{ node: 'm1', force: [0, 0, -196.2] }, { node: 'm2', force: [0, 0, -196.2] }],
};
const r = sizing(model, {
  groups: { legs: ['z1', 'z2', 'z3', 'z4'], rails: ['x1', 'x2'], ends: ['y1', 'y2'] },   // by element id, or by `of`
  choices: [10, 15, 20, 25, 30].map(bar),
  limits: { deflection: [{ node: 'm1', limit: 1.7 }, { node: 'm2', limit: 1.7 }], stress: { margin: 2 }, buckling: { factor: 2, euler: 1 } },
});
r.groups[1];  // { name: 'rails', choice: 'bar 20', mass: 1.296, lighter: 'bar 15',
              //   governs: { limit: 'deflection', where: 'm1', value: 0.92, allowed: 1.7, broken: 1.51 }, margin: 1.84 }
r.groups[0];  // { name: 'legs', choice: 'bar 10', lighter: null, governs: null }: the lightest in the list meets them
```

| Part | Shape | Notes |
|---|---|---|
| `groups` | `{ name: [members] }` | Each member an element's `id`, or the member its pieces came from (`of`). Members in no group keep their sections |
| `choices` | `[{ name, section, material, mass, cost, roll }]` | `material` its own (the member's if left out), with `strength` in MPa for the stress limit; `mass` and `cost` per metre (mass from the area and density if left out); `roll` degrees added to the member's roll, the same section turned (a 20 x 40 on edge). A choice may also carry `profile` and `title` for the caller's own use (`profileChoices` gives both); any other key is refused by name (`fea.frame.input`), so a misspelt `mass` is not passed over |
| `only` | `{ group: [choice names] }` | The choices a group may take (all of them if left out) |
| `fits` | `(design) => [{ where, why }]` | Whether a design's choices go together, given each group's choice by name: what does not (a join between two groups that one's choice cannot make with the other's), empty where it fits. A design that does not fit is never solved |
| `ends` | `(design) => { [element id]: { a, b } }` | Each design's own end springs, given each group's choice by name: the element ends that change with it (a join's spring follows the size of the beams it joins), each end given in place of the frame's own, the rest kept. Asked once a design, for the frame alone: the others in a model list keep theirs |
| `limits.deflection` | `[{ node, limit, along, cases }]` or `[{ member, limit, from, to, along, held, cases }]` | mm, along `along` (gravity's direction, else the whole movement); a member between two distances from its start; `held` the distances from its start where it is held (mm), to measure its own bending: its movement less the line through its movement at the first and last of them (at the one, where there is one), so a short member hanging from a sagging one is not held to the other's sag; `cases` the load cases it holds in, by label (every case where left out) |
| `limits.stress` | `{ margin }` | Each member's peak `abs(N)/A + abs(My)/Wy + abs(Mz)/Wz`, times the margin, under its material's strength. Every choice a group may take needs a strength (its own material's, or the member's where it has none) and a section modulus (`cy` and `cz`, or `Wy` and `Wz`): one without is refused by name before anything is solved (`fea.frame.material`, `fea.frame.section`), as its stress could not be read and the lightest section would come back as meeting the limit |
| `limits.buckling` | `{ factor, euler }` | The whole frame's first buckling factor at least `factor` (members cut into `pieces`, 4); with `euler` (the effective length factor K) each grouped member in compression also carries `factor` times its force under `π² E I / (K L)²`, I the lesser second moment |
| `limits.frequency` | `{ Hz }` | The lowest mode at least this |
| `cases` | `[{ label, loads, masses, inertia, gravity, limits }]` | Load cases: `loads` and `masses` as `statics` takes them; `inertia` masses whose weight is already in `loads` and which ring in the modes only; `gravity` the case's own (`[0, 0, 0]` for a side push alone); `limits` the limits it is held to by name (every one where left out) |
| `parts` and a case's `sum` | `{ name: { loads, gravity } }` and `{ name: times }` | Loads each solved once a design, for cases that are sums of them: `{ label, sum: { weights: 1, push: -1 } }`, in place of the case's own `loads` and `gravity`. Loads that may each act either way make many cases of few parts. The result's `solves` counts what the designs took: `loads` solved, cases solved for their `buckling` factor, and `tests` that ruled out many at once |
| a model list | `[frame, ...others]` | The others are the same frame joined other ways (its joins rigid), same elements in the same order: each is held to the stress limit too |

**The search.** With few designs (`every`, 512, or `search: 'every'`), every design is ranked by mass and solved in
that order until one meets every limit, which makes it the lightest; a design is dropped at the first stage
(statics, then buckling, then modes) that breaks a limit. With more, `search: 'steps'`: from every group at its
lightest, each group looks up its list for the lightest heavier choice that cuts the worst limit's use (passing over
one that is heavier but weaker this way, a 30 x 30 after a 20 x 40 on edge), and the group that cuts it most for its
added mass steps up to it, until the limits are met (a choice that does not fit the others' takes them along: the
lightest design from there in which they fit); then each group, the heaviest first, steps down as far as the limits allow, until nothing moves. Steps
solve far fewer designs and land near the lightest, not always on it (a table in the tests: within a fifth).

**What set each choice.** A group's `governs` is the limit its next lighter choice breaks with the other groups as
chosen, the worst there by `broken` (its use of the limit, over 1). A choice of the same weight (the same section
turned) is not lighter. `margin` is how many times inside that limit the chosen design is. A group at the lightest
choice has no `governs`, and its margin is its own members' nearest check. Where the next lighter choice does not go
with the others' (`fits` lists something), that set it: `governs` is `{ limit: 'fit', where, why, lighter }`, and the
margin is its own members' nearest check. Where no design meets the limits, `ok` is
false and the result is the design that came nearest, with `worst` saying which limit it breaks and by how much.

**What the stress limit could not check.** A member outside every group keeps its own section and material, and it
is held to the stress limit too where it can be. One whose material has no strength, or whose section has no section
modulus (so no stress is read in it: a join's rigid link, a panel), cannot be; it is not refused, but it is named in
`unchecked`, once each (by the member its pieces came from), with why: `{ member: 'join 3', why: 'no strength and no
section modulus' }`. It is empty where every member was checked, and where there is no stress limit.

**Designs that fit.** With `fits`, only designs whose choices go together are solved: the steps start from the
lightest design that fits, found lightest first. Where none of the list's designs fits, sizing is refused
(`fea.frame.fit`, with the first thing that does not fit).

**Limits of sizing.** The geometry stays as drawn: a deeper section moves no node (its end springs change only
through `ends`), so joints that hang off a
member's face by its width keep their drawn offsets. The search is over the list given; it does not invent a section.


## Frame layout: which members, and how thick

`@rulecad/fea/layout` designs a frame of tubes or bars from nothing but its loads and supports: given a cloud of
candidate nodes, it chooses which members to put between them, and how thick each must be, so the frame carries
every load case to its supports with the least material. A bike frame, a roll cage or a space frame is mostly empty,
so it is better designed as members joined at nodes than as millions of voxels. The members are pin-jointed and each
is as thick as its worst case's force over the strength (fully stressed); the frame that comes out is then sized
from tubes that can be bought (`layoutFrame` and `sizing`), and its joints shaped by the voxel optimiser
(`layoutJoints`).

```js
import { layout, layoutFrame, layoutJoints } from '@rulecad/fea/layout';
import { sizing } from '@rulecad/fea/frame';

const r = layout({
  nodes: { A: [0, 300], B: [0, -300], C: [400, 0] },  // mm; or a grid: { from, to, pitch }, or both
  supports: { A: 'pinned', B: 'pinned' },              // or { x: true, y: true, z: false }
  loads: [{ node: 'C', force: [0, -1000] }],           // N; or cases: [{ label, loads }, ...]
  strength: 100,                                       // MPa; or { tension, compression }
});
r.volume;      // 8333.3 mm³: two bars of 8.33 mm², 833 N each
r.members[0];  // { id: 'B-C', a: 'B', b: 'C', length: 500, area: 8.333, forces: [-833.3], kind: 'compression' }
const steel = { E: 200000, nu: 0.3, density: 7.85, strength: 275 };
const tube = (D, t) => {                               // a round tube, D across and t thick, in mm
  const d = D - 2 * t, I = (Math.PI * (D ** 4 - d ** 4)) / 64;
  return { name: `tube ${D} x ${t}`, section: { A: (Math.PI * (D * D - d * d)) / 4, Iy: I, Iz: I, J: 2 * I, cy: D / 2, cz: D / 2 }, material: steel };
};
const tubes = [[8, 1], [10, 1], [12, 1], [16, 1.5], [20, 2]].map(([D, t]) => tube(D, t)); // the tubes you can buy
const f = layoutFrame(r, { material: steel });
const sized = sizing(f.model, { groups: { bars: f.members }, choices: tubes, cases: f.cases, limits: { stress: { margin: 2 }, buckling: { factor: 2, euler: 1 } } });
const joints = layoutJoints(r, { material: 's275' });  // [{ node: 'C', members, problem }]: a problem file for each joint
```

| Part of the problem | Shape | Notes |
|---|---|---|
| `nodes` | `{ name: [x, y] or [x, y, z] }` | Candidate nodes, mm (a list is named by place) |
| `grid` | `{ from, to, pitch }` | More candidates, every `pitch` mm across a box, named `"i,j"` or `"i,j,k"` by place; one within a hundredth of the pitch of a named node gives way to it. At most 20,000 nodes, and at most two million candidate members between them within `reach` (more would not fit in memory): a finer grid is refused at once, with a pitch that fits |
| `supports` | `{ node: 'pinned' or { x, y, z } }` | Which movements are held at each |
| `loads` or `cases` | `[{ node, force }]` or `[{ label, loads }]` | One load case, or several, each carried alone with the same areas |
| `strength` | MPa, or `{ tension, compression }` | Each member's force over its area stays within it: give the material's strength over your margin |
| `density` | g/cm³ | For the mass, kg |
| `joint` | mm | A joint's cost as a length of member (0): above 0, fewer and longer members |
| `reach` | mm | The longest candidate member |
| `avoid` | `[{ at, r, through }]` | Balls (circles, flat) no node or member enters; with `through: true` members may pass and only nodes are kept out |
| `plane` | `true` or `false` | A flat layout in x and y; left out, flat when every node and load is at z = 0 |

Options: `keep` (members thinner than this share of the thickest are left out of `members`, 1e-4; the volume counts
them), `start` (each node's nearest candidates in the first programme: 8 flat, 18 in space), `add` (most members
added a round), `adding: false` (every candidate in one programme), `tolerance` (1e-5).

**What comes back.** `volume` (mm³), `mass` (kg, with a density), `members` (thickest first: area, each case's force,
tension positive, and `kind`), `nodes` (those the members meet at, with the loaded and supported ones), `candidates`
(the ground structure's members), `programme` (how many the last programme held), `rounds`, `strain` (the largest
virtual strain of any candidate over its limit: 1 at most, which proves no left-out member would lower the volume),
`left` (the volume share under `keep`) and `virtual` (each case's virtual displacements by node, the programme's
dual). With several cases the areas are unique but the forces in a case may not be (a member thicker than one case
needs can carry more or less in it): `members[].forces` is one set the strengths allow. For the forces the built frame
will carry, solve it (`layoutFrame`, then `frame().statics`) and give them to `layoutJoints`.

**Handing it on.** `layoutFrame(result, { material, section, ends })` is the layout as a frame model, each member a
solid round bar of its area (or `section`), joints `'rigid'` (welded, the default) or `'pinned'`, a flat layout held
out of its plane at its supports, and `cases` as `sizing` takes them. `layoutJoints(result, { material, diameters,
forces, stub, cell, volume, nodes })` gives each joint (every node where two members or more meet, or those named) as
a problem file in the form `cad optimise` reads: a space round the node, each member a stub `stub` mm long (twice the
widest diameter), the stub carrying the most held (the frame beyond it) and the others loaded with their forces in
each case, plus any outside load at the node. A flat layout's joints are flat problems as thick as the widest tube.

**How it works.** Every pair of candidate nodes is a member unless it passes through a third node (two shorter ones
do the same), is longer than `reach` or enters an avoided ball. The least volume is a linear programme in the areas
and the forces; it is solved by a primal-dual interior point method, the normal equations' members' rows eliminated
first so the dense matrix is only the equilibrium rows (free freedoms times cases). The first programme holds each
node's nearest candidates. Its dual is a virtual displacement field; any left-out member it would strain past its
limit would lower the volume, so the most strained are added and the programme solved again, until none is. The
answer is then the least over every candidate (the `strain` figure is the proof), while the programme holds a few
percent of them.

| What | Formula | Source |
|---|---|---|
| The least volume | Least `Σ (l_i + s) a_i` such that `B q_k = f_k` and `−σc a_i ≤ q_ik ≤ σt a_i` in every case k | Dorn, Gomory and Greenberg; Hemp (several cases); Parkes (the joint cost s) |
| Equilibrium | Member i from node a to b, unit direction e: column `−e` at a and `+e` at b, so `B q = f` with tension positive | Statics |
| Standard form | `q = p − n` with p and n ≥ 0, and a slack per member and case: `a_i σt = p_ik + (σt / σc) n_ik + s_ik` (forces scaled by the largest load, lengths by the longest candidate) | Linear programming |
| The solver | Primal-dual interior point, Mehrotra's predictor and corrector; a pivot that has cancelled to a 1e-13 share of its own row's diagonal is made huge, so its direction solves as 0 (tested against its own row, as the diagonal spans many orders near the optimum). It stops when equilibrium, the members' limits and the gap between the primal and dual values are each within 1e-9 relative; a run that rounding still stalls short of that takes its best point if within 1e-6 | Mehrotra; Nocedal and Wright, chapter 14; Zhang (LIPSOL) |
| Adding members | A left-out member would lower the volume if `Σ_k max(0, σt b_i·u_k, −σc b_i·u_k) > l_i + s`, u_k the dual of case k's equilibrium | Gilbert and Tyas |
| Members through a node | From each node, only the nearest node in each direction | Gilbert and Tyas |

**Tested** against hand calculations, each to rounding: two bars to two pins (8333.3 mm³, 833.3 N each), the same
weaker in compression (12500 mm³), a tripod in space (5625 mm³, 375 N a leg), two load cases sharing areas (3000 mm³,
not the 4000 of each alone); and against Michell's closed form for a couple carried between two circles (Michell
1904: `V = 2 M ln(R / r) / σ`): never under it, 2.6% over with 16 nodes to a ring and 0.65% with 32, the excess
falling fourfold as the step halves (straight members where his spirals curve). Member adding gives the same volume
as every candidate in one programme, alone and with two cases. The 32-to-a-ring wheel (224 nodes, 23728
candidates) takes about half a second on a laptop; the bicycle frame example (`examples/bicycle-frame`, 61 nodes and 1242 candidates,
three cases) about 4 seconds.

**Limits.**

- Pin-jointed and plastic: each member is as thick as its force needs, with nothing for buckling or bending. Size the
  result (`layoutFrame` and `sizing`), which checks both.
- The node positions are fixed: a finer grid gives a better layout, slowly (the dense matrix grows with the free
  freedoms times the cases: a few thousand rows is the practical most).
- With several cases, the forces within a case may not be unique (above), and members of equal merit may share a
  load: a joint cost (`joint`) settles on fewer.
- A flat layout's members may cross without meeting (a node is needed where they cross to join them).
- The joints' problems carry the members' forces as point loads at the stubs' ends, held at one stub: the joint's own
  stiffness against the frame's is not modelled.

## Shared geometry and small solves

`@rulecad/fea/geom` holds the geometry and the small solves the kit's libraries share (gears, frames, flexures,
topopt and smooth take theirs from it), written once and tested on their own. Plain numbers and arrays, no
dependencies, for browsers and Node alike.

```js
import { pointInPolygon, signedArea, solve } from '@rulecad/fea/geom';

const plate = [
  [[0, 0], [10, 0], [10, 10], [0, 10]], // the outline
  [[3, 3], [7, 3], [7, 7], [3, 7]], // a hole: a loop inside another, either way round
];
pointInPolygon([1, 1], plate); // true
pointInPolygon([5, 5], plate); // false: in the hole
signedArea(plate[0]); // 100: positive, as the loop runs anticlockwise
solve([2, 1, 1, 3], [3, 5], 2); // Float64Array [0.8, 1.4]: 2x + y = 3, x + 3y = 5
```

- **Vectors:** `add2`, `sub2`, `scale2`, `dot2`, `cross2` (the z of the cross product), `norm2`, `unit2`, and the same
  in space ending in 3 (`cross3` a vector); `bounds(points)` is `{ lo, hi }`.
- **Polygons:** a polygon is one loop of `[x, y]` points (the last joins the first) or several, read even-odd, so a
  loop inside another is a hole. `signedArea(loop)` (positive anticlockwise), `anticlockwise(loop)`,
  `pointInPolygon(p, polygon)`, `pointWhere(p, polygon, tolerance)` (1 inside, 0 on an edge, −1 outside: a point on an
  edge may read either way in `pointInPolygon`), `rowCrossings(polygon, y)` (where a row enters and leaves it, as a
  raster is filled), `pointSegmentDistance(p, a, b)` and `segmentDistance(a, b, c, d)`.
- **Small solves:** matrices row by row in one array. `solve(A, B, n, { m, band, overwrite })` is Gaussian elimination
  with partial pivoting (m right-hand sides; a band, for a chain's matrix, gives the same answer with less work; null
  for a singular matrix); `invert(A, n)` is Gauss-Jordan (null for a singular one); `cholesky(S, n)`,
  `choleskySolve(L, b, n)` and `choleskyInverse(S, n)` factor a symmetric matrix, solving a direction it lacks as 0.

## Run it in a worker

A fine grid takes seconds to solve, and a page that solves on its own thread stops answering meanwhile.
`@rulecad/fea/worker` runs the heavy solves in a Web Worker:

<!-- no-run: a page's code: Web Workers are a browser's, not Node's -->

```js
import { grid } from '@rulecad/fea';
import { feaWorker } from '@rulecad/fea/worker';

const fea = feaWorker();
const g = grid({ nx: 100, ny: 10, h: 1 });
const r = await fea.analyse({ grid: g, density, material: { E: 2680, nu: 0.36 }, thickness: 5, fixed, loads: [load] });
const s = await fea.statics(model); // a frame of beams, as statics(model) from @rulecad/fea/frame
fea.close();
```

It offers `analyse`, and `statics`, `buckling`, `modes` and `sizing` from `./frame` and `layout` from `./layout`, each
as a promise of what the function gives. A grid as `grid()` makes it is sent as its size and made again in the worker.
A `backend` cannot be sent (it is code): the worker solves with the package's own. In Node, `./threads` spreads one
solve over several threads instead.

The worker starts at the first call and answers one call at a time, in turn. What a call is given is copied to it,
so it must be plain values, arrays and objects (no functions). A refusal comes back as an error with the same words
and code as the function's own. `cancel()` stops the worker at once: every call still waiting fails with the code
`worker.cancelled`, and the next call starts a new worker; `close()` does the same when the page is done with it.

The worker's module, `dist/worker.mjs`, is the package and everything it imports in one file, made when the package
is packed for npm, so it loads as published with no import map (a worker cannot use the page's import map, so a
module that imports another package by its name does not load in one as it is). It is found beside `worker.mjs`;
give `{ url }` if you serve it from somewhere else. Loaded from a CDN, the worker is started through a small module of
the page's own, as a browser starts workers only from the page's own site. It needs Web Workers: a browser, Deno or
Bun. In Node, call the package's functions directly.

## Sources

- Amir, Aage, Lazarov (2014). On multigrid-CG for efficient topology optimization. *Structural and Multidisciplinary
  Optimization* 49, 815–829.
- Andreassen, Clausen, Schevenels, Lazarov, Sigmund (2011). Efficient topology optimization in MATLAB using 88 lines
  of code. *Structural and Multidisciplinary Optimization* 43, 1–16.
- Bathe (2014). *Finite Element Procedures*, 2nd ed. K. J. Bathe, Watertown.
- Blevins (1979). *Formulas for Natural Frequency and Mode Shape*. Van Nostrand Reinhold.
- Cook, Malkus, Plesha, Witt (2002). *Concepts and Applications of Finite Element Analysis*, 4th ed. Wiley.
- Cuthill, McKee (1969). Reducing the bandwidth of sparse symmetric matrices. *Proceedings of the 24th National
  Conference of the ACM*, 157–172.
- Dorn, Gomory, Greenberg (1964). Automatic design of optimal structures. *Journal de Mécanique* 3, 25–52.
- Friedman, Kosmatka (1993). An improved two-node Timoshenko beam finite element. *Computers and Structures* 47,
  473–481.
- Gilbert, Tyas (2003). Layout optimization of large-scale pin-jointed frames. *Engineering Computations* 20,
  1044–1064.
- Guyan (1965). Reduction of stiffness and mass matrices. *AIAA Journal* 3, 380.
- Hemp (1973). *Optimum Structures*. Clarendon Press, Oxford.
- McGuire, Gallagher, Ziemian (2000). *Matrix Structural Analysis*, 2nd ed. Wiley.
- Mehrotra (1992). On the implementation of a primal-dual interior point method. *SIAM Journal on Optimization* 2,
  575–601.
- Michell (1904). The limits of economy of material in frame-structures. *Philosophical Magazine* 8, 589–597.
- Nocedal, Wright (2006). *Numerical Optimization*, 2nd ed. Springer.
- Parkes (1975). Joints in optimum frameworks. *International Journal of Solids and Structures* 11, 1017–1022.
- Przemieniecki (1968). *Theory of Matrix Structural Analysis*. McGraw-Hill.
- Timoshenko, Gere (1961). *Theory of Elastic Stability*, 2nd ed. McGraw-Hill.
- Young, Budynas (2002). *Roark's Formulas for Stress and Strain*, 7th ed. McGraw-Hill.
- Zhang (1998). Solving large-scale linear programs by interior-point methods under the MATLAB environment.
  *Optimization Methods and Software* 10, 1–31.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
