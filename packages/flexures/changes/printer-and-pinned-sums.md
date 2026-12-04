---
title: print checks refuse printer values that are not numbers, the kirigami neck's strain is the converged mesh's, and shapeCurve refuses a bad job
bump: minor
---

### Fixed

- Every print check in flexures (`printable`, `kirigamiFindings`, `latticeFindings`, `tubeFourBarFindings`,
  `coneFourBarFindings`, `splitToothGearModel`'s printer and `lamina`'s) worked out the thinnest wall from the printer
  without checking it was a number. Handed the X1C's rule as written (`wall_min: 'line * 2'`), a flexure 0.3 mm thick
  came out as a warning on 0.71 lines, where it is too thin to print; handed an empty printer, it said "NaN lines".
  Each now refuses a printer whose `line`, `layer` or `wall_min` (and the gear's `gap`, the cone's `overhang`, the
  lamina's `fit`, `support_gap` and `bridge`) is not a number, by name and with what to do: resolve the rule set first.
  The refusal codes are `flexure.printer`, `kirigami.printer`, `lattice.printer`, `developable.printer`,
  `gear.printer` and `lamina.printer`. cad works the rules out before a design sees them, so designs checked with cad
  are not affected.
- The kirigami neck's peak strain was tabulated on a mesh too coarse for it (25 cells across the neck), which read it
  1% to 2.6% low. The strain column is now from 40 cells, where it has settled: at r / w = 1 it is 0.2991 a radian,
  was 0.2967. So `neckHingeModel` and `rotatingSquaresModel` give a little more strain for a turn and a little less
  stretch at the limit (the README's sheet: 0.93 mm still, 2.40° at each neck, was 2.42°), and a design at the edge
  of the limit can tip from pass to warn, or warn to fail. The stiffness is unchanged.
- `shapeCurve` searched whatever it was given. It now refuses a job it cannot search, by name (`curve.job`), before
  any search: an end that is not a point, a room upside down, a thickness or width range the wrong way round, a travel
  of 0, no energy, a margin over 1, a material without its modulus and strain limit.

### Added

- `printerOf(what, printer)`, the printer check every print check here uses, for a print check of your own: it
  gives `{ line, layer, wall }`, wall being `wall_min` or two lines.

Upgrading: hand the print checks the printer's values worked out (numbers in mm), not its rule set's text. A
JavaScript caller passing unresolved rule text now gets a refusal instead of a warning. No printed size moves.
