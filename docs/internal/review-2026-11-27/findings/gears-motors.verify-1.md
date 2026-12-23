# verify-1 gears-motors
## gears-motors-1: confirmed, high
core.mjs:451 contact uses need, not centre. offc.mjs reran: 31 mm -> reported 1.635, true 0.743; 32.5 -> contact() pass, Infinity play, NaN error. mesh.centre warns at >=30.5 (backlash>0.4), partial mitigation. Not tracked (gh issue search, issues-2026-11-22.md).
## gears-motors-2: partly, medium
No tip shortening confirmed; mesh passes negative clearance (18/18 x1: -0.165). contact() fails it (interference), and cad assembly runs contact (measured(), assembly.mjs:483,733), so cad check catches jams. Only mesh() alone misses it; low-clearance cases do not jam.
