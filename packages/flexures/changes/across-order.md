---
title: the push across the plane is at every corner that is as far, and the worst is said
bump: minor
---

### Fixed

- `lamina.across` pushes a moving body across its plane at the corner farthest from what holds it. Where two corners were
  as far, it took one of them by where the outline began, or by a last bit of rounding, so the same shape could give two
  figures and the softer corner could go unsaid. It now pushes at every corner that ties, to 0.01 mm, and gives the
  worst. The figure is the same wherever the outline begins, whichever way round it runs, mirrored or turned (#1127).
- **A mechanism that passed this check can now warn or fail**, where the corner left out was the softer one. The figure
  never goes down. A round part has many corners that tie: one tried read 1.65 to 2.95 mm by how finely it was drawn,
  and reads 2.95 mm each time now. Trap the part across the plane with a guide or a bridge, or stiffen what holds it.
- The flexures between the bodies are now solved for once in the check, not again for each push, so the corners it adds
  cost little. On the bench's designs the check takes less time than it did.
- `at`, in the finding, is the corner that gave the figure. Where two give the same, it is the one to the left, then the
  lower.

### Figures that moved

- The kit's own key (`mechanisms/key` in the bench): 0.70 mm out of the plane, and was 0.56 mm. It warned before and
  warns still. Four parts of the bench's unfinished designs, which failed before and fail still, read up to 0.03 mm
  more.

### Printed sizes that moved

- None.
