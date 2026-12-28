# Verify performance (checker 1)

## performance-1 (fit overlap)
- Code fit.mjs:189-193 within() loops all corners of P in T's box, inside() (203-208) calls tris(faces) each time: confirmed.
- Re-ran nest.mjs: 480+960 0.53 s, 1760+3520 3.81 s, 6720+13440 53.1 s. Size product grows 13.4x then 14.6x; time 7.2x then 14x -> bilinear O(|P|*|T|), NOT worse than quadratic.
- Re-summarised their arm profile with my own parents.mjs: 23.0 s of 36.8 s self time is under within@fit.mjs:189 called from checkAssembly (assembly.mjs:817). Not fasten.mjs's own inside() use.
- Verdict: partly (substance right, "worse than quadratic" wrong). Severity medium (slow, not wrong; no blocked journey).

## performance-2 (seams)
- seams() printcheck.mjs:352-364: per unmatched edge, segs.filter + segs.some over all segments, plus hairline scan of all tris: O(open x all).
- Re-ran seams.mjs: 3,723 tris/351 gaps 4.19 s; 10,084/948 gaps 28.6 s. Confirmed quadratic.
- view.mjs:1056 calls check(tris, PRINTER, {slice:false}) synchronously in the drop handler; seams is run regardless of slice (printcheck.mjs:246). Confirmed on main thread.
- Verdict: confirmed, high. Tracked: no (no open issue/PR; not in docs/issues-2026-11-22.md).

## performance-3 (islands slicing)
- printChecks cad.mjs:1032-1035 calls check() every time; no findings cache: confirmed.
- cube.mjs re-run: 80 mm 1.38 s, 100 mm 2.49 s, 120 mm 4.85 s, 150 mm 3.77 s, 180 mm 4.39 s, 199 mm 4.82 s, 200 mm 29.2 s.
- The 200 mm 31 s figure is an outlier: cpu-prof shows sweep 20.4 s, i.e. the identical-layer skip (line 459) fails at 200 mm (pitch exactly 0.2, scanline/pixel boundary alignment), a separate pathology. Normal cost for big parts is 2-5 s; soap tray warm ~0.5-0.7 s of printcheck on quiet machine.
- Verdict: partly; medium.

## performance-4 (clip FE cache key)
- loads.mjs:85 key = [tris.length, tris[0], force, modulus, cell]; nu passed but not keyed. key.mjs re-run: h=6 and h=9 clips both 20 tris, same tris[0]. Clips used by arm and leg templates (support.clips in machines/*/assemblies). Taller clip -> higher stress, so stale value understates: a pass shown for a weaker clip.
- linkFE (:133) keys first 4 tris plus O and far, which usually change with link length: lower risk.
- Verdict: confirmed (code beyond doubt; end-to-end not run). high. Tracked: no.
