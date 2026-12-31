// The codes @rulecad/pcb's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/pcb/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/pcb's findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'pcb.castellated': {
    levels: ['pass', 'fail'],
    meaning:
      "Castellated holes on the board's edge, against the fab's least hole and least gap between them (JLCPCB's, from the jlcpcb rule set).",
    fix: 'Make the holes larger or space them further apart, to the figures the finding names.',
  },
  'pcb.circuit': {
    levels: ['pass'],
    meaning:
      "A board cloned from a source has the same circuit: every net joins the same pins as the source's, and no others.",
    fix: 'Nothing to do: the clone is wired as its source.',
  },
  'pcb.circuit.extra': {
    levels: ['fail'],
    meaning: 'Pins on the clone are joined to nets the source leaves them out of.',
    fix: 'Take the pins the finding names out of those nets.',
  },
  'pcb.circuit.missing': {
    levels: ['fail'],
    meaning: 'Nets name pins the board does not have.',
    fix: "Check the parts' names and pins against the source, or add the missing parts.",
  },
  'pcb.circuit.shorted': {
    levels: ['fail'],
    meaning: 'Nets the source keeps apart are joined on the board: a short.',
    fix: 'Find the copper that joins them (a track, a pour or a via) and move or cut it.',
  },
  'pcb.circuit.split': {
    levels: ['fail'],
    meaning: 'A net is in two or more pieces on the board: a connection is missing.',
    fix: 'Route the missing connection, or reach the plane the net should be on.',
  },
  'pcb.drc': {
    levels: ['pass', 'fail'],
    meaning: "tscircuit's design-rule check: traces, clearances, holes and the board's edge.",
    fix: 'Fix the errors the finding lists: move the parts or tracks they name.',
  },
  'pcb.drc.body': {
    levels: ['info'],
    meaning:
      "A part's courtyard reaches past the board's edge and its pads and holes don't. That is no fault by itself, but its body was not judged: none is given, or the board has an outline, where bodies are not held to the edge.",
    fix: "Nothing to do for an edge connector. For another part, see how far it passes, and give its body ({ w, h }) or look at the maker's drawing.",
  },
  'pcb.drc.unread': {
    levels: ['fail'],
    meaning: "tscircuit's design-rule check could not read the board, so it was not checked.",
    fix: 'Read the error it gives; it usually names a part or a footprint that is drawn wrong.',
  },
  'pcb.drill': {
    levels: ['pass', 'fail'],
    meaning: "The smallest hole on the board against the fab's least drill.",
    fix: 'Make the hole at least the least drill the finding names.',
  },
  'pcb.drill.unplated': {
    levels: ['fail'],
    meaning: "An unplated hole under the fab's least for unplated holes.",
    fix: 'Make the unplated hole larger, to the figure the finding names.',
  },
  'pcb.drill.unsized': {
    levels: ['fail'],
    meaning: 'A hole has no size to drill (or no size for the copper round it), so the fab cannot make it.',
    fix: "Give the footprints the finding names their holes' sizes.",
  },
  'pcb.fab': {
    levels: ['refused'],
    meaning:
      "The fab files can't be made as asked: the board needs KiCad to plot it and KiCad isn't installed, or KiCad's own check, plots or drill files don't agree with the design.",
    fix: 'Install KiCad, or name its kicad-cli in KICAD_CLI; else mend what the message names on the board.',
  },
  'pcb.file': {
    levels: ['refused'],
    meaning:
      "Text given as a KiCad board or footprint that can't be read as one: another kind of file, one of KiCad 5 or older, or one with a place, a size or a drill missing.",
    fix: 'Open the file in KiCad 6 or later, mend what the message names, save it and read it again.',
  },
  'pcb.finish': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "The board's finish: tracks that leave SMD pads square to the pad's edge, and no tracks meeting at an acute angle.",
    fix: 'Set finish: true on the board to square and fill them, or re-route the places named.',
  },
  'pcb.finish.source': {
    levels: ['warn'],
    meaning:
      "Finish faults that the source's own routing has, with no room to change them without moving other copper.",
    fix: 'Nothing to do on the clone; fix them on the source if they matter.',
  },
  'pcb.fit': {
    levels: ['refused'],
    meaning:
      "Sound values that don't go together: a pin in two nets, a net that shorts a diode, more keys than the Pico has pins for, a corner rounder than its board, a pad with no way to its plane.",
    fix: 'Change the value the refusal names, as its message says.',
  },
  'pcb.inherited': {
    levels: ['info'],
    meaning: 'Design-rule errors the source has too, so not failed on the clone.',
    fix: 'Nothing to do on the clone; fix them on the source if they matter.',
  },
  'pcb.input': {
    levels: ['refused'],
    meaning:
      'A value is missing, not a number, out of its range or not one of its words, or the wrong kind of thing was given.',
    fix: 'Give what the message asks, in the field it names.',
  },
  'pcb.kept': {
    levels: ['pass', 'fail'],
    meaning: "Whether the source's own tracks and vias are kept where the source has them on a clone.",
    fix: 'Find what moved them (a part moved or a repair) and put them back, or route the board afresh.',
  },
  'pcb.kicad': {
    levels: ['pass', 'fail'],
    meaning: "KiCad's design-rule check, with its own planes poured: a second opinion beside tscircuit's.",
    fix: 'Fix the errors it lists: move the parts or tracks they name.',
  },
  'pcb.kicad.failed': {
    levels: ['warn'],
    meaning: "KiCad's design-rule check did not run: the error it gave is in the finding.",
    fix: 'Read the error; check that KiCad is a version the kit reads (kicad-cli on the path).',
  },
  'pcb.kicad.missing': {
    levels: ['info'],
    meaning: 'KiCad is not installed, so its design-rule check, a second opinion, was skipped.',
    fix: 'Install KiCad (kicad-cli on the path) to have the board checked twice.',
  },
  'pcb.limit': {
    levels: ['refused'],
    meaning:
      'A model or a KiCad file is larger than the most that is read: 64 MB of text, 4 million bracketed lists, 2 million triangles.',
    fix: 'Give a smaller file: export the model with fewer triangles, or take what the board does not need out of it.',
  },
  'pcb.makeable': {
    levels: ['fail'],
    meaning: 'The board cannot be made as drawn: the finding lists what is broken.',
    fix: 'Fix each fault the finding lists.',
  },
  'pcb.name': {
    levels: ['refused'],
    meaning: 'There is no part, pin, net, layer, option or standard footprint by that name.',
    fix: 'Give a name the board or the circuit has, as the message says.',
  },
  'pcb.notes': {
    levels: ['info'],
    meaning: "tscircuit's notes that say nothing about the copper.",
    fix: 'Nothing to do: notes to read.',
  },
  'pcb.outline': {
    levels: ['pass', 'info', 'fail'],
    meaning: "Pads and holes against the board's outline: one outside it fails.",
    fix: 'Move the pads or holes inside the outline, or widen the outline.',
  },
  'pcb.placement': {
    levels: ['pass', 'fail'],
    meaning:
      'Small parts (capacitors and the like) against their anchors: each within the reach of the pin it serves, as the source has them.',
    fix: 'Move the part nearer its anchor pin, to the distance the finding names.',
  },
  'pcb.placement.missing': {
    levels: ['fail'],
    meaning: 'A placement rule names a part or an anchor that is not on the board.',
    fix: "Check the rule's part and anchor names against the board's parts.",
  },
  'pcb.plane': {
    levels: ['pass', 'fail'],
    meaning: "A plane's copper against what it should reach: every pad on its net, and its vias and holes inside it.",
    fix: 'Widen the pour, or move the vias and holes the finding names into it.',
  },
  'pcb.plane.missing': {
    levels: ['fail'],
    meaning: 'A plane is named but no copper is drawn for it.',
    fix: 'Pour the plane, or take it out of the board.',
  },
  'pcb.price': {
    levels: ['pass', 'info'],
    meaning: "The board's size against the fab's lowest-price size.",
    fix: 'Nothing to do; a smaller board costs less where it is just over.',
  },
  'pcb.repair.cut': {
    levels: ['warn'],
    meaning: 'Routing repairs were cut short by the clock, so the board may come out otherwise on another machine.',
    fix: 'Route again on a faster machine, or give the router more time.',
  },
  'pcb.ring': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The copper ring round vias and plated holes, against the fab's least and what it recommends.",
    fix: 'Make the pads larger or the holes smaller, to the figures the finding names.',
  },
  'pcb.routed': {
    levels: ['pass', 'fail'],
    meaning: 'Whether every connection has a track.',
    fix: 'Route the connections left, by hand or with more room for the router.',
  },
  'pcb.router': {
    levels: ['refused'],
    meaning:
      "The board has connections left for the autorouter, and it can't be run: it isn't installed, it is of another version than pcb draws with, or Node is too old for it.",
    fix: 'Run the install line the message gives, or install a newer Node, and build again.',
  },
  'pcb.silkscreen': {
    levels: ['pass', 'fail'],
    meaning: "Silkscreen lines and text against the fab's least width and height.",
    fix: 'Make the lines wider and the text taller, to the figures the finding names.',
  },
  'pcb.tracks': {
    levels: ['pass', 'fail'],
    meaning: "Track widths and the gaps between tracks, measured on the board, against the fab's least.",
    fix: 'Widen the track or move the tracks apart where the finding says.',
  },
  'pcb.unrouted': {
    levels: ['refused'],
    meaning:
      "Connections are left with no track: the autorouter couldn't route them, ran one through a part, or the board isn't autorouted.",
    fix: 'Move the parts apart or give the board more room or layers; draw the track by hand; or set autoroute.',
  },
  'pcb.via.size': {
    levels: ['fail'],
    meaning: "Vias under the fab's least hole in its least pad.",
    fix: "Use vias of the fab's least size or larger.",
  },
  'pcb.via.track': {
    levels: ['pass', 'fail'],
    meaning: "Tracks of other nets closer to a via's hole than the fab allows.",
    fix: 'Move the track or the via apart, to the distance the finding names.',
  },
  'pcb.wiring': {
    levels: ['pass', 'fail'],
    meaning:
      "A keyboard's wiring: direct, each key on a GPIO of its own; or a matrix, each key on its own row and column.",
    fix: 'Give each key its own GPIO, or its own row and column in the matrix.',
  },
};
