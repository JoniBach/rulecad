// A lamina's mechanism: the one object lamina() hands from stage to stage (lamina.mjs). readSpec makes it from the
// spec: the figures every stage reads (the height, the printer's gap, the material, how closely the checks look), the
// findings so far and the one way to add to them. Each later stage adds what it works out to the same object:
//   layout.mjs      the parts at rest (the ground, the bodies, each flexure placed), the pins and the seats, the tree
//   motion.mjs      how the joints move the parts, the followers solved, a path walked between two sets of travels
//   rest.mjs        the checks at rest: thin arms, the curves' seats, what prints fused
//   kinematics.mjs  the sequence and the states walked, the latches, the energy stored
//   strain.mjs      each flexure's strain, its finite-element peak and its hard stop
//   behaviour.mjs   the physics: the mechanism solved as it would behave, and what that says
//   print3d.mjs     the print in 3D: straps, guides, pins and the solid
//   frames.mjs      the frames for an animation, and the room each moving part needs in them
//   bodies.mjs      each rigid body's strength under what pushes on it
//   lamina.mjs      the pipeline itself, and resultOf: what lamina() hands back, made from the mechanism
// The stages are exported for a future editor that shows each step; they are internal to the package, not part of
// what a design may rely on (lamina() is). Units: mm, N, degrees.

import { material as asMaterial, refuse } from '@rulecad/fea';
import * as flexures from './core.mjs';
import { timer } from './cache.mjs';

// A finding's at is a point, as everywhere in the kit: a box given as at becomes box, with at its middle; a pair of
// points, the two places something comes near itself, becomes between, with at halfway
function where(x) {
  const at = x.at;
  if (at && typeof at === 'object' && !Array.isArray(at) && at.lo && at.hi)
    return { ...x, at: at.lo.map((v, k) => (v + at.hi[k]) / 2), box: at };
  if (Array.isArray(at) && at.length === 2 && Array.isArray(at[0]) && Array.isArray(at[1]))
    return { ...x, at: at[0].map((v, k) => (v + at[1][k]) / 2), between: at };
  return x;
}

/**
 * The mechanism's spec as every later stage reads it: the figures checked and worked out, and the findings begun
 * (the material's strain limit, said as what it covers). @internal: a stage of lamina(), for an editor that shows
 * each step; not part of the package's public names.
 * @param {object} spec lamina()'s spec, less a flood (flooded.mjs takes that first)
 * @returns {object} the mechanism: spec, height, gap, printer, material, wall, slack, steps, stepMost, mu (the
 *   friction each check takes), kinematic, kinematicSpec, findings, f (adds a finding), mark (the stage timer)
 */
export function readSpec(spec) {
  const mark = timer(
    spec.groundRounded
      ? spec.bridges === undefined && spec.fire === undefined
        ? 'lamina (flood probe)'
        : 'lamina (flooded)'
      : 'lamina',
  );
  const { height, gap, printer } = spec,
    material = asMaterial(spec.material), // (a rule set's { modulus }, or the rule set itself, read as { E })
    slack = spec.check?.slack ?? gap / 10,
    steps = spec.check?.steps ?? 8,
    stepMost = spec.check?.step ?? 0.25;
  // Friction, taken the cautious way for each question: what must move is checked sticky (a ramp must still push its
  // follower aside at `pass`), what must hold is checked slippery (a catch must still jam at `hold`). Give over push past
  // 1 / μ and a contact jams: the push is within the friction angle of the face's normal.
  const mu = {
    pass: 0.5,
    hold: 0.1,
    ...(typeof spec.check?.friction === 'number'
      ? { pass: spec.check.friction, hold: spec.check.friction }
      : spec.check?.friction),
  };
  const findings = [],
    f = (level, text, code, extra = {}) => findings.push({ level, text, code, ...where(extra) });
  if (!(height > 0) || !(gap > 0) || !material?.E || !material?.strainLimit)
    refuse('lamina.input', 'a lamina needs height, gap and material ({ E, strainLimit })', {
      field: !(height > 0) ? 'height' : !(gap > 0) ? 'gap' : 'material',
      got: !(height > 0) ? height : !(gap > 0) ? gap : material,
    });
  flexures.materialOf('lamina', material); // a limit given as a percent, or a modulus in GPa, refused by name
  // the printer's figures, numbers worked out: one still written as a rule ('line * 2') is refused by name
  const wall = printer
    ? flexures.printerOf('lamina', printer, { code: 'lamina.printer', also: ['fit', 'support_gap', 'bridge'] }).wall
    : null;
  f(
    'info',
    `the strain limit (${+(material.strainLimit * 100).toFixed(2)}%${material.name ? ` for ${material.name}` : ''}) is for a flexure bent and held: no fatigue over many cycles and no creep under a steady load are modelled, so a part that flexes thousands of times or stays loaded wants a lower one, or a test print`,
    'lamina.limit',
    { limit: material.strainLimit },
  );
  // The mechanism in the plane: what the kinematic and the frame stages are made from. Nothing of the 3D (straps,
  // guides, the finish) or the physics is part of them
  const kinematicSpec = {
    ...spec,
    bridges: undefined,
    guides: undefined,
    finish: undefined,
    fire: undefined,
    physics: undefined,
    flood: undefined,
    grips: undefined,
    fixtures: undefined,
  };
  return {
    spec,
    mark,
    height,
    gap,
    printer,
    material,
    wall,
    slack,
    steps,
    stepMost,
    mu,
    findings,
    f,
    kinematic: spec.kinematic !== false, // false: the physics alone says how it moves (contact pushing a follower both ways, a cam)
    kinematicSpec,
    fire: spec.fire, // (the state a design fires from, as bodies.mjs reads it)
  };
}
