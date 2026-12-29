// The codes @rulecad/fixings's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/fixings/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/fixings' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'bolt.load': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A printed bolt's load against what it carries (its thread's shear or its shank), with the margin asked.",
    fix: 'A larger thread, a stronger plastic, a bought steel screw, or less load.',
  },
  'bolt.mass': {
    levels: ['info'],
    meaning: "A printed bolt's mass, an estimate from its outline.",
    fix: 'Nothing to do: a figure to read.',
  },
  'bolt.nut': {
    levels: ['info'],
    meaning: "In a standard thread (a steel nut, an insert or a tapped hole) a printed bolt's teeth shear first.",
    fix: 'Nothing to do: size the bolt from its own thread.',
  },
  'bolt.strength': {
    levels: ['info'],
    meaning: "What a printed bolt carries: its thread's shear and its shank, in its plastic.",
    fix: 'Nothing to do: a figure to read.',
  },
  'captiveNut.drawn': {
    levels: ['info'],
    meaning: "How a closed pocket for a captive nut is drawn: across flats and high, from the nut's figures and slack.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'captiveNut.pause': {
    levels: ['info'],
    meaning:
      'Where to pause the print to drop the nut into its closed pocket: the height, a whole number of layers, and ' +
      'the layer that ends there.',
    fix: 'Set a pause in the slicer at that layer.',
  },
  'captiveNut.printable': {
    levels: ['pass'],
    meaning: 'A closed nut pocket prints: a flat floor and a 45° roof, nothing spans.',
    fix: 'Nothing to do.',
  },
  'captiveNut.side': {
    levels: ['info'],
    meaning: "Which side to bring the screw in from, so it pulls the nut on to the pocket's flat floor.",
    fix: 'Bring the screw in from below, through the floor.',
  },
  'counterbore.diameter': {
    levels: ['fail'],
    meaning: "A counterbore's diameter is smaller than the head once printed.",
    fix: 'Make the seat at least the diameter the finding names.',
  },
  'counterbore.drawn': {
    levels: ['info'],
    meaning: "How a counterbore is drawn: across and deep, against the head's figures.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'counterbore.printable': {
    levels: ['pass'],
    meaning: 'How a counterbore prints in its direction: teardrops, or a 45° cone; nothing spans.',
    fix: 'Nothing to do.',
  },
  'counterbore.proud': {
    levels: ['warn'],
    meaning: 'The head stands proud of a counterbore that is shallower than the head is high.',
    fix: "Deepen the seat to the head's height, or leave it if proud is wanted.",
  },
  'counterbore.socket': {
    levels: ['warn'],
    meaning: "A hexagon head's seat clears its corners by the printer's fit only: no room for a socket or a spanner.",
    fix: "Give { diameter } for your socket's outside.",
  },
  'countersink.drawn': {
    levels: ['info'],
    meaning: "How a countersink is drawn: across, its angle and depth, against the head's figures.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'countersink.printable': {
    levels: ['pass', 'warn'],
    meaning:
      "How a countersink prints in its direction: opening on to the bed, its wall's overhang against the printer's.",
    fix: 'Turn the part, or use a counterbore where the cone overhangs too far.',
  },
  'engagement.depth': {
    levels: ['pass', 'warn'],
    meaning: 'How far a screw engages its thread, against what the rule for its material asks (engagement.<class>).',
    fix: 'A longer screw or a deeper hole, to the depth the finding names.',
  },
  'fasten.access': {
    levels: ['pass', 'fail'],
    meaning:
      "The key's way to a screw's head along its axis, with every other part in place, in the order of assembly.",
    fix: 'Open a way for the key, or change the order of assembly so the screw goes in first.',
  },
  'fasten.clearance': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      "Each hole a screw passes through is its thread's clearance hole: too tight binds, too loose leaves it loose.",
    fix: 'Draw the holes with v.fixings, to the clearance the finding names.',
  },
  'fasten.end': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'What holds a screw at its far end (a pilot, a hole to tap, an insert, a printed thread or a nut).',
    fix: 'Draw the far hole for what holds the screw there, with v.fixings.',
  },
  'fasten.engagement': {
    levels: ['pass', 'info', 'fail'],
    meaning: 'The thread a screw engages, against the rule for what it is in (engagement.steel, engagement.plastic).',
    fix: 'A longer screw, a deeper hole, or an insert.',
  },
  'fasten.holes': {
    levels: ['fail'],
    meaning: "A screw's holes do not lie on one axis through every part it joins, or none are found.",
    fix: 'Draw the holes with v.fixings, or place each screw with "at".',
  },
  'fasten.length': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      "A screw's length against the stack and what holds its far end: too short to engage, or so long it bottoms.",
    fix: 'Use the length the finding names.',
  },
  'fasten.material': {
    levels: ['warn'],
    meaning: 'A part is of a material the screw check does not know, so its thread and seat are judged as plastic.',
    fix: "Name a material of the kit's (a rule set's name), or leave it out.",
  },
  'fasten.seat': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A flat seat under the screw's head, and the pressure it takes.",
    fix: 'Draw a counterbore or a flat for the head, or add a washer.',
  },
  'fasten.slot': {
    levels: ['pass', 'fail'],
    meaning: "A screw into a beam's slot: its slot nut, and the screw's reach into it.",
    fix: 'Use the slot nut and the screw length the finding names.',
  },
  'fasten.stack': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'The parts a screw joins meet along it, with no gap or overlap between them.',
    fix: 'Move the parts to meet, or fill the gap.',
  },
  'fasten.torque': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'A torque given for a screw, against what its thread strips at.',
    fix: 'Tighten to less, or use an insert or a deeper thread.',
  },
  'fasten.wall': {
    levels: ['pass', 'warn'],
    meaning: 'The plastic round the far hole, against what the thread asks.',
    fix: 'Thicken the wall round the hole, or move the hole in from the edge.',
  },
  'fixing.mass': {
    levels: ['info'],
    meaning: "A fixing's mass, an estimate from its outline.",
    fix: 'Nothing to do: a figure to read.',
  },
  'fixing.printable': {
    levels: ['info', 'fail'],
    meaning: 'A bought fixing given to a print check: its hole and seat are what print; a printed bolt: its thread.',
    fix: 'Check the hole and the seat (hole, counterbore, nutPocket), or print the bolt with printedBolt.',
  },
  'fixing.printed': {
    levels: ['info'],
    meaning: 'A fixing named as printed in a plastic, not bought.',
    fix: 'Read its strength with printedBoltModel.',
  },
  'fixings.fit': {
    levels: ['refused'],
    meaning:
      'A hole, pocket or seat does not fit its part: deeper than the part, a lead-in that overhangs, too thin a floor.',
    fix: 'Make it shallower, or the part thicker, as the message says.',
  },
  'fixings.input': {
    levels: ['refused'],
    meaning: 'An input is not in the shape the function takes.',
    fix: 'Give what the message asks.',
  },
  'fixings.kind': {
    levels: ['refused'],
    meaning:
      'A fixing of the wrong kind was given, such as a nut where a screw is wanted, or a metal for a printed bolt.',
    fix: 'Name a fixing of the kind the message asks.',
  },
  'fixings.name': {
    levels: ['refused'],
    meaning: 'A name is not one the kit knows: a fixing, a head or a magnet.',
    fix: 'Use one of the names the message lists.',
  },
  'fixings.pull': {
    levels: ['refused'],
    meaning: "There is no seller's pull for a magnet of that size.",
    fix: "Use a size the kit holds, or give its maker's pull touching steel.",
  },
  'fixings.rule': {
    levels: ['refused'],
    meaning: 'A rule set lacks a rule the function needs, such as a density or a washer.',
    fix: 'Add the rule to its set.',
  },
  'hole.depth': {
    levels: ['warn'],
    meaning: "A hole is shorter than what holds the screw in it asks (its thread, or an insert's blind hole).",
    fix: 'Deepen the hole to the depth the finding names.',
  },
  'hole.drawn': {
    levels: ['info'],
    meaning: 'How a hole (or a threaded hole) is drawn, and the rule it rests on.',
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'hole.material': {
    levels: ['warn'],
    meaning: 'A pilot was sized in another plastic than the one the part is printed in.',
    fix: 'Try it before trusting it, or measure the pilot for your plastic.',
  },
  'hole.point': {
    levels: ['info'],
    meaning: 'Going up from the bed, a threaded hole ends in a point, so its end needs no bridge.',
    fix: 'Nothing to do.',
  },
  'hole.printable': {
    levels: ['pass'],
    meaning: 'How a hole prints in its direction: a teardrop lying on its side, or upright.',
    fix: 'Nothing to do.',
  },
  'hole.printer': {
    levels: ['info'],
    meaning: "The printer has no hole_comp, so the X1C's is used.",
    fix: "Measure hole_comp on your printer (the kit's hole coupon) and give it in its rule set.",
  },
  'hole.side': {
    levels: ['warn'],
    meaning:
      "A pilot lying on its side has a teardrop's roof, and its rule is for a hole standing upright: less to bite.",
    fix: 'Try it, or turn the part so the hole stands upright.',
  },
  'insertBoss.depth': {
    levels: ['warn'],
    meaning: "An insert's blind hole runs on under the boss's foot: what it stands on must be thicker there.",
    fix: 'Thicken the part under the boss, or make the boss taller.',
  },
  'insertBoss.drawn': {
    levels: ['info'],
    meaning: 'How a boss for a heat-set insert is drawn round its hole.',
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'insertBoss.printable': {
    levels: ['pass'],
    meaning: 'Standing up, the boss is a plain column with its hole open above.',
    fix: 'Nothing to do.',
  },
  'lengthFor.chosen': {
    levels: ['pass'],
    meaning: 'The screw length chosen for the job: what it engages, and the room left before it bottoms out.',
    fix: 'Nothing to do.',
  },
  'lengthFor.depth': {
    levels: ['info'],
    meaning: 'How deep to draw the blind hole for the length chosen.',
    fix: 'Draw the hole that deep or deeper.',
  },
  'lengthFor.longer': {
    levels: ['info'],
    meaning: 'The next length up, and why it does not fit.',
    fix: 'Nothing to do: a choice to read.',
  },
  'lengthFor.named': {
    levels: ['pass', 'warn'],
    meaning:
      "A length written in the screw's name ('M3x20 cap'), judged against the joint: it fits, or it is too short, " +
      'too long or not a length sold. The screw given back is the shortest sold that fits, which may be another.',
    fix: 'Use the sold length the finding names, or change the stack or the far end so the length named fits.',
  },
  'lengthFor.shorter': {
    levels: ['info'],
    meaning: 'The next length down, and why it does not fit.',
    fix: 'Nothing to do: a choice to read.',
  },
  'magnet.hold': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "Magnets' pull against the load they must hold, with the margin asked.",
    fix: 'More or larger magnets, a smaller gap, or less load.',
  },
  'magnet.mass': {
    levels: ['info'],
    meaning: "A magnet's mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'magnet.pocket': {
    levels: ['info'],
    meaning: "How a magnet's pocket is drawn, and how deep under the face it sits.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'magnet.printable': {
    levels: ['pass', 'fail'],
    meaning: "How a magnet's pocket prints in its direction; a magnet itself is bought, not printed.",
    fix: 'Check the pocket (magnetSeat), not the magnet.',
  },
  'magnet.pull': {
    levels: ['info'],
    meaning: "A magnet's pull touching steel, and across the gap given (an estimate).",
    fix: 'Nothing to do: a figure to read.',
  },
  'magnet.pullout': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: 'Whether a magnet pulls out of its pocket under its own pull: held by the floor, its press, or its glue.',
    fix: 'A tighter press, crush ribs, glue, or the steel on the far side of the floor.',
  },
  'magnet.tolerance': {
    levels: ['info'],
    meaning:
      'Magnets are sold within a tolerance as large as the press: a small one may drop in loose, a large one split it.',
    fix: "Use crush ribs (fit 'ribs') to take up the tolerance.",
  },
  'magnet.wall': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      "The hoop stress a pressed magnet puts in its pocket's wall, against the part's strength where one is known.",
    fix: 'A thicker wall, a looser press, or crush ribs.',
  },
  'nutPocket.drawn': {
    levels: ['info'],
    meaning: "How a nut pocket is drawn: across the flats and deep, from the nut's figures.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'nutPocket.printable': {
    levels: ['pass'],
    meaning: 'How a nut pocket prints in its direction: open above, or a roof that rises at 45°.',
    fix: 'Nothing to do.',
  },
  'nutPocket.proud': {
    levels: ['warn'],
    meaning: 'The nut stands proud of a pocket shallower than the nut.',
    fix: "Deepen the pocket to the nut's height, or leave it if proud is wanted.",
  },
  'nutTrap.drawn': {
    levels: ['info'],
    meaning: 'How a nut slot is drawn: across the flats, along the screw and in from the face.',
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'nutTrap.printable': {
    levels: ['pass'],
    meaning: 'How a nut slot prints: open above, or a roof that rises from its flat.',
    fix: 'Nothing to do.',
  },
  'nutTrap.side': {
    levels: ['info'],
    meaning: "The slot's floor is flat and its roof is not: bring the screw in through the floor.",
    fix: 'Bring the screw in through the floor, so it pulls the nut on to the flat.',
  },
  'pin.friction': {
    levels: ['warn'],
    meaning:
      'The friction given for a snap pin is past the 0.6 printed plastic reaches on itself, so its forces may ' +
      'read high.',
    fix: 'Measure the friction on the print, or give 0.6 at most.',
  },
  'pin.hole': {
    levels: ['info'],
    meaning: "How a pin's hole or socket is drawn, and the clearance it rests on.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'pin.length': {
    levels: ['pass'],
    meaning: "A pin's length against the parts it passes.",
    fix: 'Nothing to do.',
  },
  'pin.mass': {
    levels: ['info'],
    meaning: "A pin's mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'pin.printable': {
    levels: ['pass'],
    meaning: "How a pin's hole prints in its direction.",
    fix: 'Nothing to do.',
  },
  'pin.printed': {
    levels: ['info'],
    meaning: "A printed pin's size is as close as the printer's.",
    fix: 'Try the fit before relying on it.',
  },
  'pin.snap': {
    levels: ['info'],
    meaning: "A snap pin's forces to push in and pull out, and the strain in its halves.",
    fix: 'Nothing to do: figures to read.',
  },
  'pin.strain': {
    levels: ['pass', 'info', 'fail'],
    meaning:
      "A snap pin's strain as it goes in, against its material's limit where that is known: over it the pin breaks.",
    fix: 'A smaller barb, a longer slot, or a more flexible plastic, as the finding says.',
  },
  'pin.strength': {
    levels: ['info', 'pass', 'warn', 'fail'],
    meaning:
      'What a pin carries across and along, against the load given and the margin asked. A warning too where a pull ' +
      'is not judged, as friction alone holds the barb.',
    fix:
      'A thicker pin, a stronger plastic, or less load; give load to have it checked. For a pull not judged, a ' +
      'friction measured on the print, or a square back.',
  },
  'pin.tolerance': {
    levels: ['info'],
    meaning: 'Filament is sold within a tolerance coarser than the fit asked.',
    fix: 'Measure the reel the pin is cut from.',
  },
  'preload.force': {
    levels: ['info'],
    meaning: 'The clamp force a torque gives a screw, by its nut factor K.',
    fix: 'Nothing to do: a figure to read.',
  },
  'preload.proof': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A screw's preload against its proof load.",
    fix: 'Tighten to less, or use a stronger class of screw.',
  },
  'printer.figure': {
    levels: ['warn'],
    meaning:
      "A figure of the printer's is past what a printer plausibly has (a hole_comp over 1 mm): likelier a slip of " +
      'the decimal point or a figure in another unit. It is used as it was given.',
    fix: "Check the figure in the printer's rule set, or the values handed in, and give it in the unit its rule names.",
  },
  'screwLoad.margin': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A screw's load against what it carries, with the margin asked.",
    fix: 'A larger thread, more screws, or less load.',
  },
  'screwLoad.slip': {
    levels: ['pass', 'warn'],
    meaning: 'Whether a joint clamped by its preload slips under the load across it.',
    fix: 'More preload, more screws, or a pin to take the load across.',
  },
  'rules.damaged': {
    levels: ['refused'],
    meaning:
      'load read a rule set whose module holds another set, or none: the installed @rulecad/rules is damaged. ' +
      'fixings, frames and motors give it.',
    fix: 'Reinstall @rulecad/rules (npm install), then load again.',
  },
  'rules.not-loaded': {
    levels: ['refused'],
    meaning:
      'A call reads a rule set that is not loaded yet. fixings, frames and motors load their rule sets when asked, ' +
      'so a page fetches only those it uses; the message names the set and the load to make.',
    fix: 'Run the load the message gives first (await fixings.load(["m4"]), or load() for every set), then the call.',
  },
  'rules.unknown': {
    levels: ['refused'],
    meaning:
      "load was given a name that is no set of the package's index (a path, an address, a set the package does " +
      'not read, or a mistyped name): nothing is fetched.',
    fix: 'Name the set as ruleSets() lists it, or the part it is of (thread, slot_nut).',
  },
  'seating.face': {
    levels: ['warn'],
    meaning: 'The face a head seats on is narrower than the head.',
    fix: 'Draw a flat for the head, or add a washer.',
  },
  'seating.pressure': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A head's pressure on the face it seats on, against the material.",
    fix: 'A washer or a larger head, or tighten to less.',
  },
  'snap.closed': {
    levels: ['info'],
    meaning: "How far a snap lid's joint is from the closed end, and how much stiffer that holds it.",
    fix: 'Nothing to do: a figure to read.',
  },
  'snap.fingers': {
    levels: ['info'],
    meaning: "A snap lid's skirt slotted into fingers: their count, width and reach.",
    fix: 'Nothing to do: figures to read.',
  },
  'snap.forces': {
    levels: ['info'],
    meaning: 'The force to push a snap lid on, and to pull it off.',
    fix: 'Nothing to do: figures to read.',
  },
  'snap.hold': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: 'Whether a snap lid stays on against the pull given, with the margin asked.',
    fix: 'A larger bead or a steeper return face; give pull to have it checked.',
  },
  'snap.least': {
    levels: ['warn'],
    meaning: "A snap's undercut is under the least the print's own error allows: the lid may not catch.",
    fix: 'A larger bead, to fixings.snap_least or more.',
  },
  'snap.printable': {
    levels: ['pass', 'fail'],
    meaning:
      "Whether a snap box and its lid print with no support: the bead's and groove's faces against the overhang.",
    fix: 'A gentler return face, or print the lid another way up.',
  },
  'snap.push': {
    levels: ['pass', 'warn'],
    meaning: 'Whether a snap lid goes on square with the push given.',
    fix: 'A shallower lead or a smaller bead.',
  },
  'snap.remote': {
    levels: ['info'],
    meaning: "How far a snap lid's joint is from a free end, and how much stiffer it is there.",
    fix: 'Nothing to do: a figure to read.',
  },
  'snap.root': {
    levels: ['pass', 'fail'],
    meaning: "The strain where a snap's wall meets its end, against the plastic's limit.",
    fix: 'Move the joint further from the end, or make the bead smaller.',
  },
  'snap.skirt': {
    levels: ['pass', 'fail'],
    meaning: "What the groove leaves of a snap lid's skirt, against a line's width.",
    fix: 'A thicker skirt or a shallower groove.',
  },
  'snap.strain': {
    levels: ['pass', 'fail'],
    meaning: "A snap's bending strain as it goes on, against the plastic's limit.",
    fix: 'A smaller bead, longer fingers, or a more flexible plastic.',
  },
  'snap.undercut': {
    levels: ['info'],
    meaning: "A snap's undercut: the bead, the skirt's clearance and how they share it.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'stripping.held': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'What a thread in plastic holds before it strips, against the load.',
    fix: 'A deeper thread, an insert, or less load.',
  },
  'stripping.hole': {
    levels: ['warn'],
    meaning: 'A hole for a thread in plastic that strips more easily than the rule expects.',
    fix: 'Use an insert, or the hole the finding names.',
  },
  'stripping.load': {
    levels: ['info'],
    meaning: 'The load at which a thread in plastic strips.',
    fix: 'Nothing to do: a figure to read.',
  },
  'stripping.margin': {
    levels: ['pass', 'info'],
    meaning: 'How far a thread in plastic is from stripping under its load.',
    fix: 'Nothing to do.',
  },
  'thread.clearance': {
    levels: ['info'],
    meaning: "The clearance between a printed thread and its mate, from the printer's thread_gap.",
    fix: 'Measure thread_gap with the fixings coupon where it is an estimate.',
  },
  'thread.drawn': {
    levels: ['info'],
    meaning: 'How a printed thread is drawn: over its roots and crests, and long.',
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'thread.overlap': {
    levels: ['info', 'warn', 'fail'],
    meaning: "A printed thread's flanks against its mate's: overlap past the standard's binds.",
    fix: 'Give more clearance (thread_gap), or check the mate.',
  },
  'thread.printable': {
    levels: ['pass', 'warn'],
    meaning: "How a printed thread prints, lying or standing: its flanks against the printer's overhang.",
    fix: 'Print it standing up, or use a flank angle that prints.',
  },
  'thread.printer': {
    levels: ['info'],
    meaning: "The printer has no thread_gap, so the X1C's is used.",
    fix: "Measure thread_gap with the fixings coupon and give it in the printer's rule set.",
  },
};
