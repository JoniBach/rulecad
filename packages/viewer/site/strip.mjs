// ---------- the strip: margins at this pose ----------
// A machine's margins at the pose on show (drawing.mjs): torque, reach, accuracy and heat, each against its limit.
// It is given { T (the link's task), mo (its motion), chain, names, marginAt, jacobian (@rulecad/robots) }, and gives
// update(worlds, q, tip), which sets every chip for the joints at q and the pen at tip.
import { jointType } from './model-link/model-link.mjs';
import { mul } from './model-link/matrix.mjs';
import { $ } from './common.mjs';

export function marginStrip({ T, mo, chain, names, marginAt, jacobian }) {
  const G = 9.80665,
    DEG_T = T.torque || [],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const strip = $('strip'),
    chips = {},
    chip = (key, label, title) => {
      const c = document.createElement('span'),
        b = document.createElement('b');
      c.className = 'chip';
      c.title = title;
      c.append(`${label} `, b);
      strip.append(c);
      chips[key] = { c, b };
    };
  chip(
    'torque',
    'Torque',
    'What the motors give against what this pose needs of them (the check takes the worst pose)',
  );
  chip('reach', 'Reach', "How far the pen can still go before an arm joint or the arm's stretch stops it");
  chip('accuracy', 'Accuracy', "What the error budget predicts at this pose, against the task's accuracy");
  chip('heat', 'Heat', "The motor case at rated current against the plastic it's bolted to: the same in every pose");
  strip.hidden = false;
  const setChip = (key, text, level) => {
    const { c, b } = chips[key];
    b.textContent = text;
    c.className = `chip${level ? ` ${level}` : ''}`;
  };
  // What a joint's motor works against at these joint values, as lib/carried.mjs's driveLoadAt: every mass carried beyond
  // it (the parts, the bought parts, the declared masses, the payload: the page's task.loads) and the declared torques
  const byChild = new Map(mo.joints.map((x) => [x.child, x]));
  const loadAt = (j, worlds) => {
    const Par = j.parent < 0 ? j.a : mul(worlds[j.parent], j.a),
      O = [Par[3], Par[7], Par[11]],
      Z = [Par[2], Par[6], Par[10]];
    const beyond = (k) => {
      for (let i = k, n = 0; i >= 0 && n < 99; n++) {
        const x = byChild.get(i);
        if (!x) return false;
        if (x === j) return true;
        i = x.parent;
      }
      return false;
    };
    let total = 0,
      push = 0;
    for (const l of T.loads || []) {
      if (l.joint === j.id) push += Math.abs(l.value);
      else if (l.mass != null && beyond(l.item)) {
        const W = worlds[l.item],
          X = [
            W[0] * l.at[0] + W[1] * l.at[1] + W[2] * l.at[2] + W[3],
            W[4] * l.at[0] + W[5] * l.at[1] + W[6] * l.at[2] + W[7],
            W[8] * l.at[0] + W[9] * l.at[1] + W[10] * l.at[2] + W[11],
          ],
          g = T.gravity || [0, 0, -1],
          len = Math.hypot(...g),
          F = g.map((c) => (c * l.mass * G) / len);
        total +=
          jointType(j.type)?.drive === 'slide' // (a slide: the weight along it; else its moment about the axis)
            ? dot(Z, F)
            : dot(
                Z,
                cross(
                  O.map((c, k) => X[k] - c),
                  F,
                ),
              ) / 1000;
      }
    }
    // a declared torque or force adds in the direction that makes it worse, never cancelling the weight (lib/carried.mjs)
    return Math.abs(total) + push;
  };
  const updateStrip = (worlds, q, tip) => {
    let worst = Infinity;
    for (const t of DEG_T) {
      const j = mo.joints.find((x) => x.id === t.joint),
        load = j ? loadAt(j, worlds) : 0;
      worst = Math.min(worst, load > 1e-9 ? t.available / load : Infinity);
    }
    if (!DEG_T.length) setChip('torque', 'no load given', '');
    else if (!Number.isFinite(worst)) setChip('torque', 'no load here', 'ok');
    else setChip('torque', `${worst.toFixed(1)}×`, worst < 1 ? 'fail' : worst < 2 ? 'warn' : 'ok');
    const room = marginAt(chain, q, tip);
    setChip('reach', `${room.toFixed(0)} mm`, room <= 0 ? 'fail' : room < 10 ? 'warn' : 'ok');
    if (T.accuracy == null) setChip('accuracy', 'not asked', '');
    else {
      const J = jacobian(chain, q),
        lever = names.map((_, i) => Math.hypot(J[0][i], J[1][i], J[2][i])),
        e = (T.terms || []).reduce((t, [i, , deg]) => t + deg * lever[i], T.deflection || 0),
        m = e / T.accuracy;
      setChip('accuracy', `${e.toFixed(2)} of ${T.accuracy} mm`, m > 1 ? 'fail' : m > 0.8 ? 'warn' : 'ok');
    }
    if (!T.heat) setChip('heat', 'no figures', '');
    else {
      const k = T.heat.case / T.heat.softening;
      setChip('heat', `${T.heat.case.toFixed(0)} of ${T.heat.softening} °C`, k > 1 ? 'fail' : k > 0.9 ? 'warn' : 'ok');
    }
  };
  return updateStrip;
}
