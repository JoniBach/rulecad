# fixings verify-1 notes
Scratch: scratch/verify-fixings-1/ (p.mjs, q.mjs)
- fixings-1 confirmed high: repro exact. cad fasten.mjs seat cap (most=seatForce) limits M3 cap/PLA to 550 N (~half strip) but not with washer / metal under head / unknown seat. Not tracked.
- fixings-2 partly medium: strip area overstated as computed from drawn geometry (ratios match reviewer); hole_comp makes as-printed overlap larger (+0.05 mm radius), ratios ~1.7-2.1x; breaking load overstated 0-38% at default depth since tension governs; full only with short depth.
- fixings-3 partly medium: overlaps reproduced; info states %, README documents cost; hole_comp counted; README lead-screw nut is mate bought -> 41%.
- fixings-4 confirmed medium: no strain check; visible in text; fails on first insertion.
No open issues/PRs cover any.
