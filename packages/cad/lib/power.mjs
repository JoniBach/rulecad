// Drivers and supplies in an assembly: each stepper's driver is named by the bought item it plugs into, the current it is
// set to is checked and the trimmer's voltage said, and the supply is held against the whole machine's draw.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { driver as driverModel, setting, powerBudget } from '@rulecad/motors';
import { positive } from './ranges.mjs';

const n3 = (x, d = 2) => String(Number(x.toFixed(d)));

/**
 * The working figures of the power checks that no rule set holds, each with what it rests on, in fasten.mjs's FASTEN
 * shape. The power budget's finding names those it rests on in its refs (`figures: ['POWER_CHECK.margin']`).
 */
export const POWER_CHECK = {
  margin: {
    value: 1.25,
    unit: '× the draw',
    rule: "A supply passes when it gives this many times the machine's draw, where the assembly's \"power\" gives no margin: a supply run at its limit runs hot, and a stepper's current rises above its average as it starts",
    kind: 'default',
    source:
      'A working figure of @rulecad/cad: the 20 to 25% headroom commonly left on a power supply, at its cautious end',
    checked: '2026-12-11',
  },
  servo_current: {
    value: 0.7,
    unit: 'A',
    rule: "What a hobby servo draws while it moves, where its rule set gives no figure: between an SG90's few hundred milliamps running and the amp or so a metal-geared servo draws held against a load",
    kind: 'estimate',
    source: 'A working figure of @rulecad/cad: no maker of these servos publishes a running current; measure yours',
    checked: '2026-12-11',
  },
  servo_duty: {
    value: 0.2,
    unit: '',
    rule: 'The share of the time a servo moves, where its drive gives no "duty": a servo that lifts a pen or turns a flap is still most of the time',
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
  servo_voltage: {
    value: 5,
    unit: 'V',
    rule: 'The voltage a servo runs on, where its rule set gives no rated_voltage: the 5 V hobby servos are made for',
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-12-11',
  },
  board_current: {
    value: 0.1,
    unit: 'A',
    rule: 'What a controller board (an Arduino and the like) draws from its 5 V, on all the time: the board, its regulator and a few lit LEDs, nothing it powers',
    kind: 'estimate',
    source:
      'A working figure of @rulecad/cad: an Arduino Uno draws about 50 mA by itself; the rest is kept for what hangs off it',
    checked: '2026-12-11',
  },
  board_voltage: {
    value: 5,
    unit: 'V',
    rule: 'The voltage a controller board is counted at',
    kind: 'default',
    source: 'A working figure of @rulecad/cad: the 5 V logic of the boards the kit knows',
    checked: '2026-12-11',
  },
};
const pc = (k) => `POWER_CHECK.${k}`;

function itemById(s, id) {
  return s.objects.find((o) => o.id === id);
}

export function powerChecks(s, f) {
  const drives = s.motion?.drives ?? [],
    supplies = s.objects.filter((o) => o.bought?.part === 'supply');
  const psu = supplies[0]?.built.values,
    voltage = psu?.output_voltage,
    draws = [],
    figures = new Set();
  for (const d of drives) {
    const m = d.model,
      refs = { item: d.id, ...(d.joint ? { joint: d.joint } : {}) };
    if (m.type === 'stepper') {
      // A stepper sheet's rated current is per phase, what each coil carries with both on at a full step. It is taken
      // as the peak a driver lets through each coil, as Pololu advises (the cautious reading: a microstepping sine at
      // that peak never puts more through a coil than the sheet allows), and so is a drive's own "current"
      const rated = m.figures.rated_current?.value,
        current = d.spec.current ?? rated,
        R = m.figures.resistance?.value;
      draws.push({ name: d.id, current, resistance: R, ...(d.spec.duty != null ? { duty: d.spec.duty } : {}) });
      if (!d.spec.driver) {
        if (s.task)
          f(
            'warn',
            `${d.id} has no "driver": nothing checks the current it's set to (name a bought driver item)`,
            `${d.id}: no driver`,
            { code: 'motor.driver', refs },
          );
        continue;
      }
      const o = itemById(s, d.spec.driver);
      if (!o || o.bought?.part !== 'driver') {
        f('fail', `${d.id}: driver "${d.spec.driver}" isn't a bought driver item`, `${d.id}: no such driver`, {
          code: 'motor.driver',
          refs,
        });
        continue;
      }
      const model = driverModel(o.bought.set, { variant: o.bought.variant ?? undefined }),
        { vref, findings, rms } = setting(
          model,
          { peak: current },
          {
            cooled: !!d.spec.cooled,
            supply: voltage,
            microsteps: d.spec.microsteps,
          },
        );
      for (const x of findings)
        f(x.level, `${d.id}: ${x.text}`, `${d.id}: driver`, { code: x.code, values: x.values, refs });
      if (!findings.some((x) => x.level === 'fail'))
        f(
          'pass',
          `${d.id} on ${model.name}: set the trimmer to ${n3(vref, 3)} V for ${n3(current, 2)} A peak per coil${model.measure === 'rms' ? ` (${n3(rms, 2)} A RMS)` : ''} (${model.formula}${model.uart ? `, or set it over UART` : ''}), ${model.sense} ohm sense resistors: read yours before trusting this`,
          null,
          { code: 'motor.driver', refs, values: { vref, current, peak: current, rms, sense: model.sense } },
        );
    } else if (m.type === 'servo') {
      const sv = m.figures.rated_voltage?.value;
      figures.add(pc('servo_current'));
      if (sv == null) figures.add(pc('servo_voltage'));
      if (d.spec.duty == null) figures.add(pc('servo_duty'));
      draws.push({
        name: d.id,
        current: POWER_CHECK.servo_current.value,
        voltage: sv ?? POWER_CHECK.servo_voltage.value,
        duty: d.spec.duty ?? POWER_CHECK.servo_duty.value,
      });
    }
  }
  if (!draws.length || !supplies.length) {
    if (draws.length && s.task)
      f('warn', 'there is no "supply" among the bought items: nothing checks the power', 'no supply', {
        code: 'power.supply',
      });
    return;
  }
  const o = supplies[0],
    I = psu.output_current,
    extra = s.objects
      .filter((x) => x.bought?.part === 'board')
      .map((x) => ({
        name: x.id,
        current: POWER_CHECK.board_current.value,
        voltage: POWER_CHECK.board_voltage.value,
        duty: 1,
      }));
  if (extra.length) [pc('board_current'), pc('board_voltage')].forEach((k) => figures.add(k));
  if (s.a.power?.margin == null) figures.add(pc('margin'));
  const r = powerBudget([...draws, ...extra], {
    voltage,
    current: I,
    margin:
      s.a.power?.margin != null
        ? positive(
            s.a.power.margin,
            `${s.file ? `${s.file}: ` : ''}power`,
            'margin',
            "how many times the machine's draw the supply must give",
          )
        : POWER_CHECK.margin.value,
  });
  for (const x of r.findings)
    f(
      x.level,
      `${o.id} (${o.bought.variant ?? o.bought.set}): ${x.text}`,
      x.level === 'pass' ? null : `${o.id}: too small`,
      { code: x.code, values: x.values, refs: { item: o.id, ...(figures.size ? { figures: [...figures] } : {}) } },
    );
}
