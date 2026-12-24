// Drivers and the power budget. A stepper's current is set on its driver: the driver's limits and the trimmer's voltage
// follow from it, and the supply's size follows from the whole machine. Figures come from the rule sets; findings are in
// the kit's shape: { level, text, code, values }.
// (the drivers, by name, each loaded when asked: await motors.load(['tmc2209']); catalogue.mjs, issue #509)
import { catalogue } from './catalogue.mjs';

const SETS = catalogue.SETS;
const n3 = (x, d = 3) => String(Number(x.toFixed(d)));
/** How much of a supply's power reaches the coils: a chopper driver, about. */
export const DRIVER_EFFICIENCY = 0.85;

/**
 * A driver module from its rule set.
 * @param {string} name a4988, drv8825 or tmc2209
 * @param {{ variant?: string }} [o] a board's variant (an older sense resistor, say)
 * @returns {{ name: string, voltage: number[], logic: number[], bare: number, cooled: number, peak: number, measure: 'peak' | 'rms', sense: number, gain: number, vrefMax: number, formula: string, maxMicrosteps: number, figures: object }}
 *   measure: whether the trimmer, bare and cooled are the peak current per coil or its RMS; peak: the most peak current
 *   per coil; vrefMax: the most voltage the reference pin takes
 */
export function driver(name, { variant } = {}) {
  // (a driver's set: refused with rules.not-loaded until it is loaded; a motor's name is no driver)
  const n = String(name).toLowerCase(),
    set = catalogue.names('driver').includes(n) ? SETS[n] : undefined;
  if (!set) throw new Error(`driver: no driver "${name}" (${catalogue.names('driver').join(', ')})`);
  if (variant != null && !set.variants?.[variant])
    throw new Error(
      `driver: ${set.name} has no variant "${variant}" (${Object.keys(set.variants || {}).join(', ') || 'none'})`,
    );
  const over = variant ? set.variants[variant].values : {},
    v = (k) => over[k] ?? set.rules[k]?.value,
    measure = v('current_measure') ?? 'peak';
  return {
    name: set.name,
    variant: variant ?? null,
    voltage: [v('motor_voltage_min'), v('motor_voltage_max')],
    logic: [v('logic_voltage_min'), v('logic_voltage_max')],
    bare: v('current_bare'),
    cooled: v('current_cooled'),
    // the most peak current: its own figure where it has one, else the cooled limit as a peak
    peak: v('current_peak') ?? (measure === 'rms' ? v('current_cooled') * Math.SQRT2 : v('current_cooled')),
    measure,
    sense: v('sense_resistor'),
    gain: v('vref_gain'),
    vrefMax: v('vref_max'),
    formula: v('vref_formula'),
    maxMicrosteps: v('max_microsteps'),
    figures: set.rules,
    uart: set.rules.uart_note != null,
  };
}

/**
 * The trimmer voltage for a coil current, and whether the module is fit for it. A current is the peak per coil or its
 * RMS, and each driver is set in its own measure: an A4988's and a DRV8825's trimmer set the peak, a TMC2209's the RMS
 * (the peak over √2, for the sine a microstepping driver makes). The heat limits are read in the driver's measure too.
 * @param {ReturnType<typeof driver>} d
 * @param {number | { peak: number } | { rms: number }} current A per coil: { peak } or { rms }; a bare number is the
 *   peak, as an A4988's current limit is (on a TMC2209 that is 1/√2 of the RMS a bare number meant before)
 * @param {{ cooled?: boolean, supply?: number, microsteps?: number }} [o]
 * @returns {{ vref: number, peak: number, rms: number, current: number, findings: object[] }} current: in the driver's
 *   own measure, what its trimmer is set for
 */
export function setting(d, current, { cooled = false, supply, microsteps } = {}) {
  if (!d || typeof d !== 'object' || typeof d.gain !== 'number')
    throw new Error(
      `setting: give a driver, as driver('a4988') gives it (got ${d === undefined ? 'nothing' : JSON.stringify(d)})`,
    );
  const { peak, rms } = currentOf(current),
    own = d.measure === 'rms' ? rms : peak,
    said = d.measure === 'rms' ? 'RMS' : 'peak',
    asked = `${n3(own, 2)} A ${said}${d.measure === 'rms' ? ` (${n3(peak, 2)} A peak)` : ''}`;
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) }),
    limit = cooled ? d.cooled : d.bare,
    vref = own / d.gain;
  if (own > d.cooled)
    f(
      'fail',
      `${d.name} carries ${d.cooled} A ${said} per coil at most, with cooling, and this asks ${asked}`,
      'motor.driver',
      { current: own, limit: d.cooled },
    );
  else if (own > limit)
    f(
      'warn',
      `${d.name} carries about ${d.bare} A ${said} with no heat sink, and this asks ${asked}: fit a heat sink and moving air (up to ${d.cooled} A)`,
      'motor.driver',
      { current: own, limit },
    );
  if (d.measure === 'rms' && peak > d.peak)
    f(
      'fail',
      `${d.name} carries ${d.peak} A peak per coil at most, and this asks ${n3(peak, 2)} A peak`,
      'motor.driver',
      {
        peak,
        limit: d.peak,
      },
    );
  if (d.vrefMax != null && vref > d.vrefMax)
    f(
      'fail',
      `${d.name}'s trimmer would need ${n3(vref, 2)} V for ${asked}, and its reference pin takes ${d.vrefMax} V at most: ask for less current, or use a driver with smaller sense resistors`,
      'motor.driver',
      { vref, limit: d.vrefMax },
    );
  if (supply != null && (supply < d.voltage[0] || supply > d.voltage[1]))
    f('fail', `${d.name} takes ${d.voltage[0]} to ${d.voltage[1]} V, and the supply is ${supply} V`, 'motor.driver', {
      supply,
      range: d.voltage,
    });
  if (microsteps != null && microsteps > d.maxMicrosteps)
    f('fail', `${d.name} goes down to 1/${d.maxMicrosteps} of a step, and this asks 1/${microsteps}`, 'motor.driver', {
      microsteps,
    });
  return { vref, peak, rms, current: own, findings: out };
}

// A current as its peak and its RMS, the figure given kept as it was: a bare number is the peak; { peak } or { rms }
function currentOf(c) {
  const above = (x, how) => {
    if (!(typeof x === 'number' && Number.isFinite(x) && x > 0))
      throw new Error(`setting: the current is above 0 A${how} (got ${JSON.stringify(x) ?? String(x)})`);
    return x;
  };
  if (c && typeof c === 'object') {
    if (c.peak != null && c.rms != null)
      throw new Error('setting: give the current as peak or rms, not both ({ peak: 1.2 } or { rms: 0.85 })');
    if (c.peak != null) return { peak: above(c.peak, ' peak'), rms: c.peak * Math.SQRT1_2 };
    if (c.rms != null) return { peak: above(c.rms, ' RMS') * Math.SQRT2, rms: c.rms };
    throw new Error('setting: give the current as a number (the peak), or as { peak } or { rms }');
  }
  return { peak: above(c, ''), rms: c * Math.SQRT1_2 };
}

/**
 * The power a machine draws, against a supply. Each part is what it draws at its worst; a stepper's is its copper
 * loss, both coils at the set current, since a chopper draws power and not phase current. The supply is checked
 * against every part drawing at once, as they can (a heater on a tenth of the time still draws its whole power while
 * it is on); each part's duty, the share of the time it draws (from 0 to 1; the supply's duty, 1 unless given, where a
 * part gives none), only sets the average beside it, for a battery or the heat.
 * @param {{ name: string, watts?: number, current?: number, resistance?: number, voltage?: number, duty?: number }[]} parts
 *   current and resistance: a stepper's coil; current and voltage: anything else
 * @param {{ voltage: number, current?: number, margin?: number, duty?: number }} supply current: the supply's rating, to check against
 * @returns {{ watts: number, average: number, amps: number, needed: number, parts: object[], findings: import('./finding-type.mjs').Finding[] }}
 *   watts: everything at once; average: by each part's duty
 */
export function powerBudget(parts, { voltage, current, margin = 1.25, duty = 1 } = {}) {
  if (!(voltage > 0)) throw new Error(`powerBudget: give the supply's voltage (got ${voltage})`);
  if (!Array.isArray(parts) || !parts.length) throw new Error('powerBudget: give the parts that draw power');
  const share = (who, v) => {
    if (!(typeof v === 'number' && v >= 0 && v <= 1))
      throw new Error(
        `powerBudget: ${who}duty is the share of the time it draws, from 0 to 1 (got ${v === undefined ? 'nothing' : Number.isNaN(v) ? 'NaN' : JSON.stringify(v)})`,
      );
    return v;
  };
  share('', duty);
  const rows = parts.map((p) => {
    const d = p.duty == null ? duty : share(`${p.name}: `, p.duty),
      full =
        p.watts ??
        (p.resistance != null
          ? (2 * p.current * p.current * p.resistance) / DRIVER_EFFICIENCY
          : p.current * (p.voltage ?? voltage));
    if (!(full >= 0) || !Number.isFinite(full))
      throw new Error(`powerBudget: ${p.name}: give watts, or a current with a resistance or a voltage`);
    return { name: p.name, watts: full, duty: d, average: full * d };
  });
  const watts = rows.reduce((t, p) => t + p.watts, 0),
    average = rows.reduce((t, p) => t + p.average, 0),
    // (the average, by duty, said beside the supply's check, which is of everything at once)
    mean =
      average < watts - 1e-9
        ? `; ${n3(average, 1)} W on average, by duty, but the supply is sized for everything drawing at once`
        : '',
    amps = watts / voltage,
    needed = amps * margin,
    findings = [];
  if (current != null) {
    const v = { amps, needed, rating: current, watts };
    if (current < amps)
      findings.push({
        level: 'fail',
        text: `the machine draws ${n3(amps, 2)} A at ${voltage} V (${n3(watts, 1)} W${mean}), and the supply gives ${current} A`,
        code: 'power.supply',
        values: v,
      });
    else if (current < needed)
      findings.push({
        level: 'fail',
        text: `the machine draws ${n3(amps, 2)} A at ${voltage} V (${n3(watts, 1)} W${mean}): with ${margin} times in hand it wants ${n3(needed, 2)} A, and the supply gives ${current} A`,
        code: 'power.supply',
        values: v,
      });
    else
      findings.push({
        level: 'pass',
        text: `the machine draws ${n3(amps, 2)} A at ${voltage} V (${n3(watts, 1)} W${mean}), and the supply gives ${current} A, ${n3(current / amps, 1)} times over`,
        code: 'power.supply',
        values: v,
      });
  }
  return { watts, average, amps, needed, parts: rows, findings };
}
