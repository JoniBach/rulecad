---
title: The readers of KiCad's files refuse text over 64 MB, or made to unfold into far more than its size, saying the limit
bump: minor
---
### Fixed

- `fromKicadPcb`, `fromKicad`, `wrlMesh` and `stepBounds` read whatever text they were given, however long, and parsed
  it into many times its size: a board or a part's model from someone else's repository (what `cad clone` downloads)
  could fill the memory. Each now refuses text of more than 64 MB before it parses any, saying what it is and the
  limit (`the KiCad board is more than 64 MB of text, the most @rulecad/pcb reads`). A large board is a few MB, and so
  are KiCad's largest models.
- Text within 64 MB could still be written to cost far more than its size. A model's face of millions of corners was
  fanned into as many triangles (4 MB of text into most of a gigabyte), and every bracketed list of a board took some
  200 bytes once read, however short: 12 MB of the one or 20 MB of the other filled the memory. `wrlMesh` now refuses
  a model of more than 2 million triangles, or of more than three times as many points in one shape, and
  `fromKicadPcb` a file of more than 4 million bracketed lists (a large board has a few hundred thousand), each saying
  its limit: `the VRML model has more than 2,000,000 triangles, the most @rulecad/pcb reads`. What is within the
  limits is read in less memory than before.
- Text made so that a reader began again from every place in it took time with the square of its size: 256 KB of
  `coordIndex[` took `wrlMesh` ten seconds, 256 KB of `\"` took `fromKicadPcb` a minute and 128 KB of pads with no
  `(layers` took `fromKicad` as long, so a file of the size that is read would have taken days. Each of the four
  readers now takes time in proportion to its text, whatever is in it.
- `fromKicad` on a footprint whose courtyard has hundreds of thousands of corners gave `RangeError: Maximum call
  stack size exceeded`. It is measured.

### Added

- `wrlMesh(text, unit, { triangles })` reads with another limit than 2 million triangles.

For someone upgrading: nothing to change unless you read KiCad text of more than 64 MB, a board of more than 4 million
bracketed lists or a model of more than 2 million triangles, which are now refused. No board, footprint or model
within those limits reads differently, and no printed or fabricated size moves.
