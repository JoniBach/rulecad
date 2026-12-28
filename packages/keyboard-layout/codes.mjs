// The codes @rulecad/keyboard-layout's refusals carry, each with the levels it is given at ('refused' for an error that refuses
// the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/keyboard-layout/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/keyboard-layout's refusals carry, by code: the levels each is given at, what it means and what to do about
 * it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'layout.input': {
    levels: ['refused'],
    meaning:
      "A layout that cannot be read: no list of rows, a row or a key of the wrong kind, a key's width that is not a number above 0, or a gap that is not a number.",
    fix: 'Put right what the message names: widths and gaps are numbers in key units (1.5, not "1.5").',
  },
  'layout.kle': {
    levels: ['refused'],
    meaning: 'What fromKLE was given is not a layout from keyboard-layout-editor.com.',
    fix: "Paste the whole of the site's Raw data, or give its JSON download.",
  },
};
