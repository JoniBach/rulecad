// versions. Input: { before, after }, each { object, sets?, js? }. Findings: versions.release at the level of the
// release it needs (major, minor or patch; none for no change), with its reasons as the text.
import { compare } from '@rulecad/versions';
import { resolve } from '@rulecad/variables';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ before, after }) => {
  const snap = (s) => ({
    object: s.object,
    entries: resolve(s.object, { sets: s.sets || {} }).entries,
    js: s.js ?? '',
  });
  const { kind, reasons } = compare(snap(before), snap(after));
  return [
    { level: kind ?? 'none', code: 'versions.release', text: reasons.map((r) => `${r.kind}: ${r.text}`).join('; ') },
  ];
};
