---
title: cad measured lists what truly moved, refuses slips, strikes a ledger row, and tables every unsettled figure
bump: minor
---
### Fixed

- `cad measured` paired the findings before and after a measurement by their code and every one of their refs, and a
  fasten's list of screws comes out in another order once its holes change size. On the starter template,
  `cad measured home/lidded-box x1c.hole_comp=0.15` said "nothing the checks say has moved" while the lid's hole had
  gone from 3.5 to 3.55 mm; and where several findings shared a code (a fasten's hole and its slot), one was compared
  with another, so the joint rig's drop listed seven findings that had not moved. Findings are now paired by their code
  and what they are about (the fasten, the fit's two parts, the join, the beam, one screw of several), in the order
  the checks give them.
- An empty figure (`x1c.fit=`) was written as 0 mm, measured. It is refused.

### Added

- A typed figure of the other sign from the one it replaces, or under half or over twice it (a tenth to ten times, for
  an estimate), is refused as a likely slip of the pen before anything is written; `--force` writes it as it is. A fit
  the coupon bounds by what a fit of its kind can be is held to that bound instead, as before, and a 0 for a figure a
  coupon in the kit measures goes in as typed (the fixings coupon's nut slots start at 0).
- `cad measured <project>/<assembly> --strike <date> <name>` (or `<name>=<figure>`) takes a row out of the ledger,
  and says what the rule set it went into still holds, since that is a file of its own.
- `--table` lists every rule the assembly reads that is an estimate, a community figure or a default (it listed
  estimates only, so on the starter template it was empty), with the coupon in the kit that measures each, marked
  where this assembly is that coupon, and the figures a coupon in the assembly measures that the rule set has no
  figure for yet. It has a "Measured by" column, and `--json` gives its rows as data. `assumptions(ref)` in
  `lib/measured.mjs` returns them.

For someone upgrading: a figure far from the one it replaces now needs `--force`; the moved list and the table are
longer. No printed size moves.
