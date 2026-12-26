# The disc launcher

A toy pistol that throws 30 mm printed discs, built to show `@rulecad/flexures` doing real work: the spring, the
sear, the trigger's pivot, the magazine feeder and the magazine's cap are all printed flexures, each sized from one
rule set (`rules/launcher.json`) by the library's sizing functions. Like a real pistol it is a set of modules: two
cartridges that pin into a frame.

`npx cad check launcher/launcher` checks the whole thing at rest, as assembled, with every pin's press fit;
`npx cad export` each object for the printer.

**In progress (December 2026).** The launcher is not finished, and no version of it prints well yet. Its current
direction, the in-line action (`inline`, below), carries two springs past the strain they are meant to keep under:

- the sear's hinge (`inline-hinge`, shaped by `shape-hinge.mjs`) reaches **1.13%** peak strain at the trigger's full
  pull, over its 1.00%;
- the slide's spring (`inline-slide`, shaped by `shape-slide.mjs`), which brings the pull ring home, reaches
  **1.13%** at its full travel, over its 1.00%, and it also leaves its room and bends tighter than 2.5 times its
  thickness.

The 1.00% is 80% of PETG's 1.25% strain limit, the margin every spring here is shaped to. Both stay under the limit
itself, so a print should not break them at once, but they have less margin than the rest and may tire or set sooner.
Shaped again on 19 December 2026, with the kit as it is now, neither found a shape within 1.00% in its room (the
hinge 1.13% again, the slide's spring 1.12% after 21 minutes and 19998 tries), so the shapes shipped are left as
they were: the hinge must also hold the spring's 40 N pull with less than 0.1 mm of give, and the slide's spring must
travel 19.5 mm in a room 62 by 28 mm. Shaping is too slow to run in a build, so both shapes are kept as source files
(limit 2 in [LIMITS.md](../../../LIMITS.md)). A bigger room for each is the next version's work. `cad check launcher/inline`
also fails the newer lamina checks (the in-line section says which), and `examples/expected-findings.json` lists what
it gives.

## The flat action: the direction from here

The pinned-cartridge pistol below printed as a total failure. Its moving parts fused to the trays they stood on, the
sled and the disc bound in their channels, and the pins fell out. It is also unlike every printed blaster that works.
The BYU and Mark Rober one-piece blaster, the Unity disc shooter, the spring guns and the Q-tip shooters are flat
drawings printed on their side, with every spring, latch and trigger in the plane. The cartridges were a metal
pistol's layout rebuilt from a flexure catalogue.

`flat` is the action redrawn that way, as one print:

- **The spring:** two leaves standing up the grip, joined at the top by the pusher's shuttle. That is a parallel
  guide, so the pusher moves straight back and stores the energy in both leaves. It is sized by its travel
  (`size.forTravel`). The stroke and PETG's strain limit set the leaves' length and thickness, and the print's
  height sets their force. The leaves taper toward their middles, where they bend least, and flare into their
  blocks in 2.5 mm rounds, so the strain is spread along them, not piled at square corners.
- **The pusher:** a bar along the top with a tab out of the back to cock it and a tooth underneath.
- **The trigger is its own sear:** a lever hanging on a leaf hinge, its arm reaching forward to a hook under the bar.
  Cocking drags the tooth over the hook's ramp, pushing the trigger aside; drawn a little past, the hook springs up
  and the pusher settles back onto its catch. The catch leans back 15° (a sear with bite), so the spring's push
  presses the hook in: it holds however slippery the plastic, and pulling the trigger presses the pusher back a
  little as the hook comes down.
- **Stops:** the back wall stops the pusher before the spring's strain limit, and the grip's front wall stops the
  trigger before its hinge's.
- **Rounds:** the trigger's hinge leaf is rounded into the frame and the blade, and every inside corner of the frame,
  the pusher and the trigger is rounded.

The first version had square corners everywhere a leaf met a block. Beam theory said its spring saw 0.98% strain; the
finite-element check found 2.37% at the corner, nearly twice PETG's limit, and the hinge 1.77%. Tapered and rounded,
the spring's peak is 1.06% and the hinge's 0.86%, against a limit of 1.25%.

`npx cad check launcher/flat` checks it as it prints and moves: nothing within the printer's gap of what it isn't
joined to, every step from rest to cocked, pulled, fired and back clear, no jam, the catch holding, and every
flexure stopped before it breaks. `npx cad animate launcher/flat` plays the sequence with the springs drawn bent.
It no longer passes: the checks the kit has gained since (December 2026) find what the print below found. The catch
doesn't hold (`lamina.held`), the pusher bends far out of the plane and past its strain in the shot (`lamina.across`,
`lamina.body`), nothing holds the disc from above (`lamina.carried`), the frame bends up to 18 mm in the shot and
closes on the disc (`lamina.frame`), and the disc takes 10% of what is stored (`lamina.fire`). It is kept as a record,
not redrawn.

**What the physics says (2 November).** Solved as it would behave, with large-deflection beams and contact:

- **The trigger can't hold the cock.** Its hanging leaf hinge is stiff to turn but soft sideways, and the pusher's
  push on the catch, about 8 N, swings the whole trigger forward until the hook slips off the tooth. The kinematic
  check missed it, because it treats the hinge as a fixed pivot. Expect a print to fire as soon as you let go of the
  tab. The fix is a pivot that's stiff sideways: a pivot pair (two leaves on lines that meet over the catch) is the
  idea, but a pivot beyond the leaves' tips bends them into an S and costs strain, so it needs a redesign.
- **The shot.** Drawn back with the trigger pulled and let go, the pusher reaches 2.3 m/s and the disc leaves at
  3.5 m/s with 4.8 mJ: 9% of the 54.5 mJ stored, far under the 0.08 J a hard projectile may carry. Most of the energy
  stays swinging in the pusher and the springs. Lightening the pusher bar barely helped: a 0.8 g disc can only take
  what it collides with, so a stronger shot needs a different hand-over (the disc riding the pusher, or a lever).
- **The barrel.** A lower rail, joined to the guard, stops the pusher where it rests; the roof belongs to another
  layer, so the physics sees it but this print leaves it out.

**The print (2 November): poor.** Everything flexed. The tapered spring leaves bent at their thin middles instead
of along their length, the trigger couldn't hold the pusher, and the parts at right angles to each other (spring up
the grip, pusher along the barrel, trigger hanging down) turned every load through a corner in a thin part. The
physics had already warned about the trigger. The flat action is kept as a record; the in-line action replaces it.

## The in-line action: shaped, not drawn

`inline` keeps every force on the shot's line. The pusher is a solid bar on the barrel's axis. Two curved arms, one
above and its mirror image below, grow from the frame's walls and meet the bar square. Pulled back, the arms bend
like a bow's limbs either side of its string, and their sideways pulls cancel, so the bar slides straight back.

Nobody drew the arms. `shape-inline.mjs` gives the beam solver their job: grow from the wall at (44, 35), meet the
bar at (0, 5), stay in their room, store the launcher's 50 mJ at the 12 mm stroke, and keep the peak strain under
80% of PETG's limit. The shaping starts from a five-leg meander and moves every point and thickness from there. It
also picks the print height, between 10 and 20 mm, that stores the energy. Arms are at least three lines thick: the
flat action's two-line leaves flexed and twisted. The result is written to `objects/inline-spring.mjs`. With `--watch`, a live view at port 8090 shows every round of
the search (the shapes tried, the best so far at its thickness and drawn back, its strain and energy) and can stop
it; `--dry` shapes without writing. The design
refuses to build if the layout or the rules have changed since, until the shaping is run again.

What it found: two arms of loose, uneven loops, 1.26 to 2.5 mm thick, folded into their room and kept 1 mm clear of
themselves. No bend is tighter than 2.5 times their thickness: at twice, the finite elements found the loops' insides
taking 1.7 times what the beams said. Printed 12.2 mm tall they store 47.8 mJ at the 11.75 mm draw, with 0.78% peak
strain by the beam solver and 1.03% by finite elements, against PETG's 1.25%. A full draw takes about 8 N.

**The frame is flooded** (2 November, from the BYU blaster). Everything inside the outline is solid except the room
the arms and the pusher sweep (and the disc's way out), so nothing holding the mechanism can bend. The pusher's stem
runs back through the solid handle to a **pull ring**: the channel it slides in is its barrel, a sliding gap (0.5 mm)
all round, and the frame stops it both ways on broad faces, at rest and a sliding gap past the draw. The ring is drawn
0.25 mm short of the stroke the arms were shaped for, so that stop lands inside their limit.

`npx cad check launcher/inline` passed everything when this was written. The checks the kit has gained since
(December 2026) fail it four ways: the shuttle is not trapped across the plane and bends far out of it, and past its
strain in the shot (`lamina.across`, `lamina.body`), nothing holds the disc from above where it is loaded
(`lamina.carried`), and the frame bends up to 16 mm in the shot and closes on the slide (`lamina.frame`). Putting
those right is the next version's work. Still to know:

- **The shot is weak: 2.7 m/s and 2.9 mJ, 6% of what's stored.** The solid pusher is heavy against a 0.8 g disc. A
  lighter pusher that is still stiff is the next job.
- **The pusher's nose is a free end**, 2 mm thick to fit the disc's channel: the rigidity check warns about it.
- **The barrel is closed on both faces** (version 0.4.0). A bridge, six layers thick, crosses the stem's channel
  on the top layers, and the stem is cut down 1.8 mm wherever it passes under it. Further along, a floor crosses it on
  the bottom layers, and the stem arches over it at 45° (up to 9.7 mm at its peak, leaving 2.5 mm above), so it prints
  with no support. The stem is 50 mm long to give each its own stretch, and 3.8 mm tall in the plane so its channel
  (0.5 mm each side) spans 4.9 mm, within the X1C's 5 mm bridge. A [cut down the
  stem](https://jonibach.github.io/rulecad-archive/experiments/launcher-inline-section/) shows the gaps.
- **The frame is a web** (0.5.0): solid 5 mm round everything that moves and round the edge, the rest windows, 39%
  less frame than the solid flood.
- **More room against drag:** 0.5 mm round the arms wherever they go, and 0.5 mm each side of the pusher in its
  pocket and barrel.

The checks are only as good as the printer's `print_gap`: 0.3 mm is an estimate until the fit test plate's floor
windows are measured. Still to do: a catch and trigger in line, the magazine as a lamina of its own, a grip shell
shaped for the hand, and a print.

## 0.6.0: trapped and tied (3 November)

The 0.5.0 print was the first nearly passable one: the spring behaved as simulated and barely set. But the front
pinched the disc like tweezers, the stem bent out of the plane at its bridge and arch, and the whole pusher flexed
out of the plane. Rulecad now checks all three before printing: the frame bent by the arms' own pull (it found the
front closing 0.40 mm onto the disc), every moving part pushed across the plane (the pusher, its bridges taken off,
moved 25 mm under 1 N), and the guides that trap it. 0.6.0:

- **The disc lies flat** in a slot ahead of the arms, under a roof bridged over it (21 mm, wider than the X1C rule's 5
  mm, to be proved on the print). The roof ties the front together: the frame bends 0.03 mm under the arms' pull.
- **The arms grow from the back** of their room, so they pull on the closed back of the frame, not on its front.
  Reshaped: 43 mJ at the 11.2 mm draw, 1.18% peak strain by finite elements, printed 10.6 mm tall.
- **The stem is trapped**: 8 mm, full height, no bridge or arch; a ridge on its sides with 45° flanks runs in a groove
  in the handle, so a 1 N push across the plane moves the pusher 0.00 mm.
- Still weak: 1.9 m/s and 1.5 mJ at the disc. Power and size come next.

## The parts

| Part | What it is | Printed |
|---|---|---|
| `action` | A tray with the bow (one leaf standing from its bottom wall, a bead on its tip), the sear (a leaf under the tray's top whose tooth rises out of it) and the trigger (a lever on a living hinge) printed in place; a window in its floor and a gap in its bottom wall for the finger | flat, open side up |
| `barrel` | A tray whose bottom wall is the slot's floor, with the slot's ceiling, a hollow for the pins' barbs, and the magazine column standing over the mouth with the cap's notches in its walls | flat, open side up |
| `frame` | The two trays' outlines grown by a 4 mm skin, rounded, with a palm swell, with a cavity for each, the trigger guard, a notch for the sled's rod and the pins' holes through the skin | on its back plate (or hilt-down: no roof spans a cavity) |
| `sled` | A plate under the magazine on a rod back through the grip to the tab the bow pushes, and on to the cocking ring | flat on its plate |
| `magazine` | Follower, serpentine spring and a cap with two snap hooks, in one piece | flat |
| `pin` | A snap pin with a wide head: six, from the frame's edges through its skin and a tray's wall, barb inside the tray; the holes are teardrops so they print | standing |
| `disc` | 20 × 2 mm, chamfered, a dimple on top | flat, six at a time |

Assembly: the sled into the barrel's slot from its open side; both cartridges into the frame open side first, the
rod out through the notch in the back strap; the pins from the edges; discs and the magazine insert in through the
column's top; the cap clicks into the walls. The disc rolls along the frame's back plate, so it leaves spinning.

## The sizing, from the rules

Energy first: `energy` (0.05 J stored) over `travel` (15 mm) gives the draw, `2E/δ` = 6.7 N for a linear spring, and
the sled's nose leaves with about `efficiency` of it (0.3, a guess), so the 0.8 g disc leaves at about 6 m/s, well
under the 0.08 J a hard projectile may carry (ASTM F963, EN 71-1: over that it needs a resilient tip).

A leaf stores about 38 mJ per cm³ at 1.6% strain in PLA whatever its shape, so the stored energy sets the leaf's
volume and the travel sets its length: `size.leaf({ travel, force: draw, width, material })` walks the whole-line
thicknesses up from two lines and returns the first whose strain at the travel is under 80% of the limit. The
disc's diameter sets the pistol's thickness (it stands across it), and the leaf's length the grip's height, so these
two rules are what size the launcher: 0.2 J and a 30 mm disc made it 170 × 140 × 41 mm; 0.05 J and 20 mm make it
about 115 × 110 × 26 mm.

| flexure | sized by | result | at work |
|---|---|---|---|
| bow | `size.leaf`, 6.7 N at 15 mm, 18 mm wide | 50.5 × 1.68 (4 lines) × 18 mm, 0.44 N/mm | 1.48% strain at full draw |
| sear | `snapHookModel`, 18 × 0.84 (2 lines) × 6.8 mm, 1.2 mm undercut | square back holds the draw in tension | its tip drops 3.1 mm at full pull: 1.22% strain |
| trigger hinge | `size.livingHinge`, 5 mm over a 36 mm arm | 3.65 × 0.84 mm strip, 653 N·mm/rad | 1.60% strain |
| feeder | `serpentineModel`, 20 × 0.84 × 9 mm, 7 turns | squeezed 13.9 mm over a full stack | 1.25% strain |
| cap hooks | `snapHookModel`, 14 × 1.26 × 9 mm, 1.8 mm barb, 30° both faces | 8.4 N each to seat or lift | 1.74% strain |

`node projects/launcher/report.mjs` prints the library's report from the built parts' own values. A notch hinge was
tried for the trigger first: at the turn the finger's travel needs, every notch is over 4% strain.

Squeezed flexures belong to the assembly's pose, never to the parts: the rest pose sets `"magazine.compression"`, so
the insert is drawn squeezed in its column while `magazine` itself is printed open.

## Decisions worth knowing

- The first design was one body on an optimised frame with a lid: it relied on plates, the cocking rod could not be
  fitted through a closed hole, and the grip was a box. The cartridges came from that (see the archive's write-up).
- The floor of the slot is left out over the sled's whole run: a slit's roof would be a bridge far wider than the
  printer spans. The sled rides the ceiling, its rod the floor either side of the gap.
- The leaf stands in the grip behind the trigger and bends away from it: it is the grip's spine.
- The bead at the leaf's tip: a leaning leaf would otherwise touch a vertical tab below its tip.
- The sear's tooth stands past the tray's edge, so its underside there is cut at 45° to print.
- Pins go through walls, not floors: a tray's floor faces outward, so a pin through it would point into air.
- The strain limit goes with the plastic. The in-line action prints in PETG, whose limit is 1.25% (`petg.strength` over
  `petg.modulus`, 34 / 1810 = 1.88%, over the design's `safety` of 1.5), and its springs are shaped to keep under 80% of
  that, 1.00%. The project's plastic, in `project.json`, is PETG for it.
- The pinned-cartridge pistol was sized for PLA, and its objects still name PLA: its `strain_limit` in
  `rules/launcher.json` is 2%, the working guess until the flexure bench's plates are measured. The in-line action does
  not read it. The pistol's snap pins are the exception to their own objects' plastic: a check judges a printed fixing
  in the project's plastic, so `cad check launcher/pin` gives PETG's allowance (4.13%), where PLA's is 3.2%.
  That pin bends 1.95% and the fit test plate's pins (`fittest`) 3.1% at most, so they pass in either.
- Don't leave the pistol cocked: PLA creeps.

## Still to do

- An ergonomic grip: the frame's skin is rounded only in plan; the grip wants a palm swell and rounded edges.
- The optimiser on the frame's back plate and skin, with the cavities kept empty.
- Print the action cartridge first and measure the draw, the sear's click and the trigger's pull.
