import { isNum, shown, ruleAt } from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';
// A guide's loads, as the margins of rails (carriageMargin), rods (rodMargin) and wheels (wheelMargin) read them: the
// load on a carriage refused by name where it is not three numbers of force and three of moment, a ratio that comes out
// as no number (a rating missing or zero) refused rather than passed, and a ball guide's rated life from its dynamic
// rating C, held to a duty in km of travel where one is given. Units: N, N m, km.

const CHECKED = '2026-12-06';
const rule = ruleAt(CHECKED);
const sig = (x) => String(+Number(x).toPrecision(3));

/**
 * The working figures of a guide's rated life, each with what it rests on.
 * @type {Record<string, import('@rulecad/fixings/internal').Rule>}
 */
export const LIFE_DEFAULTS = {
  life: rule(
    50,
    'km',
    "A ball guide's rated life: (C / (fw × P))³ × 50 km of travel, C its dynamic rating, P the load it carries and fw the load factor. Nine in ten guides run that far before the first sign of wear",
    'estimate',
    "HIWIN's MG Series catalogue (the nominal life of a linear guideway, L = (C / P)³ × 50 km) and THK's and Misumi's catalogues for linear bushings (the same rule); a load that moves along the travel, or a stroke shorter than the carriage, is not taken into account",
  ),
  factor: rule(
    1.5,
    '',
    "The load factor fw a guide's load is multiplied by for its life: 1.5 for a machine moving smoothly, without knocks. Give factor 2 to 3.5 for one that takes knocks or shakes",
    'estimate',
    "HIWIN's MG Series catalogue, the load factor table: 1 to 1.5 for no shocks or vibration and low speed, 1.5 to 2 for normal, 2 to 3.5 with shocks; the top of the smooth range, a cautious choice",
  ),
};

/**
 * @internal A carriage's load, refused by name where its force or moment is not three numbers.
 * @param {string} what the function's name, for the message
 * @param {any} load
 * @returns {{ force: number[], moment: number[] }}
 */
export function guideLoad(what, load) {
  const ok = (v) => Array.isArray(v) && v.length === 3 && v.every(isNum);
  if (!load || !ok(load.force) || !ok(load.moment))
    refuse(
      'frames.input',
      `${what}: load is { force: [along, across, out], moment: [roll, pitch, yaw] }, in N and N m in the carriage's frame (got ${shown(load)})`,
      { field: 'load', got: load },
    );
  return load;
}

/**
 * @internal Each ratio of a load to a rating, refused by name where one is no number: a rating missing or zero makes a
 * margin that reads as a pass.
 * @param {string} what @param {Record<string, number>} ratios @param {string} set the rule set the ratings are from
 */
export function finiteRatios(what, ratios, set) {
  for (const [k, v] of Object.entries(ratios))
    if (!isNum(v))
      refuse(
        'frames.rule',
        `${what}: the ${k} load over its rating came out as ${String(v)}: ${set}'s ratings are missing or zero, so its load cannot be held to them. Give its static ratings in its rule set`,
        { field: 'rules' },
      );
}

/**
 * @internal The options a margin takes for a guide's life, refused by name.
 * @param {string} what @param {any} o
 * @returns {{ duty: number | null, factor: number }}
 */
export function lifeOptions(what, o) {
  if (o.duty != null && !(isNum(o.duty) && o.duty > 0))
    refuse(
      'frames.input',
      `${what}: duty is the travel the guide must last, in km, above 0 (got ${shown(o.duty)}): left out, its life is said, not held to one`,
      { field: 'duty', got: o.duty },
    );
  if (o.factor != null && !(isNum(o.factor) && o.factor >= 1))
    refuse(
      'frames.input',
      `${what}: factor is the load factor its load is multiplied by for its life, 1 or more (got ${shown(o.factor)}): left out, ${LIFE_DEFAULTS.factor.value}`,
      { field: 'factor', got: o.factor },
    );
  return { duty: o.duty ?? null, factor: o.factor ?? LIFE_DEFAULTS.factor.value };
}

/**
 * @internal A ball guide's rated life, (C / (fw × P))³ × 50 km, with its finding (code guide.life): info where no duty is
 * given, warn under the duty, pass at or over it. A set with no dynamic rating has no life (null, said in an info).
 * @param {{ C: number | null | undefined, P: number, duty: number | null, factor: number, what: string }} a
 *   what: the guide, in words, for the finding ("MGN12H's carriage", "lm8uu lm1")
 * @returns {{ life_km: number | null, finding: object }}
 */
export function ratedLife({ C, P, duty, factor, what }) {
  const L = LIFE_DEFAULTS.life.value,
    base = { kind: 'estimate', source: LIFE_DEFAULTS.life.source };
  if (!(isNum(C) && C > 0))
    return {
      life_km: null,
      finding: {
        level: 'info',
        code: 'guide.life',
        text: `${what} has no dynamic rating (C) in its rule set, so no rated life is worked out: give dynamic_rating in its set`,
        values: { life_km: null, duty },
        ...base,
      },
    };
  const life = P > 0 ? (C / (factor * P)) ** 3 * L : Infinity,
    km = life === Infinity ? 'without end' : `${sig(life)} km`,
    at = `${sig(P)} N against its ${sig(C)} N dynamic rating, load factor ${factor}`;
  const level = duty == null ? 'info' : life < duty ? 'warn' : 'pass';
  const text =
    duty == null
      ? `${what}: rated life ${km} of travel at ${at} (an estimate): give duty, the km it must run, to have it held to that`
      : life < duty
        ? `${what}: rated life ${km} of travel at ${at}, under the ${sig(duty)} km it must run: it wears out first. Take a larger guide, or a lighter load`
        : `${what}: rated life ${km} of travel at ${at}, over the ${sig(duty)} km it must run (an estimate)`;
  return {
    life_km: life === Infinity ? Infinity : +life.toPrecision(6),
    finding: { level, code: 'guide.life', text, values: { life_km: life, load: P, C, factor, duty }, ...base },
  };
}
