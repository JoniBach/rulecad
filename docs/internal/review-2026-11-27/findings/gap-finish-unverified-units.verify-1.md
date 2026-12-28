# verify-1 of gap-finish-unverified-units

## gap-finish-unverified-units-1 (rod sag)
- Ran scratch/verify-gap-finish-unverified-units-1/rods.mjs: rodsLayout(..., {length:500}) throws "no option length"; rodMargin 50 N down -> margin 15.873 pass; hand sag 0.333/0.625/1.542 pinned, 0.083/0.156/0.385 clamped at 300/370/500 mm, 25 N a rod. Matches.
- Code: guides.mjs:140 rods joint terms: [], guideFindings rods branch (359-365) only info findings; task.mjs:138-146 frameTerms returns none for rods/screws with the comment "Rods and screws span between holders at their ends, so the beam's own form does not reach them" -- and nothing adds the rods' own bending. So the gap is real; the error budget for a rods guide carries no sag term.
- But: 50 N is ROD_DEFAULTS.load, "a hand pushing the carriage" (an overload figure, not a working load); press-fit holders are nearer clamped (0.39 mm at 500 mm, 0.08 mm at the 300 mm default rod length); "1.5 mm, ten times a budget" uses pinned ends. rodsLayout is a cross-section layout, so not taking a length is by design, the span is cad's guide length. No check claims sag here, so it is a missing check, not a check passing wrongly.
- Verdict: partly, medium.

## gap-finish-unverified-units-2 (slip clutch directional)
- Ran the reviewer's clutchnl.mjs copied into my scratch: s=+1 lift 2.707 N, 133.6 N.mm, 0.50%; s=-1 lift 1.027 N, 50.7 N.mm, 0.65%; model 73.5, all pass with torque 30. Reproduced.
- Code elements.mjs:285-288: lift solved with tip held only radially, no tangential load; one torque. Physics check by hand: wedge 1.0606, C_rr 0.641, C_rt 0.33 -> linear P = 1/(0.641 +- 0.35) -> 1.01 / 3.4 N vs model 1.56; torque 49.7 / ~170. The tip does carry the tangential push (the same push the model multiplies into torque), so the coupling is real. Not in rests or README (425-430).
- Weighting: a 'pass' needs >= 2x the model torque, so the weak direction is still >= 1.38x the load at a pass: no passing clutch slips under its stated load. Only the 1-2x warn band and the reported number are wrong (a warn at 1.0-1.45x can actually slip). Friction uncertainty (0.2-0.6, rests) is already larger. Not tracked (no issue/PR on clutch; issues-2026-11-22 row 5 lists clutch elements as low priority).
- Verdict: confirmed, medium.
