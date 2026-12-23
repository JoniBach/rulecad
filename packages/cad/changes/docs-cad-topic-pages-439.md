---
title: the reference split into topic pages
bump: patch
---

### Changed

- The README is now the command reference: a table of every command, what it is for and where to read more, then a
  short section on each part of a design. What an assembly can hold has topic pages of their own in `docs/`, shipped
  with the package: fits and placing, screws, pins and magnets, joints and poses, motors, gaits and drives, frames
  (beams and joins, the frame solved, a frame from a size, building it, guides), how designs run (the library, the
  engines, the sandbox, trust) and optimised parts. Each is linked from the README and built into a page of the docs
  site, under the cad page (#439).
- Links into the README's old long sections (`#screwed-joints-fasten`, `#beams`, `#sandbox`, `#optimised-parts` and
  the rest) still land on a section of that name, now a short one that points on to its page.
- Paragraphs over about 600 characters are broken into paragraphs or lists of one idea each.
- The tutorial ends on a new guide, "Your own part" (on the docs site, and `docs/guides/your-own-part.md` in the
  repository): shapes, a screw's hole from `v.fixings`, rounds, chamfers and a fit to another part, each step a file
  and a command, replayed by the tests as written.

Upgrading: nothing to change; no printed size moves and no finding changes.
