// The codes @rulecad/fea's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/fea/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/fea's findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'fea.coarse-stress': {
    levels: ['warn'],
    meaning:
      "The highest stress is in a member fewer cells through than it takes to read stress there: the figure is the grid's, not the part's.",
    fix: 'Use a finer grid (a smaller h), so the member is several cells through.',
  },
  'fea.density': {
    levels: ['refused'],
    meaning: "A cell's density is not a share from 0 (empty) to 1 (solid).",
    fix: 'Give each cell a density from 0 to 1.',
  },
  'fea.frame.axes': {
    levels: ['refused'],
    meaning:
      "An element's up or roll is wrong: up is a direction [x, y, z] across the element, roll an angle in degrees.",
    fix: 'Give up as a direction that does not run along the element, or roll in degrees.',
  },
  'fea.frame.compression': {
    levels: ['refused'],
    meaning:
      'Buckling was asked, and no element is squeezed along its length under these loads, so nothing can buckle.',
    fix: 'Give a load that puts at least one element in compression, or leave buckling out.',
  },
  'fea.frame.fit': {
    levels: ['refused'],
    meaning: 'Sizing a frame: no design of the choices given goes together, as the fits say.',
    fix: 'Give the groups choices that fit each other, or join them another way.',
  },
  'fea.frame.input': {
    levels: ['refused'],
    meaning: 'A frame or its options are not in the shape the function takes, or hold a key it does not know.',
    fix: 'Give a frame as { nodes, elements, supports, loads }, and only the options the message lists.',
  },
  'fea.frame.join': {
    levels: ['refused'],
    meaning: "An element's end is joined in a way the solver does not know.",
    fix: "Join ends 'rigid', 'pinned', 'ball', or { rx, ry, rz } each 'rigid', 'free' or a spring in N·mm/rad.",
  },
  'fea.frame.length': {
    levels: ['refused'],
    meaning: 'An element has no length: its two nodes are at the same place.',
    fix: 'Join two nodes some way apart.',
  },
  'fea.frame.load': {
    levels: ['refused'],
    meaning: 'The loads or gravity are not in the shape the solver takes.',
    fix: 'Give loads as a list of { node, force, moment } and { element, spread }, and gravity as [x, y, z] in N/kg.',
  },
  'fea.frame.mass': {
    levels: ['refused'],
    meaning: 'Masses are given wrong, or nothing in the frame has mass, so it has no frequencies.',
    fix: 'Give the materials a density (g/cm³), or lumped masses in kg by node, { head: 0.4 }.',
  },
  'fea.frame.material': {
    levels: ['refused'],
    meaning: "An element's material is missing or has a modulus that is not above 0.",
    fix: 'Give each element a material { E, nu or G, density } in MPa and g/cm³.',
  },
  'fea.frame.mechanism': {
    levels: ['refused'],
    meaning: 'The frame is a mechanism: it can move with nothing resisting, or is barely held.',
    fix: 'Hold the freedoms the message names with a support, or join the elements there more stiffly.',
  },
  'fea.frame.node': {
    levels: ['refused'],
    meaning: 'A node has no position, or an element, support or load names a node that is not in nodes.',
    fix: 'Give each node a position [x, y, z] in mm, and name only nodes that are there.',
  },
  'fea.frame.section': {
    levels: ['refused'],
    meaning: "An element's section is missing or has a figure that is not above 0.",
    fix: 'Give each element a section { A, Iy, Iz, J } in mm² and mm⁴.',
  },
  'fea.frame.support': {
    levels: ['refused'],
    meaning: 'A support is given in a way the solver does not know.',
    fix: "Give each supported node 'fixed', 'pinned' or { x, y, z, rx, ry, rz }, each true, false or a spring.",
  },
  'fea.frame.unheld': {
    levels: ['refused'],
    meaning: 'Nothing in the frame is held, so it just moves.',
    fix: "Give at least one node a support (supports: { a: 'fixed' }).",
  },
  'fea.grid': {
    levels: ['refused'],
    meaning: 'The grid is not one grid() makes: its cells along each side must be whole numbers and its side in mm.',
    fix: 'Make the grid with grid({ nx, ny, nz, h }).',
  },
  'fea.input': {
    levels: ['refused'],
    meaning: 'A list or a figure is of the wrong kind or length for the grid.',
    fix: 'Give what the message asks: one value for each cell or node, each a number.',
  },
  'fea.layout.input': {
    levels: ['refused'],
    meaning: 'The ground grid for a layout is given wrong, or would make too many nodes.',
    fix: 'Give grid as { from, to, pitch } in mm, with a pitch that makes 20000 nodes or fewer.',
  },
  'fea.layout.load': {
    levels: ['refused'],
    meaning: 'The load cases are missing, empty, or name a node that is not there.',
    fix: 'Give cases as a list of { label, loads }, each load { node, force } on a node of the layout.',
  },
  'fea.layout.node': {
    levels: ['refused'],
    meaning: 'A node has no place, shares one with another, or lies inside an avoided region.',
    fix: 'Give each node its own place [x, y] or [x, y, z] in mm, outside the avoided regions.',
  },
  'fea.layout.strength': {
    levels: ['refused'],
    meaning: 'The strength is not MPa above 0.',
    fix: 'Give strength as one number in MPa, or { tension, compression }.',
  },
  'fea.layout.support': {
    levels: ['refused'],
    meaning:
      'The supports are missing, or name a node that is not there, or are given in a way the solver does not know.',
    fix: 'Give supports as { node: "pinned" or { x, y, z } }, at least one.',
  },
  'fea.layout.unstable': {
    levels: ['refused'],
    meaning: 'No frame of the candidate members carries the loads to the supports, or none can be found.',
    fix: 'Hold more freedoms, or add nodes and members: a larger reach, a finer grid, or less avoided.',
  },
  'fea.load': {
    levels: ['refused'],
    meaning: 'A load has a force that is not a number.',
    fix: 'Give each force as numbers in N.',
  },
  'fea.material': {
    levels: ['refused'],
    meaning: "The material's modulus is not above 0, or its Poisson's ratio is not between -1 and 0.5.",
    fix: 'Give E in MPa above 0 and nu (about 0.35 for printed plastics).',
  },
  'fea.solver': {
    levels: ['refused'],
    meaning: 'A solver option is wrong: an unknown method, or a tolerance or step count out of range.',
    fix: 'Use direct, cg or mg, a tol above 0 and at most 0.1, and a whole maxIter of 1 or more.',
  },
  'fea.stiffness': {
    levels: ['refused'],
    meaning: "A cell's stiffness is not above 0: a density, modulus or thickness is 0, negative or not a number.",
    fix: 'Check the densities, the material and the thickness for zeros and slips.',
  },
  'fea.supports': {
    levels: ['refused'],
    meaning: 'Nothing is held, so the part just moves.',
    fix: 'Fix at least one support.',
  },
  'fea.threads': {
    levels: ['refused'],
    meaning: 'FEA_THREADS is not a whole number of threads from 1 to 8.',
    fix: 'Set FEA_THREADS from 1 to 8, or leave it unset.',
  },
  'fea.unheld': {
    levels: ['refused'],
    meaning: 'The part is not held still: it can slide or turn under the load.',
    fix: 'Add supports in each direction it could move, or join loose pieces to it.',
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
