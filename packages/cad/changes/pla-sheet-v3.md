---
title: the guides and the test coupons follow the newest edition of PLA's data sheet
bump: patch
---

### Changed

- The worked examples and the pages on frames give PLA's figures as the `pla` set now has them: 35 MPa along its layers
  and 31 across them (they were 39 and 35), and 2,580 MPa of stiffness (it was 2,680) (#1101).
- The coupons `cad coupons` writes say what to expect of PLA by the same figures: the pull bolt breaks at about 30 kg (it
  said 38), and a press stretches a magnet pocket's wall to 23.7 or 31.6 MPa against 35 (it said 24.6 and 32.8 against
  39).

No printed size moves in the coupons.

Upgrading: nothing to change in cad. The new figures reach a workspace when you take the new set, with `npx cad rules
update pla`: PLA parts near their limit may then newly fail, as the note of `@rulecad/rules` says.
