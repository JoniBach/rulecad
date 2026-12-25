# Limits of the libraries that the examples work round

Each of these is something an example does a longer way because a rulecad library cannot yet do it the short way.
Each line says what the library would need, so it can be opened as an issue as it stands; when one is put right, take
its line out here and the workaround out of the example.

1. **`@rulecad/flexures`: a lamina's parts all lie at one height.** A mechanism with a floor under its track, or a pin
   riding over one, cannot be described or checked, so a push-push latch cannot hold. Wanted: parts at heights of
   their own, that touch only where their heights meet. Worked round in
   [`mechanisms/latch`](bench/projects/mechanisms/README.md).
2. **`@rulecad/flexures`: shaping a spring takes many minutes.** The slide's spring took 1046 s, so its shape is
   worked out once and kept as a source file (`objects/inline-slide.mjs`), to be made again by hand after a change.
   Wanted: shaping quick enough to run in a build, or its result kept by the job it was shaped for. Worked round in the
   [launcher](bench/projects/launcher/README.md).
3. **`@rulecad/pcb`: the autorouter's result hangs on tenths of a millimetre.** A part moved by 0.1 mm can take a
   layout from passing to dozens of errors, so the board is laid out by trying places. Wanted: routing that comes out
   as well for a small shift, or a search over small shifts that keeps the best. Worked round in the
   [thin module](thin-picro/README.md).
4. **`@rulecad/cad`: joining solids can tilt a sloping face a little.** A gable drawn at exactly 45° can come out
   flatter than the 45° that prints without support, so the guitar's are drawn 1.05 times as steep. Wanted: a boolean
   that leaves a flat face at the slope it had, or a support check that allows for its rounding. Worked round in
   [`showcase/guitar`](bench/projects/showcase/objects/guitar.json) (its `steeper` variable).
5. **`@rulecad/flexures`: a ratchet's pawl is not checked through the ratchet's turn.** The tensioner's pawl sits on
   the ratchet where it was set by eye, and the check allows it into the teeth. Wanted: a pawl solved as a flexure, in
   contact, as each tooth passes, which would also place it. Worked round in
   [`gears/tensioner`](bench/README.md#the-strap-tensioner).
