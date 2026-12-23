# flexures-core review (flexures: beam solver, physics, lamina pipeline)

Progress: files read fully: core, beams, physics, lamina, checks, cache, flexures, modules, flooded, plane, bent, print3d, compose, curves, elements. Experiments next.

## Findings (added as found)

(Read so far, fully: core.mjs, beams.mjs, physics.mjs, lamina.mjs, checks.mjs, cache.mjs, flexures.mjs, modules.mjs.)

### Provisional findings from reading (to be reproduced)

F-A (high, read). Nothing in the lamina pipeline checks the strength of the rigid parts. Bodies and the frame are rigid in
both the kinematic model (lamina.mjs places()) and the beam solver (physics.mjs systemOf: every non-flexure part is one
body with 3 dofs). The only checks on them are geometric: lamina.rigid (an arm under 3 mm tied on at one end,
lamina.mjs:381-389), and the frame stage (checks.mjs:55-119), which loads only the ground with the flexures' root
reactions (fixedLoads) at the END of each transition and only asks whether a gap closes. No stress or strain is computed
in any body; contact forces at a catch (which the physics measures, physics.mjs measure()) are never applied to the
catch's body. A hook lip that snaps, a catch that bends, a trigger body that flexes instead of its spring: none of these
can fail a check. This matches the owner's failed prints (thin hook lips that snapped; "everything flexed").

F-B (high, read). simulate() never looks at equilibrium()'s `converged` flag (physics.mjs:321, 355, 408; only printed
under PHYS_DEBUG). Every other module that uses the beam solver warns when it does not settle (amplifiers.mjs:128,
bistables.mjs:212, cells.mjs:66, elements.mjs:162, ...). In the lamina, an unsettled Newton solve's q is used as is for
the force curves (lamina.force), lamina.beams strain pass/fail, lamina.held, lamina.bite and the fire start. A lamina
can pass lamina.beams and lamina.held on an unconverged state with no warning.

F-C (medium, read). The frame stage (checks.mjs:75-108) loads the frame with the flexures' pull only at tr.end, the last
frame of each transition, and only with flexure root loads: the hand's reaction and the contact forces from a catch on
the ground are left out, so the frame is checked at rest-like loads, not at the peak of a pull or while a catch holds.

F-D (medium, read). The cache salt (cad/lib/design.mjs:144) hashes only flexures' and fea's sources. The stages also
depend on manifold-3d (plane.mjs booleans, every kinematic clash) and @jscad/modeling (flexure shapes), and flexures
imports fixings and gears. Upgrading manifold-3d or JSCAD reuses stale kinematics/physics/frame results.

F-E (medium, read). Beam-to-body contact in the physics tests only beam NODES against bodies (physics.mjs:268-271),
and body outline points only against other bodies' signed distance fields (239-253); beam elements of different joints
never touch each other at all (self-contact is within one joint only, 183-190, 254-267). Two springs that cross, or a
body corner landing between two beam nodes (nodes are L/20 apart, radius t/2), pass through each other silently.

### Reproduced: accuracy (strengths)
scratch/flexures-core/e1.mjs. elastica() against an independent closed form (Bisshopp and Drucker by elliptic
integrals, computed by midpoint quadrature in the script, not by shooting): alpha = PL²/EI 0.5, 1, 2, 5, 10 give tip
y/L 0.16214, 0.30172, 0.49345, 0.71379, 0.81060 against 0.16214, 0.30172, 0.49346, 0.71379, 0.81061; x/L, tip angle and
root strain agree to 5 digits. The co-rotational beam solver (beams.mjs, 16 elements) on the same cantilever: y/L
0.30176 / 0.49362 / 0.71429 (errors 0.01%, 0.03%, 0.07%), converged in 17-24 Newton iterations. Guided beam small
stiffness 0.2500 = 12EI/L³ exactly. README examples (leafModel 0.168 N/mm, 16.93 mm, 0.00591; printable text;
elastica 1.35 N, 6.6 mm, 0.79 rad, 0.018) all reproduce. Paros-Weisbord notch formula against the compliance integral
(ellipticalHingeModel, a = b = R): 0.968 at t/R 0.25, 0.936 at t/R 0.5, 0.878 at t/R 1 (the formula is for t << R, so
the README's "within a few per cent" holds only for thin necks).

### Reproduced: input handling (scratch/flexures-core/e2.mjs)
F-F (medium, reproduced). need() (core.mjs:30-37) only checks the sizes that are present, so a missing required size
gives a silent NaN or Infinity model instead of an error: leafModel({length:10,width:8}, pla) -> stiffness NaN, strain(1)
NaN; serpentineModel without turns -> NaN, with turns 0 -> Infinity; ratchetModel with a pawl missing thickness -> lift
NaN; beamSystem with a beam missing E -> equilibrium converged:false, q all 0, no message. (Shapes do throw, but with
JSCAD's words: serpentine without turns "wrong number of arguments"; parallelGuide without gap "size must be an array
of width, depth and height values"; travelStop with a material lacking strainLimit "center must be an array of X, Y
and Z values".) A NaN strain then compares false against the limit; in printable() `e <= limit` false -> 'fail', but
in other places a NaN flows into numbers that pass (e.g. `Math.max` of NaN).
F-G (medium, reproduced). flexureMaterial({modulus:3500,strength:50},{safety:0}) returns strainLimit Infinity (JSON
null); safety -1 returns a negative limit. With Infinity every strain, stop and peak check in the lamina passes. Nothing
refuses a safety factor at or under 1.
F-H (low, reproduced). elastica() takes any force: force -1 gives travel -25.5 mm and a negative strain; force NaN or a
leaf without thickness or E gives travel NaN with no error. {travel: 39.9} on a 40 mm leaf ran 14.5 s and returned force
2.2e306 N (the RK4 at 200 steps is not valid at such loads; a wrong number, not an error).
F-I (low, reproduced). contactLeafModel with the stop beyond the tip (stop 30 on a 20 mm leaf) returns contact 0.30 mm
and a second rate 4.29 N/mm from a negative overhang b; notchHingeModel accepts a neck wider than the notch diameter;
printable() without a printer throws a TypeError, and with line 0 says "Infinity lines of 0 mm ... (NaN mm)".

### Reproduced: lamina pipeline (scratch/flexures-core/e3.mjs ... e7.mjs)
F-J (high, reproduced; refines F-A). lamina.rigid (lamina.mjs:381-389) skips any thin piece under rigidW² = 9 mm² as "a
nib, not an arm". e3.mjs: a leaf-driven tip body given a hook lip 0.6 x 3 mm, or a cantilevered lip 1 x 8 mm (an 8 mm
long, 1 mm thick beam), gives no lamina.rigid finding and no fail; only a 2 x 10 mm arm (20 mm²) is warned. A loop of
0.8 mm bars tied at both ends is not flagged either. The check sorts by area, not by slenderness, so exactly the thin
hook lips that snapped in the owner's print pass, and nothing else in the pipeline computes stress in a body (F-A).
F-K (medium, reproduced). In the physics a flexure never touches its own two bodies (physics.mjs:270 `B !== j.from &&
B !== j.to`) nor any other flexure (only self-contact within one joint). e4.mjs: a block of the ground 0.33 mm above a
leaf rooted on the ground, in its bending path: the physics' force curve is identical with and without it ("driving
leaf 1.71 mm takes up to 0.09 N" both times) and lamina.beams is unchanged; only the geometric lamina.room check fails
it. The README (Lamina mechanisms, "As it would behave") says "everything touches everything it meets, flexures
themselves included". So force curves, holds, release and fire speeds are computed as if the frame round a spring's
root (in a flooded frame, all of it) were not there.
F-L (medium, reproduced). With physics: false (documented "off with false"), nothing checks a flexure against the body
it grows from after rest: the kinematic walk's clashes() skips joined pairs (lamina.mjs:253, 269) and lamina.room lives
in checksStage, which only runs when there is a simulation (lamina.mjs:799). e4.mjs, same spec without physics: every
finding passes (free, sequence, collide, strain, stop) though the frame sits in the leaf's way.
F-B (now reproduced). e5.mjs (PHYS_DEBUG=1, a plain 30 mm leaf driven 11 mm, default 24 steps): one step "iterations 80
converged false", and the build's findings carry no warning (lamina.force info, lamina.beams pass). With a stop in the
way (contact) and steps: 1 the unconverged step reported "driving leaf 12.8 mm takes up to 27.59 N" and a lamina.beams
fail at 3.72%, with no hint that the solve had not settled.
F-M (medium, reproduced, performance). luSolve (beams.mjs:128-153) is described as banded ("n·bw² rather than n³"), but
bodies get the first dofs and beam nodes come after, so any beam ending on a moving body couples dof 0..2 to the last
nodes: e6.mjs measures the bandwidth at 98-100% of n for every system with a moving body (117 dofs band 115; 939 dofs
band 937), so every Newton step is a dense O(n³) LU on a dense n² Hessian (7 MB at 939 dofs, 23 ms an iteration),
assembled by finite differences of each element's gradient (12 extra element evaluations each). Numbering bodies'
dofs last (or reverse Cuthill-McKee) would make the claim true. Together with the kinematic walk (manifold booleans
on every pair at up to 400 steps a transition, MARCH 40 + 12 bisections per follower per step, STOP_STEPS 40 per joint
and sign) and the fire (19,000 explicit steps of 0.52 us for 10 ms in e7.mjs, 14 s), this is where a cold lamina's
minutes go; the README's own figure is "about 17 of a launcher's 22 minutes" in the physics.
F-N (low, reproduced). fire() computes how much mass Gershgorin scaling added (physics.mjs:490-497, `scaled`) and drops
it: lamina never reports it. e7.mjs (the test suite's firing spec): 2.3% added, harmless there, but nothing would tell a
user when it is 50%. In the same run 6.4 mJ was stored and at exit 2.0 mJ was in the disc, 2.3 mJ in the pusher, 0.06
mJ in the springs; the other third (damping at a fixed 10/s, and the flexure nodes' own motion, which `kinetic` leaves
out) is not accounted for in the "where the rest is" message.

### Further findings (read)
F-O (medium, read + data). The README's first example (README.md:12) teaches `pla = { E: 2680, strainLimit: 0.02 }`,
and the leaf, printable and elastica examples are worked at 2%. The kit's own rule set (rules/pla.json: modulus 2680,
strength 39) through flexureMaterial gives a yield strain of 1.46% and a limit of 0.97% (safety 1.5). The first thing a
newcomer copies allows twice the strain the kit itself would, and above PLA's yield strain. Also: the limit is a static
one (tensile strength over modulus over 1.5); flexures cycle, PLA creeps, and fatigue is not modelled anywhere (no
finding says so in the lamina). Recommend the README use flexureMaterial(pla rules), and a lamina info line saying the
limit is static.
F-P (low, read). simulate() documents and takes `force` (physics.mjs:156-159, "the most a hand pulls ... more and it
jams") and never uses it; lamina reads spec.physics.force itself (lamina.mjs:623). The JSDoc for simulate is written
twice (physics.mjs:115-121 orphaned above systemOf, and 152-158). bent.mjs:63 says the FE peak is "done again on cells
0.6 the size, a peak that keeps rising is a sharp corner"; the code does no second solve (sharpness is the geometric
reentrant() test in lamina.mjs:446-461).
F-Q (low, reproduced in e5.mjs). lamina.force reports the travel along the hand's line through the body's centre, not
in the joint's own units: a state of `leaf: 11` (tip travel, mm) is reported as "driving leaf 12.83 mm".
F-R (low, read). The exported surface is 160 names from one entry (61 of them *Model), including internal helpers
that leak through `export * from './core.mjs'`: need() (the validator), beamProfile, waveSpringPath, spiralPath. The
lamina spec has some 30 top-level options (lamina.mjs:38-88) and lamina() is still one function of about 720 lines
(89-812) after the split into plane/bent/flooded/print3d/checks; strainAndStops and the physics-reading block are
closures over a dozen locals. A web IDE or a second front end would need these stages as separate, named steps.
F-S (low, read). The README's table of lamina codes (README.md:598-622) still lacks lamina.rigid, lamina.frame,
lamina.across, lamina.bridge, lamina.guide, lamina.pin, lamina.flood, lamina.model and lamina.physics;
the prose covers most of them.

### Earlier review spot-checks (docs/review-2026-11.md)
- Item 176 (contactLeaf second rate, propped): holds. Derived by superposition by hand: tip deflection after contact
  P b²(3a + 4b)/12EI, as the code has (core.mjs:1129).
- Item 171 (solver tolerance follows the forces): holds; there is a test (test 52), and e1.mjs converges correctly.
- Item 178 ("need() refuses a size that isn't one"): holds only for sizes that are given; a missing size still gives a
  NaN model (F-F).

## References used for the formulas
1. Bisshopp and Drucker 1945 (large deflection of cantilever beams), computed independently from the elliptic-integral
   solution: elastica() and the beam solver agree (e1.mjs).
2. Euler-Bernoulli fixed-guided beam 12EI/L³ (any mechanics text): beam solver exact (e1.mjs).
3. Paros and Weisbord 1965 notch hinge vs the compliance integral: agrees for t << R, 12% off at t = R (e1.mjs).
4. Cartwheel torque: derived by hand from the beam slope-deflection equations (end rotation θ, end shift rθ):
   M = 4EIθ/s(1+1.5r/s), V = 6EIθ/s²(1+2r/s), torque per spoke 4EIθ/s(1+3r/s+3r²/s²): matches core.mjs:606.
5. Propped cantilever with overhang (contactLeaf): superposition by hand, matches.
6. Rectangular torsion constant and peak shear (Roark, Table 10.1 case 4, converted from half to full dimensions):
   matches letJointModel (core.mjs:464-468).
7. Snap-fit insertion force W = P(μ + tan α)/(1 − μ tan α) (Bayer snap-fit guide): matches.
8. Parallel guide drop 3δ²/5L (Howell): matches; cosine-arch curvature reversal 2π²ht/L²: derived, matches.
9. PRBM constants γ = 0.85, KΘ = 2.65 (Howell 2001): as used. Plane-stress von Mises over E in fePeak: checked by hand.
10. Units in fire(): rho g/cm³ x 1e-6 = kg/mm³, a = 1000 F/m mm/s², wave speed sqrt(E·1e6/(rho·1e9)) m/s: consistent.

## Assessment
The engineering core is excellent. The closed-form models carry their sources, and every one checked here (ten) is
right; elastica() agrees with the elliptic-integral solution to five digits and the co-rotational beam solver to 0.1%
at PL²/EI = 5. The test file asserts against hand sums, published values and an independent finite-element code, not
against itself. Error messages are plain and name the parameter.

What holds the kit back is what the lamina checks cannot see, not their arithmetic. Every non-flexure part is rigid in
both the kinematic and the physics model. No stress is computed in any body or in the frame. The free-end check sorts
by area, so a hook lip under 9 mm² passes. The physics lets a flexure pass through its own root body and through other
flexures. Unsettled Newton solves flow into pass findings without a word. With physics off, a frame in a spring's room
is not caught. These match the owner's failed prints (lips that snapped, parts that flexed, frames in the springs'
way): the checks passed because those failure modes are outside the model, not because a sum is wrong.

Secondary problems: missing sizes give NaN models; a safety factor of 0 makes every strain check pass; the README's
first example uses a PLA limit twice the kit's own; the "banded" solver is dense whenever a body moves, which is part of
why cold builds take minutes. The cache salt leaves out manifold-3d and JSCAD. The 160-name export surface and the
720-line lamina() function have grown by accumulation.

## Strengths worth keeping
- Closed-form models with named sources (Howell, Smith, Paros-Weisbord, Roark, Bayer), all ten checked correct.
- elastica() exact to 5 digits against Bisshopp-Drucker; the beam solver within 0.1% at large deflection, exact 12EI/L³.
- Tests against hand sums, published values and @rulecad/fea, with negative cases (test 30 "broken": jam, fuse, edge join, no stop).
- Plain, specific error messages and findings that say what to do ("Round it ... or taper into it").
- The cache design: stages keyed by their inputs and the code, the JSON copy returned whether it hit or missed.
- A real finite-element peak with a geometric sharp-corner test, and a beam-solved room for the flood (the bentAt pass).
- Material numbers come from rule sets with data sheet, kind and date (pla.json, tpu.json); TPU handled as a rubber.

## Coverage
Read fully: core.mjs, beams.mjs, physics.mjs, lamina.mjs, checks.mjs, cache.mjs, flexures.mjs, modules.mjs, flooded.mjs,
plane.mjs, bent.mjs, print3d.mjs, compose.mjs, curves.mjs, elements.mjs; README sections 1-108 and 572-741.
Skimmed: test.mjs (test list and tests 9, 29-36), cad/lib/design.mjs stage salt, rules/pla.json and tpu.json, the
generated .d.mts headers, docs/review-2026-11.md flexures section.
Not covered: outofplane.mjs and stages.mjs (outside scope, called from here); the across-the-plane check's numbers;
the flood pipeline end to end on a real launcher (a cold build takes 20+ minutes); the follower/jam logic beyond reading;
synth.mjs; the browser path. Experiments: 9 scripts in scratch/flexures-core/
(e1-e7, plus a copy of the package in pkg/ with one debug line to print the mass scaling).

REPORT COMPLETE
