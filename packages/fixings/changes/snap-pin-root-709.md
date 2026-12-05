---
title: A snap pin is drawn with a solid root and checked on the arm it really has
bump: patch
---

### Fixed

- A snap pin's slot used to run down three times the pin's diameter from its tip: on the default `snap pin 4x6`
  (10.8 mm tall) that is 12 mm, right through the 2 mm foot, so the two halves were joined only by the foot's rim
  either side of the cut, and the strain check took each half as a 12 mm arm when it bends over about 5 mm. Now the
  slot ends 1 mm above the foot unless `slot` is given, as the kit's printed pins have it, and each half is reckoned
  as an arm from the slot's end to the barb's widest point (the slot less the barb's lead). `pin.snap` and
  `pin.strain` say how long the arm is, and `pinModel(...).snap.arm` gives it. `pin.strain`'s values gain `arm`,
  and its `slot` is null where no slot on that shaft keeps the barb.
- A `slot` that would run into the foot, or stop inside the barb's lead, is refused by name, with the longest slot
  that ends at the foot's top.
- A snap pin's halves are held to a new rule, `fixings.snap_pin_brief`: 2.2 times the plastic's yield strain (3.2%
  for PLA), set from the launcher's fit test pins, which bent up to 3.10% by this sum and clicked through whole. It
  was the annular snap's 70% (1.02% for PLA), which every pin the kit has printed is over. It is an estimate until
  the holds coupon's six loose snap pins (MEASURE.md row 40) are pushed through.

### Changed

- **Printed sizes move.** The default snap pin's outside is the same (foot, shaft, barb and tip), but its slot is
  shorter: on `snap pin 4x6` it runs 7.8 mm down from the tip to 3 mm above the bed, not 12 mm through the foot. Its
  halves are stiffer, so it takes more to push in: about 68 N for `snap pin 4x6`, where 6.2 N was reported. A pin
  drawn with its own `slot` (the launcher's pins, the fit test plate, the holds coupon) is drawn as before.
  `v.flexures.snapPin` is the same function and changes the same way.
- Short pins with the default 0.4 mm barb now fail `pin.strain`: `snap pin 3x4` bends 5.19% (it names `barb 0.22`)
  and `snap pin 2.5x4` 3.89%. `snap pin 4x6` (3.09%) and longer pins pass.
- `snapPinModel` takes the shaft's `length` as `snapPin` does, and needs it or `slot`: without either it used to take
  a 12 mm slot for a 4 mm pin, and now says to give one. Its result also gives `slot` and `arm`.
- If you upgrade: a design that gave a `slot` reaching into the foot is refused, and the message says the longest
  that fits; leave `slot` out for the new default. Socket depths do not change: the shaft's length is the same.
