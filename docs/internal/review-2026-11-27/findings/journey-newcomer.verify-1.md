# Verify journey-newcomer (checker 1)

## journey-newcomer-1: EXAMPLES ch.3 overwrites template lid, shadows box
- Copied packages/create-rulecad/template to scratch/verify-journey-newcomer-1/ws0: `cad check home/lidded-box` passes (all ticks, 24.8 g).
- Extracted ch.3 file blocks (EXAMPLES.md:126-212) into ws: lid.json and lid.js already existed and were overwritten; base.*, assemblies/box.json new.
- After: `cad check home/lidded-box` -> `! The lid sits on the box's rim: closest gap 1.6 mm` and `✗ Lid screwed to the box: no holes found in lid.body`. `cad values home/box` -> "doesn't work on an assembly". `cad check home/box` passes (the hinged box).
- EXAMPLES.md:8 says start from an `npm create rulecad` workspace. Test replay() (packages/cad/test.mjs:1953) does build on the real template but never rechecks home/lidded-box, so it goes unnoticed.
- Reproduced exactly. Severity: I'd put it at medium rather than high: chapter 3 itself works, the journey isn't blocked; the damage is a template example the maker didn't touch now failing, plus the loss of any edits they had made to the template lid (an unedited template loses nothing it can't recreate). It's a misleading or colliding document.
- Tracked: no open issue/PR found (searched "EXAMPLES lid", "lidded-box"; issues-2026-11-22.md has nothing).
Verdict: partly (substance confirmed, severity medium not high).
