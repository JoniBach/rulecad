---
title: the machines' ring gears print with a rounder rim
bump: patch
---
### Printed sizes that moved

No file of the machines changed. Four of their parts hold a ring gear, and `@rulecad/gears` now draws a ring's rim to the
print tolerance, as many points as keep its flats within 0.01 mm of its circle, where it had 96 whatever its size (#881).
So these parts of `--machine arm` and `--machine leg` print with a rounder rim, in a workspace made afresh and in one
that takes that `@rulecad/gears` (volumes in mm3):

| Machine | Part | What moved | Volume | Reason |
|---|---|---|---|---|
| arm, leg | housing | The 62 mm rim of its fixed ring, 8 mm high: 124 flats where it had 96, their middles 0.010 mm inside the circle where they were 0.017 mm | 24912.36 to 24919.25 | A ring's rim keeps within the print tolerance of its circle |
| arm, leg | output | The 66 mm rim of its ring, 8 mm high: 128 flats where it had 96, their middles 0.010 mm inside the circle where they were 0.018 mm | 22872.28 to 22880.83 | As the housing |
| arm | upper | The 62 mm rim of the elbow's ring, as the housing's | 100096.44 to 100103.21 | As the housing |
| leg | thigh | The 62 mm rim of the knee's ring, as the housing's | 77415.36 to 77422.37 | As the housing |

Nothing else in them moves: each part's size, its teeth, its bores, its screws' holes and the faces that mate are where
they were, and every other part of both machines builds to the same file. The move is finer than a print shows, so a
part printed before fits one printed after.
