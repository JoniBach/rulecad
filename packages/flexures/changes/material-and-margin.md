---
title: a flexure's material is checked once, and every strain verdict follows one rule
bump: minor
---

### Added

- `materialOf(what, material)` checks a flexure's material for every model that judges a strain. It refuses, by the
  model's name and with what to do: a material with no `strainLimit`; a `strainLimit` of 0.5 or more ("strainLimit is
  a fraction: 0.02 for 2%"); and a modulus `E` outside 1 to 300,000 MPa, or one that is a plastic's or a metal's
  given in GPa: under 20 with a limit under 5%, or under 250 with a limit under 1% ("E is in MPa: 2680 for PLA, not
  2.68"). A soft plastic in MPa, a polythene at 200 with a limit of a few percent, is taken. `flexureMaterial(rules)`
  always makes a material it takes.
- `strainVerdict(strain, limit)`: the one rule every generator now judges a strain by. It passes at a margin of 2 or
  more (the strain at half the limit or less), warns from there to the limit, and fails over it. A strain the sums could not
  work out (not a number) fails.
- `xyThetaStageModel(p, material, { travel: [x, y, turn] })`: the travel the design asks (mm along x and y, degrees
  about z) gives a `flexure.strain` verdict. With none, `flexure.strain` warns that the strain is not checked.
- Every lamina result has an info finding, `lamina.limit`: the strain limit is for a part bent and held, with no
  fatigue or creep modelled.

### Changed

- Refused now, where they once passed every strain check: a strain limit given as a percent (2 for 2%) or a modulus
  in GPa, in every model that judges a strain (the four-bar, slider-crank, bridge, rhombus and lever amplifiers, the
  tilted, buckled, tristable, Young and tensural bistables, the balanced strip, the force gauge, the slip clutch, the
  split-tooth gear, the gripper jaws, the Kresling tube, the butterfly pivot, the rolling joint, the xy-theta stage,
  the waterbomb, the Miura and Kresling sheets, the curved and balanced cells, the neck hinge, the rotating squares,
  the lattice block and cell, the tube and cone four-bars, `foldCheck`, `lamina`, `printable`, `kirigamiFindings`,
  `latticeFindings`, `tubeFourBarFindings`, `coneFourBarFindings`, and every model that checks its material's modulus
  through the kit's size check, the XY stage among them). The findings functions and `printable` read only the limit,
  so a material given there without `E` is still taken. The refusal's code is `flexure.material`
  (`fold.material` for `foldCheck`, `kresling.material` for the Kresling tube, and the sheet, cell, lattice and
  developable models' own: `kirigami.material`, `cell.material`, `lattice.material`, `developable.material`).
- `foldCheck` refuses a material with no `strainLimit`, as `fold.material`: it used to leave out `fold.strain`, so a
  hinge folded to 9.4% passed. `xyThetaStageModel` needs one too.
- The one margin rule moves levels. These used to pass anywhere within the limit and now warn when the strain is over
  half the limit: the four-bar, the slider-crank, the bridge, rhombus and lever amplifiers, the tilted and buckled
  bistables, the tristable, the balanced strip, the gripper jaws' `flexure.strain` (without a printer), the Kresling
  tube (`flexure.strain` and `kresling.stretch`), the waterbomb, the butterfly pivot, the rolling joint and the
  curved cell (and so the balanced cell). The
  clicks, the force gauge, the slip clutch and the split-tooth gear already judged this way. `foldCheck`, `lamina`,
  `printable` and the sheet, lattice and developable findings, which check a travel the design gives, still pass
  anything within the limit.
- The four-bar and the slider-crank swing by default to where the most strained flexure sees half the limit (it was
  0.8 of the swing the limit allows), and the bridge, rhombus and lever amplifiers push by default to where their
  flexures see half the limit (it was 0.8 of the limit's stroke), so a design left at its default passes.
- `flexureMaterial` takes a rule set's `flex_strain` under 0.5 (it took up to 1), the same cap `materialOf` holds to.
- The README's examples build PLA with `flexureMaterial` from the kit's rule set (a limit of 0.97%, not the 2% they
  used), and their figures and verdicts are the code's: in that PLA the bistables and the tristable fail
  `flexure.strain`, and the gauge, the clutch and the gear warn.

Upgrading: build materials with `flexureMaterial(rules)`, or write the limit as a fraction and E in MPa. Give
`foldCheck` and `xyThetaStageModel` a material with its `strainLimit`, and `xyThetaStageModel` the `travel` to check.
A four-bar, slider-crank or amplifier left at its default travel now swings or pushes less, so the torque, force and
travel figures it reports at that default move; give `travel` or `input` to keep yours. No printed size moves.
