// How a gear or a worm prints on a printer (printable): its teeth against the nozzle, the lines across them, how far
// helical teeth lean and the width in layers. What differs from one kind of gear to the next (where its tips and roots
// are) is read from its entry in GEAR_KINDS (kinds.mjs); a worm, which is no gear of a pair there, has its own checks.
import { refuse } from '@rulecad/fea';
import { isNum, shown, fmt } from './checks.mjs';
import { kindOf } from './kinds.mjs';

const DEG = Math.PI / 180;

// The width a gear's model carries (gearModel({ ..., width })), a worm's its length: what printable counts in layers
const carriedWidth = (g) => (g?.kind === 'worm' ? g.length : g?.width);

/**
 * How a gear prints on a printer ({ line, layer, nozzle?, wall_min?, overhang? }): the module against the nozzle,
 * lines across a tooth at its root and its tip, the width in layers, and for helical teeth how far they lean
 * (gear.helix). Given a worm's model (wormModel), the pose it prints in and whether its thread needs supports
 * there (gear.pose). overhang: the steepest lean from upright the printer lays with no support (default 45°).
 * Findings in the kit's shape, each placed on the first tooth. Called as every package's printable is,
 * printable(model, printer): the width is the model's own (gearModel({ ..., width })), a worm's its length
 * (wormModel({ ..., length })).
 * @param {import('./core.mjs').GearModel | ReturnType<typeof import('./worm.mjs').wormModel>} g
 * @param {{ line: number, layer: number, nozzle?: number, wall_min?: number, overhang?: number }} printer
 * @param {number} [width] the old form, kept for one release: the gear's width (a worm's length), when the model
 *   carries none. Give the width to the model instead.
 * @returns {import('./finding-type.mjs').Finding[]}
 */
export function printable(g, printer, width = carriedWidth(g)) {
  const K = kindOf(g);
  if (!K && g?.kind !== 'worm')
    refuse(
      'gears.kind',
      `printable: give a gear's model (gearModel, internalModel, rackModel or wormModel), not ${shown(g)}`,
      { field: 'g', got: g },
    );
  if (!printer || !(printer.line > 0) || !(printer.layer > 0))
    refuse('gears.input', `printable: the printer needs a line and a layer above 0 mm (got ${shown(printer)})`, {
      field: 'printer',
      got: printer,
    });
  const limit = printer.overhang ?? 45;
  if (!(isNum(limit) && limit > 0 && limit < 90))
    refuse(
      'gears.input',
      `printable: the printer's overhang is degrees from upright, between 0 and 90 (got ${shown(limit)})`,
      { field: 'printer.overhang', got: limit },
    );
  if (!K) return wormPrintable(g, printer, width, limit);
  const out = [],
    f = (level, text, code, at) => out.push({ level, text, code, ...(at ? { at } : {}) });
  const { line, layer } = printer,
    nozzle = printer.nozzle ?? line / 1.05,
    least = printer.wall_min ?? 2 * line;
  const tipAt = K.tipAt(g),
    rootAt = K.rootAt(g);
  const floor = 2 * nozzle;
  if (g.module < floor - 1e-9)
    f(
      'fail',
      `module ${g.module} on a ${fmt(nozzle)} mm nozzle: under ${fmt(floor)} (twice the nozzle) a tooth is under three lines at its pitch circle and prints as a blob; module ${fmt(floor)} or more`,
      'gear.module',
      tipAt,
    );
  else
    f(
      'pass',
      `module ${g.module}: ${fmt(g.thickness / line, 1)} lines across a tooth at its pitch circle`,
      'gear.module',
    );
  const rootLines = g.rootThickness / line;
  if (g.rootThickness < least - 1e-9)
    f(
      'fail',
      `a tooth is ${fmt(g.rootThickness)} mm across at its root, under the thinnest wall (${fmt(least)} mm): a larger module`,
      'gear.root',
      rootAt,
    );
  else
    f(
      'pass',
      `a tooth is ${fmt(g.rootThickness)} mm across at its root, ${fmt(rootLines, 1)} lines`,
      'gear.root',
      rootAt,
    );
  if (g.topLand < line)
    f(
      'warn',
      `the tips are ${fmt(g.topLand)} mm across, under a line (${line} mm): they print as one bead, rounded off; fine for meshing, but don't count on the tip`,
      'gear.tip',
      tipAt,
    );
  if (g.helix > 0) {
    // the flank leans most at the tip: tan β_a = tan β × r_a / r
    // The bed chamfer is drawn untwisted (loft), so it leans 45° on every flank, as a spur gear's does: both must be
    // within the printer's overhang for the teeth to print with no supports
    const ra = K.spread(g),
      lean = Math.atan(Math.tan(g.helix * DEG) * Math.max(1, ra)) / DEG,
      chamfer = 45;
    if (lean > limit)
      f(
        'warn',
        `the teeth lean ${fmt(lean, 1)}° from upright at their tips: past ${fmt(limit, 1)}° the flanks sag as they print; a smaller helix angle`,
        'gear.helix',
        tipAt,
      );
    else if (chamfer > limit + 1e-9)
      f(
        'warn',
        `the teeth lean ${fmt(lean, 1)}° from upright at their tips, but the bed chamfer leans ${chamfer}°, past the printer's ${fmt(limit, 1)}°: it sags, unless the gear is drawn with chamfer: 0`,
        'gear.helix',
        tipAt,
      );
    else
      f(
        'pass',
        `the teeth lean ${fmt(lean, 1)}° from upright at their tips, and the bed chamfer ${chamfer}°, untwisted: prints with no supports`,
        'gear.helix',
      );
    if (!g.herringbone)
      f(
        'info',
        `a helix of ${g.helix}° pushes ${fmt(Math.tan(g.helix * DEG), 2)} N along the axis for each newton it drives: hold the gear on its shaft, or make it a herringbone`,
        'gear.thrust',
      );
  }
  if (width !== undefined) {
    const layers = width / layer;
    if (Math.abs(layers - Math.round(layers)) > 0.05)
      f(
        'warn',
        `${width} mm wide is ${fmt(layers)} layers of ${layer} mm: a whole number prints as drawn`,
        'gear.layers',
      );
  }
  return out;
}

// A worm prints standing on its end, its axis up, as worm() draws it: the thread's flank that faces down is what may
// need supports. wormModel works out how far it leans as drawn (laid back to its overhang, or the rack's own flank)
function wormPrintable(w, printer, length, limit) {
  const out = [],
    f = (level, text, code, values, at) =>
      out.push({ level, text, code, ...(values ? { values } : {}), ...(at ? { at } : {}) });
  const nozzle = printer.nozzle ?? printer.line / 1.05,
    floor = 2 * nozzle,
    tipAt = [w.pitch / 2 + w.print.crest, 0, 0];
  if (w.module < floor - 1e-9)
    f(
      'fail',
      `module ${w.module} on a ${fmt(nozzle)} mm nozzle: under ${fmt(floor)} (twice the nozzle) the thread is under three lines across and prints as a blob; module ${fmt(floor)} or more`,
      'gear.module',
    );
  else
    f(
      'pass',
      `module ${w.module}: ${fmt(w.axialPitch / 2 / printer.line, 1)} lines across the thread at its pitch line`,
      'gear.module',
    );
  // the flank facing down that leans past this printer's limit, seen from below, for each mm of length: the worm may
  // have been laid back for a printer that lays more
  const { lean, crest } = w.print,
    sag = w.print.flank.reduce((s, [deg, area]) => (deg > limit + 0.5 ? s + area : s), 0),
    turn = w.hand === 'left' ? 'anticlockwise' : 'clockwise',
    values = { pose: 'standing', flanks: w.flanks, lean: +lean.toFixed(2), crest: +crest.toFixed(3), limit };
  if (lean <= limit + 0.5) {
    const laid =
      w.flanks === 'printed'
        ? `, laid back from the rack's ${fmt(90 - w.pressureAngle, 1)}° (its crest ${fmt(crest)} mm over the pitch line rather than ${fmt(w.module)})`
        : '';
    f(
      'pass',
      `prints standing on its end, its axis up: the flank of the thread that faces down leans ${fmt(lean, 1)}° from upright${laid}, so it needs no supports. ` +
        `The flank that faces up drives: turn the worm ${turn}, seen from its top end, and the wheel pushes it back toward the end that was on the bed; ` +
        (w.flanks === 'printed'
          ? 'turned the other way it drives on the laid-back flank, for light loads only'
          : 'either way drives on a full flank'),
      'gear.pose',
      values,
    );
  } else {
    const area = length > 0 ? sag * length : null;
    f(
      'warn',
      `printed standing on its end, the flank of the thread that faces down leans ${fmt(lean, 1)}° from upright, past the ${fmt(limit, 1)}° the printer lays with no support: ` +
        `${area === null ? `about ${fmt(sag, 1)} mm² of it for each mm of length` : `about ${fmt(area, 0)} mm² of it`}, seen from below, needs supports. ` +
        `Draw it with flanks: 'printed' (and overhang: ${fmt(limit, 1)}) to lay that flank back`,
      'gear.pose',
      { ...values, area: area === null ? null : +area.toFixed(1), perMm: +sag.toFixed(2) },
      tipAt,
    );
  }
  if (length !== undefined) {
    const layers = length / printer.layer;
    if (Math.abs(layers - Math.round(layers)) > 0.05)
      f(
        'warn',
        `${length} mm long is ${fmt(layers)} layers of ${printer.layer} mm: a whole number prints as drawn`,
        'gear.layers',
      );
  }
  return out;
}
