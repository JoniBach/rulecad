// The project view's model (view.mjs): each part's shape as three draws it, centred on the turning axis, its crease
// lines, and the scene round it. project.mjs shows it.
import {
  Scene,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  LineSegments,
  LineBasicMaterial,
  AmbientLight,
  DirectionalLight,
  Group,
  Vector3,
  Box3,
} from './three.min.js';
import { triangles, partsOf, posesOf } from './model-link/model-link.mjs';

// The lines where a part's faces meet at more than deg degrees, and its open edges. Unlike three's EdgesGeometry, an
// edge pairs up whichever way its triangles run, and a face folded flat back on itself is no crease: a link snaps its
// corners to a grid, which can turn a long thin triangle over (as on a board's face between its holes), and three would
// edge each one in white. A triangle with no area has no say.
export function creases(g, deg) {
  const pos = g.getAttribute('position').array,
    key = (i) => `${Math.round(pos[i] * 1e4)},${Math.round(pos[i + 1] * 1e4)},${Math.round(pos[i + 2] * 1e4)}`;
  const edges = new Map(),
    cos = Math.cos((deg * Math.PI) / 180),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  for (let i = 0; i < pos.length; i += 9) {
    a.fromArray(pos, i);
    b.fromArray(pos, i + 3);
    c.fromArray(pos, i + 6);
    const n = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)),
      len = n.length(),
      normal = len > 1e-12 ? n.divideScalar(len) : null;
    for (let k = 0; k < 3; k++) {
      const u = i + k * 3,
        v = i + ((k + 1) % 3) * 3,
        ku = key(u),
        kv = key(v);
      if (ku === kv) continue;
      const id = ku < kv ? `${ku}|${kv}` : `${kv}|${ku}`,
        e = edges.get(id) || { u, v, uses: 0, normals: [] };
      e.uses++;
      if (normal) e.normals.push(normal);
      edges.set(id, e);
    }
  }
  const out = [];
  for (const e of edges.values()) {
    const [n0, ...rest] = e.normals,
      sharp = rest.some((n) => {
        const d = n.dot(n0);
        return d < cos && d > -0.9998;
      });
    if (e.uses === 1 || sharp) out.push(...pos.slice(e.u, e.u + 3), ...pos.slice(e.v, e.v + 3));
  }
  const lines = new BufferGeometry();
  lines.setAttribute('position', new Float32BufferAttribute(out, 3));
  return lines;
}

// Each part is drawn three ways (faces, crease lines, every triangle's edges); its style picks which show:
//   solid (faces + creases), wire (every edge), xray (see-through faces + creases), faint (creases in ink-3), hidden.
// A part's style is "auto" until set: supports and references are faint, real parts follow the view mode.
// The inks are view.css's --ink-1 to --ink-3: change them together (test/a11y.test.mjs holds them the same).
export const INK = { 1: 0xffffff, 2: 0xb4b4b4, 3: 0x8a8a8a },
  STYLES = ['auto', 'solid', 'wire', 'xray', 'faint'];

// What a key does to the model on show, with the keyboard on the canvas (issue #540): { turn, tilt, zoom }, the turn
// and the tilt to add, in radians, and the factor to move the camera's distance by (under 1 comes closer); null for a
// key it leaves to the page. Left and right turn it, up and down tilt it, plus and minus zoom in and out.
const STEP = Math.PI / 24; // 7.5° a press
export function stageKey(key) {
  const move = {
    ArrowLeft: { turn: -STEP },
    ArrowRight: { turn: STEP },
    ArrowUp: { tilt: -STEP },
    ArrowDown: { tilt: STEP },
    '+': { zoom: 1 / 1.2 },
    '=': { zoom: 1 / 1.2 }, // (+ without shift, on most keyboards)
    '-': { zoom: 1.2 },
    _: { zoom: 1.2 },
  }[key];
  return move ? { turn: 0, tilt: 0, zoom: 1, ...move } : null;
}

// The model's parts, drawn: { parts, box, mid, r, turn, tilt, scene, alts }. Each part ({ k, name, role, label, g, ... })
// with its faces, creases and the groups that turn and move it; box, mid and r: the whole model's box, its middle and
// half its diagonal; turn and tilt: the groups a drag turns; alts: the shapes parts take only in some poses.
export function modelParts(model) {
  // Parts: JSCAD's Z-up becomes three's Y-up; everything centred on the turning axis
  const parts = partsOf(model).map((part, k) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(triangles(model, part).flat(2), 3));
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    g.computeBoundingBox();
    return {
      k,
      name: part[0],
      role: part[1],
      label: part[2],
      g,
      visible: true,
      style: 'auto',
      ticked: part[1] !== 'reference',
    }; // references only check a fit
  });
  const box = new Box3();
  parts.forEach((p) => box.union(p.g.boundingBox));
  const mid = box.getCenter(new Vector3()),
    r = box.getSize(new Vector3()).length() / 2 || 1;
  const turn = new Group(),
    tilt = new Group();
  for (const p of parts) {
    p.g.translate(-mid.x, -mid.y, -mid.z);
    p.g.computeBoundingBox();
    p.faces = new MeshLambertMaterial({
      color: 0x3a3a3a,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      transparent: true,
    });
    p.creaseInk = new LineBasicMaterial({ color: INK[1] });
    p.wireInk = new LineBasicMaterial({ color: INK[2] });
    p.mesh = new Mesh(p.g, p.faces);
    p.creases = new LineSegments(creases(p.g, 25), p.creaseInk);
    p.wire = null; // made the first time it's needed
    p.node = new Group();
    p.node.add(p.mesh, p.creases);
    p.mesh.userData.part = p;
    p.moved = new Group();
    p.moved.matrixAutoUpdate = false;
    p.moved.add(p.node); // where its joints move it (motion)
    turn.add(p.moved);
  }
  tilt.add(turn);
  tilt.rotation.x = 0.45;
  const scene = new Scene();
  scene.add(tilt, new AmbientLight(0xffffff, 0.6));
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-1, 2, 1.5);
  scene.add(sun);

  // The shapes parts take only in some poses (a flexure bent), ready to swap in: made as the parts are
  const alts = new Map(
    posesOf(model).map(({ k, part }) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(triangles(model, part).flat(2), 3));
      g.rotateX(-Math.PI / 2);
      g.translate(-mid.x, -mid.y, -mid.z);
      g.computeVertexNormals();
      g.computeBoundingBox();
      return [k, g];
    }),
  );
  return { parts, box, mid, r, turn, tilt, scene, alts };
}
