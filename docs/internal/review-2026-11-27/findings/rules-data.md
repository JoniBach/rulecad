# Review unit rules-data: the rule sets as data

Progress: finished. Files read in full: packages/rules/README.md, test.mjs, LICENSE, package.json, packages/cad/lib/rules.mjs, packages/cad/schemas/rules.schema.json; all 303 rule sets audited by script; about 40 sets read value by value.

## Findings (added as found)

### Audit numbers (reproduced: scratch/rules-data/audit.mjs)
303 rule-set JSON files, 4,206 rules, 49 variants. Schema (packages/cad/schemas/rules.schema.json): 0 errors. Every rule has kind, source and a YYYY-MM-DD checked date (the package test enforces it). Kinds overall: spec 2,952 (70%), community 645 (15%), estimate 356 (8.5%), default 130 (3%), derived 122 (3%), measured 1 (0.02%: x1c.pilot_m3). Checked dates: 144 in Oct 2026, 4,062 in Nov 2026, none in the future. 1,007 sources carry no URL (most are catalogue page references such as Bosch MGE 14.0 page 3-7, which are checkable); about 230 are vague by a heuristic (no URL, page, standard or named document).

### F1 (medium, reproduced) The thin-picro example workspace fails `cad rules check` on its own rule set
examples/thin-picro/rules/thin_picro_pins.json: all 8 rules have `"kind": "design"` (not one of the six kinds) and no `checked`. Repro: `cp -R examples/thin-picro scratch/rules-data/tp && cd scratch/rules-data/tp && node ../../../packages/cad/bin/cad.mjs rules check` -> `thin_picro_pins: 16 to fix ... FAIL length: kind "design" is not one of measured, spec, ...` and `305 of 306 rule sets pass`. The file says "Generated; do not edit by hand", so the generator writes a kind the kit rejects. Fix: generator writes `derived` (or `measured`) with a checked date; add example workspaces' rules to the rules test.

### F2 (medium, reproduced) Variants carry no checked date, and the schema does not require kind/source/checked
All 49 variants (e.g. nema17.json `17HS4401`) have kind and source but no `checked`. The schema (rules.schema.json:18) leaves `variants` an untyped object, and a rule's `kind`, `source`, `checked` are optional with `kind` any string (rules.schema.json:33): an editor validating against the schema accepts `"kind":"guess"`. Only the package test and `cad rules check` enforce the traceability promise. Fix: require them in the schema (kind as an enum, checked as a date pattern) and give variants the same shape.

### F3 (medium, reproduced) Only one measured value in 4,206; the "most trusted" tier is almost empty
x1c.pilot_m3 is the single `measured` rule. x1c.json is 46% estimate. The kit's README rightly calls corrections the most useful contribution, but the bench coupons that would measure x1c fits (MEASURE.md rows 41-45) have not been written back. Also the bench workspace copy examples/bench/rules/x1c.json lacks pilot_m3 although the kit says it was measured there (inverse drift), and carries slide_gap and pin_gap the kit set does not have (read by examples/bench/projects/launcher/objects/inline.json:35 and :447), so a fresh workspace copying that design fails.

### F4 (low, reproduced) Unit spellings disagree with the vocabulary
vocabulary.json lists `degC` and `deg`. Plastics (pla, petg, asa, pa_cf, *-polylite, pla-prusament) write `°C`; x1c and oem write `°`. Poisson ratios in 14 material sets have no unit key while others use `""`. Repro: audit.mjs unit table. Harmless today (the unit check runs only on `part` sets) but a reader comparing units by string will miss them. Fix: normalise to the vocabulary and let rules check flag any unit outside it.

### F5 (low, reproduced) The kit's own check warns on 25 of its published sets
`cad rules check` in any workspace prints 59 WARN lines on kit sets: profile.section.* (sheet figure against drawn outline, e.g. profile-1515-openbeam inertia +24.3%, profile-2020-bosch torsion +29.6%) and slot_nut.fit ("tongue is 8 mm wide, as wide as slot-8-motedis-i's opening: the figures leave it no play") for three Motedis hammer nuts. The package test asserts only @rulecad/variables' checkRuleSet is clean, not cad's profile checks. Users meet these warnings on day one and learn to ignore them. Fix: either correct the data (the Motedis nut tongue) or record known, explained deviations so the check stays quiet for them.

### F6 (high, reproduced) `pla`, the default plastic, has no `strength_z` although its cited sheet gives 35 ± 3 MPa; strength checks then use 39 MPa across the layers
packages/rules/pla.json has modulus, modulus_z, strength (39) but no strength_z. Bambu Lab PLA Basic TDS V2.0 (downloaded from the set's own cdn.shopify.com URL, text via PDFKit) prints "Tensile Strength (Z) ISO 527 35 ± 3 MPa". Readers fall back to the along-layer figure: packages/cad/bin/cad.mjs:394 `Math.min(m.strength, m.strength_z ?? Infinity)` gives 39 for an optimised part's stress limit; packages/fixings/strength.mjs:56 uses strength and adds a note; packages/cad/lib/measured.mjs:162 predicts the pull bolt at 39. That is 11% optimistic on the weakest direction of the most common material (the sheet's low end, 32, is 18% under). The package test allows it: test.mjs:415 `(!r.strength_z || r.strength_z.value < r.strength.value)`. Fix: add strength_z 35 (low 32, high 38) as spec; make strength_z required for every printed plastic in the test.
Also in pla.json: `density` 1.26 marked spec from "TDS V2.0", but the V2.0 sheet prints 1.24 g/cm³ (ISO 1183); and `strength` is marked community "as quoted by resellers: check the current sheet" while the current sheet prints exactly 39 ± 2, so it can be spec.

### F7 (medium, reproduced) A set whose name starts with a digit cannot be read in an expression: `28byj48`
packages/variables/variables.mjs:37 tokenises a name as `[a-z_][\w]*`, so `28byj48.shaft_diameter` is read as the number 28 then junk. Repro (scratch/rules-data/ident.mjs): `resolve({ uses: ['28byj48'], variables: { x: { value: '28byj48.shaft_diameter' } } })` throws `"x" = "28byj48.shaft_diameter": unexpected "byj48.shaft_diameter"`; `_28byj48.shaft_diameter` throws `rule set "_28byj48" isn't in uses`. The README (line 33, line 113 "uses: ['x1c'], then x1c.line * 3 in any expression") offers the set like any other. Fix: rename to `stepper-28byj48` (keep an alias), or map a leading digit to `_`, and test that every kit set name is reachable from an expression.

### F8 (medium, read) `kind` is applied unevenly: retail listings and wikis marked `spec`, maker catalogues via KiCad marked `community`
README.md:111 defines spec as "a datasheet or manufacturer" and community as "a widely used figure, such as KiCad's library". In the data: bldc2204's 12 figures (body, shaft, KV, current) are `spec` from a retailer's listing (https://robu.in/?p=57801) although the README says the motor varies maker to maker; mx.cutout and mx.plate are `spec` from the ai03 community wiki; mx.pitch and choc.pitch are `spec` from "Cherry MX keyboard layout convention" (no document); choc.pcb_body/height_pcb `spec` "as quoted at deskthority wiki". Meanwhile mx.pcb_centre_hole, pin and peg holes, taken from Cherry's own catalogue through KiCad, are `community`. The values I checked are right (cutout 14, plate 1.5, pitch 19.05), but `kind` is the kit's trust signal, and checks pass or warn on it. Repro: script in report listing `kind === 'spec'` with sources matching wiki|listing|convention|reseller: 336 hits, most of them honest standards "as tabulated at" Wikipedia (fine), a few dozen not. Also x1c.bed (256 mm, spec) cites a university makerspace page, not Bambu Lab's specification. Fix: write the rule for spec down ("the maker's or standard's own document, read first-hand or in a faithful copy"); move retail listings and conventions to community; add a lint for spec sources without a document name.

### F9 (medium, reproduced) No way to find a rule set except reading a 257-line README table or the folder
`cad rules list`, `cad rules find nema` and `cad rules search 2020` all answer `name a design as <project>/<object>`. `cad help` lists rules check/draw/draft only. A maker looking for "a 2020 extrusion" must know that 15 sets start `profile-2020-` and which maker they hold; an AI agent has to list node_modules. Fix: `cad rules list [word] [--part motor]` printing name, part, description and counts of kinds, read from the files; the README table could then be generated.

### F10 (low, reproduced) README's rule counts are stale in 20 of 105 rows, and one paragraph says sets that exist are "not yet here"
Script in report compares each row's count with the file: e.g. jlcpcb README 14 / actual 17; nema17 23 / 27; bldc2204 16 / 19; supply-24v 8 / 11; Bosch profiles "26 to 30" / 24-26. README.md:248-249 says "Not yet here: item's profiles, the 5 mm slot, V-slot, the small 10 and 15 mm beams, inch series and plain sections" while all of those are in the package (profile-*-item-*, slot-5-item, slot-6-openbuilds, profile-1010-makerbeam, profile-1010-8020, profile-tube...). The test (test.mjs:31) checks only that each name appears. Fix: drop counts or generate the table.

### F11 (low, read) The CC0 statement does not say what it covers
packages/rules/LICENSE: "the authors have waived all copyright and related or neighboring rights to them". The figures are facts from Bosch Rexroth, MISUMI, item, Motedis, 80/20, HIWIN, NTN and others; facts are not copyrightable, so the position is sound in substance, and the kit deliberately ships no maker outline (README.md:234) and tells agents not to copy one. But the text should say: CC0 covers the kit's own compilation, wording, drawings and estimates; the makers' figures are cited facts, their names are trademarks, nothing implies their documents are CC0, and in the EU a maker's catalogue may carry a database right, so the sets copy individual figures with citations rather than whole tables. The `licence` field the schema defines for third-party derived values is used by 0 kit rules (fine) but `derived` in the kit means "worked out by @rulecad/frames", while README.md:112 defines derived as "read off someone else's model with cad measure ... see its licence": two meanings for one kind.

### F12 (low, read) Hex key set lacks the small metric keys and every inch key
hexkey.sizes is 1.5 to 12 mm. m1_6.set_screw_key 0.7, m2.countersunk_key 1.3, m2/m2_5 set screw 0.9/1.3, and all 32 inch keys (e.g. unc_1_4_20.head_key 4.7625) are not in it. packages/cad/lib/fasten.mjs:277 then uses the next metric size's arm length and computes the corners from flats, so the reach check runs on a key that does not exist. Fix: add ISO 2936 0.7/0.9/1.3 and an inch row (ASME B18.3.2) or say in the fasten finding that the key is approximated.

### F13 (medium, reproduced) A correction to a kit value never reaches a workspace, and nothing says it changed
packages/cad/lib/rules.mjs:13-21 copies a kit set into the workspace's rules/ the first time a design uses it, and from then on reads only the copy. packages/cad/lib/sheet.mjs:39-40 compares the copy with the kit only for rules the kit has *added* (`rules.new`). A value the kit corrects is never mentioned. Repro: in a copy of examples/thin-picro, change rules/mx.json cutout 14 -> 13.8, run `cad rules check mx` -> "2 of 2 rule sets pass", no note. So if pla.json's density is corrected to 1.24, or strength_z is added (that one would show as new), every existing workspace keeps the old figure. Freezing for reproducibility is right; silence is not. Fix: a `rules.changed` note listing kit values that differ from the copy where the copy's rule is not `measured` and its `checked` is older than the kit's, with a `cad rules update <set>` that takes the kit's figures but keeps measured ones.

### F14 (medium, reproduced) `cad rules check` has sense checks for threads, profiles, slots and nuts only; other sets pass with gross errors
scratch/rules-data/hostile.mjs runs @rulecad/variables checkRuleSet (what `cad rules check` uses for non-profile sets) on edited kit sets. PASSES: nema17 mount_hole_spacing 310 (holes 7x outside a 42.3 body); bearing-608 bore 30 > outer 22; pla density 1260 (kg/m³ habit, 1000x heavy in every gram figure); pla modulus with unit "GPa"; al6061 poisson 0.9; x1c layer 4 mm; checked "2026-13-45" and "2099-01-01"; source " ". Caught: negative or zero clearance, negative strength, low > value, modulus 2.68. The package test checks bearings and drivers for sense (test.mjs:42-62), but only for the kit's own files; a user's new bearing or motor set gets no such check. Fix: move those sense rules into the vocabulary's `checks` (bore < outer, hole spacing < body width, density 0.5-25 g/cm³, 0 < poisson < 0.5, units from the vocabulary list, real past dates, non-blank source) so `cad rules check` applies them to every set.

### F15 (low, reproduced) Two naming styles, and a set's name in an expression differs from its file
234 file names use hyphens (profile-2020-bosch, pla-prusament), 17 use underscores (m2_5, pa_cf, unc_1_4_20, pt_k30), and an expression must read a hyphenated set with underscores (`pla_prusament.strength_z.low`; `pla-prusament.strength_z` throws `no variable "pla"`). The README explains it once (test in packages/variables/test.mjs:59), but `pa_cf` beside `pla-prusament` beside `slot-nut-8-i-motedis-m5-hammer` gives a newcomer no rule to guess by. Nothing refuses a workspace holding both `a-b.json` and `a_b.json`, which would read as the same name. Fix: one style for new files (hyphens), aliases for old, and a check that refuses two files that normalise to one name.

### F16 (low, read) README's kind list omits `measured`; `petg.density` is an estimate where the sheet gives a figure
README.md:111 lists spec, community, default, derived, estimate; measured appears only in the closing paragraph, while the schema (rules.schema.json:33) and the test (test.mjs:13) have six. The earlier review marked "kinds listed three ways" Fixed; it is nearly so. petg.json density 1.27 is `estimate`, but Bambu Lab PETG HF TDS V1.0 (the set's own store.bblcdn.com URL) prints 1.28 g/cm³ (ISO 1183).


## Spot checks against primary or near-primary sources (37 values)

| # | Value in the kit | Source used | Agrees |
|---|---|---|---|
| 1-5 | jlcpcb track/gap 0.1, drill and via 0.15/0.25, NPTH 0.5, annular 0.18/0.25, silk 0.15 line / 1.0 text | jlcpcb.com/capabilities/pcb-capabilities (fetched) | yes, all (2-layer column) |
| 6-15 | nema17 frame 42.3, hole spacing 31, boss 22 (-0.05), shaft 5, flat 4.5 x 15, resistance 1.60, inductance 3.00 mH, holding 0.59 N m, rotor inertia 82 g cm², radial load 21 N at 20 mm | StepperOnline drawing A0842 (the set's own maritex URL, rendered and read) | yes, all. Mass (0.39 kg) is honestly marked community because the drawing gives "--". (Retail listings say 1.4 ohm; the cited drawing says 1.60, and the kit follows the drawing.) |
| 16-20 | pla modulus 2680 ± 130, modulus_z 2160 ± 90, strength 39 ± 2, density 1.26, strength_z (absent) | Bambu PLA Basic TDS V2.0 (cdn.shopify.com, text via PDFKit) | first three yes; density no (sheet 1.24); strength_z missing (sheet 35 ± 3) -> F6 |
| 21-27 | pa_cf modulus 3860 ± 230, modulus_z 2180 ± 130, strength 88 ± 7, strength_z 64 ± 3, density 1.06, HDT 0.45 MPa 194 | Bambu PAHT-CF TDS V2.0 | yes, all |
| 28-31 | petg modulus 1810, modulus_z 1540, strength 34 ± 4, strength_z 23 ± 4, softening 69 | Bambu PETG HF TDS V1.0 | yes; density 1.27 (estimate) vs sheet 1.28 |
| 32 | tpu modulus 9.2 ± 0.4, modulus_z 7.8 ± 0.5, strength 29.6 / 23.2, density 1.20, overhang 70 | Bambu TPU 95A TDS V3.0 | yes |
| 33 | bearing-608 8 x 22 x 7, Cr 3700, Cor 1400, chamfer 0.3 | NTN Bearing Finder item 608 (fetched) | yes |
| 34 | pico 51 x 21, 1 mm PCB, 2.1 mm holes | Raspberry Pi Pico datasheet (fetched) | yes |
| 35 | mx cutout 14, plate 1.5, pitch 19.05 | Cherry datasheet via ai03 wiki and Deskthority (14 ± 0.05) | yes |
| 36 | rail-mgn12 C 2.84 kN, C0 3.92 kN, MR 25.48 N m, rail 0.65 kg/m | HIWIN MG catalogue (search) | yes (C at 50 km life: the rule could say so) |
| 37 | profile-2020-misumi-hfs5 area 183 mm², I 7420 mm⁴, 0.50 kg/m, bore 4.2 | MISUMI catalogue figures via search (0.742 x 10^4 mm⁴) | yes |
| also | profile-2020-bosch I 7000 mm⁴ (0.7 cm⁴), ends tapped M6 | Rexroth MGE via search | yes |

From standards known to the reviewer (not fetched): m3 ISO 4762 dk 5.5 k 3 s 2.5, ISO 273 3.2/3.4/3.6, ISO 4032 5.5 x 2.4, ISO 7089 3.2/7/0.5, ISO 7380 5.7/1.65, ISO 10642 6.72/1.86, DIN 985 h 4; m8 ISO 273 8.4/9/10, ISO 4017 k 5.3; 8.8 proof 580 and A2-70 450 MPa; 6-32 head 0.226 in; ASTM A574 proof 965 MPa; EN 755-2 6063-T5 Rp 130 Rm 175, T66 200/245; ASM 6061-T6 276 MPa E 68.9 GPa, 7075-T6 503, Ti-6Al-4V 880, 304 215 MPa E 193 GPa; Gates 2MGT pitch 2, PLD 0.254. All agree.

## Formulas and derived figures checked independently

1. GT2 20T pitch diameter z p / pi = 20 x 2 / pi = 12.732 (kit 12.73); OD = PD - 2 x 0.254 = 12.224 (kit 12.22).
2. T8 lead screw Tr8x8(P2): helix atan(8 / (pi x 7)) = 19.99° (kit 19.99); efficiency tan a / tan(a + atan(f / cos 15°)) at f 0.15 = 0.3637 / 0.5503 = 66% (kit "about 66%"). Reference: Shigley power-screw efficiency with thread angle correction.
3. Gates belt stiffness: 3.8 lb per 0.1% = 3.8 x 4.448 / 0.001 = 16,903 N per unit strain (kit 16903); 39 lb = 173 N; 125 lb = 556 N.
4. A4988 current limit I = Vref / (8 Rs): 1 / (8 x 0.068) = 1.838 A/V (kit vref_gain 1.838). DRV8825 I = 2 Vref. TMC2209 Irms = 0.325 / (0.11 + 0.02) / sqrt 2 x Vref / 2.5 = 0.707 Vref (kit 0.71).
5. Dowel shear 275 / sqrt 3 = 158.8 MPa (von Mises), as pins.dowel_shear.
6. Magnet on-axis field B(z) = Br/2 [(D+z)/sqrt(R²+(D+z)²) - z/sqrt(R²+z²)]: the standard closed form for an axially magnetised cylinder (D its thickness). Pull scaled by Br² between grades: consistent with force proportional to B².
7. Hex nut across corners 5.5 / cos 30° = 6.35 (slot-nut-3-openbeam-m3-hex length 6.35).
8. Unit conversions: supermagnete 1.5 kg = 14.7 N; inch sets in mm (6-32 major 0.138 in = 3.5052 mm).

## Strengths worth protecting

- Traceability is real: all 4,206 rules carry kind, source and a date, the schema validates every file, and the package test enforces it (24 tests pass, /tmp/rulecad-review/tests/packages_rules_test.mjs.log).
- The data is accurate where checked: 35 of 37 spot-checked values agree with the maker's own current document; the two misses are PLA's density and missing strength_z.
- Honesty about uncertainty: what a drawing does not give is marked estimate or community with "measure yours" (nema17.mass, body_corner, detent_torque), and ranges (low/high) come from the sheets' own spread.
- Tests hold data to physics and standards, not just shape: ISO 4762 k = d, one spanner for nut and hex head, pulley PD = z p / pi, lead = pitch x starts, Vref gains per datasheet, bearings as real rings, DIN against ISO disagreements spelled out.
- Cross-references are sound: every set a rule names (bearing, eccentric, slot, material, thread) exists (script check, 0 dangling).
- One maker one set for profiles, with page-level citations (Bosch MGE 14.0 page 3-7, MISUMI 2014 page 2-xxx), and a deliberate policy of shipping no maker outline.
- Example copies have not drifted in value: every example rule copy that shares a name with a kit set has identical values; differences are only added rules.
- Contribution path exists: `cad rules draft profile|slot|slot_nut`, `--from datasheet.pdf`, `cad rules draw` to compare by eye, and a "Correct a rule" issue form.

## Scores (1 poor - 5 excellent)

- correctness 4: spot checks almost all agree; PLA's missing strength_z is the one consequential gap.
- api_design 3: one schema and vocabulary for 300 sets is a strong design; digit-leading and hyphen/underscore names and two meanings of derived weaken it.
- robustness 3: shape and traceability are enforced; sense checks exist only for threads and profiles.
- tests 4: unusually thorough data tests tied to standards; they test only the kit's files and tolerate the strength_z gap.
- docs 3: rich README, but long, with stale counts and a stale "not yet here" paragraph; no index or search.
- maintainability 3: data is consistent, but copy-on-first-use means corrections never reach users, and 25 shipped sets warn under the kit's own check.

## Coverage

Read fully: packages/rules/README.md, packages/rules/test.mjs, packages/rules/LICENSE, packages/rules/package.json, packages/cad/lib/rules.mjs, packages/cad/schemas/rules.schema.json, nema17.json, jlcpcb.json, pla.json, pa_cf.json, examples/thin-picro/rules/thin_picro_pins.json (head).
Audited by script (every file): all 303 rule sets (schema, kinds, sources, dates, units, low/high, variants, cross-references, README counts), examples/bench/rules, examples/thin-picro/rules, create-rulecad machines' rules.
Skimmed: vocabulary.json (head), packages/cad/lib/sheet.mjs:25-50, packages/cad/lib/fasten.mjs:270-285, CHANGELOG not read.
Not covered: drawings/*.svg (not compared with datasheets), outlines/profile-custom.json, vocabulary.json `checks` and `drafts` in detail, most slot-nut and fitting figures against Motedis/MISUMI drawings, item and 80/20 catalogue figures, the ABS PolyLite sheet (its PDF text did not extract), Kailh Choc against its drawing, create-rulecad/template (it has no rules folder).

Scratch: scratch/rules-data/{audit.mjs,drift.mjs,ident.mjs,hostile.mjs,eng.mjs}; downloaded sheets in /tmp/rulecad-review/scratch/rules-data/dl/.

REPORT COMPLETE
