# @rulecad/pcb

Circuit boards from rules, for `@rulecad/cad` designs with `"engine": "pcb"`. Footprints come from rule sets
(datasheets, KiCad's library) rather than numbers in code. The keyboard router draws every matrix track by rule, with
one diode per key on the back. The output is what a fab needs: Gerbers, drill files, a JLCPCB BOM and placement file,
and KiCad files.

**No framework.** The board is written directly as [Circuit JSON](https://github.com/tscircuit/circuit-json), an open
data format, and the work is done by tscircuit's framework-free libraries: footprints (footprinter), the autorouter,
the design checks, and the KiCad and drawing exporters. The Gerber and drill writer is tscircuit's too, copied into pcb
as it was published ([vendor/README.md](vendor/README.md)), as its package asks for the whole of tscircuit to be
installed beside it. React, which tscircuit's own board-building layer uses, is never loaded, and tscircuit itself is
never installed; rulecad's tests fail if either changes.

**The install.** Installing @rulecad/pcb into an empty folder brings 90 packages and takes about 110 MB of disk
(measured in December 2026, for the version after 0.12.0: about 12 seconds on a fast connection; 0.12.0 and earlier,
which installed tscircuit, brought 363 packages and about 850 MB). Every package comes from npm, and none runs a script as it installs. Two copies of React
are among them, unused: tscircuit's design checks import a small library for the drawings they make when debugging,
whose own dependencies are built on React. `npm audit` lists security advisories in what is installed (8 in December
2026, in the `zod` checker tscircuit's libraries are built on and in that drawing library's page router); their fixes
need newer major versions than those libraries accept so far, and rulecad's repository has Dependabot watch for them.
`@rulecad/cad` alone installs none of this: pcb is an optional add-on to it.

**The autorouter is installed on its own.** Most boards are drawn whole by rule. A board that leaves connections to
the autorouter (a Pico under a keyboard, or `autoroute: true`) needs tscircuit's capacity autorouter, which brings
about 50 more packages and 160 MB, tscircuit's core and React among them, and one library npm fetches from
[its repository on GitHub](https://github.com/tscircuit/pcb-trace-linter) rather than from npm, so installing it needs
to reach GitHub as well as npm. Install it beside pcb, at the version pcb is tested with:

```sh
npm install @tscircuit/capacity-autorouter@0.0.982
```

A board that needs it, built without it, stops and gives that line. A board whose routes are all kept in the route
cache (below) needs no router: its tracks are read back, and the router is loaded only for a route that isn't kept.

**Any board.** Place parts from rule sets or any standard footprint, turn them in quarter turns, join their pins with
nets, and let the autorouter draw the tracks:

```js
// projects/macropad/objects/pcb.js: four keys wired straight to a XIAO, and a Qwiic socket for a small display
export function main(v) {
  const { xiao, mx, qwiic } = v.pcb, p = v.mx.pitch;
  const keys = Array.from({ length: v.keys }, (_, i) => mx(`K${i + 1}`, (i - (v.keys - 1) / 2) * p, v.key_y, v.mx));
  return {
    center: { x: 0, y: 0 }, width: p * v.keys + v.margin * 2, height: v.height, thickness: v.thickness, track: v.track, autoroute: true,
    parts: [
      ...keys,                                                       // one MX switch per key, from the mx rules
      xiao('U1', 0, v.mcu_y, v.xiao),                                // pins labelled D0..D10, 3V3, GND, 5V from the xiao rules
      qwiic('J1', v.qwiic_x, v.mcu_y, v.qwiic, { rotation: v.qwiic_turn }) // turned to face the board's edge
    ],
    nets: { GND: ['U1.GND', 'J1.GND', ...keys.map((k) => `${k.name}.pin2`)], SDA: ['U1.D4', 'J1.SDA'], SCL: ['U1.D5', 'J1.SCL'],
      ...Object.fromEntries(keys.map((k, i) => [`KEY${i + 1}`, [`${k.name}.pin1`, `U1.D${i}`]])) },
    traces: [], silk: [], holes: []
  };
}
```

- **Parts:** `xiao`, `qwiic`, `jstph` and `header` take their sizes and pinouts from rule sets in @rulecad/rules (each
  value with its source); `part(name, footprint, x, y)` takes any footprinter name: `soic8`, `0603`, `sot23`,
  `jst4_sh`, `pinrow4` (SMD or through-hole). Options: `rotation` (0, 90, 180, 270), `layer`, `mpn`, `labels`.
- **Silkscreen:** each entry of a board's `silk` is a label, `{ text, x, y, size, layer, rotation }`, or a solid bar,
  `{ rect: { x, y, w, h }, layer }`. Its `layer` is `'top'` or `'bottom'`; left out, it goes on the top. Any other
  layer is refused, naming the entry, as no fab file would print it.
- **Mounting holes, by thread:** `mountHole('M2', x, y)` (its old name, `mount`, works for one more release) is a
  board's own hole for an M2 screw, sized from the thread's rule set through @rulecad/fixings: `m2.clearance`, 2.4 mm
  (ISO 273's normal clearance hole). The fab drills it, so
  nothing is added for a printer. `{ fit: 'close' }` or `{ fit: 'loose' }` take ISO 273's other two holes; `{ d: 2.1 }`
  takes a hole the board's maker gives (a Pico's), refused where it is no wider than the thread; `{ keepout: 1.5 }` keeps
  the router's tracks that far from the hole's centre. Put the result in the board's `holes`: `holes: [mountHole('M2',
  10, 5)]`. In a cad design, `v.pcb.mountHole` reads the workspace's own thread set (`rules/m2.json`) before the
  kit's. The keyboard recipe's corner holes (`mount_holes: 1`) are `mountHole('M2')`. A case reads them (`board_holes`) and puts an
  insert's boss under each (`v.fixings.insertBoss('M2', ...)`); an assembly then screws the board down with `fasten`
  and `"holes": "<item>.board"` (cad's EXAMPLES, chapter 6).
- **Parts from KiCad:** `fromKicad(text)` turns a KiCad footprint (`.kicad_mod`, KiCad 6 or later; open a KiCad 5
  one in KiCad and save it first) into pad data (y up) and its courtyard (but not its body: give that as `body`). The
  courtyard is `{ w, h, x, y }`, the box round its lines, rectangles, arcs and polygons: `x` and `y`, its middle, are left
  out where that is the footprint's own place. One drawn as a circle isn't read, and is `null`. Keep the result in a
  rule set's `"footprints"` with its source and pin names (`labels: { pin1: 'GND' }`), then place it with
  `footprint(name, data, x, y, o)`: a design reads rule sets, never files or the network. Oval pads, slotted holes
  (a USB-C socket's shell legs, a barrel jack's pins), square and rectangular pads (`rect.corner`: 0 for square
  corners) and holes set off a pad's centre come through as KiCad draws them, and an SMD pad turned by any angle
  keeps its turn. An SMD pad's copper set off its place is where KiCad draws it. An unplated
  slot (a socket's locating peg) has its own sizes in `slot` and its turn in `turn`, and is drilled as a slot. These
  are the pads and holes the same footprint gives on a whole board (below), but for a castellated pad, which is a whole
  one here. A through-hole pad that isn't round keeps any other turn in `rect.turn`. A surface pad is on the side its
  layers say: on the other side of the board it has `other_side: true`, and `paste: false` where KiCad gives it none
  there. A slide switch's oval pad, as `fromKicad` gives it:

  <!-- no-run: the pad data fromKicad gives, written out to read, not code to run -->
  ```js
  // (pad "1" thru_hole oval (at 0 0) (size 1.2 2) (drill oval 0.6 1.4) (layers "*.Cu" "*.Mask"))
  { pin: '1', x: 0, y: 0, hole: 0.6, outer: 2, rect: { w: 1.2, h: 2, offset: [0, 0], slot: [0.6, 1.4] } }
  // placed on a board: footprint('SW1', v.parts.footprints.switch, 10, 5)
  ```
- **What is left out or changed in reading a footprint** is said in `notes`, by `fromKicad` and, for a whole board, by
  `clone` (and so by `cad clone`). Pads with no name are left out, a plated one with its hole. So are pads with no copper
  (openings for paste alone). A surface pad on its part's own side with no paste in KiCad's file gets paste. A pad of
  KiCad's `custom` or `trapezoid` shape is drawn by its plain size. A castellated pad is a whole pad from `fromKicad`,
  and a round half hole on a cloned board. A pad of a kind KiCad hasn't (`conect`) is refused by name.
- **Solder paste and bare copper:** every SMD pad gets a paste opening of its own shape (round, oval, rounded,
  rectangular or any outline), turned with it and kept inside its copper: 90% of its size each way. (Where KiCad plots
  the fab files, for a board with slots or with rounded plated pads beside a plane, the paste is KiCad's: the pad's own
  shape, full size.) KiCad's `connect` pads are copper with no solder paste: an edge connector's contacts, and the bare
  land round a mounting hole. They are read as SMD pads with `paste: false`, on a whole board and in a footprint read
  alone, and get copper and a mask opening and no paste. A pad you write yourself can say `paste: false` too.
  `other_side: true` puts a pad on the side of the board its part isn't on, as an edge connector's back contacts are. A
  bare land over a plated hole of the same pin is one pad with it: more copper round the hole, not a second pad to join
  or to keep clear of. The autorouter joins a contact that has another behind it on the other side of the board, as
  most edge connectors have. Where one net is on both, they are joined first, by a short track from one, through a
  via, to the other. The via stands past the contacts' ends on the way in from the board's edge. Where there is no
  room there, it stands beside them or between them and the board's edge, where a socket would slide over it. Where
  there is no room within 3 mm of them, `render` refuses the board and names the two.
- **Whole boards from KiCad (clones):** `fromKicadPcb(text)` reads a published board (`.kicad_pcb`, KiCad 6 or later)
  as a circuit: its parts (each with its pads, value and LCSC number, where the source put it), its nets, the nets it
  fills as planes, its outline and holes. `cad clone` keeps it in a rule set's `"circuit"` with its source and licence.
  `clone(v.<set>.circuit)` gives a board's `parts` and `nets` from it, and `notes` on what boards here can't carry
  yet (castellated pads, oval pads, holes set off-centre in a pad, more than 2 layers: plane nets are left out of the
  routing). A part turned by any angle keeps its pads' shapes and turn: a through-hole pad on a connector at 45°
  (oval, rectangular or square, its slot, a hole set off its centre) is made turned with it, as the source has it. Each
  part keeps its courtyard, and its 3D model on its pads. `withFootprint` (below) leaves the old courtyard out.
  `sameCircuit(json, circuit)` checks that a board joins exactly the pins the source joins, and names any
  that differ: the layout can change, the circuit can't.
- **Placement learnt from the source:** `learnPlacement(circuit)` keeps each small part (a capacitor, a resistor, an
  LED) near the pin it serves on a bigger part, as the source has it: a decoupling capacitor by its power pin, a
  crystal's capacitor by the crystal. It goes by the part's most particular net (the one joining the fewest pins), so
  GND doesn't decide. `cad clone` keeps these rules in `circuit.placement`, where `max` (mm) can be edited.
  `arrange(circuit, { U3: { x, y, rotation } })` moves parts, and their small parts move and turn with them;
  `placementChecks(circuit)` names any small part out of reach of its pin.
- **Reshaping a clone:** `moveGroup(circuit, refs, { turn, dx, dy })` moves a block of parts as one, keeping the
  source's proven layout of an area (a chip and all its small parts) while the board around it changes. With
  `{ keep: true }` the source's own tracks and vias come too, wherever they join only that block's pads, and only the
  connections leaving the block are routed: dense areas round a fine-pitch chip keep their proven routing, and the
  router has far less to do. A track from one of the block's pins out to a part elsewhere keeps its stretch inside the
  block (a chip's escape), and is routed on from where it leaves.
  `withFootprint(circuit, 'J2', pads)` puts a part on new pads with the same pins, so its nets can't change: new edge
  pins for a new board shape. A design returns `{ board, clone: { circuit, arranged } }`, and `cad check` then also
  checks the circuit is the source's and every small part is still by its pin.
  `addPins(circuit, 'J2', pads)` adds pins the source doesn't have, each on one of its nets (a second 3V3) or, with
  `joins`, a new net to a pin it leaves free (a spare GPIO); the circuit check expects them and names each one.
- **As the source has it:** on a clone, a pad as close to the board's edge as the source has it (a mid-mount USB-C
  socket in its notch), or a part that reaches past the outline there too, is said in the checks rather than failed. So
  are two parts whose courtyards overlap, or a part's hole or a mounting hole in a courtyard, where the two stand to
  each other as on the source: the same sides, the same way round, the same sizes. The same thing new to your layout
  fails as usual. After running `cad clone` again, return `clone: { circuit, arranged }` from the design, or overlaps
  the source has will fail.
- **4 layers and planes:** `layers: 4` (or 6) puts tracks on the outer layers and `planes: { GND: { layer: 'inner1',
  pins } }` fills inner layers with plane nets. Before routing, each SMD pad of a plane net gets a via beside it (or
  a short track to one nearby; a pad with its pin's own plated hole in it, such as a chip's centre pad with thermal
  vias, needs none; a pad with no room is routed to the nearest pad of its net that reaches the plane). A plane net's pads
  are tied only to their own links when routing, not to every pad of the net (they're joined by the plane). The planes are
  poured with tscircuit's copper pour solver, clear of other nets' holes and vias, with thermal spokes; the checks
  confirm every plane pad reaches its copper, and the inner layers get their own Gerbers (`.G1`, `.G2`). `clone()`
  gives a 4-layer source's plane nets their planes, with the source's via size and clearance.
- **Routing to a clearance:** `clearance` (mm) is the gap the autorouter keeps from everything in its way (a clone:
  the source's own). After routing, any connection in a design-rule error is pulled up and routed again with every good
  track fixed in place, each round asking for a little more room and the best round kept. Each try may take up to
  100 000 of the router's steps: a count of work, not of time, so a board comes out the same on a busy machine or a
  slow one as on an idle one. A clock stops a try only if it runs for half an hour (far past what the steps take);
  the checks then warn that the board may come out otherwise on another machine. Then, with
  `neck` (mm, the fab's smallest track), a track still a little too close to another is straightened where the router
  doubled back, moved in where it hugs the board's edge, or narrowed where they pass. Existing vias reach the router at
  their real size. `effort` asks the router to search harder, at more time.
- **Finishing:** with `finish: true`, once routed (and smoothed), every track leaves a surface-mount pad square to the
  pad's edge, and every acute corner between tracks of a net is filled ([@rulecad/smooth](../smooth)'s
  `finishCircuit`), kept tracks too: a fab's engineer flags both (a small part can tombstone when its tracks pull off
  its pads at an angle; an acute corner traps etchant). If the design checks then find a new error, the board goes
  back as it was. A check lists anything left, and fails the board if it asked for finishing.
- **Route cache:** set `RULECAD_ROUTE_CACHE` to a folder (cad sets `.cache/routes`) and a route the router has found
  for an identical input is read back instead of searched again. The cache is read before the router is loaded, and a
  route is kept under the router version pcb names, so a board whose routes are all kept builds where the router
  isn't installed; one that needs a route that isn't kept, or a repair of a kept one, stops with the install line.
- **Smoothing:** with `smooth: true`, the router's tracks are pulled tight once routed
  ([@rulecad/smooth](../smooth)): wiggles, detours and doubling-backs straightened wherever the straight run keeps
  `clearance`, sharp bends cut across. Only the router's tracks move, and drawn tracks never do. A clone's kept
  routing stays as it was, with one exception: an escape (the stub of a source's track that a routed track carries on
  from) is cut back where the routed track turns straight back on it, never into its first segment from the pin. A
  track the design checks then find in a new error goes back as it was, and a board where a cut causes one is smoothed
  again without cuts. For a clone that keeps its source's routing, the checks confirm every kept track and via is still
  exactly where the source has it, and name each escape cut back and how much track went.
- **A pin with pads apart:** a part whose footprint gives one pin two pads apart from each other (a USB-C socket's two
  VBUS pads, both its A4) gets a track between them, as its net joins the first. Pads that touch (a half hole in its
  header pad) are one copper already, and a plane net's pads each reach the plane.
- **Fab checks for vias:** a via's ring is measured against JLCPCB's figures for vias (`via_annular_min`, `via_annular`:
  its pad 0.1 mm wider than its hole, 0.15 preferred), a plated hole's against those for holes. A via's hole and pad
  are held to the fab's smallest (`via_hole`, `via_pad`) whatever their shape: a slotted via by its slot's narrow
  side, a via in a rectangular or oval pad by the pad's smaller side, one in a pad drawn as an outline by the
  outline's narrowest way across. A plated hole in a surface pad of its own pin (a chip's thermal via) is a via
  here. Each via's hole is measured edge to edge to the nearest track of another net (`via_hole_track`, 0.2 mm):
  JLCPCB measures from the hole, so a small via's thin ring leaves less room than the copper clearance suggests.
- **Fab files, plotted by KiCad where they must be:** the Gerber writer plots a rounded pad square, so beside a copper
  plane its corners would short to it, and KiCad drills a plated slot. For a board with either, `fabFiles` has KiCad plot the
  Gerbers and drill files from the very board its design-rule check has just passed, and refuses if the check finds an
  error or the drill files aren't the design's holes, slots included. Without KiCad such a board's fab files aren't
  made. The plots share the design's origin with the placement file. A source's slotted holes are kept as slots. An
  unplated slot on its own needs no KiCad.
- **Unplated slots:** a board's or a part's hole given as `{ x, y, slot: [1, 5], turn: 30 }` is a slot 1 mm wide and 5 mm
  long, turned 30 degrees counter-clockwise (`turn` is 0 when left out). It is one in the drill file, in KiCad's files
  and in the solid, and copper keeps its room from the slot's own edge. A rule set cloned by an older release has slots
  with no `turn`: they are still drilled as round holes as wide as the slot is long, and `clone`'s notes say so. Run
  `cad clone` again to have them as slots.
- **KiCad, as a second opinion:** `kicadFiles` writes the board as KiCad reads it (kicad.mjs: every pad, track and via
  on its named net, a hole set off-centre in its pad where KiCad drills it, castellated pins marked, rounded pads round,
  and a `.kicad_pro` and `.kicad_dru` with the board's rules). Where KiCad is installed, `checks` also runs its
  design-rule check (`kicad-cli`, `KICAD_CLI` to name another), KiCad pouring the planes itself. KiCad 9 or later
  reads these files. The test runs of each pull request have no KiCad, so these tests skip there; a job of its own
  (`.github/workflows/kicad.yml`) installs KiCad 10 on Linux and runs pcb's tests with it, on each pull request that
  changes pcb and once a week.
- **Labels clear of copper:** `clearLabels(silk, circuit)` slides each silkscreen label across its reading direction to
  the nearest place clear of every pad and of the labels before it (the fab trims silkscreen off copper, so a label
  on a pad loses letters). A label for a pin hemmed in by its neighbours (`to`: where the pin is) goes to the nearest
  clear place instead, with a small triangle beside it pointing at the pin. Silkscreen text takes a `rotation`.
- **Schematics without a layout:** parts with no place on the schematic (a clone's, or one made with `mx()`,
  `pico()`, `hybridSwitch()` or `do35()` and given no `sch` with an `x` and a `y`) are laid out in rows, biggest
  first, each chip's pin drawn once and labelled with its net, in place of wires across the sheet. After routing,
  silkscreen labels the router's vias landed on slide clear too.
- **Off the BOM and placement files:** a part with `bom: false` (edge pads, test points) isn't in the BOM, and one with
  `place: false` isn't in the placement file. `fromKicadPcb` reads both from KiCad's footprint attributes.
- **Parts in 3D:** `fromKicadPcb` keeps each part's 3D model (its path, offset, scale, turn), and `cad clone` fetches
  them into the workspace's `models/`: KiCad's library models as meshes (`wrlMesh` reads its VRML), and a model
  whose shape can't be shared (no licence), or comes only as STEP, as a box its size (`stepBounds`). The board's
  build then has a `components` part beside `board`, each model on its part's pads, on either side (`partModels`), so
  fit checks see the real parts. A model you write yourself is in its part's own frame, as the pads are.
  `--no-models` skips them.
- **Files too large to read:** the four readers of KiCad's files (`fromKicad`, `fromKicadPcb`, `wrlMesh`,
  `stepBounds`) take text of up to 64 MB. More is refused, with what it is and the limit said ("the KiCad board is more
  than 64 MB of text, the most @rulecad/pcb reads"): a large board is a few MB, and so are KiCad's largest models.
  Text within that size can be written to unfold into far more than its size, so what it unfolds into is limited too:
  `fromKicad` and `fromKicadPcb` refuse a file of more than 4 million bracketed lists (a large board has a few hundred
  thousand), and `wrlMesh` a model of more than 2 million triangles, or of three times as many points in one shape ("the VRML model
  has more than 2,000,000 triangles, the most @rulecad/pcb reads"). `wrlMesh(text, unit, { triangles })` reads with
  another limit. Each of the four takes time in proportion to its text, whatever is in it.
- **Pad shapes:** round SMD pads stay round, and rounded pads keep their corner radius, so clearances are measured to
  the real copper.
- **Castellated and oval pads:** a pad `{ castellated: true }` is a half hole on the board's edge (tracks join it on
  its inner side, mid-way across its copper ring), checked against JLCPCB's rules for castellated holes instead of the edge clearance. A pad
  `{ rect: { w, h, offset, corner } }` is a rectangle round its hole, which can sit off-centre: its corners rounded by
  `corner` (0 for a square or rectangular pad), or with no `corner` rounded all the way, an oval. `rect.turn` (degrees,
  counter-clockwise) turns the pad on its part, its hole and slot with it: its `w`, `h`, `offset` and `slot` are as
  they are before the turn (`clone` gives it for a part turned by other than a quarter turn).
- **Any board shape:** give `outline: [{ x, y }, ...]` in place of a centre and size. `shape.rounded(w, h, r)`,
  `shape.bevelled(w, h, b)`, `shape.circle(d)` and `shape.rect(w, h)` make common ones. The router keeps tracks
  inside the outline, and a check finds any pad outside it, by its whole copper: a rectangular pad by its corners, a
  round one as a circle. Every hole, on a board of any shape, is checked against the edge by its whole shape (a round
  hole as a circle, a slot as its two end circles and the band between them): one that breaks through it fails, named,
  with how far it breaks out (`mounting hole 2 (3.4 mm) breaks through the board's edge by 1.2 mm at (14.5, 0)`, or
  `J1.1's hole (a 1 × 4 mm slot) ...`), so that the fab doesn't mill a notch where a screw goes.
- **A part at the board's edge** is judged by its pads, its holes and its body. Its courtyard, the room kept round it,
  may pass the edge: an edge connector's is the room for its socket. A part you write gives it as
  `courtyard: { w, h, x, y }`. The switches, the Pico and the XIAO here know their bodies. Give any other part its own
  as `body: { w, h }` (mm, on the board, in the middle of the part; `x` and `y` move it), in its options or beside its
  footprint's data. Where a part gives no `body` and its courtyard passes the edge, an info finding names it and says
  how far it passes (`pcb.drc.body`): its body isn't judged. If it has a 3D model made of boxes and that passes the
  edge, it fails (but not a cloned part: its model may pass the edge as the source's does). A model inside the edge
  doesn't clear it, as it may be of its pins alone.
- **On a board with an `outline`** only pads and holes are held to the edge, not bodies, given or not. A part whose
  courtyard or body passes the edge is named in the same info finding.
- **Copper of any shape:** a pad `{ pin, smd: true, x, y, points: [[x, y], ...] }` (x, y: where tracks join it), such
  as a ring from `shape.ring(r0, r1)` (a rotary contact, a touch pad). The router sees it as strips that follow its shape.
- **Nets:** each net's pins are joined by the shortest set of links between them, at `board.track` (or the net's own
  `{ pins, width }`); pins are named `part.pin` by label, name or number. The schematic labels them by net.
- **What a board tells the parts around it:** `board_x`, `board_y`, `board_w`, `board_d`, its mounting holes
  (`{ x, y, d }`; a slot has `slot` and `turn` too, and `d` is its width), where each part is (`parts(json)`:
  `{ U1: { x, y, w, h, layer, rotation } }`) and a shaped board's outline, so a case can read it (`"uses": ["macropad/pcb"]`
  in @rulecad/cad: bosses under its holes, openings over its USB socket and buttons) and a holes fit can check the screws find their inserts.
- **Routing:** connections no rule draws go to tscircuit's capacity autorouter. Its tracks come back as pieces of each
  net, named here by the pads they end on; where a piece ends on a one-sided pad from the other layer, a via is added
  clear of the pad; a track may change layer inside a plated hole or a via, whose copper already joins the layers; and the build fails if any pad is left without a track. Drawn tracks can name their `layer`.
- **Keyboards** are one recipe built on the same parts: every matrix track drawn by rule, one diode per key. With the
  Pico beside the keys, each row and column has a lane of its own to its pin (rows on the back, columns on the
  front), given out nearest the Pico first to whichever lane's run covers none of the others' pins, so none cross,
  from a single key up to the Pico's twenty GPIO; the Pico stands out far enough for the lanes.

A keyboard:

```js
// projects/macropad/objects/board.js: main(v) returns a board, built with v.pcb
export function main(v) {
  const keys = v.pcb.keyGrid(v.rows, v.cols, v.mx.pitch);
  return v.pcb.keyboard(v, keys);              // { board, matrix }
}
```

pcb needs Node 24 or later: one of the libraries it draws with, `circuit-to-svg`, asks for it.

```sh
npm install @rulecad/pcb
npm install @tscircuit/capacity-autorouter@0.0.982   # only for boards the autorouter finishes
npx cad check macropad/board      # tscircuit's checks, JLCPCB's limits, the matrix
npx cad preview macropad/board    # copper from above, the schematic, and the board in 3D
npx cad export macropad/board     # <name>-fab.zip for JLCPCB, KiCad files, the matrix for your firmware
```

- The checks are tscircuit's design rules and JLCPCB's limits measured from the board itself: track widths, holes (vias
  too; a hole with no size fails), each via's and plated hole's ring where it is thinnest (a slot on its narrow side, a
  hole set off its pad's centre on its near side, a slot in an L-shaped or notched pad all along its length; with the
  bare land round a mounting hole counted, by the side of the board that has less copper; under
  `annular_min` fails, under the recommended `annular` warns), the
  silkscreen's line widths and text heights, castellated holes, the board's size, and the matrix. A board says what
  vias the router may make (`via_hole`, `via_pad`; the recommended ring unless it says) and what silkscreen it draws
  (`silk_line`, `silk_text`); the keyboard recipe takes them from the fab's rules.
- `checks()` runs `BOARD_CHECKS` in order, each a small function of `boardContext(json, values, matrix, source)` (what
  the checks read, worked out once), so one check can be run or tested on its own.
- Each finding is in the kit's one shape, `{ level, text, code, values }`: its level (`pass`, `info`, `warn` or `fail`),
  its words for people, a code that stays the same whatever the words say, and the numbers behind it (lengths in mm).
  A program, and `cad check --json`, reads the code and the values, never the words. The codes, in the order the checks
  run:

  | Check | Code | What it says |
  | --- | --- | --- |
  | `designRules` | `pcb.drc` | tscircuit's design-rule errors, or none (`errors`) |
  | | `pcb.drc.body` | parts whose courtyard alone passes the edge, their bodies not judged (`parts`: each `part`, and how far it is `past`): info |
  | | `pcb.drc.unread` | tscircuit's checks could not read the board |
  | `routed` | `pcb.routed` | connections with no track (`unrouted`), or every one routed |
  | `planeCopper` | `pcb.plane` | a plane net's vias and holes outside its copper (`net`, `outside`), or all inside |
  | | `pcb.plane.missing` | a plane net with no copper drawn |
  | `keptRouting` | `pcb.kept` | a clone's own tracks and vias not where its source has them (`moved`) |
  | `repairCut` | `pcb.repair.cut` | repairs the clock cut short (`cut`): warn |
  | `finish` | `pcb.finish` | tracks leaving a pad at an angle, acute corners (`exits`, `acute`): warn, or fail when the board asks for finishing |
  | | `pcb.finish.source` | the same, as a clone's source has them: warn |
  | `tracksAndGaps` | `pcb.tracks` | the narrowest track and nearest gap against the fab's least (`width`, `gap`) |
  | `makeable` | `pcb.makeable` | a board that can't be made: no size, a hole through its edge, two parts of one name |
  | `ringsAndVias` | `pcb.via.size` | vias under the fab's hole and pad (`hole`: its narrowest drill, `pad`: its smallest copper width) |
  | | `pcb.ring` | the thinnest ring of a via or plated hole (`ring`): fail under the least, warn under what is recommended |
  | `viaHoleToTrack` | `pcb.via.track` | a track too near a via's hole (`gap`, `at`) |
  | `silkscreen` | `pcb.silkscreen` | lines and text the fab can't print (`line`, `text`) |
  | `undrillable` | `pcb.drill.unsized` | holes with no size to drill (`holes`) |
  | `unplatedHoles` | `pcb.drill.unplated` | an unplated hole under the fab's least for them (`drill`) |
  | `smallestDrill` | `pcb.drill` | the smallest drill against the fab's least (`drill`) |
  | `shapedBoard` | `pcb.outline` | pads outside a shaped board's outline (`outside`); info when only its holes are, said by `pcb.makeable` |
  | `castellatedHoles` | `pcb.castellated` | half holes against the fab's least size and gap (`drill`, `gap`) |
  | `price` | `pcb.price` | the board's size against the fab's lowest price (`width`, `height`): pass or info |
  | `wiring` | `pcb.wiring` | the keys' matrix or direct wiring (`wiring`, `keys`, `gpio`) |
  | `kicadCheck` | `pcb.kicad` | KiCad's design-rule errors, or none (`version`, `errors`) |
  | | `pcb.kicad.missing` | KiCad isn't installed: info |
  | | `pcb.kicad.failed` | KiCad's check did not run: warn |
  | `asTheSource` | `pcb.inherited` | what a clone's source has too, so not failed (`errors`): info |
  | `sameAsSource` | `pcb.circuit` | a clone joins the pins its source joins, and no others |
  | | `pcb.circuit.extra` | pins joined to a net the source leaves them out of |
  | | `pcb.circuit.missing` | nets naming pins the board doesn't have |
  | | `pcb.circuit.split` | nets split in two or more on the board |
  | | `pcb.circuit.shorted` | nets joined that the source keeps apart |
  | | `pcb.placement` | a small part too far from its anchor's pin (`distance`, `max`), or all within reach |
  | | `pcb.placement.missing` | a part a placement rule names that isn't on the board |
  | `tscircuitNotes` | `pcb.notes` | tscircuit's warnings, none about the copper (`kinds`): info |

- What a function can't take it refuses, in words that name it. For a program, every refusal carries a `code`, the
  `field` refused (`board.parts[0].pads[1].x`, `circuit.nets.GND`) and the value it `got`. Branch on the code and the
  field, never on the words, which may change between releases:

  ```js
  import { render } from '@rulecad/pcb';

  await render({ center: { x: 0, y: 0 }, width: 'wide', height: 30, parts: [] }).catch((e) => {
    console.log(e.code, e.field, e.got); // pcb.input board.width wide
  });
  ```

  The codes a refusal carries, and what to do about each, are in `codes`, from `@rulecad/pcb/codes`, and on the kit's
  page of finding codes.
- The board is also a solid, so it takes part in fit checks: switches on the board, plate over it, board in the case.
- A Pico under the board has its connections autorouted. That takes minutes; then the build cache keeps it.
  Everything else is drawn by rule.
- The autorouter and footprint versions are pinned, so a board builds the same until rulecad moves them on; each move is
  checked against boards built before it (same tracks, same checks, same fab files). The autorouter's is the version
  pcb names as its peer: npm warns if another is installed beside it, and a board that needs routing stops, with the
  line that installs the right one, rather than route with it.
- Ordering is your click: `cad export` makes the fab zip and never places an order.

## In TypeScript

The package ships its types (a declaration file, ending .d.mts, beside each module), so an editor shows what each
function takes, and a TypeScript program is checked against them. Many of the board functions still take and give
plain objects (`any`); what is typed is held to it.

```ts
import { pinHeaders, kicadFiles } from '@rulecad/pcb';

// a 2.54 mm header in two holes, with 3 mm of pin below the board
const { boxes } = pinHeaders([{ x: 0, y: 0 }, { x: 2.54, y: 0 }], { below: 3 });
console.log(boxes.length, boxes[0].min, boxes[0].max);

declare const board: object[]; // yours: a board's Circuit JSON
const files: Record<string, string> = await kicadFiles(board, 'macropad', { clearance: 0.2 });
console.log(Object.keys(files)); // macropad.kicad_pcb, .kicad_sch, .kicad_pro, .kicad_dru
```

## Licence

MIT (see [LICENSE](LICENSE)). `fixedTraces` in route-input.mjs follows tscircuit's MIT-licensed `withFixedTraces`, and
the Gerber and drill writer in `vendor/` is tscircuit's MIT-licensed `circuit-json-to-gerber`: their copyright notices
are in [THIRD-PARTY.md](THIRD-PARTY.md), which goes with any copy of the package.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
