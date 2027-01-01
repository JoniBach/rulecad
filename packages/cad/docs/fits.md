# Assemblies: fits and placing

Part of [the `cad` reference](../README.md): how an assembly places objects together and checks how they fit. Screws,
joints, motors and frames have pages of their own, linked from [Assemblies](../README.md#assemblies).

<!-- contents -->
**Contents**

- [Fits](#fits)
- [Placing items](#placing-items)
- [Progress](#progress)
- [Values for the parts of a component](#values-for-the-parts-of-a-component)
- [Values from other parts](#values-from-other-parts)
<!-- /contents -->

## Fits

`projects/<project>/assemblies/<name>.json` places objects together. Positions are expressions over rules and the
other items' variables, so a keycap can sit exactly where its slot meets the switch stem:

```json
{ "title": "Keycap on an MX switch", "kind": "fit", "uses": ["mx", "printer"],
  "requires": { "keycap": "^0.2.0" },
  "items": [ { "id": "switch", "object": "mx-switch" },
             { "id": "cap", "object": "keycap", "at": [0, 0, "switch.housing_top - cap.lift"] } ],
  "fits": [ { "a": "cap.cap", "b": "switch.stem", "min": "-printer.hole_comp", "max": "printer.fit", "note": "Slot over the stem" } ] }
```

- **fit** assemblies check how parts go together: no overlaps, and the closest gap for each `fit` within its range,
  from `min` to `max` in millimetres; a gap outside it fails (within 1 µm of a bound passes). A negative `min` is a
  press fit: the two may run into each other no deeper than that, measured as a depth (the volume they share over the
  area where they meet), so a knob 1 mm into a block fails a fit whose `min` is -0.05. A negative `max` asks for at
  least that depth, for a press fit that must grip.

  Round a pin pressed into its hole the depth reads a little deeper than the interference (0.33 mm for 0.3 mm round a
  3 mm pin). A `min` below -1 is refused as deeper than any press fit, and a `min` above its `max` is refused
  (`fit.range`), on a fit of any kind (a gap, an `engage`, a `seat`, a `shaft`). Where two parts may overlap by any
  amount (a rod through a part, an end cap's pegs in a beam, a reference part drawn into another), say so with
  `"overlap": "allowed"` in place of the `min`.

  Supports are left out: they're snipped off first. Overlaps are measured by Manifold where it is installed and can
  read both parts; else by JSCAD, whose unions can leave seams open (a flat face of no thickness across a bore). Such
  a face measures nothing, by itself or beside a real overlap, which fails by its own volume. An overlap under 0.5 mm³
  that only JSCAD measured is a warning that says how to measure it with Manifold, not a failure (in the overlap check
  and in a fit it puts out of range), and `--sweep` through one warns that the parts "may hit".

  Where JSCAD finds faces that close into no solid and are no flat film, the overlap still fails, its volume given as
  "about", with the same advice. Objects with `"role": "reference"` (the MX switch) model things you don't print:
  drawn faint, never exported.

## Placing items

- **Near an anchor:** a fit can name an item's faces near one of its anchors, `"a": "case@pivot"` (with `"within": 6`,
  mm; 10 by default): the pocket round a pivot rather than the whole case. A fit's finding says where its closest gap
  is (`at` in `--json`) and which anchor that's nearest (`… 0.4 mm from link@mount`).
- **plate** assemblies lay objects out on the bed: they're checked as one print and `export` writes one 3MF with an
  object per part. Supports are kept.

  Two parts of a plate nearer each other on the first layer than the printer needs (its `print_gap` and twice its
  `foot`) print as one, and `cad check` warns of them (`plate.near`), as `cad plates` does. An object's own bodies are
  left out, and so are the parts of an assembly that is no plate, put on the plate as one item.

  Two items meant to be that near are left out where the plate says they meet: both named in its `"printInPlace"`, a
  joint between them, or a fit that `fastens` them, has `"overlap": "allowed"`, a `min` below 0, or a `max` under what
  the printer needs. A `max` beside a `min` above 0 does not say so: that fit asks for a gap, and the two would fuse.
- **Turning:** `"rotate": [0, 180, 0]` turns an item (degrees about x, y, z, in that order) about its own origin
  before `at` moves it: a pod on a side mount, or a lid modelled face down as it prints.
- **Components:** an item can be a whole assembly (`"assembly": "keycap-on-switch"`). Its parts, fits and `requires`
  come along, named per copy (`key-1-1.cap.cap`), and its overlaps are still checked inside each copy. `set` and
  `from` change the parts inside it ([below](#values-for-the-parts-of-a-component)).
- **Repeats:** `"repeat": { "x": { "count": "plate.cols", "step": "plate.pitch" }, "y": { … } }` places a grid of
  copies, `key-0-0` to `key-2-2`, starting from `at`. Counts and steps are expressions, so the plate decides the grid.
- **Layouts:** `"repeat": { "layout": "staggered-55-arrows", "step": "plate.pitch", "per": { "cap.units": "u",
  "cap.row": "row", "cap.legend": "legend" }, "each": { "cap.profile": "oem" } }` places a copy at each key of a
  layout file (`key-0-0` is the back row's first key). `per` sets a component's inputs from each key's own properties
  (a key without one keeps the default), and `each` sets the same value on every copy, so the layout says what each
  key is: its width, its sculpted row, its legend.

  (Older forms, `width`, `rows` and `plate/<layout>`, still build.) In a layout, `"defaults": { "legend": "@label" }`
  gives every key its label as its legend; a key's own properties override it. A keycap takes a second legend too
  (`legend2`, at `legend2_anchor`), such as the shifted character above the plain one; the two must stay a stroke
  apart.
- A fit with `*` applies to every copy: `{ "a": "plate", "b": "key-*.switch.bottom", … }`. With `*` on both sides,
  each copy is checked against every other copy near it: `{ "a": "key-*.cap", "b": "key-*.cap", "min": 0.5 }`.
  Repeated fits are reported together: the worst case, and how many of the copies are in range.
- **Screws** join parts with a `fasten` ([Screws, pins and magnets](fasten.md)), which knows the screw: it follows each one through the
  holes as drawn, chooses its length, and puts it on the shopping list. A gap fit can't see holes: a board that rests
  on its bosses passes even when the bosses are in the wrong place.

  The older **holes fit** follows a board's mounting holes into what they screw into, without the screw:
  `{ "holes": "pcb.board", "into": "case.body", "depth": "m2.insert_length" }`, each path clear for `depth` mm and
  solid within `ring` mm of it (default: the hole's diameter) half way down, `"direction": "up"` for screws from
  below.

  Where a holes fit and a fit that `fastens` join the same two items, `cad check` says the fasten that would stand for
  both, with the entry to paste (`fasten.suggest`, a note), and `cad add fasten <project>/<assembly> --from-fits` puts
  it in their place ([From the older forms](fasten.md#screwed-joints-fasten)). A `fasten` with `"holes": "pcb.board"` holds a board's holes to its thread's clearance
  hole as the fab drills it, with nothing added for a printer ([the worked examples](../EXAMPLES.md), chapter 6).
- `requires` pins versions (`^` same major, at least this version, 0.x included, since a minor release never breaks a
  fit here; `~` same minor); an item can use a release: `"object": "keycap@0.2.1"`, or a variant: `"keycap:oem-r3"`.
- The check names any `estimate` rule an assembly relies on, through its positions or its objects, so guesses get
  measured.
- `check`, `preview` (`--explode` lifts each kind of object above the last: plate, switches, keycaps), `show`, `link`
  and, for plates, `export` all take `<project>/<assembly>`.

## Progress

- **Progress:** a check that runs longer than two seconds says what it is doing on one line of the terminal (building
  each item, the overlaps part by part, each fit, the joints, the finite-element checks of loads and motors, the
  gait's poses), cleared before the findings. Output sent to a file or a pipe, and `--json`, get no line; `--progress`
  shows it anywhere, from the start, for any command that builds an assembly.

  The first check of an assembly in a workspace says first that it builds every part and takes minutes, and that later
  checks are kept. A program passes `progress` to `buildAssembly`, `sweep` and `checkAssembly` and gets `{ stage, … }`
  events (`lib/progress.mjs` says each).

## Values for the parts of a component

An item that is an assembly takes `set` and `from`, as an object does. Each value is named by the item inside and its
variable:

```json
{ "id": "left", "assembly": "leg", "set": { "foot.w": 16 }, "from": { "knee.pin.d": "axle.d + 0.2" } }
```

- `foot` is an item of `leg`. `knee.pin.d` goes on through `knee`, an item of `leg` that is an assembly itself, to the
  `d` of its item `pin`. `"set": { "foot": { "w": 16 } }` says the same as `"foot.w": 16`: give a value one way only.
- `set` takes figures, or the name a text or a choice holds. `from` takes expressions in the names of the assembly the
  item is in, not of the one inside.
- A pose sets the same names after the item's own (`"left.foot.w": 18`), and `--set left.foot.w=18` does on the command
  line. Two items of one assembly given different values are two different parts, each on the cut list and the plates at
  its own size. A pose changes how the part it names is drawn, not the size `cad plates` prints it at.
- Only the variables of objects can be given. A beam, a bought part or a motor inside takes none: have it read an
  object's variable there (`"length": "foot.w * 10"`), and give that.
- A name nothing inside has, and a value the variable does not take, are refused (`assembly.set`), with the field to
  change. So is a field an item's kind does not read, such as `set` on a beam.

Where several give one variable, the later in this list wins, for an object and for a component alike:

1. the object's own value, or its variant's
2. the item's `set`
3. the item's `from`
4. the pose being built
5. `--set` on the command line
6. the item's own layout (`width`, `each`, `per`, `rows`)

What an assembly gives a component's item, by any of these, wins over the first four inside the component. The layout of
the item inside still wins over it.

## Values from other parts

(An object can also read another object directly, outside any assembly: see "Other objects' numbers" under [Variables](../README.md#variables).
That suits a case built around one board; `from` suits values that only mean something where items meet.) An item's
`from` sets inputs from other items' values, in the assembly's names: `"from": { "usb_y": "board.pcb.pico_y" }`.

Every item is built before any is placed, so positions can refer to items listed after them (the board placed under
the case's top while the case is built from the board's Pico position). `"place": false` builds an item only for its
values: the PCB build's print plates (`staggered-pcb-case`, `staggered-pcb-plate`) take the board's numbers without
the board being on the bed. In assemblies a board counts as a reference: checked, drawn faint, never in a print file.
