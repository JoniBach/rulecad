---
title: cad coupons puts the kit's coupons in your workspace, cad measured takes a coupon's figure with no assembly, and --export sends what you measured to the kit
bump: minor
---
### Added

- `cad coupons` adds `projects/coupons` to a workspace: the fixings coupon, the holds coupon and the slot coupon, two
  assemblies that lay them out (`coupons/fixings-test`, `coupons/slot-test`), and a `MEASURE.md` that says how to
  print and read each row and the command that writes the figure back. The coupons lived only in the repository's
  bench example, so the guide's `cad measured benchmarks/fixings-test` failed in a workspace made by
  `npm create rulecad`. A workspace that has `projects/coupons` already keeps it as it is.
- `cad measured <name>=<value>` with no assembly (`cad measured x1c.pilot_m3=2.9`) writes a figure measured on a
  coupon the same way as with one, into the workspace's copy of the rule set, marked measured with the date. Its row
  goes in the workspace's own ledger, `ledger.jsonl`, with nothing said to have moved, since there are no checks to run
  either side. `cad history` with no argument lists those rows, and `cad measured --strike <date> <name>` takes one out.
- `cad measured --export` prints every figure measured in the workspace that the kit does not hold yet as a unified
  diff of the kit's rule sets (`packages/rules/<set>.json`), to send to the kit or apply to a copy of the repository;
  `--json` gives the same as data. A set the kit has no file for is listed apart.

### Changed

- The source a coupon's figure is written with names the coupon's `MEASURE.md` in your workspace
  (`the fixings coupon (projects/coupons/MEASURE.md)`), or says how to get it, never the repository's
  `examples/bench/...` path. A pilot or insert hole measured with no project names "the plastic it was printed in"
  where it said "THE PROJECT'S PLASTIC".

For someone upgrading: nothing you have changes until you run `cad coupons` or measure with no assembly. No printed
size moves.
