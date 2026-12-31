# Assemblies: fits, screws, pins and things that move

Notes for AI agents on assemblies (parts put together, checked where they meet), from `npx cad agents assemblies`.
They add to AGENTS.md. EXAMPLES chapter 3 puts a lid on a hinge with joints and poses, and EXAMPLES chapter 15
screws a bracket on; the cad reference's topic pages "Joints and poses" (docs/joints-and-poses.md) and "Screws,
pins and magnets" (docs/fasten.md) say the rest.

## Writing an assembly
- Make one with `npx cad new <project>/<assembly> --assembly`, which puts the project's printer in its `uses` as
  `printer`, so ranges can read its rules (`printer.fit`). Change it with `npx cad add
  fit|joint|item|beam|pose|fasten|join|guide|load …`, `npx cad set <project>/<assembly> x1.at=… joins.0.kind=…`,
  `npx cad move` and `npx cad remove`, never by hand: they keep the file's layout and refuse an edit that the next
  `cad check` would refuse, naming why, with the file and the place in it, and writing nothing: a name that is not
  there (an item, a part, a beam, a joint, the project's object or variant), a number the check cannot read (a rule
  its set does not have, or a set the assembly's `uses` leaves out), a value outside its field's bounds, and what the
  build's own first steps refuse (a guide's stretch past its beam's end). The checks that need the parts built
  (overlaps, gaps, screws) are still `cad check`'s: run it after.
- A pose takes its name as `--name open` or `id=open`. `--dry-run` shows an edit, and `--json` gives what changed and
  the checks. `cad remove` refuses to take out what other entries name and lists them; add `--with-refs` only once
  the person agrees those go too. Change a project's own fields with `npx cad set <project> material=PETG`.

## Fits
- To check how parts go together, make a `fit` assembly with the thing it fits as a `reference` object, and `fits`
  with ranges from rules. An overlap or gap outside its range is a finding: report it with the numbers, and never
  widen a range to make it pass without saying why.
- A part is named in fits as `<item>.<part>`; an object that returns one unnamed shape has one part, `body`.
- Build bigger things from checked assemblies used as items, rather than placing their objects again.
  Change a size inside one with the item's `set`, by the item inside and its variable: `"set": { "foot.w": 16 }`.
- A part built around another (a case around its board) reads it: `"uses": ["macropad/pcb"]`, then `pcb.board_w` and
  `v.pcb.board_holes`. Never copy another object's numbers by hand. The enclosures note has more
  (`npx cad agents enclosures`).

## Screws, pins and magnets
- **A screwed joint is a `fasten`**, which knows the screw:
  `{ "screw": "M3 cap", "through": ["bracket"], "into": "base", "at": ["bracket.h1", "bracket.h2"] }` (anchors on the
  holes' axes), or `"holes": "bracket.body"` to use the part's own holes; `npx cad add fasten …` writes it. Draw each
  part's holes with `v.fixings` (a clearance hole where the screw passes, a pilot, insert or nut seat where it ends),
  and name the screw by thread and head with no length: the check chooses one. It reads the holes from the parts as
  drawn: one axis through the stack, a clearance hole in each part passed, a pilot, insert or nut at the far end, the
  length chosen from what is sold, thread engaged, the seat under the head and the key's way to it, and `cad list`
  counts the screws. `fasten.stack` fails where the parts do not meet along the screw (a part placed wrong: move it,
  never lengthen the screw), and `fasten.wall` warns where too little plastic is left round the far hole (move the
  hole in or thicken the part). Report what it finds with its numbers, and fix the part, never the relation, to make
  it pass. `cad order` gives the order the screws go in and the key that turns each.
- A board screwed into its case is a `fasten` too, through the board's own mounting holes:
  `{ "screw": "M2 cap", "through": ["pcb"], "into": "case", "holes": "pcb.board" }`, into bosses the case draws with
  `v.fixings.insertBoss('M2', ...)` under `v.pcb.board_holes`.
- What holds parts with no steel screw is named in the fit's `fastener`, never typed in a note:
  `{ "pin": "snap pin 4x6", "count": 2 }`, `{ "pin": "dowel 3x12", "fit": "press" }`, or
  `{ "magnet": "disc magnet 8x3", "count": 2, "load": 10 }`, with the holes or pockets drawn by
  `v.fixings.pinHole(...)` and `v.fixings.magnetSeat(...)` under the same name. `cad check` then finds and checks them
  and `cad list` counts them. A bolt to print is a fasten's screw with the word printed (`"M8x20 hex printed"`). Snap
  pins live in `v.fixings` (`v.flexures.snapPin` still draws the same pin); snap hooks and ratchets stay in
  `v.flexures`.
- A fit with `"fastens": true` is for what holds parts without screws (pins, a press, a clip). An older assembly with
  a holes fit (`{ "holes": "pcb.board", "into": "case.body", … }`) and a fit that fastens the same parts gets a
  `fasten.suggest` note from `cad check`: `npx cad add fasten <project>/<assembly> --from-fits` puts the fasten in
  their place. Check it after, and report what changed.

## Things that move
- Things that move are one assembly with joints and poses, not a copy per position: give the objects anchors, join
  them with joints, name the positions in `poses`, and run `cad check --sweep` to find where parts collide on the way.
- Gears that drive each other are a joint's `mesh` or a `planetary`: the gears note (`npx cad agents gears`).
- A big assembly that `cad show` can't put on a screen gets `display` inputs in its objects' .json, used for the
  on-screen copy only (`{ "smooth": 24, "legend": "" }`: fewer segments, no legends); checks, exports and links use
  the real values.
