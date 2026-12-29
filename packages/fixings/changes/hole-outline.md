---
title: a hole whose roof comes to a cut point is read as the hole it is
bump: patch
---

### Fixed

- A teardrop hole's point can be left as three corners under 0.001 mm apart where two shapes were cut. The joint check
  could then miss the hole, and with it a nut's seat: the nut was drawn turned, and `cad check` said it overlapped the
  part. manifold-3d 4 leaves more such points than version 3 did. An edge that short now counts as one point (#1049).

### Printed sizes that moved

- None.
