---
title: two joins at one end add their springs
bump: patch
---
### Fixed

- Where two joins hold one beam end at the same place (a printed brace bracket beside the blind join asked for), the
  frame model put two rigid links between the same points, which left the solve with a freedom nothing held, and
  kept only one of the two springs. It now puts one link and holds that end by both springs side by side, their
  stiffnesses added, in frame checks and in frame sizing alike.
- A generated frame's `frame.generated` says how many corners are braced: "16 joins (blind), 8 braced with printed
  brackets", or, on printed bracket joins, how many of them are drawn braced.

For someone upgrading: a generated frame with `braces` now keeps its asked joins (see @rulecad/frames), so its
frame.rack figure for a braced side rises instead of falling (the default box braced on all four sides: 68 N/mm, where
it was 5.34 N/mm and warned); its order, shopping list and cut sheet carry both joins' screws, nuts and holes. No
printed size moves.
