// The codes @rulecad/shapes's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/shapes/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/shapes' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'engine.gap': {
    levels: ['refused'],
    meaning: "gap() was asked of the JSCAD engine: it needs the manifold engine's offsets.",
    fix: "Use ops('manifold'), with manifold-3d installed in the workspace.",
  },
  'engine.missing': {
    levels: ['refused'],
    meaning: 'The manifold engine was asked for, and manifold-3d is not installed, or is older than version 4.',
    fix: 'Run npm install manifold-3d@4 in the workspace, or use the JSCAD engine.',
  },
  'shapes.fit': {
    levels: ['refused'],
    meaning:
      'The sizes are sound one by one and do not go together: walls that leave no room, a head no wider than its hole.',
    fix: 'Change the size the refusal names, or the one the message sets it against.',
  },
  'shapes.input': {
    levels: ['refused'],
    meaning:
      'A size, name or option is missing, not a number, out of its range or not one of its names, or the wrong kind of thing was given.',
    fix: 'Give what the message asks, in the field it names.',
  },
};
