---
title: The names other libraries use for another thing are renamed
bump: minor
---

### Changed

Six names here meant one thing and another in a second library (#490), so each is renamed for what it draws here:

- `countersink` is `countersinkCut`, `nutPocket` is `nutPocketCut` and `nutTrap` (a lead-screw nut's pocket) is
  `nutTrapCut`: @rulecad/fixings' `countersink`, `nutPocket` and `nutTrap` take a thread by name.
- `beltClamp` is `beltComb`: @rulecad/frames' `beltClamp` draws a clamp from its model.
- `outline` is `rectOutline`: @rulecad/frames' `outline` is a profile's section.
- `size` is `planSize` (an outline's or a solid's size in plan): @rulecad/flexures' `size` is its sizers.

Their refusals name the new names.

Upgrading: the old names still work for one more release and are the same functions; move to the new ones. No
printed size moves.
