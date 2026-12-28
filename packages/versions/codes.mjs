// The codes @rulecad/versions's refusals carry, each with the levels it is given at ('refused' for an error that refuses
// the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/versions/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/versions's refusals carry, by code: the levels each is given at, what it means and what to do about
 * it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'versions.input': {
    levels: ['refused'],
    meaning:
      'A snapshot given to compare lacks its object, entries or js, or a version, a range or a kind of release is not written as one.',
    fix: "Give each snapshot as { object, entries, js }, a version as 1.2.0 and a range as ^1.2.0, ~1.2.0 or 1.2.0; the error's field says which was refused.",
  },
};
