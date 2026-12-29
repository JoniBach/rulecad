# Changelog: @rulecad/variables

What changed in each release, for someone upgrading a workspace.

## 0.10.0: what evaluate and checkName refuse carries a code

### Added

- **Every refusal carries a code.** What `evaluate` and `checkName` refuse, called on their own, now carries a `code`,
  the `field` refused and the value it `got`: `var.expression`, `var.unknown`, `var.list`, `var.text`, `var.too-long`
  and `var.choice`. Most were a plain `Error` with none. The words are the same (#1002).
- `var.choice` is new: a name or text variable is given a value it may not hold.
- `refuse(code, text, { field, got })`, the helper that throws a refusal, the same as `@rulecad/fea`'s.

### Changed

- `resolve` keeps every code it gave. Two faults it gave none for now have one: a variable's wrong choice
  (`var.choice`), and an expression that uses a list as a number (`var.list`).
- A function handed nothing, or no options object (`null`), refuses it by name with `var.input`. Each stopped with a
  JavaScript error, such as "Cannot read properties of null", which named nothing. So does one thing wrong inside an
  argument: `sets`, `uses`, a variable's `choice` or a vocabulary's `units` that is no list, and options of `null`.
  `unitsOf` refuses `sets` that is no list too: it answered that the unit was unknown.
- A wrong choice in a variable's own value carries the `path` to it (`variables.fit.value`).
- `checkRuleSet` lists a rule that is `null` as having no value (`rules.value`). It stopped with a JavaScript error.
- The stack of what `evaluate` refuses starts at the line that called it, however deep the expression nests.

### Fixed

- A sum or product of thousands of parts could stop with "Maximum call stack size exceeded" where there is little stack,
  as on macOS or in a browser. It is now worked out along its length. No value changes.

Upgrading: nothing to do. If your code tells one of these errors by its words, use its `code`.

### Printed sizes that moved

- None.

## 0.9.1: every export described; homepage on the docs site; a written stability policy

### Fixed

- `ANCHORS`, `isName`, `options`, `checkName`, `checkRuleSet`, `fmt` and `codes` say what they are in their JSDoc.
  Every export now has a sentence of its own on the package's new reference page on the docs site
  (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/variables/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

## 0.9.0: resolve declares its units; Finding codes listed with their meaning and fix; README examples run as written

### Fixed

- `resolve` gives `units`, the variables whose expressions mix units or come to another unit than they say, but its
  type left them out, so `resolve(design).units` was refused in a strict TypeScript project. It is now declared
  (`{ name, path, message }[]`). The README shows it in TypeScript.

Upgrading: nothing to do. No result changes.

- The README's JavaScript examples run as written, each copied into a file of its own. A new section shows the kit's
  rule sets read as plain values in four lines, with what it prints. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

### Added

- `@rulecad/variables/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

## 0.8.0: findings are typed with the kit's one Finding type, its level pass, info, warn or fail; A modulus in GPa, kPa or Pa is never taken as MPa

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/variables').Finding` (or `import type { Finding } from '@rulecad/variables'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

### Fixed

- The unit check knew MPa as its only stress, and a unit it didn't know matched anything, so a rule of 2.1 GPa could be
  used where a design said MPa, a thousand times out, with nothing said. GPa and kPa (and an American sheet's psi and
  ksi) are now each a unit of their own, and Pa a newton per square metre: a sum that mixes one of them with MPa, or a
  value in GPa whose unit says MPa, is listed with both units named (`adds GPa to MPa`, `"E" comes to GPa, but its unit
  says MPa`). Nothing is scaled for you: write the figure in MPa (2100 for 2.1 GPa). If a design of yours now lists such
  a mix, it was using a figure a thousand (or a million) times out. No printed size moves.

## 0.7.0: "printer" names the project's printer, so one design reads printer.line on any printer; a typo in a rule's expression is refused, any rule set can be read by its name, and loose values are refused

### Added

- `resolve(design, { printer: '<set>' })`: where `uses` names `printer`, its rules are read from the rule set the
  `printer` option names, as `printer.<rule>` (`printer.line`), and a design reads them as `values.printer`. A design
  written this way prints on whichever printer its project names, rather than naming one printer's set in every
  expression. A set handed in as `sets.printer` is still read as it is, and `printer` in `uses` with no printer named
  is refused (`rules.missing`) saying what to give.
- `PRINTER`, the name (`'printer'`).

Upgrading: nothing changes for a design that names a printer's set (`x1c.line`): it resolves as before. No printed
size moves.

- A rule set whose name has hyphens or starts with a digit is read in an expression as written:
  `pla-prusament.strength_z` and `28byj48.shaft_diameter` (which could not be read at all). The older
  `pla_prusament.strength_z` still reads. With such a set in `uses`, a `-` touching its name is part of the name: to
  subtract, put spaces round the minus.
- Two rule sets in `uses` whose names differ only by `-` and `_` are refused (`rules.clash`), as an expression could
  not tell them apart.
- An expression over 10,000 characters, or nested more than 200 deep, is refused (`var.too-long`) instead of
  overflowing the stack.
- `evaluate` and `unitsOf` take a third argument, `{ sets }`, the rule sets' names to read as written.

Upgrading: the kit's own rule sets, examples and templates resolve to the same values as before. A rule set of your
own that relied on a typo-like expression being kept as text, a `--set` of an empty value, or a variable named
`constructor`, now gets a coded error that says what to change. No printed size moves.

### Changed

- A rule with no unit whose value reads as an expression, such as `"lnie * 3"`, and names something that isn't there
  is now refused (`var.unknown`, with the rule's path and the nearest name: `did you mean "line"?`). It used to be
  kept as the text `"lnie * 3"`, which a design then drew with as a number. One that calls a function with the
  wrong number of values (`"sind(30, 99)"`) is refused too. Words stay text as before: one word
  (`"radial"`, `"t-slot"`, `"A2-70"`) or words that don't read as an expression (`"Bambu Lab"`, a pinout). An
  expression that reads a rule holding text now says so: `"printer.kind" is text ("radial"), not a number` (`var.text`).
- A value set from outside (`--set`, a variant) must be a number or a number written in figures. An empty value,
  `true` or `" 0x5 "` was read as 0, 1 or 5; it is now refused as out of range (`set.range`).
- `__proto__`, `constructor` and `prototype` can no longer name a variable, a rule or a rule set in use (`var.name`).
- `sind`, `cosd` and `tand` take one value, `round` one or two, `min` and `max` one or more: `sind(30, 99)` used to
  ignore the 99 and is now refused. `round(x, 0)` says its step is 0, rather than "is not a finite number".
- The unit check reads units of several parts (`N m`, `N/mm`, `g/cm³`) and powers (`mm⁴`, `mm4`), and `MPa` as a
  newton per square millimetre, so a stress added to a length is listed (it passed before), and a force over an area
  given in MPa no longer is. `cad check` shows these as warnings. A unit with a part the check doesn't know
  (`mm/min`, `W/mK`) is still held whole, as before, so it differs from `mm` or `W`.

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

