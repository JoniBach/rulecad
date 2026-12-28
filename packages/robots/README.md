# @rulecad/robots

Kinematics for serial chains, as plain data. Give an arm or a set of axes as a list of joints and get back where the
tool is, the joint values that put it somewhere, the region it can reach, and an SVG drawing turned into joint moves
and step blocks a firmware can run. No dependencies: it runs in Node and, as it is, in a browser with no build step.
Part of [rulecad](https://github.com/JoniBach/rulecad).

```js
import { planar2R, ik, fk, reach, jacobian, svgToStrokes, orderStrokes, planToolpath, stepBlocks, estimate, replay } from '@rulecad/robots';

const arm = planar2R(150, 120);                  // links in mm; shoulder and elbow turn about z
const right = ik(arm, [200, 50], { elbow: 'right' });
console.log(right.ok, right.q.map((a) => a.toFixed(3)));
console.log(ik(arm, [300, 0]).reason);

const sheet = { size: 'a5', at: [0, 150, 0] };   // a sheet of A5, centred 150 mm out
const r = reach(arm, { sheet, step: 10 });
console.log(r.summary.reachable, r.summary.total, r.summary.margin.toFixed(2));

const svg = `<svg width="148mm" height="210mm" viewBox="0 0 148 210">
  <rect x="24" y="55" width="100" height="100"/><circle cx="74" cy="105" r="35"/></svg>`;
const { strokes } = orderStrokes(svgToStrokes(svg));
const plan = planToolpath(arm, strokes, { sheet, tolerance: 0.1 });
const blocks = stepBlocks(plan, { speed: 40, accel: 300, axes: [
  { name: 'shoulder', stepAngle: 1.8, microsteps: 16, ratio: 8 },
  { name: 'elbow', stepAngle: 1.8, microsteps: 16, ratio: 8 }
] });
const { time, draw } = estimate(blocks);
console.log(blocks.blocks.length, draw.toFixed(1), time.toFixed(1));
```

```text
true [ '-21.063', '81.051' ]
target out of reach by 30.000 mm
352 352 4.48
170 619.9 19.4
```

Every function takes and returns data that survives `JSON.stringify`, and a chain that has been through JSON works as
before. Figures are millimetres; angles are degrees at the surface, radians only inside.

## A chain

```js
import { chain } from '@rulecad/robots';

const arm = chain({ joints: [
  { name: 'shoulder', type: 'revolute', origin: [0, 0, 0], axis: [0, 0, 1], limits: [-120, 120], ratio: 8 },
  { name: 'elbow',    type: 'revolute', origin: [150, 0, 0], axis: [0, 0, 1], limits: [-150, 150], ratio: 8 }
], tool: [120, 0, 0] })
```

| Field | Meaning |
|---|---|
| `name` | The joint's name, unique in the chain |
| `type` | `'revolute'` or `'prismatic'` |
| `origin` | The joint's point, in the parent link's frame (mm) |
| `axis` | The direction it turns about or slides along, in the parent link's frame; it need not be a unit vector |
| `limits` | `[lo, hi]`, degrees or mm. A revolute defaults to `[-180, 180]`; a prismatic must give them. A joint that follows another needs none, whichever kind it is, and has none unless you give them |
| `ratio` | Optional: motor turns per joint turn. Kinematics ignore it; `stepBlocks` uses it |
| `ref` | Optional: where the anchor's x axis points. Matters only with a `child` anchor |
| `child` | Optional `{ at, axis, ref }`: the same anchor described on the child link, so its frame is offset or tilted from the parent's |
| `a`, `b` | Optional, in place of the above: the parent and child anchors as 12 numbers, three rows of four |
| `follow` | Optional `{ joint, ratio = 1, offset = 0 }`: not driven, this joint's value is the leader's × ratio + offset (a parallelogram, a pair of gears). Limits given with it hold the leader too: the solver bends the leader no further than its followers can go. A follower whose limits allow no pose of its leader is refused (`chain.limits`) |

`joints` are in order from the base; `tool` is a point in the last link's frame, and `base` an optional point or
12-number transform placing the first link in the world. `links: [150, 120]` is short for revolute joints about z with
each link along x, and `planar2R(l1, l2, { limits, names, base, ratios, z })` for the common case.

**The convention.** Each link's transform in the world is

```text
link[i] = link[i-1] · a[i] · J(q[i]) · inverse(b[i])
J = turn about z by q (revolute), slide along z by q (prismatic)
```

where `a` is the joint's anchor on the parent (z along the axis) and `b` the same anchor on the child. It is the
placement rulecad assemblies use, so `chainFromMotion(motion, { tip, tool })` turns an assembly's joints into a chain
with nothing described again: fixed joints fold into their neighbours, `follow` carries over, and any other joint type
on the way is refused by name. With only `origin` and `axis` given, `b` has the same axes as `a` at the child's origin,
so at q = 0 the child has the parent's orientation, and the rotation is about the joint's axis through its origin,
right-handed. `fk` returns each link's `matrix` in the same 12 numbers.

## Questions it answers

| Call | Returns |
|---|---|
| `fk(chain, q)` | `{ position, rotation, frames: [{ name, matrix, at, axis }] }`: the tool, and for each joint its world anchor and axis |
| `ik(chain, target, { elbow, start, tolerance, maxIterations, method })` | `{ ok, q, error, miss, iterations, reason, code, method, elbow?, blocked? }` |
| `jacobian(chain, q)` | 3 rows, a column per driven joint: mm of tool per degree, or per mm |
| `manipulability(chain, q)` | Yoshikawa's measure; zero at a singularity |
| `singularityDistance(chain, q)` | For a planar two-link arm: `{ angle, room, stretched }`, degrees from straight or folded and mm of room to the nearest singular circle |
| `reach(chain, { sheet or region or volume, step, elbow })` | `{ samples: [{ point, reachable, q, margin, manipulability, miss }], summary: { worst, margin, corners, reachable, total }, findings }` |
| `sheetFrame`, `sheetPoint`, `sheetCorners` | A sheet's axes, a point on it, and its corners (lower left, lower right, upper right, upper left) |
| `svgToStrokes(text, { tolerance, unit })` | `{ strokes, width, height, findings }`, strokes `{ name, points, closed }` in mm |
| `orderStrokes(strokes, { start })` | `{ strokes, travel: { before, after } }`, nearest next with reversal |
| `planToolpath(chain, strokes, { tolerance, elbow, sheet, transform, zUp, home })` | `{ ok, chain, tolerance, elbow, moves: [{ kind, stroke, name, q, points }], length, findings }` |
| `stepBlocks(plan, { axes, speed, accel, travelSpeed, penUp, penDown, corner, minBlockTime })` | The block file (below) |
| `replay(blocks, chain, axes?)` | `{ strokes, travels, steps, q, pen }`, the tool at every step |
| `estimate(blocks)` | `{ time, draw, travel, pen, moves, steps }`: seconds, mm, seconds, and steps per axis |

**Inverse kinematics.** A planar two-link arm (two parallel revolute axes, whatever the offsets, in any plane) and XY or
XYZ axes (two or three mutually square prismatics) solve in closed form; `method` says which was used. Anything else is
solved by damped least squares from `start`, or from a spread of starts when none is named. When none of those gets
there, it starts again from the pose it stopped nearest at, with the first joint turned half round and the others bent
each way, before it says a target cannot be reached. With a `start` named it tries from there alone. `method: 'numeric'`
forces the numeric solver, for a chain the closed form would also take.

The numeric solver can still, rarely, call a reachable target unreachable. Measured with no `start` on targets made by
`fk` from random poses inside the limits: on six arms of three and four joints it missed 2 of 360,000 (688 without
the starts from the other side), and on 100 three-joint arms with sizes and limits drawn at random, 12 of 50,000 (623
without). On arms with a joint that follows another, 20,000 targets each: two three-link arms whose wrist follows the
elbow within limits of its own missed none, one of them with its shoulder held to 170° either way missed 9, and one
whose wrist is geared two to one with no limits missed 23. The closed form for two links missed none of 3,000. A target
the numeric solver calls unreachable that you know is not: name a `start` near the pose you expect.

`elbow` names a branch of a two-link arm: `'right'` puts the elbow to the right of the line from shoulder to target,
seen from the axis's tip, so looking down on an arm whose axes point up. With none named the branch is the one inside
the limits, or nearest `start`.

A target that cannot be met is not an error: `ok` is false, `error` and `miss` are the distance it misses by, `reason`
says why in words, `code` is `'reach'`, `'limits'` or `'stalled'`, and `q` is the closest the arm came. `[x, y]` is
accepted only by a chain that works in the XY plane; any other chain needs `[x, y, z]`.

**Reach.** `sheet` is `{ size: 'a3'..'a6' or [w, h], or width and height, landscape?, at, normal = [0,0,1], u? }`, with
`at` the sheet's centre. `region` is a rectangle `{ x: [lo, hi], y: [lo, hi], z? }` or `{ lo, hi }`; `volume` the same
in three dimensions. Samples fall on a grid no coarser than `step`, always including the corners. `margin` is how far
a sample is from what stops the arm, in mm: exact for a two-link arm's circles and for axes against their stops, joint
room times lever for the limits of other chains, and negative by the miss outside the reach.

**Drawings.** `svgToStrokes` reads paths (M L H V C S Q T A Z, relative too), lines, polylines, polygons, rects (with
`rx`, `ry`), circles and ellipses, through matrix, translate, scale, rotate, skewX and skewY transforms and nested
groups. Text, images and `use` are not drawn, and a finding says so. Lengths follow the SVG rules: a `viewBox` with a
`width` in mm scales to it; without a viewBox a user unit is a CSS pixel; with no size at all a user unit is taken as a
millimetre, and a finding says so (`unit` overrides all of this). A length in a shape given in mm, cm or in is that size
on paper, whatever the viewBox's scale (before any `transform`): a circle with `r="5mm"` is drawn 5 mm in radius. A browser instead
counts such a length as CSS pixels and scales it with the viewBox, so it can show that shape at another size. A
percentage is of the viewport's width for an x, of its height for a y, and of its diagonal over √2 for a circle's
radius. A nested `<svg>`'s own `x`, `y`, `width` and `height` are read by the same rules, in its parent's units. Shapes
hidden by `display: none` or `visibility: hidden`, on them or on what they are in, are not drawn. A `transform` in a `style` attribute is
not read, and a finding says so (`svg.transform`). Strokes keep the page's coordinates, x right and y
down, from the top left. A file whose elements nest more than 256 deep is refused (`svg.input`): no drawing needs that,
and one made that way to hurt would otherwise run the reader out of stack. So is a file that flattens to more than
2,000,000 points, or has a comment, CDATA section or `<!DOCTYPE` that is never closed.

`planToolpath` puts a stroke's `(0, 0)` at the sheet's top left corner, x along `u` and y down the sheet, so a drawing
is not mirrored. Without a `sheet` or a `transform`, points are used as they are. Each stroke's segments are solved at
both ends and interpolated in joint space, then split until every sampled point of the joint-space line stays within
tolerance of the straight line. Between strokes the pen travels in joint space, or lifts, moves and plunges when
`zUp` is given to a chain with an axis that leaves the sheet.

`svgToStrokes` and `planToolpath` each spend half of their tolerance, so a curve drawn with the same tolerance through
both stays within it. A move past the reach or a joint limit is refused: the plan comes back `ok: false` with a fail
finding naming the stroke and the point, and `stepBlocks` will not take it.

## The block file

`stepBlocks` returns plain JSON, ready for a firmware or a sender:

<!-- no-run: the file's shape, with a comment on each field, not code to run -->
```js
{ format: 'rulecad.steps/1',
  axes: [{ name, stepsPerUnit, unit }],   // steps per degree or mm
  start: [0, 0],                           // absolute steps at the first block
  speed, accel, travelSpeed, penUp, penDown, time,
  findings: [],
  blocks: [
    { type: 'pen', state: 'up' | 'down', dwell: 0.15 },  // seconds to wait after moving the pen
    { type: 'move', kind: 'draw', stroke: 0,
      steps: [12, -3],                     // signed steps per axis in this block
      major: 12,                           // the largest |steps|: the block's number of ticks
      length: 0.42,                        // mm of tool
      entry: 0, peak: 40, exit: 12,        // tool speed, mm/s
      rate: { entry: 0, peak: 1143, exit: 343, accel: 8571 }, // step rate of the major axis, steps/s and steps/s^2
      accelSteps: 3, decelSteps: 2,        // major steps spent accelerating and decelerating
      time: 0.012 } ] }
```

An axis takes `stepsPerUnit`, or `stepAngle` and `microsteps` (with the joint's `ratio`, or its own `ratio`, and for a
prismatic the `lead`, mm per turn). `maxRate` (steps/s, a number above 0; anything else is refused with `steps.axes`)
slows any block that would exceed it. An axis with no `maxRate` is held to 8000 steps/s, the `MAX_RATE` of the example
streamers, and the finding `steps.maxRate` names it: tool speed alone does not bound a step rate, as a joint move that
barely moves the tool can turn a motor fast. Give each axis its motor's own rate. `minBlockTime` (seconds, default 0)
slows any move that would be over sooner: its peak tool speed is held to its length over `minBlockTime`. A streamer that
takes a line a block, over a serial line, needs this: a block must last as long as its line takes to arrive and be
answered, or the queue runs dry. The finding `steps.blockTime` counts the moves slowed.

Whole steps round each joint by up to half a step, which moves the tool by up to half a step times the length of the
joint's Jacobian column; the axes' shares add up at worst. `planToolpath` keeps its lines within half its tolerance, so
this has the other half. Where it is over that at a pen-down pose, the warning `steps.resolution` gives the worst error
in mm and each axis's share, and names the axis that takes most: give it more steps per degree or mm (microsteps or
gearing).

To run a block, take the rate up from `entry` for `accelSteps` ticks, hold `peak`, take it down over `decelSteps` to
`exit`. Each tick, for each axis: `acc[k] += abs(steps[k]); if (acc[k] >= major) { acc[k] -= major; step axis k }`,
with `acc[k]` starting at `floor(major / 2)`, so every axis ends exactly on its count. `replay` does just this and
hands each pose to `fk`.

## Refusals and findings

Bad input is refused by name before any maths, as an `Error` with a `code` (`chain.limits`, `ik.target`, `reach.step`,
`strokes.points` and so on): a chain with no joints, limits the wrong way round, a zero axis, a target with the wrong
number of coordinates, a paper size that does not exist. `checkChain(spec)` reports the same as findings, without
throwing.

Findings have the kit's one shape: `{ level: 'pass' | 'warn' | 'fail' | 'info', text, code, values?, at?, box?,
between?, refs? }`, points in mm in the world.

## Formulas

| What | Formula | Source |
|---|---|---|
| Link transform | T[i] = T[i-1] · a[i] · J(q[i]) · b[i]⁻¹; J turns or slides on the anchor's z | Craig ch. 3 (compound transforms); the placement of rulecad assemblies |
| Rotary Jacobian column | z[i] × (p[tool] - p[i]), × π/180 per degree | Craig ch. 5 |
| Slide Jacobian column | z[i] | Craig ch. 5 |
| Two-link inverse | cos φ = (r² - l1² - l2²) / (2 l1 l2); elbow right φ > 0, left φ < 0; θ1 = atan2(y, x) - atan2(l2 sin φ, l1 + l2 cos φ) | Craig ch. 4 (planar example) |
| Two-link reach | abs(l1 - l2) ≤ r ≤ l1 + l2; miss = the amount by which r is outside | Geometry of the two circles |
| Manipulability | w = sqrt(det(J Jᵀ)) with revolute joints in radians (sqrt(det(Jᵀ J)) under-actuated); planar two-link: w = l1 l2 abs(sin φ) | Yoshikawa 1985 |
| Damped least squares | Δq = Jᵀ (J Jᵀ + λ² I)⁻¹ e, λ raised when a step fails and lowered when it succeeds; a joint at its limit and pushing outward leaves the system | Wampler 1986; Nakamura and Hanafusa 1986; Levenberg 1944, Marquardt 1963 |
| Arc from endpoints | SVG's centre parameterisation | SVG 1.1, appendix F.6.5 |
| Arc to cubics | k = (4/3) tan(Δ/4) per piece, Δ ≤ 30° | Goldapp 1991 |
| Curve flatness | dist(B(t), L(t)) ≤ 3t(1-t) · max(dist(P1, L(1/3)), dist(P2, L(2/3))) ≤ (3/4) · that max, with L the chord at uniform parameter: split until below tolerance / 2 | From the Bernstein form of the cubic |
| Synchronised steps | Accumulate abs(steps[k]) per tick and step on reaching major | Bresenham 1965 |
| Step resolution | error ≤ Σ (0.5 / stepsPerUnit[k]) · abs(J column k), warned past tolerance / 2 | From the Jacobian, to first order |
| Junction speed | v² = a δ sin(θ/2) / (1 - sin(θ/2)), θ the angle between the segments, δ `corner` | Jeon, Grbl planner |
| Speed ramps | v² = v0² + 2 a s, a forward and a backward pass over the run, then a trapezoid per block | Standard constant-acceleration planning |

## Sources

- J. J. Craig, *Introduction to Robotics: Mechanics and Control*, 3rd ed., Pearson, 2005.
- T. Yoshikawa, "Manipulability of Robotic Mechanisms", *The International Journal of Robotics Research* 4(2), 1985, 3-9.
- C. W. Wampler, "Manipulator Inverse Kinematic Solutions Based on Vector Formulations and Damped Least-Squares Methods", *IEEE Transactions on Systems, Man, and Cybernetics* 16(1), 1986, 93-101.
- Y. Nakamura, H. Hanafusa, "Inverse Kinematic Solutions With Singularity Robustness for Robot Manipulator Control", *Journal of Dynamic Systems, Measurement, and Control* 108(3), 1986, 163-171.
- K. Levenberg, "A method for the solution of certain non-linear problems in least squares", *Quarterly of Applied Mathematics* 2(2), 1944, 164-168; D. Marquardt, "An algorithm for least-squares estimation of nonlinear parameters", *Journal of SIAM* 11(2), 1963, 431-441.
- W3C, *Scalable Vector Graphics (SVG) 1.1 (Second Edition)*, 2011: chapter 8 (paths), chapter 9 (basic shapes), chapter 7 (coordinate systems, transformations and units), appendix F.6 (elliptical arcs).
- M. Goldapp, "Approximation of circular arcs by cubic polynomials", *Computer Aided Geometric Design* 8(3), 1991, 227-238.
- J. E. Bresenham, "Algorithm for computer control of a digital plotter", *IBM Systems Journal* 4(1), 1965, 25-30.
- S. Jeon, Grbl's motion planner (`planner.c`, junction deviation), [github.com/grbl/grbl](https://github.com/grbl/grbl).

## Legs and gaits

A leg is a chain with a foot. `leg(name, { at, upper, lower, hip, knee })` makes a two-joint leg turning about y, hip at `at` in the body's frame. `gait({ legs, pattern, stride, lift, height, period, mass, com, steps })` runs a gait through its cycle in `steps` frames (48; a whole number, 1 or more): in stance the foot is carried back along x under the body; in swing it is lifted and carried forward. Patterns are duty factors and phases: `crawl`, `walk`, `trot` and `tripod`, or your own `{ duty, phase }`, each phase a share of the cycle from 0 up to (not including) 1. There is no `friction` option: nothing here checks whether a foot slips, so it is refused rather than taken and ignored.

| Figure | Formula |
|---|---|
| Static margin | the least distance from the centre of mass to the edge of the support polygon, mm; below 0 it tips |
| Load per stance foot | the least-squares spread that balances the weight and its moments, with no foot below zero (a foot pushes on the ground, it can't pull): a foot whose share would go below zero carries nothing and the rest share it |
| Clearance | the lowest point of a swinging leg, its joints and its foot by forward kinematics, over the middle third of its swing, mm above the ground |
| Joint torque | τ = Jᵀ F, the Jacobian transposed against the ground's force on the foot |

`ok` is false when any finding fails:

- `gait.stable` judges every frame with three feet or more down, even where other frames of the cycle rest on two: a
  centre of mass outside its feet in any of them fails. A frame on two feet can't balance standing still, but the body
  must come over its feet at some time of the cycle, inside a polygon of three or more or across the line between two
  (a trot rocks over each diagonal in turn); one that never does fails. `summary.best` is how near it comes, mm: 0 or
  more, it is over its feet at some time.
- `gait.clearance` fails a leg that goes below the ground in the middle of its swing. `summary.clearance` is
  `{ least, lift, leg, point, at }`: the lowest point found (a joint by its name, or `'foot'`), mm above the ground, and
  the lift asked. The first and last thirds of a swing are left out, where the foot leaves the ground and meets it
  again; in the middle third a foot that lifts as asked is at least sin 60°, 0.87, of its lift up. cad's
  `gait.clearance` holds it to the clearance an assembly asks (half the lift unless it says).

On four feet or more the load on each is an assumption: the stance is statically indeterminate (the share hangs on how
stiff each leg is and how level the ground), and the most even share is the one taken. On three it is the only one;
outside the feet no share holds the moment, and the weight goes on the edge the body tips about.

A crawl's or a walk's body surges along x by `surge` (a quarter of the stride by default), away from each foot as it swings, since a centred body would sit on the line between two feet.

`gaitBlocks(sequence, { axes, cycles, period, from, approach })` turns a gait's frames in time (`{ period, names, q }`, a
value per driven joint each frame, as cad's `gaitSequence` gives them) into a block file of the same `rulecad.steps/1`
format, with `kind: 'gait'`: a move from the pose `from` to the first frame, the cycle `cycles` times, and a move back.
Each block is every axis's move from one frame to the next, so the legs keep to each other however the time is
stretched.

| Figure | Formula |
|---|---|
| A block's rate | major steps over the frame's time, period / frames, held to each axis's `maxRate`: × min(1, maxRate · T / abs(steps[k])) |
| Speed at a junction | the share λ of each side's rate, λ = min(1, jump[k] / abs(u[k] before - u[k] after)) over the axes, u[k] an axis's speed in the block at its rate; at rest at the run's ends |
| Speed ramps | λ² ≤ λ'² + 2 a M / R², a backward and a forward pass, a the block's acceleration on its major axis, min over the axes of accel[k] · M / abs(steps[k]); then a trapezoid per block, as `stepBlocks` |
| To and from the cycle | rest to rest at `approach` (0.5) of the slowest axis's share of its `maxRate` |

`jump` defaults to `maxRate / 8` and `accel` to `4 maxRate` (full speed in 0.25 s): both estimates. The finding
`gait.period` compares a cycle's time on the motors with the gait's period (a warning past 5% longer), `steps.rate` names
the axis that held a block back, and `steps.jump` counts the junctions slowed.

Only static and quasi-static gaits: the body's own acceleration, balance and feedback are not modelled. A trot rests on two feet, so it is reported quasi-static with its torques and no stability claim beyond its centre of mass coming over its feet.

## Not here

Position only: the tool's orientation is not a target, and a redundant chain moves however the solver finds it.
Statics, dynamics and joint-speed limits beyond a step-rate cap are not in the planner. A numeric solution from one
start is local; with no start named, several are tried.

MIT licensed.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
