---
title: a lamina's bodies are checked for strength in the shot
bump: patch
---

### Fixed

- `lamina.body` now checks each rigid body during the shot of a design that fires, as well as at each step of its
  planned motions. Before, a body was loaded only at the planned steps, so a part that strikes its stop as it fires (a
  pusher's lip on a stop, a disc on a nose) passed however thin it was: a pusher whose 0.6 mm lip strikes a stop half a
  millimetre past rest read 0.01% strain, from the hand drawing it back; it now reads about 21% in the shot, 2.5 ms after it
  lets go, and fails. The finding says when: 'in the shot from drawn, 2.5 ms after it lets go', and carries `shot:
  true`.
- The shot is read at the moment the most strikes each body, at the moment each thing that strikes it does so hardest,
  and at its end. A blow is often shorter than the 0.3 ms between the shot's frames, so the physics now keeps, for each
  moving body, its moment of most force between each two frames (`fire.peaks`).
- In the shot, only what strikes a body loads it (the finger on a trigger is checked in the steps before the shot), and
  the body's own mass pushes back as the blow stops it and turns it, so a blow is borne by the body's weight in motion
  rather than where it is held; a body on a guide (`parallelGuide`, `compoundGuide`, `foldedGuide`) and on no pin is
  kept from turning by the guide, which bears the blow's turn. The strain within a millimetre
  of where a blow lands is not read (the plate takes the blow on one point, where a real one spreads over the faces that
  meet), and how far a body bends in the shot is not set against its spring's travel. Without these, the 200 N blow of a
  disc on a solid pusher's nose read over the limit. Planned steps are checked as before.

For someone upgrading: a design that fires may now fail `lamina.body` where a part strikes its stops; thicken the part
the finding names, or let the springs bring it to rest rather than a stop. A shot's physics runs a little longer (a
measure of each body at each frame). No printed size moves.

In the kit's own examples (`examples/bench`, launcher): the flat launcher's pusher now fails in the shot, 8.0 ms after
it lets go, struck by the frame with 1934 N; the in-line launcher's shuttle, slide and sear fail in the shot. Both
launchers already failed other checks.
