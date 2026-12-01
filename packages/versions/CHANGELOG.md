# Changelog: @rulecad/versions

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

