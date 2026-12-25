---
title: strained gaskets fail, and a wheel plate comes as it prints
bump: minor
---
### Changed

- A printed gasket strip strained past its plastic's limit now fails `fitting.margin`, as every other printed part
  does. It only warned: a strip for a 2 mm gap, strained 7.6% against PETG's 1.9%, came back as a warning. A strip
  within the limit but short of the margin asked (from 1 to 2) still warns.
- A failing margin says it the right way round. A printed part past its strength read "0.27 times under PLA's 39
  MPa"; it now reads "3.78 times over" it (its stress over the strength). A margin of 1 or more still reads "times
  under". The figures in `values` are as they were.
- `wheelPlate(m)` gives the plate as it prints, upside down on the bed, as every other printed part's solid comes. It
  gave the plate fitted, 1.5 mm off the bed, so a print check of what it returned failed `print.off-bed`. Ask for
  the fitted plate by name: `wheelPlate(m, { pose: 'fit' })`. `@rulecad/cad` names the pose in every call, so an
  assembly's carriage and its plate on `cad plates` are as they were.
- `shelf({ shelves: 0 })` is refused, as the message always said (1 to 20). It was taken, and gave a box.

### Fixed

- Documents that disagreed with the code: a hinge's pin is M4 by default (its JSDoc said M3); the note on
  `GUIDE_KINDS` no longer says wheels, rods and belts are still to come; the belt drive example's masses are the
  ones the code gives (17.1, 4.5 and 18.3 g); `beltClampModel`'s types name `carriageDepth` and `rodsLayout`'s name
  `printer`, both of which the functions always took; and the README names the four levels a
  finding can have, `info` (a note) among them.

Upgrading: a gasket strip that warned may now fail (give a wider gap, or a smaller squeeze); code that drew
`wheelPlate(m)` in place adds `{ pose: 'fit' }`; a shelf asked for with `shelves: 0` is a `box`. This is a minor, not
a patch, because each of the three can fail or refuse what passed. No printed size moves: every part is drawn to the
same sizes, and the wheel plate's print pose is the one `pose: 'print'` already gave.
