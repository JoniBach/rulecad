---
title: every refusal carries a code, the field and the value
bump: minor
---

### Added

- **Every refusal carries a code.** What a function refuses now carries a `code`, the `field` refused
  (`board.parts[0].pads[1].x`) and the value it `got`. The words of a refusal it already made are the same but where a
  line below says otherwise (#1002).
  - `pcb.input`: a value missing, not a number, out of its range or not one of its words.
  - `pcb.fit`: sound values that do not go together, as a pin in two nets.
  - `pcb.name`: a part, a pin, a net, a layer, an option or a standard footprint there is none of.
  - `pcb.file`: text that can't be read as a KiCad board or footprint.
  - `pcb.limit`: a model or a KiCad file larger than the most that is read.
  - `pcb.router`: the autorouter is needed and can't be run.
  - `pcb.unrouted`: connections left with no track.
  - `pcb.fab`: the fab files can't be made as asked.

### Changed

- A wrong value inside a board, a circuit, a board's Circuit JSON, a rule set or the options is refused by its name. It
  stopped with a JavaScript error, or one of a library underneath ("radius must be finite and positive"), or it was
  taken and drawn wrong.
- So these are refused where they were taken: a pad, a hole, a track, a via or a part's outline with a size that is not
  above 0; a place or a size that is not a number; `null` for an option that has a default; and a KiCad file where a
  part, a pad, a track or a via has no place or size, or one that is not a number.
- Four of those were drawn, and need a value now:
  - a track in `traces` with no `width`: give one, for example the board's `track`;
  - a plated pad with no `hole`: give its drill's diameter, or make it a surface pad (`smd: true`, `w`, `h`);
  - an item of `silk` with neither `text` nor `rect`, which drew nothing: take it out;
  - a pad's `hint` that is empty: leave it out.
- `mountHole` refuses a figure in `set` that is not a number above 0. One that is text was passed over for the kit's own.
- What a route function of your own gives back is held to `{ traces: [{ route, source_trace_id, vias }] }`, each point of
  a track with its `route_type`, place, width and layer, and each via with its place and its two sizes.
- `clearLabels` given a step of `null`, and the id of a net or a port that is not a number, are refused. They ran for ever.
- Where the value given is of the wrong kind, the refusal says so first. It could say something further on instead, as
  "no part U1 in the circuit" for a circuit whose list of parts is broken.
- When one of the autorouter's ways of routing can't take a board at all, the next is tried. The build stopped there.

Upgrading: nothing to do where a board's values are numbers. If your code tells one of these errors by its words, use
its `code`.

### Fixed

- `png` and `schematicPng` make the folder of a picture only once the picture is drawn. They left an empty folder when
  the board could not be drawn.
- `fromKicadPcb` reads an unplated slot. Its hole had a size that is not a number, so a board with one could be cloned and
  not drawn. It is now a round hole as wide as the slot is long, with the slot's own sizes in `slot`, and `clone` says so
  in its notes. A rule set cloned before this is still read: clone the board again to get the size of its slots.
- A surface pad whose copper KiCad sets off its place is no longer given a hole of infinite size.
- The round pads of a standard footprint (`bga64`) and the tab of `sot89` have their size. A board with one could be
  checked, and no fab files could be made of it.

### Printed sizes that moved

- None.
