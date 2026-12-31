---
title: the push across the plane finds the worst place on a part, not only its farthest corner
bump: minor
---

### Fixed

- `lamina.across` pushed a moving body across its plane at the one corner farthest from what holds it, and a corner a
  little nearer was not tried, though it can be far softer. A bar with one end in a guide read 2.04 mm, a failure, with
  its ends as far, and 0.37 mm, a warning, with the guided end a hundredth of a mm farther. It is now pushed at every
  corner of the hull of its outline, and the worst is what is said (#1127, #1148). So a small change of a part's size
  makes a small change of the figure, and the figure is the same wherever the outline begins, whichever way round it
  runs, mirrored or turned.
- Where a guide or a bridge holds the body with play, a push between two corners can move it further than one at either:
  a plate in a guide read 0.52 mm at a corner of its end, and gives 0.67 mm at the middle of it. The hull's sides are
  then looked along too, to a hundredth of a mm. A push further in can still be a little worse: 1.5% was the most found
  over thousands of parts drawn at random, and it is not looked for.
- A push on a body held with play now always settles on its answer. About 4 in 100 of those tried on parts drawn at
  random did not: which holds bore changed for ever, and the figure was whatever the last round gave, one 24 mm
  where the body moves under 1 mm. So a figure can also go down: a bar on a leaf at its middle, with a guide to one
  side, read 15.19 mm and gives 4.56 mm.
- **A mechanism that passed this check can now warn or fail**, where the place left out was the softer one. A round part
  on the tip of a leaf is the plainest case: held at its edge, it is softest at its sides, which twist the leaf, not at
  its far end (a disc 24 mm across read 1.7 mm and gives 6.7 mm). Trap the part across the plane with a guide or a
  bridge, or stiffen what holds it.
- `at`, in the finding, is the place that gave the figure: a corner, or a point between two. Where two corners give the
  same, it is the one to the left, then the lower. A point between two corners can lie over a hollow in the outline,
  between a fork's prongs, say, where there is no part to push on. It stands for a push shared by the two corners, which
  moves the body as far, and the finding's words now say so.
- The flexures between the bodies are now solved for once in the check, not again for each push, so the added pushes
  cost little on the bench's designs.

### Figures that moved

- The kit's own key (`mechanisms/key` in the bench): 0.70 mm out of the plane, and was 0.56 mm. It warned before and
  warns still. Six parts of the bench's unfinished designs, which failed before and fail still, read more: the in-line
  launcher's slide 5.44 mm for 3.04, its sear 4.46 mm for 4.13, and four others up to 0.13 mm more.

### Printed sizes that moved

- None.
