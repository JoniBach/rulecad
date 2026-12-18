---
title: parts meeting at a corner on a surface are no longer measured as overlapping
bump: patch
---

### Fixed

- `cad check` asks @rulecad/fit whether two placed parts run into each other, and fit counted a corner lying exactly
  on the other part's surface as inside it: a lid the exact size of its cavity, or a pin resting on the floor of a
  hollow, could be measured as an overlap of 0 mm³. Fit now calls that a touch, and the overlaps `cad check` remembers
  between runs (`.cache/overlaps.json`) are measured afresh once, so no answer from before is kept. Assembly checks with
  nested parts or long flat panels are also much quicker. Where such a pair was a fit with a range, its gap and
  verdict stay the same but the point it is shown at can move (in the kit's arm example, the elbow motor in its plate's
  pocket).

Upgrading: nothing to change. The first check after upgrading measures each pair's overlap again; no printed size
moves.
