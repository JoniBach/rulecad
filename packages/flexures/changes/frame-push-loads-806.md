---
title: the flat-mechanism frame check loads the frame only where a push truly bears on the print
bump: patch
---

### Fixed

- `lamina.frame` put a push on a fixture (another layer's wall, which the physics sees but the print leaves out) on
  the nearest printed frame when that lay within 12 of the plate's cells, so the frame was loaded with a push it never
  takes, and the warning that followed advised rooting a flexure that was not there. A push nearer a fixture's
  outline than the printed frame's is now left out, and the finding names what pushes there (`fixtures`).
- `lamina.frame` loaded a part that touches the frame in two places at once, in a step (a wedge pressed between two
  faces), with the two pushes summed at their push-weighted middle: the sum all but cancels, and the middle can fall
  between the faces, where there is no frame. Each face is now loaded on its own, where it bears, as the shot's blows
  already were; the finding lists each face's push ("wedge pushing 24.05 N on one face of the frame, wedge pushing
  20.83 N on one face of the frame").
- `lamina.frame` measured a flexure's push off the face it bears on less half its thickest beam, not half the beam
  that touches, so a tapered flexure's push that was off the frame could read as on it. It now takes the touching
  beam's own half thickness.
- The warning for a load moved onto the nearest frame now says what to do by kind: root a flexure in the frame; draw
  the frame out to where a push bears, or give the part it bears on as a fixture.

**Upgrading:** frame findings may change: a design with fixtures near its frame loses pushes that were put on the
frame, and a part wedged between two faces now pushes each, so its frame may bend more (and close a gap it did not
before). No printed size moves. In the kit's own examples, the flat launcher's 636 N blow of the pusher on the
barrel's roof (a fixture) is no longer put on the rail 4.70 mm below it: its warning that the push lands where
there is no frame is gone (taken off `examples/expected-findings.json`), the frame finding names the pusher's push
on a fixture as left out, and the most the frame bends falls from 3633 mm to 1697 mm (the rail's own 568 N blow
stays). Its frame still fails as before (it closes 0.27 mm onto the disc 9.9 ms into the shot). The other launchers
and flat designs (inline, key, latch, wave, tray, action) give the findings they did.
