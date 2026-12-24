---
title: cad check ends with a tally, says its failures again at the end, takes --fails, and says where each overlap is
bump: minor
---

### Added

- `cad check` ends with a tally of its findings, such as `178 pass, 98 notes, 1 warning, 3 fail`; a level with none
  is left out, so a check with nothing failing has no "fail" in it (`11 pass`). A check longer than
  twenty lines (an assembly's often runs to hundreds) says its warnings and failures again, together, just before the
  tally, so none is lost among the passes. Every command that prints a check's findings ends with the tally.
- `cad check --fails` prints only the warnings, the failures and the tally. With `--json` it gives only those
  findings.
- A `--json` answer whose findings are a check's has `tally`, `{ pass, info, warn, fail }`, which counts every
  finding, also with `--fails` (`schemas/check-output.schema.json`).
- An overlap says where it is: `a.body and b.body overlap by 400 mm³, centred at [7.5, 6, 5] in a space 5 × 8 × 10 mm`.
  Each pair in the finding's `refs.overlaps` has its `box` (`{ lo, hi }`, mm) and `centre`, and the finding's `at` and
  `box` are those of the largest overlap. The box is taken from the solid the two share (Manifold's, or JSCAD's where
  Manifold can't read a part).
- Did-you-mean for a rule set (`no rule set "headphone" (rules/headphone.json): did you mean "headphones"?`, in a
  design's `uses` and in an assembly's expressions) and for a design (`no design at projects/home/objects/blok.{js,json}:
  did you mean "block"?`).
- Where the raw numbers in a design's code list a polyhedron's faces, the finding says so, and says to keep the faces in
  a `.json` file the design imports (`refs.faces`: those lines).

### Changed

- **A surface with holes in it now fails `cad check`** (`print.closed`, fail: edges with nothing on their other side).
  It was a warning: a slicer may patch the holes, but it guesses at the shape to do so. `cad release` is refused on it
  in the same way, and `cad plates` (and `cad kit`) fail it in each bed's check. `@rulecad/printcheck` on its own still warns of it, as does the viewer.
- The overlaps kept in `.cache/overlaps.json` are kept with their box, under new keys: the first assembly check after
  the update measures each pair that touches again (minutes, for a machine), and later checks read them as before.
- `cad export --open`, where the 3MF can't be opened (no Bambu Studio on a Mac, nothing for .3mf files elsewhere), says
  in plain words that the file is written, where, and to open it in the slicer you use, beside what the system said.
  Before, it gave the system's message alone.
- `cad optimise --watch`: once the run is over and the live view is showing its end, the page's button reads "Close the
  view", and it (or a POST to /stop) ends the view, and the command, at once. Before, the view went on for its ten
  minutes whatever was asked.

Upgrading: no design of the kit's own fails that passed before (the templates, the coupons and the examples, whose
nightly list, `examples/expected-findings.json`, holds no surface with holes); a design of yours with an open surface
now fails its check: close the surface (a polyhedron needs every face listed; solids that only touch need to overlap a
little before a union). A program that read the text of `cad check` line by line sees the tally at the end and, after
a long check, its warnings and failures twice. No printed size moves.
