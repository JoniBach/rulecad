import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  LineSegments,
  LineBasicMaterial,
  Group,
  Raycaster,
  Vector2,
  Vector3,
  Plane,
  Points,
  PointsMaterial,
} from './three.min.js';
import { $, toView } from './common.mjs';
import { marginStrip } from './strip.mjs';
import { player as makePlayer } from './playback.mjs';

// ---------- drawing with the machine ----------
// A link with a task (a pen and a sheet): the sheet and the region the arm reaches drawn on the model, the pen dragged
// by hand and the joints following through inverse kinematics in the page, a step file played with its drawn line in
// its predicted-error colour, and a strip of the margins (torque, reach, accuracy, heat) at the pose on show.
// The strip is strip.mjs, the playback playback.mjs.
export async function drawing(model, motion, { turn, tilt, camera, renderer, mid, spin }) {
  const T = model.task,
    { chainFromMotion, ik, fk, jacobian } = await import('./robots/robots.mjs'),
    { marginAt } = await import('./robots/kinematics.mjs');
  const chain = chainFromMotion(model.motion, { tip: T.item, tool: T.point }),
    P = T.plane,
    names = chain.names,
    mo = model.motion,
    cos = Math.abs(P.n[2]);
  const inView = toView(mid),
    fromView = ([x, y, z]) => [x + mid.x, -(z + mid.z), y + mid.y],
    lift = 0.4;
  const onPlane = (x, y, up = lift) => [0, 1, 2].map((k) => P.at[k] + P.u[k] * x + P.v[k] * y + P.n[k] * up),
    W2 = P.width / 2,
    H2 = P.height / 2;
  const planeXY = (p) => {
    const d = [0, 1, 2].map((k) => p[k] - P.at[k]);
    return [d[0] * P.u[0] + d[1] * P.u[1] + d[2] * P.u[2], d[0] * P.v[0] + d[1] * P.v[1] + d[2] * P.v[2]];
  };
  const geo = (list) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(list.flatMap(inView), 3));
    return g;
  };
  const layer = new Group();
  turn.add(layer);
  const outline = new LineSegments(
    geo(
      [
        [-W2, -H2],
        [W2, -H2],
        [W2, -H2],
        [W2, H2],
        [W2, H2],
        [-W2, H2],
        [-W2, H2],
        [-W2, -H2],
      ].map(([x, y]) => onPlane(x, y)),
    ),
    new LineBasicMaterial({ color: 0xffffff }),
  );
  const pen = new Points(
    geo([onPlane(0, 0)]),
    new PointsMaterial({ color: 0xffffff, size: 11, sizeAttenuation: false, depthTest: false, transparent: true }),
  );
  pen.renderOrder = 4;
  layer.add(outline, pen);
  const trail = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0xffffff })),
    trailAt = [];
  trail.visible = false;
  layer.add(trail);
  const say = (id, t, bad) => {
    $(id).textContent = t;
    $(id).classList.toggle('hit', !!bad);
  };
  // What the arm reaches on this plane, off the page's thread: the sheet, and a margin round it
  const flat = (cells, colour, opacity) => {
    const pos = cells.flatMap(([x, y, z], i, a) => {
      const c = a.step,
        [u, v] = planeXY([x, y, z]),
        s = onPlane;
      return [
        s(u - c, v - c, lift / 2),
        s(u + c, v - c, lift / 2),
        s(u + c, v + c, lift / 2),
        s(u - c, v - c, lift / 2),
        s(u + c, v + c, lift / 2),
        s(u - c, v + c, lift / 2),
      ];
    });
    const g = geo(pos);
    const m = new Mesh(
      g,
      new MeshLambertMaterial({
        color: 0x000000,
        emissive: colour,
        transparent: true,
        opacity,
        side: 2,
        depthWrite: false,
      }),
    );
    m.renderOrder = 1;
    return m;
  };
  const area = { width: P.width * 1.5, height: P.height * 1.5 },
    step = Math.max(1, Math.min(P.width, P.height) / 36),
    worker = new Worker(new URL('./reach.mjs', import.meta.url), { type: 'module' });
  let reachNote = '';
  worker.onmessage = ({ data }) => {
    worker.terminate();
    if (data.error) {
      say('toolsay', `The reach couldn't be worked out here: ${data.error}`, true);
      return;
    }
    const halve = step / 2,
      cells = data.cells.map((c) => [...c, ...planeXY(c)]),
      on = cells.filter((c) => Math.abs(c[4]) <= W2 + halve && Math.abs(c[5]) <= H2 + halve);
    const reachable = cells.filter((c) => c[3]),
      missing = on.filter((c) => !c[3]);
    reachable.step = halve;
    missing.step = halve;
    layer.add(flat(reachable, 0x2f7f9f, 0.3));
    if (missing.length) layer.add(flat(missing, 0xc0442c, 0.55));
    reachNote = `${on.filter((c) => c[3]).length} of ${on.length} points on the sheet in reach`;
    $('tool').dataset.reach = String(reachable.length);
    if (!mode.checked && !busy) say('toolsay', reachNote);
  };
  worker.onerror = (e) =>
    say('toolsay', `The reach couldn't be worked out here (${e.message || 'the worker failed'})`, true);
  worker.postMessage({
    motion: { items: mo.items, joints: mo.joints },
    tip: T.item,
    tool: T.point,
    sheet: { ...area, at: P.at, normal: P.n, u: P.u },
    step,
    elbow: T.elbow,
  });

  // ---------- the strip: margins at this pose (strip.mjs) ----------
  const updateStrip = marginStrip({ T, mo, chain, names, marginAt, jacobian });
  let current = names.map((n) => motion.values()[n][0]),
    tipAt = fk(chain, current).position;
  const moved = (worlds, values) => {
    current = names.map((n) => values[n][0]);
    tipAt = fk(chain, current).position;
    const at = inView(onPlane(...planeXY(tipAt))),
      a = pen.geometry.getAttribute('position');
    a.setXYZ(0, ...at);
    a.needsUpdate = true;
    pen.geometry.computeBoundingSphere();
    updateStrip(worlds, current, tipAt);
  };
  motion.listen(moved);

  // ---------- the pen, dragged ----------
  const mode = $('toolmode');
  $('tool').hidden = false;
  let busy = false,
    lastGood = null,
    down = false;
  const ray = new Raycaster(),
    at = new Vector2(),
    world = new Plane(),
    hit = new Vector3();
  const viewOn = new Vector3(),
    viewN = new Vector3(),
    onView = inView(onPlane(0, 0, 0)),
    nView = [P.n[0], P.n[2], -P.n[1]]; // (a direction, so no centring)
  viewOn.fromArray(onView);
  viewN.fromArray(nView);
  const pointOf = (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    at.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    turn.updateWorldMatrix(true, false);
    ray.setFromCamera(at, camera);
    world.setFromNormalAndCoplanarPoint(viewN.clone().normalize(), viewOn).applyMatrix4(turn.matrixWorld);
    if (!ray.ray.intersectPlane(world, hit)) return null;
    return planeXY(fromView(turn.worldToLocal(hit.clone()).toArray()));
  };
  const follow = ([x, y]) => {
    const target = onPlane(x, y, 0);
    let r;
    try {
      r = ik(chain, target, { ...(T.elbow ? { elbow: T.elbow } : {}), start: lastGood ?? current });
    } catch (e) {
      say('toolsay', e.message, true);
      return;
    }
    const onSheet = Math.abs(x) <= W2 && Math.abs(y) <= H2;
    if (!r.ok) {
      pen.material.color.setHex(0xe8806a);
      say('toolsay', `Out of reach: ${r.reason}`, true);
      return;
    }
    pen.material.color.setHex(0xffffff);
    lastGood = r.q;
    motion.set(names, r.q);
    say(
      'toolsay',
      `${names.map((n, i) => `${mo.joints.find((j) => j.id === n)?.label || n} ${r.q[i].toFixed(1)}°`).join(', ')}. Pen at ${x.toFixed(1)}, ${y.toFixed(1)} mm${onSheet ? '' : ', off the sheet'}`,
    );
    if (onSheet) {
      const v = inView(onPlane(x, y));
      if (trailAt.length >= 6) trailAt.push(...trailAt.slice(-3), ...v);
      else trailAt.push(...v);
      trail.geometry.dispose();
      trail.geometry = new BufferGeometry();
      trail.geometry.setAttribute('position', new Float32BufferAttribute(trailAt, 3));
      trail.visible = true;
    }
  };
  mode.onchange = () => {
    spin(false);
    busy = true;
    if (mode.checked) {
      if (cos > 0.7) tilt.rotation.x = 1.15;
      lastGood = current;
      say('toolsay', 'Drag the pen across the sheet: the joints follow');
    } else {
      say('toolsay', reachNote);
      busy = false;
    }
  };
  const press = (e) => {
    if (!mode.checked || e.button > 0) return false;
    const p = pointOf(e);
    if (!p || Math.abs(p[0]) > area.width / 2 || Math.abs(p[1]) > area.height / 2) return false;
    player.stop();
    down = true;
    follow(p);
    return true;
  };
  const drag = (e) => {
    if (!down) return false;
    const p = pointOf(e);
    if (p) follow(p);
    return true;
  };
  const release = () => {
    if (!down) return false;
    down = false;
    return true;
  };

  // ---------- playback (playback.mjs) ----------
  const player = makePlayer({ T, names, chain, fk, motion, layer, inView, onPlane, planeXY, say, spin });
  $('play').onclick = () => player.toggle();
  $('scrub').oninput = (e) => {
    player.stop();
    if (window.rulecadTool?.time) player.seek(Number(e.target.value) * window.rulecadTool.time);
  };
  const speed = $('speed');
  let last = 0;
  // A step file chosen, or dropped anywhere on the page
  const openFile = async (file) => {
    if (!file) return;
    try {
      player.load(JSON.parse(await file.text()));
    } catch (e) {
      say('playsay', `${file.name} isn't a step file: ${e.message}`, true);
      $('player').hidden = false;
    }
  };
  $('stepload').onclick = () => $('stepfile').click();
  $('stepfile').onchange = (e) => openFile(e.target.files[0]);
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => {
    e.preventDefault();
    openFile(e.dataTransfer?.files?.[0]);
  });
  if (model.steps) player.load(model.steps);
  window.rulecadTool = Object.assign(window.rulecadTool || {}, {
    project: (x, y) => {
      const p = new Vector3(...inView(onPlane(x, y)));
      turn.localToWorld(p);
      p.project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return [((p.x + 1) / 2) * rect.width + rect.left, ((1 - p.y) / 2) * rect.height + rect.top];
    },
    pen: () => planeXY(tipAt),
    // every point drawn on the sheet (its outline, the pen, the reach, the trail and the played line), as numbers
    shapes: () => layer.children.map((o) => [...(o.geometry.getAttribute('position')?.array ?? [])]),
    ended: () => player.ended(),
  });
  return {
    press,
    drag,
    release,
    frame: (now) => {
      if (last) player.frame(Math.min(0.1, (now - last) / 1000), Number(speed.value) || 1);
      last = now;
    },
  };
}
