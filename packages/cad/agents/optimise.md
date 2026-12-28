# Optimise: parts shaped by their loads

Notes for AI agents on optimised parts (a part whose layout a solver finds from its loads), from
`npx cad agents optimise`. They add to AGENTS.md. EXAMPLES chapter 5 optimises a part and analyses it.

- For a flat part that carries load (a lever, a bracket, a pedal arm), describe it as a problem in `problems/`: the
  space it may fill, the bosses to keep, the holes to avoid, the supports and loads (in newtons, each in a case), the
  material's rule set. `npx cad optimise <project>/<problem>` and **look at the picture** in `.preview/`.
- A design reads the result through a `problem` variable and builds it with `v.shapes.optimisedOutline(...)`. Add an
  `analysis` to the object so `cad check` reports its stiffness; report those numbers with their load and material.
- Solid parts (brackets, joints) are 3D problems: regions with a z, a named part as the space if it helps. Set
  `"overhang"` to the way up it will print, so the result needs no supports, and give horizontal bosses and holes a
  `teardrop` (`"down"`, `"up"`). Draw the part as it prints; if that isn't the problem's frame, give its `analysis` a
  `rotate` and `move` back. Build with `v.shapes.optimisedSolid(...)` and `"engine": "manifold"`; look at the four
  views. The result is made printable before it's drawn (hanging cells emptied, tips lifted, loose bits dropped), but
  a kept region is never emptied: if `cad optimise` says part of one has nothing holding it up, give the part more
  material to stand it on, or keep less. `cad check` tests the part for one piece and nothing starting in mid-air.
- Before reporting numbers for a final shape, verify them: give the `analysis` a smaller `cell` (solids: about a
  third of the problem's) and check it has settled (`fea.settled`: the stiffness, and with `min_safety` the peak
  stress too). Report the verified numbers, the safety factor, and where the peak stress is. When `fea.strength` says
  the peak is beside a support or load, report the peak away from them as well, and say the factor is for the one
  beside it; a `fea.coarse-stress` warning means the peak's member is too few cells thick: check on smaller cells.
  A `fea.strength` warning that the part is predicted to break (a factor under 1) is a finding to report and put
  right: a stronger part there or a smaller load, then a `min_safety` to hold it to; never a load lowered to pass.
- For a part that must not break (a lever, a pedal), give its problem a `"stress"` limit (the material's strength
  over a safety factor) instead of a `"volume"`: the lightest layout under it. Then verify it on finer cells.
  Add `"robust": true` so it holds made a little thin and a little thick too (`cad optimise` prints both copies'
  peaks); a mechanism with `"robust": true` and a `"strain"` limit is optimised under the limit, but can still end
  over it at its surface: keep its push under the one `cad optimise` prints, and mind its warnings.
- A mechanism must come out in one piece: `mechanism.joined` in `cad optimise --json`. When it is false, set the
  problem's `"cell"` to `mechanism.finer` and run it again, with a smaller `"filter"` too where the warning says so. Do
  not build from it or report its push until it is true. `mechanism.loose` lists loose pieces, with their places: when
  `joined` is true they are chips, so cut them out of the part and check it with `cad check`.
  When `mechanism.barelyMoves` is true it does not do its job: say so, and do not report it as working.
- Mark a problem `"critical": true` if the part could hurt someone if it broke. Say plainly that the analysis is a
  design aid and the material values are data-sheet figures: such a part needs testing, recorded under
  `"verification"`, not just a check.
