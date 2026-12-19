---
title: the beam solver's steps are solved as a band, with the moving bodies set apart
bump: patch
---

### Changed

- `equilibrium` (the beam solver under `simulate`, `lamina`'s physics and every large-deflection model) solved each
  Newton step as a banded matrix, but a moving body's unknowns couple to the ends of every beam fixed to it, wherever
  they fall in the numbering, so the band was nearly the whole matrix: a shuttle on eight leaves (939 unknowns) had a
  band of 937, a dense solve at every step. The bodies' unknowns, and any node's that a contact ties to another far
  along, are now solved apart from the rest (a bordered solve: the nodes as a band 5 wide, the few set apart as a
  small dense system); each answer is checked against the matrix, and solved whole as before if it falls short. The
  unknowns keep their numbers. That shuttle now takes 0.4 s rather than 1.3 s.
- `energyOf`'s `hessian` keeps only its entries that aren't zero, not a dense n × n array (7 MB a call at 939
  unknowns): `hessian.get(i, j)`, `hessian.add(i, j, v)`, `hessian.dense()` for the whole array. `hessian[i * n + j]`
  still reads, and `+=` still adds to, an entry, so an `extra` term written for the dense array works unchanged.
- `equilibrium`'s result has `band` and `border`: the widest band its steps solved and the most unknowns set apart.

**Upgrading:** results agree with the old solver's to within its own tolerance (the in-line launcher's rest states to
4 × 10⁻¹⁰ mm, its shot's speeds to 10⁻¹⁰ of themselves; a force in its findings may move in the last figure, 495.89
to 495.90 N). A cold in-line launcher build's physics fell from 1131 s to 1050 s on the machine measured: the rest of
its time is the contacts, mostly in the shot. Kept stages are made again once, as after any change to this library.
Code that read `energyOf(...).hessian` as a Float64Array (its `length`, or by index) still works; code that passed it
to something wanting a real typed array should call `hessian.dense()`. No printed size moves.
