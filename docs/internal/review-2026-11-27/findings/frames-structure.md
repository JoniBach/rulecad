# frames-structure review (rulecad @ e71ed25)

Status: finished. Files read in full: profile, section, catalogue, beam, ops, cutlist, cutsheet, join, fitting, slotnut, bought, square; skimmed: generate, ends, frames.mjs, test.mjs (selected tests).

## Findings

(Working notes; findings numbered as found, severity re-ranked at the end.)

### F1 (high, reproduced) Operations on a beam: a pocket, a deep drill or overlapping holes pass with no finding
scratch/frames-structure/ops.mjs. On profile-2020-misumi-hfs5, length 300:
- `{ op: 'pocket', at: 'top@150', size: [40, 50], depth: 100 }`: a 50 mm wide, 100 mm deep pocket in a 20 x 20 section: accepted, no finding.
- `{ op: 'pocket', ..., size: [40, 60], depth: 1 }`: wider than the face: no finding.
- `{ op: 'drill', at: 'top@150', diameter: 5, depth: 100 }`: sheet line "through one wall (100 mm)": no finding.
- two Ø5 drills at top@150 and top@152 (overlapping): no finding.
ops.mjs:203-213 checks a pocket only against the ends (nearEnd); depth and across-size are never compared with the section; hole depth (ops.mjs:162) is never compared with the walls; holes are never checked against each other.
Fix: compare a pocket's across size with the face width and its depth with the wall spans already computed (op.walls); refuse or fail a depth past the section; check op-to-op overlap along the beam.

### F2 (high, reproduced) A hole near a mitred end is checked against the square end, so a hole in the air passes
`{ ops: [{ op: 'mitre', at: 'a', angle: 45, about: 'top' }, { op: 'drill', at: 'top@8', diameter: 5 }] }` on 2020: the mitre's cut line on the top face's centre is at z = 10 mm (wide/2 x tan 45), so a hole at z = 8 is off the metal. Result: no finding. nearEnd (ops.mjs:287-293) measures from z = 0 / L whatever the end's cut.
Fix: in nearEnd, take the end's z at the hole's position across the section from the mitre (the same za() as wedge()).

### F3 (high, reproduced) A printed bracket's head-bearing check ignores the screw's clamp force, so it passes a joint that the nut's own tightening torque crushes
fitting.mjs:378-384: `bearing = F / (pi/4 (dk^2 - hd^2))` with F the design load (100 N), so `bracketModel('2020-misumi-hfs5')` reports "a M5 cap head bears on the plastic at 3.11 MPa under 100 N, 12.52 times under its 39 MPa" (pass). But the slot nut it picks, slot-nut-6-misumi-m5-slide-in, carries `tightening_torque` 6.8 N m (spec, MISUMI p. 2-559). `@rulecad/fixings` seating('M5', { head: 'cap', material: 'pla', torque: 6.8 }) gives 6800 N and 211.7 MPa: fail; even 2 N m gives 62 MPa (warn). The bracket states no torque anywhere in its findings.
Fix: call fixings' seating() for each screw with a torque the fitting names (the largest that keeps the head under the plastic's strength) and say it in a finding ("do up to 1 N m"); fail when the nut's own spec torque is used.

### F4 (medium, reproduced) The fittings' finite elements read stress 10-15% low, so the "2x margin" pass is really about 1.75x
fittingFE on a plain cantilever (scratch/frames-structure/fe.mjs; inside everything, held at x = 0, tip load), 3 cubes across as FITTING_DEFAULTS.cells gives, compared with sigma = 6 F (L - t) / (w t^2) and Timoshenko deflection:
- L30 t3 w10: stress 16.16 vs 18.00 (-10%), deflection -10%
- L30 t4.5 w10: stress 6.45 vs 7.56 (-15%), deflection -15%
- L20 t2 w10: -12% both.
The finding text says cells this coarse read the part "10 to 20% stiffer", but the margin (fitting.mjs:337, 374) is S / stress with no allowance, so a part sized to exactly 2.0 is really ~1.75. Linear hexahedra in bending (shear locking) are the cause; the 1.5 surface lift is right for the stress gradient but not for locking.
Fix: divide the FE stress by a calibrated factor (0.87 from this test, or derived per run from the across count), or size to want / 0.85; keep the cantilever as a regression test against the closed form.

### F5 (medium, reproduced) A large design load crashes a bracket or plate with a misleading internal message
`bracketModel('2020-misumi-hfs5', { load: 5000 })` throws "fittingFE: the grid of 14.67 mm cubes found nothing loaded: the fitting is too small for it"; `plateModel('2020-misumi-hfs5', { load: 3000 })` the same at 11.33 mm cubes. The part was thickened until the 12 000-cell budget made cubes bigger than the screw's head circle (fitting.mjs:186, 203); the fitting is not "too small", the load is too big for a printed fitting on this profile.
Fix: stop sizeBy at a thickness cap (say the cell of the face) and return a fail finding "no printed bracket for this profile carries 5000 N with 2x margin; use a bought bracket or a larger profile".

### F6 (high, reproduced) Join stiffness scales by the profile's longer side cubed, so a 2080 blind join is taken as 64 times a 2020's and stiffer than the beam itself
join.mjs:140: `w = max(width, height); scale = (w / 20) ** 3`, applied to ry, rz and twist alike. scratch run (joinStiffness('blind', beamModel(p, { length: 300 }))):
- 2020-misumi-hfs5: 1.5e6 N mm/rad (0.36 of a 500 mm beam's 4EI/L)
- 2040-misumi-hfs5: x8, 1.2e7 (1.58 x 4EI/L)
- 2080-misumi-hfs5: x64, 9.6e7 (6.7 x 4EI/L): effectively rigid
- 4040-item-8 (M8 screw, four slots): x8, 1.2e7 (0.15 x 4EI/L)
A 2080 blind join still has one M5 screw in one bore; about the 20 mm direction it is no stiffer than a 2020's. All figures are labelled estimates, but this rule makes a frame of 20x40/20x80 look far stiffer in the solver than a frame of 40x40 with M8 joints. Fix: scale by the cell (pitch) or the screw's thread, not the envelope; scale ry and rz by the side across each axis; or apply no scale until the rig measures one.

### F7 (medium, reproduced) Where the sheet gives no torsion constant or section modulus, the drawn outline's is used, mixed with the sheet's other figures, although the outline is known to be off for that family
beamFigures (profile.mjs:410-418) takes each figure from the sheet where present, else the outline. profileFindings over the 75 catalogue profiles (scratch/frames-structure/allf.mjs) warns on 21 of them (56 warnings): e.g. profile-2020-bosch outline torsion +29.6% over Bosch's sheet, profile-4080-bosch-l +31.5%, profile-3060-bosch +24%. profile-2020-generic has no sheet torsion and the same kind of outline, so beamFigures gives J = 1038 mm^4 (derived) - Bosch's real 2020 is about 800. For 8020 profiles the section modulus comes from the outline beside the sheet's I: 1515-8020 Wx 6027 vs I_sheet/c 5554 (+8.5%), 1010-8020 +8.1% (scratch wmix.mjs), so a stress from Wy is 8% low and inconsistent with the same profile's Iy.
Fix: where the sheet gives I but not W, derive W = I / c from the sheet's I; where the outline's area misses the sheet by more than DEFAULTS.section, scale or flag derived J (say so in the figure's kind, e.g. 'estimate' not 'derived') and surface the profile.section warning in beamFigures/profileChoices.

### F8 (medium, reproduced) The torsion raster over-sizes thin sections, so J of a bar, angle or channel is 2-9% high and not monotone in cells
section.mjs:65-66: `nx = ceil((xb - xa) / h)` and the grid is centred, so for most sizes every cell centre in a thin wall falls inside and the effective wall is ceil(t/h)*h thick. J goes as t^3. scratch tor.mjs against Timoshenko's series / Roark:
- 25 x 5 bar: +2.1% (10k cells), +2.0% (40k, default), +0.26% (160k)
- 40 x 2 strip: +9.3% (10k), +2.0% (40k), +1.9% (160k)
- 10 x 1: +4.0%, +3.7%, +1.2%
- 20 x 20 square: -0.2% (fine); round bar d10: -0.2%.
The test (test.mjs:63) checks a 20 x 10 rectangle at 2% and so does not see it. Fix: choose h so the box is a whole number of cells (h = (xb-xa)/round((xb-xa)/h0) in x and its own in y), or weight boundary cells by their covered fraction; add a thin-strip case to the test.

### F9 (medium, reproduced) The cut list groups by profile name only: steel and aluminium beams share a bar, and a printed beam is "bought" as 6 m of stock
cutlist.mjs:154-158 packs every beam whose `profile.name` matches. beamModel's `material` option keeps the profile's name, so
`cutList([{ id: 'al', beam: beamModel('tube-al-20x20x2', { length: 300 }) }, { id: 'st', beam: beamModel('tube-al-20x20x2', { length: 300, material: 's275' }) }])`
prints "bar 1, 6000 mm: trim 10, A 300 (al), B 300 (st)": one bar of two metals. And `cutList([{ id: 'p1', beam: beamModel('2020-printed', { length: 240, printed: true }) }])` says "buy 1 x 6000 mm ... cut square" for a part that is printed (beam.bought is false). cad filters printed beams itself (cad/lib/beams.mjs:141), so the library user, not the cad user, meets this.
Fix: group stock by profile and material; refuse or list separately beams with bought false ("printed: not on the cut list").

### F10 (medium, read + reproduced) Duplicated helpers and very dense lines make the package hard to change safely
`shown`, `isNum`, `mm` are redefined in 19-21 source files; `printerOf`, `materialOf` (fitting.mjs:59-73 and slotnut.mjs:201-212, which differ: one needs a modulus, one does not), `classOf` (ops.mjs:55, join.mjs:92) and `across` twice each. 78 lines in profile/ops/fitting/slotnut/join/beam exceed 300 characters (e.g. profile.mjs:274-275 builds chambers in one line each). The frames.mjs header is a single 21-line sentence. Fix: a small internal `util.mjs` (shown, num checks, printer and material lookup, metal class); break the one-line algorithms into named steps where they carry engineering (chambers, mitre wedge, outline walk).

### F11 (medium, read) Tests assert several engineering numbers against the code's own formula, and have no negative cases for the checks that miss (F1, F2)
- test.mjs:890 "the margin is the strength over the peak stress" and :892 "the bending stiffness is F s^2 over the movement" check the arithmetic on the FE result, never the FE result against a closed form (F4 shows it is 10-15% low).
- test.mjs:63 tests torsion on a 20 x 10 rectangle at 2%, which hides the thin-wall over-size (F8).
- The beam.op test (test.mjs:530-556) has no oversize pocket, no hole deeper than the section, no overlapping holes, no hole near a mitred end: each passes today with no finding.
- Join stiffness and scale (join.mjs:37-61, 85-88) are pinned in tests by value with no derivation (they are guesses, honestly labelled).
Fix: one cantilever FE case against sigma = 6FL/bt^2 within 5%; a 40 x 2 strip for torsion; the four negative op cases.

### F12 (low, reproduced) First-fit decreasing buys one bar more than needed in about 4% of random cut lists
scratch pack.mjs: 3000 random lists of 6-12 pieces (200-3000 mm) into 6000 mm bars, kerf 3, trim 10, against an exact branch-and-bound: FFD used one more bar in 121 cases (e.g. [2236,2288,1100,2499,607,2261,864,342,793,2262,803,1768]: 4 bars, 3 suffice). The header (cutlist.mjs:7) says so honestly. Speed is fine (2000 pieces in 55 ms). Fix: for up to ~20 pieces per profile, run the exact search (it is milliseconds) and keep FFD above that; or add a best-fit-decreasing pass and keep the better plan.

### F13 (low, reproduced) A piece that exactly fills a bar after the trim is refused, because the last kerf is charged at the bar's far end
packBars([{ length: 5990 }], [6000]) leaves it unpacked: needs 5990 + 3 kerf > 5990 room. The far end of a bar is a mill end; no cut is made there. Fix: charge the kerf only where a piece is followed by more bar (offcut > 0), or document the choice in CUT_DEFAULTS.kerf.

### F14 (low, reproduced) Small inconsistencies at the generators and in messages
- shelf({ ..., shelves: 0 }) is accepted (generate.mjs:87 uses `o.shelves ?? 1` and the check allows 0) while shelves: 2.5 is refused with "1 to 20".
- box({ inside: [300,300,300], profile: 'tube-al-20x20x2', join: 'bracket' }) is accepted; every bracket join then fails per join (a closed face), and bracketModel on that profile throws. The generator refuses blind on a tube by name and could refuse bracket the same way.
- NaN is reported as null: beamModel(p, { length: NaN }) says "(got null)" (the shared `shown` uses JSON.stringify); a 0.001 mm beam is named "x 0".
- Findings use level 'info' widely (profileFindings is typed 'fail' | 'warn' | 'info', no 'pass'), while the project's stated shape is pass | warn | fail.

### F15 (low, read) The fittings' FE cache has no bound and a hand-kept version
fitting.mjs:170 MEMO is a module-level Map keyed by long JSON strings, never cleared: fine for a CLI run, a leak in a long-lived web IDE. The key carries a hand-written version ('bracket', 1 at :335; 'plate', 1 at :488); cad keeps results on disk (.cache/fitting), so any fix to fittingFE (F4) silently keeps old stresses unless the number is bumped. Fix: an LRU bound; derive the version from the package version or a FE_VERSION constant.

## Assessment

The structural core of @rulecad/frames is careful, honest work. The section mathematics is right: the polygon (Green's theorem) area, centroid and second moments reproduce every closed form tried (20x20x2 tube A = 144, I = 7872; 25x5 bar Ix 260.4, Iy 6510.4; 25x25x3 angle Ix 8203.6 by the parallel-axis sum; round tube 25x2 I = 9628) and MISUMI's HFS5-2020 sheet (183 mm^2 / 7420 mm^4) within 0.3%. The Prandtl torsion solver is a real finite-difference solve with hole constants; it matches pi d^4/32, the square (0.1406 a^4) and converges, but over-sizes thin walls (F8). Data are clean: all 183 profile, slot and slot-nut sets carry kind, source and date, names match files, and the catalogue holds every one. Every README example run (16 blocks: profile, plain sections, custom outline, beam, ops, cut list, sheet, join, profile choices, squareness, nutFor, box) printed what the README says. Bad input is refused by name with a nearest-name guess, almost everywhere.

What holds it back is that the checks are narrower than the words around them: operations are "checked" but a pocket wider and deeper than the section passes (F1), a hole beyond a mitre passes (F2); the printed bracket passes a head-bearing check that the screw's own torque fails five times over (F3); its FE reads stress 10-15% low against the 2x margin (F4); and joint stiffness grows with the cube of the longer side (F6). The cut list is a good, fast FFD with kerf and trim, but mixes materials and takes printed beams (F9). Code density and copied helpers (F10) will slow the next contributor.

## Strengths
- Section properties by polygon formulas exact to closed forms and the MISUMI sheet (scratch sec.mjs).
- Every figure says where it comes from: sheet figures vs outline figures carry from: 'sheet' | 'outline' and kind; profileFindings lists 21 catalogue profiles whose drawn outline disagrees with the sheet rather than hiding it.
- Rule data hygiene: 183 sets, every rule with kind/source/checked, catalogue complete (75/32/76).
- Refusals by name with suggestions: '2020-misumi-hf5' -> "did you mean 2020-misumi-hfs5?"; ops refuse unknown keys, wrong addresses, past-the-end distances, impossible mitres with the numbers.
- README examples all reproduce as written.
- Cut list: kerf and trim at every cut, least-metal plan over the sold lengths, tolerance warnings between near lengths, a to-scale SVG cut-and-drill sheet; 2000 pieces in 55 ms.
- Slot nut fit (nutFit) and the carrier's shear sums are simple, explicit and right (hexagon perimeter 2 sqrt3 flats, tau = S / sqrt3).
- Estimates are labelled as estimates throughout (join stiffness, play, hold), with the joint rig named as the way to replace them.

## References used
- Closed forms: rectangle/tube/round second moments; parallel-axis theorem for the angle.
- Torsion: pi d^4/32; Timoshenko & Goodier series for a rectangle (and Roark's approximation); Bredt and EN 10219-2 Annex formula for a square hollow section (solver converges to 12336 vs EN's 11856, +4%: EN is a thin-wall approximation, not counted as a finding).
- MISUMI HFS5-2020 sheet values as held in the rule set (183 mm^2, 7420 mm^4, 0.5 kg/m).
- Cantilever: sigma = 6 F L / (b t^2), deflection F L^3 / 3EI plus Timoshenko shear term.
- Percent thread: Machinery's Handbook metric form, 76.98 (D - drill)/P, = (D - d)/(1.299 P) as profile.mjs uses.
- Bolt clamp: T = K d F (K 0.2) via @rulecad/fixings preload/seating.
- Squareness: d(diagonal)/d(side) = side/d, reproduced README numbers.
- Bin packing: exact branch-and-bound written for the comparison.

## Coverage
Read fully: profile.mjs, section.mjs, catalogue.mjs, beam.mjs, ops.mjs, cutlist.mjs, cutsheet.mjs, join.mjs, fitting.mjs, slotnut.mjs, bought.mjs, square.mjs.
Skimmed: generate.mjs (head and refusals, exercised), ends.mjs (exports and loads only), frames.mjs, README.md (examples and outline), test.mjs (test list; section, ops, cut list, bracket tests read).
Not covered: ends.mjs logic in depth (feet, castor plate: their head bearing likely has F3's gap too, suspected); generate.mjs internals (ring heights, joins arrangement); cutsheet SVG rendered visually; the bought-fitting rule sets' figures against maker sheets; slot dimensions against makers' drawings.
Experiments: about 20 scripts in scratch/frames-structure/ (sec, tor, allf, ops, pack, fe, br, readme, wmix, gen, prof and one-liners).

REPORT COMPLETE
