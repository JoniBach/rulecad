// The codes @rulecad/model-link's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/model-link/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/model-link's findings and refusals carry, by code: the levels each is given at, what it means and what to do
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
  'link.input': {
    levels: ['refused'],
    meaning:
      'A function that makes or writes a model was not given one: fromParts without its parts or their triangles, or stl or threemf without a model.',
    fix: 'Give fromParts [{ name, triangles }, …], and stl and threemf what fromTriangles, fromParts or decode gives; for triangles as they are, use stlFile([triangles]).',
  },
  'link.limit': {
    levels: ['refused'],
    meaning:
      "GitHub refused to send a short link's data: it answers a limited number of requests an hour from one internet connection.",
    fix: "Wait as long as the message says (the error's minutes, null where GitHub gave no time), then open the link again.",
  },
  'link.stl': {
    levels: ['refused'],
    meaning:
      "The bytes given to fromSTL are not an STL file: not text that reads as one, and not of the size a binary one's count of triangles gives (extra: how many bytes too many).",
    fix: 'Save the model as an STL again and check that the file copied whole; a 3MF, STEP or OBJ file has to be exported as STL first.',
  },
};
