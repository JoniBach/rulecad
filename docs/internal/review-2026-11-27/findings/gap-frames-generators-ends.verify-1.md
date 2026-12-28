# verify-1 notes (gap-frames-generators-ends)

## -3 (castor) CONFIRMED
cad check frame/castor (box 300x300x350, blind, feet castor) exit 1: "item foot-z1: holes is the castor's hole spacing ... (got nothing)". generate.mjs:50 KEYS has no holes/thread; :242 end item gets only fitting castor-plate; ends.mjs:256-257 refuses. FOOT_MODELS (:54) lacks castor so no footFix refusal. Severity: high-ish (documented option, crash) - say high.

## -4 (braces) CONFIRMED
Own run: braced (4 sides) vs plain twin: braced "16 joins (bracket)", rack warn 3.743 mm 5.34 N/mm (16 bracket printed, by FE); plain "16 joins (blind)" pass 0.308 mm 65 N/mm (16 blind: an estimate). joinOf (generate.mjs:195) returns bracket instead of join. Caveat: ratio compares blind estimate vs bracket FE; but the check does warn (not silent).

## -2 (feet at 250 N) CONFIRMED
Own run heavy.json (4 x 100 kg): 181 pass, 0 warn/fail; foot-z1 "under 250 N ... 6.33 MPa, 6.16 times". levellingFootModel('2020-misumi-hfs5',{load:987}) -> stress 24.999, margin 1.56 (< 2x). END_DEFAULTS.load (ends.mjs:37) is a labelled default "where none is given"; generator's ends carry no load and frameModel KEYS has no load; framecheck pins feet and never feeds reactions back. Real stress still under PLA strength (fails margin, not material). Reach needs >~100 kg total.

## -1 (tipping) PARTLY
Statics redone: 50x50x600 2020: beams 4x658.5+8x50 = 3034 mm x 0.4927 kg/m = 1.495 kg; lever 47 mm, height ~700 -> 1.0 N empty, 4.3 N with 5 kg. Feet are pinned supports (framecheck.mjs:362-366) so the 20 N rack case can never lift a foot. No doc says tipping is out of scope (grep). Detail: "8 of 17 offered sizes" is 8 of 17 corner samples the reviewer chose, not a fraction of the range; frame.rack claims sway under 20 N, not stability. Default 300x300x350 with its 5 kg tips at ~26 N (ok), ~7.5 N empty. Not tracked (no open issue/PR; issues-2026-11-22.md silent).

## tracking: gh issue/pr search (tip, overturn, castor, brace, foot load, feet, frame): none open covering these; no open PRs.
