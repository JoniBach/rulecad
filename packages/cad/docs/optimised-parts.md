# Optimised parts

Part of [the `cad` reference](../README.md): `cad optimise`, the stiffest layout of a part for its loads, and the
analysis of a part you drew.

<!-- contents -->
**Contents**

- [Flat parts](#flat-parts)
- [Solid parts (3D)](#solid-parts-3d)
- [Analysis](#analysis)
<!-- /contents -->

## Flat parts

`cad optimise` finds the stiffest layout of a flat part: where to put a fixed amount of material so the part bends
least under its loads (topology optimisation, by @rulecad/topopt). A problem is a file in the project's `problems/`,
with numbers as expressions like an object's (schema: `schemas/problem.schema.json`):

```json
{
  "title": "A lever",
  "uses": ["m5", "printer"],
  "material": "pla",
  "thickness": 6, "cell": 1, "volume": 0.5, "filter": 2.5,
  "space": { "at": [60, 0], "size": [140, 40] },
  "keep": [{ "at": [0, 0], "r": 6 }, { "at": [120, 0], "r": 5 }],
  "avoid": [{ "at": [0, 0], "r": "m5.clearance / 2" }, { "at": [120, 0], "r": 2.3 }],
  "supports": [{ "at": [0, 0], "r": "m5.clearance / 2" }],
  "loads": [{ "at": [120, 0], "r": 2.3, "force": [0, -20], "case": "down" }]
}
```

- **The space** is where material may go (a circle `r`, a rectangle `size`, a polygon `points`, in mm, or another
  design's part, `{ "part": "blank.body" }`, taken as its section halfway up, holes open). **Keep**
  regions stay solid (bosses round bolts), **avoid** regions stay empty (the holes, clearances).
- **Supports** hold the material within `r` of a point (a bolt's hole); **loads** push on it, in newtons, each in a load
  case. Cases are optimised together, each by its weight in `cases` (0: analysed, not optimised for).
- **The material** is a rule set with `modulus` (MPa) and `poisson`: `pla`, `petg`, `al6061`, `al7075`, `s275`,
  `ss304`, `ti64` come with rulecad. Printed values vary: measure yours.
- **Settings:** `volume`, the share of the space to fill; `cell`, the grid (smaller is finer and slower: a 140 × 40
  grid takes about half a minute); `filter`, about the thinnest member, in mm. Left out, the filter is a cell and a
  half, and never under two of the project's printer's lines (the thinnest wall it lays solid): on an X1C's 0.42 mm
  lines that is 0.84 mm, which only takes over on cells under 0.56 mm.
- **At a design's anchors:** any region, support or load can take `"anchor": "plate.pivot"` in place of `at`: the
  anchor of another design in the project, where it is as that design is built (x and y of it in a flat problem; a
  cylinder lies along the anchor's axis unless it names one, and an anchor with a `rotate` points along its z turned
  by it, as an assembly reads it).

  The problem then follows the design: move the plate's pivot and the support, the boss round it and the result move
  with it. A design built from this problem can't be named (it would need the result to be built): name the part it is
  fixed to.
- **In an assembly:** `"in": { "assembly": "bench", "item": "plate" }` places the problem in an assembly of the
  project. Its coordinates are then the item's own, as that item's design draws the result, and two more kinds of
  region open up:
  - `"joint": "hinge"` in place of `at`, on any region, support or load: where the joint is, read the way an anchor
    is. When the item is one end of the joint, it is the item's own anchor for it, the same in every pose; otherwise
    it is where the joint's parent anchor stands in the pose.
  - `{ "sweep": "gate", "through": "swing" }` under `avoid`: an item (or `item.part`) moved through a joint's range,
    the other joints held at the pose, kept clear at every step. By default there are enough steps that no point of
    the part moves more than half a cell between two; `"steps"` sets them. A flat problem keeps clear of all of the
    part that lies within the plate's thickness about its middle plane (`in.z`, by default half the thickness, a plate
    drawn up from z 0): an arm dipping 1 mm into the plate's top is kept clear as surely as one through it.

    Its sections are taken up the plate no more than half a cell apart, and closer where a face leans, so together
    they cover it to half a cell; each distinct one is a region. A part passing over or under the plate, or only
    touching its face, is no obstacle; holes in a section stay open, and the design cuts each exactly. The assembly is
    read in its pose (`in.pose`, default the one it shows).

    While it is read, the item itself, and any other built from this problem, is drawn without a result (its problem
    variables set to `none`), so its design must draw something for `none`: a blank of the space will do. Change the
    assembly (a joint's range, a part's size) and the problem follows it, so the result is optimised again.
    `cad check <project>/<assembly> --sweep` then shows the part built from the result is clear through the swing.

    Refused by name: a sweep outside `avoid`, a sweep of the item itself, a joint that doesn't move the part against
    the item, a part that never reaches into a flat plate's thickness, and more than 360 default steps (give `steps`,
    or larger cells).
- **Or a stress limit instead of a volume:** `"stress": "pla.strength / 3"` (MPa) finds the lightest layout that keeps
  every cell's von Mises stress under it, which rounds off the sharp inside corners where cracks start. It takes about
  a thousand steps, each with two solves, so it's slower: give it a coarse cell first. Give supports and loads some
  area (a hole's edge, a pad), as stress where a load meets a point has no limit. Once it settles, it sharpens the
  layout until under a tenth of it is grey.

  `cad optimise` reports the peak stress against the limit, and the peak of the part as drawn (each cell solid or
  empty) at the cells' centres and at its surface, and where: the surface is what `min_safety` reads, and is higher in
  a member that bends. The limit is judged at the surface, away from the cells beside a support or load (within 3 mm,
  where stress on a few points reads higher the smaller the cells, said as the analysis says it).

  A part over it there is optimised again, up to twice, holding the cells' centres to a lower limit (so it may come
  out heavier, and take two or three times as long); if it is still over, `cad optimise` warns with the figure and by
  how much. Check the final part with an `analysis` on a finer `cell`: a sharp corner that's within the limit on the
  optimiser's cells can still be over it on finer ones.
- **Robust:** `"robust": true` optimises the design as made, a little thin and a little thick (eroded and dilated
  copies) together. With a stress or strain limit, the lightest layout that keeps it on all three; a mechanism, the
  layout whose worst copy moves its output furthest, and with a limit, optimised under it. `cad optimise` prints
  the copies' peaks (and a mechanism's copies' travels). About three times the solves. A sharp inside corner of the
  space still stays sharp; topopt's README has the figures.
- **A mechanism's strength:** with a stress or strain limit, `cad optimise` prints the push that takes the mechanism to
  the limit and how far its output moves then. Keep the push under it. It rests on the larger of two peaks: at the
  cells' centres, and at the surface of the part as drawn, which is the higher in a thin bar that bends. Leave room: on
  finer cells the same shape reads higher (topopt's README has the figures).

  A mechanism over its limit at its input force is warned of, with the push it may be given, and is not optimised again.
  One whose push is not joined to its output (stopped early, or its hinges still grey), or to a support, is given no
  push, and the warning says what is not joined. In `--json` these are `stress.within`, `stress.force` and
  `stress.travel` (null where no push is given).

  **A mechanism in one piece.** On coarse cells a mechanism is often joined only where cells meet at a corner, a hinge
  of no width, and the outline drawn from it may come apart there. A warning says so, with a limit or without, and gives
  the `"cell"` to try: a third of the filter's radius or less, such as `"cell": 0.5` for a 1.5 mm filter. A wider filter
  on the same cells is no way round it, as its hinges are stiff: a 3 mm filter on 1 mm cells mostly came out in pieces
  too.

  A mechanism in pieces is never within its limit, and the push it is given is for its cells, not for a part made from
  it. `cad check` refuses such a part as not held still. In `--json`: `mechanism.joined` (false when the part would not
  hold together), `mechanism.finer` (the cell to try, in mm) and `stress.within`.

  Small loose chips can be drawn beside a mechanism that is joined. A warning gives the size and place of each
  (`mechanism.loose`). Cut them out of the part: they carry nothing, and `cad check` finds any that are left. Until then
  `stress.within` is false. A loose piece that holds a support, or is as large as a bar the filter's radius wide and
  four times as long, counts as an arm the part lacks, and `joined` is false.

  A flat robust mechanism that its limit leaves in pieces on such fine cells is optimised again without holding the
  limit, which then only decides the push. `cad optimise` says when it did, and when that layout is in pieces too, so
  that a looser limit will not help. The two runs of a 40 × 20 mm part on 0.5 mm cells take two to four minutes.
- **A mechanism that barely moves:** one whose output moves less than 4 times as far as the optimiser's first step moved
  it is warned of (`mechanism.barelyMoves`).
- **A robust mechanism's steps:** up to 700 where `"steps"` gives none (another mechanism 300, or 500 for a solid). Its
  run ends only once its worst copy's travel has held still, which takes longer. Under a stress or strain limit it may
  not settle at any number of steps: raise them once, and if it runs out again take its figures as one run's.
- **Variants**, picked as `name:variant`, set variables that have a tweak range, as an object's do.

`cad optimise <project>/<problem>` runs it, reports how far each load case moves its load and the stiffness that
gives, and draws the layout in `.preview/`. The result is kept, keyed by everything it's made from, so it's only
worked out again when something it depends on changes.

`cad why <project>/<object>.<problem variable>` names what that is: the problem file, its rule sets and values, the
parts and anchors it reads (and the assembly, joints and sweeps), where its filter came from, and the file the result
is kept in.

Before it optimises, `cad optimise` (and `cad check`, for a design whose result is not kept yet) says what to expect:
the grid's cells, the most steps, and the time and memory it may take, from figures measured on an eight-core laptop
(`24 × 24 × 40 cells (23,040), up to 500 steps: expect about 43 minutes and 720 MB of memory`). A solid part can take
from half an hour to a few hours.

An optimisation a design's build needs (on `cad check`, or any command that builds it) is held to half the machine's
memory (`CAD_OPTIMISE_MEMORY`, in megabytes, sets another cap): it runs on one thread where the threads would hold
more, and past the cap it stops with `optimise.memory`, naming `cad optimise <project>/<problem>` to run it on its own
first; the check then reads the result that run keeps.

**Shipped results.** A project can carry its problems' results with it, so that a first check of a solid part need not
optimise it for hours: `projects/<project>/results/<problem>.json` (`<problem>.<variant>.json` for a variant), the
densities `cad optimise` found, packed, and the shape drawn from them (a few hundred kilobytes for a solid part). The
examples' showcase ships its three parts' this way.

When the workspace keeps no result for a problem, cad reads its shipped one, if it is for this very problem (every
value and rule figure it reads) and this cad's solver version, and takes it as one made here: its shape too, where it
was drawn with the problem's outline settings as they are now, else it draws the shape from the shipped densities.
`cad optimise` says `(from the project's shipped result, ...)`.

A shipped file that is for another problem (the problem has changed since), for another solver version, malformed,
more than 8 MB, behind a link or with a shape of more than two million triangles is not used: the run says why, and
optimises. On a check, a problem whose grid is past the memory cap is not read from a shipped file either (drawing its
shape holds memory by the cell too): `cad optimise` reads it.

A problem with a stress or strain limit, or a mechanism, is always optimised where it is used: its result holds a
report a shipped file does not keep. A results file comes from whoever made the workspace, as the designs do; the
checks of the part still run on the shape. `node scripts/shipped-results.mjs <project folder>`, in the rulecad
repository, makes a project's results again (for the problems its objects are built from by default); its test fails
when they no longer match, or when this cad would draw the twisted tube's shape otherwise.

A 3D result with a build direction is made printable before it's drawn: built up layer by layer from the bed, every
cell that nothing holds up (an icicle, a loose bit, a sheet hanging under an edge: whatever the optimiser's smooth
overhang filter let through) is emptied, with whatever rested on it; a bridge may run out half the printer's span, in
the optimiser's filter and in the cleaning alike, so a flat underside can open into holes that wide.

Kept regions always stay, and the optimiser is made to hold them up: a kept cell with nothing under it costs it as
much as the whole part's compliance. If there wasn't material enough to stand a kept region on, `cad optimise` says
how much of it is left hanging. Then the drawn surface is tipped back to the printer's overhang limit and any tip left
hanging in mid-air is lifted, and only the pieces that touch a support, a load or a kept region are kept (a few grey
cells away from the rest can close into a stray bit).

`cad optimise` says how many cells it emptied and pieces it dropped, and `cad check` tests the part for one piece and
nothing starting in mid-air.

`cad optimise <project>/<problem> --watch [port]` runs it afresh and serves a live view at `http://127.0.0.1:8090/`:
the densities as they change (a 3D part as a surface you can turn, and from three sides), a chart of its compliance
and how much it still changes, with a scrubber to look back at any earlier step, its run time and time left, the
machine it runs on, and a button that stops the run.

It shows the end for ten minutes after the run finishes. It listens on this computer only. To watch from elsewhere,
reach it through a private network such as Tailscale. The page answers only when it is opened by one of this
computer's own names (`localhost`) or by an address written out in numbers (`http://100.101.102.103:8090/`, a
Tailscale address), and only the page itself can stop the run: a web page from another site can't read the view or
press its button.

To open it by another name, such as a Tailscale name, give that name with `--allow-host`
(`--watch --allow-host my-laptop`; several names may be given, or one `--allow-host` with names separated by commas).

Every run is kept to watch again. `cad optimise` writes `.preview/<project>/<problem>-run.html`: the same page,
reading its steps from the file, so it opens with no server and can be sent to someone. Drag the slider or the chart
to any step. `cad preview <project>/problems/<problem>` (or the file's path) draws the result and writes that page.

A result made without its steps recorded (by building a design that reads it) shows its end and each step's
compliance; `cad preview <project>/problems/<problem> --fresh` runs it again to record the steps, and `--watch` shows
the run live. A 3D run shows its three views; the turning surface needs the live view.

A design uses it through a variable of type `problem`, which picks a problem by name:

```json
"problem": { "type": "problem", "value": "lever", "choice": ["lever", "lever:both", "none"] }
```

```js
export function main (v) {
  return extrudeLinear({ height: v.thickness }, v.shapes.optimisedOutline(v.problems[v.problem]))
}
```

A variant that sets the problem to `none` builds without optimising (`v.problems` then lacks it): a test rig drawn on a
plain base, or the parts a problem's regions name (`{ "part": "body:regions.mounts" }`), which must not need the problem
they feed.

`optimisedOutline` gives the outline as a 2D shape, its keep regions added and avoid regions cut exactly, so bolt
holes come out true.

## Solid parts (3D)

A problem whose regions have a z is solid. It has no thickness, and takes more kinds of region:
- **A box:** `size`.
- **A cylinder:** `r`, `length` and `axis`. It can be a teardrop: `"teardrop": "down"` for a boss, `"up"` for a
  hole. It gets a 45° point that way, so it prints. Up is the problem's `overhang` (+z when it's free), so the same
  problem prints either way up; `"+y"` and the like point it a fixed way. Along its axis, it has no point.
- **A ball:** `r`.
- **A named part of another design in the project:** `{ "part": "envelope.body" }`.

Supports and loads can be any region; a force has x, y and z. `"overhang": "+z"` keeps only material that prints
without supports standing that way up (a variable holding `"+z"` or `"none"` works too, so a variant can switch it).

A part made another way says so in place of `overhang` (one process to a problem; two are refused by name):
- **Milled:** `"mill": "+z"` (the tool cuts down from above). No undercuts: a cell is as solid as every cell between
  it and the tool. `cad optimise` says `milled from +z: no undercuts`, or counts the cells an avoid region or the
  space's own edge hides behind material. The `mill-3axis` rule set holds the walls, corners and pockets a 3-axis
  machine manages.

  `"tool": 2` is the end mill's radius (mm, at least a cell): no pocket narrower, every inside corner rounded to it,
  and `cad optimise` counts any cells still too narrow, in the design or in avoid regions (drill those holes). A flat
  (2D) problem milled from `+z` with a tool is a plate's profile cut through by an end mill.

  `"mill": ["+z", "-z"]` mills from several sides, a setup each: a cell stays only where no side's tool reaches it.
  `"mill"` can also name a variable holding `"+z"`, `"+z -z"` or `"none"`, so a variant switches it: the bench's
  `bench/lever:milled` is the lever cut from a 6 mm plate by a 4 mm end mill.
- **Cast or moulded:** `"cast": "+z"` for a mould drawn off one way, or `"cast": { "draw": "z", "parting": 6 }` for
  two halves drawn off both ways from a parting plane (mm along the axis; the space's middle when left out).
  `"draft": 15` (degrees) narrows the part towards the side it is drawn off: a wall steps a cell out every whole
  number of layers in 1 / tan(draft), so at least the draft, and `cad optimise` says the angle made (15° is a step
  every 3 layers, 18.43°).

  A draft too shallow for the grid (3° needs 19 layers) is refused by name: draw it on the finished part instead
  (`mould-injection`: a degree or so).
- **Printed in a metal powder bed:** `"overhang": "+z"` with `"voids": "refused"`. Powder left in an enclosed void
  can't be got out, so `cad optimise` fails with each void's volume and centre: open it with an avoid region (an
  escape hole, `dmls.escape_hole` wide) or allow voids. The `dmls` rule set holds the process's limits.
  `"voids": "prevented"` keeps every pocket open as the part is optimised (a virtual temperature, kept under a cap:
  an enclosed void runs hot); any a keep region walls in are still errors.

Any problem can give `"feature"`, the thinnest member it makes, mm: for a printed part `"printer.wall_min"`, the
printer's two lines (0.84 mm on the X1C). Where a cell is as wide, every member already is, and `cad optimise` says
the grid holds it; up to three cells across, members narrower go as it optimises; wider is refused with the cells that
would hold it.

Any of them can also be `"symmetry": { "mirror": "y" }` (mirrored across the grid's middle planes; `"turns": 2` or `4`
about `"axis"` for half or quarter turns) or `"extrude": "x"` (one section all along x, a part cut from a bar). A
mirror or turn that would swap the side the part is made from for its opposite is refused by name (a mould in two
halves parted at the middle may be mirrored across its draw).

`cad optimise` reports how grey every result is (`grey` in `--json`: the share of the design neither empty nor solid)
and warns when it is more than a tenth: the outline drawn is then a guess. A 2D section milled or cast across its own
plane often comes out so; give the problem in 3D or make it from another side.

`cad optimise` draws the result's four views in `.preview/`. A design builds the result with
`v.shapes.optimisedSolid(v.problems[v.problem], { ops: v.ops })`, which adds the keep regions and cuts the avoid
regions exactly. The surface is a big mesh, so set the object's `"engine": "manifold"`.

With `"overhang"` set, the surface is also made printable: downward bumps smoothing leaves are filled, so nothing
starts in mid-air (faces smoothing tips a little past the limit stay, unless `"outline": { "tip": true }` asks for
them to be tipped back: that is off by default, as tipping them leaves new low corners, which slice as islands).

An `analysis` of a solid part voxelises it on the problem's grid.

The surface is drawn with many small triangles, and `cad optimise` thins them by default: the surface stays within 0.1
mm of where it was drawn (a quarter of an X1C's print line), closed, with no more overhang and no new tips, and
`cad optimise` says how many triangles it had and has.

On the bracket bench's printable result that takes 75,592 triangles to 21,124 and 27.808 cm³ to 27.806 cm³ (34.48 g of
PLA at 1.24 g/cm³ either way, 0.003 g apart), a quarter of the size in a file or a link.
`"outline": { "reduce": 0.05 }` keeps the surface closer (31,154 triangles on the bracket), and
`"outline": { "reduce": false }` keeps every triangle it was drawn with.

A part prints in one orientation and is loaded in another. Draw it as it prints, and turn it back for its analysis:
`"rotate"` (degrees about x, then y, then z, as JSCAD's `rotate`) then `"move"` (mm) put it in the problem's frame.
Both take expressions, so a variant can lie the part down:

```json
"analysis": [{ "problem": "bracket", "rotate": ["0 - 90 * side", 0, 0], "move": [0, "0 - side * bench.bracket_h / 2", 0] }]
```

Grids in 3D are solved by multigrid, with the solver's products shared over the machine's cores. A 16 × 16 × 40 grid
(about 10,000 cubes) takes a second or two a step, a 32 × 32 × 40 one (41,000 cubes) about five seconds on an eight-core
laptop and a 40 × 40 × 48 one (77,000 cubes) about thirteen, so a whole optimisation of a few hundred steps takes from a
few minutes to an hour. Finer cells cost more than their number: each step's solve takes longer to settle too. The
result is kept, so it's worked out once.

## Analysis

Any flat part, optimised or not, can be checked under a problem's supports and loads. An object's `analysis` names
the problem, and optionally a limit:

```json
"analysis": [{ "problem": "lever", "max_deflection": 0.5, "volume": "target", "tolerance": 0.01 }]
```

`cad check` then reports, for each load case, how far the part moves its load, its stiffness (N/mm) and its peak
stress against the material's strength, and the part's volume and weight. With `max_deflection` a case that moves
further fails; with `volume` a part whose volume is further than `tolerance` (a share) from it fails. A picture goes in
`.preview/`. A twist (forces that add to nothing, such as four round a rim) has no direction to move along, so it's
reported as the angle the part turns through, in degrees, under its moment (N·m), and its torsional stiffness (N·m a
degree).

On the problem's own cells the analysis is quick and coarse. A solid part's cubes are filled by the share of each the
part takes up, so a wall between cell centres still counts, but thin walls on big cubes still come out too stiff when
they bend. To check a final shape, give the analysis a smaller `cell`:

```json
"analysis": [{ "problem": "bracket", "cell": 0.8, "min_safety": 3 }]
```

The part is then analysed on those cells and again on cells a quarter bigger. For each load case, `cad check`
reports:
- **Stiffness and its change (`fea.settled`):** under 5% from the bigger cells and it has settled; more, and the cells
  are too big. With `min_safety`, the peak stress must move under 5% too, as cells can be fine enough for the
  stiffness while the stress is still some percent out.
- **Members too thin for the cells:** a warning when more than 5% of the part lies in members under four cells
  thick (what an opening of two cells takes away), where a cell's stiffness is a rough figure: use a smaller cell.
- **Peak stress, where it is, and the safety factor:** against the material's strength (its weaker one across a
  print's layers, where the rule set has `strength_z`), and its fatigue strength where it has one. With `min_safety`,
  a case below it fails; a case whose factor is under 1 (the peak over the strength, so the part is predicted to
  break) that nothing fails, with no `min_safety` or one under 1, warns, and any other is information.

  The stress is read at the part's surface (`@rulecad/fea`'s surface stress), where bending puts its peak: within a
  few percent of beam theory on members four cells thick or more. (Read at the cells' centres, half a cell inside, it
  came out 10 to 30% low, and a PLA cantilever beam theory puts at 2.6 times under its strength passed `min_safety`
  3.) Peak stress at a sharp inside corner, or beside a support or load held at a few points, keeps rising as cells
  shrink, so read it with its change: give a corner a fillet, and a support or load the area it really acts on.

  When the peak is within 3 mm (and never under two cells) of a node a support holds or the case's load pushes, the
  finding says so (`values.beside`: `support` or `load`) and gives the peak away from every support and load too
  (`values.away`: its stress and where), which is nearer what the part reads when it is held over the face it really
  bears on: a PLA cantilever held at three points at its root reads 27 MPa beside them on 2 mm cells, where beam
  theory gives 15, and 14.7 MPa away from them.

  The peak beside the hold is still the one judged, against `min_safety` and for the warning without it, as the
  cautious figure.
- **Peaks in thin members (`fea.coarse-stress`):** a warning, with the problem and load case named, when a case's
  peak stress is in a member under eight cells through, where even the surface stress can be some percent out:
  check it on cells half the size.
- **The largest movement anywhere, and where.**

A report goes in `.preview/` (`<object>-report-<problem>.md`, and `.json`), with what the analysis doesn't cover. A
solid's analysis is kept in `.cache/analysis/`, so it runs once.

**Safety-critical parts.** A problem with `"critical": true` (a pedal, a lever, a bracket that holds people) marks
every part analysed under it as unverified, until a test or an independent analysis is recorded in the object:

```json
"verification": [{ "kind": "test", "date": "2026-11-02", "by": "J. Smith", "summary": "20 N straight down, three prints: 0.21 mm, 95 N/mm", "source": "results.json" }]
```

The analysis is a design aid, not engineering sign-off: anything that could hurt someone if it failed needs testing.
