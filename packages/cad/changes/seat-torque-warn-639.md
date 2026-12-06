---
title: A torque given for a screw is warned about once it is past half of what the seat under its head takes
bump: patch
---

### Fixed

- `fasten.seat` passed any torque given for a screw up to the whole of what the seat under its head takes, although
  the clamp a torque gives scatters by a quarter to a third and the kit asks for a margin of two
  (`fixings.load_margin`), as it already does for a torque into a thread in plastic (`fasten.torque`). It now passes a
  torque whose clamp is half what the seat takes or less, warns past half, naming the most to tighten to (and a washer
  where one brings the pressure under half), and fails past all of it, as before.
- Where a torque fails the seat and the thread's washer would bring the pressure within what the seat takes but not
  under half of it, the failure no longer says the washer brings it "within" as if that were the end of it: it says the
  washer alone still warns, and names the most to tighten to on the washer.
- The same rule now holds where the head bears on a beam slot's lips (a blind or end-tap join's screw) and a torque is
  given: before, no torque given there was judged at all.

For someone upgrading: an M3 cap screw whose head sits on PLA, given 0.12 N m to 0.22 N m, used to pass `fasten.seat`
and now warns: tighten to 0.11 N m at most, or give it a washer. Past 0.22 N m it fails, as before. A design with no
torque given is checked as before. No printed size moves.
