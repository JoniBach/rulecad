// gear-pose. Input: { worm?, gear?, printer, width? }, a worm's parameters (wormModel) or a gear's (gearModel), a
// printer ({ line, layer, nozzle?, overhang? }) and the width (a worm's length). Findings: @rulecad/gears' printable()
// for that model: gear.pose (how a worm prints standing on its end), gear.helix (helical teeth and their bed chamfer
// against the printer's overhang), gear.module and the rest.
import { gearModel, wormModel, printable } from '@rulecad/gears';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ worm, gear, printer, width }) =>
  printable(worm ? wormModel(worm) : gearModel(gear), printer, width);
