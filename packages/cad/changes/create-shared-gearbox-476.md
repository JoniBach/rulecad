---
title: EXAMPLES chapter 12 no longer says a rule set holding words cannot be read through uses
bump: patch
---

### Fixed

- EXAMPLES chapter 12's `rules/arm.json` said of the endstop's screw spacing that `endstop-10t85` could not be read
  through `uses` because the set holds words among its figures. It can: `@rulecad/variables` reads such a set, its
  words as text. The note now says so; the figure and the chapter's arm are unchanged.

Upgrading: nothing to do; no printed size moves.
