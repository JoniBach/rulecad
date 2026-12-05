# Changelog: @rulecad/topopt

What changed in each release, for someone upgrading.

## 0.4.2: follows @rulecad/fea 0.5.0

### Changed

- Takes @rulecad/fea 0.5.0.

## 0.4.1: the virtual temperature sits with the solver

### Fixed

- `virtualTemperature`, which `model()` calls for `voids: 'prevented'`, and the two small rounding helpers the
  solver's refusals use, moved above the `// ---------- shapes from results ----------` line. Everything above that
  line decides the densities, and `@rulecad/cad` keeps an optimisation's densities by that code, so a change to the
  virtual temperature was not seen there and old densities were read.

For someone upgrading: nothing to do; the code is the same, only where it sits in the file. Results do not move.

## 0.4.0: dead code removed and documentation put back on its functions; the method of moving asymptotes written afresh from Svanberg's papers, so all of topopt is MIT; needs Node 22.13 or later, the version the kit is tested on

### Changed

- `lift()`, a function nothing called, is deleted (`settle()` fills downward bumps with `fill()`, and the comment
  above it now says so). The documentation of `discretise()` and of `model()` sat above other code, so editors and the
  generated types showed it on the wrong thing; each is now directly above its function. No printed size moves, and
  nothing a design or a check does changes.

- `mma`, the step the stress-limited, mechanism and vent optimisations take, is written afresh from Svanberg's
  published papers (his 1987 paper and his 2007 notes "MMA and GCMMA, two methods for nonlinear optimization"), in
  place of the code that followed his GPL-licensed MATLAB `mmasub.m` and `subsolv.m`. Its subproblem is now solved by
  the dual method of the 1987 paper, to the same answer the notes' own solver comes to. The whole package is now under
  the MIT licence: THIRD-PARTY.md, the note on the old code, is gone, and the README's Licence section says so.
  Versions 0.2.2 to 0.3.9 carried the old code: if you copied `mma` from one of those, take it again from this one.
- `mma`'s signature and its step are as they were.
- Stress-limited, mechanism and vent results differ, since each step comes out a little differently (by about 10⁻⁵
  of a cell's density) and the differences grow over hundreds of steps. Measured on topopt's own tests, before and
  after: the lightest cantilever under 40 MPa uses 50.7% of its space (51.5% before), under 20 MPa 77.3% (76.1%),
  robust under 20 MPa 91.1% (89.1%), each keeping its limit; the force inverter moves 1.65 (1.58); the PLA inverter
  1.87 mm (1.81), made a little thin 16.7 mm (0.92), made a little thick 0.017 mm (0.023), its peak at 10 N 7.7 MPa
  (12.1); robust, 2.56 mm (2.99) with its worst copy 1.50 mm (0.92); robust under a 0.15% strain limit it ends well
  under the limit (0.28 MPa against 4.03) but hardly moving, 0.008 mm (1.90). The vented twist is the same to seven
  figures. The README's L-bracket, lightest under 25 MPa, uses 37.5% of its space (39.4%), compliance 433 N·mm (426), peak 26.2 MPa on its cells (the same) and 37.8 MPa as made (36.6); its picture is redrawn. The mechanism figures are that sensitive with the old code too: given a volume of 0.300001 in
  place of 0.3, the old code moved the PLA inverter's output 0.30 mm, not 1.81, and its robust run under the strain
  limit 0.66 mm; the new code, at 0.300001 and 0.29999, 0.77 and 0.56 mm. The README's tables now give the new
  figures and say so. Stiffest-layout results (a volume, no stress limit, no mechanism, voids allowed or refused) do
  not change at all: they never used `mma`. The kit's examples and templates optimise only stiffest layouts, so no
  printed size of theirs moves.
- A stress-limited optimisation runs several times faster: the step's subproblem is cheaper to solve.
- Every optimisation's cached result is worked out again once, since cad's cache key includes topopt's code.

- @rulecad/topopt now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.3.9: topopt says where its method of moving asymptotes came from; the copies of the published MATLAB codes leave the repository

### Added

- A note, THIRD-PARTY.md, shipped with the package: `mma`, `subsolve` and `gauss` in topopt.mjs follow Krister Svanberg's MATLAB `mmasub.m` and `subsolv.m`, Copyright (C) 2006-2009 Krister Svanberg, which are under the GNU General Public License version 3 or later. The rest of the package is MIT. The three functions are being rewritten from his published papers; until then, treat them as possibly under the GPL if you reuse them. The README gains a Licence section saying the same. The code is unchanged: nothing a design builds, and no printed size, changes.

### Changed

- `reference/top88.py` and `reference/top3d.py`, Python copies of Andreassen and others' top88.m and Liu and Tovar's top3d.m that the tests' reference numbers were worked out with, are gone from the repository: top88.m's authors reserve all rights to it, and top3d.m's terms were not checked. They were never in the npm package, so nothing you install changes. The tests keep the same numbers, and their comments and the README now cite the original codes and papers and say the numbers were worked out with copies kept outside the repository. To work them out again, run the original MATLAB codes, which each paper prints in full. The two files remain in the repository's git history; nothing a design builds, and no printed size, changes.

## 0.3.8: robust stress limits and mechanisms

- Experimental: a robust mechanism under a stress or strain limit varies with the machine's floating point (within 2% of the limit to 5.7% over, and on one machine in more than one piece). The README says so and to check the drawn result.

- A robust mechanism under a stress or strain limit stops only once the design as made keeps to it (within 2%). Its travel could settle first, and where it stopped then rested on the machine's floating point: on Linux the design as made ended 9% over, on macOS within the limit.
### Added

- `robust: true` on a problem: the design is optimised as three copies, as made, eroded (a little thin, threshold
  0.7) and dilated (a little thick, 0.3). With a stress or strain limit and no output, the lightest layout that keeps
  the limit on every cell of all three (da Silva, Beck and Sigmund 2019): on the tests' cantilever at 20 MPa, made
  thin the plain layout peaks at 103 MPa, the robust one at 20.0 MPa, for 89% of the space against 76%. A mechanism
  maximises the worst copy's travel by the bound formulation (an extra MMA variable): on the PLA inverter the worst
  copy moves 0.93 mm against 0.023 mm. A robust mechanism with a stress or strain limit is optimised under it on the
  three copies (limits relaxed by density cubed; cells at supports, input and output not limited): at 0.15% the
  design as made peaks at 4.03 MPa against 4.02 MPa, where the plain layout peaks at 12.1 MPa. Refused by name with a
  volume alone, or a value other than true or false.
- `result.stress.copies` (`eroded`, `dilated`): every lightest layout's and every limited robust mechanism's copies'
  peaks. `result.mechanism.copies`: every mechanism's copies' travels.
- `densityFilter(size, radius, { pad })`: with pad, cells past the grid's edges count as empty (Clausen and
  Andreassen 2017). A robust mechanism uses it, and keeps the cells at its supports, input and output solid.

### Fixed

- The stress limits' gradient was projected at the design's threshold for every copy; it now uses the copy's own
  (no effect before: only the design as made was ever limited).

### Not done

- The L-bracket's inside corner still stays sharp (issue 39): robust, on 1.6 mm cells, its peak as made is 27.5 MPa
  against 25. Limiting cells at their corners or Gauss points empties the corner cell but takes 68 to 76% of the
  space and does not settle; not built in. The README has the figures.
- A limited robust mechanism's dilated copy can end over the limit (66% over on the inverter at 0.15%).

## 0.3.7: tool radius, draft, several sides, voids prevented, the thinnest member
### Added

- `tool` (mm, with `mill`): a flat end mill's radius. `toolFilter` closes each layer across the tool's axis by a disc
  that size, so no pocket is narrower than the tool and every inside corner seen from it is rounded to its radius. In
  2D, `mill: '+z'` with a tool cuts a plate's profile through along z. Refused by name under a cell, or without mill.
- `mill: ['+z', '-z']`: milled from several sides, a setup each; a cell stays only where no side's tool reaches it.
  A side given twice is refused by name.
- `draft` (degrees, with `cast`): the part narrows towards the side it is drawn off, a step out every whole number of
  layers in 1 / tan(draft). Refused by name outside 0 to 45 degrees, or where the grid is too shallow for one step.
- `voids: 'prevented'`: enclosed voids prevented as the part is optimised, by the virtual temperature
  (`virtualTemperature`, Liu and others 2015) kept under a cap.
- `feature` (mm): the thinnest member, held by an opening filter (`featureFilter`) of up to three cells across;
  nothing to do where a cell is already as wide; wider is refused by name with the cell size that holds it (a third
  of the feature, rounded up so the size asked for passes) or the feature the grid holds (rounded down).
  `featureCells(feature, h)` and `thin(grid, density, { radius })` give the ball and the cells in narrower members.
- `undercuts(grid, density, { from, tool, draft })` also counts what a tool of a size, or a draft, could not make.

### Fixed

- An empty cell no longer crashes the optimality criteria's update.
- A tool under a cell is refused with cells no bigger than the tool, rounded down (to the nearest, 1.237 mm asked
  for 1.24 mm cells, still too big).

## 0.3.6: fewer triangles, problems in 2D from a part
### Added

- `reduce(mesh, { tolerance, lo, hi, overhang })`: a closed surface with fewer triangles. Edges are collapsed
  cheapest first by quadric error (Garland and Heckbert 1997), each corner kept within `tolerance` mm of the planes
  it came from; a collapse that would open, pinch or fold the surface is refused, corners on the grid's faces stay on
  them, and with `overhang` no collapse adds area past the printer's limit or leaves a new tip. Refused by name with a
  tolerance that is not a distance above 0. On the bracket bench's printable result, 0.1 mm took 75,592 triangles to
  21,124 with the volume within 0.01%.
- A part's mesh can be a region of a flat (2D) problem: `{ triangles, flat: true }`, its section halfway up.
- The docs site runs the MBB beam live in the browser, in a worker, with this package's own code.

## 0.3.5: stress-limited optimisation
### Added

- `strain`: a strain limit in place of `stress` (0.02 is 2%), times the material's E. Both at once is refused.
- A mechanism (a problem with an `output`) given a stress or strain limit is optimised as before, then checked at its
  input force: `result.stress` gives its peak (MPa, in cells at least half solid), the limit, and the input force and
  output travel that take the peak to the limit (the part is linear, so both scale with the force). With `strain`, the
  peak and limit as strains too. Optimising a mechanism under the limit is still to come.

### Changed

- A problem's `volume` is optional in its type, as it already was with a stress limit.

## 0.3.4: process filters
### Added

- `symmetry: { mirror, turns, axis }`: the same either side of the grid's middle planes (mirror `'x'`, `'xy'`, ...)
  and each half or quarter turn about its middle (turns 2 or 4; a quarter turn needs a square grid across its axis).
- `extrude: 'x' | 'y' | 'z'`: one section all along an axis, a part cut from a bar or plate of the profile.
- `mill: '+z'`: milled from that side, so no undercuts: a cell is as solid as every cell between it and the tool.
- `cast: '+z'` or `cast: { draw: 'z', parting }`: cast in a mould drawn off one way, or in two halves drawn off both
  ways from a parting plane (mm along the axis; the space's middle by default). The spec holds the plane's layer.
- `tieFilter`, `drawFilter`: the filters themselves. `undercuts(grid, density, { from, parting })`: the empty cells a
  tool or mould half could not reach. `voids(grid, density)`: enclosed empty pockets (powder a powder bed print can't
  lose, a casting's trapped core), each with its volume and centre.
- `grey(density, passive)`: the share of the design cells neither empty nor solid (between a tenth and nine tenths).
- A problem with two of overhang, mill and cast is refused, as is a mirror or turn that swaps the tool's side, the
  draw or the build direction for its opposite, or a quarter turn that moves it onto another axis (a mould in two
  halves parted at the grid's middle may be mirrored or half turned across its draw).

No existing result changes: a problem with none of the new fields is optimised exactly as before.
