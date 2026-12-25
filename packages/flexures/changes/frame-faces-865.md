---
title: the frame finding names each face a part pushes on
bump: patch
---
### Fixed

- `lamina`'s frame finding (`lamina.frame`) names each face of the frame a part pushes on, whichever way the faces
  point (#865). It told faces apart by the way each was pushed, to a quarter turn, so the two faces of a V-notch whose
  pushes were under a quarter turn apart were named as one push, their sum: a wedge pressing 26 N on one face and 28 N
  on the other read "wedge pushing 47.09 N on one face of the frame". A face is now told by where it is as well as by
  the way it is pushed, so that reads as two pushes, 28.10 N and 26.14 N. Only the words and the finding's `loads`
  list change: the frame was loaded on each face all along, so how far it bends, and whether it passes, are as they
  were. No printed size moves.
