# examples verify-1

## examples-1 (launcher/magazine fails cad check)
- Copied examples/bench to scratch/verify-examples-1/bench, ran `cad check launcher/magazine`: exit 1,
  "numbers in magazine.js that should be variables: line 17: 100, line 19: 100". Reproduced.
- Old lint (packages/variables/variables.mjs at 4f2e0a3^) gives [] on magazine.js; today's gives the two 100s. Regression from #113 confirmed.
- magazine.js last touched in #95 (4adcfc0); listed in project.json and assemblies/launcher.json.
- Reach detail wrong: the README's commands are assembly checks (launcher/launcher, flat, inline). Assembly check does not
  lint member objects (lint() is called only at cad.mjs:599 object check, :817 board check, :1041 release). So the
  README command does not show this red; it shows on `cad check launcher/magazine` and blocks `cad release launcher/magazine`.
- The flagged 100s are percent conversions in error messages, not measurements: a lint false positive as much as an example bug.
- No open issue/PR found (searched magazine, lint; docs/issues-2026-11-22.md has none).
- Verdict: partly, medium.
