// The codes @rulecad/frames's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/frames/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/frames' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'beam.creep': {
    levels: ['pass', 'fail'],
    meaning:
      "A printed beam's sag after its plastic creeps under the load it carries for a long time, against the limit.",
    fix: 'A deeper or stiffer printed section, a shorter span, a stiffer plastic, or a bought beam.',
  },
  'beam.end': {
    levels: ['pass', 'fail'],
    meaning:
      "A printed beam's end that takes a screw: in a heat-set insert or a captive nut in place of a tap, and the plastic round it.",
    fix: 'Give the profile its end_thread and end_at, or join the end another way; where the wall is thin, a larger section.',
  },
  'beam.length': {
    levels: ['warn'],
    meaning: 'A beam is longer than its profile is sold or cut in, or shorter than the maker cuts it to.',
    fix: 'Join two lengths along it, or cut it yourself, or ask the maker.',
  },
  'beam.mass': {
    levels: ['info', 'warn'],
    meaning:
      "A beam's mass from its section and its material's density; it warns where the material has no density, or the drawn section strays from the sheet's mass per metre.",
    fix: "Give the profile a material with a density ({ material: 'al6063-t5' }); check a drawn outline against the sheet.",
  },
  'beam.op': {
    levels: ['info', 'warn', 'fail'],
    meaning:
      "A beam's operations (cuts, mitres, taps, holes) against each other and its length: taps that run into each other fail, a tapped mitre warns.",
    fix: 'Move or shorten the operations the finding names, or use a longer beam.',
  },
  'beam.printable': {
    levels: ['pass', 'fail'],
    meaning:
      'Whether a beam prints: a bought profile is cut from stock, not printed; a printed beam is checked lying down.',
    fix: 'Check the printed parts that fasten to a bought beam, or give the beam { printed: true } on a printed profile.',
  },
  'beam.slot': {
    levels: ['pass', 'info', 'warn'],
    meaning:
      "A printed beam's slot: what its lips and walls hold on a slot nut, against the pull it is asked to take (an estimate).",
    fix: 'A thicker section round the slot, a larger nut, or less pull on the slot.',
  },
  'beam.strength': {
    levels: ['info'],
    meaning: 'What a printed beam is designed to carry in bending, across or along its layers.',
    fix: 'Nothing to do: a figure to read, from the plastic at its strength.',
  },
  'belt.line': {
    levels: ['pass', 'fail'],
    meaning:
      "The idler's top against the pulley's line along the travel: off square past the belt's limit, the belt walks off.",
    fix: 'Line the idler up with the pulley.',
  },
  'belt.tension': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "A belt's tension against its least static tension (it jumps teeth under it) and its rated tension (it wears and stretches past it).",
    fix: 'Set the tension the finding asks, between the two.',
  },
  'belt.tensioner': {
    levels: ['pass', 'fail'],
    meaning:
      "Whether the idler's block can set the belt's tension within its slot, with the belt cut to the length given.",
    fix: 'Cut the belt to the length the finding names, or lengthen the slot.',
  },
  'carrier.first-layer': {
    levels: ['pass'],
    meaning: "A printed slot-nut carrier's first layer is one solid piece.",
    fix: 'Nothing to do.',
  },
  'carrier.fit': {
    levels: ['info'],
    meaning: "How a printed carrier sits in its slot: its cavity offset in by the printer's fit, and its sizes.",
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'carrier.hold': {
    levels: ['info', 'pass', 'fail'],
    meaning: 'What each nut in a printed carrier holds straight out of the slot, against the pull asked.',
    fix: 'A thicker roof over the nut or insert, a larger nut, or less pull.',
  },
  'carrier.mass': {
    levels: ['info'],
    meaning: "A printed carrier's mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'carrier.printable': {
    levels: ['pass', 'warn'],
    meaning: "A printed carrier laid floor down: its steepest face looking down against the printer's overhang.",
    fix: 'Print it with supports where it says, or use a slot with gentler lips.',
  },
  'fitting.bearing': {
    levels: ['pass', 'fail'],
    meaning:
      "A screw head's bearing pressure on a printed fitting under its load, against the plastic's crush strength.",
    fix: 'A washer or a larger head, a thicker fitting, or less load on the screw.',
  },
  'fitting.belt': {
    levels: ['info'],
    meaning: "How a belt's ends sit in a printed belt clamp: the teeth meshed, and the channel's fit.",
    fix: 'Nothing to do: check the mesh on a test print.',
  },
  'fitting.cost': {
    levels: ['info'],
    meaning: "A bought fitting's cost, from its rule set.",
    fix: 'Nothing to do: a figure to read.',
  },
  'fitting.device': {
    levels: ['info', 'pass'],
    meaning: 'How a device (an endstop, a switch, a board) is held on its fitting: the screws, holes and pilots.',
    fix: 'Nothing to do: measure your device where the finding says its figures are estimates.',
  },
  'fitting.fit': {
    levels: ['pass', 'fail'],
    meaning: 'Whether a bought fitting is made for the beam it is put on: its profile size and its slot.',
    fix: 'Choose a fitting made for the beam, or "fitting": "printed".',
  },
  'fitting.head': {
    levels: ['info', 'warn'],
    meaning: "The head of a device's screw against the room for it on its fitting.",
    fix: 'Use the head the finding names, or make room for it.',
  },
  'fitting.idler': {
    levels: ['info'],
    meaning: 'How an idler is held on its fitting: the axle screw, the insert and the room it wants in the slot.',
    fix: 'Nothing to do: the parts to buy and fit.',
  },
  'fitting.load': {
    levels: ['info', 'fail'],
    meaning:
      "The load a fitting carries: a bought one's maker's allowance, or no printed fitting that carries the load at the margin asked.",
    fix: 'Use a bought bracket or plate, or a larger profile.',
  },
  'fitting.magnet': {
    levels: ['info'],
    meaning: "A door's magnet catch: its pull from the seller's figure, or that no figure is held for its size.",
    fix: 'Nothing to do; use a magnet size the fixings rule set holds to have its pull worked out.',
  },
  'fitting.margin': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "A printed fitting's strength under its load (by finite elements or beam formulas), against the margin asked.",
    fix: 'A thicker fitting, a stronger plastic, or a bought fitting.',
  },
  'fitting.mass': {
    levels: ['info'],
    meaning: "A printed fitting's mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'fitting.motor': {
    levels: ['info'],
    meaning: "How a motor is held on its fitting: the screws, the boss's pocket and the shaft's hole.",
    fix: 'Nothing to do: the parts to buy and fit.',
  },
  'fitting.nut': {
    levels: ['pass', 'fail'],
    meaning: 'What a slot nut holds against the pull its screw puts on it.',
    fix: 'A larger nut, more screws, or less load.',
  },
  'fitting.pin': {
    levels: ['pass', 'warn'],
    meaning: "A door hinge's pin: the cap screw and lock nut that reach through its knuckles, or that none sold does.",
    fix: 'Shorten the knuckles, or use the screw length the finding names.',
  },
  'fitting.printable': {
    levels: ['info'],
    meaning: 'How a printed fitting is drawn to print, with no supports.',
    fix: 'Nothing to do: print it the way the finding says.',
  },
  'fitting.screw': {
    levels: ['pass', 'info', 'warn'],
    meaning:
      "A fitting's screws: the length that engages its nut or thread fully, or that none sold does, or that a thread may strip.",
    fix: 'Use the screw length the finding names, or a deeper thread.',
  },
  'fitting.seat': {
    levels: ['pass', 'warn'],
    meaning: "An end fitting's clamp: the force its screws clamp it with, against twice its share of the load.",
    fix: 'More or larger screws, or less load.',
  },
  'fitting.size': {
    levels: ['info'],
    meaning: "A printed fitting's sizes.",
    fix: 'Nothing to do: a figure to read.',
  },
  'fitting.stiffness': {
    levels: ['info'],
    meaning:
      "How stiffly a fitting holds a beam's end in bending and twist: a bought one's figure, a printed one's by finite elements (an estimate).",
    fix: 'Nothing to do: the frame check uses it.',
  },
  'fitting.swing': {
    levels: ['info'],
    meaning: 'How a door swings on its hinge: where it stands off the face and its axis.',
    fix: 'Nothing to do: check the swing clears the frame.',
  },
  'fitting.tongue': {
    levels: ['pass', 'info'],
    meaning: "A printed fitting's tongue that keys into the slot: its width and depth.",
    fix: 'Nothing to do.',
  },
  'fitting.torque': {
    levels: ['info', 'pass', 'fail'],
    meaning:
      "The torque to tighten a fitting's screw to, and the pressure its head puts on the plastic at that torque.",
    fix: 'Tighten to the torque the finding names, or use a washer.',
  },
  'frame.buckling': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: "Whether a frame's beams (and the frame as a whole) buckle under the loads, against the margin asked.",
    fix: 'A deeper profile, a shorter span, or a brace.',
  },
  'frame.cut': {
    levels: ['info', 'warn', 'fail'],
    meaning:
      'The cut list: a beam longer than any length its profile is sold or cut in, or two marks too close to tell apart.',
    fix: 'Join two lengths along it, or make the lengths the same or further apart, as the finding says.',
  },
  'frame.deflection': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "How far a frame's beams sag under the loads, with the joins' springs and with them rigid, against the limit.",
    fix: 'A deeper profile, a shorter span, or stiffer joins.',
  },
  'frame.frequency': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: "A frame's lowest natural frequencies, against what the machine on it excites.",
    fix: 'Stiffen the frame (braces, deeper beams) or lighten what it carries.',
  },
  'frame.rack': {
    levels: ['pass', 'info', 'warn'],
    meaning: 'How far a frame racks (leans out of square) under a push from the side.',
    fix: 'Brace the bay, add a panel, or use stiffer corner fittings.',
  },
  'frame.solve': {
    levels: ['info', 'warn'],
    meaning: 'Whether the frame could be solved: beams missing from it, or supports that do not hold it.',
    fix: 'Join every beam to the frame, and hold it with supports, as the finding says.',
  },
  'frame.square': {
    levels: ['info'],
    meaning:
      "How square a frame's bays can be built: the cut tolerances and the joins' play across each bay's diagonals.",
    fix: 'Nothing to do: measure the diagonals as you build.',
  },
  'frame.stress': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: 'The stress in each beam under the loads, against its strength and the margin asked.',
    fix: 'A deeper profile or a shorter span.',
  },
  'frame.tip': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      'Whether the frame tips over under its loads, on its feet or held down: it fails under the loads that last, and warns where only a brief push tips it.',
    fix: 'Set the feet wider, lower what it carries, or fix it down; where it warns, check that it settles back after the push.',
  },
  'frames.fault': {
    levels: ['refused'],
    meaning: 'The frame generator, or the frame check, made a fault of its own: not a fault in the request.',
    fix: 'Report it, with the request.',
  },
  'frames.fit': {
    levels: ['refused'],
    meaning:
      "Parts given together do not fit each other: a place past a beam's end, a pulley for another belt, and the like.",
    fix: 'Give parts made for each other, as the message says.',
  },
  'frames.grid': {
    levels: ['refused'],
    meaning: "A fitting's finite-element grid found nothing held or nothing loaded: the fitting is too small for it.",
    fix: "Give a finer grid, or check the fitting's sizes.",
  },
  'frames.input': {
    levels: ['refused'],
    meaning: 'An input is not in the shape the function takes.',
    fix: 'Give what the message asks.',
  },
  'frames.kind': {
    levels: ['refused'],
    meaning: "A function was given the wrong kind of thing, such as a profile where a beam's model is wanted.",
    fix: "Give what the message names, such as a beam's model from beamModel.",
  },
  'frames.name': {
    levels: ['refused'],
    meaning: 'A name is not one there is: a face, an anchor, a fitting or a part.',
    fix: 'Use one of the names the message lists.',
  },
  'frames.rule': {
    levels: ['refused'],
    meaning: 'A rule set lacks a rule the function needs, such as a bore_thread or a rating.',
    fix: 'Give the rule in its set, or the option the message names.',
  },
  'guide.bearings': {
    levels: ['info'],
    meaning: "How a rod guide's bearings are pressed into their pockets.",
    fix: 'Nothing to do: check the press on a test print.',
  },
  'guide.clearance': {
    levels: ['info'],
    meaning: 'How much a printed slide may wander across the beam in its slot.',
    fix: 'Nothing to do: a figure to read.',
  },
  'guide.end': {
    levels: ['warn'],
    meaning: "A rail's end against the beam it lies on.",
    fix: 'Cut the rail as the finding says, or move it on the beam.',
  },
  'guide.entry': {
    levels: ['info'],
    meaning: "A slide is held under the slot's lips, so it goes in from the beam's end before anything closes it.",
    fix: 'Fit it before the end is closed.',
  },
  'guide.fit': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: 'How a guide (a rail or wheels) fits the beam it runs on.',
    fix: 'Choose a guide made for the beam, as the finding says.',
  },
  'guide.flag': {
    levels: ['info'],
    meaning: "A carriage's flag that trips the endstop's lever: its size and place.",
    fix: 'Nothing to do: check it trips the endstop.',
  },
  'guide.friction': {
    levels: ['info'],
    meaning: "A printed slide's friction and wear, from working figures rather than measurements.",
    fix: 'Nothing to do: measure the drag on a test print.',
  },
  'guide.hardware': {
    levels: ['info'],
    meaning: 'The parts to buy for a wheeled guide: screws, nuts, washers, spacers and wheels.',
    fix: 'Nothing to do: the parts list.',
  },
  'guide.holes': {
    levels: ['info'],
    meaning: "A rail's holes against the beam's slot or its own pitch.",
    fix: 'Nothing to do: drill or fit where the finding says.',
  },
  'guide.jig': {
    levels: ['info'],
    meaning: 'A jig that centres a rail on its beam, and how closely.',
    fix: 'Slide it along to each screw as it is tightened.',
  },
  'guide.life': {
    levels: ['info', 'pass', 'warn'],
    meaning:
      "A guide's rated life under its loads, from its dynamic rating; none is worked out where the set gives none.",
    fix: 'A larger guide or less load; give dynamic_rating in its set to have it worked out.',
  },
  'guide.nut': {
    levels: ['info'],
    meaning: "How a lead screw's nut is held in its carriage.",
    fix: 'Nothing to do: the parts to fit.',
  },
  'guide.preload': {
    levels: ['info'],
    meaning:
      "A wheeled guide's eccentric spacers: drawn at mid-turn, and how far turning them moves the wheels into the track.",
    fix: 'Turn the eccentrics until the wheels just grip the track.',
  },
  'guide.rating': {
    levels: ['info'],
    meaning: 'What each wheel is rated across the beam and along its axle.',
    fix: 'Nothing to do: a figure to read.',
  },
  'guide.seat': {
    levels: ['info', 'warn'],
    meaning: "Where a wheeled guide's seat puts the axles, against the maker's own plate.",
    fix: 'Check the wheels grip the track on a test print.',
  },
  'guide.support': {
    levels: ['info'],
    meaning: "How a rod's support is pressed into its pocket.",
    fix: 'Nothing to do: check the press on a test print.',
  },
  'guide.travel': {
    levels: ['info'],
    meaning: "A guide's travel along its rail or beam.",
    fix: 'Nothing to do: a figure to read.',
  },
  'jig.drill': {
    levels: ['pass', 'info'],
    meaning: 'A drill jig: where its bush puts the hole, and how closely.',
    fix: 'Nothing to do: measure from the end the finding names.',
  },
  'jig.length': {
    levels: ['pass'],
    meaning: 'A length gauge for the saw: how closely it sets the stop.',
    fix: 'Check it with a steel rule.',
  },
  'jig.square': {
    levels: ['pass', 'warn'],
    meaning: 'A squaring jig: how closely its tongues hold two beams square.',
    fix: 'Longer tongues, or check the corner with a square.',
  },
  'jig.tap': {
    levels: ['pass', 'info'],
    meaning: 'A tapping guide: how square it holds the tap over the bores.',
    fix: "Give shank where your tap's is wider than the thread.",
  },
  'join.fitting': {
    levels: ['info', 'warn'],
    meaning:
      'A join that is checked by its estimate until its fitting is chosen, or a head in a blind join that is not the usual one.',
    fix: 'Choose the fitting, or the head the finding names.',
  },
  'join.geometry': {
    levels: ['fail'],
    meaning: 'A join that needs a slot meets a closed face.',
    fix: 'Join it to a face with a slot, or use an end-tap join.',
  },
  'panel.size': {
    levels: ['info'],
    meaning: "A panel's size, thickness, corners and holes.",
    fix: 'Nothing to do: the sizes to cut.',
  },
  'panel.thickness': {
    levels: ['pass', 'warn'],
    meaning: "Whether a panel's thickness is one its sheet is commonly stocked in.",
    fix: 'Use one of the thicknesses the finding lists.',
  },
  'profile.bore.clear': {
    levels: ['fail'],
    meaning: "A profile's bore reaches outside the section or runs into a cavity or another bore.",
    fix: 'A smaller bore, or a shallower cavity, as the finding says.',
  },
  'profile.bore.tap': {
    levels: ['info', 'warn', 'fail'],
    meaning:
      "A profile's bore against the thread it is tapped to: as wide as the thread leaves none; under the tap drill wants drilling out.",
    fix: "Check the bore and its thread against the maker's sheet.",
  },
  'profile.bore.thread': {
    levels: ['warn'],
    meaning: "A bore's thread is no thread set here (or has no tap_drill), so it is not checked.",
    fix: 'Name a thread the kit has, or add its tap_drill.',
  },
  'profile.outline.middle': {
    levels: ['warn'],
    meaning:
      'A measured outline is not drawn about the middle of its envelope, so slots and bores are found off where the set says.',
    fix: 'Draw the outline about its middle.',
  },
  'profile.outline.size': {
    levels: ['warn'],
    meaning: "A measured outline's size differs from the set's: another section, or not in mm.",
    fix: 'Check the outline and its unit against the set.',
  },
  'profile.section.area': {
    levels: ['warn'],
    meaning:
      "The drawn or measured section's area differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe.",
    fix: "Check the outline and the sheet; give the sheet's figure where the maker lists one.",
  },
  'profile.section.inertia_x': {
    levels: ['warn'],
    meaning:
      "The drawn or measured section's second moment about x differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe.",
    fix: "Check the outline and the sheet; give the sheet's figure where the maker lists one.",
  },
  'profile.section.inertia_y': {
    levels: ['warn'],
    meaning:
      "The drawn or measured section's second moment about y differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe.",
    fix: "Check the outline and the sheet; give the sheet's figure where the maker lists one.",
  },
  'profile.section.torsion_constant': {
    levels: ['warn'],
    meaning:
      "The drawn or measured section's torsion constant differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe.",
    fix: "Check the outline and the sheet; give the sheet's figure where the maker lists one.",
  },
  'profile.section.mass_per_metre': {
    levels: ['warn'],
    meaning:
      "The drawn or measured section's mass per metre differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe.",
    fix: "Check the outline and the sheet; give the sheet's figure where the maker lists one.",
  },
  'profile.slot.fit': {
    levels: ['fail'],
    meaning: "A profile's slot cavity reaches outside the section or runs into another.",
    fix: 'A shallower or narrower cavity.',
  },
  'rods.span': {
    levels: ['pass', 'fail'],
    meaning: 'How far a rod sags across its span under its load, against the limit.',
    fix: 'A thicker rod, a shorter span, or less load.',
  },
  'screw.buckling': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A lead screw's thrust against its buckling load, with its ends' fixity.",
    fix: 'A thicker screw, a shorter span, or ends held more stiffly.',
  },
  'screw.whip': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A lead screw's speed against its critical speed, where it whips.",
    fix: 'A thicker screw, a shorter span, a slower speed, or ends held more stiffly.',
  },
  'splice.fit': {
    levels: ['pass', 'fail'],
    meaning: 'A printed beam spliced to fit the bed: whether each half fits it lying down.',
    fix: 'Splice the beam in more pieces, or use a larger printer.',
  },
  'splice.place': {
    levels: ['info'],
    meaning: "Where a splice's lap lies along the beam, against the bending there.",
    fix: 'Nothing to do: a figure to read.',
  },
  'splice.screw': {
    levels: ['info'],
    meaning: "The screws across a splice's lap, their seats and their nuts.",
    fix: 'Nothing to do: the parts to fit.',
  },
  'splice.strength': {
    levels: ['pass', 'fail'],
    meaning: 'What a splice carries in bending, against what is asked there (an estimate).',
    fix: 'A longer lap, more screws, or the splice moved to where the bending is less.',
  },
};
