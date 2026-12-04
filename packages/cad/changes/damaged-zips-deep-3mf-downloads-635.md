---
title: A damaged zip, a 3MF nested too deep and a board or part model over 64 MB are refused in plain words, naming the file and the limit
bump: patch
---
### Fixed

- `cad measure` and `cad match` on a 3MF whose zip is damaged (a size or place in it that points past the file's end)
  gave Node's own `RangeError ... out of range`. Every place and size the zip gives is now held against the file's
  length before it is read, and a wrong one is refused as `part.3mf: a damaged zip file: entry 2 (3D/3dmodel.model)
  runs past the end of the file`: the file, the entry and what is wrong with it. So is an entry that is not where the
  zip's list of files says, a list of files that is not one, and packed data that does not unpack. An entry whose
  packed size ran past the end used to be read with what there was; it is refused too.
- A 3MF with objects held more than 16 levels deep inside each other was read with the deeper ones silently left out,
  so the model measured smaller than it is. It is now refused, naming the object and the limit (`the 3MF holds object
  1 (3D/3dmodel.model) more than 16 levels deep inside others, the most cad follows`). A 3MF object that holds itself
  was read as 16 copies of what it holds; it is refused as one that has no end.
- What `cad measure` and `cad match` say of a file they refuse now starts with the file's name, since both take more
  than one file.
- `cad clone` read a board and each of its parts' 3D models (VRML, STEP) whole, whatever their size, from the board's
  folder or downloaded from its repository or KiCad's library. It now reads up to 64 MB of each: a download is stopped
  there (at once, when the server says its size), a larger board is refused (`the board hw/big.kicad_pcb is more than
  the 64 MB cad clone reads`), and a larger model is left out with a note.
- `cad clone`'s notes named a model that was left out by the last part of its path, so two of one name in different
  folders read the same. A board's own model is now named by its path in the board's folder (a board read from a file)
  or in its repository (a board from GitHub), and any other by the whole path the board gives (`note: no 3D model for
  hw/lib/usb.wrl: its .wrl file is more than the 64 MB cad clone reads`).

For someone upgrading: a 3MF that nests its objects more than 16 deep, holds an object inside itself, or has a zip
entry cut short used to be read (with parts missing) and is now refused: open it in a slicer and export it again. A
script that reads `cad measure`'s refusals finds the file's name in front of them, and one that reads `cad clone`'s
notes finds a longer name for the model. The limits are in `MESH_LIMITS` (`depth: 16`, `download: 64 MB`) beside the
others. No printed size moves.
