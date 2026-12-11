---
title: A screw into a printed thread drawn for a smaller screw fails fasten.end, and no fasten.load passes beside a failed end
bump: patch
---

### Fixed

- `fasten.end` took a hole for a thread drawn to print when it measured like one, without asking whether the thread
  was drawn for this screw. A screw into a thread printed for a smaller one (an M10 screw into a thread printed for M8,
  tips about 7.1 mm across) passed, and its strength was worked as a whole thread, though the screw would cut the
  plastic away to go in. It now fails when the thread's tips are narrower than this screw's own thread is drawn (the
  narrower of the two fixings draws, for a printed bolt and for a bought screw), less `FASTEN.size`, and names the
  thread the tips look drawn for and the screw that fits it. A thread drawn for a printed bolt, a little narrower than
  one for a bought screw, still passes. The fail for a thread drawn for a larger screw (since #710) now names the
  thread it looks drawn for too, and now holds for a printed bolt as well as a bought screw: an M8 printed bolt into a
  thread printed for M10 passed before, though its teeth reach nothing.
- `fasten.load` was worked out, and could pass with a margin, beside a `fasten.end` that failed (a clearance hole with
  no nut, a thread for another size): a figure with nothing behind it. Where any of a joint's screws fails
  `fasten.end`, `fasten.load` is now a note saying the load is not worked out until the end is put right.
- Upgrading: a design whose screws go into printed threads drawn for a smaller screw now fails `cad check`; use the
  screw the thread is drawn for, or draw the thread for this screw; so does a printed bolt into a thread printed for a
  larger one. A joint with a failed end, which failed already, shows its load as a note in place of a margin. No
  printed size moves, and the kit's examples keep their verdicts.
