// The codes @rulecad/gears's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/gears/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/gears' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'compound.centre': {
    levels: ['fail'],
    meaning:
      "In a compound planetary, the output ring's centre distance differs from the planets': the two rings' tooth counts must differ as the planets' steps do.",
    fix: 'Choose tooth counts where the rings differ by what the stepped planets differ by (compound() searches for them).',
  },
  'compound.efficiency': {
    levels: ['info'],
    meaning: 'An estimate of how efficient a compound planetary is; under 50% it cannot be driven backwards.',
    fix: 'Nothing to do: a figure to read. A gearbox that must hold its load wants it under 50%.',
  },
  'compound.inPlace': {
    levels: ['info'],
    meaning:
      'A compound planetary printed in place: the clearance normal to each flank and under each tip, and the teeth it is drawn with.',
    fix: "Nothing to do: check the clearance against your printer's print_gap.",
  },
  'compound.phase': {
    levels: ['fail'],
    meaning:
      'A planet cannot mesh with the output ring at its place, whichever tooth of its first step meets the sun: the planets are not evenly placeable.',
    fix: 'Change the number of planets or the tooth counts so the planets phase (compound() offers ones that do).',
  },
  'compound.play': {
    levels: ['info'],
    meaning:
      "How far the output ring turns with the sun and the held ring still: the compound's play, from the three meshes' backlash.",
    fix: 'Nothing to do: lower the backlash to tighten it.',
  },
  'compound.ratio': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      'The ratio a compound planetary gives against the ratio asked, within the tolerance, with the tooth counts chosen.',
    fix: 'Widen the tolerance, change the ratio asked, or allow a bigger ring.',
  },
  'gear.fe': {
    levels: ['info', 'pass', 'warn', 'fail'],
    meaning:
      "A tooth analysed by finite elements: its peak stress at the loaded root against the material's strength, beside Lewis's estimate.",
    fix: 'Where it fails or warns: a larger module, a wider face, a stronger material, or less torque.',
  },
  'gear.fe.coarse': {
    levels: ['warn'],
    meaning: "The tooth's peak stress changed much between grids: the analysis has not settled.",
    fix: 'Give more cells (a finer grid) and look again.',
  },
  'gear.helix': {
    levels: ['pass', 'warn'],
    meaning:
      "How far a helical gear's teeth (and its bed chamfer) lean from upright at their tips, against the printer's overhang: past it the flanks sag as they print.",
    fix: 'A smaller helix angle, or draw the gear with chamfer: 0.',
  },
  'gear.layers': {
    levels: ['warn'],
    meaning:
      "A gear's width (or a worm's length) is not a whole number of layers, so it prints a little off what is drawn.",
    fix: "Make the width a whole number of the printer's layers.",
  },
  'gear.module': {
    levels: ['pass', 'fail'],
    meaning:
      'A tooth across at its pitch circle, in lines: under a module of twice the nozzle, a tooth is under three lines and prints as a blob.',
    fix: 'Use a module of twice the nozzle or more.',
  },
  'gear.pose': {
    levels: ['pass', 'warn'],
    meaning: "How a worm prints standing on its end: the downward flank's lean against the printer's overhang.",
    fix: 'Lower the pressure angle or the lead, or print with supports where it says.',
  },
  'gear.root': {
    levels: ['pass', 'fail'],
    meaning: "A tooth's thickness at its root, against the thinnest wall the printer lays.",
    fix: 'Use a larger module, or more teeth for the same size.',
  },
  'gear.strength': {
    levels: ['info', 'pass', 'warn', 'fail'],
    meaning:
      "The stress at the teeth's roots at the torque given (Lewis), against the material's strength and the safety asked; or, with no torque, the torque the teeth carry.",
    fix: 'A larger module, a wider face, a stronger material, or less torque.',
  },
  'gear.thrust': {
    levels: ['info'],
    meaning: 'A helical gear pushes along its axis as it drives: how much for each newton.',
    fix: 'Hold the gear on its shaft against the push, or make it a herringbone.',
  },
  'gear.tip': {
    levels: ['warn'],
    meaning: "The teeth's tips are narrower than a line: they print as one bead, rounded off.",
    fix: 'Fine for meshing; use a larger module if the tip must carry load.',
  },
  'gears.fit': {
    levels: ['refused'],
    meaning:
      'The parameters are sound one by one and make no gear, pair or gearbox together: teeth undercut or drawn to a point, a bore with no web left, no teeth for the ratio.',
    fix: 'Change the parameter the refusal names, as its message says.',
  },
  'gears.grid': {
    levels: ['refused'],
    meaning: "toothStress was given so few cells that none is near the load at the tooth's tip.",
    fix: 'Give more cells across a module.',
  },
  'gears.input': {
    levels: ['refused'],
    meaning:
      'A parameter is missing, not a number, out of its range or not one of its names, or the wrong kind of thing was given.',
    fix: 'Give what the message asks, in the field it names.',
  },
  'gears.kind': {
    levels: ['refused'],
    meaning:
      "What was given is not a gear's model, or is a gear of a kind the function does not take: two racks in mesh, a torque on a rack.",
    fix: 'Give a gear of a kind the message names, as gearModel, internalModel or rackModel makes it.',
  },
  'mesh.backlash': {
    levels: ['pass', 'warn'],
    meaning:
      'The play between two meshed gears at the pitch circle, as drawn: too little and teeth printed a little fat bind.',
    fix: 'Give more backlash, or open the centre distance a little.',
  },
  'mesh.bevel': {
    levels: ['fail'],
    meaning: "Two bevel gears' shaft angles differ, so they cannot mesh.",
    fix: 'Draw both with the same shaft angle.',
  },
  'mesh.centre': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'The centre distance against the gears: too close and the teeth jam or bind; too far and they knock.',
    fix: 'Set the centre distance to the one the gears give (their pitch radii and the backlash).',
  },
  'mesh.contact': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      'Whether the teeth stay in touch as they turn, stepped through a tooth: none touching slips, base circles that overlap jam.',
    fix: 'Bring the axes to the distance the finding names.',
  },
  'mesh.error': {
    levels: ['info'],
    meaning: 'The transmission error across a tooth, as drawn: how unevenly the driven gear follows.',
    fix: 'Nothing to do: a figure to read; finer outlines lower it.',
  },
  'mesh.helix': {
    levels: ['fail'],
    meaning:
      'Two helical gears whose helix angles or hands do not mesh: outer gears are of opposite hands, a pinion and its ring or rack the same, and a herringbone meshes only a herringbone.',
    fix: 'Give both the same helix angle, of the hands the finding says.',
  },
  'mesh.interference': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "Whether the teeth cross each other where the ratio puts them, or a pinion's tips foul its ring's as they leave.",
    fix: 'Give the ring more teeth than its pinion, change the profile shift, or check the pair with contact().',
  },
  'mesh.module': {
    levels: ['fail'],
    meaning: "Two gears' modules differ: teeth of different sizes do not mesh.",
    fix: 'Draw both with the same module.',
  },
  'mesh.pressure': {
    levels: ['fail'],
    meaning: "Two gears' pressure angles differ: their flanks do not roll on each other.",
    fix: 'Draw both with the same pressure angle.',
  },
  'mesh.tipClearance': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "The room under each gear's tips in its mate's roots: tips that reach into the roots jam; little room rubs when printed fat.",
    fix: 'Open the centre distance, give a larger dedendum, or shorten the tips, as the finding says.',
  },
  'planetary.ratio': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'The ratio a planetary gives against the ratio asked, within the tolerance, with the tooth counts chosen.',
    fix: 'Widen the tolerance, change the ratio asked, or allow a bigger ring.',
  },
  'worm.flanks': {
    levels: ['info', 'warn'],
    meaning:
      "A worm's flank that faces down as it prints is laid back to print, so it drives on the other: its contact ratio that way.",
    fix: 'Turn the worm the way the finding says, so the full flank drives.',
  },
  'worm.lead': {
    levels: ['warn'],
    meaning:
      "A worm's lead angle is steep: the wheel's teeth lean as much, and print poorly past about 45° at their tips.",
    fix: 'Use fewer starts or a larger worm diameter.',
  },
  'worm.locks': {
    levels: ['pass', 'info'],
    meaning: 'Whether the wheel can turn the worm back: it locks while the lead angle is under the friction angle.',
    fix: 'For a drive that must hold its load, a smaller lead angle; for one that must run back, a larger.',
  },
  'worm.ratio': {
    levels: ['info'],
    meaning: "The worm's turns for one turn of the wheel, and its lead angle.",
    fix: 'Nothing to do: a figure to read.',
  },
};
