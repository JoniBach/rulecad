# Flexures: parts that move by bending

Notes for AI agents on flexures (springs, snaps, hinges with no pin, mechanisms printed flat; `v.flexures`, from
@rulecad/flexures), from `npx cad agents flexures`. They add to AGENTS.md. EXAMPLES chapter 7 draws a leaf spring
and a block that flicks, printed flat, and plays it with `cad animate`.

- A part that moves by bending (a spring, a snap, a hinge with no pin) is a flexure from `v.flexures`: drawn flat, so
  it bends within its layers; give its thickness in whole lines (`printer.line`), and check its strain at the travel
  against the material's limit with `v.flexures.printable({ thickness, width, travel, material, model }, printer)`:
  every library's `printable` takes a model (or a part's figures) and the printer, and gives findings.
- PLA creeps held bent and fatigues; PETG or nylon for springs.
- A mechanism printed flat is one `v.flexures.lamina({ ... })`: a ground, bodies, joints between them (a `leaf`,
  with its length, thickness and fillet), states and a sequence. Its checks come out with the print checks: it prints
  free, its sequence is clear, and a hard stop catches the leaf before its strain limit. `npx cad animate
  <project>/<object>` writes the sequence as an animated SVG in `.preview/` and a page that plays it with the force on
  each step: look at it.
- The gap that prints apart (`printer.print_gap`) is the printer's estimate until a test print measures it: the
  check warns that the design rests on it, and `cad measured` settles it (the measure note,
  `npx cad agents measure`).
- Snap pins are drawn by `v.fixings` (`v.flexures.snapPin` still draws the same pin) and named in a fit's
  `fastener`; snap hooks and ratchets stay in `v.flexures`. The assemblies note says how a fit names them.
- The launcher in `examples/bench/projects/launcher` is the same idea at full size: a flooded frame, catches, a
  trigger, and a shot.
