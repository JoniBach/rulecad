---
title: Motor, load, wire, power, frame and problem figures are range-checked, and refusals name the file and field
bump: patch
---

### Fixed

- A figure out of the range it makes sense in is refused by its file and field, rather than worked into a confident
  nonsense finding: a motor's `speed`, `margin`, `current` and `deflection` (above 0) and `duty` (above 0, up to 1);
  a lead screw's `lead` and `diameter`; a belt's `teeth`, `pitch` and stretch figures; a load's `mass`; a wire's
  `current`; the power's `margin`; `frame.limit`; and a problem's `cell`, `stress`, `strain` and `thickness` (above
  0). A number as written fails the schema check (`schema`, naming the file and field); an expression that comes out
  of range is refused when the assembly or problem is read. A lead screw of diameter 0 used to give a torque of
  -1e18 N, a frame limit of 0 "Infinity times over".
- A motor's `speed`, `margin`, `duty` and `deflection` are read as expressions, as the schema types them: a speed of
  `"300"` is 300 rpm, no longer refused as a string. A deflection that does not read (`"oops"`) is refused naming the
  field; it was checked against 0.2 mm without a word.
- `"gravity": [0, 0, 0]` is refused by the file and field (it gave a tipping moment of NaN N m).
- A problem file whose cell is larger than its space, a load with a force of all naught, or a stress limit of 0 is
  refused naming the file and field (each used to end in "cell 0's stiffness is NaN" or "(got undefined)").
- A frame option that does not read names its field (`frame.limit: "abc": ...`), not only the expression.
- A device mount at a percentage address (`rail.front@50%`) builds, at the same place as in mm; it stopped the check
  with "can't read %".
- Inside a generated frame, refusals number the assembly's own fastens and joins by their place in its file (the only
  join is `join 1`, no longer `join 17`), and the frame's own as "the generated frame's join 3"; an address past the
  end of a beam names the beam item, its profile and its length (`"x3.top.1@400" is past the end of x3
  (profile-2020-misumi-hfs5 x 300)`).
- A printer rule set that is there but does not resolve (a bad reference) is refused when a design is built, naming
  the set, its file and why; it was dropped as if no printer were set, and the design drawn for none.

Upgrading: an assembly or problem with one of these figures out of range, or a printer rule set that does not resolve,
now fails with a reason where it used to give strange findings; put the figure right. Refusals inside a generated
frame carry different numbers. No printed size moves.
