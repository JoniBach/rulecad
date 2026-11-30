---
title: laminas check the strength of every rigid body under what pushes on it
bump: minor
---

### Added

- `lamina()` gives a `lamina.body` finding for each body. The physics moves a body as one rigid piece, so a catch whose
  hook lip bent past where it yields, or a trigger that flexed instead of its spring, passed every check. Each body is
  now an elastic plate as tall as the print, held where its flexures and pins meet it, loaded by what touches it and
  by the hand at the moment of each step the most pushes on it. Its peak strain over the material's limit fails; a
  body that bends more than a quarter of its spring's travel (and more than 0.05 mm) warns. With the physics off, each
  body says its strength is not checked. Where a member is too thin for the body's grid (a thin lip on a large body),
  its strain is read again on a finer grid round it. The plates are a stage kept between builds. `check.body: false`
  turns it off.

Upgrading: existing lamina designs gain a `lamina.body` finding per body, and thin catches, lips and arms that passed
may now warn or fail: thicken them where the finding says, or round the corner they bend at. A build on a cold cache
takes a little longer. No printed size moves.
