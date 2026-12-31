// The frames inside an assembly, each judged by the checks it gets by itself (issue #1181). An assembly's own checks
// solve the frame of its own beams and joins; one inside another assembly was solved by nobody, so a frame that fails
// by itself passed as part of a whole. Each is checked here as its own file has it: under its own loads and held where
// that file holds it (or, where that says nothing, at its lowest ends). What the whole puts on it is not in that file,
// so it is not guessed at, and is said not to be in it (frame.inside).
import { jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { framesInside } from './beams.mjs';
import { isFrame } from './framecheck.mjs';
import { insideSaid, insideNames } from './framebuild.mjs';
import { mm2 as mm, reason } from './helpers.mjs';

/** @typedef {import('../finding-type.mjs').Finding} Finding */

// What the whole judges of every part in it, whatever assembly each is in: its one cut list with its own marks, what is
// printed and the estimates it rests on. A frame's own share of these would only be said twice
const OF_THE_WHOLE = ['frame.cut', 'mass.parts', 'rules.estimate'];
// What a foot is judged on at the load on it: the whole has none for a foot of a frame inside, whose own solve does
const AT_LOAD = ['fitting.margin', 'fitting.seat'];
const LEANS = 1; // degrees a frame may stand off the way its own file has it before that is said

// The frames inside, those alike together: one file with no values set from outside is one frame wherever it is, and
// so are copies built as one
function alikeInside(s) {
  const by = new Map();
  for (const x of framesInside(s, isFrame)) {
    const key = x.set ? x.s : x.ref;
    if (by.has(key)) by.get(key).items.push(x);
    else by.set(key, { items: [x], assembly: x.ref, set: x.set, s: x.s });
  }
  return [...by.values()];
}

// How far a frame inside stands from the way its own file has it, in degrees: between the way gravity pulls here, seen
// from the frame, and the way it pulls there. The most over the whole's poses, with that pose's name
function leanOf(s, id) {
  const down = (g) => {
      const [x, y, z] = g ?? [0, 0, -1],
        l = Math.hypot(x, y, z);
      return [x / l, y / l, z / l];
    },
    here = down(s.motion.gravity);
  let most = { degrees: 0, pose: null };
  for (const pose of [s.motion.pose, ...Object.keys(s.motion.poses ?? {})]) {
    const x = framesInside({ ...s, jointValues: jointValues(s.motion, pose ?? undefined) }, isFrame).find(
        (q) => q.id === id,
      ),
      W = x.places.reduce(mul),
      there = down(x.s.motion.gravity);
    // (the frame's own way down, turned as the frame is)
    const d = [0, 1, 2].reduce((t, k) => t + here[k] * [0, 1, 2].reduce((u, c) => u + W[4 * k + c] * there[c], 0), 0),
      degrees = (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
    if (degrees > most.degrees + 1e-6) most = { degrees, pose: pose ?? null };
  }
  return most;
}

// A place in the frame's own coordinates, where that is in the whole's
const placeBy = (W) => {
  const point = (p) =>
    [0, 1, 2].map((r) => +(W[4 * r] * p[0] + W[4 * r + 1] * p[1] + W[4 * r + 2] * p[2] + W[4 * r + 3]).toFixed(3));
  const box = ({ lo, hi }) => {
    const at = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => point([0, 1, 2].map((k) => ((i >> k) & 1 ? hi[k] : lo[k]))));
    return {
      lo: [0, 1, 2].map((k) => Math.min(...at.map((p) => p[k]))),
      hi: [0, 1, 2].map((k) => Math.max(...at.map((p) => p[k]))),
    };
  };
  return (x) => ({
    ...(x.at ? { at: point(x.at) } : {}),
    ...(x.between ? { between: x.between.map(point) } : {}),
    ...(x.box ? { box: box(x.box) } : {}),
  });
};

// Whether the whole already gives a finding of a frame inside: the same words, but for the way to the frame before a
// name; or, of parts that overlap, the same parts (their places are said from another corner). The whole's own frame may
// have a beam of the same name that does the same: with no way to this frame in it, that is no word of this one
function alreadyGiven(findings, ids) {
  const plain = (t) => ids.reduce((x, id) => x.split(`${id}.`).join(''), String(t)),
    key = (x, t) => `${x.level}|${x.code}|${t}`,
    pairs = (x) => (x.refs?.overlaps ?? []).map((o) => [o.a, o.b].sort().join('|'));
  const said = new Set(),
    lying = new Set();
  for (const x of findings) {
    if (x.code === 'schema' || plain(x.text) !== x.text) said.add(key(x, plain(x.text)));
    if (x.code === 'overlap') for (const p of pairs(x)) if (plain(p) !== p) lying.add(key(x, plain(p)));
  }
  return (x) => {
    if (x.code !== 'overlap') return said.has(key(x, x.text));
    const its = pairs(x);
    return x.level === 'pass' || (its.length > 0 && its.every((p) => lying.has(key(x, p))));
  };
}

// Where a frame inside was held as it was judged, from its own frame.solve: its feet or its "supports", or a guess
function heldSays(own, whole) {
  const at = own.find((x) => x.code === 'frame.solve' && x.refs?.supports)?.refs;
  if (!at) return 'held where its own file holds it';
  if (at.guessed?.length)
    return (
      `held at ${at.guessed.join(', ')}, which is a guess: its own file has no feet and does not say where it is held. ` +
      `Where ${whole} holds it, name those places in its "frame": { "supports" }`
    );
  return `held where its own file holds it (${at.supports.join(', ')})`;
}

// What a frame inside was judged at, and what was left out of it
function judgedSays(s, g, said, own) {
  const many = g.items.length > 1,
    whole = `${s.project}/${s.name}`;
  return (
    `${said}: ${many ? 'alike, so judged once, ' : 'judged '}as cad check ${g.assembly} judges ${many ? 'one' : 'it'} by itself` +
    `${g.set ? `, but with the values ${whole} sets in it` : ''}: under its own loads, and ${heldSays(own, whole)}. ` +
    `What else of ${whole} rests on it, pulls on it or holds it is not in that: ` +
    `give what it carries in the "loads" of ${g.assembly}`
  );
}

/**
 * An assembly's findings with those of the frames inside it, at any depth: each frame judged by the checks it gets by
 * itself, those alike once. A finding of one says the way to the frame in its text (`inner: x3 at ...`) and in its refs
 * (`frame`, and `frames` where several are alike), names things as the frame's own file does (`assembly`), and has its
 * place in the whole. What the whole says already is not said again. Where a frame could not be judged, or stands here
 * another way up than in its own file, a warning says so with the command that judges it (frame.inside).
 * @param {object} s a built assembly @param {Finding[]} findings its own
 * @param {(sub: object, id: string) => Finding[]} judge a frame's findings by itself (id: the way to it, for progress)
 * @returns {Finding[]} findings, with those of the frames inside after them
 */
export function withFramesInside(s, findings, judge) {
  let out = findings;
  for (const g of alikeInside(s)) {
    const ids = g.items.map((x) => x.id),
      said = insideSaid({ items: ids, assembly: g.assembly }),
      refs = { frame: ids[0], ...(ids.length > 1 ? { frames: ids } : {}), assembly: g.assembly },
      say = (level, text) => ({ level, text, code: 'frame.inside', refs });
    let own;
    try {
      own = judge(g.s, ids[0]);
    } catch (e) {
      out = [
        ...out,
        say(
          'warn',
          `${said}: not judged as a frame, so nothing here says whether it holds: ${reason(e)}. cad check ${g.assembly} judges it by itself`,
        ),
      ];
      continue;
    }
    // (its feet at the load its own solve puts on them, in place of the whole's word that it has none for them)
    const feet = new Set(
      own.filter((x) => AT_LOAD.includes(x.code)).flatMap((x) => ids.map((id) => `${x.code}|${id}.${x.refs?.item}`)),
    );
    out = out.filter((x) => !feet.has(`${x.code}|${x.refs?.item}`));
    const given = alreadyGiven(out, ids),
      place = placeBy(g.items[0].places.reduce(mul));
    const lifted = own
      .filter((x) => !OF_THE_WHOLE.includes(x.code) && !given(x))
      .map(({ predict, ...x }) => ({
        ...x,
        text: `${insideNames(ids)}: ${x.text}`,
        ...(x.card ? { card: `${ids[0]}: ${x.card}` } : {}),
        ...place(x),
        refs: { ...x.refs, ...refs },
      }));
    out = [...out, say('info', judgedSays(s, g, said, own)), ...lifted];
    for (const id of ids) {
      const lean = leanOf(s, id);
      if (lean.degrees > LEANS)
        out.push(
          say(
            'warn',
            `${id} (${g.assembly}) was judged standing as its own file has it, and here it is turned ${mm(lean.degrees)}° from that${lean.pose ? ` (pose ${lean.pose})` : ''}: how it bends and whether it tips the way it stands here is not judged. Give ${g.assembly}, or a copy of it used here, the "gravity" it has here, then cad check ${g.assembly}`,
          ),
        );
    }
  }
  return out;
}
