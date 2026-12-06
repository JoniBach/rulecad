---
title: Every cad finding code has a test that builds its fault
bump: patch
---

### Changed

- Every finding and refusal code `cad` gives at fail or warn now has a test that builds a design wrong in that one way
  and expects the code (issue #390): the edit commands' refusals, `cad measured`'s, an object's own warnings, `cad
  kit`, `cad plates`, `cad coupons` and `cad measure`, an assembly's fits, pins, magnets and boards, the motor and shaft
  checks, a part's analysis, machines (plots, tasks, gaits, wires, the streamer's axes), frames (sizing, a printed
  beam's creep, a lead screw's coupler, a profile's outline), the jigs and bevel gears. 80 codes that had no such test
  have one, so a check that stops failing what it should is seen. The 31 codes `cad` gives only as a note or a pass
  (`mesh.ratio`, `poses`, `guide.travel` ..) have no fault to build: `test/check-codes.json` now lists them apart, as
  its `notes`. The guard no longer takes a line that holds a code at pass or info, or holds that it is not there, for
  a test of that code's fault, and a code goes on the notes only with a test that holds it at pass or info.

For someone upgrading: nothing changes in what `cad` does or prints; no printed size moves. Two faults the tests met
are left for issues of their own: a task whose tool is on no chain of joints is refused by `cad check` with the
robots library's words before `task.chain` can say it, and a guide reads a lead screw's coupler from the kit's rule
sets only, never a workspace's own copy.
