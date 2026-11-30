---
title: a corrected kit rule is offered to workspaces holding an older copy
bump: minor
---
### Added

- `cad rules update <set>` brings a workspace's copy of a kit rule set (`rules/<set>.json`) up to the kit's: it takes
  each figure the kit checked after the copy's was, the kit's new rules, and the same figure where the kit says more of
  it (a range, a newer source), and keeps every `measured` figure, every figure checked on or after the kit's date and
  every rule the kit has none of. It prints each change (`cutout: 13.8 → 14`) and what it kept; `--dry-run` writes
  nothing, `--json` gives it as data.
- `cad rules check` notes `rules.changed` where the kit has a different figure, checked after the copy's, for a rule
  whose copy is not `measured` (before, a corrected kit figure never reached a workspace that had used the set, and the
  check said nothing of it), and `rules.same` where a copy is the kit's set word for word. Notes never fail a set.

### Changed

- The `rules.new` note now points at `cad rules update` rather than at deleting the copy.

For someone upgrading: `cad rules check` may show new notes in an older workspace. Run `cad rules update <set>` to take
the kit's corrections, then check the designs that use the set: a figure the update changes can move a printed size.
To keep a correction of your own, give it `"kind": "measured"` (or the date you checked it). The kit's own examples
were brought up to date (their copies identical to the kit's deleted, the rest updated); no printed size in them moved,
since no figure they share with the kit differed: the bench's printer now has its own `thread_gap`, so its fixings
coupons no longer note that the X1C's was borrowed.
