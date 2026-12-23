# Review unit: the "prints without supports" claims of rulecad's generated geometry

Files finished: fixings holes.mjs, seats.mjs, threads.mjs, bolts.mjs, draw.mjs (read fully, all exercised);
shapes features.mjs, shapes.mjs, seats.mjs, enclosure.mjs (read, exercised); gears core solids, worm.mjs (read the
solid and printable code, exercised); motors mount/bore (read, exercised); flexures (11 shapes exercised, code skimmed).

## Assessment

The generated hardware is, on the whole, genuinely print-aware, and the numbers back that up. I cut every fixings
cutter from a block in its documented print pose, M2 to M8, in three poses: 315 cases. 234 are clean on both checks.
22 more are bridges within the x1c's 5 mm. 48 are refusals the kit gives on purpose, with a clear reason: threads finer
than the x1c prints, and heads or nuts a size is not made with. Every printed thread is clean on both checks: ISO
metric M6 to M12, unified 1/4-20 and 3/8-16, trapezoidal Tr8x2 and T8, external and internal, standing and lying on
a flat. So are seven printed bolts (all five head forms) and six threaded nuts. The laid-back flank is the best piece
of print engineering in the kit: with flanks: 'standard' the same threads overhang 60 to 74 degrees, and with the kit's
default they never pass 45. Spur, internal, rack and bevel gears are clean, and so are the planar flexures, the tube
four-bar and the lattice block.

What holds the promise back is at the edges, and in the judge. A clearance hole or counterbore going up from the bed
that is shorter than the part ends in a flat roof (9.1 mm at M8), and its finding still says "prints as drawn". The
worm is drawn standing, with 70-degree flanks, and nothing checks it. The NEMA 17/14 mounts have no pose that prints
clean once screws are counterbored. Three shapes seats end in flat roofs when they go up from the bed. And
@rulecad/printcheck, the kit's own check, passes two kinds of real overhang: a ring-shaped ceiling round a hole (a
counterbore opening on the bed) and a short steep lean (a 75-degree collar 1.15 mm deep). Many of the JSCAD-built
solids are not strictly manifold.

## Method

Harness: scratch/gap-print-without-supports-claims/lib.mjs. Each feature is cut
from (or added to) a block in its documented print pose, with the booleans done in Manifold (manifold-3d 3.5.4), then
checked twice:
1. @rulecad/printcheck `check(tris, x1c)`, with the x1c values bed 256, overhang 45, layer 0.2, support_gap 0.2,
   bridge 5, line 0.42, print_gap 0.3 and foot 0.15. Every non-pass finding is recorded.
2. An independent slicer (`slice` in lib.mjs). Manifold `slice(z)` is taken at each 0.2 mm layer's mid-height, and
   three things are measured. "Steps": each layer minus the layer below grown by 0.2 + 0.02 mm, which finds bridges,
   ledges, mid-air starts and short steep leans. "Slopes": each layer minus the layer 5 below grown by 1.02 mm, which
   finds a surface past about 48 degrees over 1 mm. "Islands": a region that touches nothing in the layer below.
   Regions narrower than 0.05 mm inscribed are dropped as faceting. Manifold status and the piece count are recorded.
   For meshes Manifold cannot read, a triangle-soup slicer (`soup`) was written and checked against Manifold on the
   worm (identical: 222.4 mm2 of steps). It does not chain the kreslingTube mesh, though (13,594 open chains), so
   that one rests on printcheck alone.
Calibration (00-calibrate.mjs): a 44-degree wedge is clean on both. At 48 degrees printcheck passes and the slicer
shows a 0.09 mm slope. At 50 degrees both flag (printcheck: 71 mm2 sliced overhang; slicer: 0.17 mm slope); 55 and 60
degrees: both flag. The per-layer step reads 0.06 mm at 55 degrees and 0.13 mm at 60 degrees (angle is about
atan((0.22 + step) / 0.2)). A round 6 mm hole across a block: both flag its top. An 8 mm slab bridge: printcheck says
"8 mm bridge"; the slicer finds a 7.56 mm step.
References: 45 degrees from vertical and a 5 mm bridge are the x1c rule set's own figures (packages/rules/x1c.json).
The thread profiles were checked by the fixings unit against ISO 68-1 and ISO 2904; I checked only how they print.

## Catalogue results (logs and JSON in the scratch folder)

| Family | Cases | Clean on both | Bridges within 5 mm | Needs supports / flagged | Refused by the kit | Other |
|---|---|---|---|---|---|---|
| fixings cutters M2-M8 x 3 poses (01-fixings.mjs) | 315 | 234 | 22 (hex pockets across M2-M5, nut traps) | 4 (hex and lock pocket across, M6 and M8: 5.4-7.2 mm bridge) | 48 | 7 countersinks across: cutter not manifold |
| threads, 8 thread families x 5 poses (03-threads.mjs) | 40 | 32 (all kit defaults) | - | 8 controls with flanks: 'standard' (60-74 degrees) | M2-M5 refused on x1c | T8 lying: one 0.0 mm2 speck |
| printed bolts, threaded nuts | 13 | 13 | - | 0 | - | - |
| shapes seats/features/enclosure (05-shapes.mjs) | 28 | 12 | 4 (vents, wallOpening, a pocket roof whose hole is cut separately) | 3 (plainBearing, lm8uuPocket, bearingSeat through: flat roofs up from the bed) | - | 9 not manifold (checked by printcheck on JSCAD's mesh, 06-shapes-jscad.mjs) |
| gears (08-gears.mjs) | 17 | 11 | - | 2 worms (70-degree flanks); 4 helical with bed chamfer (57-63 degrees, second layer only) | 1 (undercut bevel) | - |
| motors mount, 7 motors x counterbore x 2 poses (10-motors.mjs) | 28 | 19 | - | NEMA17/14 as drawn (16.6 mm bridge); counterbored flipped (1.0 mm ring ledges) | - | JSCAD union not manifold |
| flexures (12-flexures.mjs) | 11 | 3 strict (leaf, tubeFourBar, latticeBlock by soup) | - | kreslingTube: printcheck warns | - | 8 not manifold |

Time: about 0.5 to 2 s per fixings case and 2 to 9 s per gear.

## Findings

### F1 (high, reproduced) A "through" hole or counterbore going up from the bed that is shorter than the part ends in a flat roof, and its finding says it prints
- Where: packages/fixings/holes.mjs:119-136. A clearance kind is through by default (`blind: false`), so `point` is 0,
  `inPart` checks only blind holes, and `hole.printable` says "a round hole prints as drawn". The same happens in
  seats.mjs:64-72 for a counterbore with `length`.
- Repro (18-short-through.mjs): `hole('M8', { into: '+z', depth: 10, thickness: 24 })` cut from a 24 mm block. The
  finding is "pass going up from the bed, a round hole prints as drawn". printcheck: `warn print.bridge: 9.1 mm bridge
  at z 10.2 ... needs supports`. `counterbore('M8', { into: '+z', length: 14, thickness: 24 })` reports "pass ... the
  seat ends in a 45 degree cone ... nothing spans", and printcheck says `9.1 mm bridge at z 14.2`. At M3 the roof is a
  3.05 mm bridge, which prints.
- Impact: an agent or maker who asks for a 10 mm hole up from the bed in a thicker part gets a pass and a roof wider
  than the printer bridges, from M5 up. The kit knows the thickness (it was given) and says nothing.
- Fix: when through and the depth (or length) is less than a given thickness, or when no thickness is given going
  +z, either end the cutter in the 45-degree point the blind hole already gets, or refuse by name. Make the finding say
  which.

### F2 (high, reproduced) printcheck passes a ring-shaped ceiling round a hole, such as a counterbore that opens on the bed
- Where: packages/printcheck/printcheck.mjs, the flat-underside bridge measure (about lines 140-200). The bridge is
  "the widest circle that fits in the underside, measured to the edges held up", and the circle may span the hole.
- Repro (11-annulus.mjs): a block with a through hole and a wider seat opening on the bed.

  | Seat over hole | Ring width | printcheck | Slicer step |
  |---|---|---|---|
  | 6.4 over 3.5 (M3) | 1.45 mm | all pass | 1.23 mm wide |
  | 10.4 over 5.6 (M5) | 2.4 mm | all pass | 2.17 mm wide |
  | 14.4 over 9.1 | 2.65 mm | "5.3 mm bridge" | 2.42 mm wide |

  The ring's inner edge is held by nothing. A slicer either bridges it across the whole seat (6.4 or 10.4 mm) or
  lays it as a ring of cantilever lines.
- Also seen: in 10-motors.mjs, a NEMA 17 mount flipped with `counterbore: true` gives printcheck "pass", while the
  slicer finds 1.03 mm ring ledges at z 3.1.
- Impact: printcheck is the kit's referee. It passes the classic counterbore-on-the-bed defect at the screw sizes
  makers use most (M3, M5), and so does every design that leans on it (cad check, the motors mount).
- Fix: treat an underside's edge on a hole in it (an inner loop of the region) as free. Measure the span as the
  region's width from its held outer edge to its free inner edge (a ledge), or as the whole seat's width if it is
  bridged.

### F3 (high, reproduced) The worm is drawn standing with 70-degree flanks, and no finding or check covers it
- Where: packages/gears/worm.mjs:44-72 (`worm`: "the thread along z"). gears' `printable()` (core.mjs:537-538)
  refuses anything but external, internal and rack. The README ("Worms and bevel gears") gives no print pose.
- Repro (08-gears.mjs): `worm({ module: 1, starts: 1, length: 20 })` gives printcheck `warn print.overhang.sliced:
  94.3 mm2 ... needs supports`, and the slicer finds 99 step regions, 222 mm2, a per-layer step of 0.33 mm (about 70
  degrees). `worm({ module: 1.5, starts: 2, length: 24 })`: 330 mm2 and about 69 degrees.
- Impact: "Gears that print" (README.md:47) is not true of the worm. A maker prints it as drawn and gets drooping
  lower flanks. fixings' threads solve the same problem by laying the lower flank back to 45 degrees.
- Fix: either lay the down-facing flank back, as threadModel does (`flanks: 'printed'`), or draw it lying on a flat.
  Give `printable()` a worm kind that says which.

### F4 (medium, reproduced) Motors: the NEMA 17 and NEMA 14 mounts need supports as drawn, and once counterbored they have no clean pose
- Where: packages/motors/motors.mjs:271-300. The boss pocket opens at z = 0 with a flat roof, and the counterbores go
  down from the top. mountModel gives no print finding at all.
- Repro (10-motors.mjs): plate 6 mm, all 7 motors, with and without counterbore, as drawn and flipped. NEMA 17/14 as
  drawn: printcheck `16.6 mm bridge at z 2.4`, slicer step 8.06 mm. Flipped, no counterbore: clean. Flipped with
  counterbore: the six screw seats open on the bed as 1.03 mm ring ledges (slicer; printcheck passes them, see F2).
  28BYJ-48 as drawn: a 1.58 mm ring step round the shaft hole; flipped with counterbore: 1.23 mm. Servos and the
  brushless motor are clean.
- This adds to journey-libraries' note (one motor, as drawn): it holds for both NEMA sizes, and counterbores remove
  the only clean pose.
- Fix: give the boss pocket a 45-degree conical roof (bearingSeat's +z form). When counterbore is set, use fixings'
  +z counterbore (the cone) on the bed side. Add a `mount.printable` finding that names the pose.

### F5 (medium, reproduced) Three shapes seats going up from the bed end in a flat roof by default
- Where: packages/shapes/seats.mjs:150-158 (plainBearing, and pulleyBore through it). With `through: false` (the
  default) the bore is a plain `tear` with a flat end. seats.mjs:205-213 (lm8uuPocket +z): the rod's clearance ends
  2 mm on, flat. seats.mjs:77-99 (bearingSeat +z through): the relief runs only `relief` past the ledge. features.mjs:1-2
  says these are "drawn so they print without supports in the part's print orientation".
- Repro (05-shapes.mjs, 50 x 50 x 30 block): `plainBearing(8, { length: 20, into: '+z' })` gives printcheck `8.5 mm
  bridge at z 20` (slicer: 8.05 mm step). `lm8uuPocket(lm8, { into: '+z' })`: `10 mm bridge at z 28.6`.
  `bearingSeat(608, { into: '+z', through: true, relief: 5 })` in a 30 mm part: `18.5 mm bridge at z 18.2`. The blind
  bearingSeat +z ends in a cone and is clean, which shows the right form already exists.
- Fix: end every +z bore that stops inside the part in a 45-degree point or cone, as bearingSeat's blind form and
  fixings' hole do.

### F6 (medium, reproduced) Hex and lock nut pockets lying on their side need supports from M6 up, while the README promises nut pockets that print without supports
- Where: packages/fixings/seats.mjs:168-171 (a warn, honestly given). shapes features.mjs:70-73 gives a flat top
  across the flats. README.md:50 says "nut pockets ... that print without supports".
- Repro (01-fixings.mjs): nutPocket hex +x at M6 gives printcheck `print.bridge` and a slicer step of 5.38 mm; lock
  at M6 5.56 mm; hex at M8 6.98 mm; lock at M8 7.18 mm. M2-M5 bridge 1.8-4.4 mm (fine). Square pockets (turned corner
  up) are clean at every size.
- Fix: do what nutTrap already does (seats.mjs:204): rise at 45 degrees to a flat no wider than the bridge. Or turn
  the hexagon so a corner points up, as the square already does.

### F7 (medium, reproduced) Many JSCAD-built cutters and solids are not closed manifolds; one has real holes, and one makes printcheck report phantom icicles
- Repro (01, 05, 06, 10 and 12 scripts; Manifold `new Manifold(mesh)` after vertex merge gives "Not manifold"):
  - Not manifold: shapes `countersink` lying on its side (all of M2-M8), lm8uuPocket (-z, +x), bearingSeat across, the
    lead-screw nutTrap, shell, lid and beltClamp. Also motors `mount()`'s union, and flexures parallelGuide,
    serpentine, notchHinge, livingHinge, latticeBlock, coneFourBar, miura and kreslingTube.
  - Open-edge counts after exact merge: 50 to 1,872 (06-shapes-jscad.mjs).
  - Mostly these are T-junctions, which printcheck tolerates. But `bearingSeat(608, { into: '+x' })` cut from a block
    gives `warn print.closed: 2 edges with nothing on the other side: holes`.
  - The countersink across, cut with JSCAD, gives `warn print.island: a point starts in mid-air` at M4, M5, M6 and M8.
  - The same three hulls (features.mjs tear()) unioned in Manifold are a clean solid, and the cut is clean on both
    checks (02-countersink.mjs). So the geometry is sound and the warning is an artefact.
- Impact: a design on `ops('manifold')` silently falls back to JSCAD for these (shapes ops.mjs: stats.fallbacks).
  Agents get warnings that are not real, and slicers have to repair the mesh.
- Fix: build multi-piece cutters as one lathe/teardrop profile (as fixings draw.mjs's `teardrop` and `bore` already
  do), or union them in the chosen ops. Add a manifold assertion to the shapes and flexures tests.

### F8 (medium, reproduced) printcheck passes short steep overhangs, including the very thread flanks threadModel warns about
- Where: packages/printcheck/printcheck.mjs:131-132. When sliced, the facet overhang becomes a `pass` ("sliced, the
  layers decide"). The layer check then allows a line of grace (0.42 mm) each layer.
- Repro (04-pc-shortlean.mjs): collars leaning off a column. 60 degrees over 0.8 mm: all pass. 75 degrees over
  1.15 mm: all pass (slicer: 0.53 mm per-layer step). 75 degrees over 2 mm: warns.
- Repro (03-threads.mjs, controls with `flanks: 'standard'`): printcheck passes all 8. That includes Tr8x2 (75-degree
  flanks, 107 mm2 of per-layer steps) and T8 (67 degrees). threadModel itself warns about these (threads.mjs:199-200).
- Impact: printcheck cannot confirm or refute the kit's own overhang warnings on the features where they matter most.
  This complements foundations F8 and F12: those found the sliced overhang can be hidden; here it is too lenient.
- Fix: keep the facet check as a warn when the facets past the limit form a band wider than a line, or limit the
  line's grace to one layer per lean.

### F9 (low, reproduced) Helical and herringbone gears: the default bed chamfer overhangs about 57 degrees, and gear.helix still says "prints with no supports"
- Repro (08-gears.mjs, 09-helical.mjs): `helical({ module: 1.5, teeth: 20, width: 8, helix: 30 })` gives 20 step
  regions (one per tooth) at z 0.3, 6.0 mm2 in all, 0.09 mm (about 57 degrees). At helix 38: 60 degrees; at helix 45:
  63 degrees. With chamfer 0 it is clean, and a spur gear with the same chamfer is clean. printcheck passes all of
  them. Conversely, gear.helix warns at helix 45 ("lean 47.7 degrees") although the flank itself is clean with chamfer
  0. Its tan(beta) times ra/r estimate is conservative: the true flank tilt is atan(tan beta_a cos alpha_a).
- Impact: minimal (one layer near the bed). Noted for the claim's wording.
- Fix: on helical gears, apply the chamfer along the tooth's normal, or drop it to the elephant's-foot layer only.

### F10 (low, reproduced) kreslingTube: the README describes printcheck's output as specks, but printcheck also says "56 mm2 ... needs supports" with no facet past 45 degrees
- Repro (12-flexures.mjs, 17-kres-pc.mjs) on the README's tube: `print.overhang: no overhangs past 45` (facets 0),
  `print.overhang.sliced: 56 mm2 ... needs supports or another orientation`, and `print.islands: 53 islands 0.3 to 0.4
  mm2, z 8.7 to 23.1`. The README (flexures README, Kresling section) mentions only the specks.
- Likely printcheck's pixel noise on a mesh with T-junctions and a 0.8 mm wall. Not confirmed independently: the
  soup slicer cannot chain this mesh.
- Fix: say both lines in the README, or make printcheck's sliced overhang need facets past the limit nearby.

### F11 (low, reproduced) Side-entry nut traps are drawn to a roof exactly as wide as the printer bridges, with no margin
- Repro (01-fixings.mjs): `nutTrap(M, { axis: 'z', into: '+x' })` has a flat roof 5.0 mm wide (slicer: 4.56-4.76 mm)
  at every size from M3 to M8. At M5, printcheck calls the two pieces either side of the screw hole "2 ledges ... held
  on one side only". Each is held along both long sides, so that is a false positive.
- Fix: rise to a flat of, say, 80% of the bridge. Separately, printcheck's ledge rule should count two opposite held
  edges as a bridge.

## Strengths

- Printed threads lay their down-facing flank back to the printer's overhang. All 40 kit-default thread solids (8
  families, standing and lying, external and internal) are clean on both checks, where the standard form overhangs
  60-74 degrees.
- 234 of 315 fixings cutters are clean on both checks in three poses (M2-M8). Teardrops, 45-degree points on blind
  holes going up, coned counterbores and pockets from the bed, and corner-up square pockets all work as described.
- Refusals are honest and helpful. Threads below the printable pitch name the smallest that prints. A lead-in on a
  hole lying on its side is refused because it would overhang.
- Findings are mostly truthful about printing. The nutPocket across warns past the bridge, gear.helix warns past 45
  degrees, the snaps' return face fails past the overhang, and threadModel warns on standard flanks.
- Printed bolts (hex, cap, button, countersunk, set) and threaded nuts are single clean solids that print on their
  head or face.
- Spur, internal and rack gears, bevel gears, the tube four-bar and the lattice block are clean in their drawn pose.

## Coverage

- Read fully: fixings holes.mjs, seats.mjs, threads.mjs, bolts.mjs, draw.mjs; shapes features.mjs, shapes.mjs.
- Read in large part: shapes seats.mjs (bearingSeat to beltClamp), enclosure.mjs; gears core.mjs solids and
  printable (330-430, 537-572, 641-698), worm.mjs; motors.mjs mount and bore (220-334); fixings snaps.mjs (338-415),
  pins.mjs snapPin, magnets.mjs magnetSeat, hardware.mjs screw and nut; printcheck.mjs overhang and slicing (110-135,
  396-510).
- Skimmed: flexures core.mjs (leaf, guides, hinges, pinJoint), the README examples for the 3D flexures.
- Not covered: magnets' seats and snaps' bead and groove were read but not cut. Flexures beyond the 11 shapes listed
  (the bistables, amplifiers, stages, origami except miura, the waterbomb) were not run. Neither were the frames
  carriers, pcb boards, cad's composed assemblies, or printers other than the x1c. Shapes' text() was checked only for
  being a closed solid (closed; letters are separate pieces, as expected). cut() against subtract() was not
  conclusive: both gave the same 266 open edges on my test cap.

REPORT COMPLETE
