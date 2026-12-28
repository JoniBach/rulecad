# @rulecad/smooth

Autorouted circuit-board tracks, pulled tight. An autorouter searching a grid leaves wiggles, small detours, hooks and
places where a track doubles back on itself. `smooth()` straightens them:
- **Pulling tight:** along each track, it joins each point it keeps straight to the farthest point after it that it can
  reach with clearance, and drops the bend points in between. It repeats until nothing changes.
- **Sharp bends:** a bend sharper than a right angle (a hook, or a spike out and back) is cut across, as far back as the
  cut keeps its clearance.
- **Never worse:** a new straight run must keep its clearance from all other copper, holes and the board's edge, or at
  least come no closer to anything than the stretch it replaces already did. So a track the router packed in tight can
  still be tidied, and nothing ends up closer than before.

A track's ends and vias stay exactly where they were, so it still starts and finishes on the same pads and changes
layer in the same places. Tracks you don't pass in are never moved, only kept clear of. No dependencies but
[@rulecad/fea](../fea), for its shared geometry (`@rulecad/fea/geom`, which has none).

**Lead-ins:** a track may carry on from copper you keep, such as a stub of an earlier board's routing. Pass it as the
track's `leads` (`{ start, end }`, points from the stub's root to the track's end). Where the track turns straight back
on it, it is cut back to where the track can leave cleanly, never into its first segment. `trimmed` then says what's
left of it, so you can shorten that copper to match.

<!-- no-run: needs a routed board's Circuit JSON, and its lead-ins; the next block runs smooth() on a track of its own -->
<!-- not run in a browser: needs a routed board's Circuit JSON -->
```js
import { smoothCircuit } from '@rulecad/smooth';

// Circuit JSON (tscircuit's board format): pick the tracks that may change
const { json, changed, dropped, trimmed } = smoothCircuit(circuitJson, { movable: (trace) => trace.autorouted, clearance: 0.15, leads });
```

- **Clearance:** copper to copper is `clearance` (default: the board's `min_trace_to_pad_edge_clearance`, else 0.1 mm).
  Holes keep `min_trace_to_hole_edge_clearance` (0.2 mm) from their edge. The board's edge keeps
  `min_board_edge_clearance` (0.2 mm), measured to the outline, or to the board's rectangle.
- **Nets:** copper of a track's own net isn't in its way. Nets come from the board's source traces.
- **What's in the way:** pads (rectangles, turned rectangles, circles, pills, polygons), plated holes and their pads,
  vias, mounting holes (with `rulecad_keepout`, a screw head's room, from the centre), and every other track.
- **Runs:** a track is pulled tight one run at a time. A run is the points on one layer at one width, so a via or a
  necked-down stretch stays where it is.
- **Result:** `json` is a copy with the changed tracks replaced. `routes` maps each changed track's `pcb_trace_id`
  to its new route.

## Any other board: `smooth()`

For any other board description, `smooth(tracks, obstacles, { clearance, outline, edge })` does the geometry. All
sizes are in millimetres.

- **Tracks:** a list of `{ route, net }`. `route` is the track's points in order. A point is `{ x, y, width, layer }`:
  where the track's centre line runs, how wide its copper is there (above 0), and the layer it is on (any name, such as
  `'top'`). Circuit JSON's `{ route_type: 'wire', x, y, width, layer }` is the same thing. A via is
  `{ route_type: 'via', x, y }`: it stays where it is, and ends a run. `net` is anything you can compare; copper of the
  track's own net is not in its way.
- **Obstacles:** a list of `{ layer, net, shape }`, everything the tracks keep clear of. A `shape` is
  `{ circle: { x, y, r } }`, `{ capsule: { a, b, r } }` (a track or a pill: the line from `a` to `b`, `r` either side)
  or `{ polygon: [{ x, y }, ...] }`. The layer may be `'*'` for every layer, and an optional `clear` overrides the
  clearance for that obstacle. Pass `[]` when nothing is in the way.
- **Options:** `clearance`, copper to copper (default 0.1); `outline`, the board's edge as a list of `{ x, y }` (default
  none); `edge`, how far copper keeps from it (default 0.2). Each is a number, 0 or more.
- **What comes back:** a list of routes, one for each track in the order given: the track's own points, with the bends
  it no longer needs left out. The points kept are the very objects you passed in; where a sharp bend is cut across, the
  new points are copies of the bend's point, moved. The points you pass in are never changed.
- **What it refuses:** anything it can't read is an error that names it, such as "smooth: track 2, point 5 has no width"
  or "smooth: clearance must be a number of mm, 0 or more, not NaN". A point given as a pair `[x, y]`, a point with no
  width or layer, and tracks or obstacles that aren't lists are all refused, rather than smoothed through copper it
  can't see.

```js
import { smooth } from '@rulecad/smooth';

// One track, 0.2 mm wide, that wiggles on its way from (0, 0) to (10, 0); a pad of another net sits under its middle
const point = (x, y) => ({ x, y, width: 0.2, layer: 'top' });
const track = { net: 'LED', route: [point(0, 0), point(3, 0.4), point(5, 1), point(7, 0.3), point(10, 0)] };
const pad = { layer: 'top', net: 'GND', shape: { circle: { x: 5, y: 0, r: 0.5 } } };

const [route] = smooth([track], [pad], { clearance: 0.15 });
console.log(route.map((p) => [p.x, p.y]));
// [ [ 0, 0 ], [ 5, 1 ], [ 10, 0 ] ]: the wiggles are gone, and the track still goes round the pad
```

## Finishing: square exits and no acute angles

`finishCircuit(json, { movable, clearance, stubs })` finishes a board's tracks the way a fab's engineer asks:

- **Square exits:** a track leaving a surface-mount pad at an angle is redrawn to leave straight out of the pad's
  nearest edge, for a short run past it (`stubs`, tried longest first: 0.3, 0.2, 0.12, 0.06 mm) before it turns, never
  through a new bend sharper than a right angle. Where no straight run has room, it crosses over at 45° to the line it
  carries on along (a dog-leg); where there is no room from the middle of the edge, it leaves from further along the
  edge, its copper still inside the pad's width. A track between two pads leaves both square. A small part whose tracks
  pull off its pads at an angle can be drawn up on one end as its solder melts (tombstoning); square exits pull evenly.
- **Acute corners:** where two tracks of a net meet at under 90° (a bend, a junction, at a via or a pad), a short piece of
  the same copper is laid across the corner, so the notch between them, where etchant pools (an acid trap), becomes two
  obtuse corners. A corner whose notch is already inside copper of its net (a pad, a via) isn't one, nor are two tracks
  lying along each other, never half a track's width apart. Two tracks of a net that leave one point side by side,
  each on its way somewhere else, are drawn as one piece of copper as far as they go together, and the corner where
  they part is filled.
- Every new piece keeps the board's clearance from all other copper and the edge; a piece across a corner may come as
  near to something as the two tracks it joins already do, as it lies between them. A track drawn along another of its
  net (two leaving a point side by side) is checked from where it leaves the other; where it is the wider of the two,
  its copper along the other reaches past the other's edge by half the difference in their widths, unchecked. What it
  can't finish is in `left`.

It returns `{ json, exits, fills, left }`. A redrawn kept track (`rulecad_kept`) carries its first shape as
`rulecad_squared`; fill copper is a track of its own, marked `rulecad_fill`. `unfinished(json)` lists what a board still
has: `{ exits, acute }`, for checks.

The straight runs can be at any angle; they aren't snapped to 45°. Check the board again after smoothing, as with any
change to copper. `@rulecad/pcb` does that itself: with `smooth: true`, it smooths the router's tracks, and puts back
any track the design checks then find in a new error.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
