# Changelog: @rulecad/pcb

What changed in each release, for someone upgrading a workspace. A **drilled size** here is a dimension the fab
makes (a hole's diameter in the drill file). Each release says whether any drilled or printed size moved, and why.

## 0.6.0: diodes are wired the right way round, with pad 1 as the cathode; routeStore keeps the autorouter's results where its caller says; pcb ships tscircuit's notice for the code it follows

### Fixed

- A net or track joined to a diode's `cathode` now reaches the diode's cathode. The board engine used to name a diode's two ports by the order of its pads, the first one the anode, whatever the pads said they were. On a DO-35 diode (`do35()`) the first pad is the square cathode pad, so every net joined to `D.cathode` went to the round anode pad instead, against the band printed on the board. A pad named `cathode` or `anode` (or `K`, `A`) is now that end; a diode whose pads are only numbered has pad 1 as its cathode, as KiCad and assemblers number a diode's pads.
- A diode's cathode is now its pin 1 in every file the board makes: the KiCad board and schematic, and the placement file. The keyboard's SOD-123 diodes (`keyboard()`) are turned half round on the back so that pad 1, the cathode, is on the row's side. Their copper and the bar printed by each one do not move; the KiCad files and the placement file change (each diode is placed at 180° rather than 0°).
- A diode with other than two pads, or with both pads at the same end, is refused with a message saying how to name them.

### Changed

- A diode's ports are `pin1` (also `cathode`, `neg`, `K`, `1`) and `pin2` (also `anode`, `pos`, `A`, `2`). The names `left` and `right`, which meant the first and second pad, are gone: use `cathode` and `anode`.

### Boards made before this change

- **thin-picro macropads** (`examples/thin-picro`, `macropad:front` and `macropad:rear`), and any other board with `do35()` diodes: every diode was wired backwards. Fitted by the band on the board, no key reads with COL2ROW firmware. To tell: on the old board, the row's track (the one running along to the next diode in the row) goes to the round pad. A board already made works if each diode is fitted with its band at the round pad, the opposite of the band printed on the board, or with firmware set to ROW2COL.
- **Keyboards made with `keyboard()`**, hand-soldered by the printed bar: these were right, and still are. Assembled by a fab from the old placement file, or drawn from the old KiCad files, every diode may be reversed, because those files gave the anode as pad 1. To tell: in the old KiCad board, each diode's pad 1 is on its switch's net. Check an assembled board's diodes: the band (cathode) should be on the side of the row track; if it is on the switch's side, set the firmware to ROW2COL.
- Build the boards again to get new Gerbers, KiCad files and placement files. The macropads' tracks to their diodes move; no printed size moves.

### Added

- `routeStore({ get, put })` sets where the autorouter's results are kept, in place of the `RULECAD_ROUTE_CACHE` folder: `get(key)` gives a route's JSON text or nothing, `put(key, text)` keeps one, each key the 64 hex digits of a SHA-256 of the router's input and version, as the folder's file names are. `routeStore(null)` goes back to the folder. cad uses it to run board designs in its sandbox, which can't write files: the routes found there go back to cad, which writes them.
- Upgrading: nothing to do; without a store the folder is used as before. No printed size changes.

- A note, THIRD-PARTY.md, shipped with the package and linked from a new Licence section in the README: `fixedTraces` in circuit.mjs follows `withFixedTraces` in tscircuit's core, which is under the MIT licence, and the note carries that licence's copyright notice and text, as the licence asks. It also says that `@tscircuit/copper-pour-solver`, one of pcb's dependencies, is published without a licence although its repository is MIT. The code is unchanged: no board, and no printed size, changes.

## 0.5.5: tracks finished for the fab, a route cache, a footprint for MX or Choc switches

### Added

- `hybridSwitch(name, x, y, mx, choc)`: one footprint that takes a Cherry MX or a Kailh Choc v1 switch, soldered.
  Both switches' pins keep their own holes, a pair per pin (pin1: MX's pin 1 and Choc's pin 1; pin2 likewise), joined
  by a track. The centre hole is MX's 4.0 mm (a Choc post fits it); each side's two pegs, 0.42 mm apart, share one
  hole round both (2.12 mm).
- A switch or diode with more than one pad on a pin draws as one symbol in the schematic, as chips already did.
- `finish: true` on a board: once routed, every track leaves its surface-mount pads square to the pad's edge, and
  every acute corner between tracks of a net is filled (`@rulecad/smooth` 0.2's `finishCircuit`), kept tracks too. A
  new check reports any left: it fails a board that asks for finishing, and tells any other board. The kept-routing
  check counts a source's track redrawn to leave its pad square (the same ends) as the source's.
- A route cache: with `RULECAD_ROUTE_CACHE` set to a folder (cad sets its workspace's `.cache/routes`), the autorouter's
  result for an input it has routed before is read back, not searched again: a board changed only after routing
  (its finish, repairs, checks, or the library) builds in seconds, not minutes.
- Checks: a board whose keys are wired straight to GPIO (`matrix.direct`, `{ K1: 'GP20', ... }`) is checked for no
  GPIO used twice, in place of the row and column check.

### Drilled and printed sizes that moved

None: existing footprints are unchanged. A board with `finish: true` gets new copper (square exits, corner fills).

## 0.5.4: a board's mounting holes named by thread (Fixings 3)

### What reads fixings now

- `mount(thread, x, y, { fit, d, keepout, set, sets })` sizes a board's own mounting hole from the thread's rule set
  through `@rulecad/fixings`: `mount('M2', x, y)` is `m2.clearance`, 2.4 mm, the normal clearance hole of ISO 273. The
  fab drills it, so no printer's compensation is added. `{ fit: 'close' }` and `{ fit: 'loose' }` take ISO 273's other
  two holes.
- `{ d }` keeps a hole the board's maker gives (a Raspberry Pi Pico's 2.1 mm), and refuses one no wider than the thread.
- `mount` refuses a non-thread, a whole screw's name, a hole the screw would not pass, an unknown option or fit.
- The keyboard recipe's corner holes (`mount_holes: 1`) are now `mount('M2', ...)`.
- New dependency: `@rulecad/fixings`.

### Drilled and printed sizes that moved

None. The keyboard recipe's corner holes stay 2.4 mm (`m2.clearance`, as before). The thin-picro module in the
repository keeps the Pico's 2.1 mm holes through `{ d: 2.1 }`, so it fits cases made for a Pico; its fab files are
unchanged.

### What a workspace should change

- A board that typed its mounting hole's diameter can name the thread instead: `holes: [mount('M2', 10, 5)]`. Typed
  holes keep working.
- In cad, a case under a board can read the board's holes (`v.pcb.board_holes`), draw an insert's boss under each
  with `v.fixings.insertBoss('M2', ...)`, and the assembly can screw the board down with a `fasten` through the
  board's own holes (`"holes": "pcb.board"`). cad's EXAMPLES, chapter 6, does this end to end.
