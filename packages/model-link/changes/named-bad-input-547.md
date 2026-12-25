---
title: bad input named, readers documented
bump: minor
---
### Added

- The README shows how to read a model back: `partsOf`, `triangles` and `fromSTL`, and what the file writers add to a
  mesh as they mend it (#547).
- Three refusals carry a code for programs, listed in `@rulecad/model-link/codes`: `link.input`, `link.limit` and
  `link.stl`.

### Changed

- `fromParts([])` is refused; it gave a model of nothing, which made an empty link.

### Fixed

- `fromSTL` reads a binary STL with a few bytes of padding after its last triangle (under 50); it said "this isn't an
  STL file". A file that is larger than its count of triangles gives is refused with how many bytes are extra.
- `fromGist`, turned away by GitHub's hourly limit, says in how many minutes to try again; it always said a minute.
- `fromParts()` without its parts or a part's triangles, and `stl` or `threemf` given something that is not a model
  (a plain list of triangles, say), are refused with what to give, not with a TypeError.

Upgrading: nothing to change unless you made models of no parts. No link, file or printed size moves.
