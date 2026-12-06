---
title: cad rules check fails gross errors, untouched drafts and undated figures; cad measure --rules needs --source
bump: minor
---

### Changed

- `cad rules check` fails a set with gross errors it used to pass: a bearing's bore wider than its outside, a motor's
  holes outside its face, a density written in kg/m³ under g/cm³ (`rules.sense`), a Poisson ratio over 0.5, a unit
  the vocabulary does not know (a material's modulus in `GPa`), a blank source, a `checked` date that is no day of the
  calendar or is after today, and a variant with no `checked` date.
- `cad rules check` fails a set from `cad rules draft` while every figure it needs is still the draft's (it used to
  warn and exit 0), and warns, as before, while some are.
- `cad measure --rules <name>` needs `--source` (where the model comes from); without it, it is refused. Before, it
  fell back to the file's name. It writes every figure as `kind: estimate`, not `derived`, and `cad rules check` warns
  `rules.draft`, naming each figure that keeps its placeholder name (`size_x`, `stretch2_len`, `sectionB_w`), until it
  is renamed.
- `schemas/rules.schema.json` requires each rule's `kind` (one of measured, spec, community, default, derived,
  estimate), `source` (not blank) and `checked` (`YYYY-MM-DD`), and gives a variant the same shape. `cad check` of a
  design that uses a workspace set missing them warns (`schema`), where `cad rules check` fails the set.

For someone upgrading: a rule set of yours that passed may now fail `cad rules check`; it says what to put right by
name and code. Scripts calling `cad measure --rules` add `--source "<where the model comes from>"`. No printed size
moves.
