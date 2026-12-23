# topopt verify-1

## topopt-1 (stress results a third grey)
- Code: topopt.mjs:1182 betaMax = 8 for lightest; stop test at 1230 checks volume settle + peak <= 1.02 limit, no greyness. cad optimise.mjs:322 reports grey only for mill/cast/symmetry/extrude. Confirmed by reading.
- Ran scratch/verify-topopt-1/grey.mjs: stress 40 grey 0.334 (peak 40.0, 611 steps); stress 20 grey 0.324; volume 0.6 grey 0.115. Reproduced exactly.
- Consequence check (thresh.mjs): threshold the stress-40 result at 0.5 and re-analyse on the same 2 mm cells with no filter: peak 28.2 MPa (reported 40.0); stress-20: 20.0 (reported 20.3). Compliance also lower (103 vs 128).
- fine.mjs: refine to 1 mm cells, 0.5 iso: 33.7 MPa (linear) / 34.2 (stairs), under the 40 limit.
- So greyness is real and unreported, and the reported peak is not the drawn part's, but in this case the drawn part is LESS stressed: grey cells are counted as weak-but-stressed and thresholding thickens members. The "exceeds the limit by tens of per cent" impact is not shown; the README's L-bracket 26.2 -> 36.6 gap is attributed by README.md:205-209 to the sharp re-entrant corner on finer cells, a documented limit, not greyness.
- Verdict: partly, medium.
