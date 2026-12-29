# Frames: a frame from a size, and the lightest profiles

Part of [the `cad` reference](../README.md): a frame asked for by what it must hold, and the lightest profiles that
pass its checks.

<!-- contents -->
**Contents**

- [A frame from a size](#a-frame-from-a-size)
- [The lightest profiles](#the-lightest-profiles)
<!-- /contents -->

## A frame from a size

A frame can be asked for by what it must hold, at the top of an assembly, in place of its beams:

```json
"frame": { "kind": "box", "inside": [300, 300, 350], "profile": "2020-misumi-hfs5", "join": "blind", "feet": "levelling" }
```

Before anything else is worked out, it expands into beam items placed by their ends, joins between them, a fitting
on every end no join covers, and any panels and braces asked for: everything after (the joins' operations and
screws, the cut list, the frame checks, the build page) sees a hand-drawn frame. `cad check` says what it made
(`frame.generated`: the kind, the inside and outside, the beams by length, the joins and the ends).

- `"kind"`, one of:
  - `box`: four upright beams `z1` to `z4`, and a ring of four at the bottom and at the top
  - `portal`: two legs and a beam across their tops, in the x-z plane. It lies in one plane, so on its feet alone it
    tips over out of it: it is refused by name until `"supports"` says its feet are held down, as
    `"supports": { "z1.a": "fixed", "z2.a": "fixed" }` for a portal bolted to a bench or a wall
  - `table`: four legs and a ring at the top
  - `gantry`: a box without its two top beams across, and a beam `g` lying across the two top side beams, sliding
    along them on the joint `gantry`, with the poses `gantry-front` and `gantry-back`
  - `shelf`: a box with `"shelves"` rings between (default 1), spacing its height into equal clear bays

  Beams across x are `x1`, `x2` .., along y `y1` .., by ring from the bottom. The frame's outside starts at the
  origin.
- `"inside"` is the clear volume it encloses, `[width, depth, height]` in mm; `"outside"` is the volume the whole
  frame must fit in, its feet and end caps with it, so its beams come out smaller by what those add (refused on castor
  plates, as only the castor's top plate is drawn).

  Give one, as numbers. A portal takes `[width, height]`. `cad frame` says the whole frame's size, its feet and caps
  fitted, beside the beams'. A table's height is the clear height under its ring, a gantry's under its side beams.
- `"profile"`: one square profile for every beam (2020, 3030, 4040 ..). A profile of two cells (2040) is refused:
  its beams would face differently by how they lie.
- `"join"` sets the corners, as a kind or `{ "kind", "fitting", "screw", "nut", "estimate" }`. With a join against a
  face (`blind`, `end-tap`, `bracket`, `gusset`, `hidden`, `anchor`) the upright beams run through, top to bottom, and
  every other beam butts against their faces, so it is shorter than the outside span it closes by the profile's width
  at each end.

  With `cube` every beam butts into a corner node and is as long as the inside it bounds. A box round 300 x 300 x 350
  in 2020 has uprights of 390 mm and eight beams of 300 mm (with no feet: printed feet raise the bottom ring, below);
  in 3030, uprights of 410 mm and the same 300 mm. Where an end has several bores, a blind or end-tap join screws into
  the threaded one in the middle.

  A printed fitting (`"fitting": "printed"` on `bracket` or `gusset`) sits on nuts that go in through the slot's
  opening: every butting beam is shut at both ends by its joins, so a nut that slides in from an end could not reach
  its place. It takes the first of `drop-in`, `roll-in`, `hammer` and `t-bolt` the kit has for the profile's slot
  (drop-in on MISUMI's 2020, roll-in on item's 4040); `"nut"` names one of them, and `slide-in` is refused.

  A printed gusset lies on the face of its upright that looks out of the frame (its join's `"face"`), so it never
  lands where the corner's third beam butts. A join the kit cannot build is refused by name, saying what is missing:
  `cube` (its three-way corner comes with a later release), and `bracket`, `gusset`, `hidden` or `anchor` with no
  fitting (a printed one, or a bought set by name).

  `"estimate": true` (`cad new ... --estimate`) makes it all the same, each join warning `join.fitting` that no
  fitting is drawn, as a hand-drawn join does. A join that holds by slots is refused on a profile with none (a tube, a
  bar, an angle), and a blind or end-tap join on an inside too narrow for the taps at both ends of its butting beams
  (37 mm in 2020).
- A gantry's outside height is its inside plus three widths: the two rings and `g`, which lies on the top side beams
  between the uprights' tops, its top level with theirs.
- `"feet"`: `foot`, `levelling` or `stacking` (printed), a bought foot's set by name, or a printed castor plate,
  `{ "kind": "castor", "holes": [100, 40], "thread": "M6" }` (the castor's bolt holes' spacing and bolts from its
  maker's drawing, and `"top"`, its top plate's thickness, 3 mm where left out, an estimate), under the upright beams'
  lower ends; `"castor"` alone is refused, naming holes and thread.

  Each castor's top plate is an item under its castor plate (`foot-z1-castor`), as thick as `"top"` and drilled at
  `"holes"`; the wheel under it is not drawn. A `fasten` bolts it to the plate with four bolts, their nuts and the
  washers their seat on the plastic needs, so `cad check` holds those bolts to their length (`fasten.length`), the parts
  they pass (`fasten.stack`) and the key's way to their heads (`fasten.access`) as any other screw, and `cad list`
  counts them.

  The castor plate's `fitting.seat` finding gives the torque to tighten them to.

  A printed foot, levelling foot, castor plate or stacking foot is screwed into its upright's end: the end is tapped as
  the foot's model says (an M5 tap 18.5 mm deep in 2020) and a `fasten` holds it (an M5x16 cap screw), so the tap is on
  the sheet, the screw on the list and its step in the build.

  Where the join drills the uprights (`blind`, `end-tap`, `hidden`, `anchor`: an access or clearance hole at the
  bottom ring's centre line), the bottom ring rises up the uprights by the tap's depth, so those holes stand clear of
  the tapped end: the box above has uprights of 350 + 2 x 20 + 18.5 = 408.5 mm, its inside still 300 x 300 x 350.

  A levelling foot's pad is printed beside its body (`cad plates`, `cad list`) and screwed in by hand. `"caps"`: the
  other open ends take printed end caps (`true`, the default), a bought end cap's set by name, or nothing (`false`,
  and `join.end` names them).
- `"braces"`: the upright sides (`front`, `back`, `left`, `right`) whose corners are stiffened against racking: each
  corner of that side keeps the join asked for and gains a printed corner bracket beside it, on drop-in nuts, so
  bracing a side only stiffens it (where the join is a printed bracket already, that bracket is drawn braced; a
  bracket join that is bought, or not chosen yet, is refused with braces).

  `"panels"`: `{ "sheet", "thickness", "sides" }`, one sheet over each side named (every side with a bay by default),
  on drop-in nuts.
- Refused by name, before anything is built:
  - no size, or both;
  - a size that leaves no room for the beams, or a profile that is not square;
  - a join no generator arranges (mitre, splice, pivot, a printed node), or a blind join on a profile with no bore in
    its ends;
  - a blind or end-tap screw that does not pass between the slot's lips (M12 in the 10 mm slots of MISUMI's and
    Bosch's 4040), an end-tap join whose clearance hole across the post is wider than the slot's opening (below), or a
    blind join's head that does not fit under them (Bosch's 2020: an M6 button head 3.3 mm high under 3 mm lips);
  - a printed fitting or a brace on a slot the kit has no nut for that goes in through its opening (item's 3030,
    MISUMI's and Bosch's 4040);
  - feet with cube corners on a box, a side with no bay, and an item of the assembly's own with a name the frame gives.
- `"frame"`'s other keys (`supports`, `limit`, `rack` ..) still say how it is solved.

`cad frame <project>/<assembly>` prints what it expands into; `--expand` writes the expansion into the assembly (its
`"frame"` keeps only how it is solved), to edit by hand from there; `--json` gives either as data. `@rulecad/frames`
has the generators on their own: `box`, `portal`, `table`, `gantry`, `shelf` and `frameModel(kind, o)`.

What a generated box checks to, joined three ways in MISUMI's, Bosch's and item's 2020, 3030 and 4040 (each taken or
refused as above): `blind` checks clean wherever it is taken. `end-tap` takes each ring's beams along y one width
above its beams across x, so no two screws cross inside an upright. Its screw passes a clearance hole drilled across
the upright (ISO 273's medium series for the end thread), through the slot on both sides, and where that hole is wider
than the slot's opening it would break the lips (`beam.op` warns twice a join).

So the generator takes end-tap only where the hole fits: MISUMI's 2020 (M5, 5.5 mm in a 6 mm opening) and OpenBuilds'
2020 (5.5 mm in 6.25 mm), both clean. It refuses it by name, with both figures and what to use instead, in item's 2020
(5.5 in 5), Bosch's 2020 (M6, 6.6 in 6), item's 3030 (6.6 in 6.2), MISUMI's and Bosch's 3030 and item's 4040 (M8, 9 in
8), and MISUMI's and Bosch's 4040 (M12, 13.5 in 10); no smaller thread cuts in those end bores.

`bracket` with a printed fitting checks clean or warns only `frame.rack`, the frame's sway. Bosch's 2020 and 4040 L
sections also warn `beam.mass`: their drawn outlines leave out hollows the sheet's mass counts, and the frame is
weighed by the sheet's figure.

## The lightest profiles

`"frame": { "size": { ... } }` chooses, for each group of beams that must match, the lightest profile from a list
that meets the frame's own limits, by `@rulecad/fea/frame`'s `sizing` on the frame the checks solve (every pose, the
joins' springs, the loads and mounted items):

```json
"frame": { "kind": "table", "inside": [800, 500, 700], "profile": "2020-misumi-hfs5", "join": "blind",
  "size": { "profiles": ["1010-makerbeam", "1515-openbeam", "2020-misumi-hfs5", "2040-misumi-hfs5", "3030-misumi-hfs6", "4040-misumi-hfs8"] } },
"loads": [{ "mass": 30, "at": "x1.top@50%" }, { "mass": 30, "at": "x2.top@50%" }, { "mass": 10, "at": "y1.top@50%" }, { "mass": 10, "at": "y2.top@50%" }]
```

- `"profiles"`: the sets to choose from (default `FRAME_SIZING.profiles`: MISUMI's HFS5, HFS6 and HFS8 series from
  2020 to 4080). A profile that is not square is tried lying as drawn and turned a quarter about its length ("2040
  turned": standing on edge). The workspace's own sets are read before the kit's.
- `"groups"`: `{ "rails": ["x1", "x2", "y1", "y2"] }`, beams that take one profile together. The rest group by
  themselves: beams of one profile lying the same way whose lengths agree within 0.5 mm (`FRAME_SIZING.match`), so a
  table's four legs are one group and each pair of rails another.
- Joins that fit: a design is only solved where every join of a grouped beam still goes together with the profiles
  chosen.

  A blind join needs a bore in a's end and a slot in b's face whose opening passes the bore's screw and holds its button
  head under the lips, the head no wider than the slot is under them and no taller than the room there (as `fasten.seat`
  holds it once written).

  It also needs a straight hex key that reaches the head through the access hole across b (OpenBeam's slot floor,
  slanting down to a narrow groove, stops a 2 mm key short of an M3 head in its own slot).

  An end-tap join needs a bore in a's end, and a cap head wider than the opening of a slot on b's far face; a bought
  fitting must fit both profiles (its set's `fitting.fit`).

  A printed fitting is drawn for the profiles it joins; a pair of profiles it cannot be drawn for is a join that does
  not go together. A group whose next lighter profile breaks a join says so as what set it ("set by a join": with
  1515-openbeam, an M5 screw from a 2040's bore does not pass OpenBeam's 3.2 mm slot opening). A profile whose joins go
  together neither with itself nor with the profiles chosen is named with the reason, whether or not the limits are
  met: `turned down for a join: 4040-misumi-hfs8 (...)`, in `--json` as `turnedDown`.
- Racking: where the assembly gives `"frame": { "rack" }` or `"limits": { "rack": mm }`, each way across the side
  push `frame.rack` uses, alone and with no weight, is a case of its own, and the sway at each top node is held to
  the limit `frame.rack` uses (or `limits.rack`). A way nothing holds the frame (one plane on pinned feet) is said and
  left out: a brace or fixed feet hold it, not a profile. A frame that racks on its joins' bending may meet the limit
  with no profile in the list: the sizing then gives the nearest and says racking is what it misses.
- Join springs follow the profile: each profile tried is solved on the springs its own joins would have, worked out as
  `cad check` works them out for a frame drawn in it. A blind or end-tap join's estimate grows as the cube of its
  beam's width over 20 mm (a 4040's is eight times a 2020's); a bought fitting keeps its set's own figures; a printed
  fitting is drawn again for the new profiles and its stiffness found by finite elements.

  Each is worked out once a pair of profiles. So a frame whose sag rests on its joins (a cantilever, an open frame) is
  not sized down onto a heavier profile's stiffer joins, nor refused a heavier profile on a lighter one's softer
  joins.
- `"limits"`: in place of the checks' own.

  Left out, each is the check's:
  - the sag at each load, named point and guide as `frame.deflection` holds it (a guide's rail parallelism,
    `frame.limit`, the task's accuracy, else the span over 360; a load that moves with a joint anywhere along its beam);
  - every beam's own sag along its length (its bending, from where it is held) against its span over 360;
  - each beam's stress, with the joins' springs and with them rigid, against its alloy's strength `frame.margin` (2)
    times over, and the frame's first buckling factor and each grouped beam's Euler load (K 1) the same;
  - and the lowest mode at twice the task's moves, where it has a task.

  Loads on joints may act either way, so each design is solved under every mix of them, up to 256 mixes a pose. Past
  that (nine such loads or more) it is sized with them all one way and all the other, and says so (`not checked`,
  `refs.mixesLeftOut`). The frame checks of the design it chose still take each load its worst way.

  `"deflection"` (mm, at every load, point and guide), `"stress"` and `"buckling"` (margins), `"frequency"` (Hz) and
  `"rack"` (the sway allowed at the top, mm) replace them.
- `"by"`: `mass`. No profile set in the kit gives a price per metre yet, so `cost` is refused by name.

`cad check` gives `frame.size`: each group's profile, its mass, the limit that set it and how many times inside that
limit it stands. The stress limit cannot reach a member with no strength or no section modulus: each join's rigid
link, each panel, a beam whose alloy gives no strength.

Those it passed over are said once, as `frame.size.unchecked` (info): `the stress limit does not reach 12 join links
(no strength and no section modulus): their stress is not checked by the sizing` (`frame.stress` holds each join's
moment against its fitting's strength, where the kit gives one); `--size` prints the same under its limits, and
`--json` lists them as `unchecked`.

`cad frame <project>/<assembly> --size` prints the table:

```
sized: 3.348 kg of grouped beams (drawn 2.74 kg), 6 designs solved (every design ranked by mass)
group | profile | kg | set by | margin
z1, z2, z3, z4 | 2020-misumi-hfs5 | 1.44 | a join: with 1515-openbeam, blind join of x1.a to z1.back@710 does not go together (an M5 screw (2040-misumi-hfs5's bore) does not pass 1515-openbeam's 3.2 mm slot opening) | 7.11x
x1, x2 | 2040-misumi-hfs5 turned (drawn 2020-misumi-hfs5) | 1.408 | deflection: with 2020-misumi-hfs5, the sag at x1@400 breaks its limit 1.96 times over | 2.69x
y1, y2 | 2020-misumi-hfs5 | 0.5 | a join: with 1515-openbeam, blind join of y1.a to z1.top@710 does not go together (an M3 button head, 5.7 mm across, pulls through 2020-misumi-hfs5's 6 mm slot opening) | 3.36x
sags as written: 0.8276 mm at x1.top@50% against 2.222 mm; 0.827 mm at x2.top@50% against 2.222 mm; 0.4128 mm at y1.top@50% against 1.389 mm
the masses, margins and sags are of the frame as written, whose beams move and change length with the profiles they meet; tried on the lines as drawn, the margin was 7.29x for z1, z2, z3, z4, 2.64x for x1, x2
```

The figures are those `cad check` gives once the profiles are written in. The profiles are tried on the lines as drawn,
but written in, a beam between posts of another size is longer or shorter and a ring may move, so the frame is solved
once more as it would be written; the last line gives the margins it was tried at, where one differs by over 1%. What a
lighter profile breaks ("1.96 times over") stays as it was tried.

Then come the profiles turned down for a join, the limits, and how to write the profiles in, where that would change a
beam and `cad check` would pass it; where `--write` would write nothing, why. `--json` gives the same (`sags`,
`turnedDown`, `asWritten`, `unwritten`). `frame.size` in `cad check` gives the figures as tried, and says so.

"Set by" is the limit the group's next lighter profile breaks, the other groups as chosen: what stops it being any
lighter, or the join it would not make. A group already at the lightest in the list says so. With `"limits": {
"deflection": 6 }` the long rails drop to 2020 and the grouped beams to 2.74 kg. Without the joins held to fit, the
legs and short rails came out 1515 OpenBeam, whose M3 ends and 3.2 mm slots take neither the 2040 rails' M5 screws
nor a 2020 leg's slot.

`--write` writes the profiles into the assembly: each grouped beam's profile, a quarter `roll` where it was turned,
and its printed end fittings drawn for it. A generated frame is written out expanded, as `--expand` does, since a
generator takes one profile; its rings keep their outer faces (a table's top stays level with its legs' tops).

A beam's end that butts against a face moves with that face as the other beam changes size, and a blind or end-tap
join at an end that now has two bores (a 2040) becomes a join a bore. A drawn beam whose new depth would stand past
the end of the beam it meets (a rail flush with its legs' tops, now a 2060) moves along that beam by as much, so its
face there stays where it was, if the move fits at its other end too; where it does not, nothing is written and the
refusal names the join and the beam.

Otherwise beams keep their lines. A printed foot on a beam's end takes the new profile's end bore: its tap and its
fasten's screw are worked out again from the foot for that profile (a 1515's M3, not the 2020's M5 it was drawn with).
Where every beam already has the profile chosen for it, nothing is written, and a generated frame stays generated.

Before it writes, `--write` checks the design it would write as `cad check` does (with `--dry-run` too), and writes
nothing that would fail: it names the failing checks, the first of them in full, so fix what they name or leave the
profile that breaks them out of the list. The sizing holds each join to its slot (the screw through the opening, the
head under the lips, and a blind join's hex key able to reach the head through its access hole); the check holds every
screw, nut, length and seat.

What it rests on: the joins' springs are estimates until the joint rig measures them, each worked out for the profiles
tried; the choice is made on the drawn layout, with each beam's line where it is drawn, and its figures given on the
written one. Where the frame as written breaks a limit the one tried met, `--size` says so and `--write` writes nothing.

With 512 designs or fewer every one is ranked by mass and the first that meets the limits is the lightest; with more,
the search goes by steps and lands near the lightest. Racking (`frame.rack`) is not a sizing limit: it is a bay's to
brace, not a beam's to thicken.

| What | Formula | Source |
|---|---|---|
| A design's mass | the sum over grouped beams of length × the profile's mass per metre | The profile's set (the maker's sheet) |
| Sag limit (default) | span / 360 | `FRAME_CHECK.sag`: IBC Table 1604.3 |
| Stress | `margin × (abs(N)/A + abs(My)/Wy + abs(Mz)/Wz) ≤ strength`, worst of springs and rigid | `@rulecad/fea/frame`; Roark's, chapter 8 |
| Euler load of a grouped beam | `π² E I / (K L)² ≥ margin × N`, I the lesser second moment, K 1 | Roark's, table 15.1, case 1a |
| Frequency floor (with a task) | `2 × speed / accel` Hz | `frame.frequency`: a move ramping in t seconds shakes the frame at about 1/t |
| What set a group | the limit with the largest use, over 1, when the group takes its next lighter profile | This package |
