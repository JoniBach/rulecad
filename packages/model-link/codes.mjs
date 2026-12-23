// The codes @rulecad/model-link's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/model-link/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/model-link's findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'link.data': {
    levels: ['warn', 'fail'],
    meaning:
      "A model link's data, read field by field: a field the page does not know is left out with a warning (the link may come from a newer cad); a field of the wrong kind fails, naming its path.",
    fix: 'Make the link again with cad link from the design; for a warning, update the viewer to the version that made the link.',
  },
};
