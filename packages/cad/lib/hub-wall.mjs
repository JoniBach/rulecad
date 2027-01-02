// The wall of a hub round a shaft, read from a slice across it: its outline, as segments round the axis at 0, 0. Rays go
// out from the axis, and what each meets is the hub as one solid, however many bodies it is drawn in. motors.mjs holds a
// shaft's fit to what is read here.

/** @typedef {[number[], number[]]} Seg a piece of the outline, with the solid on one side of it, the same all round */
/** @typedef {number[]} Walls where a ray goes in and out of the solid, from the axis outwards: in, out, in, out (mm) */

// How near a ray an edge's end lies to be on it (mm): past what a sum rounds off, and far under any real edge
const ON_RAY = 1e-9;
// How far to the side of a corner a ray passes it (mm, at the shaft's face). A gap of less than two of them is where two
// parts meet, rounded apart, not a slit
const HAIR = 0.0005;
const TURN = 2 * Math.PI;
const round = (a) => ((a % TURN) + TURN) % TURN;

// The way from the axis to the nearest point of a slice's outline (segments [p, q]), an angle: 0 where there is no outline
function nearestWall(segs) {
  let least = Infinity,
    way = 0;
  for (const [p, q] of segs) {
    const ex = q[0] - p[0],
      ey = q[1] - p[1],
      l2 = ex * ex + ey * ey,
      u = l2 > 0 ? Math.min(1, Math.max(0, -(p[0] * ex + p[1] * ey) / l2)) : 0,
      x = p[0] + u * ex,
      y = p[1] + u * ey,
      d = Math.hypot(x, y);
    if (d < least - 1e-9) [least, way] = [d, Math.atan2(y, x)]; // (of facets as near as each other, the first)
  }
  return way;
}

// The ways to look out from the axis for a slice's thinnest wall and for a gap right through it: just each side of every
// corner of its outline, `hair` (an angle) off it, and at most `step` apart between two corners. They are read from the
// outline alone, so a narrow groove or slit is met however the part is turned (issue #1080). Each with the number of the
// stretch between two corners it lies in
function outlineWays(segs, hair, step) {
  const corners = segs
      .flat()
      .map(([x, y]) => Math.atan2(y, x))
      .sort((a, b) => a - b),
    ways = [];
  corners.forEach((c, i) => {
    const from = c + hair,
      to = (corners[i + 1] ?? corners[0] + TURN) - hair;
    if (to < from) return; // (the same corner, met by its other edge)
    const n = Math.max(1, Math.ceil((to - from) / step));
    for (let k = 0; k <= n; k++) ways.push({ ang: from + ((to - from) * k) / n, between: i });
  });
  return ways;
}

// The outline's segments by the way they lie in, in slices of the turn, so that a ray is held against those it can meet
// and not against all of a finely drawn hub's (issue #1097)
function byWay(segs) {
  const n = Math.min(4096, Math.max(16, segs.length)),
    at = (a) => Math.floor((round(a) / TURN) * n) % n,
    slices = Array.from({ length: n }, () => []);
  for (const s of segs) {
    const [p, q] = s,
      a = Math.atan2(p[1], p[0]),
      turn = round(Math.atan2(q[1], q[0]) - a),
      // (the short way round from one end to the other; one that passes the axis itself may be met either way)
      [from, over] = turn <= Math.PI ? [a, turn] : [a + turn, TURN - turn],
      close = Math.PI - over < 1e-6,
      first = at(from) - 1,
      count = close ? n : Math.min(n, Math.ceil((over / TURN) * n) + 3);
    for (let k = 0; k < count; k++) slices[(first + k + n) % n].push(s);
  }
  return (/** @type {number} */ ang) => slices[at(ang)];
}

/**
 * What a ray meets: where it goes in and out of the solid. An edge is crossed where its two ends lie on different sides of
 * the ray, and an end on the ray itself counts as on one side, always the same one: so a corner two edges share is crossed
 * once, not twice, which read as a wall of no thickness (issue #1080). Each crossing goes into a body or out of one, by
 * which side its solid is on, and the ray is in the hub while it is in any of them: so bodies that overlap are one wall
 * (issue #1097), and so are two that meet.
 * @param {Seg[]} segs @param {number} ang @returns {Walls}
 */
function met(segs, ang) {
  const dx = Math.cos(ang),
    dy = Math.sin(ang),
    off = (p) => dx * p[1] - dy * p[0],
    crossed = [];
  for (const [p, q] of segs) {
    const a = off(p),
      b = off(q);
    if (a > -ON_RAY === b > -ON_RAY) continue;
    const u = Math.min(1, Math.max(0, a / (a - b))),
      t = dx * (p[0] + u * (q[0] - p[0])) + dy * (p[1] + u * (q[1] - p[1]));
    if (t > 1e-6) crossed.push({ t, into: a > b ? 1 : -1 });
  }
  crossed.sort((a, b) => a.t - b.t);
  // (the axis may lie in the solid itself: what goes out more often than in began inside)
  let inside = -crossed.reduce((n, c) => n + c.into, 0);
  const out = [];
  for (const { t, into } of crossed) {
    const was = inside !== 0;
    inside += into;
    if ((inside !== 0) === was) continue;
    // in again where it has only just come out: no gap, two bodies that meet
    if (!was && out.length && t - out[out.length - 1] < 2 * HAIR) out.pop();
    else out.push(t);
  }
  return out;
}

// Of what each ray meets, the walls that go right round the shaft: [from, to], by ray. A wall is followed from ray to ray
// both ways round, and one that comes to an end is none, back to where it grows out of one that does not: a springy
// tongue in the bore (issue #1097). Empty for every ray where no wall is followed all the way round
function goingRound(rays) {
  const n = rays.length,
    walls = rays.map(({ hits }) => {
      const list = [];
      for (let i = 0; i + 1 < hits.length; i += 2)
        if (hits[i + 1] - hits[i] > 1e-6) list.push({ from: hits[i], to: hits[i + 1], k: list.length, on: true });
      return list;
    });
  // Whether a wall met by ray i is the one met by the next ray, j. Between two corners of the outline the rays meet the
  // same edges, in the same order; past a corner, or where one body's outline crosses another's, it is the same where
  // the two lie at one distance from the axis, give or take how far a slanting wall moves from ray to ray
  const same = (i, j, a, b) => {
    if (rays[i].between === rays[j].between && walls[i].length === walls[j].length) return a.k === b.k;
    const slack = 4 * round(rays[j].ang - rays[i].ang) * Math.min(a.to, b.to);
    return Math.min(a.to, b.to) - Math.max(a.from, b.from) > -slack;
  };
  const todo = rays.map((_, i) => i);
  while (todo.length) {
    const i = todo.pop(),
      [before, after] = [(i + n - 1) % n, (i + 1) % n];
    let ended = false;
    for (const w of walls[i])
      if (
        w.on &&
        !(
          walls[before].some((x) => x.on && same(before, i, x, w)) &&
          walls[after].some((x) => x.on && same(i, after, w, x))
        )
      ) {
        w.on = false;
        ended = true;
      }
    if (ended) todo.push(before, after);
  }
  return walls.map((list) => list.filter((w) => w.on));
}

/**
 * A hub's bore and its wall, from a slice's outline round the axis, for a shaft of radius r.
 * @param {Seg[]} segs @param {number} r
 * @returns {{ inner: number[][], walls: Walls[], wall: number, ring: number[][] | null }}
 *   inner: [angle, how far the axis is from the solid that way], every 5° (the rays are counted from where the bore comes
 *   nearest the axis: the middle of its flat, or of a facet, so they lie the same way on the hub however it is turned, and
 *   a flat between two of them is not read as tight); walls: what every ray meets, none where it gets out through a gap;
 *   wall: the thinnest wall round the shaft, nearest it, a tongue in the bore left out; ring: where there is such a
 *   tongue, inner again with it left out, else null
 */
export function hubWall(segs, r) {
  const N = 72,
    first = nearestWall(segs),
    near = byWay(segs),
    even = Array.from({ length: N }, (_, k) => ({ ang: first + (TURN * k) / N, k, between: -1 })),
    rays = [...even, ...outlineWays(segs, HAIR / r, TURN / N)].map((w) => ({ ...w, hits: met(near(w.ang), w.ang) })),
    inner = rays.slice(0, N).map(({ ang, hits }) => [ang, hits[0]]),
    walls = rays.map((w) => w.hits);
  if (walls.some((h) => !h.length)) return { inner, walls, wall: Infinity, ring: null };
  // all in order round the axis, each of the 72 in the stretch of the outline's own rays each side of it
  const round_ = rays.map((w) => ({ ...w, a: round(w.ang) })).sort((a, b) => a.a - b.a),
    own = round_.map((w, i) => (w.k == null ? i : -1)).filter((i) => i >= 0);
  let next = 0;
  round_.forEach((w, i) => {
    if (w.k == null) return void next++;
    const [b, a] = [own[(next + own.length - 1) % own.length], own[next % own.length]].map((j) => round_[j]?.between);
    w.between = a === b ? a : -1 - i; // (between the two rays at a corner: a stretch of its own)
  });
  const going = goingRound(round_),
    whole = going.every((list) => list.length);
  let wall = Infinity,
    tongue = false;
  const ring = inner.map((x) => [...x]);
  round_.forEach((w, i) => {
    // (a ray that only grazes the tip of a corner goes in and out at one point: no wall is there)
    const nearest = whole ? going[i][0] : w.hits.length > 1 && { from: w.hits[0], to: w.hits[1] };
    if (!nearest) return;
    const thick = nearest.to - nearest.from;
    if (thick > 1e-6) wall = Math.min(wall, thick);
    if (whole && nearest.from - w.hits[0] > 2 * HAIR) {
      tongue = true;
      if (w.k != null) ring[w.k][1] = nearest.from;
    }
  });
  return { inner, walls, wall, ring: tongue ? ring : null };
}
