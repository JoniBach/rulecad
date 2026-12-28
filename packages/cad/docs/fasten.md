# Assemblies: screws, pins and magnets

Part of [the `cad` reference](../README.md): the relations that hold parts together, and what `cad check` and
`cad list` make of them.

<!-- contents -->
**Contents**

- [Screwed joints: `fasten`](#screwed-joints-fasten)
- [Pins, magnets and printed bolts](#pins-magnets-and-printed-bolts)
<!-- /contents -->

## Screwed joints: `fasten`

A joint held by screws is one relation, and it knows the screw:

```json
"fasten": [
  { "screw": "M3 cap", "through": ["bracket"], "into": "base", "at": ["bracket.h1", "bracket.h2"] },
  { "screw": "M3x16 cap", "through": ["cover", "frame"], "into": "frame-back", "holes": "cover.body", "nut": true, "washer": true }
]
```

`screw` names the thread and head as `@rulecad/fixings` reads them (`M3 cap`, `M4 button`, `M3x12 countersunk`,
`6-32 UNC cap`). `through` lists the parts the screw passes, in order from under its head, and `into` is the part it
ends in. The screws' places are given one of two ways: `at`, an anchor on each screw's axis (a point on the hole's
centre line, the anchor's axis along the screw), or `holes`, a part whose own round holes are the places (for a
circuit board, its mounting holes).

`nut` (`true`, `hex`, `square` or `lock`) says a nut holds the screw where the last part does not; `washer` puts a
plain washer under the head; `length` gives the length where the name has none; `torque` gives the tightening torque
in N m. A screw across a yoke or a split clamp ends in the part under its head: name that part first in `through` and
again as `into` (`"through": ["fork", "block"], "into": "fork", "nut": true`), and place each screw with `at`, an
anchor whose axis points from the head into the part.

Along the axis, the part's first stretch of material is the side under the head, and the rest is the far side. Add one
with `cad add fasten <project>/<assembly> --screw "M3 cap" --through bracket --into base --at bracket.h1,bracket.h2`.

Nothing about the holes is declared. Each part is read as drawn: along the screw's axis the mesh is sliced, and the
outline round the axis gives the hole's centre, its diameter (across its corners, as it was drawn) and where it
starts and stops. From that the check says:

| Finding | What it checks |
|---|---|
| `fasten.holes` | One axis runs from under the head through every part: a hole 0.05 mm or more off it fails, with the distance |
| `fasten.stack` | The parts lie face to face along the screw: walked from under the head, the far face of each is within 0.05 mm of the near face of the next. A gap fails, naming both parts and the gap, as the screw would be lengthened across air and clamp nothing (a part placed wrong). Where a fit between the two gives a range that holds the gap, the gap is meant, and it warns, naming the fit. A spacer that fills a gap is a part in `through`; a beam whose own material fills the gap (its slot's lips, clamped between a rail and a strip of nuts under them) is no gap |
| `fasten.slot` | Into a beam's slot: each screw over a slot's centre line within its hole's play, square to the face and along the beam, its nut's whole length in the slot: a nut that runs past an end of the beam fails, naming the end (see [Fastening into a slot](frames.md#fastening-into-a-slot)) |
| `fasten.clearance` | Each part passed through has a clearance hole for the thread as drawn on this printer, between the close and the loose figure; it says what the hole measures and what it should be |
| `fasten.end` | The far end is a pilot, a hole to tap, a thread drawn to print, an insert's hole or a nut's seat of this thread (a pocket on the far face, or a slot across the screw partway along it, as `v.fixings.nutTrap` cuts), or a clearance hole with `nut`; into a motor, one of its own threaded mounting holes. For a bought screw in a pilot, a hole to tap or a thread drawn to print, it names the hole its thread's strength is worked on: a pilot or a hole to tap as printed, the size drawn less the printer's `hole_comp` (an estimate on the X1C) and never less than the thread's basic minor diameter, or as drawn in a part that is not printed; a printed thread by its drawn tips. A wider hole leaves a shallower tooth, so `fasten.seat`, `fasten.torque` and `fasten.load` find the thread strips sooner. A printed thread whose tips are as wide as the screw or wider (drawn for a larger screw) fails: its teeth hold nothing. So does one whose tips are narrower than this screw's own thread is drawn, less `FASTEN.size` (drawn for a smaller screw): the screw would cut the plastic away to go in. Each names the thread its tips look drawn for |
| `fasten.length` | The length chosen where none is given: the shortest sold length that fits the stack as measured (into a motor, the longest that stops short of the end of its thread). A given length is checked for reaching the far end, bottoming out in a blind hole (1 mm is kept at the tip) and standing more than a diameter proud |
| `fasten.wall` | The plastic round the far hole, side by side halfway along its first full-size stretch (where the thread is, not a bore it runs on into), where the screw forms its thread in a printed part or holds in an insert: the thinnest side is held to the thread set's `insert_wall` for an insert, and for a pilot, a tapped or a printed thread to the wall a boss `fixings.boss_diameter` across (twice the screw's diameter, a screw maker's guide) leaves round the hole as drawn. A thinner side warns, naming the side (`+y`) and the wall |
| `fasten.engagement` | The thread engaged at the far end against the rule for what it is in: the thread's `pilot_depth` or the engagement rule for the part's own material, else the project's, an insert's length, a nut's height; into a motor, its own thread's depth, and at least one diameter (`engagement.steel`, as `motor.mount` holds it). A short one names the length or the depth that would do |
| `fasten.material` | A part with a `material` of its own that the screw check cannot read: no material of the kit's (`pla`, `petg`, …, `al6061`, `s275`, `ss304`), no class (`plastic`, `aluminium`, `steel`), none of their other names (`mild steel`, `6061-T6`, `stainless`) and no rule set of the workspace's, by its whole name or by any word in it (`aluminium 6061` reads as `al6061`). It warns, once for the part in each fasten entry, that the part's thread and seat are judged as plastic (a reference's are not judged), and says which names it knows. Words that read as two classes are not guessed between |
| `fasten.seat` | The head (or its washer) has a flat seat as wide as itself and square to the screw, read under the head from the part; a countersunk head has a countersink of its angle. It says the force and torque the seat takes on the part's own material, else the project's, and the most to tighten to: half that (`fixings.load_margin`, since the clamp a torque gives scatters by a quarter to a third) within a screw tightened fully, on a joint with a load or without, and for a screw in a thread in plastic the less torque that clamps with half what the thread is estimated to strip at. With `torque` it holds the clamp that torque gives against what the seat takes, or a beam slot's lips under the head, as `fasten.torque` holds a thread in plastic: it passes at half what the seat takes or less, warns past half (naming the most to tighten to, and a washer that would bring it under half), and fails past all of it, naming the washer that would bring it within |
| `fasten.torque` | A `torque` given, held against what it would break. A printed bolt: the clamp it is turned to (T = K d F with steel's nut factor, an estimate for a printed thread) against what the bolt breaks at, in a thread printed in the part the weaker of the two's teeth, about twice over (`fixings.load_margin`); a turn that would break it fails, naming the most to turn it to. A steel screw into a thread made in the part itself (a pilot, a tapped or a printed thread), with a load on the joint or without: its clamp against what the thread is estimated to strip at; past half that it warns and past the whole of it it fails, naming the most to tighten to |
| `fasten.access` | A key or driver reaches the head along its axis, in the build pose: a cylinder as wide as the key across its corners, as long as its long arm (both from the `hexkey` set, ISO 2936; a hexagon head's socket adds `hexkey.socket_wall`, an estimate), clear of every other part. A key of a size the `hexkey` set does not list (it has 1.5 to 12 mm; a 1.3 mm key and the inch keys are not in it) is given the long arm of the next size up and a width worked out from its flats, and the finding says so, with that size as `values.reach_key`: near figures, so measure the key where the room is tight. A part over the head that goes on after the screw passes, with the step it goes on at: `cad order` puts it after. One that must be there first (it comes earlier in the order, it is one of the joined parts, or it is no step at all) fails by name with how far over the head it is; where a ball-end key tilted up to `hexkey.ball_end_tilt` (25°) clears it, it warns instead. While `assembly.order` fails, a part over the head that the screw does not join is information: when it goes on is not known until the order is found |
| `fasten.load` | With `loads` or a motor's torque on the joint: what it holds up (the parts left with no other way to the first item, their masses, the loads hung on them, under the assembly's `gravity`, and the torque of a motor among them), shared between the screws as a group (`screwGroup` of `@rulecad/fixings`: shear by distance from the centroid, pull by a plane through it). The screw that takes the most is held against its proof load, the thread it is in against stripping, and the clamp against slipping, at the preload of the one torque all the joint's screws are tightened to (`screwLoad`); where several hold the same margin to the hundredth it says they take the most alike; the margin is how many times the load it holds (for the thread, how many times the preload and the pull together), and under 2 it warns. With no `torque`, it says the torque that leaves the thread twice the preload and the pull, within half what the seat takes, so never more than half what the thread is estimated to strip at, and `cad order` tightens to that. It names the estimates it rests on (the nut factor, a plastic's shear strength, the friction). Where `fasten.end` fails for any of the joint's screws, nothing known holds them, so the load is not worked out: it says so, as a note, and passes nothing |

Every finding has `at` (under the head) and `between` (head to tip), so the viewer points at the screw. The screws,
nuts, washers and inserts are placed as reference parts from `@rulecad/fixings`: faint in previews, lifted along their
own axes by `--explode`, checked for overlap with everything but what they are threaded into, moving with the part
they sit in through every pose, and carried in links.

`cad list` counts them and `cad order` names them on the step. A `fasten` holds its parts as a fit with
`"fastens": true` does and lines their holes up as a holes fit does; both older forms still work, and an assembly with
no `fasten` checks as before.

**From the older forms.** A holes fit and a fit with `"fastens": true` between the same two items said apart what one
`fasten` says, and neither knew the screw. `cad check` names the pair in a note (`fasten.suggest`) with the entry to
paste: `{ "screw": "M2 cap", "through": ["pcb.board"], "into": "case.body", "holes": "pcb.board" }`. The screw is read
from the fit's `fastener` (`M2x6`), else from a thread set the holes fit's `depth` names (`m2.insert_length`), else
from the board's holes as drawn: the largest metric thread narrower than the narrowest hole.

`cad add fasten <project>/<assembly> --from-fits` writes it in their place: the holes fit goes, the fit that fastens
keeps its gap range (`min`, `max`) and its `"overlap": "allowed"` with `fastens`, `fastener` and `count` taken off, or
goes too where it had neither. `--screw "M2x8 countersunk"` gives another screw. Screws driven from below
(`"direction": "up"`) are left for you to write.

`cad list` counts every fixing (`fasten.count`): each screw, nut, washer and insert a `fasten` placed (a component's
too), a motor's mounting screws where a fit that `fastens` holds it (as many as its holes, at the length its mount
works out for the plate as drawn, taken to a length sold), and a fit that names its `fastener` by hand (pins, a clip:
anything that is not a screw, since a screw is a `fasten`'s, which knows its length).

They are summed by name, which is the thread, length and head (`12 × M3x8 cap`), each with its mass (an estimate from
its outline, from `@rulecad/fixings`) and the line's, and rounded up to whole packs of `packs.pack` (10, an estimate:
set your own in `rules/packs.json`) with the spares said. `--json` gives each line as
`{ fastener, qty, kind, thread, length, head, grams, mass, packs, buy, spare, from }`, the totals add `fixingsGrams`
to the machine's mass, and the build page's list shows the same.

## Pins, magnets and printed bolts

Two parts held with no steel screw are a fit with `"fastens": true` whose `fastener` names what holds them, in a form
the schema defines, so it is found, checked and counted as a screw is. Each is sized by `@rulecad/fixings`, which
draws its hole or pocket from the printer's rules:

```json
{ "a": "lid", "b": "box", "fastens": true, "fastener": { "pin": "snap pin 4x6", "count": 2, "pull": 5 } }
{ "a": "lid", "b": "box", "fastens": true, "fastener": { "pin": "dowel 3x12", "count": 2, "fit": "press", "load": 30 } }
{ "a": "lid", "b": "box", "fastens": true, "fastener": { "magnet": "disc magnet 8x3", "count": 2, "load": 10 } }
```

- **Pins** (`fit.pin`): a snap pin, a steel dowel, a length of filament or a printed pin. `cad check` finds round
  holes in part a, standing or lying on their side as teardrops (the roof is left out of the round), whose axis goes
  on into part b, holds each to the hole fixings draws for that pin (a snap pin's socket, a plain pin's press or slip
  hole), and measures the parts along the axis: a pin too long or too short for its parts fails by name, and so do
  fewer holes than `count`.

  `load` (across the joint) and `pull` (along the pins) are held to about twice the margin.
- **Magnets** (`fit.magnet`): round pockets in either part, each matched to a press, glued or ribbed pocket for that
  magnet; a pocket too shallow, a floor too thin to print or the wrong size fails by name. `load` is held against
  their pull, across `gap` where something lies between.
- **Printed bolts** are a fasten's: `"screw": "M8x20 hex printed"`. Below the printer's smallest thread it is refused
  by name (M5 at 0.2 mm layers names M6); its load is held to the plastic's strength by how it prints, and no wrench
  torque is said, since a printed thread is done up by hand. Its length is any whole millimetre that fits, into a
  slot nut too, where a bought screw is held to the lengths sold. A `torque` given for it is a turn by hand, held to
  what the bolt breaks at (`fasten.torque`), and `cad order` says it as a turn to that torque and no further.

`cad list` lists pins (printed, cut or bought) and magnets (bought) with their grams, and printed bolts among the
printed parts; `cad order` names each on its step. A fastener given as text (`"fastener": "push pin"`) is listed as
written, unchecked.

The fits these rest on (`printer.pin_press`, `pin_slip`, `magnet_press`, `magnet_glue`, `magnet_crush`, and a
plastic's `strength_z`) are estimates until the holds coupon measures them (the X1C's `snap_clearance` is measured, on
the launcher's fit test plate, and the coupon measures it again for your printer): `cad coupons` adds it to your
workspace with its `MEASURE.md` (rows 40 to 47), and `cad measured printer.pin_press=<figure>` writes the result back,
refusing a figure no fit of its kind can be.
