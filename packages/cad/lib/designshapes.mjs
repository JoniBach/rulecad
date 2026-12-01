// v.shapes: @rulecad/shapes as a design gets it, with what its seats were drawn to kept, as v.fixings keeps its holes
// (lib/fixings.mjs). A seat for a bought part (a shaft's bore, a bearing's pocket, a plain bearing, a pulley's bore) is
// drawn to a fit, and the fit is only as good as the figure it rests on: a press fit on a shaft is an estimate until
// someone presses one in. So each call of shaftBore, bearingSeat, plainBearing and pulleyBore says, as a 'seat.drawn'
// finding, what it was drawn to, the figure it rests on and how far that figure is trusted (its kind), and cad check
// and the estimate warning (rules.estimate) say it. @rulecad/shapes itself is unchanged: its helpers already return
// the fit and its kind; this only listens. No files are read here: the sandbox's runner uses it as the build does.
import { SHAFT_FITS } from '@rulecad/shapes';

/** The helpers of @rulecad/shapes that draw a seat for a bought part, and are reported. */
export const SEAT_HELPERS = ['shaftBore', 'bearingSeat', 'plainBearing', 'pulleyBore'];

const n = (x) => String(Number(Number(x).toFixed(4)));
const TRUST = {
  measured: 'a measured figure',
  spec: "a standard's figure",
  community: 'a community figure',
  estimate: 'an estimate',
  given: 'a figure given by hand',
  default: 'a default',
  derived: 'a figure derived from the printer',
};
const trust = (kind) => TRUST[kind] ?? `a ${kind} figure`;

// The printer figure a helper read (press, slip, fit, hole_comp), named as a rule where it is the project's printer's
// (the printer the design was given reads the same as the printer's rule set: x1c.press, with that rule's kind), and
// otherwise as a figure the design gave, by hand
function printerFigure(given, printer, key) {
  let value;
  try {
    value = given?.[key];
  } catch {
    value = undefined;
  }
  const rule = printer?.rules?.[key];
  if (typeof value === 'number' && rule && typeof rule.value === 'number' && Math.abs(rule.value - value) < 1e-9)
    return { rule: `${printer.name}.${key}`, kind: typeof rule.kind === 'string' ? rule.kind : 'given', value };
  return { rule: `printer.${key}`, kind: 'given', value };
}

const fitSaid = (fit) => (typeof fit === 'number' ? `a fit of ${n(fit)} mm` : `${fit} fit`);

// A bearing's pocket, as a finding: what bearingSeat drew, and the printer's press or slip it rests on
function pocketFinding(args, r, printer, o) {
  const s = r?.seat;
  if (!s) return null;
  const outer = args[0]?.outer_diameter ?? args[0]?.outer,
    on =
      typeof s.fit === 'number'
        ? { rule: 'fit', says: 'the fit the design gave', kind: 'given', value: s.fit }
        : { ...printerFigure(o.printer, printer, s.fit), says: null },
    comp = printerFigure(o.printer, printer, 'hole_comp');
  return {
    level: 'info',
    code: 'seat.drawn',
    text:
      `a pocket for a bearing ${n(outer)} mm across drawn ${n(s.pocket)} mm (bearingSeat, ${fitSaid(s.fit)}): it ` +
      `rests on ${on.says ?? on.rule} (${n(Math.abs(s.clearance))} mm ${s.clearance < 0 ? 'of press' : 'of slip'} across), ` +
      `${trust(on.kind)}, plus ${comp.rule} ${n(s.comp)} mm across, since a printed hole comes out small`,
    values: { diameter: s.pocket, outer, clearance: s.clearance, comp: s.comp },
    refs: { helper: 'bearingSeat', fit: s.fit, rule: on.rule, kind: on.kind },
  };
}

// What one call drew, as a finding: { level, text, code, values, refs }
function seatFinding(helper, args, r, printer) {
  const o = (args[1] && typeof args[1] === 'object' ? args[1] : {}) || {};
  if (helper === 'bearingSeat') return pocketFinding(args, r, printer, o);
  // a bore for a shaft: shaftBore's numbers, or plainBearing's and pulleyBore's solid with them on it
  const shaft = helper === 'pulleyBore' ? args[0]?.bore : args[0],
    diameter = helper === 'shaftBore' ? r?.diameter : r?.bore,
    each = helper === 'shaftBore' ? r?.each : r?.clearance,
    fit = r?.fit,
    kind = r?.kind;
  if (typeof diameter !== 'number' || typeof shaft !== 'number' || typeof each !== 'number') return null;
  const comp = +(diameter - shaft - 2 * each).toFixed(4),
    hc = printerFigure(o.printer, printer, 'hole_comp');
  let on;
  if (typeof fit === 'string' && Object.hasOwn(SHAFT_FITS, fit))
    on = { rule: `SHAFT_FITS.${fit}`, says: `@rulecad/shapes' SHAFT_FITS.${fit}` };
  else if (fit === 'run') {
    const f = printerFigure(o.printer, printer, 'fit');
    on = { rule: f.rule, says: `${f.rule}, the printer's fit` };
  } else on = { rule: 'fit', says: 'the fit the design gave' };
  const what = helper === 'shaftBore' ? 'a bore' : helper === 'pulleyBore' ? "a pulley's bore" : 'a plain bearing';
  return {
    level: 'info',
    code: 'seat.drawn',
    text:
      `${what} for a ${n(shaft)} mm shaft drawn ${n(diameter)} mm (${helper}, ${fitSaid(fit)}): it rests on ` +
      `${on.says} (${n(Math.abs(each))} mm ${each < 0 ? 'of press ' : ''}each side), ${trust(kind)}, plus ${hc.rule} ` +
      `${n(comp)} mm across, since a printed hole comes out small`,
    // (said after the count, where it came up again)
    advice:
      kind === 'estimate'
        ? '. Press a shaft into a test print to settle it, and give the fit that works in mm each side (fit: <mm>)'
        : '',
    values: { diameter, shaft, each, comp },
    refs: { helper, fit, rule: on.rule, kind },
  };
}

/**
 * @rulecad/shapes as a design gets it, with what its seat helpers drew kept as findings.
 * @param {Record<string, any>} shapes the module (@rulecad/shapes)
 * @param {{ printer?: { name: string, rules: Record<string, any> } | null }} [context] printer: the project's printer's
 *   rule set, so a fit read from it is named as its rule (x1c.press) with that rule's kind
 * @returns {{ shapes: Record<string, any>, found: () => object[], used: () => boolean }} shapes: v.shapes; found: a
 *   'seat.drawn' finding for each seat drawn, each said once (values.count where it came up again); used: whether the
 *   design drew any seat
 */
export function designShapes(shapes, { printer } = {}) {
  const found = new Map();
  let calls = 0;
  const keep = (x) => {
    if (!x) return;
    const k = `${x.code}|${x.text}${x.advice ?? ''}`,
      had = found.get(k);
    if (had) had.values = { ...had.values, count: (had.values.count ?? 1) + 1 };
    else found.set(k, x);
  };
  const out = { ...shapes };
  for (const helper of SEAT_HELPERS) {
    const f = shapes[helper];
    if (typeof f !== 'function') continue;
    out[helper] = (...args) => {
      const r = f(...args);
      calls++;
      keep(seatFinding(helper, args, r, printer));
      return r;
    };
  }
  return {
    shapes: out,
    found: () =>
      [...found.values()].map(({ advice = '', ...x }) => ({
        ...x,
        text: `${x.text}${x.values.count ? ` (${x.values.count} drawn)` : ''}${advice}`,
      })),
    used: () => calls > 0,
  };
}
