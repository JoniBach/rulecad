# verify-1 notes cad-frames (started)
## cad-frames-1: CONFIRMED
Reran probe+react on copy of ws/tall: frame.rack pass 1.862 mm; reactions with 20 N push z1.a/z3.a -45.46 N (tension). supportMap framecheck.mjs:429 holds x,y,z both ways; no tipping/uplift text anywhere (grep). Only 'tips over' is about free DOFs (mechanism). Hand: 24.7 N*90/930=2.4 N.
## cad-frames-2: CONFIRMED
Own w40 (c40 with 0.5 kg + size block): sized 2020 at 1.48x; after --write, frame.deflection fail 0.894 vs 0.833. Join spring shown 12 N m/mrad (4040) vs 1.5 (2020). fea/frame.mjs sizing doc: "only sections, materials and rolls change" — ends kept; framesize.mjs:205 passes fm.model with drawn springs.
## cad-frames-3: PARTLY (medium)
Code: framebuild.mjs baysOf needs each cross beam joined directly to both of the pair (J(id,A)&&J(id,B)); framecheck baysOf also accepts via (through a post). My tall check run: frame.square lists only the 4 upright sides. So top/bottom rings never get diagonals: true.
But "parallelogram in plan by any amount" overstated: at every post the two rails butt square faces of the same post; kit's squareness stack (cuts + join slip along b, vertical) gives plan error from cut lengths only; plan yaw at a blind join is resisted like pitch. Inconsistency real, hazard modest.
## cad-frames-4: CONFIRMED (high: blocked documented journey; failures are loud, not silent)
Copied g1, ran guide sec 6 set + --size (1515 everywhere, x 6.48x, matches guide) + --size --write + cad check --json (46 s): fail fasten.clearance x4 (M5 cap kept, 3.5 mm hole), overlap x1, fasten.access x1, assembly.order x1; warn beam.mass x12; sag 0.147 vs 0.833/6.48=0.129. The write message does say "check the joins and ends".
## cad-frames-5: CONFIRMED
Copy of ws/cant: join.drop 1.517 mm vs frame.deflection 2.933 from load alone. cad measured y1.drop=2.933 wrote rules/joins.json blind_bending 680800 kind measured; next sag 4.349 (from load). Code joins.mjs:214-217 doc says "as on the joint rig" (beam b rigid) but finding emitted on any one-join beam with unconditioned "Measure it with a dial indicator and write it back".
DONE; json written
