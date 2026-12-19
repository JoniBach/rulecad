import {
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  LineBasicMaterial,
  Vector3,
  Plane,
  Points,
  PointsMaterial,
} from './three.min.js';
import { triangles, partsOf } from './model-link/model-link.mjs';
import { $, toView } from './common.mjs';

// ---------- slicing ----------
// The model cut at a layer, as a printer builds it: the slider sets the layer, everything above it is clipped away, and
// the layer's outline is drawn in white. A worker cuts every layer (slice.mjs, with printcheck's islands) and the
// islands it finds, a layer's region with nothing under it that the printer would lay on air, are drawn in red: all of
// them while the whole part shows, those at or under the cut while slicing, the cut layer's own brightest. A button
// for each jumps to its layer. The printer's layer, overhang, line and support gap come from the link's rules when it
// has them. (The support gap: a part resting on a breakaway support, a gap above it, is on it and no island, as the
// print check has it.)
const RED = 0xe8806a;
export function slicing(model, parts, turn, mid, renderer, flatten) {
  const rule = (name, fallback) => {
    const r = (model.sheet || []).find((x) => x[1] === name && Number.isFinite(Number(x[2])));
    return r ? Number(r[2]) : fallback;
  };
  const printer = {
    layer: rule('layer', 0.2),
    overhang: rule('overhang', 45),
    line: rule('line', 0.42),
    support_gap: rule('support_gap', 0.2),
  };
  // JSCAD's Z up, centred, as the page draws it (common.mjs)
  const inView = toView(mid);
  const printed = parts.filter((p) => p.role !== 'reference'),
    raw = printed.flatMap((p) => triangles(model, partsOf(model)[p.k]).flat(2));
  const tris = Float32Array.from(raw);
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 2; i < tris.length; i += 3) {
    lo = Math.min(lo, tris[i]);
    hi = Math.max(hi, tris[i]);
  }
  const count = Number.isFinite(lo) ? Math.max(1, Math.round((hi - lo) / printer.layer)) : 0;
  const input = $('layer'),
    out = $('layerat'),
    note = $('islands'),
    list = $('islandlist'),
    on = $('slice');
  $('slicing').hidden = !count;
  if (!count) return { frame() {} };
  input.max = count;
  input.value = count;
  const local = new Plane(new Vector3(0, -1, 0), 0),
    world = new Plane(),
    clips = [];
  const materials = () => parts.flatMap((p) => [p.faces, p.creaseInk, p.wireInk]);
  // The cut layer's outline: every triangle crossing the layer's middle, cut there (in the page's own coordinates)
  const outline = new LineSegments(
    new BufferGeometry(),
    new LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }),
  );
  outline.renderOrder = 2;
  outline.visible = false;
  turn.add(outline);
  const cutAt = (L) => {
    const z = lo + (L - 0.5) * printer.layer,
      segs = [];
    for (let t = 0; t < tris.length; t += 9) {
      const pts = [];
      for (let k = 0; k < 3; k++) {
        const a = t + k * 3,
          b = t + ((k + 1) % 3) * 3;
        if (tris[a + 2] < z !== tris[b + 2] < z) {
          const u = (z - tris[a + 2]) / (tris[b + 2] - tris[a + 2]);
          pts.push(inView([tris[a] + u * (tris[b] - tris[a]), tris[a + 1] + u * (tris[b + 1] - tris[a + 1]), z]));
        }
      }
      if (pts.length === 2) segs.push(...pts[0], ...pts[1]);
    }
    outline.geometry.dispose();
    outline.geometry = new BufferGeometry();
    outline.geometry.setAttribute('position', new Float32BufferAttribute(segs, 3));
  };
  // Islands: red points over each one's area, seen through the model; the cut layer's own drawn larger and brighter
  const dots = (size, opacity) => {
    const d = new Points(
      new BufferGeometry(),
      new PointsMaterial({ color: RED, size, sizeAttenuation: false, depthTest: false, transparent: true, opacity }),
    );
    d.renderOrder = 3;
    turn.add(d);
    return d;
  };
  const all = dots(3, 0.85),
    here = dots(6, 1);
  let found = [];
  const fill = (d, islands) => {
    d.geometry.dispose();
    d.geometry = new BufferGeometry();
    d.geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        islands.flatMap((isl) => isl.cells.flatMap(([x, y]) => inView([x, y, isl.z]))),
        3,
      ),
    );
  };
  const layerOf = (isl) => Math.round((isl.z - lo) / printer.layer + 0.5);
  const show = () => {
    const L = Number(input.value),
      cutting = on.checked;
    out.textContent = `${L} of ${count} · ${(L * printer.layer).toFixed(1)} mm`; // the layer, and its top's height off the bed
    local.constant = lo + L * printer.layer - mid.y + 1e-4; // keep what's at or under the top of layer L
    for (const m of materials()) m.clippingPlanes = cutting ? clips : null;
    clips.length = 0;
    if (cutting) clips.push(world);
    outline.visible = cutting;
    if (cutting) cutAt(L);
    fill(all, cutting ? found.filter((isl) => layerOf(isl) < L) : found);
    fill(here, cutting ? found.filter((isl) => layerOf(isl) === L) : []);
  };
  renderer.localClippingEnabled = true;
  on.onchange = () => {
    if (on.checked) flatten();
    input.disabled = !on.checked;
    show();
  };
  input.oninput = () => {
    if (!on.checked) {
      on.checked = true;
      on.onchange();
    } else show();
  };
  input.disabled = true;
  // Cut every layer off the page's thread; the outline and the slider work meanwhile
  note.textContent = 'Slicing…';
  note.classList.remove('hit');
  const worker = new Worker(new URL('./slice.mjs', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.progress != null) {
      note.textContent = `Slicing… ${Math.round(data.progress * 100)}%`;
      return;
    }
    worker.terminate();
    found = data.islands;
    note.classList.toggle('hit', found.length > 0);
    note.textContent = found.length
      ? `${found.length === 1 ? 'An island' : `${found.length} islands`} when sliced: a layer's region with nothing under it, which the printer lays on air`
      : `No islands in ${data.layers} layers of ${printer.layer} mm`;
    list.replaceChildren(
      ...found.slice(0, 12).map((isl) => {
        const b = document.createElement('button');
        b.textContent = `z ${isl.z.toFixed(1)}`;
        b.title = `${isl.area.toFixed(1)} mm² at layer ${layerOf(isl)}: show it`;
        b.onclick = () => {
          input.value = layerOf(isl);
          if (!on.checked) {
            on.checked = true;
            on.onchange();
          } else show();
        };
        return b;
      }),
    );
    show();
  };
  worker.onerror = (e) => {
    note.textContent = `Couldn't slice it here (${e.message || 'the worker failed'})`;
  };
  const copy = tris.slice();
  worker.postMessage({ tris: copy, printer }, [copy.buffer]); // the page keeps its own, for the outline
  show();
  return {
    frame() {
      if (on.checked) world.copy(local).applyMatrix4(turn.matrixWorld);
    },
  };
}
