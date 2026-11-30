// foot-load. Input: { fitting, at, reaction } for @rulecad/cad's feet (lib/fittings.mjs footFindings): fitting, a
// printed foot's fitting as an assembly item gives it ({ "kind": "levelling-foot", "profile": "2020-misumi-hfs5" });
// at, the beam's end it stands under ("z1.a"); reaction, what the frame's solve has the floor push up on that end, in
// N (down is -z). Findings: fitting.margin (and a castor plate's fitting.seat) as the check gives them, at the load the
// frame puts on the foot: pass within the margin asked, fail short of it.
import * as frames from '@rulecad/frames';
import { footFindings } from '../../../packages/cad/lib/fittings.mjs';

const MODELS = {
  foot: 'footModel',
  'levelling-foot': 'levellingFootModel',
  'castor-plate': 'castorPlateModel',
  'stacking-foot': 'stackingFootModel',
};

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ fitting, at, reaction }) => {
  const { kind, profile, ...o } = fitting,
    m = frames[MODELS[kind]](profile, o),
    [beam] = at.split('.');
  const s = { a: { items: [{ id: 'foot', fitting, at }] }, objects: [{ id: 'foot', fitting: m }] },
    six = { node: [0, 0, reaction, 0, 0, 0] },
    frame = {
      model: { beams: new Map([[beam, { id: beam, L: 400 }]]), nodeAt: () => 'node', down: [0, 0, -1] },
      results: [{ case: { label: 'as drawn' }, spring: { reactions: six }, rigid: { reactions: six } }],
    };
  const out = [];
  footFindings(s, (level, text, card, extra = {}) => out.push({ level, code: extra.code, text }), frame);
  return out;
};
