---
title: cad check takes every plate cad plates writes
bump: minor
---

### Fixed

- **`cad check` no longer refuses a plate that `cad plates` wrote** with `not allowed here`. The form of an assembly's
  file (`schemas/assembly.schema.json`) lacked six fields of a printed fitting, so these could be drawn and laid out
  but not checked (#1147):
  - `carriageDepth`, a belt clamp's: how deep the carriage's holes are tapped, mm. Every plate of a belt guide on a
    carriage whose holes have a depth has it;
  - `pitch`, mm: a nut carrier's, from nut to nut along the slot (every plate of a rail guide with `"nut": "printed"`
    and more than one nut), and a wheel plate's, from wheel to wheel along the beam;
  - `wheel` and `wheels`, a wheel plate's: the wheels' rule set, and how many;
  - `mode`, a slider's: `over` or `in`;
  - `rail`, a rail jig's: the rail it centres, which `guide.jig` told you to write.
- A generated frame's `join` takes `nut`, the slot nuts of its printed fittings, as its page said and as the frame
  always read it. `cad check` refused it.
- A drag chain's end (`"kind": "drag-chain-end"`) can be written in an assembly at all. Its `holes` are pairs,
  `[[x, y], ...]` in mm from the bracket's middle, but the file's form took only plain numbers, so every one was
  refused. A castor plate's `holes` are still its two spacings, `[x, y]`.

A misspelt field is still refused, by its name. Upgrading: nothing to change. If you took one of these fields out of a
plate to have it checked, run `cad plates` again.

### Printed sizes that moved

- None.
