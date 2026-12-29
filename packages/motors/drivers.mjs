// Drivers and the power budget. A stepper's current is set on its driver: the driver's limits and the trimmer's voltage
// follow from it, and the supply's size follows from the whole machine. Figures come from the rule sets; findings are in
// the kit's shape: { level, text, code, values }.
// (the drivers, by name, each loaded when asked: await motors.load(['tmc2209']); catalogue.mjs, issue #509)
import { catalogue } from './catalogue.mjs';
import { isNum, refuse, shown } from '@rulecad/fixings/internal';

const SETS = catalogue.SETS;
const n3 = (x, d = 3) => String(Number(x.toFixed(d)));
// Options that are null, where an object goes or nothing at all
const refuseOptions = (what, like, field) =>
  refuse('motors.input', `${what}: its options are an object, ${like}, or left out (got null)`, { field, got: null });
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
export function driver(name, o = {}) {
  if (o === null) refuseOptions('driver', '{ variant }', 'o');
  const { variant } = o;
  // (a driver's set: refused with rules.not-loaded until it is loaded; a motor's name is no driver)
  const n = String(name).toLowerCase(),
    set = catalogue.names('driver').includes(n) ? SETS[n] : undefined;
  if (!set)
    refuse('motors.name', `driver: no driver "${name}" (${catalogue.names('driver').join(', ')})`, {
      field: 'name',
      got: name,
    });
  if (variant != null && !Object.hasOwn(set.variants ?? {}, variant))
    refuse(
      'motors.name',
      `driver: ${set.name} has no variant "${variant}" (${Object.keys(set.variants || {}).join(', ') || 'none'})`,
      { field: 'variant', got: variant },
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
export function setting(d, current, o = {}) {
  if (!d || typeof d !== 'object' || typeof d.gain !== 'number')
    refuse(
      'motors.kind',
      `setting: give a driver, as driver('a4988') gives it (got ${d === undefined ? 'nothing' : (inJson(d) ?? shown(d))})`,
      { field: 'd', got: d },
    );
  if (o === null) refuseOptions('setting', '{ cooled, supply, microsteps }', 'o');
  const { cooled = false, supply, microsteps } = o;
  if (supply != null && !(Array.isArray(d.voltage) && d.voltage.every(isNum)))
    refuse('motors.input', `setting: the driver's voltage is its least and most, [8, 35] (got ${shown(d.voltage)})`, {
      field: 'd.voltage',
      got: d.voltage,
    });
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

// A value as JSON, or undefined where it cannot be (a loop of objects, a BigInt)
const inJson = (v) => {
  try {
    return JSON.stringify(v);
  } catch {
    return undefined;
  }
};
// A current as its peak and its RMS, the figure given kept as it was: a bare number is the peak; { peak } or { rms }
function currentOf(c) {
  const above = (x, how, field = 'current') => {
    if (!(typeof x === 'number' && Number.isFinite(x) && x > 0))
      refuse('motors.input', `setting: the current is above 0 A${how} (got ${inJson(x) ?? String(x)})`, {
        field,
        got: x,
      });
    return x;
  };
  if (c && typeof c === 'object') {
    if (c.peak != null && c.rms != null)
      refuse('motors.input', 'setting: give the current as peak or rms, not both ({ peak: 1.2 } or { rms: 0.85 })', {
        field: 'current',
        got: c,
      });
    if (c.peak != null) return { peak: above(c.peak, ' peak', 'current.peak'), rms: c.peak * Math.SQRT1_2 };
    if (c.rms != null) return { peak: above(c.rms, ' RMS', 'current.rms') * Math.SQRT2, rms: c.rms };
    refuse('motors.input', 'setting: give the current as a number (the peak), or as { peak } or { rms }', {
      field: 'current',
      got: c,
    });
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
export function powerBudget(parts, supply = {}) {
  if (supply === null)
    refuse('motors.input', 'powerBudget: the supply is an object, { voltage, current, margin, duty } (got null)', {
      field: 'supply',
      got: supply,
    });
  const { voltage, current, margin = 1.25, duty = 1 } = supply;
  // (a number, or text that reads as one; a BigInt cannot be worked with)
  const from0 = (v) => v >= 0 && typeof v !== 'bigint';
  if (!(voltage > 0 && from0(voltage)))
    refuse('motors.input', `powerBudget: give the supply's voltage (got ${voltage})`, {
      field: 'supply.voltage',
      got: voltage,
    });
  for (const [k, v] of Object.entries({ current, margin }))
    if (v != null && !from0(v))
      refuse('motors.input', `powerBudget: the supply's ${k} is a number, 0 or more (got ${shown(v)})`, {
        field: `supply.${k}`,
        got: v,
      });
  if (!Array.isArray(parts) || !parts.length)
    refuse('motors.input', 'powerBudget: give the parts that draw power', { field: 'parts', got: parts });
  const share = (who, v, field) => {
    if (!(typeof v === 'number' && v >= 0 && v <= 1))
      refuse(
        'motors.input',
        `powerBudget: ${who}duty is the share of the time it draws, from 0 to 1 (got ${v === undefined ? 'nothing' : Number.isNaN(v) ? 'NaN' : (inJson(v) ?? String(v))})`,
        { field, got: v },
      );
    return v;
  };
  share('', duty, 'supply.duty');
  const rows = parts.map((p, i) => {
    if (p == null || typeof p !== 'object')
      refuse('motors.input', `powerBudget: part ${i + 1} is an object, { name, watts } (got ${shown(p)})`, {
        field: `parts[${i}]`,
        got: p,
      });
    const d = p.duty == null ? duty : share(`${p.name}: `, p.duty, `parts[${i}].duty`),
      counts = [p.watts, p.current, p.resistance, p.voltage].every((x) => typeof x !== 'bigint'),
      full = !counts
        ? NaN
        : (p.watts ??
          (p.resistance != null
            ? (2 * p.current * p.current * p.resistance) / DRIVER_EFFICIENCY
            : p.current * (p.voltage ?? voltage)));
    if (!(full >= 0) || !Number.isFinite(full))
      refuse('motors.input', `powerBudget: ${p.name}: give watts, or a current with a resistance or a voltage`, {
        field: `parts[${i}]${p.watts == null ? '' : '.watts'}`,
        got: p.watts ?? p,
      });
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
