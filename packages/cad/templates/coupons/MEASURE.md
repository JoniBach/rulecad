# Coupons: measure your printer

Every hole, pocket and slot the kit draws starts from a figure someone else measured, or an estimate. These coupons
settle them on your own printer and plastic: each prints a feature at the kit's figure and a step or two either side,
with its figure beside it. Find the one that works best, write its figure back with `cad measured`, and every design in
this workspace follows it the next time it is checked or exported.

`npx cad coupons` put this project in your workspace. The rows below keep the numbers they have in the kit's full bench
sheet (`examples/bench/projects/benchmarks/MEASURE.md` in the rulecad repository), so cad's messages and the kit's notes
name the same row.

**Print in your usual plastic, at 0.2 mm layers, four walls, 25% infill.** Keep the same spool for the whole set.

## What to print

| Print | Parts | Solid mass | Measures |
|---|---|---|---|
| 1. Fixings coupons (once in PLA, once in PETG if you print both) | `fixings-coupon`, and `holds-coupon` behind it on the same plate: a plate and 13 loose pieces (`cad plates coupons/fixings-test` lays out both) | 55 g and 38 g, 93 g on one plate about 195 by 194 mm, about 100 minutes | 22 to 28, 40 to 47 |
| 2. Slot coupon (when you build with aluminium beams) | `slot-coupon` (26 loose pieces; `cad plates coupons/slot-test`) | 40 g, about 45 minutes | 29 to 33 |

`cad export coupons/fixings-coupon` (and `holds-coupon`, `slot-coupon`) writes each as a 3MF for Bambu Studio.

## What you need

| | |
|---|---|
| **For the fixings coupon** | Socket cap screws: M2 × 6, M2.5 × 6, M3 × 6, M3 × 8, M4 × 8, M5 × 16; M3 and M4 hex nuts; CNC Kitchen heat-set inserts, M2 × 3 and M3 × 5.7, and a soldering iron with an insert tip; steel bolts or set screws M6 × 16, M8 × 20 and M10 × 25 or longer; a spanner |
| **For the holds coupon** | Steel dowel pins 3 × 12 mm (ISO 8734 or ISO 2338 m6): two; a few 12 mm lengths of 1.75 mm filament, cut square; disc magnets 6 × 3 mm and 8 × 3 mm, N35 or stronger: three 6 × 3 and four 8 × 3 (sold in tens); a steel M8 hex nut and an M8 washer, for the pull bolt; two blocks of wood no more than 20 mm thick (18 mm plywood offcuts) and a G-clamp; a loop of strong cord; a luggage scale (it reads to 50 kg); a vice, or two scraps of wood to press magnets between |
| **For the slot coupon** | An offcut of your own beam, 50 to 100 mm long, cut square at one end; M2.5 hex nuts and M2.5 × 8 screws for slot 6, M5 hex nuts and M5 × 10 screws for slot 8; one of the bought slot nuts made for your beam (slide-in or drop-in) |

## The measurements

Each row's command writes the figure back, in this workspace's copy of the rule set (`rules/pla.json`, `rules/slot-8.json`,
and for `printer.` your printer's: `rules/x1c.json` on the X1C, `rules/mk4.json` on an MK4), marked as measured with
the date. The coupons are drawn from the same printer's figures, the one `cad.config.json` names. Give it on its own, as the rows show, or after one of your own
assemblies (`cad measured home/lidded-box printer.pilot_m3=2.9`) to see what it moves there. `cad measured --export` then
prints every figure you measured as a change to the kit's rule sets, to send to the kit (see the end of this sheet).

| # | What | How | The kit assumes | Measured |
|---|---|---|---|---|
| 22 | Pilots, rows M2, M2.5, M3, M4, M5 | Each figure is the hole as drawn. Drive a screw of that size into each by hand with a driver. The best is the smallest the screw goes into straight, without splitting the boss, that turns with an even drag and cannot be pulled out by hand. `cad measured printer.pilot_m4=<figure>` (and `pilot_m2`, `pilot_m2_5`, `pilot_m3`, `pilot_m5`; from the PETG print, `printer.pilot_m4_petg`) | M2 2.1, M2.5 2.5, M3 2.9, M4 3.75, M5 4.7 mm | |
| 23 | Insert holes, rows IM2, IM3 | Each figure is the hole as drawn. Set an insert in each with the iron. The best goes in straight and flush, pushes no ring of plastic up round it, and does not turn when a screw is tightened in it. `printer.insert_m2=<figure>`, `printer.insert_m3=<figure>` (`_petg` from the PETG print) | 3.2 and 4.0 mm, the insert maker's | |
| 24 | Nut pockets, rows NM3, NM4 | Each figure is the clearance across the flats. Press a nut in with a thumb, then drive a screw into it from the top. The best is the tightest the nut goes into by hand and does not turn in as the screw is driven. `printer.nut_fit=<figure>` | 0 mm (a snug fit) | |
| 25 | Nut slots, rows TM3 and TM4 (the back edge) | Each figure is the clearance across the flats. Drop a nut into the slot from the top, then run a screw in from the coupon's back edge through it and tighten. The best is the tightest the nut drops into by hand, that keeps it when the coupon is turned over, and where it does not turn as the screw tightens. `printer.nut_slip=<figure>` | 0.1 mm (`printer.slip`) | |
| 26 | Counterbore, CM3 | Drive an M3 × 8 cap screw in: its head sits wholly under the top face, a hex key reaches it, and it tightens in the pilot under it. If the head rubs, raise `printer.fit` | `printer.fit` 0.2 mm each side | |
| 27 | Printed threads, rows M6P, M8P, M10P | Each figure is the gap on the radius between the printed thread and a bought bolt. Turn a bolt into each by hand. The best is the tightest it turns all the way into smoothly, with no binding and no wobble, and that does not strip when tightened firmly with a spanner. Where the sizes differ, take the figure two of the three agree on. `printer.thread_gap=<figure>` | 0.2 mm, an estimate | |
| 28 | Thread flanks, M8P against M8S | Rows M8P and M8S are the same holes in the two forms a printed thread can take: P has its down-facing flanks laid back to 45° (the kit's default, easy to print, about 51% of the standard's flank overlap at 0.2 mm), S keeps the standard's 60° form (more overlap, 63%, but its down-facing flanks overhang 60°). Compare them at each gap, in this order: it holds (tighten a bolt firmly with a spanner: no stripping, the least wobble), it turns smoothly (no catching all the way in), it prints clean (look into the hole with a light: whole teeth, no drooping or strings on the flanks' undersides). The form that wins the first test wins, and the next test settles a tie. Write 45 for P or 60 for S: `printer.thread_flank=45`. It records the result; changing the kit's default form is a decision of its own | 45, the printed form | |
| 29 | Tongues, slot 6 and slot 8 | Each tongue's figure is its clearance a side in the beam's opening. Lay the head on the beam's face with the tongue in the slot and push it the beam's length from the square end. The best is the tightest that slides all the way by hand, and does not rattle when the beam is shaken across. `cad measured printer.slot_fit=<figure>` | 0.2 mm a side (`printer.fit`, community) | |
| 30 | Carriers, slot 6 (M2.5) and slot 8 (M5) | Each carrier's figure is its clearance a side all round the slot. Drop its nut into its side (or its end), slide it into the beam from the square end, and run a screw into it through a scrap of plate. The best is the tightest that slides the beam's length by hand, nut in, and that pulls up square when the screw is tightened. Where it is looser than the tongue in 29, write the carrier's figure to `printer.slot_fit` instead: a part that fills the slot needs the larger | 0.2 mm a side | |
| 31 | Printed slots, slot 6 and slot 8 | Each block's figure is how far its printed slot is opened a side. Slide a bought slot nut for your beam down each from the top. The best is the tightest it runs the length of by hand without catching, and that holds it upright when the block is tipped on its side. `printer.printed_slot_fit=<figure>` | 0.2 mm a side | |
| 32 | The slot itself, by caliper | On the beam's square end: the opening across the face, the lips' thickness, the cavity's width under the lips and its depth from the face (the depth rod of the calipers). Write each to the slot set your beam's profile names, or to `slot-6` or `slot-8` for an unbranded beam: `cad measured slot-8.opening=<mm> slot-8.lip_thickness=<mm> slot-8.cavity_width=<mm> slot-8.cavity_depth=<mm>`. They go in your workspace's copy of the set as measured, and cad refuses figures that make no slot | slot 6: opening 6, lips 1.5, cavity 12 wide, 5.5 deep. Slot 8: 8, 2.2, 16.5, 9 (community figures) | |
| 33 | The fit, confirmed | With 29 to 32 written back, print again the carrier whose figure you wrote to `printer.slot_fit`: `cad export coupons/slot-coupon --part slot-8-carrier-<figure>` (or `slot-6-`). It is now drawn from your measured slot. It should slide as that carrier did in 30; a design's own carriers take the same fit with `printer: v.printer` | | |
| 40 | Snap pins' barb, the six loose snap pins | Each pin has one, two or three notches down its foot: barb 0.3, 0.4 and 0.5 mm past its peg. Hold the plate over the table's edge so a barb can come out underneath, push each 4 mm pin from the top through the middle socket of row S4, and pull it back by its foot; then the 3 mm pins in S3. The best is the deepest barb that still clicks through by hand and holds when pulled firmly. `cad measured printer.snap_barb=<figure>`. It records the result: pins are still drawn with a 0.4 mm barb unless their name says another (`snap pin 4x6 barb 0.5`) | 0.4 mm | |
| 41 | Snap pin sockets, rows S3 and S4 | Each figure is the gap round the peg, each side, as drawn. Push the pin that won 40 through each socket of its row. The best is the tightest it clicks through by hand, and that does not rock once through. `printer.snap_clearance=<figure>` | 0.05 mm, measured on the launcher's fit test plate with 4 mm pins (this row's tightest socket is 0.1) | |
| 42 | Pins pressed, rows D3P and FP | Each figure is how much smaller the hole is drawn than the pin, past the hole compensation. Press a 3 × 12 mm dowel into each hole of D3P by hand or in a vice, and a 12 mm length of filament into each of FP. The best goes in straight without splitting its boss and cannot be pulled out by hand. Where the two rows differ, write the dowel's. `printer.pin_press=<figure>` | 0.05 mm, an estimate | |
| 43 | Pins slipping, rows D3S and FS | Each figure is how much larger the hole is drawn than the pin, past the hole compensation. Slide a dowel into each hole of D3S by hand and turn it, then a length of filament in FS. The best is the tightest it slides into and turns freely in, without rattling. `printer.pin_slip=<figure>` | 0.2 mm, an estimate | |
| 44 | Magnet pockets, rows 6x3 and 8x3 | Each figure is how much smaller the pocket is drawn than the magnet, past the hole compensation. Press a magnet into each with a thumb, or in a vice between two scraps of wood. The best goes in flush without splitting the wall, and stays in when the plate is turned over and tapped on the table. Push each out again with a length of filament through the hole under it. `printer.magnet_press=<figure>`. The glued fit is not printed here: keep `printer.magnet_glue` unless a glued magnet will not go in, and then raise it by 0.1 | 0.1 mm, an estimate. The kit warns that it stretches a pocket's wall close to PLA's strength (24.6 MPa for 8 × 3, 32.8 MPa for 6 × 3, against 39) | |
| 45 | Crush ribs, row 8x3R | Each figure is how far inside the magnet the ribs' tips stand, past the hole compensation. Press an 8 × 3 magnet into each by hand. The best goes in flush by hand and holds when the plate is turned over and tapped. `printer.magnet_crush=<figure>` | 0.2 mm, an estimate | |
| 46 | Printed bolts in printed nuts, rows M8N and M10N, and the six loose bolts | Each figure is the thread gap on the radius, half of it drawn in the nut and half in the bolt; each loose bolt has one, two or three notches down its head for the first, second and third figure of its row. Turn each bolt through its own nut by hand. The best is the tightest that turns all the way through smoothly, without binding or wobble, and does not strip when tightened firmly by hand on its head (a printed thread takes no spanner). This is a second reading of the gap in 27: the kit draws a printed pair from the same `printer.thread_gap`. Where the two differ, write the larger, so both turn | 0.2 mm, an estimate | |
| 47 | A printed bolt's strength across its layers, the pull bolt | Last. Clamp two blocks of wood to the table, 10 mm apart and standing past its edge. The blocks are no more than 20 mm thick, an 18 mm plywood offcut for instance, so the nut reaches the thread with the waist hanging below them. Push the pull bolt up through the gap from below, put an M8 washer and a steel M8 nut on its thread, and run the nut down finger tight: the whole waist and both its cones hang below the blocks. Tie a loop of cord round the waist above the head, hook the luggage scale in it and pull straight down, slowly, until the waist breaks. The scale's peak in kilograms, times 9.81, over the waist's 9.62 mm² (3.5 mm across), is the strength in MPa: kilograms × 1.02. `cad measured pla.strength_z=<MPa>` (from the PETG print, `petg.strength_z`). Wear glasses | 38.2 kg (PLA's 39 MPa along its layers: its data sheet gives no figure across them); 22.6 kg for PETG (23 MPa) | |

The fixings coupon (22 to 28) is one plate with a figure beside every feature, and each row named on its left: a
pilot row by its thread (M4), then I for insert holes, N for nut pockets, T for nut slots, C for the counterbore,
and a printed thread by its size and form (M8P, M8S). The figure beside a feature is the one to write back. Print it
once in PLA and once in PETG, both upright as it is drawn. A pilot or an insert hole is written per plastic: the PLA
figure without a suffix, the PETG one with `_petg`. The nut fits, the thread gap and the flank form are one figure per
printer: write the PLA figure, and note the PETG one in the last column where it differs. `cad history`
then shows each against what the kit drew before.

The holds coupon (40 to 47) measures what holds two parts together without a steel screw. It prints beside the fixings
coupon, on the same plate: a plate with a row for each fit, named on its left, and 13 loose pieces. S3 and S4 are
sockets for 3 and 4 mm snap pins, their figure the gap round the peg; D3P and FP are holes a 3 mm dowel or 1.75 mm
filament is pressed into, D3S and FS holes it turns in; 6x3 and 8x3 are pockets disc magnets are pressed into, 8x3R a
pocket with three crush ribs; M8N and M10N are printed nuts, a hex nut's height, for printed bolts. The loose pieces are
the six printed bolts for those nuts, the pull bolt with its waist, and six snap pins, three of each size. The pull
bolt prints standing on its 13 mm head, as drawn, so its waist breaks across its layers: lying down it would break
along them and measure the strength the data sheet already gives. Its waist is 3.5 mm across and 3.5 mm long, under
38 mm of shank and thread: a sideways push of 1 N at its tip as the nozzle passes stresses the waist about 9.9 MPa
and sways the tip about 0.46 mm (beam bending, an estimate), where a 3 mm waist 6 mm long took 16 MPa and 1 mm. The
X1C's bed moves only up and down, so nothing shakes it sideways. If it wobbles or snaps all the same, print it alone,
after the plate, slowed for cooling as the slicer does for a small layer. A loose piece
says its figure by notches: one, two or three, for the first, second and third figure of its row. The snap sockets go
through the plate, and each magnet pocket has a hole under it to push the magnet out, so its first layer has a few
round holes; everything else stands on a plain first layer. Every feature is drawn from the printer's rules through
@rulecad/fixings, at the kit's figure and a step either side, so the coupon printed again after cad measured is centred
on yours. The fits are one figure per printer: write the PLA figure, and note the PETG one where it differs. The pull
bolt measures the plastic, so it is written per plastic. `cad measured` refuses a figure no fit of its kind can be, and
a strength across the layers above the plastic's strength along them. `cad history` then shows
each against what the kit drew before.

The slot coupon (29 to 33) is 26 loose pieces, each with its figure, the clearance a side, on top: in the front row
five tongues for slot 6 and five for slot 8 (a T-shaped key, its head on the face and its tongue in the opening), in
the middle row five carriers for each (a block that slides in the slot holding a hex nut), and at the back three short
printed slots for each, standing on end. The slot 8 pieces are the larger. Slot 6 is the slot of 20 mm beams, slot 8
of 30 and 40 mm beams. Every piece is drawn from the slot's rule set, so once 32 is written back the coupon prints from
your own slot. `cad history` then shows each figure against what the kit drew before.

## Sending your figures to the kit

`cad measured --export` prints every figure measured in this workspace that the kit does not hold yet, as a change to
the kit's own rule sets (a diff, the form a pull request takes). Save it (`npx cad measured --export > measured.diff`)
and send it to the kit, with the printer, the plastic and the spool you printed with: open an issue at
https://github.com/JoniBach/rulecad/issues and attach the file, or apply it to a copy of the repository and open a pull
request. Measurements from many printers are how the kit's estimates become figures people can trust.

## Words used

**Pilot:** a hole sized for a screw to cut its own thread. **Heat-set insert:** a threaded brass sleeve melted into a
hole. **Hole compensation:** how much smaller a printed hole comes out than it was drawn. **Slot nut:** a nut made to
slide or drop into an aluminium beam's slot.
