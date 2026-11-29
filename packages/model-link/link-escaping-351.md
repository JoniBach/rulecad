---
title: a link's filament slots and fab files are checked before the page offers them
bump: patch
---
### Fixed

- A part's filament slot (the sixth field of a link's `parts`, or a placed shape's `slot`) was written into the 3MF's Bambu settings as it was, so a link whose slot read `2"/><metadata key="evil" value="1` put markup of its own into the slicer project. `decode()` now refuses a link whose slot is not a whole number from 1 to 16 ("a part's filament slot must be a whole number from 1 to 16"), and `threemf()` and `bambu3mf()` write each extruder as a number, refusing a slot that is not a whole number from 1 to 16 (no slot is slot 1, as before; a slot given as the text "2" is still written as 2). `fromParts()` and `fromShapes()` store a slot as a number.
- A board's fab file was checked only for a `.zip` name and base64, so a link could offer any bytes under the page's "Download for JLCPCB" button. `decode()` now reads the zip's list of files (nothing is unpacked) and refuses the link ("the link's fab file is not a board's zip …") unless the bytes are a zip from the first byte, the names in its list match its entries, no name leaves the zip's folder, and every file is a board's: Gerbers (`.gbr`, `.gtl`, `.gbl`, `.gto`, `.gbo`, `.gts`, `.gbs`, `.gtp`, `.gbp`, `.gko`, `.gm1`, inner layers `.g1`, `.g2`, …, `.gbrjob`), drill files (`.drl`, `.xln`), the parts list and placement (`.csv`, `.pos`) and notes (`.txt`).
- Upgrading: every link rulecad makes still opens; all 123 links in the public archive (7 of them with fab zips, 5 with parts on other slots) were decoded with the new checks. A hand-made link with a slot of 0, above 16 or written as text, or a fab zip holding other files, is now refused. No printed size changes.
