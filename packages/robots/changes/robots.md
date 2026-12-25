---
title: SVG lengths scaled rightly, poses on an arm's far side found, figures said cleanly
bump: patch
---
### Fixed

- `svgToStrokes`: a length in a shape given in mm, cm or in is that size on paper in a drawing with a `viewBox`, as it
  already was without one. Before, it came out 96/25.4 (3.78) times the viewBox's scale: `r="5mm"` on a 100 mm page of
  100 units was drawn 18.9 mm. This differs from a browser, which counts such a length as CSS pixels.
- `svgToStrokes`: a percentage is of the viewport's width for an x, its height for a y and its diagonal over √2 for a
  circle's radius (SVG 1.1), where every one was of the page's longer side. One in a page whose size is not given is
  warned of (`svg.length`).
- `svgToStrokes`: a nested `<svg>`'s own size and place are read by the same rules. One of `width="50"` was drawn 13.2 of
  its parent's units wide, a percentage was not read, and with `unit` given the unit was counted twice. A page sized in
  plain numbers is that many of the `unit` given, in the `width` and `height` returned too.
- `svgToStrokes`: shapes hidden by `visibility` are not drawn, nor a drawing whose own `<svg>` says `display: none`; a
  style that shows a shape wins over an attribute that hides it, as in a browser. A `transform` in a `style` attribute,
  which is not read, is warned of (`svg.transform`).
- `ik`: the numeric solver tries again from the other side of the arm before it says a target cannot be reached. On
  six arms it missed 2 of 360,000 reachable targets, where it missed 688. A target it cannot reach takes about twice as
  long to refuse.
- `planToolpath`: on an arm the numeric solver works, a stroke it could not get to from the end of the last one is tried
  afresh, as the pen is up. Of 400 drawings of two strokes in random places on a three-joint arm, 120 were refused as out
  of reach though each stroke alone was drawn; now none is.
- Refusals say NaN and Infinity by name, where they said `null`, and `planToolpath` gives its tolerance to three
  figures (`0.1 mm`, not `0.09999999999999999 mm`).

Upgrading: a drawing with lengths in mm, cm or in, or percentages, inside its shapes plots at a different size: look at
the preview before you draw it. One that uses plain numbers and has no `<svg>` inside another, as drawing programs save, is unchanged. No printed size moves.
