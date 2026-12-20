// The board checks in the order they run (BOARD_CHECKS, issue #487), and checks(), which runs them on a board.
import { boardContext } from './check-context.mjs';
import {
  designRules,
  finish,
  keptRouting,
  makeable,
  planeCopper,
  repairCut,
  ringsAndVias,
  routed,
  tracksAndGaps,
  viaHoleToTrack,
} from './checks-copper.mjs';
import {
  asTheSource,
  castellatedHoles,
  kicadCheck,
  price,
  sameAsSource,
  shapedBoard,
  silkscreen,
  smallestDrill,
  tscircuitNotes,
  undrillable,
  unplatedHoles,
  wiring,
} from './checks-make.mjs';
/** @typedef {import('./check-context.mjs').BoardContext} BoardContext */

/**
 * Is the board fit to make? tscircuit's own design checks, the fab's limits, the matrix, KiCad's check when it is
 * installed, and for a clone (source: { circuit, arranged }) the source's circuit and placement. Runs BOARD_CHECKS in
 * order on the board's context (boardContext).
 * @param {object[]} json the board's circuit JSON
 * @param {{ jlcpcb: object }} v the design's values: jlcpcb, the fab's limits
 * @param {object} [matrix] the keys' matrix ({ keys, rows, cols }) or direct wiring ({ direct })
 * @param {{ circuit: object, arranged?: object }} [source] a clone's source (its own checks join these)
 * @returns {Promise<import('./finding-type.mjs').Finding[]>}
 */
export async function checks(json, v, matrix, source) {
  const ctx = await boardContext(json, v, matrix, source),
    out = [];
  for (const run of BOARD_CHECKS) out.push(...(await run(ctx)));
  return out;
}

/**
 * The board checks, in the order checks() runs them. Each takes the board's context (boardContext) and returns its
 * findings, or a promise of them. Frozen: checks() runs this list, so a change to it would change checks() for
 * everything that imports pcb.
 * @type {readonly ((ctx: BoardContext) => import('./finding-type.mjs').Finding[] | Promise<import('./finding-type.mjs').Finding[]>)[]}
 */
export const BOARD_CHECKS = Object.freeze([
  designRules,
  routed,
  planeCopper,
  keptRouting,
  repairCut,
  finish,
  tracksAndGaps,
  makeable,
  ringsAndVias,
  viaHoleToTrack,
  silkscreen,
  undrillable,
  unplatedHoles,
  smallestDrill,
  shapedBoard,
  castellatedHoles,
  price,
  wiring,
  kicadCheck,
  asTheSource,
  sameAsSource,
  tscircuitNotes,
]);
