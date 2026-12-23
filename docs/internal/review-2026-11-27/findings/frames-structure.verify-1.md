# Verify frames-structure (checker 1)
Scratch: scratch/verify-frames-structure-1/ (ops.mjs, mitre.mjs, br.mjs)

## frames-structure-1: confirmed, medium
Ran: pocket 40x50 depth 100 on 2020 -> no finding; 40x60 depth 1 -> none; drill depth 100 -> line "through one wall (100 mm)", no finding; Ø5 at top@150 and top@152 -> none. Code ops.mjs:203-213 pocket only calls nearEnd; holeChecks never compares depth to op.walls. README 355-364 lists what the check finds and these are not in the list (so not claimed), but nothing refuses them either. Only by explicit wrong input; medium.

## frames-structure-2: partly, medium
bracketModel('2020-misumi-hfs5') bearing pass 3.11 MPa @100 N, 12.52x. seating('M5',{material:'pla',torque}) 1 N m 31 MPa pass, 2 N m 62 MPa warn, 6.8 N m 212 MPa fail. True that fitting.mjs:378-384 ignores preload. But README 786 documents the bearing check as against the design load, and cad's fasten check (fasten.mjs:873-880) reads the seat: what it takes and the tightening it allows, and framebuild.mjs:305-314 gives build-sheet torques "at most what the seat under the head takes". MISUMI's 6.8 N m is not presented as the bracket's torque anywhere. So the misleading pass is in the library finding alone.

## frames-structure-3: partly, medium
joinStiffness blind: 2020 1.5e6, 2040 1.2e7 (x8), 2080 9.6e7 (x64), 4040-item-8 x8; ry=rz=bending, twist scaled too. Reproduced. But README 1442 documents k = k20 (w/20)^3 with w the larger side, JOIN_SCALE.size marked estimate ("a working guess"), and it appears in rests. Critique of larger-side-cubed for a one-screw join is sound, so true in substance; documented estimate -> medium. Measurement of base figures tracked by #264 (joint rig), scaling not.

## frames-structure-4: confirmed, high
mitre a 45 about top on 2020 then drill top@8: no finding (wedge za(0)=10 mm). Stronger: front@10 and front@15 (the short side, which ends at z=20) are wholly in air: no finding. back@10 fine. nearEnd (ops.mjs:287-293) measures from z=0 regardless of mitre. README 357 claims holes running off an end fail.
Reach: a JS dev or agent writing beam ops with a mitred end and a hole within w tan(theta) of it (e.g. a bracket or plate screw near a mitred corner); the kit's own mitre join adds no holes, so hand-written ops only. Tracked: no.
