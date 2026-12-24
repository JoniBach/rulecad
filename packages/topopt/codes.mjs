// The codes @rulecad/topopt's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/topopt/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/topopt's findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'topopt.count': {
    levels: ['refused'],
    meaning: 'A count, such as the most steps to take, is not a whole number of 1 or more.',
    fix: 'Give a whole number, 1 or more.',
  },
  'topopt.grid': {
    levels: ['refused'],
    meaning:
      "The grid does not suit what was asked: a solid (3D) result from a flat grid or the other way round, or a grid's size that is not a whole number of cells.",
    fix: 'Use outlines for a flat result and surface for a solid one; give each side of the grid a whole number of cells, 1 or more.',
  },
  'topopt.input': {
    levels: ['refused'],
    meaning:
      'The input is not what the function takes: densities of the wrong count or not numbers, or a value of the wrong kind.',
    fix: 'Give what the message asks: one density from 0 to 1 a cell, and each value as the README says.',
  },
  'topopt.load': {
    levels: ['refused'],
    meaning:
      'A load case or its weight is wrong: a case name that no load has, a weight below 0, or every case weighted 0.',
    fix: 'Name the load cases the loads give (default "load"), and weight at least one above 0.',
  },
  'topopt.material': {
    levels: ['refused'],
    meaning:
      "The material's figures are missing or wrong: E, the Young's modulus in MPa above 0, and nu, the Poisson's ratio.",
    fix: "Give the material's E in MPa and its nu (such as 0.35), as a rule set holds them.",
  },
  'topopt.mma': {
    levels: ['refused'],
    meaning:
      'The optimiser (MMA) was given figures that are not numbers, or lists of the wrong length: a fault in what called it.',
    fix: 'Give one value a variable, each a number; check the objective and the constraints for NaN.',
  },
  'topopt.option': {
    levels: ['refused'],
    meaning:
      'Options that do not go together: a volume and a stress limit both, voids prevented for a mechanism, or bridge without overhang.',
    fix: 'Give the options the message names together, and leave out the one it says to.',
  },
  'topopt.process': {
    levels: ['refused'],
    meaning: 'A making process is set wrong: the build direction, the side a tool comes from, or the parting plane.',
    fix: 'Give a direction such as +z (+x, -x, +y, -y, +z or -z) and a parting plane inside the grid.',
  },
  'topopt.region': {
    levels: ['refused'],
    meaning:
      'The regions do not leave a problem to solve: keep regions that fill more than the volume, no free cells, or a space not given as a region.',
    fix: 'Raise the volume, shrink the keep and avoid regions, or give the space as a region such as { at: [60, 0], size: [140, 40] }.',
  },
  'topopt.size': {
    levels: ['refused'],
    meaning:
      'A size is out of range: a refine factor, a tolerance or a radius that is not a whole number or not above 0.',
    fix: 'Give the size the message asks: a whole number of cells from 1, or a distance in mm above 0.',
  },
  'topopt.symmetry': {
    levels: ['refused'],
    meaning: 'A symmetry or an extrusion names an axis the grid does not have, or turns other than 2 or 4.',
    fix: "Mirror and extrude across the grid's own axes (x, y, z), and give turns as 2 or 4.",
  },
  'worker.call': {
    levels: ['refused'],
    meaning:
      "The worker was asked for a call it does not have: the page's worker.mjs and the worker's module, dist/worker.mjs, are from different versions of the package.",
    fix: 'Serve dist/worker.mjs from the same version of the package as worker.mjs, or ask only for the calls the message lists.',
    anchor: '#run-it-in-a-worker',
  },
  'worker.cancelled': {
    levels: ['refused'],
    meaning: 'The call was still waiting when cancel() or close() stopped the worker, so it has no answer.',
    fix: 'Nothing to do when the page stopped it on purpose. Ask again and a new worker is started.',
    anchor: '#run-it-in-a-worker',
  },
  'worker.failed': {
    levels: ['refused'],
    meaning: 'The worker stopped, or its module did not load, so no call waiting on it will be answered.',
    fix: "Check that dist/worker.mjs is served at the address the message gives (give { url } if it is somewhere else) and look in the browser's console for the error in it; then ask again.",
    anchor: '#run-it-in-a-worker',
  },
  'worker.input': {
    levels: ['refused'],
    meaning:
      'What a call was given cannot be sent to a worker: a function (a backend, say), or another value that cannot be copied.',
    fix: 'Give plain values, arrays, objects and typed arrays, and leave out functions.',
    anchor: '#run-it-in-a-worker',
  },
  'worker.none': {
    levels: ['refused'],
    meaning: 'There are no Web Workers here (Node has none), so the worker entry cannot start its worker.',
    fix: 'In Node, import the package itself and call its functions. Use ./worker in a browser, Deno or Bun.',
    anchor: '#run-it-in-a-worker',
  },
  'worker.result': {
    levels: ['refused'],
    meaning: "The call's answer could not be sent back from the worker to the page.",
    fix: "Report it at the package's issues, with the call that gave it: an answer should always be plain data. Meanwhile call the package's own function on the page.",
    anchor: '#run-it-in-a-worker',
  },
};
