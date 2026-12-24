---
title: a mistyped choice or depth gets a did-you-mean
bump: patch
---

### Fixed

- A choice one or two letters out of one there is (a hole's `kind: 'clearnce'`, a nut's kind, a head) is refused with
  a did-you-mean: `kind is clearance, close, loose, tap, pilot, insert or thread (got "clearnce": did you mean
  "clearance"?)`. A word of four letters or fewer is suggested only one letter out.
- A clearance hole with no depth, given a key one or two letters from `depth` (`dpeth`), says so: `hole needs depth,
  the thickness it passes through, in mm (it was given "dpeth": did you mean depth?)`.

Upgrading: only the words of these refusals change; nothing that was drawn before is drawn differently, and no
printed size moves.
