---
title: Silkscreen given without a layer is printed on the top of the board; any layer but top or bottom is refused
bump: patch
---

### Fixed

- A silkscreen label or bar in a board's `silk` list given without a `layer` was passed on with no layer at all. No
  fab file printed it, so the board passed its checks and came back from the fab without the label. It now goes on
  the top silkscreen, as a part does when it names no side.
- A silkscreen entry naming a layer other than `'top'` or `'bottom'` (`'front'`, `'F.SilkS'`) was lost the same way. It
  is now refused before anything is built, with a message naming the entry and its text: "the board's silkscreen 2
  ("HELLO"): its layer is "front", and it must be 'top' or 'bottom' (or left out, for the top)".

Upgrading: a board whose silkscreen names its layer, as the kit's own boards do, makes the same files as before. A
board with silkscreen that named no layer now has those labels on its top silkscreen file, and its pictures show them;
nothing else printed or made moves. A board naming another layer stops with the message above: give it `'top'` or
`'bottom'`. cad builds such boards again rather than reading a kept build, as the board engine has changed.
