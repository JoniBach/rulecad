// The codes @rulecad/motors's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/motors/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/motors' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'bore.depth': {
    levels: ['warn'],
    meaning: "A part's bore for a motor's shaft is deeper than the shaft is long: the last of it holds nothing.",
    fix: 'Make the bore as deep as the shaft, or leave it as it is if the depth is wanted.',
  },
  'bore.flat': {
    levels: ['warn'],
    meaning: "Little of the bore meets the shaft's flat, and it is the flat that turns the part.",
    fix: 'Move the part further on to the shaft, or lengthen the bore along the flat.',
  },
  'bore.grip': {
    levels: ['warn'],
    meaning: 'Too little of the shaft is in the bore for the part to sit square on it: it rocks.',
    fix: 'Lengthen the bore or move the part on to the shaft, to the length the finding asks.',
  },
  'motor.driver': {
    levels: ['warn', 'fail'],
    meaning:
      "The current a motor is asked to carry against its driver's rating: over what it carries bare it warns (it needs a heat sink and moving air), over what it carries cooled or at peak it fails.",
    fix: 'Lower the current asked, cool the driver, or choose a driver rated for the current.',
  },
  'motor.printable': {
    levels: ['fail'],
    meaning: 'A motor was given to a print check: it is bought and fitted, not printed.',
    fix: 'Check the printed parts round the motor (its mount, its coupler), not the motor.',
  },
  'motor.speed': {
    levels: ['fail'],
    meaning: "The speed asked at the output, through the ratio, is past the motor's speed limit.",
    fix: 'Lower the ratio (more ratio makes it worse) or the speed asked, or choose a faster motor.',
  },
  'motors.figure': {
    levels: ['refused'],
    meaning: 'A sum needs a figure this motor does not have: its torque curve, a rating.',
    fix: "Give the figure the refusal names to motorModel, from the motor's data sheet or measured.",
  },
  'motors.fit': {
    levels: ['refused'],
    meaning:
      "Sound values that do not go together: a screw of another thread than the motor's holes, a plate too thin for the counterbores it is asked to hold.",
    fix: 'Change the value the refusal names, as its message says.',
  },
  'motors.input': {
    levels: ['refused'],
    meaning:
      'A value is missing, not a number, out of its range or not one of its names, or the wrong kind of thing was given.',
    fix: 'Give what the message asks, in the field it names.',
  },
  'motors.kind': {
    levels: ['refused'],
    meaning:
      "What was given is not a motor's or a driver's model, or is a motor of a type the function does not take: a bore for a servo's spline.",
    fix: 'Give a model as motorModel or driver makes it, of a type the message allows.',
  },
  'motors.name': {
    levels: ['refused'],
    meaning: 'There is no motor, driver, variant of a driver, screw or figure of a motor by that name.',
    fix: 'Give one of the names the message lists, or a rule set of your own for a motor that is not in the kit.',
  },
  'mount.engagement': {
    levels: ['pass', 'fail'],
    meaning:
      "How much of a mount screw's thread engages the motor's tapped holes, past the plate: less than the least engagement for metal (engagement.steel), or not reaching at all, fails.",
    fix: 'Use the screw length the finding names, or a counterbore or a thinner plate at the screws.',
  },
  'mount.plate': {
    levels: ['warn', 'fail'],
    meaning:
      "The mount's plate against its screws: thinner than one and a half of the screws' diameters warns; a pocket for the motor's boss as deep as the plate or deeper fails.",
    fix: 'Thicken the plate, or make the pocket shallower than the plate.',
  },
  'mount.printable': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'How the mount prints in the pose it is drawn for, and whether anything in it needs supports there.',
    fix: 'Print the mount with a face on the bed as the finding says, or draw its holes so they go straight through.',
  },
  'mount.screw': {
    levels: ['warn'],
    meaning:
      "The mount's screws are longer than the plate and the motor's thread together: they bottom out before they tighten.",
    fix: 'Use shorter screws, to the length the finding names.',
  },
  'power.supply': {
    levels: ['pass', 'fail'],
    meaning: "The machine's current draw at its voltage, with the margin asked, against what the supply gives.",
    fix: 'Choose a supply that gives the current the finding asks, or lower the currents of the motors.',
  },
};
