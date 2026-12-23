# verify-1 notes (flexures-core)

## flexures-core-1 (lamina.rigid area filter)
Ran a copy of e3.mjs in scratch/verify-flexures-core-1: no lip 0 findings; 0.6x3 lip 0; 1x8 lip 0; 2x10 lip 1 warn; loop
of 0.8 mm bars 0. lamina.mjs:386 `if (area(piece) < rigidW * rigidW) continue`. Reproduced. Notes: the check only ever
warns (never fails); the loop tied both ends is outside its stated scope ("tied on at one end only"). Verdict confirmed,
rate medium (heuristic warning with an area threshold instead of slenderness; bodies documented as rigid).

## flexures-core-2 (no stress in bodies/frame)
checks.mjs:55-119 frame stage: feaAnalyse displacement only, loads = fixedLoads at tr.end, verdict by gap closure. fePeak
(bent.mjs) only on flexures (lamina.mjs:459). physics measure() contact forces not fed to any body check. lamina.mjs:4
and README:578 say bodies are rigid (model scope stated, but no doc says body strength is unchecked). Confirmed.
Rate high (owner's own failed prints: weak hooks, everything flexed). Reach: every maker designing a lamina catch,
trigger or latch gets passes with no body-strength finding. Tracked: no (gh search lamina/hook/body strength/rigid: none
open; no open PRs on it; issues-2026-11-22.md nothing).

## flexures-core-3 (converged ignored)
grep: physics.mjs never reads r.converged except DEBUG print at 356; 321 and 408 ignore it too. Reproduced e5 24 11:
step 20 "iterations 80 converged false", findings info/pass, no warning. But steps 23, 25, 48 give identical numbers
(0.70 N, 12.83 mm, 1.48%), so in this case the unsettled state is not garbage. The 27.59 N case needs steps: 1 (contrived).
lamina.mjs:784-790 does count unsettled for the bent-flexure pass. Verdict partly, medium.
