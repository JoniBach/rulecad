# Mechanisms printed flat

Small mechanisms printed in one piece, on their side, each checked as it would behave: its flexures as beams that bend
as far as they bend, its parts touching, a hand driving it through its sequence (`@rulecad/flexures` lamina). They test
the system on the way to the disc launcher.

- **`key`: a key with a tactile click.** A stem on a tapered two-leaf guide; a bump on its side rides past a bump on a
  rounded click leaf. Its force rises to 1.48 N, then falls 29% as the bumps pass: the click. Every flexure stays
  within its strain limit, with its real peak checked by finite elements, and is stopped by the frame before it
  breaks. Its check warns of two things still to put right: the stem has an arm narrower than 3 mm tied on at one end
  only, which bends under load, and pushed 1 N across the plane (a finger 15° off it) the stem moves 0.56 mm out of
  the plane, more than the print gap, as nothing traps it across the plane yet. `npx cad check mechanisms/key`,
  `npx cad animate mechanisms/key`.
- **`wave`: a wave spring.** Legs across, joined by round U-bends, squashed in a channel by a plunger. Pressed 8 mm it
  takes 0.49 N; its real peak strain is at the bends, 0.85% by finite elements (1.7 times beam theory); ledges in the
  channel stop the plunger before its limit. Pressed past solid, its legs meet and its force climbs steeply: the
  physics checks a flexure against itself. The spring printed blasters use along their barrels. Its check fails two
  ways the kit has learned to see since (December 2026): nothing traps the plunger across the plane, so a push 15°
  off it lifts the plunger right out (`lamina.across`), and the spring brushes the frame on its way to pressed
  (`lamina.room`). It needs a bridge over the plunger and more room at the bends.
- **`latch`: a push-push latch, not working yet.** A pin hangs from a plunger on a soft leaf and runs round a
  heart-shaped track. Press once and it should hold; press again and it should come home. It doesn't hold yet. A heart
  track is a loop the pin runs all the way round, so the heart in the middle can't join the frame anywhere in the plane:
  in one flat layer it prints loose. Real push-push latches cut the track as a groove, with the heart held by the
  groove's floor. Lamina needs parts at different heights (a floor under the track, the pin riding above it) before
  this one can work: limit 1 in [LIMITS.md](../../../LIMITS.md).
