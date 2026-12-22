---
title: The README says where the KiCad tests run
bump: patch
---

### Changed

- The README says that the files `kicadFiles` writes need KiCad 9 or later, and that pcb's tests of KiCad's
  design-rule check and fab files skip in the ordinary test runs (no KiCad there) and run in a CI job of their own
  with KiCad 10 installed. Documentation only: no code or printed size changes.
