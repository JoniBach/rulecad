---
title: The finish squares more exits and fills more corners where tracks are crowded
bump: patch
---

### Fixed

- `finishCircuit` left the thin-picro module with 4 tracks leaving a pad at an angle and 3 to 6 acute corners, so its
  check failed. It now finishes them:
  - a track whose straight square exit has no room crosses over at 45° to the line it carries on along (a dog-leg);
  - where there is no room from the middle of the pad's edge, the track leaves from further along it, its copper still
    inside the pad's width;
  - a short track between two pads leaves both square (the second end used to undo the first);
  - a piece across an acute corner may come as near to something as the two tracks it joins already do (it lies
    between them): a corner beside tracks packed a hair under the clearance is filled;
  - two tracks of a net that leave one point side by side are drawn as one piece of copper as far as they go together,
    and the corner where they part is filled; two that lie along each other, never half a track apart, are no corner.
    Where the track moved is the wider of the two, its copper along the other reaches past the other's edge by half the
    difference in their widths, and that part is not checked for clearance (on the thin-picro module, 2 thousandths of
    a millimetre nearer a via than the copper already there).
- A clearance met to within a millionth of a millimetre counts as met (coordinates read from a board file carry
  rounding).

Upgrading: a board with `finish: true` (or `smooth: true`) may come out with some tracks redrawn where they used to be
left, so its copper can differ from the last build. No printed size moves.
