# Changelog: @rulecad/keyboard-layout

What changed in each release, for someone upgrading a workspace. This file was started after the first releases: those
are described in their pull requests on GitHub.

Where it stands: a small format (rows of keys, their widths and any properties of each key) that `cad`,
`@rulecad/versions` and the keyboard designs read. It is experimental, as every rulecad package is for now
([STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md)): a patch only fixes faults, and a minor may
change what it offers.

## 0.3.0: homepage on the docs site; widths that are not numbers refused, decals left out; the package ships its CHANGELOG.md; a written stability policy

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/keyboard-layout/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- A key width that is not a number above 0 is refused, naming the key (#547). A width written as text (`["Tab", "1.5"]`)
  used to join onto the positions as text, and 0 or less put keys on top of each other. A gap that is not a number, a
  key or row of the wrong kind, and a layout with no `rows` list are refused too.
- `width({ rows: [] })` is 0; it was minus infinity.

Upgrading: write widths in a hand-written layout as numbers (`1.5`, not `"1.5"`). A layout whose widths were numbers
gives the same positions, so no printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG opens with where the package stands.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- Refusals carry a code for programs (`layout.input`, `layout.kle`), with the field refused and what it got; the codes
  are listed in `@rulecad/keyboard-layout/codes`.

### Fixed

- `fromKLE` leaves out decals (text or pictures on the case) and ghosted keys, keeps their space as a gap, and says how
  many in `notes`; they came across as keys.
- `fromKLE` reads raw data whose legends hold a comma, a word and a colon (`"x, y: z"`); it said the text was not
  keyboard-layout-editor data.

- The package now ships its `CHANGELOG.md`. Its `"files"` list left the file out, so the package on npm came without
  it, and someone who installed it could not read what changed between versions. Each release still wrote to it, so
  the whole record is there from this version on.

Upgrading: nothing to change. No code changes, no check passes or fails differently, and no printed size moves.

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

