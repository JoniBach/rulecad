---
title: the slip clutch reports a slip torque each way, thick-walled lattices warn, and cone four-bars check link clearance
bump: minor
---

### Fixed

- `slipClutchModel` reported one slip torque, from an arm pushed straight in. Up a flank the ring also pushes each
  bump along the bore, and a curved arm bends under that push too: one way it fights the lift and the other it helps
  it. The model now solves each arm's lift with that push on its tip, both ways, and reports `torque`, `lift` and
  `push` as `{ forward, back }`. Forward is the hub turned the way its arms run from root to tip (anticlockwise seen
  from above). `clutch.torque` judges the smaller torque, and `clutch.solver` warns when either solve does not
  settle. The README's clutch slips at 133.6 N·mm forward and 50.7 N·mm back, where it said 73.5 both ways, so the
  30 N·mm it must carry now warns (1.69 times, under the twice it asks) where it passed. `strain` is the more
  strained way's (0.65%, was 0.55%); `stiffness` is still the arm pushed straight in.
- On a steep flank or a long arm the push along the bore can hold a curved arm out faster than it pushes it in: that
  way the clutch never slips. `slipClutchModel` now says so: that way's `torque`, `lift` and `push` are `Infinity`
  and a new finding, `clutch.lock`, fails, asking for a shallower flank, a shorter sweep or a slipperier material.
  The README's clutch with 55° flanks locks forward, where one torque of 209.5 N·mm both ways once passed it.
- `coneFourBarModel(...).at(turn)` now gives `gap`, the least distance between links that are not joined, less a
  wall, as the tube four-bar's does, and `coneFourBarFindings` checks it (`developable.gap`, at least
  `clearance`, 0.3 mm by default, as a fifth argument `{ clearance }`). A cone design whose links run into each other
  at its turn used to pass; it now fails.

### Added

- `latticeCell` returns `findings`, and `latticeFindings` gives a new one: `lattice.slender` warns when the walls are
  thicker than a quarter of the slanted walls' length (t / l over 0.25), past which the cell's thin-wall figures
  (Gibson and Ashby) are rough, and points to `latticeBlockModel`. It passes below.

Upgrading: code that reads `slipClutchModel(...).torque`, `.lift` or `.push` as a number now gets
`{ forward, back }`: take `Math.min(c.torque.forward, c.torque.back)` for the torque it holds both ways. Some clutch
designs that passed `clutch.torque` now warn or fail, steep-flanked ones can fail `clutch.lock`, thick-walled
lattices gain a warn, and some cone four-bars now fail `developable.gap`. No printed size moves.
