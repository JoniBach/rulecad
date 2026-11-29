---
title: frame sizing can give each design its own end springs
bump: minor
---
### Added

- `sizing(model, o)` takes `ends`: a function of a design (each group's choice by name) that gives the element end
  springs that change with it, `{ [element id]: { a, b } }`. Each end given takes the place of the frame's own for
  that design; the ends it leaves out are kept. A join's stiffness follows the size of the beams it joins, so a
  frame of joined beams can now be sized with each section on its own join's spring rather than the drawn one's.
  It is asked once a design, of the frame alone: the other frames in a model list (the same frame joined other
  ways, its joins rigid) keep their ends. Refused by name (`fea.frame.input`): an `ends` that is not a function, or
  that returns anything but `{ [element id]: { a, b } }` naming elements of the frame.

Upgrading: nothing changes for a call without `ends`. No printed size moves.
