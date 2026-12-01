---
title: frame generators fit the outside asked for and refuse frames the kit cannot build
bump: minor
---
### Fixed

- A frame asked for by its `outside` did not fit in it: its feet and end caps were left out. On levelling feet a box
  asked for at 340 x 340 x 408.5 mm needed 344 x 344 x 452.1 mm. `outside` now means the whole frame, its feet and
  end caps fitted: the beams come out smaller by what those add (a levelling foot reaches 41.6 mm below its upright in
  2020, its pad screwed to the middle of its range, and 2 mm past the beam each side; a printed end cap adds 2 mm).
  An outside on castor plates is refused: the castor is bought, not drawn, so its height is not known.
  An outside too small for the beams or the join's taps is refused counting the feet and end caps too, with the
  least outside that fits.
- A bracket, gusset, hidden or anchor join with no fitting, and a cube join, made a frame cad could not build, with a
  warning at every join. Each is now refused by name, saying what is missing (the printed fitting or the bought sets
  that would do), unless the join asks for an estimate: `{ kind: 'cube', estimate: true }`.
- A join that holds by slots on a profile with none (a round tube, a round bar, an angle, a square tube) is refused,
  naming the profile, where cad check used to fail every join. A blind join on a tube now gives this refusal.
- An inside too narrow for a blind or end-tap join's taps (two of them in every beam between two uprights, 37 mm in
  2020) is refused, naming the join and the least inside, where cad check used to fail every join.
- A blind join whose hex key cannot reach its head through the access hole across the post was made: in OpenBeam's
  1515 the slot's floor slants down into the key's way, and cad check failed a corner (`fasten.access`). The
  generators now refuse it by name, asking the question cad's frame sizing asks (`blindKeyBlocked`, moved here from
  cad), and name the joins left.
- A blind or end-tap join given a fitting (its screws hold it, so it has none) was made with the fitting ignored. It
  is now refused, saying the join has no fitting to choose.
- A shelf with no clear bay was refused with "the height is above 0" first; it now gives the bay alone.

### Added

- `envelope` in every generator's result: `{ size, from }`, the box round the beams and their feet and end caps
  (null on castors). `outside` stays the beams' own box.
- `FRAME_JOINS[kind]` is `{ corners, builds }`: `corners` is the arrangement it used to be (`face` or `node`),
  `builds` is `'yes'`, `'with a fitting'` or `'no'`. `join.estimate`. `joinTapDepth(thread, material)`, the depth a
  blind or end-tap join taps a beam's end. A levelling foot's model gains `reach`, how far it stands below the end. `blindKeyBlocked(B, place, slot, thread,
  screw, name, corners)`: whether a blind join's hex key reaches its head (cad's frame sizing asks it too).

For someone upgrading: frames asked for by `outside` come out smaller, by the height of their feet and caps (and by
a foot's rim, 4 mm across, on levelling feet), so their printed lengths move; frames asked for by `inside` do not
change. Code that read `FRAME_JOINS[kind]` as `'face'` or `'node'` reads `FRAME_JOINS[kind].corners`. A generated frame
joined cube, or bracket, gusset, hidden or anchor with no fitting, needs `estimate: true` to be made as before, and a blind or end-tap join loses any `fitting` it was given.
