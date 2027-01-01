// The files a board is made from: Gerbers, drills, a BOM and placement for the fab; KiCad's own files; and drawings
// and pictures of the board and its schematic.
import fs from 'node:fs';
import path from 'node:path';
import { kicadRules, kicadAsSource, sourceErrors } from './check-context.mjs';
import {
  above0,
  circuitGiven,
  given,
  listOf,
  maybe,
  num,
  object,
  optionsGiven,
  reason,
  refuse,
  sourceGiven,
  word,
} from './given.mjs';

// The files' writers (tscircuit's) read more of a board's Circuit JSON than pcb does: one that stops on an element is
// said as the board's, with what the writer said, and is the refusal's cause. (An error with a code of its own, such as
// a package that isn't installed or a file that can't be written, is passed on as it is)
async function written(what, json, write) {
  try {
    return await write();
  } catch (e) {
    if (e?.code) throw e;
    refuse(
      'pcb.input',
      `${what}: json is a board's Circuit JSON, and what draws it can't read this one: ${reason(e)}`,
      {
        field: 'json',
        got: json,
        cause: e,
      },
    );
  }
}

// The fab files: Gerbers (KiCad's Protel names, which JLCPCB reads), drill files, BOM and placement -> { name: text }
const PROTEL = {
  F_Cu: 'GTL',
  B_Cu: 'GBL',
  F_Mask: 'GTS',
  B_Mask: 'GBS',
  F_SilkScreen: 'GTO',
  B_SilkScreen: 'GBO',
  F_Paste: 'GTP',
  B_Paste: 'GBP',
  Edge_Cuts: 'GKO',
};
/**
 * The files a board maker takes: Gerbers, drill files, the bill of materials and placements, by file name.
 * @param {object[]} json the board (Circuit JSON) @param {string} name the files' name
 * @param {{ source?: { circuit?: object[], arranged?: { kept?: any } } }} [options] source: the board a clone was made
 *   from, whose own design-rule errors are said, not failed
 * @returns {Promise<Record<string, string>>} file name to text
 */
export async function fabFiles(json, name, o = {}) {
  circuitGiven('fabFiles', json);
  given('fabFiles', 'name', name, word);
  sourceGiven('fabFiles', optionsGiven('fabFiles', o)?.source);
  return written('fabFiles', json, () => fab(json, name, o.source));
}
async function fab(json, name, source) {
  // Rounded pads and plated slots are more than the Gerber writer draws: it plots a rounded pad square, so its corners
  // reach into a plane cut round the true shape, and it writes a slot's cut in two lines, which a fab may not read as
  // one (an unplated slot's are put in one below). KiCad plots those boards, and checks the very copper it plots first;
  // without KiCad they aren't made at all
  const { kicadFab, needsKicadFab } = await import('./kicad.mjs');
  if (needsKicadFab(json)) {
    const made = await kicadFab(json, name, {
      ...kicadRules(json, await sourceErrors(json, source)),
      allow: kicadAsSource(json, source),
    });
    if (!made)
      refuse(
        'pcb.fab',
        'this board has slotted holes, or rounded pads beside a copper plane: its fab files need KiCad (install it, or name kicad-cli in KICAD_CLI)',
        { field: 'json', got: json },
      );
    const { convertCircuitJsonToPickAndPlaceCsv } = await import('circuit-json-to-pnp-csv');
    return { ...made, [`${name}-bom.csv`]: bom(json), [`${name}-cpl.csv`]: convertCircuitJsonToPickAndPlaceCsv(json) };
  }
  const {
    convertSoupToGerberCommands,
    stringifyGerberCommandLayers,
    convertSoupToExcellonDrillCommands,
    stringifyExcellonDrill,
  } = await import('./vendor/circuit-json-to-gerber/dist/index.js'); // (tscircuit's writer, copied as published: vendor/README.md)
  const { convertCircuitJsonToPickAndPlaceCsv } = await import('circuit-json-to-pnp-csv');
  const out = {};
  for (const [layer, text] of Object.entries(stringifyGerberCommandLayers(convertSoupToGerberCommands(json)))) {
    const ext = PROTEL[layer] ?? (layer.match(/^In(\d+)_Cu$/) ? `G${layer.match(/\d+/)[0]}` : null);
    if (ext) out[`${name}.${ext}`] = text;
  } // fab notes (B_Fab) stay out
  out[`${name}-PTH.DRL`] = stringifyExcellonDrill(
    convertSoupToExcellonDrillCommands({ circuitJson: json, is_plated: true }),
  );
  // (a slot is cut from one place to another by one line, X1Y1G85X2Y2, as KiCad writes it: the writer breaks it in two)
  out[`${name}-NPTH.DRL`] = stringifyExcellonDrill(
    convertSoupToExcellonDrillCommands({ circuitJson: json, is_plated: false }),
  ).replace(/^(X\S+Y\S+)\r?\n(?=G85X)/gm, '$1');
  out[`${name}-bom.csv`] = bom(json);
  out[`${name}-cpl.csv`] = convertCircuitJsonToPickAndPlaceCsv(json);
  return out;
}

// The BOM in JLCPCB's columns (Comment, Designator, Footprint, LCSC Part #), one line per kind of part. A part's LCSC
// number comes with it when it has one (a clone's parts keep the source's); otherwise it's blank until parts are chosen
// for assembly, and a hand-soldered board doesn't need them.
function bom(json) {
  const lines = new Map(),
    q = (x) => `"${String(x).replace(/"/g, '""')}"`;
  for (const c of json.filter((e) => e.type === 'source_component' && !e.exclude_from_bom)) {
    const lcsc = c.supplier_part_numbers?.jlcpcb?.[0] ?? '',
      comment = c.display_value || c.manufacturer_part_number || c.name;
    const footprint = lcsc ? '' : c.rulecad_package || ''; // the part's own package (a part with an LCSC number is known by that)
    const key = `${comment}|${footprint}|${lcsc}`;
    if (!lines.has(key)) lines.set(key, { comment, footprint, lcsc, refs: [] });
    lines.get(key).refs.push(c.name);
  }
  return (
    [
      'Comment,Designator,Footprint,LCSC Part #',
      ...[...lines.values()].map((l) => [l.comment, l.refs.join(','), l.footprint, l.lcsc].map(q).join(',')),
    ].join('\n') + '\n'
  );
}

// KiCad's own files, to check with kicad-cli or finish by hand: { 'name.kicad_pcb': text, 'name.kicad_sch': text }
/**
 * KiCad's own files for a board, to check with kicad-cli or finish by hand: its board, schematic, project and rules.
 * @param {object[]} json the board (Circuit JSON) @param {string} name the files' name
 * @param {{ clearance?: number, track?: number, edgeExempt?: { ref: string, edge: number }[], source?: { circuit?: object[], arranged?: { kept?: any } } }} [options]
 *   clearance and track in mm (the board's when not given); edgeExempt: parts whose pads may come as close to the edge
 *   as the source has them; source: the board a clone was made from
 * @returns {Promise<Record<string, string>>} file name to text
 */
export async function kicadFiles(json, name, o = {}) {
  circuitGiven('kicadFiles', json);
  given('kicadFiles', 'name', name, word);
  const exempt = maybe(listOf(object({ ref: word, edge: num }, 'a part and its edge, { ref, edge }')));
  optionsGiven('kicadFiles', o, { clearance: maybe(num), track: maybe(num), edgeExempt: exempt });
  sourceGiven('kicadFiles', o.source);
  return written('kicadFiles', json, () => kicad(json, name, o));
}
async function kicad(json, name, { clearance, track, edgeExempt: exempt, source }) {
  const edgeExempt = exempt ?? kicadRules(json, await sourceErrors(json, source)).edgeExempt;
  const { CircuitJsonToKicadPcbConverter, CircuitJsonToKicadSchConverter } = await import('circuit-json-to-kicad');
  const { kicadNets, patchKicadPcb, kicadProject } = await import('./kicad.mjs');
  const netted = kicadNets(json); // (see kicad.mjs: what the converter leaves out, made up)
  const pcb = new CircuitJsonToKicadPcbConverter(netted);
  pcb.runUntilFinished();
  const sch = new CircuitJsonToKicadSchConverter(json);
  sch.runUntilFinished();
  const { pro, dru } = kicadProject(netted, { clearance, track, edgeExempt });
  return {
    [`${name}.kicad_pcb`]: patchKicadPcb(pcb.getOutputString(), netted),
    [`${name}.kicad_sch`]: sch.getOutputString(),
    [`${name}.kicad_pro`]: pro,
    [`${name}.kicad_dru`]: dru,
  };
}

/**
 * The 2D views for the model page, as SVG drawings: [[name, svg]]. "Group: view" names group into one tab with a
 * choice inside it (Board: both sides, front, back).
 */
export async function views(json) {
  circuitGiven('views', json);
  const { convertCircuitJsonToPcbSvg, convertCircuitJsonToSchematicSvg } = await import('circuit-to-svg');
  const drawn = await written('views', json, () => [
    ['Board: both sides', convertCircuitJsonToPcbSvg(json)], // the model page makes front and back from its layers
    ['Schematic', convertCircuitJsonToSchematicSvg(json)],
  ]);
  return drawn.map(([name, svg]) => [name, light(svg)]);
}

/**
 * A drawing made lighter for a link, looking the same: numbers in attributes rounded to 0.01 (the drawings are
 * 800 px wide, so that's invisible; text keeps every digit), tscircuit's data-* attributes gone but each element's
 * copper layer (data-pcb-layer, which the model page uses to show one side), and empty style tags gone.
 * A board's link was mostly its drawings' 15-digit coordinates, which don't compress.
 * @param {string} svg @returns {string}
 */
export function light(svg) {
  given('light', 'svg', svg, { is: "a drawing's text", ok: (v) => typeof v === 'string' });
  const round = (v) => v.replace(/-?\d+\.\d{3,}/g, (n) => String(Math.round(Number(n) * 100) / 100));
  return svg
    .replace(/ data-(?!pcb-layer=)[\w-]+="[^"]*"/g, '')
    .replace(/<style><\/style>/g, '')
    .replace(/(<[^>]+>)/g, (tag) => tag.replace(/="([^"]*)"/g, (_, v) => `="${round(v)}"`));
}

// The schematic as a PNG
/**
 * The schematic drawn as a PNG image, width pixels wide, written to the file out.
 */
export async function schematicPng(json, out, width = 1600) {
  const { convertCircuitJsonToSchematicSvg } = await import('circuit-to-svg');
  return picture('schematicPng', json, out, width, convertCircuitJsonToSchematicSvg);
}
async function picture(what, json, out, width, svg) {
  circuitGiven(what, json);
  given(what, 'out', out, { is: "a file's name", ok: word.ok });
  given(what, 'width', width, above0);
  const { Resvg } = await import('@resvg/resvg-js');
  const image = await written(what, json, () =>
    new Resvg(svg(json), { fitTo: { mode: 'width', value: width } }).render().asPng(),
  );
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, image);
  return out;
}

// The board drawn from above as a PNG (front copper, back copper, silkscreen, holes)
/**
 * The board drawn from above as a PNG image (front copper, back copper, silkscreen, holes), width pixels wide,
 * written to the file out.
 */
export async function png(json, out, width = 1600) {
  const { convertCircuitJsonToPcbSvg } = await import('circuit-to-svg');
  return picture('png', json, out, width, convertCircuitJsonToPcbSvg);
}
