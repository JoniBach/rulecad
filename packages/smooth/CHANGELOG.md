# Changelog: @rulecad/smooth

What changed in each release, for someone upgrading a workspace. Releases before this file was started are
described in their pull requests on GitHub.

## 0.3.0: unused names removed; needs Node 22.13 or later, the version the kit is tested on

### Changed

- An unused import and parameter are gone. No printed size moves, and nothing a design or a check does changes.

- @rulecad/smooth now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.2.2: no import loops (#278)

### Fixed

- Loaders without cycle support, such as the JSCAD web app's, now load this package. Its modules imported each other
  in a loop (issue #278): Node links such a loop and runs it, but a loader that caches a module only once it has run
  loads it again and again until the stack runs out (`RangeError: Maximum call stack size exceeded / failed loading
  module ...`).
- The code `finish.mjs` builds on moved from `smooth.mjs` to a new `core.mjs`. `smooth.mjs` now only re-exports. Every
  export keeps its name and behaviour.
