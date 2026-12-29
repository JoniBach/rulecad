# Changelog: @rulecad/versions

What changed in each release, for someone upgrading a workspace. This file was started after the first releases: those
are described in their pull requests on GitHub.

Where it stands: the versions of your designs, by what an earlier print still fits (`cad release` reads them through
this package). That rule is for printed parts; the package's own version follows the kit's rule. It is experimental, as
every rulecad package is for now ([STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md)): a patch
only fixes faults, and a minor may change what it offers.

## 0.5.1: follows @rulecad/variables 0.10.0

### Changed

- Takes @rulecad/variables 0.10.0.

## 0.5.0: homepage on the docs site; compare names what a snapshot lacks; the package ships its CHANGELOG.md; a written stability policy

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/versions/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG opens with where the package stands.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- Refusals carry the code `versions.input` for programs, with the field refused and what it got; it is listed in
  `@rulecad/versions/codes`.

### Fixed

- `compare` given a snapshot without its `object`, `entries` or `js` says which snapshot and what it lacks (#547), not a
  TypeError.

Upgrading: nothing to change. The same snapshots compare as before, and no printed size moves.

- The package now ships its `CHANGELOG.md`. Its `"files"` list left the file out, so the package on npm came without
  it, and someone who installed it could not read what changed between versions. Each release still wrote to it, so
  the whole record is there from this version on.

Upgrading: nothing to change. No code changes, no check passes or fails differently, and no printed size moves.

## 0.4.5: follows @rulecad/variables 0.9.0

### Changed

- Takes @rulecad/variables 0.9.0.

## 0.4.4: The README's first example runs as written, in a browser or in Node

### Changed

- The README's first example now gives the design's code it compares (a line standing in for your own), so it runs as
  pasted; the repository's browser test runs it in headless Chrome. Nothing in the package's code changed, and no
  printed size moves.

## 0.4.3: follows @rulecad/variables 0.8.0

### Changed

- Takes @rulecad/variables 0.8.0.

## 0.4.2: follows @rulecad/variables 0.7.0

### Changed

- Takes @rulecad/variables 0.7.0.

## 0.4.1: follows @rulecad/variables 0.6.0

### Changed

- Takes @rulecad/variables 0.6.0.

## 0.4.0: Stricter classes for tweak ranges and rule sets

### Changed

- An interface variable's tweak range that loses values (3 to 6 becomes 4 to 5, or 3 to 6 moves to 4 to 7) is now a
  major change, as a part made at a value the range no longer takes may not fit; one that only gains values is minor.
  A tweak range that is not interface stays a patch. Each reason gives the range before and after. The ends are
  compared as numbers, and an end that is not a plain number counts as values lost.
- `compare()` now reads `uses`: a rule set added to it is minor (`now uses rule set mx`), and one dropped from it is a
  patch (`no longer uses rule set mx`). A rule set dropped with nothing else changed used to give no change at all.

For someone upgrading: some releases that were patches are now minor or major, so the bump suggested is bigger. No
printed size moves.

## 0.3.0: compare() counts the other files a design read

### Added

- A snapshot may carry `reads`, the text of each other file the design read (a helper its code imports, a rule set its
  fixings read), by path, `null` where it isn't there. `compare()` counts each one changed, added, gone or no longer
  read as a patch, said by its path (`rules/m3.json changed`, `now reads rules/m3.json`). Snapshots without `reads`
  compare as before.

For someone upgrading: nothing changes unless you pass `reads`.

## 0.2.0: an unused name removed; needs Node 22.13 or later, the version the kit is tested on

### Changed

- A name the code never used is gone. No printed size moves, and nothing a design or a check does changes.

- @rulecad/versions now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

