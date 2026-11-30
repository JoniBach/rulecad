// frame-heat. Input: { air, built, beams } for @rulecad/cad's frame.heat (lib/frameheat.mjs): air and built, the air
// the frame runs in and was built in, in degrees C; beams, each { id, length, at, material, printed }, a beam along x
// from at [x, y, z] in mm, its material the name of a rule set of the kit (its figures read from that set), printed
// true where it is drawn printed. Findings: frame.heat as the check gives them: info with the growth (its text names
// each material's expansion), fail or warn for each printed part too near its plastic's softening point, pass where
// every printed part is well under it.
import { frameHeatChecks } from '../../../packages/cad/lib/frameheat.mjs';
import { peekRuleSet } from '../../../packages/cad/lib/rules.mjs';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ air, built = 20, beams }) => {
  const s = {
    a: { frame: { heat: { air, built } } },
    num: Number,
    parts: [],
    jointValues: {},
    motion: {
      joints: [],
      // each beam's place: its axis (the matrix's third column) along x, from its start
      items: beams.map((b) => [b.id, 0, 0, 1, b.at[0], 0, 1, 0, b.at[1], -1, 0, 0, b.at[2]]),
    },
    objects: beams.map((b) => ({
      id: b.id,
      beam: {
        length: b.length,
        printed: !!b.printed,
        material: { name: b.material, figures: peekRuleSet(b.material).rules },
      },
    })),
  };
  const out = [];
  frameHeatChecks(s, (level, text, card, extra = {}) => out.push({ level, code: extra.code, text }));
  return out;
};
