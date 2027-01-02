// The codes @rulecad/printcheck's findings carry, each with the levels it is given at, what it means and what to do
// about it. A program reads them here (import { codes } from '@rulecad/printcheck/codes'); people read them on the
// kit's page of finding codes, docs/guides/finding-codes.md, written from this file. scripts/codes.mjs holds this
// list to the package's source: a code the source gives that is not here, or one here that it no longer gives, fails.

/**
 * The codes @rulecad/printcheck's findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'print.base': {
    levels: ['pass', 'fail'],
    meaning:
      'How much of the part lies flat on the bed. It fails when nothing does: the part would stand on an edge or a point.',
    fix: 'Turn the part so that a flat face is on the bed (z = 0), or give it a flat foot to stand on.',
  },
  'print.bed': {
    levels: ['pass', 'fail'],
    meaning:
      "The part's size against the printer's bed, from its rule set (printer.bed, the workspace's printer: one size, or a build volume [x, y, z]).",
    fix: 'Make the part smaller, split it into parts that are joined after printing, or turn it as the finding says when it would fit turned a quarter turn.',
  },
  'print.bed-near': {
    levels: ['pass'],
    meaning:
      'Undersides that lie within a layer or two of the bed: they are laid down with the first layers, so they need no support.',
    fix: 'Nothing to do: a note of what is printed with the first layers.',
  },
  'print.breakaway': {
    levels: ['pass', 'info', 'warn'],
    meaning:
      'Undersides held by a breakaway support drawn into the model, with the gap drawn and the gap the printer needs to snap it off. It warns when the two are drawn nearer than half that gap, measured square to the underside where it slopes: they print joined. A note says the same of two parts printed together, neither a support.',
    fix: "Snip the support off after printing. If it warns, join the two into one solid if they should be one, or draw the support the printer's full gap (printer.support_gap) under the part.",
  },
  'print.bridge': {
    levels: ['pass', 'warn'],
    meaning: 'A flat underside held at both ends, against the widest gap the printer can span (printer.bridge).',
    fix: 'Shorten the span, add a pillar or a breakaway support under it, or turn the part so the span is not flat.',
  },
  'print.closed': {
    levels: ['pass', 'warn'],
    meaning:
      'Whether the model is a closed solid: every edge met by faces on the other side. T-junctions and hairline seams under 0.01 mm count as closed; a wider gap, or faces turned inside out, is reported.',
    fix: 'Close the gaps the finding names (booleans of solids that only touch leave them: overlap them a little), and reverse any face turned inside out. Slicers often repair small gaps.',
  },
  'print.empty': {
    levels: ['fail'],
    meaning: 'The model has no faces, so there is nothing to check.',
    fix: 'Check that the design returns its solid: each face three or more corners, each [x, y, z] in mm.',
  },
  'print.first-layer': {
    levels: ['pass', 'warn'],
    meaning:
      "Parts printed in place, against the first layer's spread: two parts on the bed nearer than printer.print_gap and twice printer.foot print as one.",
    fix: 'Move the parts apart on the bed, or lift one a layer off it.',
  },
  'print.first-layer.sprawl': {
    levels: ['warn'],
    meaning:
      "The first layer's outline is long for its area (a ladder or a skeleton on the bed): edges are where a first layer lifts and curls.",
    fix: 'Make the footprint smaller and solid, and put open work higher up the part.',
  },
  'print.inside-out': {
    levels: ['fail'],
    meaning: 'Every face points inwards: the solid is inside out.',
    fix: "Reverse every face's corners, or the exporter's winding.",
  },
  'print.island': {
    levels: ['pass', 'warn'],
    meaning: 'A point of the model that starts in mid-air, with nothing under it to print on.',
    fix: 'Join it to the part below, add a support, or turn the part.',
  },
  'print.islands': {
    levels: ['pass', 'warn'],
    meaning: 'Islands when sliced: a layer with a region that nothing in the layer below holds up.',
    fix: 'Join the region to the part below it, add a support, or turn the part.',
  },
  'print.ledge': {
    levels: ['warn'],
    meaning:
      'A flat underside that reaches out past what holds it, held at one side only (or at ends too far apart to bridge), further than the printer can lay a line on nothing.',
    fix: 'Shorten the ledge, chamfer it to the printer.overhang angle, or support it.',
  },
  'print.mid-air': {
    levels: ['warn'],
    meaning: 'A flat underside above the bed that starts in mid-air, held by nothing.',
    fix: "Support it, draw a breakaway support under it with the printer's gap, or turn the part.",
  },
  'print.off-bed': {
    levels: ['fail'],
    meaning: 'The lowest point of the part is not at z = 0, so it does not sit on the bed.',
    fix: 'Move the part down (or up) so its lowest point is at z = 0: a design is built the way it prints.',
  },
  'print.overhang': {
    levels: ['pass', 'info', 'warn'],
    meaning:
      "Sloped faces that lean out past the printer's overhang angle (printer.overhang). Where the part is sliced too, this is a note and the layers decide. It says where the biggest places are.",
    fix: 'Make the slope steeper than the overhang angle, add supports, or print the part another way up.',
  },
  'print.overhang.sliced': {
    levels: ['pass', 'warn'],
    meaning:
      'Sliced, the layers that lie out past what the layer below holds at the overhang angle and a line, and where the biggest places are.',
    fix: 'Make the slope steeper, add supports, or print the part another way up.',
  },
  'print.pieces': {
    levels: ['pass', 'warn'],
    meaning:
      'How many separate pieces the model is, its breakaway supports left out: pieces loose from the main one print as loose parts, and pieces drawn nearer than half a support gap, one over the other, print joined.',
    fix: "Join the loose pieces to the part if they should be one, or print them as parts of their own. Join pieces that print joined into one solid, or draw them the printer's full gap (printer.support_gap) apart.",
  },
  'print.unsliced': {
    levels: ['info'],
    meaning:
      'The model was not sliced ({ slice: false }), so the layer checks (islands, the first layer, the overhang as sliced) were left out.',
    fix: "Leave slice on, with the printer's layer height (printer.layer), to have the layers checked.",
  },
  'worker.call': {
    levels: ['refused'],
    meaning:
      "The worker was asked for a call it does not have: the page's worker.mjs and the worker's module, dist/worker.mjs, are from different versions of the package.",
    fix: 'Serve dist/worker.mjs from the same version of the package as worker.mjs, or ask only for the calls the message lists.',
  },
  'worker.cancelled': {
    levels: ['refused'],
    meaning: 'The call was still waiting when cancel() or close() stopped the worker, so it has no answer.',
    fix: 'Nothing to do when the page stopped it on purpose. Ask again and a new worker is started.',
  },
  'worker.failed': {
    levels: ['refused'],
    meaning: 'The worker stopped, or its module did not load, so no call waiting on it will be answered.',
    fix: "Check that dist/worker.mjs is served at the address the message gives (give { url } if it is somewhere else) and look in the browser's console for the error in it; then ask again.",
  },
  'worker.input': {
    levels: ['refused'],
    meaning:
      'What a call was given cannot be sent to a worker: a function (a backend, say), or another value that cannot be copied.',
    fix: 'Give plain values, arrays, objects and typed arrays, and leave out functions.',
  },
  'worker.none': {
    levels: ['refused'],
    meaning: 'There are no Web Workers here (Node has none), so the worker entry cannot start its worker.',
    fix: 'In Node, import the package itself and call its functions. Use ./worker in a browser, Deno or Bun.',
  },
  'worker.result': {
    levels: ['refused'],
    meaning: "The call's answer could not be sent back from the worker to the page.",
    fix: "Report it at the package's issues, with the call that gave it: an answer should always be plain data. Meanwhile call the package's own function on the page.",
  },
};
