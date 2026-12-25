---
title: An address past a beam's end is refused with its figures
bump: patch
---

### Changed

- `beamAnchor`'s refusal of an address past the beam's end carries `past: { address, beam, length }` beside its code
  (`frames.fit`), so a caller can say it its own way without taking the words apart.
- Three faults the frame check stops on (a load it finds no point of the frame for) carry the code `frames.fault`.

Upgrading: nothing to do. The words are as they were. No printed size moves.
