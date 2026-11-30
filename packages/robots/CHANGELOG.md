# Changelog: @rulecad/robots

What changed in each release, for someone upgrading a workspace.

## 0.2.0: unused names removed; needs Node 22.13 or later, the version the kit is tested on; an SVG nested far deeper than a drawing needs is refused in plain words

### Changed

- Names the code set and never read are gone. No printed size moves, and nothing a design or a check does changes.

- @rulecad/robots now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- `svgToStrokes` refuses an SVG whose elements nest more than 256 deep, with `svg.input` and the limit named. Before,
  a file 20,000 groups deep stopped it with "Maximum call stack size exceeded".
- `svgToStrokes` refuses, with `svg.input`, a drawing that flattens to more than 2,000,000 points (one curve with its
  control points far off the page made 16 million and filled memory) and a comment, CDATA section, `<?…?>` or
  `<!DOCTYPE` that is never closed (a megabyte of `<!--` took minutes to read). A transform made of many openings is
  read in one pass.

Upgrading: no drawing program nests that deep, flattens that far or leaves a comment open (browsers refuse such a
file); nothing else changes. No printed size moves.

## 0.1.4: a gait as step blocks (#199)
### Added

- `gaitBlocks(sequence, { axes, cycles, period, from, approach })`: a gait's frames in time as a `rulecad.steps/1` block
  file with `kind: 'gait'`, every driven joint an axis in each block, from a start pose through the cycles and back.
  Blocks keep to the gait's period where each axis's `maxRate` allows; a joint turning back slows the run so no axis
  changes speed by more than its `jump` (default `maxRate / 8`) and ramps stay within its `accel` (default
  `4 maxRate`), both estimates. Findings `gait.period`, `steps.rate` and `steps.jump`.

## 0.1.3: blocks no shorter than their line takes (#181)

### Added

- `stepBlocks` takes `minBlockTime`, the least seconds a move lasts: a shorter move's peak tool speed is held to its
  length over `minBlockTime`, and the finding `steps.blockTime` counts the moves slowed. A streamer that takes one
  line a block over a serial line falls behind on blocks shorter than their line takes to send.

## 0.1.2: a chain of slides' reach (Frames 3)

### Fixed

- A chain of slides alone takes its reach margin from its ends of travel, not an arm's span: a carriage on a frame
  had said it fell 159.59 mm short of a line it reached all of.
