// What cad asks of a joint, read from its type's entry in @rulecad/model-link's JOINTS, never from the type's name:
// whether it moves at all, whether a motor or a load works on it as a slide (a force in N, moving in mm) or as a turn
// (a torque in N m, moving in degrees). A requirement on a type (a gear turns on a revolute) is phrased through these.
// The type of every joint cad builds has been checked against the table (motionOf), so an unknown type is no slide,
// no turn, and does not move.
import { jointType } from '@rulecad/model-link';

/** Whether a joint has any freedom: not fixed @param {{ type: string }} j @returns {boolean} */
export const jointMoves = (j) => (jointType(j.type)?.dofs.length ?? 0) > 0;
/** Whether a joint's one freedom is a slide: a force along it, in mm @param {{ type: string }} j @returns {boolean} */
export const jointSlides = (j) => jointType(j.type)?.drive === 'slide';
/** Whether a joint's one freedom is a turn: a torque about it, in degrees @param {{ type: string }} j @returns {boolean} */
export const jointTurns = (j) => jointType(j.type)?.drive === 'turn';
/** Whether a motor or a load can work on a joint: it has one freedom, a slide or a turn @param {{ type: string }} j @returns {boolean} */
export const jointDriven = (j) => jointType(j.type)?.drive != null;

/** @type {Record<'slide' | 'turn', { unit: 'mm' | 'deg', effort: 'force' | 'torque', effortUnit: 'N' | 'N m' }>} */
const DRIVES = {
  slide: { unit: 'mm', effort: 'force', effortUnit: 'N' },
  turn: { unit: 'deg', effort: 'torque', effortUnit: 'N m' },
};
/**
 * What a drive or a load on a joint is measured in: a slide's mm and force in N, else a turn's degrees and torque in
 * N m (a joint that is no slide is worked on as a turn, as it always has been)
 * @param {{ type: string }} j @returns {{ unit: 'mm' | 'deg', effort: 'force' | 'torque', effortUnit: 'N' | 'N m' }}
 */
export const jointDrive = (j) => DRIVES[jointSlides(j) ? 'slide' : 'turn'];
