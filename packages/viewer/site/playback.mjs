// ---------- playback ----------
// A step file from cad plot played on a machine's link (drawing.mjs): the joints moved through its blocks in time, its
// drawn lines shown as far as the pen has gone, each in its predicted-error colour. It is given what drawing.mjs knows
// of the machine and the sheet ({ T, names, chain, fk, motion, layer, inView, onPlane, planeXY, say, spin }), and gives
// { load, stop, toggle, seek, frame, ended }.
import { BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial } from './three.min.js';
import { compactSteps } from './model-link/model-link.mjs';
import { $ } from './common.mjs';

const COLOUR = { ok: [0.45, 0.82, 0.58], warn: [0.91, 0.77, 0.42], fail: [0.91, 0.5, 0.41] };
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function errorColour(e, limit) {
  const t = limit > 0 ? e / limit : 0;
  return t < 0.5
    ? mix(COLOUR.ok, COLOUR.warn, t * 2)
    : t < 1
      ? mix(COLOUR.warn, COLOUR.fail, (t - 0.5) * 2)
      : COLOUR.fail;
}

export function player({ T, names, chain, fk, motion, layer, inView, onPlane, planeXY, say, spin }) {
  const lineGeo = new BufferGeometry(),
    line = new LineSegments(lineGeo, new LineBasicMaterial({ vertexColors: true }));
  line.visible = false;
  layer.add(line);
  let plan = null,
    t = 0,
    playing = false;
  const fail = (text) => {
    say('playsay', text, true);
    $('player').hidden = false;
  };
  const seek = (to) => {
    if (!plan) return;
    t = Math.min(plan.T, Math.max(0, to));
    let lo = 0,
      hi = plan.frames.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (plan.frames[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    const b = plan.frames[lo],
      a = plan.frames[Math.max(0, lo - 1)],
      k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
    motion.set(
      names,
      a.q.map((v, i) => v + (b.q[i] - v) * Math.max(0, Math.min(1, k))),
    );
    let n = 0,
      end = plan.ends.length;
    while (n < end) {
      const m = (n + end) >> 1;
      if (plan.ends[m] <= t + 1e-9) n = m + 1;
      else end = m;
    }
    lineGeo.setDrawRange(0, n * 2);
    lineGeo.computeBoundingSphere();
    line.visible = n > 0;
    $('scrub').value = plan.T ? t / plan.T : 0;
    $('playat').textContent = `${t.toFixed(1)} of ${plan.T.toFixed(1)} s`;
    plan.drawn = n;
    window.rulecadTool && (window.rulecadTool.drawn = n);
  };
  const go = (on) => {
    playing = on && !!plan;
    $('play').textContent = playing ? 'Pause' : 'Play';
  };
  function load(raw) {
    let c;
    try {
      c = raw && Array.isArray(raw.b) ? raw : compactSteps(raw);
    } catch (e) {
      return fail(e.message);
    }
    const idx = names.map((n) => c.names.indexOf(n));
    if (idx.includes(-1))
      return fail(`This step file drives ${c.names.join(', ')}, and this machine's joints are ${names.join(', ')}`);
    const per = idx.map((i) => c.spu[i]),
      frames = [],
      state = [...c.start];
    const qOf = () => idx.map((i, k) => state[i] / per[k]);
    let time = 0,
      pen = false;
    frames.push({ t: 0, q: qOf(), stroke: -1 });
    for (const r of c.b) {
      if (r[0] >= 2) {
        pen = r[0] === 3;
        time += r[1] / 1000;
        frames.push({ t: time, q: qOf(), stroke: -1, pen });
        continue;
      }
      r.slice(3).forEach((s, k) => {
        state[k] += s;
      });
      time += r[1] / 1000;
      frames.push({ t: time, q: qOf(), stroke: r[0] === 1 ? r[2] : -1, pen });
    }
    // The pen's path on each stroke, with the times it's there: each drawn point's moment, by how far along it is
    const byStroke = new Map();
    frames.forEach((f, i) => {
      if (f.stroke < 0) return;
      if (!byStroke.has(f.stroke)) byStroke.set(f.stroke, []);
      byStroke.get(f.stroke).push(i);
    });
    const tipOf = (i) => fk(chain, frames[i].q).position,
      segs = [];
    for (const [stroke, pts, err] of c.drawn) {
      const ids = byStroke.get(stroke);
      if (!ids || pts.length < 6) continue;
      const P3 = [];
      for (let i = 0; i < pts.length; i += 3) P3.push([pts[i] / 100, pts[i + 1] / 100, pts[i + 2] / 100]);
      const along = [Math.max(0, ids[0] - 1), ...ids],
        A = along.map(tipOf),
        ts = along.map((i) => frames[i].t),
        lens = [0];
      let L = 0;
      for (let i = 1; i < A.length; i++) {
        L += Math.hypot(A[i][0] - A[i - 1][0], A[i][1] - A[i - 1][1], A[i][2] - A[i - 1][2]);
        lens.push(L);
      }
      let run = 0,
        S = 0;
      const arc = P3.map((p, i) =>
          i ? (S += Math.hypot(p[0] - P3[i - 1][0], p[1] - P3[i - 1][1], p[2] - P3[i - 1][2])) : 0,
        ),
        total = arc.at(-1) || 1,
        time_ = (s) => {
          const want = (s / total) * L;
          while (run < lens.length - 2 && lens[run + 1] < want) run++;
          const span = lens[run + 1] - lens[run] || 1;
          return ts[run] + ((want - lens[run]) / span) * (ts[run + 1] - ts[run]);
        };
      const limit = T.accuracy ?? Math.max(1e-6, ...(err || [1]).map((x) => x / 1000));
      for (let i = 1; i < P3.length; i++)
        segs.push({
          end: Math.min(time, time_(arc[i])),
          a: P3[i - 1],
          b: P3[i],
          c: errorColour(err ? (err[i - 1] + err[i]) / 2000 : 0, limit),
        });
    }
    segs.sort((a, b) => a.end - b.end);
    lineGeo.setAttribute(
      'position',
      new Float32BufferAttribute(
        segs.flatMap((s) => [...inView(onPlane(...planeXY(s.a))), ...inView(onPlane(...planeXY(s.b)))]),
        3,
      ),
    );
    lineGeo.setAttribute(
      'color',
      new Float32BufferAttribute(
        segs.flatMap((s) => [...s.c, ...s.c]),
        3,
      ),
    );
    plan = { frames, T: time || 1e-3, ends: segs.map((s) => s.end), drawn: 0 };
    $('player').hidden = false;
    say(
      'playsay',
      `${c.name || 'A drawing'}: ${c.drawn.length} line${c.drawn.length === 1 ? '' : 's'}, in its predicted-error colour`,
    );
    seek(0);
    go(false);
    if (!window.rulecadTool) window.rulecadTool = {}; // for the page's tests, and anyone curious
    window.rulecadTool.segments = segs.length;
    window.rulecadTool.time = plan.T;
    spin(false);
  }
  return {
    load,
    stop: () => go(false),
    toggle: () => {
      if (plan && t >= plan.T - 1e-9) seek(0);
      go(!playing);
    },
    seek,
    frame: (dt, speed) => {
      if (!playing) return;
      seek(t + dt * speed);
      if (t >= plan.T - 1e-9) {
        go(false);
        say('playsay', 'Finished');
      }
    },
    ended: () => !!plan && t >= plan.T - 1e-9,
  };
}
