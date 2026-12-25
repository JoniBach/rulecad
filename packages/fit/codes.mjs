// The codes @rulecad/fit's refusals carry, each with the levels it is given at ('refused' for an error that refuses
// the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/fit/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/fit's refusals carry, by code: the levels each is given at, what it means and what to do about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'fit.input': {
    levels: ['refused'],
    meaning:
      'What was given cannot be measured: a mesh that is not a list of faces or has none, a face that is not three or more [x, y, z] corners of numbers, a reach that is not above 0 mm, or a point that is not [x, y, z].',
    fix: "Give each mesh as a solid's faces ([[x, y, z], …] each) and the reach in mm; the error's field says which was refused.",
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
