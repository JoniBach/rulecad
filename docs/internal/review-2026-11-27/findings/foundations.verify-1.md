# Verify foundations (checker 1)

## foundations-1 (fit coplanar overlap)
- Ran scratch/foundations/fit1.mjs, fit2.mjs: identical boxes gap 0 no overlap; half shift x gap 0; cad overlap(): same-height offset xy -> 0, control -> 125.
- fit.mjs overlap(): through() rejects u at ends/det 0, within() strict bbox; so coplanar-sharing solids slip.
- assembly.mjs:764-772: JSCAD intersect volume discarded if !overlapAt. manifold-3d is an optional peer; create-rulecad writes deps cad + jscad only, so new workspaces use JSCAD path.
- Also the global "no parts overlap" check (assembly.mjs:840) uses pairOverlap, so it passes too, not just fits.
- Needs parts that share both bounding planes across the overlap (same height on one plane, duplicates). Verdict: confirmed, high.

## foundations-2 (sliced overhang minus flatArea)
- Ran pc2.mjs: wedge alone warn 287 mm²; wedge+ribbed block pass "every layer lies within 45°"; facet check pass "sliced, the layers decide". printcheck.mjs:237 subtracts sum of all flatDown areas (incl. held/onBed) from whole-part sliced overhang. Confirmed, high.

## foundations-3 (breakaway by centroid)
- Ran pc6.mjs: 14x14 pad -> pass breakaway 1600 mm², no ledge; 3x3 pad -> ledge 26.2 mm. printcheck.mjs:147 tests only centroid(d.p) inside u.p. Code beyond doubt.
- But the report is not a clean pass: print.islands warns 1596 mm² at z 10.1 (the F9 one-layer-gap effect, which also fires on correct breakaways). Viewer runs sliced too. So today it is mis-labelled, not silent. Partly, medium.

## foundations-4 (versions patches)
- Ran ver1.mjs: all outputs as stated (clearance patch, tweak narrowed/widened patch, rule read by code patch, uses dropped -> null).
- But versions README table says patch for "tolerances that aren't interface, the shape's code, a rule's value"; cad README:256 likewise. So non-interface clearance and rule changes being patch is documented design (promise rests on interface marks).
- Real defects: dropped rule set gives kind null with no reason; interface tweak narrowing as patch (debatable); bridge.json example leaves post_r (screw post anchors) unmarked. Partly, medium.

## tracked
- 18 open issues, none on fit overlap / sliced overhang; no open PRs; docs/issues-2026-11-22.md has nothing. tracked: no.
