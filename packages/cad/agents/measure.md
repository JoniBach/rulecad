# Measure: fitting what exists, and figures the person measured

Notes for AI agents on measuring (a model from elsewhere into rules, and figures measured on prints or parts), from
`npx cad agents measure`. They add to AGENTS.md. EXAMPLES chapter 4 measures a model into rules and matches a design
to it; the guide "Your printer" (docs/guides/your-printer.md, on the docs site) settles a printer's figures.

## Fitting something from elsewhere
- When a part must fit something whose model exists (a maker's CAD, a model site), measure that model:
  `npx cad measure <file> --rules <name> --source <url> --licence "…"`. Look at the drawing in `.preview/measure/`,
  then rename the draft rules for what they are and say in each `rule` what the feature does.
- For a beam (an aluminium extrusion) the kit has no profile for, write its profile from the maker's spec sheet:
  `npx cad rules draft profile <name>` writes every field as a draft; fill each the sheet gives (its value, `"kind":
  "spec"`, the sheet, page and address as `source`, the date), delete the rest, and run `npx cad rules check <name>`
  until it has no `rules.draft` warning. A section figure warned off its outline (`profile.section.*`) is first a
  typed figure to hold against the sheet; if it is right, add the corner hollows the drawing shows as estimates, or
  measure the section's DXF, and say in your report what is left: the checks use the sheet's figures. Never change
  the check; then `npx cad rules draw <name>` and look at the drawing beside the sheet's. Or measure the maker's model
  or a DXF of its section: `npx cad measure <beam.stl|section.dxf> --profile <name> --source <url> --licence "…"`. It
  writes a draft profile set and the section's outline into this workspace's `rules/`. Look at the drawing, check the
  slot figures against the maker's sheet, and never copy the outline out of the workspace: it is the maker's shape.
- Model it from those rules, then `npx cad match <project>/<object> <file>`: report the worst places with their
  numbers, and look at the sections picture. A deliberate clearance shows as an even offset; anything else is a
  finding.
- Don't copy the shape of a model whose licence is non-commercial, no-derivatives or share-alike into a design under
  another licence: take measurements only, and say so.

## Figures the person measured
- A figure the person measured goes back with `npx cad measured <project>/<assembly> <name>=<value>`: report what it
  says moved. `--table` (`--json`) lists what is still unmeasured and the coupon that measures each. A figure of the
  other sign, or under half or over twice the old one (a tenth to ten times for an estimate; 0 passes for a figure a
  kit coupon measures), is refused as a likely slip: ask the person to measure again, and add `--force` only once
  they confirm it. `--strike <date> <name>` takes a mistaken row out of the ledger; set the rule file it names back
  too.
- The kit's coupons (test prints that settle the printer's holes, nuts, pins and slot fits) come into the workspace
  with `npx cad coupons`, as `projects/coupons` with a MEASURE.md that says how to read each. A coupon's figure needs
  no assembly: `npx cad measured printer.pilot_m3=<value>` (into the printer's own set), and `npx cad history` lists
  those.
- `npx cad measured --export` prints what was measured as a diff of the kit's rule sets: offer it to the person to
  send to the kit, with the printer and plastic.
