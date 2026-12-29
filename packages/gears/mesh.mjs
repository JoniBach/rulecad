// How two gears mesh, as numbers (mesh): the centre distance they need, the ratio, the contact ratio, the room under the
// tips and the backlash, each with a finding. What differs from one kind of gear to the next (an outer gear, a ring, a
// rack) is read from the second gear's entry in GEAR_KINDS (kinds.mjs); what is here holds for any of them.
import { refuse } from '@rulecad/fea';
import { isNum, shown, fmt, handed, whole } from './checks.mjs';
import { gearModel, bevelModel } from './core.mjs';
import { kindOf } from './kinds.mjs';

const DEG = Math.PI / 180;

/**
 * A gear's numbers, as gearModel, internalModel and rackModel give them.
 * @typedef {import('./core.mjs').GearModel} GearModel
 */
/**
 * @typedef {object} MeshResult
 * @property {'external' | 'internal' | 'rack'} kind the second gear's kind
 * @property {number} centre the centre distance they need, mm (for a rack, the pinion's centre above its pitch line)
 * @property {number} ratio turns of the second for one of the first, negative when they turn opposite ways (for a
 *   rack, mm of rack for one turn of the pinion)
 * @property {number} contact the contact ratio, with the overlap ratio added for helical teeth given a width
 * @property {number} overlap the overlap ratio (0 for spur teeth, or with no width)
 * @property {number} thrust the axial push for each newton round the pitch circle (tan of the helix; 0 for a herringbone)
 * @property {number} pressureAngle the working pressure angle where they mesh, degrees
 * @property {number} clearance the least gap under a tip, mm
 * @property {number} backlash mm at the pitch circle
 * @property {string} text the ratio in words
 * @property {import('./finding-type.mjs').Finding[]} findings
 */

// What the stages below read of a pair: the gears, the second one's kind (K), the centre asked for, the one they need,
// where they are judged (at) and how a finding says so (where), and f, which adds a finding

// Teeth that can't mesh whatever the centre: of another size, pressure angle, helix or hand
function teethDiffer({ a, b, K, f }) {
  if (Math.abs(a.module - b.module) > 1e-9)
    f('fail', `modules differ (${a.module} and ${b.module} mm): teeth of different sizes don't mesh`, 'mesh.module');
  if (Math.abs(a.pressureAngle - b.pressureAngle) > 1e-9)
    f(
      'fail',
      `pressure angles differ (${a.pressureAngle}° and ${b.pressureAngle}°): the flanks don't roll on each other`,
      'mesh.pressure',
    );
  // Helical teeth: the same angle, opposite hands outside each other, the same hand on a ring or a rack
  const ha = a.helix ?? 0,
    hb = b.helix ?? 0;
  if (Math.abs(ha - hb) > 1e-9)
    return f('fail', `helix angles differ (${ha}° and ${hb}°): the teeth cross each other`, 'mesh.helix');
  if (!(ha > 0)) return;
  const hands = K.sameHand
    ? `a pinion and its ${K.mate} are of the same hand`
    : 'outer gears that mesh are of opposite hands';
  if ((a.hand === b.hand) !== K.sameHand) f('fail', `both are ${a.hand}-handed: ${hands}`, 'mesh.helix');
  if (!!a.herringbone !== !!b.herringbone) f('fail', 'a herringbone meshes only with a herringbone', 'mesh.helix');
}

// The overlap ratio: how far a tooth's own twist carries the contact on across the width (εβ = b tan β / π m, each
// half of a herringbone on its own)
function overlapOf(a, width) {
  if (!(a.helix > 0) || width === undefined) return 0;
  return ((a.herringbone ? width / 2 : width) * Math.tan(a.helix * DEG)) / (Math.PI * a.module);
}

// The contact ratio's finding. It is judged on the path across the teeth: a helical's twist carries on a contact that
// is there, it makes none
function judgeContact({ f, at, need, given, where }, { path, crowded, contact, overlap }) {
  const values = { contact, centre: at },
    say = (level, text) => f(level, text, 'mesh.contact', values),
    here = where || ` at ${fmt(at, 3)} mm`,
    ratio = `contact ratio ${fmt(contact)}`;
  if (crowded) {
    const why =
      at > 0
        ? "the gears' base circles overlap, so the teeth can't roll on each other"
        : 'the distance between them has to be above 0';
    say('fail', `the axes are too close${here}: ${why}, and they jam: bring the axes to ${fmt(need, 3)} mm`);
  } else if (!(path > 0))
    say(
      'fail',
      `the teeth don't reach each other${here}: no pair ever takes up the drive, and the gears slip round: ` +
        `bring the axes to ${fmt(need, 3)} mm`,
    );
  else if (contact < 1)
    say(
      'fail',
      `${ratio}${where}: under 1, a pair of teeth lets go before the next takes up, and the drive jumps: ` +
        `${given && at > need ? `bring the axes closer, to ${fmt(need, 3)} mm, or ` : ''}more teeth, or a longer addendum`,
    );
  else if (contact < 1.2)
    say('warn', `${ratio}${where}: under 1.2 the drive is rough, and a printed tooth's errors can make it jump`);
  else {
    const split = overlap ? ` (${fmt(contact - overlap)} across the teeth and ${fmt(overlap)} along their twist)` : '';
    say('pass', `${ratio}${split}${where}: ${fmt(contact)} pairs of teeth share the load on average`);
  }
}

// How much to take off the tips to give back the room they were drawn with, in modules for each gear (cut: the addenda
// that leaves), and in words. ISO 21771 and KHK shorten each tip by (x1 + x2 − y) modules, y being how far the shift
// moved the centre
function shortening({ a, b }, room, drawn, names) {
  const addenda = [a.rack.addendum, b.rack.addendum],
    short = room.map((x) => Math.max(0, drawn - x) / a.module),
    cut = short.map((k, i) => +(addenda[i] - k).toFixed(3));
  if (!short.some((k) => k > 1e-3)) return { cut, says: '' };
  const whose = short.every((k) => k > 1e-3) ? "both gears' tips" : names[short[0] > 1e-3 ? 0 : 1],
    each = short
      .map((k, i) => (k > 1e-3 ? `addendum: ${cut[i]} on ${i ? 'the second' : 'the first'}` : ''))
      .filter(Boolean)
      .join(', ');
  const back = `to give back the ${fmt(drawn, 3)} mm of room they were drawn with`;
  return { cut, says: `shorten ${whose} ${back} (${each}), or less profile shift` };
}

// The room under each tip, where the axes are: the centre distance less one gear's tip and the other's root. Profile
// shift pushes the tips out and the gears apart by less than it pushes the tips, so a shifted pair loses the 0.25 module
// it was drawn with. The tips are drawn full, as each gear is drawn without its mate, so this says how much to take off.
// Gives the least of the two
function judgeTips(pair) {
  const { a, b, K, f, at, need, where } = pair,
    m = a.module,
    clear = K.room(a, b, at),
    least = Math.min(...clear),
    drawn = m * (a.rack.dedendum - a.rack.addendum),
    names = ["the first gear's tips", `the ${K.mate}'s tips`],
    worst = names[clear[0] <= clear[1] ? 0 : 1];
  // The shortening is reckoned where the gears belong: axes set tighter than that (outer gears or a rack closer, a
  // pinion further out in its ring) want moving back, not shorter tips; at a looser centre, the room there
  const tighter = -looser(pair, at) > 0.005,
    { cut, says } = shortening(pair, tighter ? clear.map((x) => x + Math.abs(need - at)) : clear, drawn, names);
  const advice = tighter ? `${K.apart(fmt(need, 3))}${says ? `, and ${says}` : ''}` : says || 'less profile shift';
  const say = (level, text) => f(level, text, 'mesh.tipClearance', { clearance: least, centre: at, addendum: cut });
  if (least < 0)
    say(
      'fail',
      `${worst} reach ${fmt(-least, 3)} mm into the mate's roots${where || ` at ${fmt(at, 3)} mm`}: ` +
        `the teeth jam: ${advice}`,
    );
  else if (least < 0.1 * m)
    say(
      'warn',
      `${fmt(least, 3)} mm of room under ${worst}${where} (drawn with ${fmt(drawn, 3)}): ` +
        `a print that comes out a little fat rubs there: ${advice}`,
    );
  else say('pass', `${fmt(least, 3)} mm of room under the tips${where}`);
  return least;
}

// How much looser than they need the axes are at a distance, mm: further apart for outer gears and a rack; for a pinion
// in a ring, nearer the ring's centre
const looser = ({ K, need }, at) => (K.side < 0 ? need - at : at - need);

// Whether a pinion's tips foul its ring's as they leave (the kind's fouls: only a ring's can)
function judgeFouling({ a, b, K, f, at, where }, angle) {
  const fouls = K.fouls(a, b, at, angle);
  if (!fouls) return;
  const { margin, play } = fouls,
    r = b.pitch / 2,
    mm = (x) => fmt(x * r, 3),
    gap = b.teeth - a.teeth;
  const say = (level, text) => f(level, text, 'mesh.interference', { gap, margin: margin * r, play: play * r });
  if (margin + play < 0)
    say(
      'fail',
      `the pinion's tips foul the ring's as they leave (${mm(-(margin + play))} mm of overlap at the ring's pitch ` +
        `circle, with the backlash${where}): a ring of ${gap} teeth more than its pinion is too close for these ` +
        'teeth: more teeth on the ring, fewer on the pinion, or shift the ring out (a positive shift)',
    );
  else if (margin < 0)
    say(
      'warn',
      `the pinion's tips clear the ring's as they leave by the backlash alone (${mm(margin + play)} mm at the ring's ` +
        `pitch circle${where}): teeth that print a little fat foul; check the pair with contact()`,
    );
  else
    say(
      'pass',
      `the pinion's tips clear the ring's as they leave, by ${mm(margin)} mm at the ring's pitch circle with no backlash`,
    );
}

// The backlash, mm at the pitch circle, and what a centre given does to it: angle, the working pressure angle where the
// gears need to be
function judgeCentre(pair, centre, angle) {
  const { a, b, K, f, need } = pair,
    own = a.backlash / 2 + b.backlash / 2;
  if (centre === undefined) return own;
  const off = looser(pair, centre),
    apart = Math.abs(centre - need),
    by = fmt(apart, 3),
    needs = fmt(need, 3);
  // looser opens a gap along the line of action of 2 Δa sin αw, which is 2 Δa tan αw round the pitch circle
  const backlash = own + 2 * off * Math.tan(angle);
  // tighter eats the backlash (2 Δa tan αw of it) and the clearance under the tips (0.25 m); past either, the teeth jam
  const deep = Math.min(a.rack.dedendum, b.rack?.dedendum ?? a.rack.dedendum),
    tall = Math.max(a.rack.addendum, b.rack?.addendum ?? a.rack.addendum),
    tipRoom = a.module * (deep - tall) + off;
  const say = (level, text) => f(level, text, 'mesh.centre', { centre, need });
  if (backlash < 0 || tipRoom < 0) {
    const why = backlash < 0 ? `more than their ${fmt(own, 2)} mm of backlash allows` : 'the tips reach the roots';
    say('fail', `${K.tight(by, needs)}: ${why}, and the teeth jam`);
  } else if (off < -0.005 && backlash < 0.05)
    say('warn', `${K.tight(by, needs)}: ${fmt(backlash, 3)} mm of play left, tight enough to bind as printed`);
  else if (backlash > 0.4)
    say('warn', `${K.loose(by, needs)}: ${fmt(backlash, 2)} mm of backlash, loose enough to knock`);
  else {
    const as =
      apart > 0.005
        ? `${by} mm ${centre > need ? 'further apart' : 'closer'} than the ${needs} they need`
        : 'as they need';
    say('pass', `centre distance ${fmt(centre, 3)} mm, ${as}: ${fmt(backlash, 2)} mm of backlash`);
  }
  return backlash;
}

/**
 * How two gears mesh: the centre distance they need (with their profile shifts), the ratio (turns of b for one of a,
 * negative when they turn opposite ways; for a rack, mm for one turn of the pinion), the contact ratio (how many teeth
 * share the load on average: under 1 the drive jumps, under 1.2 it is rough), and findings. Give `centre` (mm) to have
 * a centre distance checked: closer than needed jams the teeth, further adds backlash.
 * Give `width` (mm, the face width) for a helical pair's overlap ratio, added to the contact ratio.
 * @param {GearModel} a @param {GearModel} b @param {{ centre?: number, width?: number }} [o]
 * @returns {MeshResult}
 */
export function mesh(a, b, o = {}) {
  const { centre, width } = handed('mesh', 'o', o);
  const A = kindOf(a),
    K = kindOf(b);
  for (const [k, g, kind] of [
    ['a', a, A],
    ['b', b, K],
  ])
    if (!kind)
      refuse('gears.kind', `mesh: ${k} is a gear's model (gearModel, internalModel or rackModel), not ${shown(g)}`, {
        field: k,
        got: g,
      });
  if (!A.drives && !K.drives)
    refuse('gears.kind', `mesh: a ${a.kind} and a ${b.kind} don't mesh: one of them is an outer gear`, {
      field: 'b',
      got: b,
    });
  if (!A.drives) {
    // the outer gear first, and the ratio turned back
    const r = mesh(b, a, { centre, width });
    return { ...r, ratio: A.rack ? r.ratio : 1 / r.ratio };
  }
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  teethDiffer({ a, b, K, f });
  if (centre !== undefined && !isNum(centre))
    refuse('gears.input', `mesh: centre is a distance in mm (got ${shown(centre)})`, { field: 'centre', got: centre });
  const { need, ratio, angle } = K.meets(a, b);
  // Everything from here is judged where the axes are: at the centre given, or else at the one they need. Apart from
  // their nominal place the gears roll on new pitch circles at a new working pressure angle, cos αw = (rb1 ± rb2) / a
  // (the line of action stays tangent to both base circles), and the path of contact, cut by the two tip circles,
  // shortens: a 20 and 40 tooth pair at module 1 has a contact ratio of 1.63 at its 30 mm and 0.74 at 31 mm.
  const at = centre ?? need,
    given = centre !== undefined && Math.abs(centre - need) > 0.005,
    where = given ? ` at the ${fmt(at, 3)} mm centre given (${fmt(need, 3)} mm is where they mesh as drawn)` : '',
    pair = { a, b, K, f, need, at, given, where };
  const rolls = K.rolls(a, b, at),
    overlap = overlapOf(a, width),
    contact = rolls.path / (Math.PI * a.module * Math.cos(a.pressureAngle * DEG)) + overlap;
  // (axes at or past each other can't roll either, whatever the kind)
  judgeContact(pair, { path: rolls.path, crowded: rolls.crowded || !(at > 0), contact, overlap });
  const clearance = judgeTips(pair);
  judgeFouling(pair, rolls.angle);
  const backlash = judgeCentre(pair, centre, angle);
  return {
    kind: b.kind,
    centre: need,
    ratio,
    contact,
    overlap,
    thrust: a.herringbone || !a.helix ? 0 : Math.tan(a.helix * DEG),
    pressureAngle: rolls.angle / DEG,
    clearance,
    backlash,
    text: K.turns(a, b, ratio),
    findings: out,
  };
}

/**
 * How two bevel gears mesh: turns of b for one of a, the cone angles (they add to the shaft angle), and the contact
 * ratio of their back cones' equivalent spur gears (Tredgold). @param {object} a @param {object} b the gears' parameters
 */
export function bevelMesh(a, b) {
  handed('bevelMesh', 'a', a, "give each gear's parameters as an object ({ module, teeth, … })");
  handed('bevelMesh', 'b', b, "give each gear's parameters as an object ({ module, teeth, … })");
  whole('bevelModel', 'teeth', b.teeth, 6); // (else a's model would refuse it as its mate, a name nobody gave)
  const ga = bevelModel({ ...a, mate: b.teeth }),
    gb = bevelModel({ ...b, mate: a.teeth });
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  if (Math.abs(ga.shaftAngle - gb.shaftAngle) > 1e-9)
    f('fail', `shaft angles differ (${ga.shaftAngle}° and ${gb.shaftAngle}°)`, 'mesh.bevel');
  const virtual = (g) =>
    gearModel({
      module: g.module,
      teeth: Math.max(6, Math.round(g.virtualTeeth)),
      shift: Math.max(g.shift, 0),
      pressureAngle: g.pressureAngle,
    });
  const back = mesh(virtual(ga), virtual(gb));
  for (const x of back.findings) out.push({ ...x, text: `on the back cones: ${x.text}` });
  return {
    ratio: ga.teeth / gb.teeth,
    pitchAngles: [ga.pitchAngle, gb.pitchAngle],
    coneDistance: ga.coneDistance,
    contact: back.contact,
    findings: out,
  };
}
