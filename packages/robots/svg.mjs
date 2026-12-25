// An SVG drawing as strokes in millimetres: paths, lines, shapes; transforms and nested groups; curves flattened to a
// tolerance. Plain string parsing, so it runs anywhere with no DOM.
import { refusal, shown } from './kinematics.mjs';

const DEG = Math.PI / 180;
const mm = 25.4;
/** @typedef {{ name: string, points: number[][], closed: boolean }} Stroke one continuous pen-down line, in mm */

// ---------- a small XML reader: elements and attributes, nothing else ----------
// Groups may nest 256 deep: past that a file is made to hurt (the reading after it walks the tree, and 20,000 deep
// would run out of stack), and no drawing program nests that far.
const MAX_NESTING = 256;
function parseXML(text) {
  const root = { name: '#root', attrs: {}, children: [] },
    stack = [root];
  // Read from one < to the next, each tried once where it stands: a comment, CDATA or <?…?> runs to its own end, and
  // one never closed is refused (a pattern that looked for its end from every < would take time by the square of the
  // file, minutes for a megabyte of "<!--").
  const re =
    /<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!DOCTYPE(?:[^[>]|\[[^\]]*\])*>/iy;
  const ends = [
    ['<!--', '-->', 'a comment'],
    ['<![CDATA[', ']]>', 'a CDATA section'],
    ['<?', '?>', 'an instruction (<?)'],
  ];
  let m;
  for (let at = text.indexOf('<'); at >= 0; at = text.indexOf('<', at)) {
    const end = ends.find(([open]) => text.startsWith(open, at));
    if (end) {
      const e = text.indexOf(end[1], at + end[0].length);
      if (e < 0) throw refusal('svg.input', `svgToStrokes: this SVG has ${end[2]} that is never closed: it is refused`);
      at = e + end[1].length;
      continue;
    }
    re.lastIndex = at;
    if (!(m = re.exec(text))) {
      if (/^<!DOCTYPE/i.test(text.slice(at, at + 9)))
        throw refusal('svg.input', 'svgToStrokes: this SVG has a <!DOCTYPE that is never closed: it is refused');
      at++;
      continue;
    }
    at = re.lastIndex;
    if (m[1]) {
      for (let i = stack.length - 1; i > 0; i--)
        if (stack[i].name === m[1]) {
          stack.length = i;
          break;
        }
    } else if (m[2]) {
      const attrs = {},
        are = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let a;
      while ((a = are.exec(m[3]))) attrs[a[1]] = a[2] ?? a[3];
      const el = { name: m[2], attrs, children: [] };
      stack[stack.length - 1].children.push(el);
      if (!m[4] && stack.push(el) > MAX_NESTING + 1)
        throw refusal(
          'svg.input',
          `svgToStrokes: this SVG nests its elements more than ${MAX_NESTING} deep (at <${m[2]}>), deeper than a drawing needs: it is refused`,
        );
    }
  }
  return root;
}
const local = (n) => n.slice(n.indexOf(':') + 1);

// ---------- 2 × 3 affine transforms [a, b, c, d, e, f] ----------
const multiply = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const applyM = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function parseTransform(s, findings, where) {
  let M = [1, 0, 0, 1, 0, 0];
  if (!s) return M;
  // (no ( inside the brackets, so that "a(a(a(…" is read in one pass, not once from each opening)
  const re = /([a-zA-Z]+)\s*\(([^()]*)\)/g;
  let m;
  while ((m = re.exec(s))) {
    const a = (m[2].match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) || []).map(Number);
    let T;
    switch (m[1]) {
      case 'matrix':
        if (a.length === 6) T = a;
        break;
      case 'translate':
        if (a.length >= 1) T = [1, 0, 0, 1, a[0], a[1] ?? 0];
        break;
      case 'scale':
        if (a.length >= 1) T = [a[0], 0, 0, a[1] ?? a[0], 0, 0];
        break;
      case 'rotate':
        if (a.length >= 1) {
          const c = Math.cos(a[0] * DEG),
            s2 = Math.sin(a[0] * DEG),
            R = [c, s2, -s2, c, 0, 0];
          T = a.length >= 3 ? multiply(multiply([1, 0, 0, 1, a[1], a[2]], R), [1, 0, 0, 1, -a[1], -a[2]]) : R;
        }
        break;
      case 'skewX':
        if (a.length === 1) T = [1, 0, Math.tan(a[0] * DEG), 1, 0, 0];
        break;
      case 'skewY':
        if (a.length === 1) T = [1, Math.tan(a[0] * DEG), 0, 1, 0, 0];
        break;
      default:
    }
    if (T) M = multiply(M, T);
    else
      findings.push({
        level: 'warn',
        text: `${where}: transform "${m[0]}" was not understood and is ignored`,
        code: 'svg.transform',
      });
  }
  return M;
}

// ---------- lengths ----------
const UNIT_MM = { mm: 1, cm: 10, in: mm, pt: mm / 72, pc: mm / 6, q: 0.25, px: mm / 96 };
function parseLength(s) {
  if (s == null) return null;
  const m = String(s)
    .trim()
    .match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-zA-Z%]*)$/);
  if (!m) return null;
  return { value: Number(m[1]), unit: m[2].toLowerCase() };
}
const lengthMM = (l) =>
  !l
    ? null
    : l.unit === ''
      ? l.value * UNIT_MM.px
      : l.unit === '%'
        ? null
        : UNIT_MM[l.unit] != null
          ? l.value * UNIT_MM[l.unit]
          : null;

// ---------- flattening ----------
// A drawing is flattened into at most two million points: a curve with control points far out (1e300, or a scale that
// puts them there) halves to the full depth, 16 million points from one curve, and a few such fill memory.
const MAX_POINTS = 2_000_000;
const tooManyPoints = () =>
  refusal(
    'svg.input',
    `svgToStrokes: this SVG flattens to more than ${MAX_POINTS.toLocaleString('en-GB')} points, more than a drawing needs: it is refused (look for a curve or a scale far larger than the page)`,
  );
function flatten(out, p0, p1, p2, p3, tol, room, depth = 0) {
  const d1 = Math.hypot(p1[0] - (2 * p0[0] + p3[0]) / 3, p1[1] - (2 * p0[1] + p3[1]) / 3);
  const d2 = Math.hypot(p2[0] - (p0[0] + 2 * p3[0]) / 3, p2[1] - (p0[1] + 2 * p3[1]) / 3);
  if (0.75 * Math.max(d1, d2) <= tol || depth >= 24) {
    if (--room.left < 0) throw tooManyPoints();
    out.push(p3);
    return;
  }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const a = mid(p0, p1),
    b = mid(p1, p2),
    c = mid(p2, p3),
    ab = mid(a, b),
    bc = mid(b, c),
    m = mid(ab, bc);
  flatten(out, p0, a, ab, m, tol, room, depth + 1);
  flatten(out, m, bc, c, p3, tol, room, depth + 1);
}

// An SVG arc as cubic pieces in user space (SVG 1.1 F.6.5, then at most 30 degrees a piece)
function arcCubics(p0, rx0, ry0, xRot, large, sweep, p1) {
  const [x1, y1] = p0,
    [x2, y2] = p1;
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rx0),
    ry = Math.abs(ry0);
  if (rx === 0 || ry === 0) return null; // a straight line
  const phi = xRot * DEG,
    cp = Math.cos(phi),
    sp = Math.sin(phi);
  const dx = (x1 - x2) / 2,
    dy = (y1 - y2) / 2,
    xp = cp * dx + sp * dy,
    yp = -sp * dx + cp * dy;
  const L = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (L > 1) {
    const s = Math.sqrt(L);
    rx *= s;
    ry *= s;
  }
  const a = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp,
    b = rx * rx * yp * yp + ry * ry * xp * xp;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, a / b));
  const cxp = (k * rx * yp) / ry,
    cyp = (-k * ry * xp) / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2,
    cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const angle = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const th1 = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dth = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dth > 0) dth -= 2 * Math.PI;
  else if (sweep && dth < 0) dth += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dth) / (Math.PI / 6))),
    d = dth / n,
    t = (4 / 3) * Math.tan(d / 4),
    out = [];
  const at = (x, y) => [cx + rx * cp * x - ry * sp * y, cy + rx * sp * x + ry * cp * y];
  for (let i = 0; i < n; i++) {
    const a0 = th1 + i * d,
      a1 = a0 + d,
      c0 = Math.cos(a0),
      s0 = Math.sin(a0),
      c1 = Math.cos(a1),
      s1 = Math.sin(a1);
    out.push([at(c0 - t * s0, s0 + t * c0), at(c1 + t * s1, s1 - t * c1), i === n - 1 ? [x2, y2] : at(c1, s1)]);
  }
  return out;
}

// ---------- paths ----------
const END = /[\s,]*$/y,
  NUM = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y,
  FLAG = /[\s,]*([01])/y,
  CMD = /[\s,]*([a-zA-Z])/y;
const COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

function parsePath(d, findings, where) {
  const segs = []; // [{ start: point }, { line: p } | { cubic: [a, b, c] }, …] per subpath, in user space
  let i = 0,
    cmd = null,
    cur = [0, 0],
    start = [0, 0],
    sub = null,
    lastCtl = null,
    lastCmd = null;
  const read = (re) => {
    re.lastIndex = i;
    const m = re.exec(d);
    if (!m) return null;
    i = re.lastIndex;
    return m[1];
  };
  const bad = () =>
    findings.push({
      level: 'warn',
      text: `${where}: path data is broken at character ${i}; drawn up to there`,
      code: 'svg.path',
    });
  while (true) {
    const save = i;
    const c = read(CMD);
    if (c && COUNT[c.toUpperCase()] !== undefined) cmd = c;
    else if (c) {
      i = save;
      bad();
      break;
    } else {
      i = save;
      END.lastIndex = i;
      if (END.test(d)) break;
      if (!cmd || cmd.toUpperCase() === 'Z') {
        bad();
        break;
      }
    } // continuation of cmd's numbers (not after Z)
    const U = cmd.toUpperCase(),
      rel = cmd === cmd.toLowerCase();
    const args = [];
    if (U === 'A') {
      for (let k = 0; k < 7; k++) {
        const a = read(k === 3 || k === 4 ? FLAG : NUM);
        if (a === null) break;
        args.push(Number(a));
      }
    } else
      for (let k = 0; k < COUNT[U]; k++) {
        const a = read(NUM);
        if (a === null) break;
        args.push(Number(a));
      }
    if (args.length !== COUNT[U]) {
      if (args.length || U !== 'Z') bad();
      break;
    }
    const [ox, oy] = rel ? cur : [0, 0];
    const abs = (x, y) => [x + ox, y + oy];
    if (U !== 'M' && !sub) {
      sub = { start: cur, segs: [] };
      segs.push(sub);
    }
    switch (U) {
      case 'M': {
        cur = abs(args[0], args[1]);
        start = cur;
        sub = { start: cur, segs: [] };
        segs.push(sub);
        cmd = rel ? 'l' : 'L';
        lastCtl = null;
        break;
      }
      case 'L': {
        const p = abs(args[0], args[1]);
        sub.segs.push({ line: p });
        cur = p;
        lastCtl = null;
        break;
      }
      case 'H': {
        const p = [rel ? cur[0] + args[0] : args[0], cur[1]];
        sub.segs.push({ line: p });
        cur = p;
        lastCtl = null;
        break;
      }
      case 'V': {
        const p = [cur[0], rel ? cur[1] + args[0] : args[0]];
        sub.segs.push({ line: p });
        cur = p;
        lastCtl = null;
        break;
      }
      case 'C': {
        const a = abs(args[0], args[1]),
          b = abs(args[2], args[3]),
          p = abs(args[4], args[5]);
        sub.segs.push({ cubic: [a, b, p] });
        lastCtl = b;
        cur = p;
        break;
      }
      case 'S': {
        const a =
          lastCtl && (lastCmd === 'C' || lastCmd === 'S') ? [2 * cur[0] - lastCtl[0], 2 * cur[1] - lastCtl[1]] : cur;
        const b = abs(args[0], args[1]),
          p = abs(args[2], args[3]);
        sub.segs.push({ cubic: [a, b, p] });
        lastCtl = b;
        cur = p;
        break;
      }
      case 'Q': {
        const q = abs(args[0], args[1]),
          p = abs(args[2], args[3]);
        sub.segs.push({ quad: [q, p] });
        lastCtl = q;
        cur = p;
        break;
      }
      case 'T': {
        const q =
          lastCtl && (lastCmd === 'Q' || lastCmd === 'T') ? [2 * cur[0] - lastCtl[0], 2 * cur[1] - lastCtl[1]] : cur;
        const p = abs(args[0], args[1]);
        sub.segs.push({ quad: [q, p] });
        lastCtl = q;
        cur = p;
        break;
      }
      case 'A': {
        const p = abs(args[5], args[6]),
          cubics = arcCubics(cur, args[0], args[1], args[2], args[3], args[4], p);
        if (cubics === null) sub.segs.push({ line: p });
        else for (const c3 of cubics) sub.segs.push({ cubic: c3 });
        cur = p;
        lastCtl = null;
        break;
      }
      case 'Z': {
        sub.closed = true;
        cur = start;
        sub = null;
        lastCtl = null;
        break;
      }
      default:
    }
    lastCmd = U;
  }
  return segs;
}

function strokeOf(sub, M, tol, room) {
  const points = [applyM(M, sub.start)];
  for (const s of sub.segs) {
    const p0 = points[points.length - 1];
    if (s.line) {
      if (--room.left < 0) throw tooManyPoints();
      points.push(applyM(M, s.line));
    } else if (s.cubic)
      flatten(points, p0, applyM(M, s.cubic[0]), applyM(M, s.cubic[1]), applyM(M, s.cubic[2]), tol, room);
    else {
      const q = applyM(M, s.quad[0]),
        p3 = applyM(M, s.quad[1]);
      flatten(
        points,
        p0,
        [p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1])],
        [p3[0] + (2 / 3) * (q[0] - p3[0]), p3[1] + (2 / 3) * (q[1] - p3[1])],
        p3,
        tol,
        room,
      );
    }
  }
  if (sub.closed) points.push(applyM(M, sub.start));
  const out = [points[0]];
  for (const p of points)
    if (Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 1e-9) out.push(p);
  return { points: out, closed: !!sub.closed };
}

const ellipseSubs = (cx, cy, rx, ry) => [
  {
    start: [cx + rx, cy],
    closed: true,
    segs: [
      [cx, cy + ry],
      [cx - rx, cy],
      [cx, cy - ry],
      [cx + rx, cy],
    ].reduce((o, p, i, all) => {
      const from = i ? all[i - 1] : [cx + rx, cy];
      for (const c of arcCubics(from, rx, ry, 0, 0, 1, p)) o.push({ cubic: c });
      return o;
    }, []),
  },
];

// What a length in a shape is measured against, by SVG 1.1 section 7.10: a percentage of the width for an x, of the
// height for a y, and of the diagonal over the square root of 2 for a radius (r) that belongs to neither.
/** @typedef {{ width: number, height: number, perMm: { x: number, y: number } }} Viewport in user units */
/** @param {Viewport} port @param {'x' | 'y' | 'r'} axis */
function measureOf(port, axis) {
  if (axis === 'x') return { whole: port.width, perMm: port.perMm.x };
  if (axis === 'y') return { whole: port.height, perMm: port.perMm.y };
  const mean = (a, b) => Math.hypot(a, b) / Math.SQRT2;
  const known = port.width > 0 && port.height > 0;
  return { whole: known ? mean(port.width, port.height) : 0, perMm: mean(port.perMm.x, port.perMm.y) };
}

// The viewport an <svg> opens (inner, from viewportMatrix) inside its parent's; a nested one that gives no size fills it
// (one of no size, width="0", has no scale: nothing in it is drawn)
const viewportOf = (inner, parent) => {
  const per = (whole, scale) => (scale > 0 ? whole / scale : 0);
  return {
    width: inner.user[0] || parent.width,
    height: inner.user[1] || parent.height,
    perMm: { x: per(parent.perMm.x, inner.M[0]), y: per(parent.perMm.y, inner.M[3]) },
  };
};

// Reads a length given inside a viewport, in its user units: what it says, and the axis it measures
const lengthIn =
  (port, findings, where) =>
  (v, axis, dflt = 0) => {
    if (v == null) return dflt;
    const l = parseLength(v);
    if (!l) {
      findings.push({ level: 'warn', text: `${where}: length "${v}" was not understood`, code: 'svg.length' });
      return dflt;
    }
    if (l.unit === '' || l.unit === 'px') return l.value;
    const { whole, perMm } = measureOf(port, axis);
    if (l.unit === '%') {
      if (whole > 0) return (l.value / 100) * whole;
      findings.push({
        level: 'warn',
        text: `${where}: "${v}" is a share of a page whose size the drawing does not give, so it is ignored`,
        code: 'svg.length',
      });
      return dflt;
    }
    return UNIT_MM[l.unit] != null ? l.value * UNIT_MM[l.unit] * perMm : dflt;
  };

// Shapes as subpaths, in user space
function shapeSubs(el, port, findings, where) {
  const name = local(el.name),
    a = el.attrs,
    len = lengthIn(port, findings, where);
  switch (name) {
    case 'path':
      return a.d ? parsePath(a.d, findings, where) : [];
    case 'line': {
      const p = [len(a.x1, 'x'), len(a.y1, 'y')],
        q = [len(a.x2, 'x'), len(a.y2, 'y')];
      return [{ start: p, segs: [{ line: q }] }];
    }
    case 'polyline':
    case 'polygon': {
      const nums = (a.points || '').match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) || [];
      if (nums.length % 2)
        findings.push({
          level: 'warn',
          text: `${where}: an odd number of coordinates; the last is ignored`,
          code: 'svg.points',
        });
      const pts = [];
      for (let i = 0; i + 1 < nums.length; i += 2) pts.push([Number(nums[i]), Number(nums[i + 1])]);
      return pts.length < 2
        ? []
        : [
            {
              start: pts[0],
              segs: pts.slice(1).map((line) => ({ line })),
              ...(name === 'polygon' ? { closed: true } : {}),
            },
          ];
    }
    case 'rect': {
      const x = len(a.x, 'x'),
        y = len(a.y, 'y'),
        w = len(a.width, 'x'),
        h = len(a.height, 'y');
      if (!(w > 0) || !(h > 0)) return [];
      let rx = a.rx != null ? len(a.rx, 'x') : null,
        ry = a.ry != null ? len(a.ry, 'y') : null;
      if (rx == null) rx = ry ?? 0;
      if (ry == null) ry = rx;
      rx = Math.min(rx, w / 2);
      ry = Math.min(ry, h / 2);
      if (!(rx > 0) || !(ry > 0))
        return [
          {
            start: [x, y],
            closed: true,
            segs: [
              [x + w, y],
              [x + w, y + h],
              [x, y + h],
            ].map((line) => ({ line })),
          },
        ];
      const segs = [];
      const line = (p) => segs.push({ line: p }),
        arc = (from, to) => {
          for (const c of arcCubics(from, rx, ry, 0, 0, 1, to)) segs.push({ cubic: c });
        };
      line([x + w - rx, y]);
      arc([x + w - rx, y], [x + w, y + ry]);
      line([x + w, y + h - ry]);
      arc([x + w, y + h - ry], [x + w - rx, y + h]);
      line([x + rx, y + h]);
      arc([x + rx, y + h], [x, y + h - ry]);
      line([x, y + ry]);
      arc([x, y + ry], [x + rx, y]);
      return [{ start: [x + rx, y], closed: true, segs }];
    }
    case 'circle': {
      const r = len(a.r, 'r');
      return r > 0 ? ellipseSubs(len(a.cx, 'x'), len(a.cy, 'y'), r, r) : [];
    }
    case 'ellipse': {
      const rx = len(a.rx, 'x'),
        ry = len(a.ry, 'y');
      return rx > 0 && ry > 0 ? ellipseSubs(len(a.cx, 'x'), len(a.cy, 'y'), rx, ry) : [];
    }
    default:
      return [];
  }
}

// The transform from an <svg> element's user space to mm (at the top level) or to its parent's user space, with its
// size there (width, height) and in its own units (user; 0 where the file does not say). len: at the top level nothing;
// for a nested <svg> what reads a length in its parent (lengthIn), as its own size is given there
function viewportMatrix(el, opts, findings, len = null) {
  const a = el.attrs,
    vb = (a.viewBox || '')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
  const top = !len,
    hasVB = vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0;
  if (a.viewBox && !hasVB)
    findings.push({
      level: 'warn',
      text: `the viewBox "${a.viewBox}" was not understood and is ignored`,
      code: 'svg.viewBox',
    });
  const wl = parseLength(a.width),
    hl = parseLength(a.height);
  let w = top ? lengthMM(wl) : len(a.width, 'x', null),
    h = top ? lengthMM(hl) : len(a.height, 'y', null);
  const given = top && opts.unit != null; // (the units of the whole file: a nested <svg> is drawn in its parent's)
  if (given) {
    const u = opts.unit === 'mm' ? 1 : opts.unit === 'px' ? UNIT_MM.px : opts.unit;
    if (!Number.isFinite(u) || !(u > 0))
      throw refusal(
        'svg.unit',
        `svgToStrokes: unit is 'mm', 'px' or the mm in one user unit (got ${shown(opts.unit)})`,
      );
    const offset = hasVB ? [1, 0, 0, 1, -vb[0], -vb[1]] : [1, 0, 0, 1, 0, 0];
    // a size in plain numbers or px is in the user units that unit gives the size of
    const units = (l, size) => (l && (l.unit === '' || l.unit === 'px') ? l.value : (size ?? 0) / u);
    const user = hasVB ? [vb[2], vb[3]] : [units(wl, w), units(hl, h)];
    return { M: multiply([u, 0, 0, u, 0, 0], offset), width: user[0] * u, height: user[1] * u, user };
  }
  if (hasVB) {
    if (!top && w == null && h == null) {
      w = vb[2];
      h = vb[3];
    } // a nested <svg> with no size: its parent's user units
    if (w != null || h != null) {
      if (w == null) w = (h * vb[2]) / vb[3];
      if (h == null) h = (w * vb[3]) / vb[2];
      const par = (a.preserveAspectRatio || 'xMidYMid meet').trim().split(/\s+/);
      let sx = w / vb[2],
        sy = h / vb[3],
        tx = 0,
        ty = 0;
      if (par[0] !== 'none') {
        const s = par[1] === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
        sx = s;
        sy = s;
        const free = [w - vb[2] * s, h - vb[3] * s],
          align = par[0];
        tx = /xMid/.test(align) ? free[0] / 2 : /xMax/.test(align) ? free[0] : 0;
        ty = /YMid/.test(align) ? free[1] / 2 : /YMax/.test(align) ? free[1] : 0;
      }
      return { M: [sx, 0, 0, sy, tx - vb[0] * sx, ty - vb[1] * sy], width: w, height: h, user: [vb[2], vb[3]] };
    }
    if (top)
      findings.push({
        level: 'info',
        text: 'the drawing has a viewBox but no physical size: taken as one user unit to the millimetre (give unit to change it)',
        code: 'svg.units',
      });
    return { M: [1, 0, 0, 1, -vb[0], -vb[1]], width: vb[2], height: vb[3], user: [vb[2], vb[3]] };
  }
  if (top) {
    if (w == null && h == null) {
      findings.push({
        level: 'info',
        text: 'the drawing gives no size or viewBox: taken as one user unit to the millimetre (give unit to change it)',
        code: 'svg.units',
      });
      return { M: [1, 0, 0, 1, 0, 0], width: 0, height: 0, user: [0, 0] };
    }
    const px = UNIT_MM.px;
    return {
      M: [px, 0, 0, px, 0, 0],
      width: w ?? 0,
      height: h ?? 0,
      user: [(w ?? 0) / px, (h ?? 0) / px],
    };
  }
  return { M: [1, 0, 0, 1, 0, 0], width: 0, height: 0, user: [w ?? 0, h ?? 0] };
}

const SKIP = new Set([
  'defs',
  'clipPath',
  'mask',
  'pattern',
  'symbol',
  'marker',
  'metadata',
  'title',
  'desc',
  'style',
  'script',
  'linearGradient',
  'radialGradient',
  'filter',
]);
const NOTE = new Set(['text', 'image', 'use', 'foreignObject']);
const HOLDS = new Set(['g', 'a', 'switch', 'svg']);
const SHAPES = new Set(['path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse']);

// A property from an element's style attribute, or null: the last where it is given twice, its name in any case
const styled = (el, name) => {
  const named = (s) => s.slice(0, s.indexOf(':')).trim().toLowerCase() === name;
  const said = (el.attrs.style || '').split(';').filter(named).at(-1);
  return said ? said.slice(said.indexOf(':') + 1).trim() : null;
};
// Whether an element is left out with all that is inside it (display: none); the style wins over the attribute
const leftOut = (el) => /^\s*none\b/i.test(styled(el, 'display') ?? el.attrs.display ?? '');
// Whether an element is hidden by visibility, which the elements inside it take from it unless they say otherwise
const hiddenBy = (el, inherited) => {
  const own = styled(el, 'visibility') ?? el.attrs.visibility;
  if (/^\s*visible\b/i.test(own ?? '')) return false;
  return /^\s*(hidden|collapse)\b/i.test(own ?? '') || inherited;
};
// The transform attribute, with a warning where the style attribute has one too: that one is not read
function placedBy(el, findings, where) {
  const inStyle = styled(el, 'transform');
  if (inStyle && !/^none\b/i.test(inStyle))
    findings.push({
      level: 'warn',
      text: `${where}: the transform "${inStyle}" is in a style attribute, which is not read, so it is ignored`,
      code: 'svg.transform',
    });
  return parseTransform(el.attrs.transform, findings, where);
}

/**
 * An SVG drawing as strokes in millimetres, on the page: x to the right, y down, from the top left, as the file has
 * them. Curves are flattened so a stroke stays within half the tolerance of the curve, leaving the other half for
 * planToolpath.
 * @param {string} svgText
 * @param {{ tolerance?: number, unit?: 'mm' | 'px' | number }} [opts] tolerance in mm (default 0.1); unit: the mm in one user unit, overriding the file's own size
 * @returns {{ strokes: Stroke[], width: number, height: number, findings: object[] }}
 */
export function svgToStrokes(svgText, opts = {}) {
  if (typeof svgText !== 'string' || !svgText.trim())
    throw refusal(
      'svg.input',
      `svgToStrokes: give the SVG's text (got ${svgText === '' ? 'an empty string' : typeof svgText})`,
    );
  const { tolerance = 0.1 } = opts;
  if (!Number.isFinite(tolerance) || !(tolerance > 0))
    throw refusal('svg.tolerance', `svgToStrokes: tolerance is a distance in mm, above 0 (got ${shown(tolerance)})`);
  const root = parseXML(svgText),
    rootEl = root.children.find((e) => local(e.name) === 'svg');
  if (!rootEl) throw refusal('svg.input', 'svgToStrokes: no <svg> element in this text');
  const findings = [],
    strokes = [],
    tol = tolerance / 2,
    counts = {},
    skipped = {},
    room = { left: MAX_POINTS };
  const vp = viewportMatrix(rootEl, opts, findings);
  const emit = (el, M, port) => {
    const tag = local(el.name);
    counts[tag] = (counts[tag] || 0) + 1;
    const base = el.attrs.id || `${tag}${counts[tag]}`;
    shapeSubs(el, port, findings, base).forEach((sub, i, all) => {
      const s = strokeOf(sub, M, tol, room);
      if (s.points.length >= 2)
        strokes.push({ name: all.length > 1 ? `${base}#${i + 1}` : base, points: s.points, closed: s.closed });
    });
  };
  const walk = (el, M, port, inherited) => {
    const tag = local(el.name);
    if (SKIP.has(tag) || leftOut(el)) return;
    const hidden = hiddenBy(el, inherited);
    if (hidden && !HOLDS.has(tag)) return; // (a shape inside a hidden group may still say it is visible)
    if (NOTE.has(tag)) {
      skipped[tag] = (skipped[tag] || 0) + 1;
      return;
    }
    const here = multiply(M, placedBy(el, findings, el.attrs.id || tag));
    if (tag === 'svg') {
      const len = lengthIn(port, findings, el.attrs.id || tag);
      const x = len(el.attrs.x, 'x'),
        y = len(el.attrs.y, 'y');
      const inner = viewportMatrix(el, opts, findings, len);
      const N = multiply(multiply(here, [1, 0, 0, 1, x, y]), inner.M);
      for (const c of el.children) walk(c, N, viewportOf(inner, port), hidden);
    } else if (HOLDS.has(tag)) {
      for (const c of el.children) walk(c, here, port, hidden);
    } else if (SHAPES.has(tag)) emit(el, here, port);
  };
  const top = placedBy(rootEl, findings, 'svg'),
    page = viewportOf(vp, { width: 0, height: 0, perMm: { x: 1, y: 1 } });
  for (const c of leftOut(rootEl) ? [] : rootEl.children) walk(c, multiply(vp.M, top), page, hiddenBy(rootEl, false));
  for (const [tag, n] of Object.entries(skipped))
    findings.push({
      level: 'warn',
      text: `${n} <${tag}> element${n > 1 ? 's' : ''} not drawn (only paths and shapes are read; convert text to paths first)`,
      code: 'svg.skipped',
      refs: { tag, count: n },
    });
  return { strokes, width: vp.width, height: vp.height, findings };
}
