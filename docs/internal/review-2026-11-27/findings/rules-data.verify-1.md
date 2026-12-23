# Verify rules-data (checker 1)

## rules-data-1: pla has no strength_z
- I downloaded the sheet myself from the cdn.shopify.com URL in pla.json (it is byte-identical to the reviewer's copy) and also the impresoras3d V2.0 copy cited for modulus. I read the text with PDFKit (scratch/verify-rules-data-1/t.swift). Both say "Tensile Strength (Z) ISO 527, GB/T 1040 35 ± 3 MPa" and "Density ISO 1183 1.24 g/cm³". CONFIRMED.
- pla.json has no strength_z, and its density is 1.26 marked spec. Every other kit plastic (abs, asa, petg, pa_cf, tpu, pla-prusament, the polylites) has strength_z.
- The comment at cad/lib/measured.mjs:155-157 says "which PLA's data sheet does not give". That belief is wrong, and both copies of the sheet show it.
- Readers: cad.mjs:394 takes min(strength, strength_z ?? Inf), which gives 39. The report line (cad.mjs:351/402) then says just "strength" rather than "across its layers", and the generic caveat at :360 says printed parts are weaker across their layers. fixings/strength.mjs:56 falls back to 39 but prints a note, and fixings README:583 documents this for PLA. frames printing.mjs:142/271 and printed.mjs:134 use 0.6 × 39 = 23.4 when strength_z is absent. That is BELOW 35, so frames is conservative for PLA. The claim of "every optimised or screwed PLA part optimistic" is overstated.
- test.mjs:415 does tolerate the absence. Confirmed.
- Severity: the data error is real (11% optimistic in cad analyse safety factors, and in printed-bolt figures, which carry a note). The kit's margins are about 2×, the fixings path flags the fallback, and frames errs safe. I rate it medium. Verdict: partly.
