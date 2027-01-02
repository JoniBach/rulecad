// 3D models of parts (VRML meshes, STEP bounds, pin headers, boxes), and what a board gives a design: its Circuit JSON
// (render), the board and its parts as solids, its outputs, parts and holes.
import jscad from '@jscad/modeling';
import { counted, isText, opening } from './kicad-board.mjs';
import {
  above0,
  circuitGiven,
  from0,
  given,
  listOf,
  mapOf,
  leftOut,
  maybe,
  num,
  object,
  optionsGiven,
  point,
  refuse,
  shown,
} from './given.mjs';
import { leastDrill } from './board-basics.mjs';
import { r4 } from './geometry.mjs';
import { circuitJson } from './circuit.mjs';
import { holeShape } from './board-shape.mjs';

// A model within the text limit can still be made to unfold: a face of many corners is fanned into a triangle for
// every two characters of its list, each some hundred bytes once read, so a model of 12 MB filled the memory. Two
// million triangles (the most cad reads of any mesh; a part's model has thousands) and three points for each are the
// most that is read: past that the model is refused, the limit said.
const WRL_TRIANGLES = 2_000_000;
// What a list in a model's text holds between its commas, one at a time (never all of them at once as an array)
function* listed(list) {
  for (let at = 0; at <= list.length;) {
    const comma = list.indexOf(',', at),
      end = comma === -1 ? list.length : comma;
    yield list.slice(at, end);
    at = end + 1;
  }
}

/**
 * A VRML model (KiCad's .wrl) as triangles, in mm: [[x, y, z] x3, ...]. KiCad's models are in tenths of an inch, z up
 * out of the board, x and y as the footprint's (y towards its top). Faces with more than three corners are fanned.
 * Text of more than 64 MB is refused, with that limit said, and so is a model of more than 2 million triangles, or
 * of three times as many points in one shape (a part's model has thousands).
 * @param {string} text @param {number} [unit] mm per model unit (KiCad's: 2.54)
 * @param {{ triangles?: number }} [limits] the most triangles to read, if not 2 million
 * @returns {number[][][]}
 */
export function wrlMesh(text, unit = 2.54, limits = {}) {
  isText(text, 'the VRML model');
  given('wrlMesh', 'unit', unit, num);
  given('wrlMesh', 'limits', limits, object({ triangles: leftOut(from0) }, 'an object, { triangles }'));
  const { triangles: most = WRL_TRIANGLES } = limits,
    out = [],
    tooMany = (n, what) =>
      refuse('pcb.limit', `the VRML model has more than ${counted(n)} ${what}, the most @rulecad/pcb reads`, {
        field: 'text',
        got: opening(text),
      });
  // Each "coordIndex [ ... ]" with the "point [ ... ]" that follows it, found by walking the text once. (As one pattern
  // for the pair, every "coordIndex [" with no "]" or no points after it read on to the text's end: a model of 256 KB
  // of them took ten seconds, and one of the most that is read a week.)
  const index = /coordIndex\s*\[/g,
    points = /point\s*\[/g;
  for (let at = 0; ;) {
    index.lastIndex = at;
    if (!index.exec(text)) break;
    const corners = index.lastIndex,
      cornersEnd = text.indexOf(']', corners);
    if (cornersEnd === -1) break;
    points.lastIndex = cornersEnd + 1;
    if (!points.exec(text)) break;
    const places = points.lastIndex,
      placesEnd = text.indexOf(']', places);
    if (placesEnd === -1) break;
    at = placesEnd + 1;
    const pts = [];
    for (const p of listed(text.slice(places, placesEnd))) {
      // (a point is three numbers: what is too short to hold three is none, and no more than a fourth piece is cut,
      // which is enough to know that there are not three)
      if (p.length < 5) continue;
      const xyz = p
        .trim()
        .split(/\s+/, 4)
        .map((n) => Number(n) * unit);
      if (xyz.length === 3 && xyz.every(Number.isFinite) && pts.push(xyz) > 3 * most)
        tooMany(3 * most, 'points in one shape');
    }
    let face = [];
    for (const x of listed(text.slice(corners, cornersEnd))) {
      const n = Number(x.trim());
      if (n === -1) {
        if (out.length + face.length - 2 > most) tooMany(most, 'triangles');
        for (let i = 1; i + 1 < face.length; i++) out.push([pts[face[0]], pts[face[i]], pts[face[i + 1]]]);
        face = [];
      } else if (Number.isInteger(n) && pts[n] && face.push(n) - 2 > most) tooMany(most, 'triangles in one face');
    }
  }
  return out;
}

/**
 * A STEP model's size: the box round every point it lists ({ min: [x, y, z], max }, mm), with no geometry kernel. For a
 * model whose shape can't be shared (no licence) only its size is used, which is a fact about the part. Text of more
 * than 64 MB is refused, with that limit said.
 * @param {string} text @returns {{ min: number[], max: number[] } | null}
 */
export function stepBounds(text) {
  isText(text, 'the STEP model');
  const k = /SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/i.test(text)
    ? 1
    : /INCH/i.test(text)
      ? 25.4
      : /SI_UNIT\s*\(\s*\$\s*,\s*\.METRE\./i.test(text)
        ? 1000
        : 1;
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const m of text.matchAll(
    /CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*([-\d.Ee+]+)\s*,\s*([-\d.Ee+]+)\s*,\s*([-\d.Ee+]+)\s*\)/g,
  ))
    for (let i = 0; i < 3; i++) {
      const v = Number(m[i + 1]) * k;
      min[i] = Math.min(min[i], v);
      max[i] = Math.max(max[i], v);
    }
  return Number.isFinite(min[0]) ? { min: min.map(r4), max: max.map(r4) } : null;
}

// A box as triangles
/**
 * Pin headers under a board, for its 3D model: at each hole, a square pin through the board and a plastic spacer under
 * it, sized as a standard 2.54 mm male header (pin 0.64 mm square; spacer 2.54 mm square, 2.5 mm tall; 6 mm of pin
 * below it, 3 mm above). Give the result as a part's `model`: { boxes } in the part's frame, z from the board's top.
 * @param {{ x: number, y: number }[]} holes in the part's frame
 * @param {{ thickness?: number, pitch?: number, pin?: number, spacer?: number, below?: number, above?: number }} [o]
 *   in mm: { thickness = 1.6, pitch = 2.54, pin = 0.64, spacer = 2.5, below = 6, above = 3 }
 */
export function pinHeaders(holes, o = {}) {
  given('pinHeaders', 'holes', holes, listOf(point, 'a list of points, { x, y }'));
  const named = ['thickness', 'pitch', 'pin', 'spacer', 'below', 'above'];
  optionsGiven('pinHeaders', o, Object.fromEntries(named.map((k) => [k, leftOut(num)])));
  const { thickness = 1.6, pitch = 2.54, pin = 0.64, spacer = 2.5, below = 6, above = 3 } = o;
  const bottom = -thickness - spacer; // the spacer's underside, from the board's top
  return {
    boxes: holes.flatMap(({ x, y }) => [
      { min: [x - pitch / 2, y - pitch / 2, bottom], max: [x + pitch / 2, y + pitch / 2, -thickness] },
      { min: [x - pin / 2, y - pin / 2, bottom - below], max: [x + pin / 2, y + pin / 2, -thickness + above] },
    ]),
  };
}

function boxMesh({ min: [x0, y0, z0], max: [x1, y1, z1] }) {
  const v = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ];
  return [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7],
  ].map((f) => f.map((i) => v[i]));
}

// (null for a file that is not there or may not be read, as cad hands it: that part is drawn without its model)
const MESHES = mapOf(
  maybe({ is: 'a list of triangles', ok: Array.isArray }),
  'the meshes by file, { file: triangles }',
);
/**
 * Each part's 3D model on the board, as triangles in the board's frame (board bottom at z = 0, top at thickness): the
 * model's own scale, turn and offset as KiCad applies them, then its turn on the part (turn, where it has one) and the
 * part's place, as its pads take it: on the back mirrored in x, and hanging below. meshes: { file: triangles }
 * for models with a mesh; a model with only a box is drawn as that box, and one with boxes (pinHeaders) as those.
 * @param {object[]} json render's @param {{ thickness: number, meshes?: object }} o @returns {number[][][]}
 */
export function partModels(json, o) {
  circuitGiven('partModels', json, { board: false });
  given('partModels', 'o', o, object({ thickness: num, meshes: leftOut(MESHES) }, 'an object, { thickness, meshes }'));
  return modelsPlaced(json, o);
}
// The same, for what has been checked already
function modelsPlaced(json, { thickness, meshes = {} }) {
  const rad = Math.PI / 180,
    out = [];
  for (const c of json.filter((e) => e.type === 'cad_component' && e.rulecad_model)) {
    const m = c.rulecad_model,
      tris = m.mesh ? meshes[m.mesh] : m.box ? boxMesh(m.box) : m.boxes ? m.boxes.flatMap(boxMesh) : null;
    if (!tris) continue;
    const [sx, sy, sz] = m.scale ?? [1, 1, 1],
      [rx, ry, rz] = (m.rotate ?? [0, 0, 0]).map((a) => -a * rad),
      [ox, oy, oz] = m.offset ?? [0, 0, 0];
    const turn = (v) => {
      // KiCad's model turn: about x, then y, then z
      let [x, y, z] = v;
      [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
      [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
      [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
      return [x, y, z];
    };
    const back = m.layer === 'bottom',
      t = (m.rotation * Math.PI) / 180,
      ct = Math.cos(t),
      st = Math.sin(t),
      tt = (m.turn * Math.PI) / 180;
    const place = (v) => {
      let [x, y, z] = turn([v[0] * sx, v[1] * sy, v[2] * sz]);
      x += ox;
      y += oy;
      z += oz;
      if (m.turn) [x, y] = [x * Math.cos(tt) - y * Math.sin(tt), x * Math.sin(tt) + y * Math.cos(tt)]; // the model's own turn on its part (clone gives one)
      const m1 = back ? -1 : 1;
      return [r4(m.x + m1 * (ct * x - st * y)), r4(m.y + (st * x + ct * y)), r4(back ? -z : thickness + z)];
    };
    for (const tri of tris) out.push(tri.map(place));
  }
  return out;
}

// ---------- building ----------
/**
 * A board description made into Circuit JSON (circuit.mjs), every part placed and every track drawn by rule
 * (options.route: a router in place of the autorouter).
 */
export const render = (board, options) => circuitJson(board, options);

// the board and its holes as a solid needs them: real sizes, where the checks say what is wrong with any other
const FLAT = object({ center: point, width: above0, height: above0 });
// (one with no size, or none that is a number, is refused below in its own words)
const ENDS = { is: 'a finite size', ok: (v) => Math.abs(v) !== Infinity };
const DRILL = object({
  x: num,
  y: num,
  hole_offset_x: maybe(num),
  hole_offset_y: maybe(num),
  hole_ccw_rotation: maybe(num),
  rect_ccw_rotation: maybe(num),
  ...Object.fromEntries(['hole_diameter', 'hole_width', 'hole_height'].map((k) => [k, ENDS])),
});
const DRILLS = ['pcb_hole', 'pcb_plated_hole', 'pcb_via'];
const SOLID = object(
  {
    thickness: above0,
    smooth: leftOut({ is: 'a whole number, 3 or more', ok: (v) => Number.isInteger(v) && v > 2 }),
    models: maybe(MESHES),
  },
  'an object, { thickness, smooth, models }',
);
/**
 * The board as a solid (previews, fits, the on-screen copy, the model page): the bare board, drilled, bottom at z =
 * 0. Its copper is drawn in the 2D views (views), not in 3D. The board is a 2D outline with its holes, extruded: its
 * faces triangulate cleanly (cylinders subtracted from a block leave long slivers).
 * @param {object[]} json render's
 * @param {{ thickness: number, smooth?: number, models?: Record<string, number[][][]> }} o
 * @returns {{ board: any, components?: any }}
 */
export function solids(json, o) {
  circuitGiven('solids', json);
  given('solids', 'o', o, SOLID);
  json.forEach((e, i) => {
    if (e.type === 'pcb_board') given('solids', `json[${i}]`, e, FLAT);
    if (!DRILLS.includes(e.type)) return;
    given('solids', `json[${i}]`, e, DRILL);
    if (!(leastDrill(e) > 0))
      refuse('pcb.input', `solids: json[${i}] is a hole with a size above 0 (got ${shown(leastDrill(e))})`, {
        field: `json[${i}].${e.hole_width == null ? 'hole_diameter' : 'hole_width'}`,
        got: e.hole_diameter ?? e.hole_width,
      });
  });
  const { thickness, smooth = 16, models } = o;
  // models: { file: triangles }, the parts' meshes (cad loads them) // smooth: segments per hole (a board without the variable gets 16)
  const { rectangle, circle, polygon } = jscad.primitives,
    { subtract } = jscad.booleans,
    { hull } = jscad.hulls,
    { extrudeLinear } = jscad.extrusions;
  const b = json.find((e) => e.type === 'pcb_board');
  // each hole as the fab drills it (holeShape: off-centre in its pad where it's set off, turned as it is): a round hole
  // as a circle; a slot as a stadium, two half circles of its width joined by a band, its length and width as given (a
  // slot used to be cut as a round hole as wide as its size along x); a rectangular hole as its rectangle
  const drills = json
    .filter((e) => e.type === 'pcb_hole' || e.type === 'pcb_plated_hole' || e.type === 'pcb_via')
    .map((e) => {
      const h = holeShape(e),
        round = (q) => circle({ center: [q.x, q.y], radius: h.r, segments: smooth });
      if (h.kind === 'slot')
        return h.pts[0].x === h.pts[1].x && h.pts[0].y === h.pts[1].y ? round(h.pts[0]) : hull(...h.pts.map(round));
      if (h.kind === 'rect') return polygon({ points: h.pts.map((q) => [q.x, q.y]) });
      return round(h.pts[0]);
    });
  const outline = b.outline
    ? polygon({ points: b.outline.map((p) => [p.x, p.y]) })
    : rectangle({ center: [b.center.x, b.center.y], size: [b.width, b.height] });
  const flat = drills.length ? subtract(outline, ...drills) : outline;
  if (!jscad.geometries.geom2.toSides(flat).length)
    refuse('pcb.fit', 'solids: the holes take away all of the board: a hole is larger than it', {
      field: 'json',
      got: json,
    });
  const board = extrudeLinear({ height: thickness }, flat);
  const parts = models ? modelsPlaced(json, { thickness, meshes: models }) : [];
  return { board, ...(parts.length ? { components: jscad.geometries.geom3.fromPoints(parts) } : {}) }; // the parts' 3D models, where there are any
}

/**
 * What a built board tells the parts around it, as numbers an assembly can use (board.pico_y): its outline (centre
 * and size, mm, in the layout's frame) and, with the Pico under it, the Pico's centre
 */
export function outputs(json, matrix) {
  circuitGiven('outputs', json);
  given(
    'outputs',
    'matrix',
    matrix,
    maybe(object({ pico: maybe(point), place: maybe(object({}, 'the places by name')) }, "the keys' matrix")),
  );
  const b = json.find((e) => e.type === 'pcb_board');
  return {
    board_x: b.center.x,
    board_y: b.center.y,
    board_w: b.width,
    board_d: b.height,
    ...(b.outline ? { board_outline: b.outline } : {}),
    ...(matrix?.pico ? { pico_x: matrix.pico.x, pico_y: matrix.pico.y } : {}),
    ...Object.fromEntries(Object.entries(matrix?.place || {}).filter(([, n]) => typeof n === 'number')),
  }; // (where a board puts what an assembly mounts on it: matrix.place, numbers by name)
}

/**
 * A board's mounting holes (the board's own holes, not a part's): [{ x, y, d }] in mm, in the board's frame (as
 * board_x and board_y). A case reads them to put its bosses under them; a holes fit checks screws find their inserts.
 */
/**
 * Where a board's parts are, by name: { U1: { x, y, w, h, layer } } in mm, in the board's frame (w and h as placed,
 * so a turned part's are swapped). A case reads them to put openings over a USB socket, a light or a button.
 */
export function parts(json) {
  circuitGiven('parts', json, { board: false });
  const names = Object.fromEntries(
    json.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e.name]),
  );
  return Object.fromEntries(
    json
      .filter((e) => e.type === 'pcb_component')
      .map((e) => [
        names[e.source_component_id],
        { x: e.center.x, y: e.center.y, w: e.width, h: e.height, layer: e.layer, rotation: e.rotation ?? 0 },
      ]),
  );
}

export const holes = (json) =>
  circuitGiven('holes', json, { board: false })
    .filter((e) => e.type === 'pcb_hole' && !e.pcb_component_id)
    .map((e) => ({
      x: e.x,
      y: e.y,
      d: e.hole_diameter,
      ...(holeShape(e).kind === 'slot' ? { slot: [e.hole_width, e.hole_height], turn: e.ccw_rotation ?? 0 } : {}),
    }));
