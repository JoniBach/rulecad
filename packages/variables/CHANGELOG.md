# Changelog: @rulecad/variables

What changed in each release, for someone upgrading a workspace.

## 0.6.1: The raw-number check reads a percentage in a message as a conversion

### Fixed

- `lint` listed the 100 in a message such as `` `the spring sees ${(strain * 100).toFixed(1)}% strain` `` as a
  measurement that should be a variable, so a design that put a percentage in its error messages failed `cad check`
  (the kit's own launcher magazine did, from 2026-11-07 until it was rewritten). A 100 multiplied inside a template's
  `${…}` that a `%` follows straight after is now read as turning a share into a percentage, and passes. Any other 100,
  and every other number in the same `${…}`, is still listed.
- Upgrading: nothing to do. A design that failed only on such a percentage now passes. No printed size moves.

## 0.6.0: A tweak range's ends must be plain numbers, so a value set outside the range is always refused

### Fixed

- A tweak range's end written as an expression (`tweak: { min: 'wall * 2', max: 40 }`) was compared with the value set
  as text, and a number is never smaller or larger than text, so every value passed: `--set` could put the variable
  anywhere. `resolve` now refuses a tweak range whose `min` or `max` is not a plain number (an expression, a number in
  quotes, a missing end), by name, with the code `var.tweak` and the path to the end, whether or not anything is set.
- Upgrading: write each end of a tweak range as the figure itself. A design with an expression there, which none of the
  kit's designs has, now stops with a message naming the variable and the end. No printed size moves.

## 0.5.0: lint reads regex patterns and sums of small numbers; Rule sets are held to sense whatever their part, with real dates and sources that say something

### Fixed

- `lint()` had no idea of regex literals: after a regex holding a quote, a backtick or `/*`, every later number in the
  file was missed, and the digits in a pattern such as `/\d{3}/` were listed as numbers. A regex is now read as a
  pattern wherever one can start (after an operator, an opening bracket, a comma, a word such as `return`, or at the
  start of the code), to its closing `/` outside a `[character class]`.

- `checkRuleSet` passed rule sets with gross errors outside threads, profiles, slots and nuts. It now holds every set
  to the vocabulary's `checks` for its part (a bearing's bore inside its outside, a motor's square pattern of holes
  inside its face) and to its `ranges`, for a set of any part or none (a density in g/cm³ from 0.01 to 23, a Poisson
  ratio from 0 to 0.5, a modulus in MPa, a printer's layer under a millimetre), as `rules.sense` or `rules.unit`.
- Units are checked against the vocabulary for every set, not only one with `part` (a material's modulus in `GPa`
  passed).
- A source of only spaces fails `rules.source`; a `checked` date that is no day of the calendar (`2026-13-45`) or
  after today (`2099-01-01`) fails `rules.checked`. A date written today east of Greenwich passes.
- A variant needs a real `checked` date as its rules do, and a source that says something.

### Added

- `lint()` lists a sum made only of 0, 1 and 2 that comes to another number, such as the `2 + 2` in `(2 + 2) * 2`:
  it is an 8 under another name. JavaScript's order of operations is followed, so `v.w - 2 * 2` is listed but
  `v.plate / 2 / 2` (a half of a half of a variable) is not, and a sum that comes to 0, 1 or 2 (`0 - 1`), or a half
  (`1 / 2`), passes.
- `generatedBy(source)`: the script a file's first line, `// generated: <script> …`, says made it, or null.

For someone upgrading: a design with a sum such as `(2 + 2)` or `2 * 2 * 2` in its code now fails the check that every
measurement is a variable: name the figure in the design's .json. No printed size moves.

- A vocabulary check may say `"when": { "<rule>": <value> }`, and holds only where the set's rule has that value; a
  vocabulary may give `"ranges"`: `{ "<rule>": { "unit", "low", "high", "says" } }`.

For someone upgrading: a rule set of your own that has a unit slip, a blank source, a date in the future or a variant
with no `checked` date now fails `cad rules check`; put the figure right, or give the date you checked it. No printed
size moves.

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

