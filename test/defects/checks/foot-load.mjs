// foot-load. Input: { fitting, at, reaction, push } for @rulecad/cad's feet (lib/fittings.mjs footFindings): fitting, a
// printed foot's fitting as an assembly item gives it ({ "kind": "levelling-foot", "profile": "2020-misumi-hfs5" });
// at, the beam's end it stands under ("z1.a"); reaction, what the frame's solve has the floor push up on that end
// under its weight and loads, in N (down is -z); push (optional), what frame.rack's side push at the top alone adds to
// it there, in N, either way. Findings: fitting.margin (and a castor plate's fitting.seat) as the check gives them, at
// the load the frame puts on the foot, pushed or not: pass within the margin asked, fail short of it.
import * as frames from '@rulecad/frames';
import { footFindings } from '../../../packages/cad/lib/fittings.mjs';

const MODELS = {
  foot: 'footModel',
  'levelling-foot': 'levellingFootModel',
  'castor-plate': 'castorPlateModel',
  'stacking-foot': 'stackingFootModel',
};

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ fitting, at, reaction, push }) => {
  const { kind, profile, ...o } = fitting,
    m = frames[MODELS[kind]](profile, o),
    [beam] = at.split('.');
  const s = { a: { items: [{ id: 'foot', fitting, at }] }, objects: [{ id: 'foot', fitting: m }] },
    six = { node: [0, 0, reaction, 0, 0, 0] },
    pushed = { node: [0, 0, push ?? 0, 0, 0, 0] },
    b = { id: beam, L: 400 },
    frame = {
      model: {
        beams: new Map([[beam, b]]),
        nodeAt: () => 'node',
        down: [0, 0, -1],
        feet: new Map([['foot', { where: at, beam: b, z: 0, by: 'address' }]]),
      },
      results: [{ case: { label: 'as drawn' }, spring: { reactions: six }, rigid: { reactions: six } }],
      pushes:
        push != null
          ? [
              {
                name: 'along x',
                F: 20,
                loadFrom: 'frame.push, an estimate',
                tips: false,
                spring: { reactions: pushed },
                rigid: { reactions: pushed },
              },
            ]
          : [],
    };
  const out = [];
  footFindings(s, (level, text, card, extra = {}) => out.push({ level, code: extra.code, text }), frame);
  return out;
};
