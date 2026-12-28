// ---------- Bambu Studio's 3MF ----------
// A 3MF in Bambu Studio's own project layout, so it opens as objects made of parts, each part already on its filament
// (AMS slot):
//   3D/3dmodel.model           one object per printed thing (a keycap), its components the parts' meshes
//   3D/Objects/object_N.model  that object's meshes, one per part (cap, legend, breakaway supports)
//   Metadata/model_settings.config   each object's parts with their names and extruder; the objects on plate 1
// Other slicers read the same file as plain objects with components. The layout was copied from a project Bambu Studio
// 01.09 saved itself (BambuStudio --assemble … --export-3mf), and checked by loading ours back the same way: one object
// per keycap, its parts and their filaments come through. The file names its generator (rulecad by default), not Bambu Studio: a file
// that claims to be a Bambu project but has no printer settings makes Bambu Studio 01.09 crash. Its only project setting
// is the filament type of each slot (below), and only where the design names its material: no printer, process or
// other filament setting, so the parts' AMS slots map onto the filaments you have loaded. Works the same in a browser
// and in Node.
// Each object sits on the plate (bedPlaces below): its lowest point at z = 0 and, on its own, its middle (the middle of
// the box round it, seen from above) at the bed's centre, wherever it was drawn: a part drawn from its corner once hung
// off the plate. Several objects keep their places as drawn, the whole group centred, when none overlaps another seen
// from above and they fit the bed (a plate laid out by cad plates, the jigs); otherwise they go side by side in rows,
// gap apart, and a set that can't fit one bed is refused. The design's material, where it is given, is written as the
// model's metadata (rulecad:material) and as the filament type of each slot in Metadata/project_settings.config, so a
// slicer can name it.
//   await bambu3mf([{ name, parts: [{ name, triangles, slot }] }], { bed, material }) -> Uint8Array (a zip)
import { slotOk, SLOT_PROBLEM } from './model.mjs';
import { mendMesh } from './mesh.mjs';
import { zip } from './zip.mjs';
/**
 * @typedef {import('./model-link.mjs').Triangle} Triangle
 */

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (x) => String(Number(x.toFixed(5)));
// A part's extruder as the settings file holds it: its filament slot, a whole number (1 without one), never the text it
// came as (a slot of '2"/><metadata …' once wrote markup of a link's choosing into the slicer project)
const extruder = (slot) => {
  const s = Number(slot || 1);
  if (!slotOk(s)) throw new Error(`${SLOT_PROBLEM} (not ${JSON.stringify(slot).slice(0, 40)})`);
  return String(s);
};

const meshXml = ({ verts, tris }) =>
  `<mesh><vertices>${verts.map((v) => `<vertex x="${num(v[0])}" y="${num(v[1])}" z="${num(v[2])}"/>`).join('')}</vertices>` +
  `<triangles>${tris.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles></mesh>`;

const uuid = (n, kind) =>
  `${kind.toString(16).padStart(4, '0')}${(n & 0xffff).toString(16).padStart(4, '0')}-81cb-4c03-9d28-80fed5dfa1dc`;
const IDENTITY = '1 0 0 0 1 0 0 0 1 0 0 0',
  IDENTITY4 = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1';
// rulecad's own metadata (the design's material): a 3MF names any metadata of its own in a namespace it declares
const NS_RULECAD = 'xmlns:rulecad="https://github.com/JoniBach/rulecad/3mf/2026"';
const NS =
  'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';

// The box round an object's triangles ({ lo, hi }), or null for an object with none
function boxOf(parts) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts)
    for (const t of p.triangles)
      for (const v of t)
        for (let k = 0; k < 3; k++) {
          if (v[k] < lo[k]) lo[k] = v[k];
          if (v[k] > hi[k]) hi[k] = v[k];
        }
  return lo.every(Number.isFinite) && hi.every(Number.isFinite) ? { lo, hi } : null;
}
const mm1 = (x) => String(Math.round(x * 10) / 10);
// Two boxes overlap seen from above (touching is not overlapping)
const overlaps = (a, b) =>
  a.lo[0] < b.hi[0] - 1e-6 && b.lo[0] < a.hi[0] - 1e-6 && a.lo[1] < b.hi[1] - 1e-6 && b.lo[1] < a.hi[1] - 1e-6;

// Rows on the bed, deepest first, each object gap from the next: [x, y] of each box's low corner, the rows from y = 0,
// or null when they don't fit the bed
function rows(boxes, bed, gap) {
  const size = (b) => [b.hi[0] - b.lo[0], b.hi[1] - b.lo[1]],
    order = boxes.map((b, i) => i).sort((i, j) => size(boxes[j])[1] - size(boxes[i])[1] || i - j),
    at = [];
  let x = 0,
    y = 0,
    depth = 0;
  for (const i of order) {
    const [w, d] = size(boxes[i]);
    if (x > 0 && x + w > bed[0] + 1e-6) [x, y, depth] = [0, y + depth + gap, 0];
    if (x + w > bed[0] + 1e-6 || y + d > bed[1] + 1e-6) return null;
    at[i] = [x, y];
    x += w + gap;
    depth = Math.max(depth, d);
  }
  return at;
}

// Where each object goes on the bed: the shift [x, y, z] of its build item. Each stands on the bed (its lowest point at
// z = 0). One object: its middle seen from above at the bed's centre (one larger than the bed is centred all the same:
// cad check says it doesn't fit). Several: kept as drawn, the group centred, when none overlaps another seen from
// above and the group fits the bed; else in rows (rows above), the rows centred; refused when even rows don't fit.
function bedPlaces(objects, { bed, centre, gap }) {
  const boxes = objects.map((o) => boxOf(o.parts)),
    real = boxes.map((b, i) => [b, i]).filter(([b]) => b),
    out = boxes.map(() => [centre[0], centre[1], 0]);
  const centred = (list, lowAt) => {
    // lowAt(box, i): where the box's low corner goes, the group then moved so the middle of the whole is at the centre
    const lo = [Infinity, Infinity],
      hi = [-Infinity, -Infinity];
    for (const [b, i] of list) {
      const [x, y] = lowAt(b, i);
      lo[0] = Math.min(lo[0], x);
      lo[1] = Math.min(lo[1], y);
      hi[0] = Math.max(hi[0], x + b.hi[0] - b.lo[0]);
      hi[1] = Math.max(hi[1], y + b.hi[1] - b.lo[1]);
    }
    const shift = [centre[0] - (lo[0] + hi[0]) / 2, centre[1] - (lo[1] + hi[1]) / 2];
    for (const [b, i] of list) {
      const [x, y] = lowAt(b, i);
      out[i] = [x + shift[0] - b.lo[0], y + shift[1] - b.lo[1], -b.lo[2]];
    }
    return out;
  };
  if (real.length <= 1) return centred(real, (b) => [b.lo[0], b.lo[1]]);
  const span = [0, 1].map((k) => Math.max(...real.map(([b]) => b.hi[k])) - Math.min(...real.map(([b]) => b.lo[k])));
  const apart = real.every(([a], n) => real.slice(n + 1).every(([b]) => !overlaps(a, b)));
  if (apart && span[0] <= bed[0] + 1e-6 && span[1] <= bed[1] + 1e-6) return centred(real, (b) => [b.lo[0], b.lo[1]]);
  const at = rows(
    real.map(([b]) => b),
    bed,
    gap,
  );
  // (marked tooMany, for a program that offers a remedy of its own: the model page says to tick fewer parts for this
  // refusal, and for no other failure to make a file)
  if (!at)
    throw Object.assign(
      new Error(
        `these ${real.length} objects don't fit side by side on one ${mm1(bed[0])} × ${mm1(bed[1])} mm bed, ${mm1(gap)} mm apart: export fewer at once, or put them on plates (cad plates)`,
      ),
      { tooMany: true },
    );
  return centred(real, (b, i) => at[real.findIndex(([, j]) => j === i)]);
}
const bedOf = (bed) => {
  const b = Array.isArray(bed) ? bed.slice(0, 2).map(Number) : [Number(bed), Number(bed)];
  if (!b.every((x) => Number.isFinite(x) && x > 0))
    throw new Error(`bambu3mf: the bed is a size in mm above 0, or [x, y] (not ${JSON.stringify(bed)})`);
  return b;
};
// The design's material as the file names it: text, cut short (PETG, "PLA Basic"); the filament type the letters,
// figures, + and - it starts with, in capitals (PETG, PLA, PETG-CF), or '' when it starts with none
const materialText = (m) => (m == null ? '' : String(m).trim().slice(0, 60));
const filamentType = (m) => (materialText(m).match(/^[A-Za-z0-9+-]+/)?.[0] || '').toUpperCase();

/** @param {{ name: string, parts: { name: string, triangles: Triangle[], slot?: number }[] }[]} objects @param {{ bed?: number | [number, number], centre?: [number, number], gap?: number, material?: string, generator?: string, date?: string, title?: string }} [options] bed: the bed's size in mm (256, Bambu Lab's X1 and P1); centre: where on it the objects are centred (its middle); gap: mm between objects laid side by side (5); material: the design's material (PETG), written as metadata and each slot's filament type @returns {Promise<Uint8Array>} a .3mf (a zip) */
export async function bambu3mf(
  objects,
  { bed = 256, centre, gap = 5, material, generator = 'rulecad', date, title } = {},
) {
  const size = bedOf(bed),
    mid = centre == null ? [size[0] / 2, size[1] / 2] : Array.isArray(centre) ? centre.map(Number) : [];
  if (mid.length !== 2 || !mid.every(Number.isFinite))
    throw new Error(`bambu3mf: the centre is [x, y] in mm (not ${JSON.stringify(centre)})`);
  if (!(Number.isFinite(Number(gap)) && Number(gap) >= 0))
    throw new Error(`bambu3mf: the gap is a distance in mm, 0 or more (not ${JSON.stringify(gap)})`);
  const places = bedPlaces(objects, { bed: size, centre: mid, gap: Number(gap) }),
    named = materialText(material);
  const files = {},
    rels = [],
    resources = [],
    build = [],
    settings = [],
    instances = [];
  const work = {
    budget: 2e6 + 100 * objects.reduce((n, o) => n + o.parts.reduce((k, p) => k + p.triangles.length, 0), 0),
  }; // one mend budget for the file
  let id = 0;
  objects.forEach((o, n) => {
    const path = `/3D/Objects/object_${n + 1}.model`,
      parts = o.parts.map((p) => ({ ...p, id: ++id }));
    files[path.slice(1)] =
      `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${NS}>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n` +
      parts
        .map(
          (p) =>
            `  <object id="${p.id}" p:UUID="${uuid(p.id, 1)}" type="model">${meshXml(mendMesh(p.triangles, work))}</object>\n`,
        )
        .join('') +
      ' </resources>\n <build/>\n</model>\n';
    rels.push(
      `<Relationship Target="${path}" Id="rel-${n + 1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`,
    );
    const parent = 100000 + n + 1;
    resources.push(
      `  <object id="${parent}" p:UUID="${uuid(n + 1, 0)}" type="model">\n   <components>\n` +
        parts
          .map(
            (p) =>
              `    <component p:path="${path}" objectid="${p.id}" p:UUID="${uuid(p.id, 2)}" transform="${IDENTITY}"/>\n`,
          )
          .join('') +
        '   </components>\n  </object>\n',
    );
    build.push(
      `  <item objectid="${parent}" p:UUID="${uuid(n + 1, 3)}" transform="1 0 0 0 1 0 0 0 1 ${places[n].map(num).join(' ')}" printable="1"/>\n`,
    );
    settings.push(
      `  <object id="${parent}">\n    <metadata key="name" value="${esc(o.name)}"/>\n    <metadata key="extruder" value="${extruder(parts[0]?.slot)}"/>\n` +
        parts
          .map(
            (p) =>
              `    <part id="${p.id}" subtype="normal_part">\n      <metadata key="name" value="${esc(p.name)}"/>\n      <metadata key="matrix" value="${IDENTITY4}"/>\n      <metadata key="extruder" value="${extruder(p.slot)}"/>\n    </part>\n`,
          )
          .join('') +
        '  </object>\n',
    );
    instances.push(
      `    <model_instance>\n      <metadata key="object_id" value="${parent}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="${n + 1}"/>\n    </model_instance>\n`,
    );
  });
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n',
    today = date || new Date().toISOString().slice(0, 10); // date: '2026-10-14' for a reproducible file
  // the filament slots the parts use, 1 up to the highest: each the design's material
  const slotsUsed = Math.max(1, ...objects.flatMap((o) => o.parts.map((p) => Number(extruder(p.slot)))));
  return zip([
    [
      '[Content_Types].xml',
      `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n</Types>\n`,
    ],
    [
      '_rels/.rels',
      `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>\n`,
    ],
    [
      '3D/_rels/3dmodel.model.rels',
      `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n ${rels.join('\n ')}\n</Relationships>\n`,
    ],
    [
      '3D/3dmodel.model',
      `${xml}<model unit="millimeter" xml:lang="en-US" ${NS}${named ? ` ${NS_RULECAD}` : ''}>\n <metadata name="Application">${esc(generator)}</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <metadata name="Title">${esc(title || objects[0]?.name || 'model')}</metadata>\n <metadata name="CreationDate">${today}</metadata>\n${named ? ` <metadata name="rulecad:material">${esc(named)}</metadata>\n` : ''} <resources>\n${resources.join('')} </resources>\n <build p:UUID="${uuid(0, 4)}">\n${build.join('')} </build>\n</model>\n`,
    ],
    [
      'Metadata/model_settings.config',
      `${xml}<config>\n${settings.join('')}  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value=""/>\n    <metadata key="locked" value="false"/>\n${instances.join('')}  </plate>\n</config>\n`,
    ],
    ...(filamentType(named)
      ? [
          [
            'Metadata/project_settings.config',
            `${JSON.stringify({ filament_type: Array.from({ length: slotsUsed }, () => filamentType(named)) }, null, 4)}\n`,
          ],
        ]
      : []),
    ...Object.entries(files),
  ]);
}
