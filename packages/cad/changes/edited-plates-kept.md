---
title: a plate edited by hand is packed again only when a part on it changes, and is kept when it is
bump: minor
---

### Changed

- **`cad plates` and `cad kit` pack a plate again only when a part on it changes.** Any other change to the project's
  files, such as an assembly added, an object removed, a note written or a new title, had every plate packed again, and
  an edit made to one by hand was lost with nothing said. So did each new version of cad. A plate now goes by its
  parts: each one's shape, its filament and plastic, and how the assembly names it (its object, variant and values)
  (#1106).
- A plate you edited stands with another printer too, while the new bed takes it, and it is checked again for that
  printer. One you have not edited is laid out again for a new bed or gap, also where you change them in the rule set,
  and only checked again where the printer has the same bed and gap.
- A part you take off a plate by hand stays off, and `cad plates` and the kit's README say it is on no plate. A part
  you move from one plate to another stays where you put it.

Upgrading: nothing to do. Your plates are not all packed again on the first run. A plate from an earlier cad has no
record of its parts' shapes, so it stands where cad would pack it the same today, or where its parts are the assembly's,
still fit it and are far enough apart to print apart. The run then checks it, writes the new record in its `"packed"`,
and touches nothing else in the file. If you turn back to an earlier cad, that one packs the plates again, and its
`cad check` refuses the new record.

### Added

- **An edited plate that has to be packed again is kept.** It goes, as it was, into the project's `assemblies/edited/`
  folder, as `<plate>-edited-<n>.json`. No file there is ever written over, and none is counted as an assembly of the
  project. The output names the plate, the file and the reason, and `--json` has them under `kept`. For a plate from
  an earlier cad that cannot stand, cad cannot tell whether you edited it, so it is kept too, and the output says so.
- `cad plates --json` and `cad kit --json` give `kept`, `renamed` (an edited plate moved to a free name, as an object
  now has its own) and `off` (parts on no plate). A plate has `edited` where you edited it, `recheck` where it stood and
  was checked again, and `gap` where it was laid out with another gap than this run's.
- **Two parts of a plate too near each other are warned of** (`print.first-layer`), by `cad kit`, and by `cad plates`
  where it packs or checks a plate. The warning names both parts, how far apart they are and what the printer needs.
  Each part was looked at alone before, so two parts 0.04 mm apart passed. `cad check` of a plate still does that.

### Printed sizes that moved

- None.
