---
title: fasten.access says when a key's reach is a near key's, and cad's own temperatures are in degC
bump: patch
---
### Fixed

- `fasten.access` says when the `hexkey` rule set lists no key of a screw's size. The check takes a key's width and
  long arm from that set, which holds 1.5 to 12 mm: for a 1.3 mm key (an M2 countersunk screw's) or any inch key it
  used the long arm of the next size up and a width worked out from the key's flats, and the finding read as if those
  were the key's own. The finding now ends "The hexkey rule set lists no 1.3 mm key, so its reach is taken as the
  1.5 mm key's long arm and its width is worked out from its flats: near figures, not that key's own", and its
  `values` have `nearest_key`, that size. The verdict and the figures are as before: where the room over a head is
  tight, measure the key.

### Changed

- The working figures cad keeps for a warm frame (`FRAME_HEAT.built`, the air a frame is built in, and
  `FRAME_HEAT.margin`, how far under a plastic's softening point a printed part must stay) and for a motor's room
  (`MOTOR_CHECK.room`) give their unit as `degC`, as the rule sets write a temperature; they gave `°C`. Only the unit
  each figure carries is respelled: the figures are the same, and the words of a finding still say °C.

Upgrading: nothing to change, unless a program of yours compares these figures' units as text, or reads the whole
text of a `fasten.access` finding for a small or an inch key. No printed size moves.
