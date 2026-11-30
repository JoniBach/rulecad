---
title: meshes, zips and board models from elsewhere are limited, and malformed ones refused in plain words
bump: patch
---

### Fixed

- `cad measure` and `cad match` read STL and 3MF files from anywhere as data, with limits: up to 2,000,000 triangles,
  a 3MF's zip unpacked to at most 512 MB, and its objects placed at most 100,000 times. Past a limit the file is
  refused with the limit named ("the 3MF places 10,000,000 triangles, more than the 2,000,000 cad reads"), before it
  is unpacked or placed. Before, a 3MF of under half a kilobyte whose objects held each other ten times over could
  place millions of triangles and run the command out of memory, and a zip entry could unpack to any size.
- A corner that is not three numbers (a word in an ASCII STL, a binary STL's NaN, a 3MF vertex with a missing or
  non-numeric coordinate), a 3MF triangle that names a corner its object hasn't got, and a 3MF transform that is not
  twelve numbers are refused, naming the corner. Before, they gave sizes that were not numbers.
- `bounds` and `volume` refuse an empty mesh ("no triangles") instead of giving Infinity and NaN. `cad list` counts a
  part drawn empty as no plastic, and `cad match` on a design that draws nothing says so.
- `cad clone` on a board read from a file no longer follows a `${KIPRJMOD}` model path that leaves the board's folder
  (`../`, a path from the top of the disc, or a link in the folder that leads out of it): it notes "its path leaves
  the board's folder" and copies nothing. Before, a board from elsewhere could have any `.wrl` or `.step` file on
  the computer copied into the workspace. A board from GitHub keeps its paths inside its repository.

### Changed

- `cad link` and `cad show` print one more line, on stderr, when the workspace names a model page of its own
  (`viewUrl` in cad.config.json, or `CAD_VIEW_URL`): where the links lead. `--md` still prints its one line.

Upgrading: a model past the limits, or one with a broken corner, that used to be read is now refused, and names
what to fix. No printed size moves.
