import { jointType, jointValues, placeItems } from './model-link/model-link.mjs';
import { mul, inv } from './model-link/matrix.mjs';
import { $, el } from './common.mjs';
import { creases } from './scene.mjs';

// ---------- motion ----------
// A link with joints (motion in model-link.mjs): a slider for each joint that doesn't follow another, and a button for
// each named pose. The parts come in placed at the link's pose; each moves with its item, by where its item is now
// against where it was. When a slider is let go, a quick look for parts pushed into each other: a corner of one inside
// the other. The real check is cad check --sweep; this one misses parts that cross without a corner going in.
export function moving(mo, parts, mid, alts = new Map()) {
  const listeners = [];
  const start = jointValues(mo, mo.pose),
    was = placeItems(mo, start).map(inv);
  // A pose's shapes (mo.swap): each listed part drawn as its pose shape, every other part as it came
  for (const p of parts) p.own = p.g;
  const edges = new Map(),
    shapeFor = (name) => new Map((mo.swap?.[name] || []).map(([k, alt]) => [k, alts.get(alt)]));
  const reshape = (name) => {
    const swap = shapeFor(name);
    for (const p of parts) {
      const g = swap.get(p.k) || p.own;
      if (p.g === g) continue;
      p.g = g;
      p.mesh.geometry = g;
      if (!edges.has(g)) edges.set(g, creases(g, 25));
      p.creases.geometry = edges.get(g);
      if (p.wire) {
        p.node.remove(p.wire);
        p.wire = null;
      } // drawn again from the new shape when it's next wanted
    }
  };
  // JSCAD's Z-up, centred, as the page draws it (three's Y-up): (x, y, z) -> (x, z, -y) - mid
  const C = [1, 0, 0, -mid.x, 0, 0, 1, -mid.y, 0, -1, 0, -mid.z],
    Ci = inv(C);
  let values = structuredClone(start),
    moved = [];
  const free = mo.joints.filter((j) => !j.follow && j.dofs.length);
  const place = () => {
    const now = placeItems(mo, jointValues(mo, values));
    moved = now.map((w, i) => mul(mul(C, mul(w, was[i])), Ci));
    for (const p of parts) {
      const i = mo.part[p.k],
        d = i >= 0 ? moved[i] : null;
      if (d) p.moved.matrix.set(...d, 0, 0, 0, 1);
      else p.moved.matrix.identity();
      p.moved.matrixWorldNeedsUpdate = true;
    }
    for (const f of listeners) f(now, values);
  };
  const sliders = [];
  for (const j of free)
    j.dofs.forEach(([lo, hi], d) => {
      // (the type's entry in model-link's JOINTS: an own entry, by name, as decode() checked the link's type against)
      const type = jointType(j.type),
        angle = type?.dofs[d] === 'angle',
        unit = angle ? '°' : ' mm';
      const name = `${j.label || j.id}${j.dofs.length > 1 ? ` ${type?.axes?.[d] ?? type?.dofs[d]}` : ''}`;
      const row = el('label', 'joint'),
        out = el('b'),
        input = Object.assign(el('input'), {
          type: 'range',
          min: lo,
          max: hi,
          step: j.step ?? (angle ? 1 : Math.max(0.01, (hi - lo) / 400)),
        }); // a stepper's slider moves in its steps
      const show = () => {
        input.value = values[j.id][d];
        out.textContent = `${Number(values[j.id][d].toFixed(angle ? 0 : 2))}${unit}`;
      };
      input.oninput = () => {
        values[j.id][d] = Number(input.value);
        show();
        place();
        pick(null);
        $('clash').textContent = '';
      };
      input.onchange = () => look();
      row.append(el('span', null, name), out, input);
      sliders.push(show);
      show();
      $('joints').append(row);
    });
  // Poses: buttons that set every joint
  const poses = Object.keys(mo.poses || {}),
    pick = (name) =>
      $('poses')
        .querySelectorAll('button')
        .forEach((b) => b.classList.toggle('on', b.textContent === name));
  const go = (name) => {
    values = jointValues(mo, name);
    for (const j of mo.joints) values[j.id] = [...values[j.id]];
    sliders.forEach((f) => f());
    reshape(name);
    place();
    pick(name);
    look();
  };
  if (poses.length > 1)
    $('poses').replaceChildren(
      ...poses.map((n) => {
        const b = el('button', null, n);
        b.onclick = () => go(n);
        return b;
      }),
    );
  pick(mo.pose);
  // The quick look: pairs of parts whose items have moved against each other (or that are in a pose shape), boxes first, then corners inside
  const allow = new Set((mo.allow || []).map(([a, b]) => `${a},${b}`));
  const pos = (p, d) => {
    const a = p.g.getAttribute('position').array,
      o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i],
        y = a[i + 1],
        z = a[i + 2];
      o[i] = d[0] * x + d[1] * y + d[2] * z + d[3];
      o[i + 1] = d[4] * x + d[5] * y + d[6] * z + d[7];
      o[i + 2] = d[8] * x + d[9] * y + d[10] * z + d[11];
    }
    return o;
  };
  const boxOf = (a) => {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < a.length; i++) {
      const k = i % 3;
      if (a[i] < lo[k]) lo[k] = a[i];
      if (a[i] > hi[k]) hi[k] = a[i];
    }
    return { lo, hi };
  };
  const same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  // Inside: a ray along x crosses the part's faces an odd number of times (faces kept in a grid over y and z)
  const grid = (a, box) => {
    const n = 24,
      cells = Array.from({ length: n * n }, () => []),
      sy = (box.hi[1] - box.lo[1]) / n || 1,
      sz = (box.hi[2] - box.lo[2]) / n || 1;
    const cell = (y, z) =>
      Math.min(n - 1, Math.max(0, Math.floor((y - box.lo[1]) / sy))) * n +
      Math.min(n - 1, Math.max(0, Math.floor((z - box.lo[2]) / sz)));
    for (let t = 0; t < a.length; t += 9) {
      const y0 = Math.min(a[t + 1], a[t + 4], a[t + 7]),
        y1 = Math.max(a[t + 1], a[t + 4], a[t + 7]),
        z0 = Math.min(a[t + 2], a[t + 5], a[t + 8]),
        z1 = Math.max(a[t + 2], a[t + 5], a[t + 8]);
      const c0 = cell(y0, z0),
        c1 = cell(y1, z1);
      for (let i = Math.floor(c0 / n); i <= Math.floor(c1 / n); i++)
        for (let k = c0 % n; k <= c1 % n; k++) cells[i * n + k].push(t);
    }
    return {
      a,
      box,
      inside: (x, y, z) => {
        if (x < box.lo[0] || x > box.hi[0] || y < box.lo[1] || y > box.hi[1] || z < box.lo[2] || z > box.hi[2])
          return false;
        let hits = 0;
        for (const t of cells[cell(y, z)]) {
          // y-z barycentric test for a ray along +x, nudged off edges
          const py = y + 1.3e-5,
            pz = z + 1.7e-5,
            ay = a[t + 1],
            az = a[t + 2],
            by = a[t + 4],
            bz = a[t + 5],
            cy = a[t + 7],
            cz = a[t + 8];
          const det = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
          if (Math.abs(det) < 1e-12) continue;
          const u = ((py - ay) * (cz - az) - (pz - az) * (cy - ay)) / det,
            v = ((by - ay) * (pz - az) - (bz - az) * (py - ay)) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          if (a[t] + u * (a[t + 3] - a[t]) + v * (a[t + 6] - a[t]) > x) hits++;
        }
        return hits % 2 === 1;
      },
    };
  };
  // In by more than a touch: inside however the corner is nudged (a corner on the other part's face is touching it)
  const E = 0.05,
    deep = (g, x, y, z) =>
      g.inside(x, y, z) &&
      g.inside(x + E, y, z) &&
      g.inside(x - E, y, z) &&
      g.inside(x, y + E, z) &&
      g.inside(x, y - E, z) &&
      g.inside(x, y, z + E) &&
      g.inside(x, y, z - E);
  const look = () => {
    const live = parts.filter((p) => p.mesh.visible || p.creases.visible),
      at = new Map(),
      hit = new Set(),
      pairs = [];
    const d = (p) => moved[mo.part[p.k]] || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const get = (p) => {
      if (!at.has(p)) {
        const a = pos(p, d(p));
        at.set(p, { a, box: boxOf(a) });
      }
      return at.get(p);
    };
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const p = live[i],
          q = live[j];
        const reshaped = p.g !== p.own || q.g !== q.own; // a part in its pose shape is looked at even where nothing moved
        if (
          mo.part[p.k] === mo.part[q.k] ||
          (same(d(p), d(q)) && !reshaped) ||
          allow.has(`${Math.min(p.k, q.k)},${Math.max(p.k, q.k)}`)
        )
          continue;
        const A = get(p),
          B = get(q),
          lo = [0, 1, 2].map((k) => Math.max(A.box.lo[k], B.box.lo[k])),
          hi = [0, 1, 2].map((k) => Math.min(A.box.hi[k], B.box.hi[k]));
        if ([0, 1, 2].some((k) => hi[k] - lo[k] < 0.05)) continue; // apart, or only touching
        const into = (X, Y) => {
          Y.g ||= grid(Y.a, Y.box);
          for (let v = 0; v < X.a.length; v += 3) {
            const x = X.a[v],
              y = X.a[v + 1],
              z = X.a[v + 2];
            if (
              x >= lo[0] - 1e-6 &&
              x <= hi[0] + 1e-6 &&
              y >= lo[1] - 1e-6 &&
              y <= hi[1] + 1e-6 &&
              z >= lo[2] - 1e-6 &&
              z <= hi[2] + 1e-6 &&
              deep(Y.g, x, y, z)
            )
              return true;
          }
          return false;
        };
        if (into(A, B) || into(B, A)) {
          hit.add(p);
          hit.add(q);
          pairs.push(`${p.name.split('.')[0]} and ${q.name.split('.')[0]}`);
        }
      }
    for (const p of parts) p.faces.emissive?.setHex(hit.has(p) ? 0x7a2a18 : 0x000000);
    const c = $('clash');
    c.classList.toggle('hit', pairs.length > 0);
    c.textContent = pairs.length
      ? `Collides: ${[...new Set(pairs)].slice(0, 3).join('; ')}${pairs.length > 3 ? ` and ${pairs.length - 3} more` : ''}`
      : 'Nothing collides here (a quick look)';
  };
  $('motion').hidden = !free.length && poses.length < 2;
  // A gait (mo.sequence): play its frames in time, the joints it names set as the frames say, and scrub through them by hand
  if (mo.sequence?.q?.length) {
    const seq = mo.sequence,
      row = el('div', 'row'),
      btn = el('button', null, 'Play gait'),
      scrub = Object.assign(el('input'), { type: 'range', min: 0, max: 1, step: 0.001, value: 0 });
    scrub.setAttribute('aria-label', 'Where in the gait');
    row.append(btn, scrub);
    $('poses').after(row);
    let playing = false,
      last = 0,
      phase = 0;
    const show = (t) => {
      phase = t - Math.floor(t);
      const n = seq.q.length,
        x = phase * n,
        a = Math.floor(x) % n,
        b = (a + 1) % n,
        k = x - Math.floor(x);
      set(
        seq.names,
        seq.q[a].map((v, i) => v + (seq.q[b][i] - v) * k),
      );
      scrub.value = phase;
    };
    const tick = (now) => {
      if (!playing) return;
      if (last) show(phase + (now - last) / 1000 / seq.period);
      last = now;
      requestAnimationFrame(tick);
    };
    btn.onclick = () => {
      playing = !playing;
      btn.textContent = playing ? 'Pause' : 'Play gait';
      last = 0;
      if (playing) requestAnimationFrame(tick);
    };
    scrub.oninput = () => {
      playing = false;
      btn.textContent = 'Play gait';
      show(Number(scrub.value));
    };
  }
  place();
  // For the pen and the playback: set some joints (the chain's), and hear of every move
  // A joint behind a gearbox (a follower) is moved by the motor's shaft it follows, here as everywhere
  const set = (names, q) => {
    names.forEach((n, i) => {
      let j = mo.joints.find((x) => x.id === n),
        v = q[i];
      while (j?.follow) {
        const [lead, r = 1, o = 0] = j.follow;
        v = (v - o) / r;
        j = mo.joints.find((x) => x.id === lead);
      }
      if (j) values[j.id] = [v];
    });
    values = jointValues(mo, values);
    sliders.forEach((f) => f());
    place();
    pick(null);
    $('clash').textContent = '';
  };
  return {
    reset: () => go(mo.pose || null),
    set,
    listen: (f) => {
      listeners.push(f);
      place();
    },
    values: () => values,
  };
}
