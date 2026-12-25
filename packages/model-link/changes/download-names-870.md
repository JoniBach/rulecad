---
title: a model made from mid.stl is saved as mid.stl
bump: patch
---

### Fixed

- `filename(m, ext)` gave `mid.stl.stl` for a model whose source is a print file's name (`src: 'mid.stl'`, as a model
  dropped onto the model page has): the source kept its extension and the name added another. A source ending `.stl`
  or `.3mf`, in any case, now gives that up for the extension asked for: `mid.stl`, or `mid.3mf`. A source from `cad`
  is named as before (`cap@0.6.0.stl`: a version's dots are not an extension).

### Changed

- The refusal of a 3MF whose objects cannot fit one bed (`bambu3mf`, and `threemf` through it) is marked
  `tooMany: true` on the error, so a program can tell it from any other failure and offer fewer parts. Its words are
  unchanged (issue #870).

Upgrading: nothing to change. No printed size moves.
