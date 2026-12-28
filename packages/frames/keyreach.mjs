// A blind join's hex key and its head: whether the key, put in through the access hole drilled across the beam its head
// sits in, reaches the head straight. cad's frame sizing (a join it would write) and the frame generators (a join they
// would make) ask the same question, as fasten.access does of a built frame. Units: mm.
import HEXKEY from '@rulecad/rules/hexkey.mjs';
import { beamModel } from './beam.mjs';
import { outline } from './profile.mjs';
import { refuse } from '@rulecad/fea';
import { rethrowUnloaded } from '@rulecad/fixings/internal';

const mm1 = (x) => String(+Number(x).toFixed(2));
const a = () => 'an'; // (a metric thread's name is said em: an M5, an M3)

// Where a line across a section (from p, along d) is in metal: the spans [t0, t1] along it, from the outline's loops
// (as @rulecad/frames' operations find a hole's walls)
function metalAlong(loops, p, d) {
  const ts = [];
  for (const loop of loops)
    for (let i = 0; i < loop.length; i++) {
      const q0 = loop[i],
        q1 = loop[(i + 1) % loop.length];
      const s0 = d[0] * (q0[1] - p[1]) - d[1] * (q0[0] - p[0]),
        s1 = d[0] * (q1[1] - p[1]) - d[1] * (q1[0] - p[0]);
      if (s0 > 0 === s1 > 0) continue;
      const k = s0 / (s0 - s1);
      ts.push((q0[0] + k * (q1[0] - q0[0]) - p[0]) * d[0] + (q0[1] + k * (q1[1] - q0[1]) - p[1]) * d[1]);
    }
  ts.sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i += 2) out.push([ts[i], ts[i + 1]]);
  return out;
}
const KEY_STRIPS = 16; // (lines across the key's width the section is looked along: its corners and between)

/**
 * Whether a blind join's hex key reaches its head straight, as fasten.access looks for it: the key comes in through
 * the access hole drilled across b from its far face (the hole @rulecad/frames drills for the join, to its own depth)
 * and on through b's section to the head under the near slot's lips. The section is the same all along the beam, so
 * any metal across the key's width (its corners', from the hexkey set) between the head's top and the hole's end, or
 * in the hole wider than the hole, stands in its way: a slot floor that slants down to a narrow groove (OpenBeam's)
 * keeps the key off the head. Null where it reaches, else why not.
 * @param {object} B b's beam model @param {object} place the place on b the head sits under @param {object} sl its slot
 * @param {string} thread the screw's thread @param {object} fx its button-head screw's model @param {string} bName b's profile, as said
 * @param {number | null} [corners] the key's width across its corners, mm (the kit's hexkey set's where not given)
 * @returns {string | null}
 */
export function blindKeyBlocked(B, place, sl, thread, fx, bName, corners = null) {
  const what = 'blindKeyBlocked';
  if (B?.kind !== 'beam') refuse('frames.kind', `${what}: give b's beam model (beamModel)`, { field: 'b', got: B });
  if (!(Array.isArray(place?.normal) && Array.isArray(place?.at)))
    refuse('frames.input', `${what}: place is a place on b's model (from its places)`, { field: 'place', got: place });
  if (!Number.isFinite(sl?.lip))
    refuse('frames.input', `${what}: give the place's slot, its model with lip (slotModel)`, {
      field: 'slot',
      got: sl,
    });
  if (!fx?.head) refuse('frames.kind', `${what}: give the screw's model (fixingModel)`, { field: 'screw', got: fx });
  const key = fx.head.key;
  if (!(key > 0)) return null;
  // the place across from it on the same line, as @rulecad/frames' blind join drills its access hole (on a face with
  // two slots, a 2040's, the one in line with the head's)
  const far = B.places.find(
    (q) =>
      Math.abs(q.normal[0] + place.normal[0]) < 1e-9 &&
      Math.abs(q.normal[1] + place.normal[1]) < 1e-9 &&
      Math.abs(place.normal[0] * (q.at[1] - place.at[1]) - place.normal[1] * (q.at[0] - place.at[0])) < 1e-6,
  );
  if (!far) return null; // (the join itself refuses a face with none across it)
  let op;
  try {
    op = beamModel(B.profile, {
      length: B.length,
      ops: [{ op: 'access', at: `${far.name}@${B.length / 2}`, thread, head: 'button', through: 'beam' }],
    }).ops.find((o) => o.op === 'access');
  } catch (failed) {
    rethrowUnloaded(failed);
    return null; // (an access hole that cannot be drilled is the join's own refusal, said when it is built)
  }
  const i = HEXKEY.rules.sizes.value.findIndex((s) => Math.abs(s - key) < 1e-6),
    radius = (corners ?? (i >= 0 ? HEXKEY.rules.corners.value[i] : key / Math.cos(Math.PI / 6))) / 2;
  const loops = outline(B.profile).loops,
    d = [-place.normal[0], -place.normal[1]],
    side = [place.normal[1], -place.normal[0]];
  // depths from b's near face, inward: the head's top, and where the access hole from the far face ends
  const T = Math.max(...loops.flat().map((q) => (q[0] - place.at[0]) * d[0] + (q[1] - place.at[1]) * d[1])),
    top = sl.lip + fx.head.height,
    holeEnd = T - op.depth,
    hole = op.diameter / 2;
  for (let k = 0; k <= KEY_STRIPS; k++) {
    const s = radius * ((2 * k) / KEY_STRIPS - 1),
      p = [place.at[0] + side[0] * s, place.at[1] + side[1] * s];
    for (const [t0, t1] of metalAlong(loops, p, d)) {
      const undrilled = t1 > top + 1e-3 && t0 < holeEnd - 1e-3,
        outsideHole = Math.abs(s) > hole + 1e-9 && t1 > Math.max(top, holeEnd) + 1e-3 && t0 < T - 1e-3;
      if (undrilled || outsideHole)
        return `a ${mm1(key)} mm hex key cannot reach ${a(thread)} ${thread} button head in ${bName}'s slot: ${
          undrilled
            ? `${bName}'s section stands in its way ${mm1(Math.max(t0, top) - top)} mm over the head, past the end of the Ø${mm1(op.diameter)} mm access hole`
            : `the key is ${mm1(2 * radius)} mm across its corners and the access hole Ø${mm1(op.diameter)} mm`
        }`;
    }
  }
  return null;
}
