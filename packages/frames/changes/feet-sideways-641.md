---
title: The README says feet are judged with the frame's side push, and how bought feet are judged
bump: patch
---

### Changed

- The README's account of `footAt` now says that cad's check judges each foot under a frame at the largest reaction
  over the frame's load cases with its side push included, matches a foot placed by a point to the support nearest it,
  and judges a bought levelling foot against its rule set's `allowable_load`. No code changes here.

For someone upgrading: nothing to do. No printed size moves.
