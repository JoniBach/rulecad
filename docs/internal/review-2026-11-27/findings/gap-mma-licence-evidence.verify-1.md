# verify-1: gap-mma-licence-evidence

## gap-mma-licence-evidence-1: confirmed, high
- Read topopt.mjs:1009-1142 at e71ed25: identifiers zzz, plam, qlam, gvec, GG, delx, dely, delz, dellam, diagx, diagy, diaglamyi, steg, resinew; -1.01 ratio; 200 / 50 caps; same reduced (lam,z) system as subsolv.m m<n branch.
- Reviewer's downloaded GCMMA-MMA-code-1.5: COPYRIGHT GPL-3-or-later; subsolv.m header GPL-3; subsolv.m:87 `ittt < 200`, :115 diaglamyi.
- PR #50 body (merged 2026-10-28): "a port of Svanberg's 2007 mmasub and subsolv". README:189 "after Svanberg's 2007 code". No GPL note anywhere in topopt README/LICENSE.
- npm view @rulecad/topopt@0.2.2 license -> MIT.
- Not checked by me: the 14 names absent from the notes (did not reread the PDF); legal conclusion is "likely derivative", not certain.
- Tracked: no (issues searched licence/license/GPL/Svanberg/MMA; only #39 Stress-limited optimisation, which is the feature, no licence mention; docs/issues-2026-11-22.md no hits; no open PR).
