---
title: a link is checked against one table of its fields, and every refusal names the field
bump: minor
---
### Changed

- A link's fields are now described once, in one table in `model-link.mjs`, and `decode()`, `encode()`, `check()` and `expand()` all check a link against it. Before, the same fields were checked by hand in several places, and the header comment and the `Model` type listed them again; a field could be left out of one of them and nothing noticed (as the rules card was).
- Every refusal now names the field that is wrong, by its path, and says what it should be: "broken motion: motion.joints[3].dofs must be 1 [least, most, value] for a revolute joint, not 2" where it used to say only "broken motion". `check()` gives the path as `values.path` on each finding (`{ level, text, code: 'link.data', values: { path } }`), and `decode()` and `encode()` throw the first refusal's words. Code that compared a message word for word ("broken task", "broken step file", "broken parts list", "33 flat views") needs to match its start, or `values.path`, instead.
- `check()` gives the first fault in each field, not only the first in the link, and reads the placed-shapes form (`shapes`, `place`) as well as a model.
- The placed-shapes form is checked field by field before it is expanded: a shape's corners and triangles, its filament slot, and each place row, by path (`shapes[1].t[2]`, `place[1][0]`).
- The motion's `pose` (the pose the page opens in) must name one of its poses, and each name in `swap` too: a link naming a pose it doesn't have stopped the page.

### Added

- A field the table doesn't have no longer passes silently. `decode()` opens the link, leaves the field out of the model it gives (so the page never reads anything unchecked), and adds a warning to `options.warnings` if given: `decode(token, { warnings })`. `check()` gives the same warning as a finding of level `warn`. `encode()` refuses such a field, so a link made today holds only what the page reads ("a link can't carry …").
- Past the first 20, a link's unknown fields are counted in one more warning, not each given their own: that warning's `values.more` says how many. All of them are left out. A field spelt as the table spells an optional one (`title?`) is unknown like any other.
- `FIELDS`, the names of a link's fields.
- The `sequence` of a gait may carry `kind` (earlier versions of cad wrote `kind: 'gait'`), and a joint `step` (a slider's step): both were in links already, and are in the table now.
- Upgrading: every link in the public archive (122, the oldest from October 2026) and 151 links made from the kit's examples and template still open as before, with nothing left out and nothing warned about; 27 of them are kept in `test/links` and checked on every test run. Messages for refused links change wording, as above. No printed size moves.
