---
title: motors takes its small helpers from @rulecad/fixings, as frames does
bump: patch
---

### Changed

- Motors kept its own copies of the small helpers fixings and frames also use (how a number or a value is said in a
  message, the edits between two names, how far a cutter starts outside a face). They now come from one module in
  @rulecad/fixings. Messages say the same, but that a value over 80 characters is cut short with "...", as in fixings
  and frames, so a whole rule set handed in by mistake is not printed back.
  **Upgrading:** nothing to do. No check's verdict and no printed size moves.
