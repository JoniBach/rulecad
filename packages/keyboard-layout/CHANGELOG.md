# Changelog: @rulecad/keyboard-layout

What changed in each release, for someone upgrading a workspace. This file was started after the first releases: those
are described in their pull requests on GitHub.

Where it stands: a small, settled format (rows of keys, their widths and any properties of each key) that `cad`,
`@rulecad/versions` and the keyboard designs read. It is experimental, as every rulecad package is for now
([STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md)): a patch only fixes faults, and a minor may
change what it offers.

## 0.2.2: README examples run as written

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. The keyboard-layout-editor block
  gives its raw data and prints what it reads. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

## 0.2.1: The README's first example runs as written, in a browser or in Node

### Changed

- The README's first example now gives the layout it reads (the one shown above it, as an object), so it runs as pasted;
  the repository's browser test runs it in headless Chrome. Nothing in the package's code changed, and no printed size
  moves.

## 0.2.0: an ignored failure explained; needs Node 22.13 or later, the version the kit is tested on

### Changed

- Where a layout that isn't JSON is read as raw KLE text, a comment now says so. No printed size moves, and nothing a
  design or a check does changes.

- @rulecad/keyboard-layout now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad
  package, and the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its
  support on 30 April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node
  20.6 to 20.9 `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command
  that runs a design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for
  either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

