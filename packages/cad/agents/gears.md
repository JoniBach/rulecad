# Gears: pairs, racks, planetaries and how a mesh is checked

Notes for AI agents on gears (`v.gears`, from @rulecad/gears), from `npx cad agents gears`. They add to AGENTS.md.
EXAMPLES chapter 8 drives a rack from a pinion, and EXAMPLES chapter 9 winds a spool through a planetary; chapters
10 and 11 put a motor on them. @rulecad/gears' README has every call and formula.

## Drawing a gear
- A gear is drawn from its **module** (the size of a tooth, in mm: gears that mesh share it) and its **teeth**, with
  the pressure angle 20° unless said: `v.gears.spur({ module: v.module, teeth: v.teeth, width: v.width, bore: v.bore })`,
  `v.gears.rack({ module, teeth, width, height })`, `v.gears.internal({ module, teeth, width, rim })` for a ring;
  `helical` and `herringbone` too. Each is a variable with its rule; the diameters follow (pitch = module × teeth).
- A spur gear's first tooth is on +x, its axis along z, its face on the bed: it prints flat with no supports. A rack
  lies along x, its pitch line on y = 0, its teeth up +y. Give the width as whole layers (`printer.layer * 30`).
- Fewer than 17 teeth at 20° are undercut: give a profile `shift` (the gears package names the least, "give a profile
  shift of at least 0.19"). Keep the module at least twice the nozzle; `v.gears.printable(model, printer)` reads a
  gear against the printer (`gear.module`, `gear.root`, `gear.tip`, `gear.layers`).
- Choose a planetary's teeth with `v.gears.planetary({ module, ratio, planets, held, input, output })`: it finds the
  teeth for the ratio and checks the planets go in evenly. Never work the teeth out by hand.

## Placing a pair
- The **centre distance** is where the axes must be: m (z₁ + z₂) / 2 for two outer gears, m z / 2 + x m above a rack's
  pitch line for a shifted pinion, more for shifted pairs. Put it in a variable whose rule says so, and place the axes
  (anchors) by it.
- Say which joint drives which in the assembly, never a ratio by hand: a joint's `"mesh": { "with": "knob", "module":
  "pinion.module", "teeth": ["pinion.teeth", "rack.teeth"], "shift": ["pinion.shift", 0] }` reads the gears' figures
  from the parts, so they can't disagree; a planetary is an entry in `"planetary"` naming its sun, planets, ring,
  carrier and the one that drives.

## How a mesh is checked
- `cad check` on the assembly works out the ratio (`knob drives slide: 43.98 mm of rack a turn`), the contact ratio,
  the phase that puts a tooth in a gap, and whether the axes are where the gears need them (`mesh.centre`), measuring
  each mesh from the teeth as drawn. Axes closer than the gears need eat their backlash (0.15 mm unless given) and
  past it jam the teeth; too far apart, they knock, and under a contact ratio of 1 the drive jumps
  (`mesh.contact`). `mesh.tipClearance` says the `addendum` that gives shifted tips their room back: draw each gear
  with its figure and give the mesh the pair (`"addendum": ["pinion.addendum", "wheel.addendum"]`); `mesh.face`
  says how much of two faces overlap along their axes: move one along its axis, never the teeth.
- Fix a mesh finding by moving the axis or changing the teeth or shift by their rules, never by widening the
  backlash to pass. Report the ratio, the contact ratio and the centre distance with their numbers.
- Then `cad check <assembly> --sweep` turns the driving joint through its travel with the others following, and names
  any teeth or parts that touch on the way.
- A gearbox's play and twist are estimates until measured: the machines note says how they enter a machine's error
  budget (`npx cad agents machines`). `@rulecad/gears/diagram` draws a pair as a textbook does, to show the person.
