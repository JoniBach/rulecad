---
title: EXAMPLES.md's quadruped and crawl now pass cad check as written
bump: patch
---

### Fixed

- Chapter 14 of EXAMPLES.md (a leg, then a quadruped on paper) gave a quadruped that `cad check leg/quadruped` and
  `cad check leg/crawl` failed. The outer screw at each end of each cross beam had its head under the hip housing's
  motor plate (17.7 mm³ of overlap), and the shin's bar turned into the knee clips' screw heads as the knee bent. The
  beams' screws are now 12 mm either side of the beam's middle (the side plate's `beam_y` and the beam's `screw_y`, were
  16 mm), and the shin has a ring groove in its bar's face over the clips' heads. The chapter's figures for the trot
  and the crawl are those the check gives now.

For someone upgrading: printed sizes move. If you built the chapter's quadruped, print the side plates, the beams and
the shins again. Nothing in the cad command changes.
