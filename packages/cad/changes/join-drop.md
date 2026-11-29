---
title: join.drop predicts from the real frame, and skips beams held elsewhere
bump: patch
---
### Fixed

- `join.drop` (#365) took the beam a join hangs from as rigid on every frame, so on a real one its drop was out by
  a factor of two or more (an arm on a 400 mm post: 1.517 mm said, 2.933 mm in the frame's own solve), and writing the
  measured drop back stored a wrong join spring, marked measured, that then changed every join of that kind. Where
  the frame is solved on supports it is given, the drop is now the frame's own (the same figure `frame.deflection`
  gives for that load alone), and `cad measured` finds the spring from the same solve, by a bounded search that
  solves the frame again at each step, moving every join whose spring is the same rule (as the figure written back
  moves them all, so the next prediction is the drop read); a reading no spring can give is refused, saying why.
  Where no supports are said, the closed form is kept only where the beam the join hangs from lies along the bench, as on the joint rig,
  and the finding says it takes that beam as held along its length; elsewhere the drop is not predicted, and the
  finding says to give the frame's supports.
- A beam that something else also holds (a support or a foot on it, or a fasten, a fit or a joint between it and a
  part it does not carry) gets no `join.drop`: it is no cantilever from the join.

Upgrading: `join.drop` figures change on frames with supports, and disappear on propped beams and on frames with no
supports said other than the joint rig. A join spring stored as measured from an earlier write-back on a frame (not
the joint rig) stays as it was: measure it again. No printed size moves.
