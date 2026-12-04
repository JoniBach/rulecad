---
title: The readers of KiCad's files refuse text over 64 MB, saying what it is and the limit
bump: patch
---
### Fixed

- `fromKicadPcb`, `fromKicad`, `wrlMesh` and `stepBounds` read whatever text they were given, however long, and parsed
  it into many times its size: a board or a part's model from someone else's repository (what `cad clone` downloads)
  could fill the memory. Each now refuses text of more than 64 MB before it parses any, saying what it is and the
  limit (`the KiCad board is more than 64 MB of text, the most @rulecad/pcb reads`). A large board is a few MB, and so
  are KiCad's largest models.

For someone upgrading: nothing to change unless you read KiCad text of more than 64 MB, which is now refused. No
board, footprint or model under that size reads differently, and no printed or fabricated size moves.
