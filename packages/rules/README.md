# @rulecad/rules

Researched facts for designing printed parts, as open data (CC0, public domain). Every value says what it is, where
it comes from and when it was checked, so a design built on it can be traced and corrected.

```json
"bed": { "value": 256, "unit": "mm", "rule": "Build volume is 256 × 256 × 256 mm", "kind": "spec",
         "source": "https://…", "checked": "2026-10-11" }
```

A value that varies, as a printed plastic's does with the printer and the spool, may also give the range it is found in:
`"low"` and `"high"`, in its unit, low at most the value and high at least it (`cad rules check` holds them to that). The
printed plastics' ranges are their data sheets' spread either side. Expressions read the value as `pla.strength` and
either end as `pla.strength.low` or `pla.strength.high`, so a part can be sized to the weak end of the range.

Every set in the kit, by part (a set with none, such as a printer's or a material's, first), with what its file says
it is and how many rules it holds. `npx cad rules list` prints the same from the files, with a workspace's own sets
beside them, and `npx cad rules find <word>` searches it (`cad rules find nema --part motor`).

<!-- sets: written by node scripts/rules-table.mjs from the set files; do not edit by hand -->
| Set | Part | What | Rules |
|---|---|---|---|
| `abs` |  | Polymaker PolyLite ABS, printed, for analysis: stiffness and strength along the layers (x-y) and across them (z). | 8 |
| `al6000-item` |  | The aluminium of item's profiles, for analysis. | 7 |
| `al6005a-8020` |  | The aluminium of 80/20's T-slot profiles, for analysis: "6005A-T61 (or comparable)" in its Product Catalog 24, with 80/20's own strength and modulus (its T-Slot Profile Specifications, given in both inch and metric units). | 6 |
| `al6005a-t6` |  | Aluminium alloy EN AW-6005A T6, extruded, for analysis: what framing profiles are made of. | 7 |
| `al6060-rexroth` |  | Aluminium alloy EN AW-6060 as Bosch Rexroth supplies its strut profiles, for analysis. | 6 |
| `al6060-t66` |  | Aluminium alloy EN AW-6060 T66, extruded, for analysis: what framing profiles are made of. | 7 |
| `al6061` |  | Aluminium alloy 6061-T6, for analysis. | 6 |
| `al6063-t5` |  | Aluminium alloy EN AW-6063 T5, extruded, for analysis: what framing profiles are made of. | 7 |
| `al6063-t6` |  | Aluminium alloy EN AW-6063 T6, extruded, for analysis: what framing profiles are made of. | 7 |
| `al6063-t66` |  | Aluminium alloy EN AW-6063 T66, extruded, for analysis: what framing profiles are made of. | 7 |
| `al6n01-t5` |  | Aluminium alloy JIS A6N01SS-T5, extruded, for analysis: what MISUMI's HFS series profiles are made of. | 6 |
| `al7075` |  | Aluminium alloy 7075-T6, for analysis. | 6 |
| `asa` |  | Bambu Lab ASA, printed, for analysis: stiffness and strength along the layers (x-y) and across them (z). | 8 |
| `asa-polylite` |  | Polymaker PolyLite ASA, printed, for analysis: a second maker's figures beside asa (Bambu Lab ASA), so a design can be checked against either or see the spread between makers. | 8 |
| `barrel-jack-5-5` |  | The 5.5 x 2.1 mm DC barrel plug (the usual 12 V supply's) and the jack it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). | 7 |
| `choc` |  | Kailh Choc v1 (PG1350) low-profile switches: the PCB footprint. | 13 |
| `dial-indicator` |  | A dial indicator (dial test gauge) with a plunger, for measuring small movements. | 2 |
| `dmls` |  | Metal printing in a powder bed (direct metal laser sintering, DMLS, or laser powder bed fusion), from a printing service's design guide: a part optimised for it has the problem's overhang ('+z') and no enclosed voids, since powder left inside can't be got out (topopt voids finds them). | 6 |
| `do35` |  | DO-35 axial diodes (the 1N4148, a keyboard's matrix diode, through-hole), lying flat on the board with their leads bent down at 0.3 in. | 7 |
| `ender3-v3` |  | Creality Ender-3 V3 printer with the stock 0.4 mm nozzle. | 25 |
| `engagement` |  | How much thread a screw needs in the part it screws into, in multiples of the screw's major diameter, by what the part is made of: m3.major_diameter * engagement.plastic. | 3 |
| `hexkey` |  | Hexagon socket screw keys (L-shaped hex keys) and the tools that turn a fixing: what a key needs to reach a screw's head. | 6 |
| `jlcpcb` |  | JLCPCB's limits for standard two-layer FR-4 boards (1 oz copper). | 17 |
| `jstph` |  | JST PH (2.0 mm), the usual connector on battery packs and LiPo cells. | 3 |
| `magnets` |  | Disc and block neodymium (NdFeB) magnets for printed parts: the sizes held, each with its seller's pull straight off thick steel and its grade, the remanence of each grade (to scale a pull to another grade), the size tolerance, the density, and the formula a pull across a gap is taken from. | 28 |
| `micro-usb` |  | USB Micro-B (micro-USB): a cable's plug and the socket it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). | 10 |
| `mill-3axis` |  | Milling on a 3-axis machine, from a machining service's design guide: the tool comes in along one axis, so a part optimised for it has no undercuts from that side (the problem's mill, '+z' for a tool from above). | 7 |
| `mk4` |  | Original Prusa MK4 printer (and MK4S) with the stock 0.4 mm nozzle. | 25 |
| `mould-injection` |  | Injection moulding (and, as far as these go, casting in a two-part mould): the mould's halves are drawn off along one axis from a parting plane, so a part optimised for it has no undercuts from either side (the problem's cast: { draw, parting }). | 5 |
| `mx` |  | Cherry MX switches and keycaps. | 29 |
| `oem` |  | OEM keycap profile: the sculpted profile on most prebuilt keyboards. | 12 |
| `p1s` |  | Bambu Lab P1S printer with the stock 0.4 mm nozzle. | 25 |
| `pa_cf` |  | Bambu Lab PAHT-CF (carbon-filled nylon), printed, annealed and dry, for analysis: stiffness and strength along the layers (x-y) and across them (z). | 8 |
| `packs` |  | How small fixings are bought: in packs, so a shopping list rounds a count up to whole packs and says how many are spare. | 1 |
| `petg` |  | Bambu Lab PETG HF, printed, for analysis: stiffness and strength along the layers (x-y) and across them (z). | 9 |
| `petg-polylite` |  | Polymaker PolyLite PETG, printed, for analysis: a second maker's figures beside petg (Bambu Lab PETG HF), so a design can be checked against either or see the spread between makers. | 8 |
| `pico` |  | Raspberry Pi Pico (the base model: RP2040, micro-USB), and the cable that plugs into it. | 18 |
| `pins` |  | Plain pins for joining printed parts: bought steel dowels (ISO 8734, hardened and ground; ISO 2338, unhardened) and a length of 1.75 mm filament. | 6 |
| `pla` |  | Bambu Lab PLA Basic, printed, for analysis: stiffness and strength along the layers (x-y) and across them (z). | 9 |
| `pla-prusament` |  | Prusament PLA (Prusa Polymers), printed, for analysis: a second maker's figures beside pla (Bambu Lab PLA Basic), so a design can be checked against either or see the spread between makers. | 8 |
| `promicro` |  | Pro Micro footprint controllers with USB-C (SparkFun Pro Micro RP2040 and the clones that copy it), and the cable that plugs into them. | 9 |
| `qwiic` |  | Qwiic / STEMMA QT: a 4-pin JST SH (1.0 mm) I2C connector used by SparkFun, Adafruit and others, so sensors from any of them plug in with one cable. | 10 |
| `rp2040` |  | The Raspberry Pi RP2040 microcontroller: which of its package pins carry which GPIO. | 2 |
| `s275` |  | Structural steel S275 (EN 10025-2), for analysis. | 5 |
| `sod123` |  | SOD-123 diodes (such as the 1N4148W), the surface-mount package for a keyboard's matrix diodes: easy to hand-solder, and JLCPCB can place them. | 3 |
| `ss304` |  | Stainless steel 304, annealed, for analysis. | 5 |
| `ti64` |  | Titanium Ti-6Al-4V (grade 5), annealed, for analysis. | 6 |
| `tpu` |  | Bambu Lab TPU 95A, printed, for analysis: a rubber (Shore 95A) for hinges, folds and soft springs. | 11 |
| `usb-a` |  | USB Standard-A (the full-size flat plug): a cable's plug and the socket it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). | 10 |
| `usb-c` |  | USB Type-C: a cable's plug and the socket it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). | 10 |
| `wire` |  | Hook-up wire by American Wire Gauge: the copper's area from the gauge's definition, and how much current a wire in a machine should be asked to carry. | 4 |
| `wiring` |  | Handwiring: a 1N4148 diode on each switch and bare wires along the rows and columns, soldered to the switch pins. | 1 |
| `x1c` |  | Bambu Lab X1 Carbon with the stock 0.4 mm nozzle and Bambu Studio defaults. | 25 |
| `xiao` |  | Seeed Studio XIAO modules (ESP32-C3/C6/S3, nRF52840, RP2040, RP2350, SAMD21 ...): one size and pinout across the family, so a board can take any of them. | 8 |
| `bearing-51104` | bearing | A 51104 single-direction thrust ball bearing, 20 x 35 x 10, from NTN's figures. | 10 |
| `bearing-608` | bearing | A 608 deep groove ball bearing, 8 x 22 x 7, open, from NTN's figures. | 9 |
| `bearing-625` | bearing | A 625 deep groove ball bearing, 5 x 16 x 5, open, from NTN's figures. | 9 |
| `bearing-6800` | bearing | A 6800 thin-section deep groove ball bearing, 10 x 19 x 5, open, from NTN's figures (SKF calls the same size 61800). | 9 |
| `bearing-f623` | bearing | An F623 flanged miniature ball bearing, 3 x 10 x 4 with an 11.5 mm flange, open, from NTN's figures for its FL623. | 10 |
| `bearing-mr105` | bearing | An MR105 miniature ball bearing, 5 x 10 mm. | 8 |
| `gt2-belt-6` | belt | A GT2 (2MGT) timing belt, 6 mm wide, from Gates's figures for its PowerGrip GT3 2MGT belt, which runs in GT2 sprockets. | 11 |
| `arduino-mega-2560` | board | The Arduino Mega 2560 Rev3 (ATmega2560, 16 MHz) as the kit's streamer uses it to drive up to eight stepper axes, each on an external driver: the pins are the streamer's choice, read against the core's pin table. | 31 |
| `cnc-shield-v3` | board | The Arduino CNC shield V3, Protoneer's design, mostly sold as clones. | 22 |
| `driver-breakout` | board | A stepper driver expansion board: one StepStick driver (A4988 or DRV8825) on a small board with screw terminals for the motor and its supply, a header for EN, STEP, DIR and GND, and DIP switches for the microsteps. | 10 |
| `coupler-5-8` | coupler | A 5 mm to 8 mm flexible shaft coupler, the spiral-cut set-screw hobby part, from Adafruit's listing: community until measured. | 5 |
| `a4988` | driver | An A4988 stepper driver module on the StepStick footprint, as made by Pololu (its 2017 and later boards, Rs = 0.068 ohm). | 20 |
| `drv8825` | driver | A DRV8825 stepper driver module on the StepStick footprint, as made by Pololu (Rs = 0.100 ohm). | 20 |
| `tmc2209` | driver | A TMC2209 stepper driver module on the StepStick footprint (BigTreeTech and FYSETC boards, Rsense = 0.11 ohm), a hobby module whose figures are community until measured. | 21 |
| `eccentric-6-openbuilds` | eccentric | OpenBuilds' Eccentric Spacer 6mm (part 226): turned in its plate's hole, it moves a wheel toward or away from its track to set the preload. | 8 |
| `eccentric-mini-6-openbuilds` | eccentric | OpenBuilds' Mini Eccentric Spacer 6mm (part 706), for the Mini V Wheel: a smaller hex on a 10 mm flange. | 8 |
| `as5600` | encoder | A hobby AS5600 magnetic encoder board and its 6 mm magnet. | 15 |
| `fitting-misumi-hmj5` | fitting | MISUMI's Center Joint HMJ5 for its 5 series (20 mm, 6 mm slot): a centre post whose head lies in b's slot and whose shank goes into a's centre bore, held by a joint guide in an M hole drilled across a 10 mm from its end and tightened by an M4x8 set screw. | 15 |
| `fitting-motedis-bracket-20-b6` | fitting | Motedis' Winkel 20 B-Typ Nut 6 (S6BBR20): a closed cast corner bracket for 20 mm B-type profiles (Bosch Rexroth's 6 mm slot), 18 mm each way, fixed with an M4 hammer nut and an M4x8 low-head cap screw on each leg. | 18 |
| `fitting-motedis-end-cap-20-b6` | fitting | Motedis' end cap for 20 mm B-type profiles (PTS6B20x20): a black plastic plate 20 x 20 mm with a cross that presses into the centre bore and a lug into a slot. | 7 |
| `fitting-motedis-foot-m6-d19` | fitting | Motedis' levelling foot D19 M6x40 (LFM6*40B19): a 19 mm base 10 mm high on an M6 stem 40 mm long, with a nut on the base and a lock nut along the stem. | 9 |
| `fitting-motedis-hinge-20` | fitting | Motedis' light hinge for 20 mm profiles (H-20x20-L): two black polyamide leaves, 39 x 30 mm open, on a 3 mm pin, each fixed by two M4 screws through 4.5 mm holes 14 mm apart. | 16 |
| `fitting-motedis-inner-20-b6` | fitting | Motedis' Innenwinkel 20 B-Typ Nut 6 M5 (S6BIBM5): a zinc die-cast inner connector that lies hidden in the slots of two 20 mm B-type profiles where they meet, clamped by an M5x6 grub screw in each leg. | 17 |
| `fitting-motedis-plate-t-20` | fitting | Motedis' laser-cut aluminium T plate for 20 mm profiles, 58 x 58 x 3 mm with five 5.5 mm holes on a 20 mm pitch: three along the bar (b) and two up the stem (a). | 19 |
| `idler-gt2-smooth-20` | idler | A smooth (toothless) GT2 idler, sold as "20 tooth size", with ball bearings for 6 mm belt and a 5 mm bore: community until measured. | 5 |
| `idler-gt2-toothed-20` | idler | A 20 tooth GT2 idler with ball bearings for 6 mm belt and a 5 mm bore, the unbranded hobby part: community until measured. | 6 |
| `t8-screw` | leadscrew | A T8 trapezoidal lead screw, 8 mm outside, 2 mm thread pitch, the unbranded hobby part: community until measured. | 10 |
| `lm8luu` | linear_bearing | An LM8LUU long linear ball bushing, 8 x 15 x 45, sealed at both ends. | 6 |
| `lm8uu` | linear_bearing | An LM8UU linear ball bushing, 8 x 15 x 24, sealed at both ends. | 6 |
| `28byj48` | motor | The 28BYJ-48 geared stepper, 5 V. | 30 |
| `bldc2204` | motor | A 2204 brushless gimbal motor, 260 KV. | 20 |
| `mg90s` | motor | An MG90S 13 g metal-geared servo. | 24 |
| `n20` | motor | An N20 gear motor, as Pololu's 100:1 HP 6 V Micro Metal Gearmotor. | 24 |
| `nema14` | motor | A NEMA 14 stepper, 34 mm body (14HS13-0804S). | 25 |
| `nema17` | motor | A NEMA 17 stepper, 48 mm body (17HS19-2004S1). | 27 |
| `sg90` | motor | A TowerPro SG90 9 g servo. | 24 |
| `t8-nut` | nut | A flanged nut for a T8 lead screw, the unbranded hobby part in brass: community until measured, from the Handson Technology drawing of the common round-flange Tr8x8(P2) nut. | 12 |
| `profile-1010-8020` | profile | 80/20 1010: a 1.00 x 1.00 in (25.4 x 25.4 mm) T-slot profile of the 10 series, four open T-slots, clear anodised. | 19 |
| `profile-1010-makerbeam` | profile | MakerBeam: a 10 x 10 mm aluminium beam with a T-slot in each face and a core hole threaded M3 at both ends, for small frames. | 17 |
| `profile-1020-8020` | profile | 80/20 1020: a 1.00 x 2.00 in (25.4 x 50.8 mm) T-slot profile of the 10 series, six open T-slots, clear anodised. | 20 |
| `profile-1515-8020` | profile | 80/20 1515: a 1.50 x 1.50 in (38.1 x 38.1 mm) T-slot profile of the 15 series, four open T-slots, clear anodised. | 19 |
| `profile-1515-makerbeam-xl` | profile | MakerBeamXL: a 15 x 15 mm aluminium beam with a T-slot in each face that a plain M3 nut slides into, a core hole threaded M3 at both ends, and a small hole in each corner. | 20 |
| `profile-1515-openbeam` | profile | OpenBeam: the open source 15 x 15 mm aluminium beam, with a slot in each face that captures a plain M3 nut and a core hole sized for an M3 tap (its ends are not threaded as sold). | 16 |
| `profile-1515-printed` | profile | The kit's printed 15 x 15 mm beam, to print lying down with no support: one slot, in its top face (slot-3-printed-1515), taking slot-3-openbeam's nuts; the other faces closed, since a slot in a side face hangs its upper lip in mid-air when it lies down; solid under the slot, with a heat-set insert or a captive nut (M3) in place of a tapped end. | 12 |
| `profile-1530-8020` | profile | 80/20 1530: a 1.50 x 3.00 in (38.1 x 76.2 mm) T-slot profile of the 15 series, six open T-slots, clear anodised. | 20 |
| `profile-2020-bosch` | profile | Bosch Rexroth strut profile 20x20: 20 x 20 mm with the 6 mm slot, anodised. | 24 |
| `profile-2020-generic` | profile | A 20 x 20 mm slotted aluminium profile as sold unbranded ("2020, 20x20 slot 6, B-type"): a stand-in until the bar in hand is measured (cad measure, or a caliper and cad rules draft profile). | 20 |
| `profile-2020-item-5` | profile | item Profile 5 20x20 (0.0.370.03): 20 x 20 mm, Line 5, natural anodised. | 25 |
| `profile-2020-misumi-hfs5` | profile | MISUMI HFS5-2020: a 20 x 20 mm aluminium extrusion of its 5 series, clear anodised (HFSB5-2020 is the same section in black). | 22 |
| `profile-2020-motedis-b6` | profile | Motedis Aluprofil 20x20 B-Typ Nut 6: a 20 mm aluminium profile made to match Bosch Rexroth's 6 mm slot. | 21 |
| `profile-2020-motedis-i5` | profile | Motedis Aluprofil 20x20 I-Typ Nut 5: a 20 mm aluminium profile made to match item's Line 5 (profile-2020-item-5). | 20 |
| `profile-2020-openbuilds` | profile | OpenBuilds V-Slot 20x20 Linear Rail: a 20 x 20 mm rail with a V-Slot in each face, in 6063 T-5 aluminium, anodised clear or black. | 13 |
| `profile-2020-printed` | profile | The kit's printed 20 x 20 mm beam, to print lying down with no support: one slot, in its top face (slot-6-printed-2020), taking slot-6-misumi's nuts; the other faces closed, since a slot in a side face hangs its upper lip in mid-air when it lies down; solid under the slot, with a heat-set insert or a captive nut (M4) in place of a tapped end. | 12 |
| `profile-2040-bosch` | profile | Bosch Rexroth strut profile 20x40: 40 x 20 mm with the 6 mm slot, anodised. | 26 |
| `profile-2040-generic` | profile | A 40 x 20 mm slotted aluminium profile as sold unbranded ("2040, 20x40 slot 6, B-type"): a stand-in until the bar in hand is measured (cad measure, or a caliper and cad rules draft profile). | 22 |
| `profile-2040-item-5` | profile | item Profile 5 40x20 (0.0.370.04): 40 x 20 mm, Line 5, natural anodised. | 27 |
| `profile-2040-misumi-hfs5` | profile | MISUMI HFS5-2040: a 40 x 20 mm aluminium extrusion of its 5 series, clear anodised (HFSB5-2040 is the same section in black). | 23 |
| `profile-2040-motedis-i5` | profile | Motedis Aluprofil 20x40 I-Typ Nut 5: a 20 mm aluminium profile made to match item's Line 5 (profile-2040-item-5). | 21 |
| `profile-2040-openbuilds` | profile | OpenBuilds V-Slot 20x40 Linear Rail: a 40 x 20 mm rail, two cells, with 6 V-Slots, in 6063 T-5 aluminium, anodised clear or black. | 15 |
| `profile-2060-misumi-hfs5` | profile | MISUMI HFS5-2060: a 60 x 20 mm aluminium extrusion of its 5 series, clear anodised (HFSB5-2060 is the same section in black). | 23 |
| `profile-2060-openbuilds` | profile | OpenBuilds V-Slot 20x60 Linear Rail: a 60 x 20 mm rail, three cells, with 8 V-Slots, in 6063 T-5 aluminium, anodised clear or black. | 15 |
| `profile-2080-misumi-hfs5` | profile | MISUMI HFS5-2080: a 80 x 20 mm aluminium extrusion of its 5 series, clear anodised (HFSB5-2080 is the same section in black). | 23 |
| `profile-2080-openbuilds` | profile | OpenBuilds V-Slot 20x80 Linear Rail: an 80 x 20 mm rail, four cells, with 10 V-Slots, in 6063 T-5 aluminium, anodised clear or black. | 15 |
| `profile-3030-bosch` | profile | Bosch Rexroth strut profile 30x30: 30 x 30 mm with the 8 mm slot, anodised. | 26 |
| `profile-3030-generic` | profile | A 30 x 30 mm slotted aluminium profile as sold unbranded ("3030, 30x30 slot 8, B-type"): a stand-in until the bar in hand is measured (cad measure, or a caliper and cad rules draft profile). | 22 |
| `profile-3030-item-6` | profile | item Profile 6 30x30 (0.0.419.01): 30 x 30 mm, Line 6, natural anodised. | 25 |
| `profile-3030-item-6l` | profile | item Profile 6 30x30 light (0.0.419.06): 30 x 30 mm, Line 6, the light shape, natural anodised. | 27 |
| `profile-3030-misumi-hfs6` | profile | MISUMI HFS6-3030: a 30 x 30 mm aluminium extrusion of its 6 series, clear anodised (HFSB6-3030 is the same section in black). | 24 |
| `profile-3030-motedis-i6` | profile | Motedis Aluprofil 30x30L I-Typ Nut 6: a 30 mm aluminium profile, light, made to match item's Line 6 (profile-3030-item-6l). | 22 |
| `profile-3030-printed` | profile | The kit's printed 30 x 30 mm beam, to print lying down with no support: one slot, in its top face (slot-8-printed-3030), taking slot-8-misumi's nuts; the other faces closed, since a slot in a side face hangs its upper lip in mid-air when it lies down; solid under the slot, with a heat-set insert or a captive nut (M6) in place of a tapped end. | 12 |
| `profile-3060-bosch` | profile | Bosch Rexroth strut profile 30x60: 60 x 30 mm with the 8 mm slot, anodised. | 29 |
| `profile-3060-item-6` | profile | item Profile 6 60x30 (0.0.419.02): 60 x 30 mm, Line 6, natural anodised. | 27 |
| `profile-3060-item-6l` | profile | item Profile 6 60x30 light (0.0.419.07): 60 x 30 mm, Line 6, the light shape, natural anodised. | 29 |
| `profile-3060-misumi-hfs6` | profile | MISUMI HFS6-3060: a 60 x 30 mm aluminium extrusion of its 6 series, clear anodised (HFSB6-3060 is the same section in black). | 26 |
| `profile-4040-bosch-l` | profile | Bosch Rexroth strut profile 40x40L: 40 x 40 mm with the 10 mm slot, anodised. | 26 |
| `profile-4040-generic` | profile | A 40 x 40 mm slotted aluminium profile as sold unbranded ("4040, 40x40 slot 8, I-type light"): a stand-in until the bar in hand is measured (cad measure, or a caliper and cad rules draft profile). | 22 |
| `profile-4040-item-8` | profile | item Profile 8 40x40 (0.0.026.03): 40 x 40 mm, Line 8, natural anodised. | 25 |
| `profile-4040-item-8l` | profile | item Profile 8 40x40 light (0.0.026.33): 40 x 40 mm, Line 8, the light shape, natural anodised. | 27 |
| `profile-4040-misumi-hfs8` | profile | MISUMI HFS8-4040: a 40 x 40 mm aluminium extrusion of its 8 series, clear anodised (HFSB8-4040 is the same section in black). | 24 |
| `profile-4040-motedis-b10` | profile | Motedis Aluprofil 40x40 B-Typ Nut 10: a 40 mm aluminium profile made to match Bosch Rexroth's 10 mm slot. | 22 |
| `profile-4040-motedis-i8` | profile | Motedis Aluprofil 40x40L I-Typ Nut 8: a 40 mm aluminium profile, light, made to match item's Line 8 (profile-4040-item-8l). | 22 |
| `profile-4040-printed` | profile | The kit's printed 40 x 40 mm beam, to print lying down with no support: one slot, in its top face (slot-8-printed-4040), taking slot-8-misumi's nuts; the other faces closed, since a slot in a side face hangs its upper lip in mid-air when it lies down; solid under the slot, with a heat-set insert or a captive nut (M8) in place of a tapped end. | 12 |
| `profile-4080-bosch-l` | profile | Bosch Rexroth strut profile 40x80L: 80 x 40 mm with the 10 mm slot, anodised. | 28 |
| `profile-4080-item-8` | profile | item Profile 8 80x40 (0.0.026.04): 80 x 40 mm, Line 8, natural anodised. | 27 |
| `profile-4080-item-8l` | profile | item Profile 8 80x40 light (0.0.026.34): 80 x 40 mm, Line 8, the light shape, natural anodised. | 29 |
| `profile-4080-misumi-hfs8` | profile | MISUMI HFS8-4080: a 80 x 40 mm aluminium extrusion of its 8 series, clear anodised (HFSB8-4080 is the same section in black). | 26 |
| `profile-4080-motedis-i8` | profile | Motedis Aluprofil 40x80L I-Typ Nut 8: a 40 mm aluminium profile, light, made to match item's Line 8 (profile-4080-item-8l). | 24 |
| `profile-4080-openbuilds-cbeam` | profile | OpenBuilds C-Beam 40x80 Linear Rail: an 80 x 40 mm C, six cells of 20 mm, with a channel 40 wide and 20 deep between its arms for a lead screw and a gantry, in 6063 T-5 aluminium, anodised clear or black. | 16 |
| `profile-4545-bosch-l` | profile | Bosch Rexroth strut profile 45x45L: 45 x 45 mm with the 10 mm slot, anodised. | 26 |
| `profile-4545-misumi-hfs8` | profile | MISUMI HFS8-4545: a 45 x 45 mm aluminium extrusion of its 8-45 series, clear anodised (HFSB8-4545 is the same section in black). | 23 |
| `profile-4590-misumi-hfs8` | profile | MISUMI HFS8-4590: a 90 x 45 mm aluminium extrusion of its 8-45 series, clear anodised (HFSB8-4590 is the same section in black). | 24 |
| `profile-angle` | profile | The angle family of plain sections, with a starting size (25 x 25 x 3 mm, al6063-t5): an angle (an l): two legs meeting at the lower left corner. | 5 |
| `profile-angle-al-25x25x3` | profile | A 25 x 25 x 3 mm aluminium angle, as a ready size of the angle family (profile-angle holds the family and how to give any other size). | 5 |
| `profile-angle-steel-30x30x3` | profile | A 30 x 30 x 3 mm steel angle, as a ready size of the angle family (profile-angle holds the family and how to give any other size). | 5 |
| `profile-bar` | profile | The bar family of plain sections, with a starting size (25 x 5 mm, al6063-t5): a flat or square bar: a solid rectangle. | 4 |
| `profile-bar-al-25x5` | profile | A 25 x 5 mm aluminium bar, as a ready size of the bar family (profile-bar holds the family and how to give any other size). | 4 |
| `profile-bar-steel-30x5` | profile | A 30 x 5 mm steel bar, as a ready size of the bar family (profile-bar holds the family and how to give any other size). | 4 |
| `profile-channel` | profile | The channel family of plain sections, with a starting size (30 x 20 x 2 mm, al6063-t5): a channel (a u): a web along the bottom and a flange up each side. | 5 |
| `profile-channel-al-30x20x2` | profile | A 30 x 20 x 2 mm aluminium channel, as a ready size of the channel family (profile-channel holds the family and how to give any other size). | 5 |
| `profile-custom` | profile | The custom family: any section given as a closed outline, with its area, second moments, torsion constant and mass worked out from that outline. | 4 |
| `profile-round-bar` | profile | The round bar family of plain sections, with a starting size (Ø10 mm, al6063-t5): a round bar: a solid circle. | 4 |
| `profile-round-bar-al-10` | profile | A Ø10 mm aluminium round bar, as a ready size of the round bar family (profile-round-bar holds the family and how to give any other size). | 4 |
| `profile-round-bar-steel-10` | profile | A Ø10 mm steel round bar, as a ready size of the round bar family (profile-round-bar holds the family and how to give any other size). | 4 |
| `profile-round-tube` | profile | The round tube family of plain sections, with a starting size (Ø25 x 2 mm, al6063-t5): a round tube. | 5 |
| `profile-round-tube-al-25x2` | profile | A Ø25 x 2 mm aluminium round tube, as a ready size of the round tube family (profile-round-tube holds the family and how to give any other size). | 5 |
| `profile-round-tube-steel-25x2` | profile | A Ø25 x 2 mm steel round tube, as a ready size of the round tube family (profile-round-tube holds the family and how to give any other size). | 5 |
| `profile-tube` | profile | The tube family of plain sections, with a starting size (25 x 25 x 2 mm, al6063-t5): a square or rectangular tube. | 6 |
| `profile-tube-al-20x20x2` | profile | A 20 x 20 x 2 mm aluminium tube, as a ready size of the tube family (profile-tube holds the family and how to give any other size). | 6 |
| `profile-tube-al-25x25x2` | profile | A 25 x 25 x 2 mm aluminium tube, as a ready size of the tube family (profile-tube holds the family and how to give any other size). | 6 |
| `profile-tube-al-40x20x2` | profile | A 40 x 20 x 2 mm aluminium tube, as a ready size of the tube family (profile-tube holds the family and how to give any other size). | 6 |
| `profile-tube-steel-25x25x2` | profile | A 25 x 25 x 2 mm steel tube, as a ready size of the tube family (profile-tube holds the family and how to give any other size). | 6 |
| `profile-tube-steel-40x40x2` | profile | A 40 x 40 x 2 mm steel tube, as a ready size of the tube family (profile-tube holds the family and how to give any other size). | 6 |
| `pulley-gt2-16` | pulley | A 16 tooth GT2 pulley for 6 mm belt with a 5 mm bore, the hobby part: community until measured (listings give 12.5 to 14 mm rims and 14 to 16 mm width). | 8 |
| `pulley-gt2-20` | pulley | A 20 tooth GT2 pulley for 6 mm belt with a 5 mm bore, the hobby part as Adafruit lists it: community until measured. | 8 |
| `rail-mgn12` | rail | HIWIN MGN12 miniature linear guide: the rail, and its standard carriage (MGN12C) in the rules, its long carriage (MGN12H) as a variant. | 30 |
| `rail-mgn15` | rail | HIWIN MGN15 miniature linear guide: the rail, and its standard carriage (MGN15C) in the rules, its long carriage (MGN15H) as a variant. | 30 |
| `rail-mgn7` | rail | HIWIN MGN7 miniature linear guide: the rail, and its standard carriage (MGN7C) in the rules, its long carriage (MGN7H) as a variant. | 30 |
| `rail-mgn9` | rail | HIWIN MGN9 miniature linear guide: the rail, and its standard carriage (MGN9C) in the rules, its long carriage (MGN9H) as a variant. | 30 |
| `rod-8` | rod | An 8 mm hardened ground linear shaft from a distributor's listing: community until measured. | 6 |
| `slot-10` | slot | The 10 mm slot of the 40 and 45 mm series as European sellers stock it ("B-type", made to match Bosch Rexroth's), for unbranded stock. | 7 |
| `slot-10-bosch` | slot | Bosch Rexroth's 10 mm slot, as its 40 mm strut profiles have it. | 7 |
| `slot-10-bosch-45l` | slot | Bosch Rexroth's 10 mm slot as its 45 mm light (L) and super light (SL) strut profiles have it. | 7 |
| `slot-10-misumi` | slot | The T-slot of MISUMI's 8 series (40 mm) aluminium extrusions (HFS and its sister types). | 7 |
| `slot-10-misumi-45` | slot | The T-slot of MISUMI's 8-45 series (45 mm) aluminium extrusions (HFS and its sister types). | 7 |
| `slot-10-motedis` | slot | The 10 mm slot of Motedis' B-type profiles (40 mm series). | 7 |
| `slot-3-makerbeam` | slot | The slot of MakerBeam, the 10 x 10 mm beam: 3 mm between lips 1 mm thick, and 3 mm deep to a 4 mm square core. | 7 |
| `slot-3-makerbeam-xl` | slot | The slot of MakerBeamXL, the 15 x 15 mm beam: 3 mm between lips 1 mm thick, a cavity 5.5 mm wide and 2.5 mm high under them with straight walls (so no floor_width is given), and a groove 3 mm wide down the middle of its floor to 5 mm from the face. | 7 |
| `slot-3-openbeam` | slot | The slot of OpenBeam, the open source 15 x 15 mm beam: made to capture a plain M3 nut, so no special T-nut is needed ("Each of the 4 slots are designed to capture a regular DIN934 M3 nut"), and to take a 1/8 in (3 mm) sheet in its mouth. | 7 |
| `slot-3-printed-1515` | slot | The slot of the kit's printed 15 x 15 mm beam (profile-1515-printed): the slot-3-openbeam family's hex nuts (slot-nut-3-openbeam-m3-hex) go in it, and it prints lying down facing up with no support. | 8 |
| `slot-5-item` | slot | The groove of item's Line 5 profiles (20 mm modular dimension). | 7 |
| `slot-5-motedis` | slot | The 5 mm slot of Motedis' I-type profiles (20 mm series). | 7 |
| `slot-6` | slot | The 6 mm slot of the 20 mm series as European sellers stock it ("B-type", made to match Bosch Rexroth's), for unbranded stock: the figures one named seller's CAD outline gives (KJN), agreeing with a second seller's drawing where that prints one (Dold Mechatronik). | 7 |
| `slot-6-8020` | slot | The T-slot of 80/20's 10 series (1 inch) profiles, in mm with each inch figure in its rule. | 8 |
| `slot-6-bosch` | slot | Bosch Rexroth's 6 mm slot, as its 20 mm strut profiles have it. | 7 |
| `slot-6-item` | slot | The groove of item's Line 6 profiles (30 mm modular dimension). | 7 |
| `slot-6-item-light` | slot | The groove of item's Line 6 profiles (30 mm modular dimension) in the "light" shape. | 7 |
| `slot-6-misumi` | slot | The T-slot of MISUMI's 5 series (20 mm) aluminium extrusions (HFS and its sister types). | 7 |
| `slot-6-motedis` | slot | The 6 mm slot of Motedis' B-type profiles (20 mm series). | 7 |
| `slot-6-motedis-i` | slot | The 6 mm slot of Motedis' I-type profiles (30 mm series). | 7 |
| `slot-6-openbuilds` | slot | The slot of OpenBuilds V-Slot linear rail: a T-slot whose mouth is a V, so that a wheel with a V rim runs in it. | 9 |
| `slot-6-printed-2020` | slot | The slot of the kit's printed 20 x 20 mm beam (profile-2020-printed): the slot-6-misumi family's drop-in nuts (slot-nut-6-misumi-m3-drop-in, slot-nut-6-misumi-m4-drop-in) go in it, and it prints lying down facing up with no support. | 8 |
| `slot-8` | slot | The 8 mm slot of the 30 mm series as European sellers stock it ("B-type", made to match Bosch Rexroth's), for unbranded stock: the figures one named seller's CAD outline gives (KJN), agreeing with a second seller's drawing where that prints one (Dold Mechatronik). | 7 |
| `slot-8-8020` | slot | The T-slot of 80/20's 15 series (1.5 inch) profiles, in mm with each inch figure in its rule. | 8 |
| `slot-8-bosch` | slot | Bosch Rexroth's 8 mm slot, as its 30 mm strut profiles have it. | 7 |
| `slot-8-i` | slot | The 8 mm slot of the 40 mm series as European sellers stock it ("I-type", made to match item's Line 8), for unbranded stock: the figures one named seller's CAD outline gives (KJN), agreeing with a second seller's drawing where that prints one (Dold Mechatronik). | 7 |
| `slot-8-item` | slot | The groove of item's Line 8 profiles (40 mm modular dimension). | 7 |
| `slot-8-item-light` | slot | The groove of item's Line 8 profiles (40 mm modular dimension) in the "light" shape. | 7 |
| `slot-8-misumi` | slot | The T-slot of MISUMI's 6 series (30 mm) aluminium extrusions (HFS and its sister types). | 7 |
| `slot-8-motedis-i` | slot | The 8 mm slot of Motedis' I-type profiles (40 mm series). | 7 |
| `slot-8-printed-3030` | slot | The slot of the kit's printed 30 x 30 mm beam (profile-3030-printed): the slot-8-misumi family's drop-in nuts (slot-nut-8-misumi-m3-drop-in, slot-nut-8-misumi-m4-drop-in, slot-nut-8-misumi-m5-drop-in, slot-nut-8-misumi-m6-drop-in) go in it, and it prints lying down facing up with no support. | 8 |
| `slot-8-printed-4040` | slot | The slot of the kit's printed 40 x 40 mm beam (profile-4040-printed): the slot-8-misumi family's drop-in nuts (slot-nut-8-misumi-m3-drop-in, slot-nut-8-misumi-m4-drop-in, slot-nut-8-misumi-m5-drop-in, slot-nut-8-misumi-m6-drop-in) go in it, and it prints lying down facing up with no support. | 8 |
| `slot-nut-10-misumi-m4-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF8) for its 8 series, 10 mm slot, M4. | 11 |
| `slot-nut-10-misumi-m4-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT8) for its 8 series, 10 mm slot, M4. | 11 |
| `slot-nut-10-misumi-m5-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF8) for its 8 series, 10 mm slot, M5. | 11 |
| `slot-nut-10-misumi-m5-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT8) for its 8 series, 10 mm slot, M5. | 11 |
| `slot-nut-10-misumi-m6-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF8) for its 8 series, 10 mm slot, M6. | 11 |
| `slot-nut-10-misumi-m6-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT8) for its 8 series, 10 mm slot, M6. | 11 |
| `slot-nut-10-misumi-m8-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF8) for its 8 series, 10 mm slot, M8. | 11 |
| `slot-nut-10-misumi-m8-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT8) for its 8 series, 10 mm slot, M8. | 11 |
| `slot-nut-10-motedis-m4-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 10 mm slot, M4. | 11 |
| `slot-nut-10-motedis-m5-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 10 mm slot, M5. | 11 |
| `slot-nut-10-motedis-m6-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 10 mm slot, M6. | 11 |
| `slot-nut-10-motedis-m8-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 10 mm slot, M8. | 11 |
| `slot-nut-3-openbeam-m3-hex` | slot_nut | A plain M3 hex nut (ISO 4032, as DIN 934) in the slot of OpenBeam, which is made to capture one, so no special T-nut is needed. | 9 |
| `slot-nut-6-bosch-m3-roll-in` | slot_nut | Bosch Rexroth's swivel-in sliding block for its 6 mm slot, M3 (3 842 547 826). | 10 |
| `slot-nut-6-bosch-m4-drop-in` | slot_nut | Bosch Rexroth's T-nut for its 6 mm slot, M4 (3 842 523 135). | 10 |
| `slot-nut-6-bosch-m4-roll-in` | slot_nut | Bosch Rexroth's swivel-in sliding block for its 6 mm slot, M4 (3 842 536 669). | 10 |
| `slot-nut-6-bosch-m4-slide-in` | slot_nut | Bosch Rexroth's sliding block for its 6 mm slot, M4 (3 842 542 692). | 10 |
| `slot-nut-6-bosch-m5-roll-in` | slot_nut | Bosch Rexroth's swivel-in sliding block for its 6 mm slot, M5 (3 842 547 825). | 10 |
| `slot-nut-6-bosch-m5-slide-in` | slot_nut | Bosch Rexroth's sliding block for its 6 mm slot, M5 (3 842 542 693). | 10 |
| `slot-nut-6-misumi-m3-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF5) for its 5 series, 6 mm slot, M3. | 11 |
| `slot-nut-6-misumi-m3-roll-in` | slot_nut | MISUMI's post-assembly insertion spring nut (HNTP5) for its 5 series, 6 mm slot, M3. | 11 |
| `slot-nut-6-misumi-m3-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT5) for its 5 series, 6 mm slot, M3. | 11 |
| `slot-nut-6-misumi-m3-square` | slot_nut | MISUMI's pre-assembly insertion square nut (HNKK5) for its 5 series, 6 mm slot, M3. | 9 |
| `slot-nut-6-misumi-m4-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF5) for its 5 series, 6 mm slot, M4. | 11 |
| `slot-nut-6-misumi-m4-roll-in` | slot_nut | MISUMI's post-assembly insertion spring nut (HNTP5) for its 5 series, 6 mm slot, M4. | 11 |
| `slot-nut-6-misumi-m4-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT5) for its 5 series, 6 mm slot, M4. | 11 |
| `slot-nut-6-misumi-m4-square` | slot_nut | MISUMI's pre-assembly insertion square nut (HNKK5) for its 5 series, 6 mm slot, M4. | 9 |
| `slot-nut-6-misumi-m5-roll-in` | slot_nut | MISUMI's post-assembly insertion spring nut (HNTP5) for its 5 series, 6 mm slot, M5. | 12 |
| `slot-nut-6-misumi-m5-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT5) for its 5 series, 6 mm slot, M5. | 12 |
| `slot-nut-6-misumi-m5-square` | slot_nut | MISUMI's pre-assembly insertion square nut (HNKK5) for its 5 series, 6 mm slot, M5. | 9 |
| `slot-nut-6-motedis-m4-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its B-type 6 mm slot, M4. | 11 |
| `slot-nut-6-motedis-m5-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its B-type 6 mm slot, M5. | 11 |
| `slot-nut-6-motedis-m5-slide-in` | slot_nut | Motedis' heavy slot nut (Nutenstein schwer) for its B-type 6 mm slot, M5. | 11 |
| `slot-nut-6-motedis-m5-square` | slot_nut | Motedis' threaded plate (Gewindeplatte) for its B-type 6 mm slot, M5. | 9 |
| `slot-nut-6-openbuilds-m5-drop-in` | slot_nut | OpenBuilds' drop-in tee nut for V-Slot, M5: "6 x 10.3 x 4.4mm", carbon steel. | 10 |
| `slot-nut-8-bosch-m4-drop-in` | slot_nut | Bosch Rexroth's T-nut for its 8 mm slot, M4 (3 842 501 751). | 10 |
| `slot-nut-8-bosch-m4-roll-in` | slot_nut | Bosch Rexroth's swivel-in sliding block with spring for its 8 mm slot, M4 (3 842 529 294). | 10 |
| `slot-nut-8-bosch-m4-slide-in` | slot_nut | Bosch Rexroth's sliding block for its 8 mm slot, M4 (3 842 514 928). | 10 |
| `slot-nut-8-bosch-m5-drop-in` | slot_nut | Bosch Rexroth's T-nut for its 8 mm slot, M5 (3 842 501 752). | 10 |
| `slot-nut-8-bosch-m5-roll-in` | slot_nut | Bosch Rexroth's swivel-in sliding block with spring for its 8 mm slot, M5 (3 842 529 295). | 10 |
| `slot-nut-8-bosch-m5-slide-in` | slot_nut | Bosch Rexroth's sliding block for its 8 mm slot, M5 (3 842 514 929). | 10 |
| `slot-nut-8-bosch-m6-drop-in` | slot_nut | Bosch Rexroth's T-nut for its 8 mm slot, M6 (3 842 501 753). | 10 |
| `slot-nut-8-bosch-m6-roll-in` | slot_nut | Bosch Rexroth's swivel-in sliding block with spring for its 8 mm slot, M6 (3 842 529 296). | 10 |
| `slot-nut-8-bosch-m6-slide-in` | slot_nut | Bosch Rexroth's sliding block for its 8 mm slot, M6 (3 842 514 930). | 10 |
| `slot-nut-8-bosch-m6-t-bolt` | slot_nut | Bosch Rexroth's T-bolt M6x20 for its 8 mm slot, M6 (3 842 523 921). | 11 |
| `slot-nut-8-bosch-m8-roll-in` | slot_nut | Bosch Rexroth's swivel-in sliding block with spring for its 8 mm slot, M8 (3 842 529 297). | 10 |
| `slot-nut-8-bosch-m8-slide-in` | slot_nut | Bosch Rexroth's sliding block for its 8 mm slot, M8 (3 842 514 931). | 10 |
| `slot-nut-8-i-motedis-m4-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its I-type 8 mm slot, M4. | 11 |
| `slot-nut-8-i-motedis-m4-roll-in` | slot_nut | Motedis' slot nut with a ball (Nutenstein mit Steg) for its I-type 8 mm slot, M4. | 11 |
| `slot-nut-8-i-motedis-m5-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its I-type 8 mm slot, M5. | 11 |
| `slot-nut-8-i-motedis-m5-roll-in` | slot_nut | Motedis' slot nut with a ball (Nutenstein mit Steg) for its I-type 8 mm slot, M5. | 11 |
| `slot-nut-8-i-motedis-m6-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its I-type 8 mm slot, M6. | 11 |
| `slot-nut-8-i-motedis-m6-roll-in` | slot_nut | Motedis' slot nut with a ball (Nutenstein mit Steg) for its I-type 8 mm slot, M6. | 11 |
| `slot-nut-8-i-motedis-m8-roll-in` | slot_nut | Motedis' slot nut with a ball (Nutenstein mit Steg) for its I-type 8 mm slot, M8. | 11 |
| `slot-nut-8-misumi-m3-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF6) for its 6 series, 8 mm slot, M3. | 11 |
| `slot-nut-8-misumi-m3-roll-in` | slot_nut | MISUMI's post-assembly insertion spring nut (HNTP6) for its 6 series, 8 mm slot, M3. | 11 |
| `slot-nut-8-misumi-m3-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT6) for its 6 series, 8 mm slot, M3. | 11 |
| `slot-nut-8-misumi-m4-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF6) for its 6 series, 8 mm slot, M4. | 11 |
| `slot-nut-8-misumi-m4-roll-in` | slot_nut | MISUMI's post-assembly insertion spring nut (HNTP6) for its 6 series, 8 mm slot, M4. | 11 |
| `slot-nut-8-misumi-m4-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT6) for its 6 series, 8 mm slot, M4. | 11 |
| `slot-nut-8-misumi-m4-square` | slot_nut | MISUMI's pre-assembly insertion square nut (HNKK6) for its 6 series, 8 mm slot, M4. | 9 |
| `slot-nut-8-misumi-m5-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF6) for its 6 series, 8 mm slot, M5. | 11 |
| `slot-nut-8-misumi-m5-roll-in` | slot_nut | MISUMI's post-assembly insertion spring nut (HNTP6) for its 6 series, 8 mm slot, M5. | 11 |
| `slot-nut-8-misumi-m5-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT6) for its 6 series, 8 mm slot, M5. | 11 |
| `slot-nut-8-misumi-m5-square` | slot_nut | MISUMI's pre-assembly insertion square nut (HNKK6) for its 6 series, 8 mm slot, M5. | 9 |
| `slot-nut-8-misumi-m6-drop-in` | slot_nut | MISUMI's post-assembly insertion nut (HNTF6) for its 6 series, 8 mm slot, M6. | 12 |
| `slot-nut-8-misumi-m6-roll-in` | slot_nut | MISUMI's post-assembly insertion spring nut (HNTP6) for its 6 series, 8 mm slot, M6. | 12 |
| `slot-nut-8-misumi-m6-slide-in` | slot_nut | MISUMI's pre-assembly insertion nut (HNTT6) for its 6 series, 8 mm slot, M6. | 12 |
| `slot-nut-8-misumi-m6-square` | slot_nut | MISUMI's pre-assembly insertion square nut (HNKK6) for its 6 series, 8 mm slot, M6. | 9 |
| `slot-nut-8-motedis-m4-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its B-type 8 mm slot, M4. | 11 |
| `slot-nut-8-motedis-m4-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 8 mm slot, M4. | 11 |
| `slot-nut-8-motedis-m5-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its B-type 8 mm slot, M5. | 11 |
| `slot-nut-8-motedis-m5-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 8 mm slot, M5. | 11 |
| `slot-nut-8-motedis-m6-hammer` | slot_nut | Motedis' hammer nut (Hammermutter) for its B-type 8 mm slot, M6. | 11 |
| `slot-nut-8-motedis-m6-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 8 mm slot, M6. | 11 |
| `slot-nut-8-motedis-m8-roll-in` | slot_nut | Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 8 mm slot, M8. | 11 |
| `supply-12v` | supply | 12 V enclosed switching supplies, by current: Mean Well's LRS series. | 7 |
| `supply-24v` | supply | 24 V enclosed switching supplies, by current: Mean Well's LRS series. | 11 |
| `endstop-10t85` | switch | The common lever microswitch endstop marked 10T85, body about 20 x 10 x 6 mm (KW12-3 and its twins: an unbranded part with no maker's drawing). | 12 |
| `m1_6` | thread | M1.6: the ISO metric coarse thread and what hangs off it, for N20 gearboxes and other small parts. | 30 |
| `m10` | thread | M10: the ISO metric coarse thread and what hangs off it, for heavy frames. | 46 |
| `m12` | thread | M12: the ISO metric coarse thread and what hangs off it, for heavy frames. | 39 |
| `m2` | thread | M2: the ISO metric coarse thread and what hangs off it, for small printed parts and circuit boards. | 40 |
| `m2_5` | thread | M2.5: the ISO metric coarse thread and what hangs off it, for circuit boards and single-board computers. | 40 |
| `m3` | thread | M3: the ISO metric coarse thread and what hangs off it, for motor faces and most printed parts. | 46 |
| `m4` | thread | M4: the ISO metric coarse thread and what hangs off it, for brackets and frames. | 46 |
| `m5` | thread | M5: the ISO metric coarse thread and what hangs off it, for frames and aluminium profiles. | 45 |
| `m6` | thread | M6: the ISO metric coarse thread and what hangs off it, for frames and aluminium profiles. | 45 |
| `m8` | thread | M8: the ISO metric coarse thread and what hangs off it, for frames and aluminium profiles. | 46 |
| `pt_k22` | thread | PT K22: a 2.2 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. | 11 |
| `pt_k25` | thread | PT K25: a 2.5 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. | 11 |
| `pt_k30` | thread | PT K30: a 3 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. | 11 |
| `pt_k35` | thread | PT K35: a 3.5 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. | 11 |
| `pt_k40` | thread | PT K40: a 4 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. | 11 |
| `pt_k50` | thread | PT K50: a 5 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. | 11 |
| `unc_1_4_20` | thread | 1/4-20 UNC: a unified inch thread and what hangs off it, for inch T-slot profile and camera mounts. | 41 |
| `unc_10_24` | thread | 10-24 UNC: a unified inch thread and what hangs off it, for general inch hardware. | 39 |
| `unc_3_8_16` | thread | 3/8-16 UNC: a unified inch thread and what hangs off it, for heavy inch frames and tripods. | 36 |
| `unc_4_40` | thread | 4-40 UNC: a unified inch thread and what hangs off it, for small electronics and D-sub jackscrews. | 39 |
| `unc_5_16_18` | thread | 5/16-18 UNC: a unified inch thread and what hangs off it, for inch T-slot profile. | 36 |
| `unc_6_32` | thread | 6-32 UNC: a unified inch thread and what hangs off it, the screw a PC case uses beside M3. | 39 |
| `unc_8_32` | thread | 8-32 UNC: a unified inch thread and what hangs off it, for electrical boxes and small machinery. | 39 |
| `unf_10_32` | thread | 10-32 UNF: a unified inch thread and what hangs off it, for rack rails and inch machinery. | 38 |
| `v-wheel-mini` | wheel | OpenBuilds' Mini V Wheel in Delrin (part 165): a smaller wheel for V-Slot's track, on two MR105 bearings, with the mini eccentric spacer that sets its preload. | 19 |
| `v-wheel-solid` | wheel | OpenBuilds' Solid V Wheel in Delrin (part 45), the wheel that rolls in V-Slot's track: its rim, its bearing seats and the two 625 bearings it runs on, the eccentric spacer that sets its preload and the plain spacer under a fixed wheel. | 19 |
<!-- /sets -->

**How far to trust a value.** `kind` says how far to trust a value. Every rule has one of six, and each is given by this rule:

- **measured**: measured on the real part or a test print, saying how and when. It beats every other kind.
- **spec**: the maker's own document, or a standard body's, and the source names it: a data sheet, catalogue, drawing,
  manual or standard (ISO 262, ASME B18.3), with the page or table where it helps. A faithful copy of that document
  is still spec if the source names the document it copies ("ISO 261, as tabulated at ...", "Bambu Lab ASA technical
  data sheet V2.0, as hosted by a reseller").
- **community**: a widely used figure from anyone else: a shop's listing, a wiki, a forum, KiCad's library, KeyV2, a
  layout convention, someone's notes. A maker's figure passed on by a third party is community unless the maker's own
  document is cited.
- **default**: a setting that works, such as a slicer's.
- **derived**: worked out from other figures, or read off someone else's model, and its rule or source says which.
  One worked out (a Poisson's ratio from a sheet's two moduli, a printed slot from the nuts it takes and the printer's
  rules) is as good as the figures it comes from. One read off a model with `cad measure` wants checking against the
  real thing: see its `licence`.
- **estimate**: nobody has published it: measure it and correct it.

`test/kinds.test.mjs` holds every spec rule to this: its source must name a document, and a listing, a convention, or
a page on a shop, wiki or forum that names no maker's or standard's document fails it.

**The sets as plain values.** Use the sets with `@rulecad/variables` (`uses: ['x1c']`, then `x1c.line * 3` in any
expression), or read the JSON from anywhere. A cad design is handed the sets it names as `v` (`v.x1c.line`); anywhere
else, four lines give the same plain values, every expression in the sets worked out and their units checked:

```js
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import bearing608 from '@rulecad/rules/bearing-608.json' with { type: 'json' };
const v = resolve({ uses: ['x1c', 'bearing-608'] }, { sets: { x1c, 'bearing-608': bearing608 } }).values;

console.log(v.x1c.line, v['bearing-608'].outer_diameter); // the printer's line width and the bearing's outside, mm
```

```text
0.42 22
```

Name each set in `uses` as its file is named (`bearing-608` for `bearing-608.json`), and hand it in under that name.

**Each set as a module too.** Beside every set's `.json` is a `.mjs` module with the same figures as its default
export (`import x1c from '@rulecad/rules/x1c.mjs'`), made from the `.json` by the repository's
`scripts/rule-modules.mjs`. A module loads everywhere: in Node, in a bundler, through an import map and from the CDNs,
esm.sh and jsDelivr, which cannot hand on a `.json` file imported as JSON. The kit's own libraries import this form.
[Use it in a browser](https://jonibach.github.io/rulecad/docs/browser/) says how to load the kit in a page.

**Printers.** Four printers ship, each with the stock 0.4 mm nozzle: `x1c` (Bambu Lab X1 Carbon), `p1s` (Bambu Lab
P1S), `mk4` (Original Prusa MK4 and MK4S) and `ender3-v3` (Creality Ender-3 V3). Only the X1C's set holds figures
measured on a real print. In the other three only the published figures are `spec` (the build volume, and the nozzle
where the maker's page gives it, each with the page it was read on); every other figure is an `estimate`, most of them
the X1C's, until you measure it on your printer. A design names whichever printer its project prints on as `printer`
(`uses: ['printer']`, then `printer.line * 3`), and `cad` reads the project's. A set's `bed` is one number: the
shortest side of the build volume, so a part that fits a square that size fits the bed. For another printer,
`cad rules draft printer <name>` writes one to edit; the guide `docs/guides/your-printer.md` in the repository takes
you through it.

**Shared names.** A set that describes a part (`"part": "motor"`, or bearing, switch, encoder, driver, board, supply, leadscrew, nut, rod, linear_bearing, coupler, belt, pulley, idler, thread, profile, slot, slot_nut) uses the names in [`vocabulary.json`](vocabulary.json):
`body_*`, `boss_*`, `shaft_*`, `mount_*`, `cable_*` and the rest, each in its unit, so one piece of code can read any of
them. An older set keeps its own names and says which is which (`"interface": { "body_length": "length" }`). `cad rules
check` holds every set to all this. `cad rules draw nema17` draws what a set says the part mounts by, for comparing with
its datasheet by eye:

![The NEMA 17 rule set as a drawing](drawings/nema17.svg)

Bearings, linear bearings, nuts, couplers, pulleys and idlers draw as an end view and a section (bore, outer diameter, width or length, any flange and hole circle), a lead screw from the side with pitch against lead, a belt as a short length with its pitch, and driver modules as the board with its two header rows at their spacing, so a bought part can be held against its datasheet the same way.

**Units.** The kit's sets write each unit one way, as `vocabulary.json` lists it under `units`: `deg` for an angle,
`degC` for a temperature, `MPa` for a stress. A Poisson's ratio, which is a plain number, keeps the key and leaves it
empty in every set: `"unit": ""`. So code that compares units as text has one spelling to look for. A data sheet's own
`°` and `°C` are in the list as well, since `cad rules draft` writes a figure as its sheet spells it and a set of your
own may keep that, and so are `%`, `mm/s` and `kJ/m²`, which a plastic's sheet gives; the vocabulary's `spellings` says
which unit each of the two stands for (`"°C": "degC"`). `test/units.test.mjs` fails on a kit set that writes one of
them, on a unit the list lacks, and on a Poisson's ratio without its empty unit.

**Threads.** Each thread size is one set with `"part": "thread"`, holding everything that hangs off that thread under
the same names whatever the size, so `m3.clearance`, `m8.clearance` and `unc_1_4_20.clearance` mean the same thing.

| Names | What | From |
|---|---|---|
| `thread_form`, `thread`, `major_diameter`, `pitch`, `pitch_fine`, `tap_drill` | The thread: `metric`, `unified` or `plastic`, as it is written (`M3`, `6-32 UNC`), its diameter and pitch, and the drill for tapping it | ISO 261, ISO 262, ISO 2306; ASME B1.1 |
| `clearance_close`, `clearance`, `clearance_loose` | Clearance holes. `clearance` is the normal fit | ISO 273; ASME B18.2.8 |
| `head`, `head_height`, `head_key` | The socket head cap screw | ISO 4762; ASME B18.3 |
| `button_head`, `button_head_height`, `button_key` | The button head socket screw | ISO 7380-1; ASME B18.3 |
| `countersunk_head`, `countersunk_head_height`, `countersunk_angle`, `countersunk_key` | The countersunk socket screw: 90° metric, 82° inch | ISO 10642; ASME B18.3 |
| `hex_head_flats`, `hex_head_height` | The hexagon head screw | ISO 4017; ASME B18.2.1 |
| `nut_flats`, `nut_height`, `square_nut_flats`, `square_nut_height`, `lock_nut_flats`, `lock_nut_height` | Hexagon, thin square and nylon-insert lock nuts | ISO 4032, DIN 562, DIN 985; ASME B18.2.2, B18.6.3 |
| `washer_bore`, `washer_diameter`, `washer_thickness` | The plain washer | ISO 7089; ASME B18.21.1 |
| `set_screw_key`, `set_screw_point` | The socket set screw | ISO 4026; ASME B18.3 |
| `lengths` | The lengths a socket head cap screw is sold in: a list | ISO 4762; a named catalogue for inch |
| `property_class`, `proof_stress`, `stainless_class`, `stainless_proof_stress` | Strength: steel, then stainless as a second figure | ISO 898-1, ISO 3506-1; ASTM A574 |
| `insert_diameter`, `insert_length`, `insert_hole`, `insert_depth`, `insert_wall` (`insert_taper` where a maker asks for one) | A heat-set insert and the straight hole it melts into, `community`. Shorter inserts of the same thread are `variants` | CNC Kitchen's dimensions and design guidelines sheet |
| `pilot`, `pilot_depth`, `pilot_boss` | A starting hole, as drawn, for the screw to form its own thread in printed plastic: `community` for M2 to M4, and an `estimate` for the sizes with no published figure. A printer's measured figure comes first: `x1c.pilot_m3` | Bambu Lab's guide to screw holes; PSM's sheet for thread-forming screws |

A size carries only what its standard makes in that size: there is no M2 button head in ISO 7380-1, so `m2` has no
`button_head`. The names designs have read since the first release keep their values: `clearance` is the ISO 273
normal hole, `head` and `head_height` the ISO 4762 head, `nut_flats` and `nut_height` the ISO 4032 nut, `insert_hole`
and `insert_length` the insert. Each is the vocabulary's own name for its figure, so nothing is renamed. Three are also
read under the vocabulary's shared names for the screw a part mounts by, which a motor's mount reads: each thread set
lists them as aliases in `"interface"` (`screw_clearance` is `clearance`, `screw_head` is `head`, `screw_head_height`
is `head_height`), and `cad rules check` says so as a note, never a failure. A workspace keeps its own copy of a set
it has used (`rules/m3.json`), and the copy is read as it is after an upgrade: `cad rules check m3` lists what the
kit's set has that the copy lacks and the figures it has corrected since, and `cad rules update m3` takes them while
keeping the copy's measured figures and its own rules. Where an older
DIN and the current ISO disagree (a 16 mm M10 nut where DIN 934 made it 17), the set holds the ISO figure and its rule
says so: measure the nuts you have before cutting a pocket for them.

`lengths` is a list: `"value": [5, 6, 8, 10, 12, 16, 20, 25, 30]`. A design reads it as an array (`v.m3.lengths`), and
an expression takes `min(m3.lengths)` or `max(m3.lengths)`.

`cad rules check` holds a thread to its vocabulary and to sense: a head wider than its loosest clearance hole, a tap
drill close to the major diameter less the pitch, holes in the order close, normal, loose, and lengths ascending.
Every set, of a part or not, is held to sense as well (`vocabulary.json`'s `checks` and `ranges`): a bearing's, an
idler's or a pulley's bore inside its outside, a motor's square pattern of holes inside its face and a servo's pair of
holes inside its tabs, a driver's pin rows inside its board, a density in g/cm³ between 0.01 and 23 (1260 is a figure
in kg/m³, a thousand times out), a Poisson ratio from 0 to 0.5, a modulus in MPa and a printer's layer under a
millimetre. Its units are among the vocabulary's, every source says something, and every `checked` date, a variant's
too, is a day of the calendar no later than today.
`cad rules draw m3` draws the screw in each head form the size is made in, its nuts and washer, and its holes:

![The M3 rule set as a drawing](drawings/m3.svg)

A screw made for plastic (`pt_k30`: the PT type, 3 mm) is a thread set too, with `"thread_form": "plastic"`, its pan
head (`pan_head`, `pan_head_height`, `pan_head_drive`, and a `torx` variant), its `root_diameter`, and its maker's
pilot, depth and boss for ABS. It has no tap drill and no nut. `engagement` holds how much thread a screw needs in
steel, aluminium and plastic, in screw diameters: `m3.major_diameter * engagement.plastic`.

An inch set holds millimetres like every other set, and each rule's text gives the inch figure it came from, so
`unc_6_32.head` is 5.74 and its rule reads "at most: 0.226 in". `cad rules draw unc_6_32` draws the screw a PC case
uses:

![The 6-32 UNC rule set as a drawing](drawings/unc_6_32.svg)

**Profiles, slots and slot nuts.** A beam's section is a set with `"part": "profile"`, whatever it is: slotted
extrusion, tube, angle, channel, bar, a section printed in plastic or an outline of your own. One maker's profile is
one set, because two makers' "2020" differ in their slots, and a file's name says which it is:

| File | What |
|---|---|
| `profile-<size>-<maker>[-<the maker's series or type>]` | A profile: `profile-2020-misumi-hfs5`, `profile-4040-bosch-l`, `profile-2020-generic`, `profile-1515-8020` (an inch size as its maker writes it, held in mm), `profile-4080-openbuilds-cbeam`. Makers so far: `misumi`, `bosch`, `item`, `motedis`, `openbuilds`, `makerbeam`, `openbeam`, `8020`, and `generic` for unbranded stock. The size is cells of the series, across then up, as it is sold (`2040`), so files sort by size and then by maker |
| `profile-<family>` and `profile-<family>-<al or steel>-<size>` | A plain section's family (`profile-tube`, `profile-angle`, `profile-round-bar`) and a ready size of it (`profile-tube-al-25x25x2`, `profile-round-bar-steel-10`): width, height and wall as the family has them. `profile-custom` is any closed outline, with its outline in `outlines/<the set's name>.json` |
| `slot-<opening>[-<maker>][-<variant>]` | A slot family: `slot-6-bosch`, `slot-10-misumi-45`. With no maker it is the generic one for unbranded stock (`slot-6`, `slot-8`, and `slot-8-i` for the 40 mm series' I-type slot) |
| | A slot's own names: `opening`, `lip_thickness`, `lip_angle`, `cavity_width`, `cavity_depth`, `floor_width` with `flank_angle` (both left out for straight walls), `track_width` with `track_angle` (a V-slot's mouth), `groove_width` with `groove_depth` (a groove down the floor), `nut_family` |
| `slot-nut-<opening>[-<maker>][-<variant>]-<thread>-<kind>` | A slot nut for that maker's slot: `slot-nut-6-misumi-m5-slide-in`, `slot-nut-8-i-motedis-m5-roll-in`, `slot-nut-6-openbuilds-m5-drop-in`. Its `slot` names the slot family it is made for |
| `al<alloy>-<temper>` | The material a profile names: `al6063-t5` |

A profile is read at three levels, and only the first is needed to draw it:

| Level | Names | What |
|---|---|---|
| Interface | `family`, `series`, `cells_across`, `cells_up`, `cells_absent`, `width`, `height`, `corner_radius`, `wall` | What sort of section (`t-slot`, `v-slot`, `tube`, `round-tube`, `angle`, `channel`, `bar`, `round-bar`, `custom`, `printed`), its base size, how many cells and any that are not there (a C-beam is 4 by 2 with `"2,2; 3,2"` absent), its envelope, a tube's wall |
| | `slot`, `slot_top`, `slot_bottom`, `slot_front`, `slot_back` | The slot family in every face by its set's name (or `closed`), then any face that differs: a family, `closed`, or one of either per slot (`slot-6-bosch, closed`) |
| | `bore_diameter`, `bore_thread`, `bore_at`, `corner_bore_diameter`, `corner_bore_thread`, `corner_bore_inset` | The bore in the middle of each cell and the thread it taps to (`M5`), holes in the corners, and bores anywhere else as `x,y; x,y` |
| | `chamber_width`, `chamber_length`, `chamber_depth`, `corner_hollow_width`, `corner_hollow_wall` | The closed hollow between two cells, and square hollows in the corners of a lighter section |
| Section | `area`, `inertia_x`, `inertia_y`, `section_modulus_x`, `section_modulus_y`, `torsion_constant`, `mass_per_metre`, `alloy`, `material` | What the sheet says the section is worth, in mm², mm⁴, mm³ and kg/m (a sheet's cm figures are converted, and the rule gives them as printed), its alloy as written and the material set to analyse it with |
| Supply | `lengths`, `cut_length_min`, `cut_length_max`, `cut_tolerance`, `straightness_per_metre`, `twist_per_metre` | The bars it is sold as, what a maker cuts it to, and how true it is |
| Outline | `rules/outlines/<set name>.json` | The measured section as closed loops, where the interface dimensions do not describe it |

A slot family (`"part": "slot"`) is described once and named by every profile that has it: `opening` between the lips,
`lip_thickness`, `cavity_width` under the lips, `cavity_depth` to the floor, then how it closes in (`floor_width`,
`flank_angle`, and `lip_angle` where the lip's underside slopes), a V-slot's mouth (`track_width`, `track_angle`) and
the `nut_family` whose nuts it takes. A slot nut (`"part": "slot_nut"`) names its `slot`, its `thread`, its
`nut_kind` (`slide-in`, `drop-in`, `roll-in`, `hammer`, `t-bolt`, `square`, `hex`), its `length`, `width` and `height`,
and its `nut_entry` (`anywhere`, or `end` for one that needs an open end). `height` is the body under the lips; the
step that stands up into the opening is `tongue_width` by `tongue_height`. `hold` is the pull straight out of the slot it
takes (newtons): the maker's figure where it gives one (Rexroth's Fmax), otherwise an estimate that says what it rests
on, until such nuts are tested. A maker's `tightening_torque` (N m), a T-bolt's `bolt_length` and the `material` complete
it. A nut is drawn and weighed by `@rulecad/frames` (`slotNutModel`, `nutFor`).

**Cells.** A larger section is cells of its series: a 40 x 20 has `cells_across` 2 and `cells_up` 1, and is described
lying flat, so `inertia_x` is its smaller second moment. Each sold profile is its own set, standing alone with the
section figures of its own sheet, so a 2040 does not point at a 2020: the cells tell the drawing where the slots,
bores and hollows go (a slot per cell on each face, a bore in each cell's middle, a hollow where two cells meet), and
the sheet's figures stay the ones that count. Two rules and not a list, because a rule holds one value or an
ascending list. A model made from the set by `@rulecad/frames` has `cells: [2, 1]`.

**Faces.** A section is drawn in x (across) and y (up) with the middle of its envelope at the origin: `top` is +y,
`bottom` -y, `front` -x and `back` +x, and slots along a face count from 1 along +x or +y. `"slot_bottom": "closed"`
closes one face; `"slot_top": "slot-6, closed"` gives a two-cell face one slot; naming another family on one face
mixes two in one section.

**An outline file** holds a section measured from a model or a bar, for a shape the dimensions do not describe. It
sits beside the rule set as `rules/outlines/<set name>.json`, is held to `outline.schema.json`, and is used by the
drawing and the check in place of the drawn outline:

```json
{ "name": "profile-2020-mine", "source": "bar from my shelf, traced from a scan at 1200 dpi", "licence": "my own measurement", "checked": "2026-11-15",
  "loops": [[[-10, -10], [10, -10], [10, 10], [-10, 10]], [[-2.1, -2.1], [2.1, -2.1], [2.1, 2.1], [-2.1, 2.1]]] }
```

Loops are closed, in mm, either way round: a loop inside another is a hole. The kit publishes no maker's outline: it
draws its own from the dimensions, and a maker's model is measured in your own workspace.

`cad rules draft profile my-2020` (or `slot`, `slot_nut`) writes a set with every one of these fields, each a
starting value marked `estimate`, to fill in from the maker's sheet. `cad rules check` then holds it to the names and
to sense: slots that fit inside the section and clear each other, a bore that clears the slots and suits the thread
it taps to, and the sheet's area, second moments, torsion constant and mass against what the drawn outline comes to
(a warning beyond 5%, 10% for a second moment, 15% for torsion: the drawn outline leaves out fillets, notches and
grooves, and several sets say in their `_doc` what theirs leaves out). `cad rules draw profile-2020-misumi-hfs5`
draws the section with its slot and bore dimensions and that comparison, to hold against the sheet:

![MISUMI's HFS5-2020 rule set as a drawing](drawings/profile-2020-misumi-hfs5.svg)

A dimension the maker prints is `spec` with its page. One scaled off the maker's drawing (the width of a slot's
floor) is an `estimate` and says so; one borrowed from the section a profile is made to match is `community`. Besides
the 20 to 45 mm metric beams of Bosch Rexroth, MISUMI, Motedis and unbranded makers, there are item's (its 5 mm slot
too), OpenBuilds' V-slot rails, the small 10 and 15 mm beams of MakerBeam and OpenBeam, 80/20's inch series, beams
printed on the kit's printers, and plain sections (tube, round tube, bar, round bar, angle, channel) in aluminium and
steel: `npx cad rules list --part profile` lists them.

`cad rules draft mymotor --from datasheet.pdf` pulls the figures out of a datasheet's text for you to name and check. It
marks every one `estimate`, and many datasheets are pictures it can't read at all: a person reads the datasheet, the
check and the drawing are how they catch a slip.

**Corrections are the most useful contribution.** If you measured something, use the "Correct a rule" issue form on
GitHub, or open a pull request with the value,
`"kind": "measured"`, how you measured it, and the date.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
