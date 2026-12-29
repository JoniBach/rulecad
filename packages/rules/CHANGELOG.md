# Changelog: @rulecad/rules

What changed in each release, for someone upgrading a workspace. A rule set's **values** are the figures designs
read (`m3.clearance`, `x1c.hole_comp`). Each release says whether any value changed, and why.

## 0.10.0: the pla set reads the newest edition of its maker's sheet, V3.0

### Changed

- **A PLA part near its limit may newly fail or be warned.** The `pla` set took its figures from edition V2.0 of Bambu
  Lab's PLA Basic data sheet. The maker's newest edition, V3.0, gives lower ones, and the set now takes all of the
  sheet's figures from it:

  | Rule | Before (V2.0) | Now (V3.0) | Change |
  |---|---|---|---|
  | `pla.strength`, along the layers | 39 MPa (37 to 41) | 35 MPa (31 to 39) | 10% weaker |
  | `pla.strength_z`, across the layers | 35 MPa (32 to 38) | 31 MPa (28 to 34) | 11% weaker |
  | `pla.modulus`, along the layers | 2,680 MPa (2,550 to 2,810) | 2,580 MPa (2,360 to 2,800) | 4% softer |
  | `pla.modulus_z`, across the layers | 2,160 MPa (2,070 to 2,250) | 2,060 MPa (1,890 to 2,230) | 5% softer |

  Its density (1.24 g/cm³) and its softening point (57 °C) are the same in both editions. Each figure names the edition,
  its page, its address and the day it was read (#1101).
- `pins.filament_diameter` names the same edition, page 1. It is still 1.75 mm.
- A PLA part's margin on its strength falls by 10% along its layers and 11% across them. It bends or sags 4% to 5% more.
  The strain it may see, its strength over its modulus, falls from 1.46% to 1.36%.
- The set says what the sheet's specimens were: printed solid, then annealed and dried at 55 °C for 8 hours. A part
  straight off the printer is neither, and the sheet does not say how much weaker it may be.
- What the printed slots' lips hold in PLA is worked out again: `slot-3-printed-1515` 702 N (it was 793),
  `slot-6-printed-2020` 566 N (639), `slot-8-printed-3030` 1036 N (1170) and `slot-8-printed-4040` 3016 N (3405).

No size in a rule set moves. A part whose size is worked out from PLA's strength or stiffness can come out different, most
often thicker: the notes of fixings and frames list what moved there. A layout `cad optimise` finds under a limit such as
`pla.strength / 3` comes out a little heavier. One found for a set volume keeps its shape.

Upgrading: a workspace keeps its own copy of the set, so nothing changes in it until you take the new one. `npx cad rules
check` names the four figures, and `npx cad rules update pla` takes them. Then check your PLA designs again. If one newly
fails, it had less than about 13% to spare: make it thicker where the finding says, lighten its load, or print it in a
stronger plastic. If you have measured your own prints, keep your figures: a rule of kind `measured` is yours. A PLA part you have
already printed is no weaker than it was.

## 0.9.0: loads from CDNs; the README lists the profiles there are; homepage on the docs site; a written stability policy; one spelling for each unit, and derived said in full

### Added

- Every rule set (and the vocabulary and the outlines) also comes as a `.mjs` module beside its `.json`, with the
  same figures as its default export: `import m3 from '@rulecad/rules/m3.mjs'`. A module loads from esm.sh and
  jsDelivr, which cannot hand on a `.json` file imported as JSON. The modules are made from the `.json` files, and a
  test fails when one is out of step.

Upgrading: nothing to change; the `.json` files and their paths are as they were, and no printed size moves.

- `vocabulary.json` has `spellings`, the data sheet's ways of writing two of its units (`"°C": "degC"`, `"°": "deg"`).
  Both stay in `units`, so a set of your own that keeps a sheet's `°C` or `°` passes `cad rules check` as before.
- `%`, `mm/s` and `kJ/m²` are in the vocabulary's `units`. A plastic's data sheet gives them and
  `cad rules draft --from` reads them, but `cad rules check` failed a draft that kept one (`rules.unit`).

### Fixed

- The README no longer says that item's profiles, the 5 mm slot, V-slot, the small 10 and 15 mm beams, inch series and
  plain sections are not yet here: all of them are. It lists what there is, and `npx cad rules list --part profile` to
  see them (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/rules/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

- The kit's sets write each unit one way. The softening point of eight plastics (`abs`, `asa`, `asa-polylite`,
  `pa_cf`, `petg`, `petg-polylite`, `pla`, `pla-prusament`) is in `degC`, where it was in `°C`; the overhang of the
  four printers (`x1c`, `p1s`, `mk4`, `ender3-v3`) and the four row tilts of `oem` are in `deg`, where they were in
  `°`, as the motors, drivers and threads already wrote them. Every Poisson's ratio has `"unit": ""`: 23 material sets
  gave it no unit key, and the two wheels an empty one. No figure changes.
- The README's "How far to trust a value" says both things `derived` is used for: a figure worked out from other
  figures (a Poisson's ratio from a sheet's two moduli, a printed slot from its nuts and the printer's rules), or one
  read off someone else's model. It said only the second. The README has a paragraph on units.

Upgrading: a program that compares a rule's unit as text sees `degC` and `deg` where it saw `°C` and `°`, and `""`
where a Poisson's ratio had none. Expressions and designs read the sets as before: `°` and `deg` are one unit to the
unit check, and a copy of a set in your workspace's `rules/` is read as it is. No printed size moves.

## 0.8.1: README examples run as written

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. A new block shows the kit's rule
  sets read as plain values in four lines, with what it prints. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

## 0.8.0: The README's table of rule sets is written from the set files; Rule sets for cable plugs and their sockets; three more printers, the Bambu Lab P1S, the Original Prusa MK4 and the Creality Ender-3 V3

### Changed

- The README's table of rule sets has one row a set, by part: its name, its part, what its file says it is and how many
  rules it holds, written from the files by `node scripts/rules-table.mjs` (the list `cad rules list` prints), so it no
  longer falls behind them. It replaces the hand-written table, which grouped the sets by family; what each set is
  stays in its file's `_doc`. No figure changes.

### Added

- `usb-c`, `usb-a`, `micro-usb` and `barrel-jack-5-5`: a cable's plug (its metal shell and its overmould, the moulded
  grip round it) and the socket it goes into, for sizing a case's port and checking it against the plug with
  `@rulecad/shapes` `plug()`. USB-C's plug, overmould and socket mouth are the USB-IF's own figures (the compliance
  document, revision 1.2, figures B-1 and B-5), the overmould at the largest allowed, 12.35 x 6.5 mm. The others are
  community figures or estimates until measured: measure your own cables and sockets and put the figures in your
  workspace's copy. Nothing that exists changes, and no printed size moves.

- `p1s` (Bambu Lab P1S), `mk4` (Original Prusa MK4 and MK4S) and `ender3-v3` (Creality Ender-3 V3), each with the
  stock 0.4 mm nozzle and the same 25 rules as `x1c`. Only published figures are `spec`: the build volume (`bed`, the
  shortest side) and, where the maker's page gives it, the nozzle, each naming the page it was read on. Every other
  figure is an `estimate`, most of them the X1C's, and none is `measured`: print the coupons on your printer and write
  what you measure (`cad measured printer.<rule>=<figure>`). The MK4's line width (0.45 mm) and elephant's foot
  (0.2 mm) are guesses at PrusaSlicer's settings; check them in your slicer.

Upgrading: nothing changes for a design on `x1c`. A project that names one of the new printers is drawn and checked
with its figures, so printed sizes there follow its `line`, `hole_comp` and the rest.

## 0.7.0: Two profile drawings show the torsion constant worked out the corrected way; The vocabulary holds bearings, motors, drivers and materials to sense, and every variant says when it was checked

### Fixed

- The drawings of `profile-2020-misumi-hfs5` and `profile-2040-bosch` quote the torsion constant of the drawn outline.
  `@rulecad/frames` now works that out more exactly (thin walls came out 2 to 4% stiff), so both drawings are drawn
  again with the new figure. No printed size moves.

### Added

- `vocabulary.json` has `checks` for bearings, linear bearings, idlers, pulleys, motors and drivers (a bore inside its
  outside, a flange outside the ring, a square pattern of holes inside a motor's face and a pair inside its tabs, a
  shaft narrower than its motor, a driver's pin rows inside its board), and `ranges` for density (g/cm³), Poisson
  ratio, modulus (MPa) and a printer's layer height. These were held only by the kit's own tests; `cad rules check`
  now holds a maker's own sets to them too.
- The units the kit's sets already use are in the vocabulary's list: `g/cm³`, `1/K`, `°C`, `°`, `T`, `pins`, `A/mm²`,
  `mm³/s`, and `J` for energy.

### Changed

- The 47 variants with no `checked` date have one: the day each was written from the source it names.

For someone upgrading: no figure changes, and no printed size moves.

## 0.6.0: driver Vref ceilings and current measures, corrected motor figures; PLA's strength across its layers, and one written rule for each kind

### Added

- `a4988`, `drv8825` and `tmc2209` give `vref_max`, the most their reference pin takes (4 V, 3.5 V and 2.5 V, from the
  Allegro and TI datasheets and FYSETC's page), and `current_measure`, whether their trimmer and current limits are the
  peak (`a4988`, `drv8825`) or the RMS (`tmc2209`). The vocabulary names both, and `pull_in_rate`.
- `bldc2204` gives `resistance`, 10 ohm between two leads: an estimate, as no maker publishes it. Measure yours.
- `28byj48` gives `pull_in_rate`, the 120 Hz its pull-in torque is measured at.

- `pla.strength_z`: 35 MPa (32 to 38) across the layers, from Bambu Lab's PLA Basic technical data sheet V2.0. Every
  printed plastic in the kit now gives its strength across the layers, and a test holds them to it.
- The README writes down what each `kind` means. **spec** is the maker's or a standard body's own document, and the
  source names it. **community** is a widely used figure from anyone else: a shop's listing, a wiki, a forum, KiCad, a
  layout convention. A test holds every spec rule to that.

### Fixed

- The `nema17` variant `17HS4401` takes its maker's figures, from MotionKing's catalogue: 1.7 A, 1.5 ohm and 2.8 mH,
  where it said 1.5 A, 1.8 ohm and 4.2 mH from a seller's page that is gone. The 17HS19-2004S1 figures were read again
  against StepperOnline's drawing A0842 and stand; their `checked` dates move to 2026-12-01.

For someone upgrading: a design with a 17HS4401 has a higher corner speed and draws a little more power. No printed
size moves.

### Changed

- `pla.density` is 1.24 g/cm³, the sheet's figure (it was 1.26): printed PLA parts weigh about 1.6% less.
  `pla.strength` (39 MPa) is now spec, with the sheet's address.
- These rules were spec and are now community, as their sources are a shop's listing, a wiki, a convention or someone
  else's page: the 12 bought figures in `bldc2204`; `mx.pitch`, `cutout`, `plate`, `plate_to_pcb`, `travel` and
  `height_pcb`; `choc.pitch`; `x1c.bed` and `x1c.nozzle`; `tap_drill` in the eight inch threads (`unc_*`, `unf_10_32`);
  and the figures read off a shop's page for OpenBuilds' wheel kit (`v-wheel-solid`'s bearings, thread and material,
  `v-wheel-mini`'s material).
  Their values are unchanged. `cad measured` now lists them among the figures to measure.
- Some sources say more plainly what they are (`nema14`'s product page, the ASM data sheets behind `al6061`, `al7075`,
  `ss304` and `ti64`); no value changed.

Upgrading: a part pulled across its layers in PLA is now worked out at 35 MPa, not 39, so `cad analyse` safety factors
and printed-bolt breaking loads fall by about 10%, and a part near its margin may now warn. A workspace keeps its own
copy of `pla.json`: `cad rules check` names the kit's correction, and `cad rules update pla` takes it. No printed size
moves.

## 0.5.0: the fit test plate's measured fits are in the kit's x1c; each metric screw head's bearing face; the README says how a workspace takes the kit's corrections

### Changed

- `x1c.snap_clearance`, the gap each side round a printed snap pin's peg in its socket, is now 0.05 mm, measured on
  the launcher's fit test plate (4 mm snap pins in holes drawn 0.05, 0.1 and 0.2 mm a side; 0.05 held best). It was
  0.2 mm, an estimate. The bench example had this figure in its own copy of x1c, named `pin_gap`, and new workspaces
  never got it.

- The README says that `cad rules check` names a figure the kit has corrected since a workspace copied a set, and that
  `cad rules update <set>` takes it while keeping the workspace's measured figures. No rule changed.

### Added

- `x1c.slide_gap`, 0.4 mm, measured on the same plate: the gap each side between a part printed on its own and the
  printed channel it slides along freely (a disc in its barrel). It is not `print_gap`, the gap between parts printed
  in place, nor `fit`, a closer sliding fit; neither of those changes.

For someone upgrading: every snap pin socket drawn from the X1C's rules is 0.3 mm smaller across (a 4 mm pin's socket
is drawn 4.1 mm, not 4.4; a 3 mm pin's 3.1 mm, not 3.4), and a socket's boss as much smaller outside. A workspace that
already keeps a copy of x1c sees `rules.changed` for `snap_clearance` from `cad rules check`; `cad rules update x1c`
takes the measured figure. If your own printer or plastic grips the pin too hard at 0.05, print the holds coupon
(`npx cad coupons` adds it to your workspace, with its `MEASURE.md`) and write your figure with `cad measured`.

- The metric thread sets (M1.6 to M12) give each head's bearing face, the diameter of the flat under it that bears on
  the part (dw, at least): `head_face` from ISO 4762 (socket cap), `button_head_face` from ISO 7380-1 and
  `hex_head_face` from ISO 4017 (product grade A). The vocabulary names them, with `pan_head_face`, and `cad rules
  check` holds each between the loosest clearance hole and its head's outline. The inch sets have none yet.

Upgrading: nothing to do; `@rulecad/fixings` reads these for the pressure under a head.

## 0.4.0: every metal and plastic set gives its expansion; ABS gives its softening point; needs Node 22.13 or later, the version the kit is tested on

### Added

- An `expansion` rule (how much it grows for each degree it warms, 1/K) in every set of the kit's alloys and plastics
  (#367): the aluminium alloys from Hydro's and item's data sheets (6063 23.5, 6060 23.4, 6005A 23.3, item's 23.6 x
  10⁻⁶ /K), 6061 and 7075 (23.6), 304 stainless (17.3) and Ti-6Al-4V (8.6) as widely quoted (community), S275 from
  EN 1993-1-1 (12); the plastics as estimates, since no maker's sheet gives one: PLA 68, PETG 60, ABS and ASA 90, TPU
  150, carbon-filled nylon 23 x 10⁻⁶ /K. Printed parts vary with their layers and infill: measure your own where it
  matters.
- `abs.softening`: 100 °C, the heat deflection temperature (ISO 75 at 0.45 MPa) from Polymaker's PolyLite ABS sheet.

Upgrading: nothing to change. `@rulecad/cad`'s `frame.heat` reads these figures, so a frame's growth now follows each
beam's own material. No printed size moves.

### Changed

- @rulecad/rules now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and the
  tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30 April
  2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9 `cad`
  stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a design
  stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.3.31: the licence says what the public domain dedication covers

### Changed

- LICENSE now says what CC0 covers: the kit's own choice and arrangement of the rule sets, their wording, the drawings and outlines drawn for the kit, and its estimates. The figures taken from makers' datasheets and standards are cited facts, copied one at a time with their source, not whole tables; the makers' documents stay theirs, and makers' names are their trademarks. No value changes, and no printed size moves.

## 0.3.30: TPU
### Added

- `tpu`: Bambu Lab TPU 95A (data sheet V3.0), printed, for analysis: modulus 9.2 ± 0.4 MPa and strength 29.6 ± 0.6 MPa
  along the layers, 7.8 ± 0.5 and 23.2 ± 0.5 across, strain at break over 700%, density 1.20, the maker's 70° overhang;
  a second maker's (Polymaker PolyFlex TPU95-HF V5.5) stress at 100% strain, 15.5 MPa; and `flex_strain`, 0.25, the
  strain a flexure in it is sized to, an estimate (neither sheet gives a fatigue limit). Poisson's ratio 0.48 is an
  estimate. No existing value changed.

## 0.3.29: the Mega 2560 and a driver breakout (#199)
### Added

- `arduino-mega-2560`: the board the streamer drives eight stepper axes from, each axis's STEP (D22 to D29), DIR (D37
  down to D30) and home switch (A8 to A15) pin, the shared enable (D38), its clock and its outline. The pins are the
  streamer's choice, read against ArduinoCore-avr's pin table; the outline is community until measured.
- `driver-breakout`: a stepper driver expansion board for one A4988 or DRV8825 (42 x 35 mm, 12 to 30 V, an EN STEP DIR
  GND header, microstep switches), community until measured, from one seller's listing.
- No existing value changed.

## 0.3.28: a second maker's sheets, ranges readable
### Added

- A second maker's sheet beside three printed plastics, each in the same rules with its sheet's range:
  `pla-prusament` (Prusament PLA, version 1.0, 2018), `petg-polylite` and `asa-polylite` (Polymaker PolyLite PETG and
  ASA, V5.4). A design reads either maker (`asa_polylite.strength_z`) or sets its material to one. No existing value
  changed. ABS and PA-CF still have one maker each: no second sheet could be read with figures across the layers that
  hold together (Bambu Lab's ABS sheet gives 3800 MPa in tension and 1880 MPa in bending; Polymaker's Fiberon PA6-CF20
  is another nylon, and its density was not readable).

### Changed

- The README says how expressions read a range's ends (`pla.strength.low`). No value changed.

## 0.3.25: slot 10 nuts from a second maker
### Added

- `slot-nut-10-motedis-m4-roll-in`, `-m5-`, `-m6-` and `-m8-roll-in` (issue 308): Motedis' sprung roll-in nuts for its
  B-type 10 mm slot, each from its own drawing (S10BSSNM4, M5, M6, M8: 20 by 14 mm, 5.3 mm under the lips, a 9.9 mm
  tongue 1.5 mm high). Their slot is Rexroth's (community: Motedis sells B-type to Rexroth's sizes). Their hold,
  2200 N, is an estimate: Rexroth's figure for its sprung swivel-in block in an 8 mm slot. No existing value changed.

## 0.3.23: ABS, ASA and PA-CF with ranges
### Added

- `abs`, `asa` and `pa_cf`: Polymaker PolyLite ABS (data sheet V5.6), Bambu Lab ASA (V2.0) and Bambu Lab PAHT-CF (V2.0,
  dry and annealed), printed, for analysis: modulus and tensile strength along the layers and across them, density,
  Poisson's ratio (an estimate: no maker publishes one) and, for ASA and PAHT-CF, the softening point.
- A rule may give the range it is found in, `low` and `high` in its unit. The printed plastics carry their data
  sheets' spread: `pla` and `petg` gain `low` and `high` on their moduli and strengths. No value changed.

## 0.3.22: how parts are made
### Added

- `mill-3axis`: 3-axis milling's thinnest walls (metal 0.8 mm, plastic 1.5 mm, and what is feasible), inside corners
  a third of the pocket's depth, pockets at most four times as deep as wide, and holes from 1 mm (community, Protolabs
  Network's CNC design guide).
- `mould-injection`: draft for injection moulding: a degree per inch of depth, 0.5 at least, 3 at a shutoff and for a
  light texture, 5 for a heavy one (community, Protolabs' draft guidelines).
- `dmls`: metal powder bed printing: overhangs at 45 degrees (316L: 55), 2.032 mm bridges, holes from 0.635 mm,
  features from 0.3048 mm (community, Protolabs' DMLS guide), and powder escape holes from 2 mm (community, Xometry).

No existing value changed.

## 0.3.20: MISUMI slot 10 nuts
### Added

- `slot-nut-10-misumi-m4-slide-in` to `-m8-slide-in` and `-m4-drop-in` to `-m8-drop-in` (issue 308): MISUMI's 8 series
  (10 mm slot) HNTT8 and HNTF8 nuts in M4, M5, M6 and M8, their sizes, heights and tongues from the 2014 catalogue's
  pages 2-669 to 2-672 (spec). MISUMI gives a tightening torque and no pull, so each `hold` is an estimate: Rexroth's
  8 mm slot figures (sliding block 6000 N, T-nut 4000 N), or the screw's proof load where that is less (M4, 5092 N).
  MISUMI makes no M3 for this series and no M2 for its 5 series: the catalogue lists none, so no set is added for them.

### Values

- None changed.

## 0.3.19: pins, magnets and the printer's new fits (Fixings 4)

### Added

- `pins`: steel dowel diameters and lengths sold to ISO 8734 (community, a seller's listing), its m6 tolerance, a
  dowel's shear strength (estimate: S275's yield over √3, which understates a hardened pin), and 1.75 mm filament's
  diameter (Bambu Lab's PLA Basic data sheet) and its ±0.03 mm (community).
- `magnets`: six disc magnets (6 x 2, 6 x 3, 8 x 3, 10 x 2, 10 x 3, 12 x 3) and two blocks, each with its seller's
  pull straight off steel and the grade it was sold in (community, supermagnete's product pages), the remanence of
  each grade N35 to N52, the default grade N35, the size tolerance, the density, and the on-axis field formula.
- `x1c`: `snap_clearance` (0.2 mm), `pin_press` (0.05 mm), `pin_slip` (0.2 mm), `magnet_press` (0.1 mm),
  `magnet_glue` (0.1 mm) and `magnet_crush` (0.2 mm), all estimates until the holds coupon measures them
  (examples/bench/projects/benchmarks/MEASURE.md, rows 40 to 47).

No existing value changed.

## 0.3.18: Kailh Choc v1, DO-35 diodes

### Added

- `do35`: DO-35 axial diodes (the 1N4148): lead pitch, pads and drill from KiCad's footprint, body and lead sizes.
- `choc`: the Kailh Choc v1 (PG1350) PCB footprint (pins, centre post, pegs) from ergogen's widely used footprint,
  its housing and height from Kailh's drawing, and MX key spacing for boards that take both.

### Values that changed

None.

## 0.3.17: printed beams (Frames 3)

### Added

- `profile-1515-printed`, `profile-2020-printed`, `profile-3030-printed`, `profile-4040-printed` and their slots
  (`slot-3-printed-1515`, `slot-6-printed-2020`, `slot-8-printed-3030`, `slot-8-printed-4040`): beams to print lying
  down, worked out by `@rulecad/frames` `printedProfile` from their nuts and the X1C's rules (every value `derived`).
- `slot-nut-3-openbeam-m3-hex`: the plain M3 nut OpenBeam's slot captures.
- Vocabulary: `end_thread` and `end_at`, a printed profile's end fixing.

No existing value changed.

## 0.3.16: fittings, rails, wheels and the joint rig (Frames 2)

### Added

- Vocabulary: `fitting`, `rail`, `wheel` and `eccentric` parts; `mount_holes` as points; stiffness in N mm/rad.
- Sets: seven bought fittings from makers' drawings with their prices; HIWIN MGN7 to MGN15 rails and carriages;
  OpenBuilds' V-wheels and eccentric spacers; mounting holes in the supply and shield sets; plastics' price per
  kilogram; and the joint rig's estimates (`joins`).

No existing value changed.

## 0.3.15: old thread names kept and checked (Fixings 3)

### What reads fixings now

This package holds data only and reads nothing. Its thread sets (`m1_6` to `m12`, `unc_4_40` to `unc_3_8_16`) are what
`@rulecad/fixings` reads for every screw in the kit, so through fixings they now size every screw hole in cad's
designs (`v.fixings`), motors' mounts and pcb's board holes.

### Changed

- A test holds that every thread name a design in the repository reads (its examples, the create-rulecad templates
  and machines, and cad's worked examples) is in the kit's set, that each old name is the vocabulary's own name for
  its figure, and that each alias a set lists in `"interface"` (`screw_clearance` is `clearance`) names a vocabulary
  field and a rule the set has.
- The README says which names designs read stay, and what happens to a workspace's own copy of a set after an
  upgrade: it is read as it is, and `cad rules check m3` lists what the kit's set has that the copy lacks.

### Values that changed

None. No rule's value, unit or kind changed in this release.

### What a workspace should change

- A workspace that keeps its own copy of a thread set (`rules/m3.json`, made before the sets were widened) keeps
  working, and reads its copy first. Run `npx cad rules check` to see what the kit's set has that the copy lacks (a
  pilot, nut flats, insert hole, sold lengths): copy those across, or delete the copy to read the kit's. A copy that
  holds only some figures makes a design read its clearances from the copy and its pilots and lengths from the kit,
  so a later kit release could move a printed part without the copy changing.
