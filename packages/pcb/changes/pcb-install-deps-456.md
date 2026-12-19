---
title: Installing pcb brings 90 packages and 110 MB, not 363 and 850 MB; the autorouter is installed on its own
bump: minor
---

### Changed

- Installing @rulecad/pcb no longer installs tscircuit. pcb named it only because the Gerber and drill writer it uses,
  `circuit-json-to-gerber`, asks for the whole of tscircuit beside it, although it never loads it. That writer is now
  copied into pcb as it was published (version 0.0.113, its files unchanged, with its MIT licence: `vendor/README.md`
  and THIRD-PARTY.md), and what it imports is in pcb's own dependencies. A fresh install measured in December 2026:
  90 packages, about 110 MB, 12 seconds, every package from npm and none running a script as it installs, against 363
  packages, about 850 MB, a library fetched from GitHub and an image library that builds itself as it installs.
  `npm audit` lists 8 advisories in it, against 24.
- The autorouter (`@tscircuit/capacity-autorouter`) is now an optional add-on, installed on its own: most boards are
  drawn whole by rule, and it brings about 50 packages and 160 MB more, React and a library from GitHub among them. A
  board that leaves connections to it (a keyboard with its Pico under the board, or any board with `autoroute: true`)
  built without it stops with: "this board has connections left for the autorouter to draw, and the autorouter isn't
  installed (it comes separately from @rulecad/pcb): run  npm install @tscircuit/capacity-autorouter@0.0.982  in the
  same folder you installed @rulecad/pcb, and build again". A different version of the autorouter installed in its
  place (npm only warns about one) is refused the same way, with the version found and the same install line: its
  tracks are not the ones pcb's boards were checked with.
- Three packages tscircuit's libraries import without naming them, which tscircuit used to bring, are now named by pcb
  at the versions they had: `@tscircuit/solver-utils` (the design checks and the copper pour), `kicadts` (the KiCad
  files) and `graphics-debug` (the drawings the design checks make when debugging, at 0.0.99 rather than 0.0.95: the
  one function the checks use from it is the same, and 0.0.99 does not install an image library with a build script).
  React is still installed, unused, by way of `graphics-debug`; it is never loaded.

Upgrading: if your boards use the autorouter, run `npm install @tscircuit/capacity-autorouter@0.0.982` beside
@rulecad/pcb once (in a workspace made by `create-rulecad`, in the workspace's folder). Nothing printed or made moves:
every board in pcb's tests and the board paths writes the same Gerbers and drill files, byte for byte but for the time
each file was made, as with the writer installed from npm. The board pictures (`views`) may draw the letters `i` and
`l` of silkscreen text as the Gerbers do, where a fresh install used to give the pictures a newer copy of tscircuit's
lettering than the Gerbers.
