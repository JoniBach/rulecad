// The words of the frame check's frame.solve finding (check.mjs, @rulecad/frames/check): what the frame is solved as,
// held where, under what, and what it leaves out. Each clause is its own small function of plain data, which gives one clause (or
// nothing, where it has nothing to say), and solveText joins them in their order. A clause that says something starts
// with its own joining words (", ", " and ", ". "), so the sentence reads the same whichever clauses are there.
// Nothing here reads a file or solves anything: cad's test/frame-text.test.mjs calls each clause alone.

/** A number to at most `d` places, with no trailing zeros: 1.5, not 1.500 @param {number} x @param {number} [d] */
export const n3 = (x, d = 3) => String(+Number(x).toFixed(d));
const plural = (n) => (n > 1 ? 's' : '');
/** A list in words: "a", "a and b", "a, b and c" @param {string[]} xs */
export const andList = (xs) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? '');

/**
 * The opening: how many beams and nodes, and each support with how it holds and why it is there.
 * @param {{ beams: number, nodes: number, supports: { where: string, how: string, why: string }[] }} x
 */
export function solvedAs({ beams, nodes, supports }) {
  const held = supports.map((x) => `${x.where} (${x.how}, ${x.why})`).join(', ');
  return `the frame is solved as ${beams} beam${plural(beams)} on ${nodes} nodes, held at ${held}, under its own weight`;
}

/** The items mounted on the frame, counted once each however many places carry them @param {{ id: string }[]} carried */
export function itemsClause(carried) {
  const n = new Set(carried.map((c) => c.id)).size;
  return carried.length ? `, ${n} item${plural(n)} mounted on it` : '';
}

/** The assembly's loads that are masses on the frame @param {number} loads how many */
export function loadsClause(loads) {
  return loads ? ` and ${loads} load${plural(loads)}` : '';
}

/**
 * A joint's load (a force on a slide, a torque on a hinge, a belt's push, a motor's reaction), each carried into the
 * beam its joint is mounted on, one way and then the other.
 * @param {{ value: number, unit: string, joint: { id: string }, belt?: object | null, motor?: string, note?: string | null,
 *   mount: { beam: { id: string } } }[]} onJoints
 */
export function jointLoadsClause(onJoints) {
  if (!onJoints.length) return '';
  const each = onJoints.map(
      (x) => `${n3(x.value, 3)} ${x.unit} on ${x.joint.id}${x.belt || x.motor ? ` (${x.note})` : ''}`,
    ),
    into = [...new Set(onJoints.map((x) => x.mount.beam.id))],
    through = onJoints.length > 1 ? 'their joints, each' : 'its joint,';
  return `, with ${each.join(', ')} carried into ${into.join(', ')} through ${through} one way and then the other`;
}

/**
 * A motor stalled against its joint's stop, once for each motor and joint whatever the end.
 * @param {{ motor: string, joint: { id: string }, value: number, unit: string, hold: number,
 *   motorMount: { beam: { id: string } } }[]} stalls
 */
export function stallsClause(stalls) {
  if (!stalls.length) return '';
  const once = [...new Map(stalls.map((x) => [`${x.motor} ${x.joint.id}`, x])).values()];
  const said = once.map(
    (x) =>
      `${x.motor} stalled against ${x.joint.id}'s stop at each end of its travel (${n3(x.value, 3)} ${x.unit} ` +
      `from its ${n3(x.hold, 3)} N m holding torque, on the stop and back on its mount on ${x.motorMount.beam.id})`,
  );
  return `, and ${said.join(', ')}`;
}

/**
 * The poses it is solved in, the joints swept together and how, and the cases where joint loads or stalls add them.
 * @param {{ poses: number, cases: number, together: { joints: string[], how: string | null }, both: boolean }} x
 *   `both`: whether there are joint loads or stalls, which make cases of the poses
 */
export function posesClause({ poses, cases, together, both }) {
  const swept = together.how ? ` (${together.joints.join(', ')} each swept and then together: ${together.how})` : '';
  return `, in ${poses} pose${plural(poses)}${swept}${both ? ` (${cases} cases)` : ''}`;
}

/**
 * What the joins' springs rest on, and how many are an estimate.
 * @param {string} restsJoins the joins' springs counted by kind, or "no joins" @param {number} estimates how many
 */
export function joinsClause(restsJoins, estimates) {
  const est = estimates
    ? `, ${estimates} of them an estimate until the joint rig (issue 264) measures it, ` +
      'so each figure is given with the joins rigid too'
    : '';
  return `; ${restsJoins}${est}`;
}

/**
 * Each beam riding a moving joint, its weight on the frame and how it is shared where it lies on two beams.
 * @param {{ id: string, joint: string | null, kg: number, on: { beam: string, share: number }[] }[]} riding
 */
export function ridingClause(riding) {
  if (!riding.length) return '';
  const one = (x) => {
    const where =
      x.on.length > 1
        ? `, shared as it lies: ${x.on.map((q) => `${n3(q.share * 100, 0)}% on ${q.beam}`).join(', ')}`
        : `, all of it on ${x.on[0].beam}, the beam its joint is on`;
    return `${x.id} rides on ${x.joint}, its ${n3(x.kg, 3)} kg weighed on the frame${where}`;
  };
  return `. ${riding.map(one).join('; ')}`;
}

/** Each panel taken as a shear web on its bay @param {{ id: string, k: number, clips: number }[]} webs */
export function websClause(webs) {
  if (!webs.length) return '';
  const one = (w) =>
    `${w.id} is a shear web on its bay, ${n3(w.k, 0)} N/mm along its diagonal (${w.clips} clips, their grip an estimate)`;
  return `. ${webs.map(one).join('; ')}`;
}

/** Each panel lying on beams that make no bay @param {{ id: string, beams: string[], kg: number }[]} laid */
export function laidClause(laid) {
  if (!laid.length) return '';
  const one = (p) =>
    `${p.id} lies on ${p.beams.join(', ')}, which are not joined round it as a bay: ` +
    `its ${n3(p.kg, 3)} kg is spread along them, and it is no shear web`;
  return `. ${laid.map(one).join('; ')}`;
}

/**
 * A way the frame is free that nothing holds and its loads do not move it, held for the solve.
 * @param {boolean} held whether there is one @param {string} heldSaid how it moves, in words
 */
export function freeClause(held, heldSaid) {
  if (!held) return '';
  return (
    `. Nothing holds it one way: ${heldSaid}, with nothing resisting. Its loads do not move it that way, so it is ` +
    'held there for the sag and the stresses; its modes and buckling count it free (frame.frequency, ' +
    'frame.buckling), and a push that way finds it free (frame.rack). Hold it with "frame": { "supports" } fixed ' +
    'or resting, or join it into a box'
  );
}

/**
 * What the solve leaves out: beams no support holds, what they carry, what is on no beam, what has no mass.
 * @param {{ left: string[], off: { id: string, on: string }[], loose: string[], unknown: string[] }} x
 */
export function leftOutClause({ left, off, loose, unknown }) {
  return [
    left.length ? `. Left out: ${left.join(', ')} (not held by a support through joins)` : '',
    off.length
      ? `. Not weighed on the frame, as the beam carrying it is left out: ${off.map((x) => `${x.id} (on ${x.on})`).join(', ')}`
      : '',
    loose.length ? `. Not on a beam, so not weighed on the frame: ${loose.join(', ')}` : '',
    unknown.length ? `. No mass known for ${unknown.join(', ')}` : '',
  ].join('');
}

const NOTHING_SAYS = 'nothing says where it is held (no feet, no "frame": { "supports" })';
const GIVE_FEET = 'Give it feet, or say how it is held in "frame": { "supports" }';

/**
 * Supports guessed, nothing in the assembly saying where it is held: changed from pinned where pinned would leave it
 * free (`guess`), or left pinned on its lowest ends (`guessedOnly`).
 * @param {{ guess: boolean, guessSaid: string, guessHeld: string, pinnedGuess: string[], guessedOnly: boolean }} x
 */
export function guessClause({ guess, guessSaid, guessHeld, pinnedGuess, guessedOnly }) {
  if (guess) {
    const pinned = pinnedGuess.length ? ` (${andList(pinnedGuess)} pinned, a guess too)` : '';
    return (
      `. Its supports are guessed: ${NOTHING_SAYS}, and on its lowest ends pinned, as a foot stands on a floor, ` +
      `nothing would hold it: ${guessSaid}. So it is solved with ${guessHeld}${pinned}, and every sag, rack, ` +
      'buckling and frequency figure rests on those ends held from turning, which nothing in the assembly gives. ' +
      GIVE_FEET
    );
  }
  if (guessedOnly)
    return (
      `. Its supports are guessed: ${NOTHING_SAYS}, so it stands on its lowest ends, ${andList(pinnedGuess)}, ` +
      `pinned, as feet stand on a floor, and every figure rests on that. ${GIVE_FEET}`
    );
  return '';
}

/**
 * frame.solve's text: its clauses in order, from the frame model (frameModelOf's) and what frameChecks worked out of
 * its solve.
 * @param {object} fm frameModelOf's
 * @param {{ restsJoins: string, estimates: number, held: boolean, heldSaid: string, guess: boolean, guessSaid: string,
 *   guessHeld: string, pinnedGuess: string[], guessedOnly: boolean }} said
 * @returns {string}
 */
export function solveText(fm, said) {
  return [
    solvedAs({ beams: fm.beams.size, nodes: Object.keys(fm.nodes).length, supports: fm.supports }),
    itemsClause(fm.carried),
    loadsClause(fm.loads.length),
    jointLoadsClause(fm.onJoints),
    stallsClause(fm.stalls),
    posesClause({
      poses: fm.poses.length,
      cases: fm.cases.length,
      together: fm.together,
      both: fm.onJoints.length > 0 || fm.stalls.length > 0,
    }),
    joinsClause(said.restsJoins, said.estimates),
    ridingClause(fm.riding),
    websClause(fm.webs),
    laidClause(fm.laid),
    freeClause(said.held, said.heldSaid),
    leftOutClause(fm),
    guessClause(said),
  ].join('');
}
