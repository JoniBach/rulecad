---
title: The kit of an assembly that holds a frame has that frame's jigs and build
bump: minor
---

### Added

- `cad order` gives the build of each frame inside an assembly, at any depth, from bars to a square frame, before the
  assembly's own steps (`frames` in `--json`). The step that frame goes on in names it, and so does the build page.
- `cad order --preview` draws the steps of each frame inside, as `<assembly>.<item>-step-01.png`.
- `cad kit --json` lists each frame inside with its number of steps (`frames`).

### Fixed

- **`cad kit` of an assembly that holds a frame has all that the frame's own kit has**: the squaring corners, where the
  uprights stand, the build step by step, the tightening and the diagonals. It left them out without a word (#1172).
  Two frames alike share one section and the same jigs. The kit also says that `cad check` of the whole does not check
  such a frame as a frame, and names the command that does.
- The steps of an assembly that holds a frame no longer tell that frame's screws as its own: `cad order` counted them
  among a join's screws where the two frames' joins had the same number, and again as the frame went on. The outer
  frame's cut and drill steps say that the beams of the frames inside are among theirs, each cut once.
- `cad plates` and `cad beams --jigs` make the squaring corners for the joins of a frame inside the assembly too.
- `cad order` and `cad kit` refuse an assembly that holds a frame no order can build, and name that frame. They passed
  it before, though both refused that frame by itself.

Upgrading: run `cad kit` or `cad plates` again for an assembly that holds a frame. A script that reads the exit of `cad
order` can now get 1 for one it passed: the output names the frame inside and what shuts it in.

### Printed sizes that moved

- None.
