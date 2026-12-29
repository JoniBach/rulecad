// The codes @rulecad/flexures's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/flexures/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/flexures' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'bistable.frame': {
    levels: ['pass', 'warn'],
    meaning: "Sat on its blocks, the bistable's frame bar bends and its roots spread, giving back some of the preload.",
    fix: 'A stiffer frame bar, so it keeps more of the preload.',
  },
  'bistable.mass': {
    levels: ['pass'],
    meaning: "The bistable's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'bistable.snap': {
    levels: ['pass', 'fail'],
    meaning:
      "The bistable's snap: the most force it takes to push, where it snaps on by itself, and whether it snaps at all.",
    fix: 'Change the tilt, the length or the thickness until it snaps, as the finding says.',
  },
  'bistable.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the bistable's force curve is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'bistable.stiffness': {
    levels: ['pass'],
    meaning: "The bistable's stiffness at rest, by its leaves' formula and by the beam solver.",
    fix: 'Nothing to do: figures to read.',
  },
  'cell.balance': {
    levels: ['pass'],
    meaning: 'A negative-stiffness strip alone, squeezed, with its pad free to turn: its stiffness at the middle.',
    fix: 'Nothing to do: a figure to read.',
  },
  'cell.flat': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "A zero-stiffness cell: how far its stiffness stays within the share asked of the spring's, about the middle.",
    fix: "Tune the spring or the strip's squeeze to flatten it.",
  },
  'cell.input': {
    levels: ['refused'],
    meaning: "A cell's arch is not given as { length, rise, thickness, width }.",
    fix: 'Give the arch as the message says.',
  },
  'cell.leaves': {
    levels: ['info'],
    meaning:
      'How many fixed-guided leaves a printed spring of the stiffness asked takes, within half the strain limit.',
    fix: 'Nothing to do: the spring to draw.',
  },
  'cell.mass': {
    levels: ['pass'],
    meaning: "The negative-stiffness cell's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'cell.material': {
    levels: ['refused'],
    meaning: "The cell's material is missing, or has no modulus E above 0 MPa (or no strain limit).",
    fix: "Give the material's rule set (pla, petg, ...), with its modulus and strain limit.",
  },
  'cell.negative': {
    levels: ['pass', 'fail', 'refused'],
    meaning: "Where the arch's stiffness is negative, and how far; refused where the model cannot give it.",
    fix: 'A higher rise or a thinner arch makes it more negative.',
  },
  'cell.rise': {
    levels: ['refused'],
    meaning: 'A rise over a fifth of the span: the shallow-arch model does not hold.',
    fix: 'Give a rise up to a fifth of the span.',
  },
  'cell.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the cell's force curve is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'cell.spring': {
    levels: ['refused'],
    meaning: "The positive spring's stiffness is not above 0 N/mm.",
    fix: "Give the spring's stiffness in N/mm.",
  },
  'cell.stable': {
    levels: ['fail'],
    meaning: 'Together the spring and the strip are below 0 N/mm at the middle: the carriage runs off to one side.',
    fix: 'A stiffer spring.',
  },
  'cell.steps': {
    levels: ['refused'],
    meaning: 'steps is not a whole number of 10 or more.',
    fix: 'Give steps of 10 or more.',
  },
  'cell.within': {
    levels: ['refused'],
    meaning: 'within is not a share between 0 and 1.',
    fix: 'Give within as a share, such as 0.1.',
  },
  'clutch.friction': {
    levels: ['warn'],
    meaning: 'The friction given is past what printed plastic reaches on itself, so the slip torques may be wrong.',
    fix: 'Give a friction from 0.2 to 0.6.',
  },
  'clutch.lock': {
    levels: ['fail'],
    meaning: 'Turned that way the clutch never slips: the arms take the whole torque until they break.',
    fix: 'A gentler flank, or arms curved the other way.',
  },
  'clutch.mass': {
    levels: ['pass'],
    meaning: "The clutch's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'clutch.slip': {
    levels: ['pass'],
    meaning: 'What lifts each arm, and the torque the clutch slips at each way.',
    fix: 'Nothing to do: figures to read.',
  },
  'clutch.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the clutch's slip torques is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'clutch.stiffness': {
    levels: ['pass'],
    meaning: "Each arm's stiffness at its tip, by the beam solver and its formula.",
    fix: 'Nothing to do: figures to read.',
  },
  'clutch.torque': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'The torque the clutch slips at, against the torque asked.',
    fix: 'Change the arms (thickness, bump height) to slip at the torque asked.',
  },
  'core.beads': {
    levels: ['warn'],
    meaning: 'The beads slide into their pockets from the open top: something must keep them in.',
    fix: 'Mount the joint so its part covers the top, or tape it.',
  },
  'core.mass': {
    levels: ['pass'],
    meaning: "The rolling joint's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'core.range': {
    levels: ['info'],
    meaning: "How far the rolling joint turns either way before a roller meets the other's lug.",
    fix: 'Nothing to do: a figure to read.',
  },
  'core.stiffness': {
    levels: ['info'],
    meaning: 'The rolling joint has no spring of its own.',
    fix: 'Nothing to do; add a spring if it should return.',
  },
  'core.tension': {
    levels: ['info'],
    meaning: 'How much pull each band takes before it reaches its limit.',
    fix: 'Nothing to do: a figure to read.',
  },
  'curve.input': {
    levels: ['refused'],
    meaning: 'A curve is not given as { points, thickness, width, ... }.',
    fix: 'Give the curve as the message says.',
  },
  'curve.job': {
    levels: ['refused'],
    meaning: 'shapeCurve could not do the job asked: the reason is in the message.',
    fix: 'Change the job (travel, force, room) as the message says.',
  },
  'developable.angle': {
    levels: ['refused'],
    meaning: "The cone's half-angle is not above 0 and at most 60 degrees.",
    fix: 'Give an angle up to 60°; at 0 it is a tube: tubeFourBar.',
  },
  'developable.direction': {
    levels: ['pass'],
    meaning: 'Printed standing, every hinge bends within its layers, and the first layer is the whole ring.',
    fix: 'Nothing to do.',
  },
  'developable.gap': {
    levels: ['pass', 'fail'],
    meaning: "Links that are not joined stay apart by the printer's gap.",
    fix: 'Widen the gaps between the links.',
  },
  'developable.height': {
    levels: ['refused'],
    meaning: "The height takes the cone's radius under a third.",
    fix: 'Give a lower height, up to the one the message names.',
  },
  'developable.hinge': {
    levels: ['refused'],
    meaning: 'hinge is not { flex, thickness }.',
    fix: "Give each joint's web as { flex, thickness }.",
  },
  'developable.input': {
    levels: ['refused'],
    meaning: 'A tube four-bar is not given as { radius, wall, height, joints, hinge }.',
    fix: 'Give it as the message says.',
  },
  'developable.joints': {
    levels: ['refused'],
    meaning: 'joints is not four angles in degrees round the tube.',
    fix: 'Give four angles.',
  },
  'developable.layers': {
    levels: ['warn'],
    meaning: "A tube height is not a whole number of the printer's layers, so it prints a little off what is drawn.",
    fix: 'Make it a whole number of layers.',
  },
  'developable.material': {
    levels: ['refused'],
    meaning: "The tube four-bar's material is missing, or has no modulus E above 0 MPa.",
    fix: "Give the material's rule set, with its modulus and strain limit.",
  },
  'developable.overhang': {
    levels: ['pass', 'fail'],
    meaning: "The cone's wall leans in as it rises: its inside overhang against the printer's.",
    fix: 'A smaller cone angle.',
  },
  'developable.printer': {
    levels: ['refused'],
    meaning: "The printer's figures given for the tube four-bar are missing or wrong.",
    fix: "Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them.",
  },
  'developable.reach': {
    levels: ['fail'],
    meaning: 'The linkage does not reach the input turn asked: its loop no longer closes.',
    fix: 'Ask for less turn, or change the joints.',
  },
  'developable.strain': {
    levels: ['pass', 'fail'],
    meaning: "The hinges' strain at the input turn asked, against the limit.",
    fix: 'Thinner or longer webs, or less turn.',
  },
  'developable.surface': {
    levels: ['info'],
    meaning: 'What leaves the surface at the turn asked, and the torque it takes at the input.',
    fix: 'Nothing to do: figures to read.',
  },
  'developable.wall': {
    levels: ['refused'],
    meaning: 'The wall is thicker than the radius.',
    fix: 'Give a thinner wall.',
  },
  'developable.web': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The webs' thickness against the printer's lines: too thin to print, or not a whole number of lines.",
    fix: 'Make the webs a whole number of lines, two or more.',
  },
  'flexure.count': {
    levels: ['refused'],
    meaning: "A count is out of range, such as a spiral's turns under 1.25.",
    fix: 'Give the count the message asks.',
  },
  'flexure.friction': {
    levels: ['warn'],
    meaning:
      'The friction given to a snap hook or a ratchet is past what printed plastic reaches on itself, so the forces worked out at it may read high.',
    fix: 'Give a friction from 0.2 to 0.6, or measure it on the print.',
  },
  'flexure.geometry': {
    levels: ['refused'],
    meaning: "A flexure's shape does not go together, such as a knuckle under half its bar.",
    fix: 'Change the sizes as the message says.',
  },
  'flexure.input': {
    levels: ['refused'],
    meaning: "A flexure's parameters are missing or not in the shape the function takes.",
    fix: 'Give the parameters the message names.',
  },
  'flexure.kind': {
    levels: ['refused', 'fail'],
    meaning: 'A flexure kind that is not one the kit has (kinds.mjs), or has no model for what was asked.',
    fix: 'Name one of the kinds the message lists.',
  },
  'flexure.layers': {
    levels: ['warn'],
    meaning: "A split tube prints standing, so its twist shears the wall along the layers' bonds, which are weaker.",
    fix: 'Print it lying down, or keep its twist well under the limit.',
  },
  'flexure.lines': {
    levels: ['pass', 'warn'],
    meaning: "A flexure's thickness against the printer's line: a whole number of lines prints as drawn.",
    fix: 'Make the thickness a whole number of lines.',
  },
  'flexure.load': {
    levels: ['refused'],
    meaning: 'A load, a travel or a stroke is not above 0, or not a number.',
    fix: 'Give it as the message says.',
  },
  'flexure.material': {
    levels: ['refused'],
    meaning: 'The material is missing, or has no modulus E above 0 MPa or no strain limit.',
    fix: "Give the material's rule set (pla, petg, ...), with its modulus and strain limit.",
  },
  'flexure.option': {
    levels: ['refused'],
    meaning: 'An option is not one the function takes, or not one of its values.',
    fix: 'Give one of the values the message lists.',
  },
  'flexure.printer': {
    levels: ['refused'],
    meaning: "The printer's figures are missing or wrong.",
    fix: "Give the printer's rule set (its line, layer, fit and gap).",
  },
  'flexure.size': {
    levels: ['refused'],
    meaning: 'A size is out of range for the flexure.',
    fix: 'Give the size the message asks.',
  },
  'flexure.stop': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'Whether something stops the flexure before its strain limit.',
    fix: 'Add a stop (travelStop) before the limit, as the finding says.',
  },
  'flexure.strain': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A flexure's strain at the travel or angle asked, against its material's limit.",
    fix: 'Thinner or longer flexures, or less travel.',
  },
  'flexure.thin': {
    levels: ['fail'],
    meaning: 'A flexure is thinner than the least lines the printer lays as a wall.',
    fix: 'Make it thicker, two lines or more.',
  },
  'flexure.torque': {
    levels: ['refused'],
    meaning: 'A torque given to a pivot is out of range.',
    fix: 'Give the torque the message asks.',
  },
  'fold.clash': {
    levels: ['pass', 'fail'],
    meaning: 'Folding a sheet from flat: whether any two bodies come nearer than the clearance on the way.',
    fix: 'Move the hinges or shrink the panels where they meet.',
  },
  'fold.clearance': {
    levels: ['pass', 'fail', 'refused'],
    meaning: 'The clearance kept between folded bodies; refused when it is not a gap of 0 mm or more.',
    fix: 'Give the clearance in mm; where it fails, move the panels apart.',
  },
  'fold.hinge': {
    levels: ['refused'],
    meaning: 'A hinge has no name, or shares one.',
    fix: 'Give each hinge a name of its own.',
  },
  'fold.input': {
    levels: ['refused'],
    meaning: 'A sheet is not given as { thickness, panels, hinges }.',
    fix: 'Give the sheet as the message says.',
  },
  'fold.kind': {
    levels: ['refused'],
    meaning: 'A hinge is neither let: { ... } nor living: { flex, thickness }.',
    fix: 'Give each hinge as let or living.',
  },
  'fold.loop': {
    levels: ['refused'],
    meaning: 'A panel is reached twice: a sheet here is a tree of panels from the root.',
    fix: 'Break the loop of creases.',
  },
  'fold.loose': {
    levels: ['info'],
    meaning: "A panel's hinge bands cut bits off it that no hinge holds.",
    fix: 'Nothing to do; the bits are left out.',
  },
  'fold.material': {
    levels: ['refused'],
    meaning: "The folding sheet's material is missing, or has no modulus E above 0 MPa (or no strain limit).",
    fix: "Give the material's rule set (pla, petg, ...), with its modulus and strain limit.",
  },
  'fold.panels': {
    levels: ['refused'],
    meaning: 'A sheet has no panels.',
    fix: 'Give panels: { name: [[x, y], ...] }.',
  },
  'fold.pinch': {
    levels: ['fail'],
    meaning: 'A hinge folds past its pinch, where the bodies either side of a pin meet.',
    fix: "Fold it less, or widen the hinge's slot.",
  },
  'fold.pose': {
    levels: ['refused'],
    meaning: 'A pose names a hinge that is not there.',
    fix: 'Use one of the hinges the message lists.',
  },
  'fold.root': {
    levels: ['refused'],
    meaning: 'The root is not a panel.',
    fix: 'Name one of the panels as the root.',
  },
  'fold.steps': {
    levels: ['refused'],
    meaning: 'steps is not a whole number of 1 or more.',
    fix: 'Give steps of 1 or more.',
  },
  'fold.strain': {
    levels: ['pass', 'fail'],
    meaning: "A hinge's strain at its fold, against the limit.",
    fix: 'More pins in series, a thinner web, or less fold.',
  },
  'fold.strips': {
    levels: ['refused'],
    meaning: "Two hinges' joints overlap, so they would print joined.",
    fix: 'Narrower joints, or fewer of them.',
  },
  'fold.thickness': {
    levels: ['refused'],
    meaning: "The sheet's thickness is not above 0 mm.",
    fix: 'Give the thickness in mm.',
  },
  'fold.tree': {
    levels: ['refused'],
    meaning: 'A hinge runs from the panel nearer the leaves to the one nearer the root.',
    fix: "Give each hinge its from panel on the root's side.",
  },
  'fold.web': {
    levels: ['refused'],
    meaning: "A living hinge's web is not thinner than the sheet.",
    fix: 'Give a thinner web.',
  },
  'fold.width': {
    levels: ['refused'],
    meaning: "A hinge's joints span more than the crease is long.",
    fix: 'Fewer joints in parallel, or narrower ones.',
  },
  'gauge.calibration': {
    levels: ['pass', 'warn'],
    meaning: "A force gauge's calibration: the factor every reading is multiplied by.",
    fix: "Where it is far from 1, check the gauge's material and print.",
  },
  'gauge.drop': {
    levels: ['pass'],
    meaning: 'How far the needle drops from the scale at the range.',
    fix: 'Nothing to do: a figure to read.',
  },
  'gauge.mass': {
    levels: ['pass'],
    meaning: "The force gauge's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'gauge.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the gauge's ticks is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'gauge.stiffness': {
    levels: ['pass'],
    meaning: "The gauge's stiffness, by the beam solver and by its formula.",
    fix: 'Nothing to do: figures to read.',
  },
  'gauge.straight': {
    levels: ['pass', 'info'],
    meaning: 'How far the scale runs from straight at the range.',
    fix: 'Nothing to do: a figure to read.',
  },
  'gauge.ticks': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The gauge's ticks: how far apart the nearest two are, and whether they are drawn.",
    fix: 'A larger tick step, or a softer gauge, so the ticks stand apart.',
  },
  'gear.geometry': {
    levels: ['refused'],
    meaning: "A split-tooth gear's preload is as wide as its slit or wider.",
    fix: 'A wider slit or less preload.',
  },
  'gear.halves': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'Each half of a split tooth, in lines of the printer at the pitch circle.',
    fix: 'A larger module or a narrower slit.',
  },
  'gear.input': {
    levels: ['refused'],
    meaning: "A split-tooth gear's parameters are missing.",
    fix: 'Give module, teeth and width.',
  },
  'gear.mass': {
    levels: ['pass'],
    meaning: "The split-tooth gear's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'gear.mesh': {
    levels: ['pass', 'warn'],
    meaning: 'The split-tooth gear with its mate: centre distance and contact ratio.',
    fix: "Check the mate's backlash and the centre distance.",
  },
  'gear.preload': {
    levels: ['pass', 'fail'],
    meaning: 'How far a mate in mesh pushes each half back along the flank: the preload that takes up backlash.',
    fix: 'Change the preload or the slit, as the finding says.',
  },
  'gear.printer': {
    levels: ['refused'],
    meaning: "The printer's figures given for the split-tooth gear are missing or wrong.",
    fix: "Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them.",
  },
  'gear.size': {
    levels: ['refused'],
    meaning: "A size is out of range, such as a mate's backlash below 0.",
    fix: 'Give the size the message asks.',
  },
  'gear.slit': {
    levels: ['fail'],
    meaning: "The slit is narrower than the printer's gap, so the halves print fused.",
    fix: "Widen the slit to the printer's gap or more.",
  },
  'gear.stop': {
    levels: ['info'],
    meaning: 'Driven harder, the force at which a half closes its slit.',
    fix: 'Nothing to do: a figure to read.',
  },
  'gripper.bar': {
    levels: ['warn'],
    meaning: "The gripper's bar bends: it is under ten times as stiff as the guide.",
    fix: 'A wider bar keeps the grip.',
  },
  'gripper.drive': {
    levels: ['pass'],
    meaning: "How the servo's horn opens each jaw.",
    fix: 'Nothing to do: figures to read.',
  },
  'gripper.grip': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'The grip: the stiffness at each jaw, the objects it holds, and the force on them.',
    fix: "Change the guide's stiffness or the jaws' gap to grip what is asked.",
  },
  'gripper.holds': {
    levels: ['pass'],
    meaning: 'The springs hold the grip with the servo off.',
    fix: 'Nothing to do.',
  },
  'gripper.mass': {
    levels: ['pass'],
    meaning: "The gripper's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'gripper.servo': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The servo's push against the springs.",
    fix: 'A stronger servo, or softer springs.',
  },
  'gripper.stop': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The gripper's opening stop against the horn's stroke.",
    fix: 'Move the stop to the stroke.',
  },
  'joint.clearance': {
    levels: ['pass', 'warn'],
    meaning: "A printed pin joint: the clearance round the pin against the printer's fit.",
    fix: "Give the printer's fit round the pin, or more.",
  },
  'joint.gap': {
    levels: ['pass', 'warn'],
    meaning: 'A printed pin joint: the gap under the ring and the cap, against a support gap.',
    fix: 'Keep it near the support gap, so it breaks free with a twist.',
  },
  'joint.play': {
    levels: ['pass'],
    meaning: 'How far the ring can rock on the pin.',
    fix: 'Nothing to do: a figure to read.',
  },
  'kirigami.count': {
    levels: ['refused'],
    meaning: 'A count of squares is not a whole number of 2 or more.',
    fix: 'Give 2 or more.',
  },
  'kirigami.direction': {
    levels: ['pass'],
    meaning: "The squares lie in the bed's plane: every neck bends within its layers.",
    fix: 'Nothing to do.',
  },
  'kirigami.force': {
    levels: ['refused'],
    meaning: 'A pull is not a force of 0 N or more.',
    fix: 'Give the pull in N.',
  },
  'kirigami.input': {
    levels: ['refused'],
    meaning: 'A kirigami sheet or neck is not given as the function takes it.',
    fix: 'Give it as the message says.',
  },
  'kirigami.layers': {
    levels: ['warn'],
    meaning:
      "The sheet thickness is not a whole number of the printer's layers, so it prints a little off what is drawn.",
    fix: 'Make it a whole number of layers.',
  },
  'kirigami.material': {
    levels: ['refused'],
    meaning: "The kirigami sheet's material is missing, or has no modulus E above 0 MPa (or no strain limit).",
    fix: "Give the material's rule set (pla, petg, ...), with its modulus and strain limit.",
  },
  'kirigami.neck': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The necks' width against the printer's lines.",
    fix: 'Make the necks two lines or more.',
  },
  'kirigami.pitch': {
    levels: ['refused'],
    meaning: 'The pitch leaves no room for the slot and the neck.',
    fix: 'Give a larger pitch, over the one the message names.',
  },
  'kirigami.printer': {
    levels: ['refused'],
    meaning: "The printer's figures given for the kirigami sheet are missing or wrong.",
    fix: "Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them.",
  },
  'kirigami.radius': {
    levels: ['refused'],
    meaning: "A round end's radius is outside the range the model holds.",
    fix: 'Give a radius in the range the message names.',
  },
  'kirigami.size': {
    levels: ['refused'],
    meaning: "A size is out of range, such as the grid's cell.",
    fix: 'Give the size the message asks.',
  },
  'kirigami.slot': {
    levels: ['pass', 'fail'],
    meaning: "The slots' width against two lines: under it, the squares print joined.",
    fix: 'Widen the slots.',
  },
  'kirigami.strain': {
    levels: ['pass', 'fail'],
    meaning: "The necks' strain at the stretch asked.",
    fix: 'Wider necks with rounder ends, or less stretch.',
  },
  'kirigami.stretch': {
    levels: ['refused'],
    meaning: 'A stretch is outside what the squares can open to.',
    fix: 'Give a stretch in the range the message names.',
  },
  'kresling.height': {
    levels: ['refused'],
    meaning: 'A Kresling height is not above 0 mm.',
    fix: 'Give the height in mm.',
  },
  'kresling.input': {
    levels: ['refused'],
    meaning: 'A Kresling cell is not given as { sides, radius, height, twist }.',
    fix: 'Give it as the message says.',
  },
  'kresling.mass': {
    levels: ['pass'],
    meaning: "The Kresling cell's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'kresling.material': {
    levels: ['refused'],
    meaning: "The Kresling cell's material is missing, or has no modulus E above 0 MPa (or no strain limit).",
    fix: "Give the material's rule set (pla, petg, ...), with its modulus and strain limit.",
  },
  'kresling.overhang': {
    levels: ['pass', 'fail'],
    meaning: "Printed standing, the cell's steepest underside against the printer's overhang.",
    fix: 'Less twist or a lower height.',
  },
  'kresling.panel': {
    levels: ['refused'],
    meaning: 'The panels, set back from their creases, leave next to nothing.',
    fix: 'Larger panels, or a thinner web.',
  },
  'kresling.sides': {
    levels: ['refused'],
    meaning: 'sides is not a whole number from 3 to 12.',
    fix: 'Give 3 to 12 sides.',
  },
  'kresling.states': {
    levels: ['pass', 'fail'],
    meaning: 'Whether the cell has a second state with its top above its floor.',
    fix: 'A taller first state or more twist.',
  },
  'kresling.stretch': {
    levels: ['pass', 'fail'],
    meaning: 'How far the panels stretch between the states, against the limit.',
    fix: 'A stiffer-to-softer design: less twist, or a more flexible material.',
  },
  'kresling.twist': {
    levels: ['refused'],
    meaning: 'The twist is outside the range for the sides given.',
    fix: 'Give a twist in the range the message names.',
  },
  'kresling.web': {
    levels: ['refused'],
    meaning: "The panels' thickness or the creases' web is missing.",
    fix: 'Give panel: { thickness } and hinge: { flex }.',
  },
  'lamina.across': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "Pushed across the plane (a hand's pull 15° off it), how far each body moves out of it.",
    fix: 'Hold it across the plane with a guide or a cap, or stiffen what holds it.',
  },
  'lamina.attached': {
    levels: ['fail'],
    meaning: 'Each flexure runs into its bodies, not just along an edge (an edge join prints as two pieces).',
    fix: "Run the flexure's ends into its bodies.",
  },
  'lamina.beams': {
    levels: ['pass', 'fail'],
    meaning: "Each flexure's strain all the way through, bending as far as it bends (large-deflection beams).",
    fix: 'Thinner or longer flexures, or less travel.',
  },
  'lamina.bite': {
    levels: ['pass', 'fail'],
    meaning:
      "Which way the held load pushes the catch: from the physics' contact forces, normal only, against how each contact point moves as the catch lets go. Under `check.bite` (5°) into the catch, it holds by friction or its own spring alone, and a printed catch slips.",
    fix: "Lean the catch's face further into it.",
  },
  'lamina.body': {
    levels: ['pass', 'info', 'warn', 'fail', 'refused'],
    meaning:
      "Each body's strength, though the physics moves it as a rigid piece: its peak strain under what pushes on it, against the limit, and how far it bends against its spring's travel.",
    fix: 'Thicken the body where it bends, or tie its free arm back.',
  },
  'lamina.bridge': {
    levels: ['pass', 'warn', 'fail', 'refused'],
    meaning:
      'A bridge drawn over a body, in 3D: it has something to cross, and spans no more than the printer bridges.',
    fix: 'Shorten the span, or give the bridge a body it belongs to (the ground or a body).',
  },
  'lamina.carried': {
    levels: ['pass', 'fail'],
    meaning:
      'A loose part (a disc) is held over and under, its middle over a bridge and a floor, loaded and all through the shot while it is in the frame.',
    fix: 'Add bridges or a floor where it is not held.',
  },
  'lamina.coils': {
    levels: ['warn'],
    meaning:
      "A spiral spring's coils close up as it winds: a warning with their gap at rest, since the stop sweeps the bodies and not the coils.",
    fix: 'Stop it before they touch, and check a wide turn with the beam solver.',
  },
  'lamina.collide': {
    levels: ['pass', 'fail'],
    meaning:
      'Nothing runs into anything in any state or on the way; a step into a state a catch holds may settle on the catch.',
    fix: 'Move the parts apart, or change the states.',
  },
  'lamina.energy': {
    levels: ['info'],
    meaning: 'What each state stores, and the forces.',
    fix: 'Nothing to do: figures to read.',
  },
  'lamina.fire': {
    levels: ['info', 'warn', 'fail'],
    meaning:
      "Let go and stepped through time: each body's top speed, and the disc's exit speed and energy against a limit. A disc given less than `fire.least` (default a quarter) of what the springs stored fails. Each shot says where all of what was stored is as the disc leaves (the disc, its spin as well as its flight, the other parts, the springs, the parts still pressed into what they hit, the flexures' own motion, the simulation's damping, and the rest, lost in its steps and contacts; a rest below nothing is said as energy the simulation's steps gained, which no design does) and how much mass the simulation added to keep its steps stable; more than a tenth warns, since the speeds then read low.",
    fix: 'Stiffer springs, a lighter disc, or less lost to the other parts.',
  },
  'lamina.flood': {
    levels: ['info'],
    meaning: 'The frame is flooded: solid all but the room the moving parts sweep, loose bits left out.',
    fix: 'Nothing to do: a note of what was flooded.',
  },
  'lamina.follow': {
    levels: ['fail'],
    meaning: 'A follower would have to give past its limit.',
    fix: "Change the driver's path or the follower's limit.",
  },
  'lamina.follows': {
    levels: ['refused'],
    meaning: 'A follows entry names a joint that is not there.',
    fix: 'Name a joint of the mechanism.',
  },
  'lamina.force': {
    levels: ['info', 'fail'],
    meaning:
      "The force a hand needs along each driven step, from the physics: a force curve. The travel is the joint's own, as the state sets it (mm along a slide, mm of a leaf's tip, degrees for a turn), with how far the hand moved along its straight line beside it. Over a hand's 50 N, it jams.",
    fix: 'Softer springs or a longer lever, so the force stays under 50 N.',
  },
  'lamina.frame': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "How the frame itself bends under what loads it (its springs' roots, what pushes on it), where it is held.",
    fix: 'Say where the frame is held, over an area or a long strip, near what loads it; or turn it off with check.frame: false.',
  },
  'lamina.free': {
    levels: ['pass', 'fail'],
    meaning:
      "At rest, everything clears what it is not joined to by the printer's gap, and each flexure touches only its two bodies, in one place each: else it prints fused.",
    fix: "Move the parts apart by the printer's gap where the finding says.",
  },
  'lamina.guide': {
    levels: ['pass', 'fail'],
    meaning:
      'A guide (a ridge in a groove, flanks at 45°) that holds a body across the plane: it names a body that passes through it.',
    fix: 'Name a body that runs in the guide, and place it where the body passes.',
  },
  'lamina.held': {
    levels: ['pass', 'fail'],
    meaning:
      'Let go of in a state a catch holds, the body stays, and the force the catch takes (the physics, with physics.friction or frictionless, so cautious).',
    fix: 'A deeper or steeper catch, or a stronger spring behind it.',
  },
  'lamina.hold': {
    levels: ['refused'],
    meaning: 'A holds entry names a joint or a part that is not there.',
    fix: 'Name a joint and a part of the mechanism.',
  },
  'lamina.holds': {
    levels: ['pass', 'info', 'fail'],
    meaning:
      'A catch holds: the joint pushing back towards rest jams on it. It says the least friction it holds at, and how far the catch must move to let go. A catch that bites presses into what it holds as it is moved: what it holds is cammed back out of it first.',
    fix: 'A steeper catch face, or more overlap.',
  },
  'lamina.holes': {
    levels: ['pass', 'fail'],
    meaning:
      "Each fastener hole through a flooded frame is all frame: inside the outline, clear of the moving parts' room.",
    fix: 'Move the hole into solid frame.',
  },
  'lamina.home': {
    levels: ['pass', 'fail'],
    meaning: 'At the end of the sequence, everything is back where it started.',
    fix: 'Give the sequence the steps that bring each body home, or a spring that does.',
  },
  'lamina.input': {
    levels: ['refused'],
    meaning:
      'The mechanism is not given as { ground, bodies, joints, height, gap, material }, or a joint has no kind or shape.',
    fix: 'Give it as the message says.',
  },
  'lamina.jam': {
    levels: ['fail'],
    meaning: 'A driver jams on a follower: it meets a face too steep to push aside.',
    fix: 'A gentler face, or less friction.',
  },
  'lamina.joint': {
    levels: ['refused'],
    meaning: 'A joint is given wrong: a kind it does not know, a body that is not there.',
    fix: 'Give the joint as the message says.',
  },
  'lamina.limit': {
    levels: ['info'],
    meaning: 'The strain limit is for a flexure bent and held: fatigue and creep are not modelled.',
    fix: 'For many cycles or a steady load, keep the strain well under the limit.',
  },
  'lamina.manifold': {
    levels: ['refused'],
    meaning: 'Lamina mechanisms need manifold-3d, version 4: its 2D geometry is what the checks trust.',
    fix: 'npm install manifold-3d@4 in the workspace.',
  },
  'lamina.model': {
    levels: ['info'],
    meaning:
      'A flexure whose strain is not from its own model: one that turns on a pin (its strain from the physics), or one of your own (not checked).',
    fix: 'Nothing to do; give a kind the kit has to have it checked.',
  },
  'lamina.module': {
    levels: ['refused'],
    meaning: 'A module to place is not given as { ground, bodies, joints, ports }.',
    fix: 'Give the module as the message says.',
  },
  'lamina.peak': {
    levels: ['pass', 'info', 'fail'],
    meaning:
      "Each flexure's real peak strain, by finite elements: the flexure and a band of each body it meets, laid on a grid of squares, held beyond the band at its root and pushed at its tip to the travel it reaches. A peak at a square inside corner fails: the strain there has no bound, and it is where a print yields. A spiral spring's hub, or a body turning about its own middle, is not a push along a line: it says so (info), and its strain is the model's.",
    fix: 'Round the inside corner, or thin the flexure.',
  },
  'lamina.physics': {
    levels: ['info'],
    meaning:
      'Flexures with no centreline to solve as beams (a notch, a cartwheel, a shape of your own): how they behave comes from the kinematic model only.',
    fix: 'Nothing to do: a note of what the physics skipped.',
  },
  'lamina.pin': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "A pin printed in place: a post with no floor joining it to its body fails; the clearance round it against the printer's fit; how tall the carried body turns on it.",
    fix: "Give the pin an under (its floor), and the printer's fit round it.",
  },
  'lamina.printer': {
    levels: ['refused'],
    meaning: "The printer's figures given for the lamina are missing or wrong.",
    fix: "Give the printer's rule set (its line, layer, fit and gap).",
  },
  'lamina.release': {
    levels: ['info'],
    meaning:
      'Where a body is let go of on the way (a latch letting go), and how far the hand had moved, with what force.',
    fix: 'Nothing to do: figures to read.',
  },
  'lamina.requires': {
    levels: ['pass', 'fail'],
    meaning: "A driven step's force curve does what you asked: its peak, its click (the fall after the peak), its end.",
    fix: 'Change the springs or the catch until the curve meets what you asked.',
  },
  'lamina.rigid': {
    levels: ['warn'],
    meaning: 'A rigid part has an arm narrower than check.rigid (3 mm) tied on at one end only: it bends under load.',
    fix: 'Fill it in, or tie its other end back.',
  },
  'lamina.room': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      'In every frame, planned and as the physics moved it, the shot included, nothing that moves runs into the frame deeper than half the gap (a flexure where it is anchored aside). With the physics off, each flexure is checked in the planned frames, bent as the kinematic model draws it: what it runs into there is a warning, and a clear run is information, since that bend is an estimate.',
    fix: 'Cut more room in the frame where the finding says.',
  },
  'lamina.seat': {
    levels: ['pass', 'info', 'fail'],
    meaning:
      "Each curve's end flare and run on lie inside its body (a seat added where they would not); one hanging out of a frame drawn as it is fails.",
    fix: 'Fill the body out there, or move the end in.',
  },
  'lamina.sequence': {
    levels: ['pass', 'fail'],
    meaning: 'Nothing runs into anything in any state or on the way through the sequence.',
    fix: 'Move the parts apart, or change the states.',
  },
  'lamina.shape': {
    levels: ['refused'],
    meaning:
      'A shape is not a 2D shape, a prism standing on the bed, or a loop of [x, y], or a corner of it is not a finite number.',
    fix: 'Give the shape as the message says.',
  },
  'lamina.solver': {
    levels: ['warn', 'fail'],
    meaning:
      "A step of the physics the beam solver did not settle, even taken again in smaller steps, warns: the force and shapes there are its best try. Where a hold (`lamina.held`), a flexure's most strain (`lamina.beams`) or the start of the shot (`lamina.fire`) rests on such a step, it fails.",
    fix: 'Smaller steps, or a stiffer design that settles.',
  },
  'lamina.state': {
    levels: ['refused'],
    meaning: 'A state gives a joint something that is not a number, or names a joint that is not there.',
    fix: 'Give each joint in a state as mm or degrees.',
  },
  'lamina.stop': {
    levels: ['pass', 'fail'],
    meaning:
      'Something hard stops each flexure before its strain limit, scaled by its finite-element peak (swept from rest, so a stop that is jumped over does not count).',
    fix: 'Add a stop before the limit.',
  },
  'lamina.strain': {
    levels: ['pass', 'fail'],
    meaning: "Each flexure's strain at the most it is moved, against the limit, by beam theory.",
    fix: 'Thinner or longer flexures, or less travel.',
  },
  'lamina.trip': {
    levels: ['info'],
    meaning:
      'Pulling the trigger lets the catch go: how far and how hard the finger pulled, against the force the catch held.',
    fix: 'Nothing to do: figures to read.',
  },
  'lattice.angle': {
    levels: ['refused'],
    meaning: "The slanted walls' angle is outside 5 to 85 degrees (or -5 to -85 re-entrant).",
    fix: 'Give an angle in range.',
  },
  'lattice.buckle': {
    levels: ['pass', 'warn'],
    meaning: "Where the lattice's walls buckle, against the travel asked.",
    fix: 'Thicker walls, or less travel.',
  },
  'lattice.count': {
    levels: ['refused'],
    meaning: 'A count of cells is too small.',
    fix: 'Give the count the message asks.',
  },
  'lattice.cross': {
    levels: ['refused'],
    meaning: "A re-entrant cell's upright walls are too short, so its points cross.",
    fix: 'Lengthen the upright walls.',
  },
  'lattice.direction': {
    levels: ['pass'],
    meaning: "The cells lie in the bed's plane: every wall bends within its layers.",
    fix: 'Nothing to do.',
  },
  'lattice.ends': {
    levels: ['refused'],
    meaning: "ends is not 'bonded' or 'sliding'.",
    fix: "Give ends as 'bonded' or 'sliding'.",
  },
  'lattice.fillet': {
    levels: ['refused'],
    meaning: 'fillet is below 0 mm.',
    fix: 'Give a fillet of 0 mm or more.',
  },
  'lattice.gap': {
    levels: ['pass', 'fail'],
    meaning: 'The narrowest opening in a cell against two lines: under it, its walls print joined.',
    fix: 'Larger cells or thinner walls.',
  },
  'lattice.input': {
    levels: ['refused'],
    meaning: 'A cell is not given as { slant, upright, angle, thickness, depth }.',
    fix: 'Give it as the message says.',
  },
  'lattice.layers': {
    levels: ['warn'],
    meaning: "The block depth is not a whole number of the printer's layers, so it prints a little off what is drawn.",
    fix: 'Make it a whole number of layers.',
  },
  'lattice.lines': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The walls' thickness against the printer's lines.",
    fix: 'Make the walls a whole number of lines, two or more.',
  },
  'lattice.material': {
    levels: ['refused'],
    meaning: "The lattice's material is missing, or has no modulus E above 0 MPa (or no strain limit).",
    fix: "Give the material's rule set (pla, petg, ...), with its modulus and strain limit.",
  },
  'lattice.printer': {
    levels: ['refused'],
    meaning: "The printer's figures given for the lattice are missing or wrong.",
    fix: "Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them.",
  },
  'lattice.slender': {
    levels: ['pass', 'warn'],
    meaning: 'Walls thick for their length, past where the thin-wall sums hold.',
    fix: 'Thinner or longer walls, or check by finite elements.',
  },
  'lattice.strain': {
    levels: ['pass', 'fail'],
    meaning: "The walls' strain at the travel asked, against the limit.",
    fix: 'Thinner or longer walls, or less travel.',
  },
  'lattice.thick': {
    levels: ['refused'],
    meaning: 'The walls fill the cell.',
    fix: 'Thinner walls, or a larger cell.',
  },
  'let.bridge': {
    levels: ['refused'],
    meaning: 'A LET joint has no torsion bar left between its bridges.',
    fix: 'A wider joint, or narrower bridges.',
  },
  'let.count': {
    levels: ['refused'],
    meaning: 'A count of joints is not a whole number of 1 or more.',
    fix: 'Give 1 or more.',
  },
  'let.input': {
    levels: ['refused'],
    meaning: 'A LET array is not given as { width, thickness, bar, slot, bridge, ... }.',
    fix: 'Give it as the message says.',
  },
  'let.size': {
    levels: ['refused'],
    meaning: 'A size is missing or not above 0.',
    fix: 'Give the size in mm.',
  },
  'lever.ratio': {
    levels: ['pass'],
    meaning: "A lever amplifier's ratio, by the rigid lever and by the solver.",
    fix: 'Nothing to do: figures to read.',
  },
  'lever.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the lever's ratio is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'lever.stiffness': {
    levels: ['pass'],
    meaning: "The input's stiffness, by the pivot and by the solver.",
    fix: 'Nothing to do: figures to read.',
  },
  'linkage.buckle': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "The coupler's force through each flexure against the force it buckles at.",
    fix: 'Shorter or thicker flexures, or less torque.',
  },
  'linkage.clear': {
    levels: ['pass', 'fail'],
    meaning: 'Swung through its travel, the least air between the parts.',
    fix: 'Move the parts apart where they meet.',
  },
  'linkage.force': {
    levels: ['pass', 'fail'],
    meaning: 'The force the slider pushes with at the torque given.',
    fix: 'More torque, or a better transmission angle.',
  },
  'linkage.kind': {
    levels: ['pass'],
    meaning: "The linkage's kind and its link lengths.",
    fix: 'Nothing to do.',
  },
  'linkage.mass': {
    levels: ['pass'],
    meaning: "The linkage's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'linkage.stroke': {
    levels: ['pass'],
    meaning: "The slider's stroke over the crank's swing.",
    fix: 'Nothing to do: figures to read.',
  },
  'linkage.torque': {
    levels: ['pass'],
    meaning: 'The torque the flexures ask at the crank.',
    fix: 'Nothing to do: a figure to read.',
  },
  'linkage.transmission': {
    levels: ['pass', 'warn'],
    meaning: 'The transmission angle over the swing, against 40° to 140°.',
    fix: 'Change the link lengths to keep it in range.',
  },
  mechanism: {
    levels: ['pass', 'fail'],
    meaning: "A mechanism's flexures together: the most strained, against its limit.",
    fix: 'Ease the flexure named: thinner, longer, or less travel.',
  },
  'miura.angle': {
    levels: ['refused'],
    meaning: "The facets' angle is not between 0 and 90 degrees.",
    fix: 'Give an angle between 0 and 90.',
  },
  'miura.count': {
    levels: ['refused'],
    meaning: 'A count of facets is not a whole number of 1 or more.',
    fix: 'Give 1 or more.',
  },
  'miura.fold': {
    levels: ['refused'],
    meaning: 'The fold is outside 0 to under 90 degrees.',
    fix: 'Give a fold in range.',
  },
  'miura.web': {
    levels: ['refused'],
    meaning: 'The web is not thinner than the panels.',
    fix: 'Give a thinner web.',
  },
  'pivot.mass': {
    levels: ['pass'],
    meaning: "The pivot's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'pivot.stiffness': {
    levels: ['info'],
    meaning: "The pivot's stiffness at its output.",
    fix: 'Nothing to do: a figure to read.',
  },
  'shapes.input': {
    levels: ['refused'],
    meaning:
      'seal() was given something that is not a JSCAD solid, or a distance to join corners within that is not above 0.',
    fix: 'Give it a JSCAD solid (a geom3), and the distance in mm.',
  },
  'stage.mass': {
    levels: ['pass'],
    meaning: "The stage's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'stage.stiffness': {
    levels: ['info'],
    meaning: "The stage's stiffness along x, y and in turn.",
    fix: 'Nothing to do: figures to read.',
  },
  'stage.travel': {
    levels: ['info'],
    meaning: 'How far the stage travels and turns at the strain limit.',
    fix: 'Nothing to do: figures to read.',
  },
  'switch.frame': {
    levels: ['warn'],
    meaning:
      "The switch's frame gives over a quarter of the squeeze: it depends on the frame's stiffness as much as the strip's.",
    fix: 'A stiffer frame.',
  },
  'switch.mass': {
    levels: ['pass'],
    meaning: "The switch's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'switch.rise': {
    levels: ['pass'],
    meaning: 'Fitted, how far the strip is squeezed, and the load on each pocket.',
    fix: 'Nothing to do: figures to read.',
  },
  'switch.snap': {
    levels: ['pass', 'fail'],
    meaning: "The switch's snap: the most force at the pad, and that it snaps over and rests.",
    fix: 'Change the squeeze or the strip until it snaps, as the finding says.',
  },
  'switch.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the switch's force curve is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'tensural.clear': {
    levels: ['pass', 'fail'],
    meaning: 'Over the swing, the least air between the parts, against the gap.',
    fix: 'Move the parts apart where they meet.',
  },
  'tensural.mass': {
    levels: ['pass'],
    meaning: "The tensural click's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'tensural.snap': {
    levels: ['pass', 'fail'],
    meaning: "The click's snap: the most force, and that it snaps on by itself.",
    fix: 'Change the chain or the anchors until it snaps.',
  },
  'tensural.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the click's force curve is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'tensural.tension': {
    levels: ['info', 'fail'],
    meaning: 'Through the middle, how far the chain is stretched, and its strain.',
    fix: 'Longer thin segments, or less stretch.',
  },
  'tristable.mass': {
    levels: ['pass'],
    meaning: "The tristable's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'tristable.order': {
    levels: ['warn'],
    meaning: 'The two pairs switch at nearly the same push: a finger may take it straight through the middle state.',
    fix: "Make the pairs' forces differ more.",
  },
  'tristable.rests': {
    levels: ['pass', 'fail'],
    meaning: 'How many places the tristable rests in, and the pushes that move it between them.',
    fix: 'Change the pairs until it rests in three places.',
  },
  'tristable.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the tristable's force curve is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
  'waterbomb.fold': {
    levels: ['refused'],
    meaning: 'The fold is outside the range the waterbomb folds through.',
    fix: 'Give a fold in the range the message names.',
  },
  'waterbomb.input': {
    levels: ['refused'],
    meaning: 'A waterbomb is not given as { sides, radius, thickness, hinge }.',
    fix: 'Give it as the message says.',
  },
  'waterbomb.mass': {
    levels: ['pass'],
    meaning: "The waterbomb's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'waterbomb.panel': {
    levels: ['refused'],
    meaning: 'The panels, set back from their creases, leave next to nothing.',
    fix: 'Larger panels, or a thinner web.',
  },
  'waterbomb.pinch': {
    levels: ['pass', 'fail'],
    meaning: 'Where the panels either side of a side crease meet, against the fold asked.',
    fix: 'Fold it less.',
  },
  'waterbomb.sides': {
    levels: ['refused'],
    meaning: 'sides is not a whole number from 3 to 8.',
    fix: 'Give 3 to 8 sides.',
  },
  'waterbomb.web': {
    levels: ['refused'],
    meaning: 'The creases have no hinge.',
    fix: 'Give hinge: { flex, thickness }.',
  },
  'young.class': {
    levels: ['info'],
    meaning: "The click's class (US 6215081) and its four-bar.",
    fix: 'Nothing to do: a note.',
  },
  'young.clear': {
    levels: ['pass', 'fail'],
    meaning: 'Over the swing, the least air between the parts, against the gap.',
    fix: 'Move the parts apart where they meet.',
  },
  'young.mass': {
    levels: ['pass'],
    meaning: "The Young click's printed mass.",
    fix: 'Nothing to do: a figure to read.',
  },
  'young.pins': {
    levels: ['info'],
    meaning: "The click's pins and their holes.",
    fix: 'Nothing to do: the parts to fit.',
  },
  'young.snap': {
    levels: ['pass', 'fail'],
    meaning: "The click's snap: the most torque, and that it turns on by itself.",
    fix: 'Change the springs or the four-bar until it snaps.',
  },
  'young.solver': {
    levels: ['warn'],
    meaning: "The beam solver did not settle at every step, so the click's torque curve is a guide only.",
    fix: 'Check it with a finer step, or on a test print.',
  },
};
