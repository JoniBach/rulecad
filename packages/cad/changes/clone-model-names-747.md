---
title: cad clone writes each 3D model only to its own file under models/
bump: patch
---

### Fixed

- Security: `cad clone` named each 3D model's mesh file after the model's path as the board gives it, split at `/`
  only. On Windows a backslash is a folder break too, so a board from someone else with a model path such as
  `${KIPRJMOD}/x/y/a\..\..\..\projects\home\objects\box.wrl` could overwrite a file of the workspace (a design, an
  assembly, a rule set) with model data. The path is now split at `/` and `\`, and the name and the KiCad library folder
  are made plain: letters, digits, `.`, `-` and `_`, no dot at the start or end, no name Windows keeps for a device
  (CON, NUL, COM1 get a `_` after them), at most 100 characters. A model from KiCad's library with no folder, or `..` as
  its folder, goes in `models/kicad/other/`, and two models that would share a file are told apart with `-2`, `-3`
  after the name. A model is never written over a file already in `models/` that holds another model (from an earlier
  clone of another board) or a file of your own: it is given a name of its own; a clone of the same board again keeps
  its file. Upgrading: a model whose name was already plain keeps its file (the kit's examples are unchanged); a
  clone of a board whose model names held other characters writes them under the new names, which its rule set records.
  No printed size moves.
