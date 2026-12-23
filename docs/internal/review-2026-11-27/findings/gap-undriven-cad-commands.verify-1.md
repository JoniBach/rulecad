# verify-1 of gap-undriven-cad-commands
Scratch: scratch/verify-gap-undriven-cad-commands-1/ws (template copy, git init)

## 1 (loadRuleSet ignores dir) -- CONFIRMED, high
rules.mjs:13-22 returns readJson(own) even when dir given; comment says dir is "a release's own rules", so not deliberate.
Repro: release home/box 0.1.0 (wall 1.68), set x1c line 0.42->0.45: `values home/box@0.1.0` wall 1.8; `diff home/box 0.1.0` no changes;
status "up to date"; .versions/home/box@0.1.0/rules/x1c.json still 0.42.
Tracked: no (open issues search "release rules", "loadRuleSet", "patch release rule": none; no open PRs).

## 2 (measured says nothing moved) -- CONFIRMED, rated medium
Reproduced: `cad measured home/lidded-box x1c.hole_comp=0.15` -> "nothing the checks say has moved"; check then shows hole 3.55.
Diffing check --json before/after with keyOf (measured.mjs:31): all 7 fasten.* findings unmatched because refs.screws order changes
(-24.96,14.96 first before; -24.96,-14.96 first after). Rated medium: the checks and geometry are right, only the summary/ledger "moved" is empty;
`cad check` shows the true figure. Tracked: no.

## 3 (coupons stranded) -- PARTLY, medium
True: template and create-rulecad ship no coupon (template has home/ only; cad/templates only object.js/json); guide's
`cad measured benchmarks/fixings-test ...` in a template ws fails "No assembly benchmarks/fixings-test". Written rule text names
examples/bench/.../MEASURE.md.
Overstated: "measurements never reach a maker's designs". `cad measured home/lidded-box x1c.pilot_m4=3.3` in the maker's own workspace
wrote pilot_m4 as measured into their rules/x1c.json (no --rule needed), so every design there follows it. The gap is that the coupon
must be fetched from the repo and the guide names the bench assembly; a documentation/packaging gap with a working route, not a blocked journey.
