// Boards: a design whose .json says "engine": "pcb". Its main(v) returns a board, described as plain data (parts, the
// tracks the rules draw, silkscreen), which circuit.mjs builds into Circuit JSON (tscircuit's open format, no React);
// from that come a solid (previews, fits, the on-screen copy), checks and the files a fab needs. Designs get it as v.pcb.
//
// This is the package's entry: it holds no code of its own, only the names each module gives (issue #488 split one file
// of over 4,000 lines into modules by concern, with no name changed). Where each part of a board is made:
//   parts.mjs         parts from rule sets (switches, a Pico, diodes, headers, connectors) and mounting holes
//   keyboard.mjs      a keyboard: keys in a matrix, a diode each, a controller beside them, every track drawn by rule
//   footprints.mjs    parts from KiCad footprints (.kicad_mod)
//   kicad-board.mjs   whole boards read from KiCad (.kicad_pcb), for clones
//   kicad-pads.mjs    a pad read from KiCad as a board takes it, for both
//   clone.mjs         a clone: a KiCad board as a design, and whether a clone is still the same circuit
//   placement.mjs     moving a clone's parts: placement rules learnt from it, arranging and moving groups, and checks
//   board-shape.mjs   board outlines, and the shapes of pads and holes the edge checks measure
//   models.mjs        3D models of parts, the board as solids, and the outputs a design gives
//   check-context.mjs what the board checks read, measured once (boardContext)
//   checks-copper.mjs the checks on design rules, routing, tracks, gaps, rings and vias
//   checks-make.mjs   the checks on silkscreen, drills, the board's shape, price, wiring, KiCad and a clone's source
//   checks.mjs        the board checks in the order they run (BOARD_CHECKS), and checks()
//   files.mjs         the files a fab needs, KiCad's files, and pictures of the board
//   given.mjs         what each function is handed, checked before it is read: a refusal's code, field and value
//   geometry.mjs      the board's own small geometry (the shared helpers come from @rulecad/fea/geom)
// circuit.mjs builds a board's Circuit JSON, over board-basics, kept, planes, schematic, route-input, router and repair.
// grid and mount are keyGrid's and mountHole's old names, kept for one release (#490)
export {
  keyGrid,
  grid,
  mountHole,
  mount,
  mx,
  pico,
  picoPin,
  picoGpio,
  part,
  hybridSwitch,
  do35,
  stripModel,
  header,
} from './parts.mjs';
export { xiao, qwiic, jstph } from './parts.mjs';
export { fromLayout, laneOrder, keyboard } from './keyboard.mjs';
export { fromKicad, footprint } from './footprints.mjs';
export { fromKicadPcb } from './kicad-board.mjs';
export { clone, sameCircuit } from './clone.mjs';
export { padsOnBoard, withFootprint, addPins, clearLabels, learnPlacement, arrange, moveGroup } from './placement.mjs';
export { placementChecks } from './placement.mjs';
export { wrlMesh, stepBounds, pinHeaders, partModels, render, solids, outputs, parts, holes } from './models.mjs';
export { shape, inside } from './board-shape.mjs';
export { sourceEdgeGap, boardContext } from './check-context.mjs';
export { checks, BOARD_CHECKS } from './checks.mjs';
export { fabFiles, kicadFiles, views, light, schematicPng, png } from './files.mjs';
// (from circuit.mjs's modules: a board's bounds; where the autorouter's results are kept; the copper pour solver
// loaded now, as cad's sandbox does before a board's design runs; the gaps between vias and tracks, which repair goes by)
// bounds is outlineBox's old name, kept for one release (#490)
export { outlineBox, bounds } from './board-basics.mjs';
export { routeStore } from './router.mjs';
export { planesReady } from './planes.mjs';
export { viaHoleGaps } from './repair.mjs';
