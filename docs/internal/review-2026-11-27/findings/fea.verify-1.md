# fea verify 1

## fea-1 confirmed, high
Reran scratch/fea/conv2d.mjs. Mid-span max cell stress / (Mc/I): 0.06, 0.45, 0.73, 0.87, 0.90, 0.95 at n = 1, 2, 4, 8, 10, 20. Root peak/(PLc/I) was 0.70 at n=4. Stiffness errors match the README table. fea.mjs:626 stress() samples at cell centre (B at the origin). README line 21 says only "each cell's von Mises stress"; the accuracy section covers stiffness only. motors.mjs:385 applies k/(k-1); loads.mjs:122 clipStress and gears/tooth.mjs:66 use the raw value. The clip check passes/fails on strength/stress at default 0.8 mm cells.
Reach: printed clips on a robot joint support via cad check; gear tooth stress. Tracked: no (#38 is about re-analysis reports, not this).

## fea-2 confirmed, high
Reran scratch/fea/frame2.mjs: with strength + cy/cz: ok false, bar 40. Without strength: ok true, bar 5, no checks. Without cy/cz: the same. frame.mjs:937 `if (!r.stress || !st) return` skips silently; no validation elsewhere (grep strength). README:256 says strength is needed, but nothing warns when it is missing. cad framesize.mjs:185 adds strength only when a beam has it.
Tracked: no.
