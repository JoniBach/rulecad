---
title: print checks cached
bump: patch
---

### Fixed

- Every `cad check` and `cad release` sliced the part again for its print checks (islands, overhangs as sliced, the
  first layer), even when nothing had changed: on a warm check of the starter soap tray that was about half the time,
  and seconds on a tall or large part. printcheck's findings are now kept in `.cache/print/`, by the build, the parts
  checked, the printer's values and printcheck's version and code, and a check of a part that has not changed reads
  them back: a warm check of the soap tray went from about 2.2 s to about 1 s. A changed printer value, an edit to the
  part or a new printcheck checks again; `CAD_NO_CACHE=1` checks afresh. The checks of parts printed in place still
  run every time.
- `cad check --json` says which it was: `"refs": { "print": "print checks: cached" }`, or `"print checks: sliced"`.

For someone upgrading: no finding changes and no printed size moves; `.cache/` holds one small file more per part
checked.
