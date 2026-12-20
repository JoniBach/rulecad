// The board checks on what the fab makes and what the board must be, each a function of the context
// (check-context.mjs), in the order BOARD_CHECKS runs them: silkscreen, drills, the board's shape, castellated holes,
// price, wiring, KiCad's check and a clone's source.
import { r4 } from './geometry.mjs';
import { finding, mm } from './board-finding.mjs';
import { leastDrill } from './board-basics.mjs';
import { copperShape, reachPast } from './board-shape.mjs';
import { sameCircuit } from './clone.mjs';
import { learnPlacement, placementChecks } from './placement.mjs';

// Silkscreen the fab can print: lines no thinner than silk_line, text no smaller than silk_text
export function silkscreen({ json, jlcpcb: jlc }) {
  if (!json.some((e) => /^pcb_silkscreen_/.test(e.type))) return [];
  const silkLines = json.filter(
    (e) =>
      (e.type === 'pcb_silkscreen_path' ||
        e.type === 'pcb_silkscreen_rect' ||
        e.type === 'pcb_silkscreen_line' ||
        e.type === 'pcb_silkscreen_circle') &&
      e.stroke_width != null &&
      e.stroke_width < jlc.silk_line,
  );
  const silkTexts = json.filter(
    (e) => e.type === 'pcb_silkscreen_text' && e.font_size != null && e.font_size < jlc.silk_text,
  );
  const values = {
    lines: silkLines.length,
    texts: silkTexts.length,
    line: silkLines.length ? r4(Math.min(...silkLines.map((e) => e.stroke_width))) : null,
    text: silkTexts.length ? r4(Math.min(...silkTexts.map((e) => e.font_size))) : null,
    silk_line: jlc.silk_line,
    silk_text: jlc.silk_text,
  };
  return [
    silkLines.length || silkTexts.length
      ? finding(
          'fail',
          'pcb.silkscreen',
          `silkscreen the fab can't print: ${[silkLines.length && `${silkLines.length} lines under ${jlc.silk_line} mm (${mm(Math.min(...silkLines.map((e) => e.stroke_width)))})`, silkTexts.length && `${silkTexts.length} texts under ${jlc.silk_text} mm high (${mm(Math.min(...silkTexts.map((e) => e.font_size)))})`].filter(Boolean).join(', ')}`,
          values,
        )
      : finding(
          'pass',
          'pcb.silkscreen',
          `silkscreen: lines ${jlc.silk_line} mm or wider, text ${jlc.silk_text} mm or taller (JLCPCB's least)`,
          values,
        ),
  ];
}

// A hole, via or plated hole with no size for its drill (or a via's or plated hole's for its pad) is refused by name:
// it can't be drilled as drawn (drilled.unsized)
export function undrillable({ drilled: { unsized }, holeName }) {
  if (!unsized.length) return [];
  const which = unsized.map((e) => (e.type === 'pcb_via' ? `a via at (${mm(e.x)}, ${mm(e.y)})` : holeName(e)));
  return [
    finding(
      'fail',
      'pcb.drill.unsized',
      `${unsized.length} ${unsized.length === 1 ? 'hole has' : 'holes have'} no size to drill (or no size for the copper round it), so the fab can't make it: ${which.slice(0, 3).join(', ')}${which.length > 3 ? ', …' : ''}. Give each its hole's size, and a plated hole or via its pad's`,
      { holes: unsized.length },
    ),
  ];
}

// Unplated holes against the fab's least for them (each by its narrowest drill)
export function unplatedHoles({ drilled: { sized }, jlcpcb: jlc }) {
  const unplated = sized.filter((e) => e.type === 'pcb_hole').map(leastDrill),
    npth = jlc.npth_min ?? 0.5;
  if (!(unplated.length && Math.min(...unplated) < npth - 1e-9)) return [];
  return [
    finding(
      'fail',
      'pcb.drill.unplated',
      `an unplated hole of ${mm(Math.min(...unplated))} mm, under JLCPCB's ${npth} mm for unplated holes`,
      { drill: r4(Math.min(...unplated)), least: npth },
    ),
  ];
}

// The smallest drill on the board against the fab's least. No tick while a hole has no size (undrillable says so)
export function smallestDrill({ drilled: { sized, unsized }, jlcpcb: jlc }) {
  const drills = sized.map(leastDrill);
  const values = () => ({ holes: drills.length, drill: r4(Math.min(...drills)), least: jlc.drill_min });
  if (drills.length && Math.min(...drills) < jlc.drill_min)
    return [
      finding(
        'fail',
        'pcb.drill',
        `a hole ${mm(Math.min(...drills))} mm across, under JLCPCB's ${jlc.drill_min} mm`,
        values(),
      ),
    ];
  if (drills.length && !unsized.length)
    return [
      finding(
        'pass',
        'pcb.drill',
        `${drills.length} holes, smallest ${mm(Math.min(...drills))} mm (JLCPCB: ${jlc.drill_min} mm)`,
        values(),
      ),
    ];
  return [];
}

// A shaped board: every pad and hole inside it, by its whole shape. Its holes and round plated pads are makeable's
// (edgeHoles), and so are left out here; half holes and parts that reach past the edge as the source has them too
export function shapedBoard({ json, board, halves, reaching, edgeHoles }) {
  if (!board.outline) return [];
  const pads = json.filter(
    (e) =>
      ['pcb_smtpad', 'pcb_plated_hole', 'pcb_hole'].includes(e.type) &&
      !halves.has(e.pcb_plated_hole_id) &&
      !reaching.has(e.pcb_component_id),
  );
  const circles = new Set(
    json.filter(
      (e) =>
        e.type === 'pcb_hole' || (e.type === 'pcb_plated_hole' && e.shape === 'circle' && e.outer_diameter != null),
    ),
  );
  // each pad by its whole copper (copperShape): a round pad as a circle, a rectangular one by its corners, turned as it
  // is, its rounded corners as rounded, a pill as a slot, a polygon by its corners and sides; the copper of a plated
  // hole in a rectangular or pill pad the same (its hole is makeable's)
  const outside = pads.filter((e) => !circles.has(e) && reachPast(board.outline, copperShape(e)) > 1e-6);
  if (outside.length) {
    const x = outside[0].x ?? outside[0].points[0].x,
      y = outside[0].y ?? outside[0].points[0].y;
    return [
      finding(
        'fail',
        'pcb.outline',
        `${outside.length} pads or holes outside the board's outline (first at ${mm(x)}, ${mm(y)} mm)`,
        { outside: outside.length, at: [r4(x), r4(y)], points: board.outline.length },
      ),
    ];
  }
  if (edgeHoles.length)
    return [
      finding(
        'info',
        'pcb.outline',
        `shaped board (${board.outline.length} points): its pads are inside it, but not its holes (above)`,
        { outside: 0, edge_holes: edgeHoles.length, points: board.outline.length },
      ),
    ];
  return [
    finding(
      'pass',
      'pcb.outline',
      `shaped board (${board.outline.length} points): all ${pads.length} pads and holes inside it`,
      { outside: 0, pads: pads.length, points: board.outline.length },
    ),
  ];
}

// JLCPCB's rules for half holes: big enough, far enough apart
export function castellatedHoles({ castellated, jlcpcb: jlc }) {
  if (!castellated.length) return [];
  const small = castellated.filter((e) => e.hole_diameter < (jlc.castellated_drill_min ?? 0.6));
  let gap = Infinity;
  for (const a of castellated)
    for (const c of castellated)
      if (a !== c) gap = Math.min(gap, Math.hypot(a.x - c.x, a.y - c.y) - (a.hole_diameter + c.hole_diameter) / 2);
  const values = {
    holes: castellated.length,
    under: small.length,
    drill: r4(Math.min(...castellated.map((e) => e.hole_diameter))),
    gap: Number.isFinite(gap) ? r4(gap) : null, // (one hole alone: no gap)
    drill_min: jlc.castellated_drill_min ?? 0.6,
    gap_min: jlc.castellated_gap_min ?? 0.6,
  };
  return [
    small.length || gap < (jlc.castellated_gap_min ?? 0.6)
      ? finding(
          'fail',
          'pcb.castellated',
          `castellated holes: ${small.length ? `${small.length} under JLCPCB's ${jlc.castellated_drill_min ?? 0.6} mm` : `${mm(gap)} mm apart, under JLCPCB's ${jlc.castellated_gap_min ?? 0.6} mm`}`,
          values,
        )
      : finding(
          'pass',
          'pcb.castellated',
          `${castellated.length} castellated holes on the edge, ${mm(Math.min(...castellated.map((e) => e.hole_diameter)))} mm or more, ${mm(gap)} mm apart (JLCPCB: ${jlc.castellated_drill_min ?? 0.6} / ${jlc.castellated_gap_min ?? 0.6} mm). Order with castellated holes`,
          values,
        ),
  ];
}

// The board's size against JLCPCB's lowest price
export function price({ board, jlcpcb: jlc }) {
  const size = `${board.width.toFixed(1)} × ${board.height.toFixed(1)} mm`,
    values = { width: r4(board.width), height: r4(board.height), cheap_size: jlc.cheap_size };
  return [
    Math.max(board.width, board.height) <= jlc.cheap_size
      ? finding(
          'pass',
          'pcb.price',
          `${size}: within JLCPCB's lowest price (${jlc.cheap_size} × ${jlc.cheap_size} mm)`,
          values,
        )
      : finding('info', 'pcb.price', `${size}: over ${jlc.cheap_size} × ${jlc.cheap_size} mm, priced by quote`, values),
  ];
}

// The keys' wiring: a matrix (each key its own row and column, each GPIO used once), or keys wired straight to a GPIO
// each, no matrix (every key its own pin)
export function wiring({ matrix }) {
  if (matrix?.direct) {
    const gpio = Object.values(matrix.direct);
    const values = { wiring: 'direct', keys: gpio.length, gpio: new Set(gpio).size };
    return [
      new Set(gpio).size === gpio.length
        ? finding(
            'pass',
            'pcb.wiring',
            `direct wiring: ${gpio.length} keys, each on a GPIO of its own (${Object.entries(matrix.direct)
              .map(([k, g]) => `${k} ${g}`)
              .join(', ')})`,
            values,
          )
        : finding('fail', 'pcb.wiring', 'direct wiring: two keys share a GPIO', values),
    ];
  }
  if (!matrix) return [];
  const cells = new Set(matrix.keys.map((k) => `${k.row},${k.col}`)),
    gpio = [...Object.values(matrix.rows), ...Object.values(matrix.cols)];
  const values = {
    wiring: 'matrix',
    keys: matrix.keys.length,
    cells: cells.size,
    rows: Object.keys(matrix.rows).length,
    cols: Object.keys(matrix.cols).length,
    gpio: new Set(gpio).size,
  };
  return [
    cells.size === matrix.keys.length && new Set(gpio).size === gpio.length
      ? finding(
          'pass',
          'pcb.wiring',
          `matrix: ${matrix.keys.length} keys on ${Object.keys(matrix.rows).length} rows × ${Object.keys(matrix.cols).length} columns, ${gpio.length} GPIO (rows ${Object.values(matrix.rows).join(' ')}; columns ${Object.values(matrix.cols).join(' ')})`,
          values,
        )
      : finding('fail', 'pcb.wiring', 'matrix: two keys share a row and column, or a GPIO is used twice', values),
  ];
}

// KiCad's own design-rule check, a second opinion (kicad(): its errors the source has too are asTheSource's)
export async function kicadCheck(ctx) {
  const kicad = await ctx.kicad();
  if (!kicad)
    return [
      finding('info', 'pcb.kicad.missing', "KiCad isn't installed: its design-rule check, a second opinion, skipped"),
    ];
  if (kicad.failed)
    return [
      finding(
        'warn',
        'pcb.kicad.failed',
        `KiCad's design-rule check didn't run: ${String(kicad.failed.message || kicad.failed).split('\n')[0]}`,
      ),
    ];
  const by = (list) =>
    Object.entries(
      list.reduce((m, x) => ((m[x.type.replace(/_/g, ' ')] = (m[x.type.replace(/_/g, ' ')] || 0) + 1), m), {}),
    )
      .map(([t, n]) => `${n} ${t}`)
      .join(', ');
  const values = { version: kicad.version, errors: kicad.errors.length, warnings: kicad.warnings.length };
  return [
    kicad.errors.length
      ? finding(
          'fail',
          'pcb.kicad',
          `KiCad ${kicad.version}'s design-rule check: ${kicad.errors.length} errors (${by(kicad.errors)}); first: ${kicad.errors[0].description}`,
          values,
        )
      : finding(
          'pass',
          'pcb.kicad',
          `KiCad ${kicad.version}'s design-rule check, its own planes poured: no errors${kicad.warnings.length ? ` (warnings: ${by(kicad.warnings)})` : ''}`,
          values,
        ),
  ];
}

// What a clone has where its source has it, said and not failed: tscircuit's (drc.inherited), then KiCad's
export async function asTheSource(ctx) {
  const kicad = await ctx.kicad(),
    inherited = [...ctx.drc.inherited, ...(kicad?.inherited ?? [])];
  if (!inherited.length) return [];
  return [
    finding(
      'info',
      'pcb.inherited',
      `as the source has them, so not failed: ${[...new Set(inherited.map((e) => e.message.replace(/ \(.*$/, '').replace(/\. Try moving.*$/, '')))].slice(0, 4).join('; ')}${inherited.length > 4 ? ` (${inherited.length} in all)` : ''}`,
      { errors: inherited.length },
    ),
  ];
}

// A clone against its source: the same circuit, and the parts placed by the source's rules
export function sameAsSource({ json, source }) {
  if (!source?.circuit) return [];
  return [
    ...sameCircuit(json, source.circuit, {}, source.arranged?.added || []),
    ...placementChecks(source.arranged || source.circuit, source.circuit.placement || learnPlacement(source.circuit)),
  ];
}

// tscircuit's warnings, on the board or from its checks (drc.found), by kind: none about the copper
export function tscircuitNotes({ json, drc: { found } }) {
  const notes = new Set(
    [...json, ...found]
      .filter((e) => /_warning$/.test(e.type))
      .map((e) => e.type.replace(/^(source|pcb)_|_warning$/g, '').replace(/_/g, ' ')),
  );
  return notes.size
    ? [
        finding('info', 'pcb.notes', `tscircuit notes, none about the copper: ${[...notes].join(', ')}`, {
          kinds: [...notes],
        }),
      ]
    : [];
}
