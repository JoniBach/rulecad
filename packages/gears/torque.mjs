// A torque as the gears read it. Every torque in the kit's design libraries is in N·mm (newton millimetres), as they
// work in newtons, millimetres and MPa (issue #493); a motor's data sheet, and @rulecad/motors' torque, give N·m.
// A torque so small that it shows as 0.000 N·m (under half a N·mm) is far more often a figure in N·m given by mistake
// than a load a gear carries, so it is refused, saying the unit, rather than passed a thousand times under.
import { refuse } from '@rulecad/fea';

/** The least torque a gear is given, N·mm: under it the torque shows as 0.000 N·m. */
export const TORQUE_LEAST = 0.5;

const fmt = (x, d) => String(+x.toFixed(d));

/**
 * A torque in N·mm, above 0 and at least TORQUE_LEAST, or the reason it is not, by name.
 * @param {string} what the function's name, for the message @param {unknown} v the torque given
 * @returns {number} the torque, N·mm
 */
export function torqueNmm(what, v) {
  if (!(typeof v === 'number' && Number.isFinite(v) && v > 0))
    refuse(
      'gears.input',
      `${what}: torque is in N·mm, above 0 (got ${v === undefined ? 'nothing' : JSON.stringify(v)})`,
      { field: 'torque', got: v },
    );
  if (v < TORQUE_LEAST)
    refuse(
      'gears.input',
      `${what}: torque is in N·mm (newton millimetres): ${+v.toPrecision(4)} N·mm is ${+(v / 1000).toPrecision(3)} ` +
        `N·m, which shows as 0 N·m and is nothing to a gear. A figure in N·m (as a motor's data sheet gives it) is a ` +
        `thousand times this: give ${fmt(v * 1000, 1)}`,
      { field: 'torque', got: v },
    );
  return v;
}

/** A torque in N·mm as the findings say it, with N·m beside. @param {number} T N·mm @returns {string} */
export const saysTorque = (T) => `${fmt(T, T < 10 ? 2 : 1)} N·mm (${fmt(T / 1000, T < 10 ? 5 : 3)} N·m)`;
