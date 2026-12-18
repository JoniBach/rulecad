import { BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial } from './three.min.js';

// ---------- wires ----------
// A machine's wires, drawn faint along their routes and moving with the items they run between. Never parts: nothing
// in the page checks them, downloads them or lists them.
export function wireLines(list, turn, mid, motion) {
  const pts = list.flatMap(([, route]) => route.slice(1).flatMap((p, i) => [route[i], p])),
    count = pts.length,
    pos = new Float32Array(count * 3);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const lines = new LineSegments(g, new LineBasicMaterial({ color: 0x4f7281, transparent: true, opacity: 0.8 }));
  turn.add(lines);
  const draw = (worlds) => {
    const a = g.getAttribute('position').array;
    pts.forEach(([item, x, y, z], i) => {
      const W = worlds?.[item],
        wx = W ? W[0] * x + W[1] * y + W[2] * z + W[3] : x,
        wy = W ? W[4] * x + W[5] * y + W[6] * z + W[7] : y,
        wz = W ? W[8] * x + W[9] * y + W[10] * z + W[11] : z;
      a[i * 3] = wx - mid.x;
      a[i * 3 + 1] = wz - mid.y;
      a[i * 3 + 2] = -wy - mid.z;
    });
    g.getAttribute('position').needsUpdate = true;
    g.computeBoundingSphere();
  };
  if (motion) motion.listen(draw);
  else draw(null);
}
