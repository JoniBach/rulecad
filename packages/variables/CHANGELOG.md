# Changelog: @rulecad/variables

What changed in each release, for someone upgrading a workspace.

## 0.4.0: needs Node 22.13 or later, the version the kit is tested on

### Changed

- @rulecad/variables now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.3.7: range ends in expressions
### Added

- An expression reads either end of a rule's range: `pa_cf.strength.low`, `pa_cf.strength.high`, in the rule's unit.
  An end the rule does not give is refused by name (`var.range`). Names with two dots that are not `low` or `high` are
  refused as before. No value read by an existing name changes.

## 0.3.6: material ranges
### Added

- `checkRuleSet` holds a rule's range to its value: `low` at most it, `high` at least it, both numbers (`rules.range`).

## 0.3.5: points in a rule set

### Added

- A vocabulary field may be `points` (so many numbers each, one after another), and a rule set's list is checked to
  hold whole points.

