// The codes @rulecad/robots's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/robots/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/robots' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'chain.anchor': {
    levels: ['refused'],
    meaning:
      "A closed loop's anchor (a or b, or a point of it) is not a rigid transform of 12 numbers, or not [x, y, z].",
    fix: 'Give a and b as three rows of four numbers, and points as [x, y, z].',
  },
  'chain.axis': {
    levels: ['refused'],
    meaning: "A joint's axis is not a direction [x, y, z], or has no length.",
    fix: 'Give the axis as a direction such as [0, 0, 1].',
  },
  'chain.base': {
    levels: ['refused'],
    meaning: "The chain's base is not a point [x, y, z] or a rigid transform of 12 numbers.",
    fix: 'Give base as [x, y, z], or three rows of four numbers.',
  },
  'chain.empty': {
    levels: ['refused'],
    meaning: 'The chain has no links or joints to work with.',
    fix: 'Give links: [150, 120], or joints: [{ name, type, origin, axis, limits }, ...].',
  },
  'chain.follow': {
    levels: ['refused'],
    meaning:
      "A joint's follow is wrong: it names a joint that is not in the chain, joints follow each other round, or it is not { joint, ratio?, offset? }.",
    fix: 'Make each following joint follow a driven joint of the chain, with no loop.',
  },
  'chain.input': {
    levels: ['refused', 'fail'],
    meaning:
      'The chain is not given as the function takes it: links or joints (not both), and a tool. As a finding, the refusal that made the chain fail.',
    fix: 'Give { joints: [...], tool } or { links: [...] }.',
  },
  'chain.joint': {
    levels: ['refused'],
    meaning: 'A joint is not an object.',
    fix: 'Give each joint as { name, type, origin, axis, limits }.',
  },
  'chain.limits': {
    levels: ['refused'],
    meaning:
      "A joint's limits are missing (a prismatic joint needs them), not [lo, hi], or the wrong way round, or those of a joint that follows another allow none of the poses its leader can take.",
    fix: 'Give limits as [lo, hi], lo below hi (degrees for a turn, mm for a slide). For a following joint, give limits that meet what its leader turns it through.',
  },
  'chain.link': {
    levels: ['refused'],
    meaning: 'A link has no length in mm, or a negative one.',
    fix: 'Give each link a length in mm, 0 or more (above 0 for a planar two-link arm).',
  },
  'chain.locked': {
    levels: ['warn'],
    meaning: 'A joint cannot move: its limits are equal.',
    fix: 'Give the joint a range, or make it a fixed joint.',
  },
  'chain.motion': {
    levels: ['refused'],
    meaning:
      "A chain made from an assembly's motion: the motion is missing, names no such item, or its joints go round in a loop.",
    fix: "Give the assembly's motion, { items, joints }, and the name of an item that is in it.",
  },
  'chain.name': {
    levels: ['refused'],
    meaning: 'A joint has no name, or two joints share one.',
    fix: 'Give each joint a name of its own.',
  },
  'chain.ok': {
    levels: ['pass'],
    meaning: 'The chain is well made: how many joints, and how many are driven.',
    fix: 'Nothing to do.',
  },
  'chain.origin': {
    levels: ['refused'],
    meaning: "A joint's origin is not a point [x, y, z] in the parent link's frame.",
    fix: 'Give the origin as [x, y, z] in mm.',
  },
  'chain.ratio': {
    levels: ['refused'],
    meaning: "A joint's ratio (the drive's motor turns per joint turn) is zero or not a number.",
    fix: 'Give a ratio that is not zero.',
  },
  'chain.tool': {
    levels: ['refused'],
    meaning: "The tool is not a point [x, y, z] in the last link's frame.",
    fix: 'Give the tool as [x, y, z] in mm.',
  },
  'chain.type': {
    levels: ['refused'],
    meaning: "A joint's type is not one a chain takes.",
    fix: 'Give revolute or prismatic (and fixed, from an assembly).',
  },
  'gait.clearance': {
    levels: ['pass', 'fail'],
    meaning: 'The lowest point of a swinging leg in the middle of its swing: below the ground, the leg drags.',
    fix: 'A higher body, a shorter upper leg, a bigger lift, or a knee bent the other way.',
  },
  'gait.duty': {
    levels: ['refused'],
    meaning: "The gait's duty (the share of a cycle each foot is down) is not above 0 and at most 1.",
    fix: 'Give a duty such as 0.75.',
  },
  'gait.friction': {
    levels: ['refused'],
    meaning: 'friction was given, and nothing here checks whether a foot slips, so it is no option.',
    fix: 'Leave friction out.',
  },
  'gait.height': {
    levels: ['refused'],
    meaning: "The gait's body height is not above 0.",
    fix: 'Give the height of the hips above the ground, in mm.',
  },
  'gait.input': {
    levels: ['refused'],
    meaning: 'The gait is not given as the function takes it.',
    fix: 'Give { legs, pattern, stride, lift, height, period, mass }.',
  },
  'gait.legs': {
    levels: ['refused'],
    meaning: 'legs is not a list of leg()s.',
    fix: 'Make each leg with leg() and give them as a list.',
  },
  'gait.lift': {
    levels: ['refused'],
    meaning: "The gait's lift is not above 0.",
    fix: 'Give how high a foot lifts as it swings, in mm.',
  },
  'gait.mass': {
    levels: ['refused'],
    meaning: "The gait's body mass is not above 0.",
    fix: 'Give the mass of the body in kg.',
  },
  'gait.pattern': {
    levels: ['refused'],
    meaning:
      'The gait pattern is not one the kit has, or a pattern of your own with a phase for a different number of legs.',
    fix: 'Name one of the patterns the message lists, or give { duty, phase } with one phase a leg.',
  },
  'gait.period': {
    levels: ['pass', 'warn', 'refused'],
    meaning:
      "The period of a gait's cycle: refused when it is not above 0; as a finding, the time a cycle takes on the motors against it (too slow when the motors cannot keep up).",
    fix: 'Give a period above 0; where it warns, a longer period or faster motors.',
  },
  'gait.phase': {
    levels: ['refused'],
    meaning: "A leg's phase is not a share of the cycle from 0 up to but not including 1.",
    fix: 'Give each phase from 0 to under 1.',
  },
  'gait.reach': {
    levels: ['fail'],
    meaning: 'A leg cannot reach its foot at some time of the cycle.',
    fix: 'A shorter stride or a lower body.',
  },
  'gait.stable': {
    levels: ['pass', 'info', 'fail'],
    meaning:
      'Whether the body stands through the cycle: its centre of mass over the feet on the ground, and two feet or more down together.',
    fix: 'Move the centre of mass over the feet, set them wider, or give each foot longer on the ground (a higher duty).',
  },
  'gait.steps': {
    levels: ['refused'],
    meaning: 'steps is not a whole number of frames, 1 or more.',
    fix: 'Give a whole number of frames.',
  },
  'gait.stride': {
    levels: ['refused'],
    meaning: "The gait's stride is not above 0.",
    fix: 'Give the length of a step in mm.',
  },
  'gait.torque': {
    levels: ['info'],
    meaning: 'The worst joint torque through the cycle, at the body mass given.',
    fix: 'Nothing to do: size the motors and their drives from it.',
  },
  'gaitBlocks.approach': {
    levels: ['refused'],
    meaning: "approach is not a share of the axes' fastest, above 0 and at most 1.",
    fix: 'Give approach such as 0.5.',
  },
  'gaitBlocks.axes': {
    levels: ['refused'],
    meaning: "The axes are not one for each joint of the sequence, or an axis's figure is not above 0.",
    fix: 'Give axes as a list of { name, stepsPerUnit, maxRate }, one for each joint.',
  },
  'gaitBlocks.cycles': {
    levels: ['refused'],
    meaning: 'cycles is not a whole number of 1 or more.',
    fix: 'Give a whole number of cycles.',
  },
  'gaitBlocks.from': {
    levels: ['refused'],
    meaning: 'from is not a pose with one value for each joint.',
    fix: 'Give from as one value for each joint the sequence names.',
  },
  'gaitBlocks.period': {
    levels: ['refused'],
    meaning: 'period is not the seconds of one cycle, above 0.',
    fix: 'Give the period in seconds.',
  },
  'gaitBlocks.sequence': {
    levels: ['refused'],
    meaning: 'The sequence is not { period, names, q }, or has fewer than two frames.',
    fix: 'Give the sequence a gait gives.',
  },
  'ik.elbow': {
    levels: ['refused'],
    meaning: "elbow is not 'left' or 'right', or was given for a chain or a solver it does not belong to.",
    fix: "Give 'left' or 'right' for a planar two-link arm; for the numeric solver, a start near the branch you want.",
  },
  'ik.iterations': {
    levels: ['refused'],
    meaning: 'maxIterations is not 1 or more.',
    fix: 'Give maxIterations of 1 or more.',
  },
  'ik.method': {
    levels: ['refused'],
    meaning: "method is not 'auto' or 'numeric'.",
    fix: "Give method 'auto' or 'numeric'.",
  },
  'ik.target': {
    levels: ['refused'],
    meaning: 'The target is not [x, y] or [x, y, z] in mm, or is [x, y] for a chain that is not planar.',
    fix: 'Give [x, y, z], or [x, y] for a chain that works in the XY plane.',
  },
  'ik.tolerance': {
    levels: ['refused'],
    meaning: 'tolerance is not a distance in mm above 0.',
    fix: 'Give tolerance in mm, above 0.',
  },
  'leg.at': {
    levels: ['refused'],
    meaning: "A leg's at (its hip in the body's frame) is not [x, y, z].",
    fix: 'Give at as [x, y, z] in mm.',
  },
  'leg.force': {
    levels: ['refused'],
    meaning: 'The force on a leg is not three numbers in N.',
    fix: 'Give the force as [x, y, z] in N.',
  },
  'leg.name': {
    levels: ['refused'],
    meaning: 'A leg has no name.',
    fix: 'Give each leg a name.',
  },
  'leg.size': {
    levels: ['refused'],
    meaning: "A leg's length is not above 0 mm.",
    fix: 'Give each length in mm, above 0.',
  },
  limits: {
    levels: ['fail'],
    meaning:
      'Inverse kinematics: the target needs a joint past its limits (or a following joint past its own), so the nearest allowed pose misses by the distance given.',
    fix: 'Move the target into the range the limits allow, or widen the limits.',
  },
  'order.start': {
    levels: ['refused'],
    meaning: 'orderStrokes: start is not [x, y].',
    fix: 'Give start as [x, y] in mm.',
  },
  reach: {
    levels: ['fail'],
    meaning: 'Inverse kinematics: the target is out of reach, by the distance given.',
    fix: 'Move the target nearer, or lengthen the links.',
  },
  'reach.input': {
    levels: ['refused'],
    meaning: 'reach was not given one of sheet, region or volume, with a step.',
    fix: 'Give { sheet | region | volume, step }.',
  },
  'reach.miss': {
    levels: ['fail'],
    meaning: 'Samples of the sheet, region or volume are out of reach: how many, and the worst miss.',
    fix: 'Move the work nearer the base, shrink it, or lengthen the links.',
  },
  'reach.ok': {
    levels: ['pass'],
    meaning: 'Every sample is in reach, with the least margin.',
    fix: 'Nothing to do.',
  },
  'reach.step': {
    levels: ['refused'],
    meaning: 'step is not a distance above 0, or makes too many samples.',
    fix: 'Give a larger step in mm.',
  },
  'region.z': {
    levels: ['refused'],
    meaning: "A region's z is not a height in mm.",
    fix: 'Give z in mm.',
  },
  'sheet.at': {
    levels: ['refused'],
    meaning: "The sheet's at (its centre) is not [x, y, z].",
    fix: 'Give at as [x, y, z] in mm.',
  },
  'sheet.input': {
    levels: ['refused'],
    meaning: 'The sheet is not { size or width and height, at }.',
    fix: 'Give the sheet as { size: "a4", at: [x, y, z] }.',
  },
  'sheet.normal': {
    levels: ['refused'],
    meaning: "The sheet's normal is not a direction [x, y, z] with length.",
    fix: 'Give the normal as a direction such as [0, 0, 1].',
  },
  'sheet.size': {
    levels: ['refused'],
    meaning: "The sheet's size is not a paper size the kit knows, or [width, height] above 0.",
    fix: 'Name a paper size the message lists, or give [width, height] in mm.',
  },
  'sheet.u': {
    levels: ['refused'],
    meaning: "The sheet's u runs along its normal, not across the sheet.",
    fix: 'Give u as a direction across the sheet.',
  },
  singular: {
    levels: ['fail'],
    meaning: 'A toolpath point lies where the arm is singular: it cannot move the tool every way there.',
    fix: 'Move the work away from where the arm stretches straight or folds back.',
  },
  'singularity.chain': {
    levels: ['refused'],
    meaning: 'singularityDistance was asked of a chain that is not a planar two-link arm.',
    fix: 'Use it with a planar two-link arm only.',
  },
  stalled: {
    levels: ['fail'],
    meaning: 'Inverse kinematics did not settle from the start given: the closest it came.',
    fix: 'Give a start nearer the pose wanted, or more iterations.',
  },
  'steps.accel': {
    levels: ['refused'],
    meaning: 'stepBlocks: accel is not above 0.',
    fix: 'Give the acceleration above 0.',
  },
  'steps.axes': {
    levels: ['refused'],
    meaning: 'The axes are not one for each driven joint, or an axis lacks its steps per unit.',
    fix: 'Give axes as a list of { name, stepsPerUnit } (or stepAngle and microsteps), one per driven joint.',
  },
  'steps.blockTime': {
    levels: ['info'],
    meaning: 'Short moves were slowed to last at least minBlockTime each, so the streamer keeps up.',
    fix: 'Nothing to do: a note of how the plan was slowed.',
  },
  'steps.corner': {
    levels: ['refused'],
    meaning: 'stepBlocks: corner is below 0.',
    fix: 'Give corner as 0 or more.',
  },
  'steps.input': {
    levels: ['refused'],
    meaning: 'stepBlocks (or estimate, or replay) was not given what it takes.',
    fix: 'Give stepBlocks { axes, speed, accel }; give estimate and replay what stepBlocks returned.',
  },
  'steps.jump': {
    levels: ['info'],
    meaning: 'Changes of direction were slowed so no axis changes speed by more than its jump at once.',
    fix: 'Nothing to do: a note of how the plan was slowed.',
  },
  'steps.maxRate': {
    levels: ['info'],
    meaning: "Axes with no maxRate are held to the example streamers' limit.",
    fix: "Give each axis its motor's own maxRate.",
  },
  'steps.minBlockTime': {
    levels: ['refused'],
    meaning: 'stepBlocks: minBlockTime is below 0.',
    fix: 'Give minBlockTime as 0 or more.',
  },
  'steps.penDown': {
    levels: ['refused'],
    meaning: 'stepBlocks: penDown is below 0.',
    fix: 'Give penDown as 0 or more.',
  },
  'steps.penUp': {
    levels: ['refused'],
    meaning: 'stepBlocks: penUp is below 0.',
    fix: 'Give penUp as 0 or more.',
  },
  'steps.plan': {
    levels: ['refused'],
    meaning: 'stepBlocks was not given a plan from planToolpath, or the plan was refused or has no moves.',
    fix: 'Give the plan planToolpath returned, once its findings pass.',
  },
  'steps.rate': {
    levels: ['info'],
    meaning: "Moves were slowed by an axis's step-rate limit.",
    fix: 'Nothing to do; a longer period or faster axes avoid it.',
  },
  'steps.resolution': {
    levels: ['warn'],
    meaning:
      "Whole steps can put the tool further off the line than half the plan's tolerance: the drawing comes out coarser than planned.",
    fix: 'Give more microsteps or finer drives, or a larger tolerance.',
  },
  'steps.speed': {
    levels: ['refused'],
    meaning: 'stepBlocks: speed is not above 0.',
    fix: 'Give the speed above 0.',
  },
  'steps.travelSpeed': {
    levels: ['refused'],
    meaning: 'stepBlocks: travelSpeed is not above 0.',
    fix: 'Give the travel speed above 0, or leave it out to use speed.',
  },
  'strokes.empty': {
    levels: ['refused'],
    meaning: 'There are no strokes to draw.',
    fix: 'Give at least one stroke.',
  },
  'strokes.input': {
    levels: ['refused'],
    meaning: 'The strokes are not a list of { points: [[x, y], ...] }.',
    fix: 'Give strokes as a list of { points }.',
  },
  'strokes.points': {
    levels: ['refused'],
    meaning: 'A stroke has fewer than two points, or a point that is not [x, y] or [x, y, z].',
    fix: 'Give each stroke two points or more, each [x, y] or [x, y, z].',
  },
  'svg.input': {
    levels: ['refused'],
    meaning: 'The SVG is refused: something in it is never closed, or it nests deeper than a drawing needs.',
    fix: 'Save the drawing again from a drawing program, as plain SVG.',
  },
  'svg.length': {
    levels: ['warn'],
    meaning:
      'A length in the SVG was not understood, or is a percentage of a page whose size the drawing does not give.',
    fix: 'Give lengths in mm, px or plain numbers, and the drawing a viewBox or a width and height.',
  },
  'svg.path': {
    levels: ['warn'],
    meaning: "A path's data is broken part way; it is drawn up to there.",
    fix: 'Save the drawing again from a drawing program.',
  },
  'svg.points': {
    levels: ['warn'],
    meaning: 'A shape has an odd number of coordinates; the last is ignored.',
    fix: 'Check the shape the finding names.',
  },
  'svg.skipped': {
    levels: ['warn'],
    meaning: 'Elements that are not paths or shapes (such as text) were not drawn.',
    fix: 'Convert text to paths first.',
  },
  'svg.tolerance': {
    levels: ['refused'],
    meaning: 'svgToStrokes: tolerance is not a distance in mm above 0.',
    fix: 'Give tolerance in mm, above 0.',
  },
  'svg.transform': {
    levels: ['warn'],
    meaning: 'A transform in the SVG was not understood, or is in a style attribute, and is ignored.',
    fix: 'Flatten the transforms in a drawing program, or check the shape it moves.',
  },
  'svg.unit': {
    levels: ['refused'],
    meaning: "svgToStrokes: unit is not 'mm', 'px' or the mm in one user unit.",
    fix: "Give unit 'mm', 'px' or a number.",
  },
  'svg.units': {
    levels: ['info'],
    meaning: 'The drawing gives no physical size, so one user unit is taken as a millimetre.',
    fix: 'Give unit to change it.',
  },
  'svg.viewBox': {
    levels: ['warn'],
    meaning: 'The viewBox was not understood and is ignored.',
    fix: 'Give the viewBox as four numbers.',
  },
  'toolpath.home': {
    levels: ['refused'],
    meaning: 'planToolpath: home is not one value for each joint.',
    fix: 'Give home as one value for each joint.',
  },
  'toolpath.input': {
    levels: ['refused'],
    meaning: 'planToolpath was given sheet and transform both.',
    fix: 'Give sheet or transform, not both.',
  },
  'toolpath.limits': {
    levels: ['fail'],
    meaning: 'A point of the toolpath needs a joint past its limits.',
    fix: 'Move the work into the range the limits allow, or widen them.',
  },
  'toolpath.ok': {
    levels: ['pass'],
    meaning: 'Every stroke is reached, and within the tolerance of straight.',
    fix: 'Nothing to do.',
  },
  'toolpath.reach': {
    levels: ['fail'],
    meaning: 'A point of the toolpath is out of reach.',
    fix: 'Move the work nearer, shrink it, or lengthen the links.',
  },
  'toolpath.singular': {
    levels: ['fail'],
    meaning: 'A point of the toolpath lies where the arm is singular.',
    fix: 'Move the work away from where the arm stretches straight or folds back.',
  },
  'toolpath.tolerance': {
    levels: ['refused'],
    meaning: 'planToolpath: tolerance is not a distance in mm above 0.',
    fix: 'Give tolerance in mm, above 0.',
  },
  'toolpath.transform': {
    levels: ['refused'],
    meaning: 'planToolpath: transform is not 12 numbers, three rows of four.',
    fix: 'Give the transform as three rows of four numbers.',
  },
  'toolpath.zUp': {
    levels: ['refused'],
    meaning: 'planToolpath: zUp is not a height above 0, or the chain has no axis that lifts off the sheet.',
    fix: 'Give zUp in mm; for a chain in one plane, use the pen commands (penUp, penDown) for a servo lift.',
  },
};
