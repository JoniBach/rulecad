# Changelog: @rulecad/fea

What changed in each release, for someone upgrading a workspace.

## 0.3.0: the stress at a part's surface, and a warning where the grid is too coarse to read it

### Added

- `analyse()` returns `surface`: each solid cell's von Mises stress at the part's surface, beside `stress`. `stress` is read at each cell's centre, half a cell inside the part, so where the part bends it reads the peak stress low by about one cell's share of the member's depth: 27 to 30% low at the four cells through that the README recommends, 10% at ten. `surface` comes within 2% of beam theory from four cells through, in 2D and 3D. Read a part's strength from `surface`.
- `surfaceStress(g, u, modulus, nu, density)` gives the same reading for any solution, with each node's value as well as each cell's.
- `analyse()` returns `findings`: a warning (`fea.coarse-stress`, in the kit's shape `{ level, text, code, values, at, box }`) for each load whose peak stress is in a member under eight cells through, where even the surface reading can be a few percent out.
- The README's grid-fineness table now says how far each stress reading is out at each number of cells through the depth.

### Changed

- The package's tests compare a cantilever's tip with beam theory including shear (Timoshenko's), and no longer check a field (`converged`) that `solve` never returned.

Upgrading: nothing changes for existing results. `stress`, `u`, `compliance` and `deflection` keep their values; `surface` and `findings` are new. A check that judges strength from `stress` reads low: move it to `surface` (the kit's own checks move in the next release). No printed size changes.

## 0.2.14: motor reactions, racking and joins in frame sizing
### Added

- `frame().mechanisms`: for each freedom a held frame (`loose: 'hold'`) holds, the way the frame moves there with
  nothing resisting, as each node's six, so a caller can say how it moves (a portal tipping over out of its plane)
  rather than name a freedom at a node.
- `sizing({ fits })`: a function of each group's choice that lists what does not go together (a join one profile
  cannot make with another). Designs that do not fit are never solved; a group whose next lighter choice does not fit
  says so (`governs.limit: 'fit'`, with where and why); none fitting is refused (`fea.frame.fit`).
- `sizing` cases take their own `gravity` (a side push alone) and `limits` (the limits they are held to), and a
  deflection limit takes `cases`, the load cases it holds in: a racking sway held under a push alone.

## 0.2.13: frame layout optimisation
### Added

- `@rulecad/fea/layout`, a new entry: `layout(problem)` finds the least-volume pin-jointed frame that carries the
  loads to the supports, choosing members from every pair of candidate nodes (a ground structure) and giving each its
  area. It solves the plastic layout programme by an interior point method and adds members a few at a time where
  the solution's virtual strains say they would help (Gilbert and Tyas 2003), so it proves the least volume over
  every candidate while holding a small share of them. Several load cases share one set of areas; strengths may
  differ in tension and compression; a joint can be given a cost as a length of member (fewer, longer members);
  balls can be kept clear of nodes and members, or of nodes only (`through`, a wheel the stays straddle). Flat
  layouts (every node and load at z = 0) and layouts in space.
- `groundStructure(nodes)` (the candidates, less members through a third node) and `nodeGrid({ from, to, pitch })`.
- `layoutFrame(result, { material })`: the layout as a frame of beams with its load cases, for `sizing` to pick each
  member from tubes that can be bought. `layoutJoints(result, { material })`: each joint as a problem file for the
  voxel optimiser, the members as stubs carrying their forces in each case (the layout's, or the sized frame's).
- Refused by name (`fea.layout.input`, `node`, `support`, `load`, `strength`) before any maths, and
  `fea.layout.unstable` when the programme has no answer. A load may name its node by number, as nodes given as a list
  are named by place.
- The interior point method stops at a relative error of 1e-9 in equilibrium, the members' limits and the gap. Its
  factorisation drops a pivot only when it has cancelled to a 1e-13 share of its own row's diagonal, not of the
  largest: near the optimum the diagonal spans many orders, and the old test also dropped the sound small pivots of
  lightly loaded joints, so equilibrium stalled short of 1e-9 and some solvable problems in space with several cases
  were refused as unstable. As a last guard, a run that still stalls keeps its best point and answers if that point
  is within 1e-6.

## 0.2.11: frames held, sized and their modes said (Frames 3)

### Added

- `frame(model, { loose: 'hold' })` holds each way a frame could move that nothing resists and its loads do not push,
  names it in `frame().loose`, and refuses a solve whose loads would move the frame that way. The default is unchanged.
- Modes and buckling on a held frame count the held ways as free: a way the frame moves mass with nothing resisting is
  a 0 Hz mode marked `free`, and a frame its squeezed members lean further over tips at factor 0 (`tipped`).
- `sizing()`: the lightest section for each group of members that meets limits on deflection, stress, buckling and
  frequency in every load case, by trying every design where there are few, else by steps; each group says the limit
  that set it.
