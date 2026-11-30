// fitting-bracket. Input: { profile, ...options }, a printed corner bracket of @rulecad/frames as bracketModel takes it
// (other, face, otherFace, thread, nut, material, load). Findings: the bracket's own, as it sizes itself: fitting.size,
// fitting.screw (pass where a sold length fits both slot nuts, warn where none does), fitting.margin and the rest.
import { bracketModel } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ profile, ...o }) => bracketModel(profile, o).findings;
