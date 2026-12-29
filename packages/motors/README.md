# @rulecad/motors

Motors for printed machines. A stepper, a DC gear motor, a servo or a brushless motor comes back from its name as a
model (every figure with how far to trust it and where it comes from), a solid to place in an assembly, the shape a
part subtracts to hold it, and the bore a gear takes for its shaft. One function answers what a design asks of a motor:
at this speed, through this ratio, what torque reaches the output? Its figures live in
[`@rulecad/rules`](https://github.com/JoniBach/rulecad/tree/main/packages/rules) as open data, and this package holds no
numbers of its own for any motor. Needs JSCAD. Part of [rulecad](https://github.com/JoniBach/rulecad).

```js
import { motorModel, motor, mount, mountModel, bore, boreModel, performance, load } from '@rulecad/motors';
await load(['nema17']);

const m = motorModel('nema17');                              // or '17HS4401', '28BYJ-48', 'sg90', …
console.log(m.type, m.shaft.diameter, m.mount.spacing, m.figures.holding_torque.value, m.figures.holding_torque.kind);

const held = mountModel(m, { plate: 5 });                     // what a 5 mm plate needs to hold it
console.log(held.pocket, held.holes[0].diameter, held.screw.thread, held.screwLength);

const hub = boreModel(m, { depth: 8 });                       // the bore a gear takes for its shaft
console.log(hub.diameter, hub.across, hub.findings.length);

const out = performance(m, { speed: 12, ratio: 50, efficiency: 0.8 }); // 12 rpm at the output, through 50:1 gears
console.log(out.output.torque.toFixed(2), out.motor.speed, out.rests.join(', '));

const body = motor(m);                                        // a JSCAD solid, its mounting face at z = 0, shaft up +z
const plate = mount(m, { plate: 5 });                         // subtract this from your part
const gearBore = bore(m, { depth: 8 });                       // and this from your gear
```

```text
stepper 5 31 0.59 spec
22.5 3.5 M3 9
5.2 4.7 0
16.69 600 spec
```

So the 48 mm NEMA 17 gets a 22.5 mm pocket for its boss and 3.5 mm holes for M3 × 9 screws, a D-bore 5.2 mm across and
4.7 mm over its flat, and 16.7 N m at the output of 50:1 gears turning at 12 rpm.

Every function that takes a motor's model takes its name in the catalogue too, as @rulecad/fixings takes a thread by
name: `mountModel('nema17', { plate: 5 })` is `mountModel(motorModel('nema17'), { plate: 5 })`. A name not in the
catalogue is refused as `motorModel` refuses it. `printable(model, printer)`, as every library has it, says a motor is
bought, not printed.

## Loading the motors

Each motor and driver is a rule set in `@rulecad/rules`. motors does not fetch them all as it starts: each is loaded
when asked, by name, before the calls that read it, and the calls then stay as they always were, not async.
`load(['nema17'])` loads that motor and the thread its mounting screws take (in `@rulecad/fixings`); `load('motor')` or
`load('driver')` loads every one of a part, and `load()` every set. A call on a set not loaded yet is refused with the
code `rules.not-loaded`, naming the load to make first; a name motors does not read is refused with `rules.unknown`,
and nothing is fetched. `isLoaded(name)` says whether a set is loaded, and `ruleSets(part)` lists the names motors
reads, loaded or not; `motors()` and the names a motor goes by (its variants, `'17HS4401'`) are read from the same
index, so they need nothing loaded. `@rulecad/cad` loads every set before a design runs, so a design needs no load step.

## The motors

| Name | What it is | Output | Torque |
|---|---|---|---|
| `nema17` | Stepper, 48 mm body (`17HS19-2004S1`; `17HS4401` is the 40 mm body) | 5 mm D shaft, four M3 on 31 mm | 0.59 N m holding (0.40 for the 40 mm) |
| `nema14` | Stepper, 34 mm body (`14HS13-0804S`) | 5 mm D shaft, four M3 on 26 mm | 0.18 N m holding |
| `28byj48` | 5 V geared stepper, 1:64 | 5 mm double-flat shaft, two ears 35 mm apart, shaft off-centre | 0.034 N m pull-in, at least (varies between makers) |
| `n20` | Brushed DC gear motor, Pololu's 100:1 HP 6 V | 3 mm D shaft, two M1.6 | 0.167 N m stalled, 310 rpm free (give `ratio` for another gearbox) |
| `sg90` | 9 g servo, plastic gears | Spline: drive it through its horn | 0.18 N m stalled, 180° |
| `mg90s` | 13 g servo, metal gears | Spline: drive it through its horn | 0.18 N m stalled at 4.8 V, 180° |
| `bldc2204` | 2204 brushless gimbal motor, 260 KV | The bell turns | 0.022 N m at 0.6 A |

Hobby motors vary. Unbranded N20s and 28BYJ-48s look identical and differ by a factor of two, so each figure carries
its `kind` (`spec` from a datasheet, `community` as commonly quoted, `estimate` where nobody has published it) and its
`source`, and `performance` says in `rests` which kinds the answer depended on.

**Measure yours and say so.** A figure you've measured replaces the catalogue's:

```js
import { motorModel, load } from '@rulecad/motors';
await load(['nema17']);

motorModel('nema17', { holding_torque: { value: 0.52, kind: 'measured', source: 'a known arm and a kitchen scale, 2026-11-09' } })
```

A different body or gearbox is a figure too (`motorModel('n20', { ratio: 50 })`: the torque and speed follow the
ratio, marked `derived`). A motor that isn't listed is a rule set of your own in the same names (see the rules
package's `vocabulary.json`), handed in where the name goes.

## Holding a motor

`mount(model, { plate, printer?, screw?, counterbore?, recess?, pose? }, ops?)` is the negative a part subtracts; `mountModel`
gives the same as numbers, with what's wrong (a plate too thin for its screws, a boss pocket as deep as the plate, a
screw that does not hold in the motor's thread). Clearances come from the printer's rules (`fit`, `hole_comp`). The
screws are `@rulecad/fixings` models (`fixingModel`), and their holes and counterbores are its `hole` (a clearance hole)
and `counterbore`, so a printer of your own or a screw you've measured carries through. The negative is a closed
solid whichever `ops` joins its pieces (JSCAD's leave seams, which are joined), so the Manifold engine reads it without
falling back to JSCAD; `motor` and `motorParts` are closed solids too.

`screw` is a fixing's name: a thread (`'M3'`), whose length is worked out from the plate, or a whole screw
(`'M3x8 cap'`), whose length is checked as it is. Where the motor's holes are tapped, the screw is on their thread
(`mount_hole_thread`), and a screw of another thread is refused by name. Its engagement is checked as
`mount.engagement`:

| What | Formula | Source |
|---|---|---|
| Length worked out | L = floor(t + min(d_tap, 2.5 d)), t the plate under the head (less the head's height where it is counterbored) | Into the motor's thread as far as it goes, up to 2.5 diameters |
| Thread engaged | e = min(L - t, d_tap), d_tap the motor's `mount_hole_depth` | The screw's length past the plate, held to the depth the maker tapped |
| Fails | e < 1 × d | `engagement.steel` in `@rulecad/rules`: about one diameter is the least any metal is given (Nord-Lock, Bossard); a motor's face is metal, and its maker's depth is all there is |

So an M3x6 through a 6 mm plate into a NEMA 17 fails (it ends at the motor's face), and the M3x9 worked out for a
5 mm plate passes, with 4 mm of the motor's 4.5 mm of thread.

Where the part goes: on the shaft's side of the mounting face, z from 0 to `plate`, so the boss enters a pocket and the
shaft passes through. A servo goes through the part instead: its body down a slot, its tabs on top, z from `-plate` to 0.

The mount is drawn to print with no supports in its `pose`, which `mountModel` names as `mount.printable`:

| `pose` | On the bed | What is drawn so that nothing spans |
|---|---|---|
| `'motor'` (the default) | the face the motor bolts to | the boss's pocket ends in a 45° cone, in to the shaft hole, or out of the far face where the plate is thinner than that (a NEMA 17's in a 6 mm plate: 15.3 mm across there); counterbores open upward |
| `'outside'` | the face the screw heads are on | the pocket opens upward; each counterbore ends in a 45° cone, `@rulecad/fixings`' counterbore going up from the bed, the head bearing on the cone's rim |

Motor face down, a `recess` for the body opens onto the bed with a roof as wide as the body: `mount.printable` warns,
and says to print the part outer face down. Outer face down, a counterbore goes as deep as its head is high and its
cone besides (4.25 mm for an M3 cap head): in a thinner plate `mount.printable` fails and `mount` refuses, saying
what to do (a thicker plate, no counterbores, or the other pose). A plate no thicker than the boss's pocket is deep
has no roof to cone: the pocket is a hole through it, as `mount.plate` says. A servo's mount goes straight through,
and prints either way up.

`mount.printable` is about the solid `mount` cuts, in the pose it is told. `cad check` does not pass it on for a motor
in an assembly, where the part may be drawn for the other pose or by hand: how that part prints is read from its own
shape, by the print checks.

`bore(model, { depth, fit?, printer? })` is the hole a gear or hub takes, with the shaft's flat in it, drawn as one
closed solid (a design's `ops`, passed as a third argument, is not needed). The shaft
goes in from z = 0 with its tip at `depth`: the flat is cut only where the flat is, so a bore deeper than the flat is
round at its mouth and the shaft's round root can pass. `boreModel` warns of a bore that grips too little of the shaft
or misses its flat. Its fit, `slide` (the default, measured on the fit bar) or `press`, is `@rulecad/shapes`'
`shaftBore`'s, the one place every shaft bore in the kit reads it, so a pulley on the same shaft gets the same bore. A servo's spline is finer than a printer draws: drive it through its horn. A brushless motor drives
through its bell.

Anchors for placing a motor in an assembly are on the model: `face`, `shaft` (where the shaft leaves the motor), `tip`,
`horn` on a servo, and `hole1` onward.

## What it does

`performance(model, { speed, ratio, efficiency, supply })` gives the torque and speed at the output and at the motor,
the fastest the output can go (`limit`), what it rests on (`rests`) and how it was worked out (`how`). A speed past the
motor's limit is a `motor.speed` failure.

Torque comes in two units. `torque` is in N·m, as data sheets and the rule sets give it. `torqueNmm` is the same
figure in N·mm, the unit of every torque in the kit's design libraries (`@rulecad/gears`' `strength` and
`toothStress`, `@rulecad/flexures`' models, `@rulecad/fixings`). Hand `torqueNmm` to them as it is:

```js
import { strength, gearModel } from '@rulecad/gears';
import { performance, motorModel, load } from '@rulecad/motors';
await load(['nema17']);

const drive = performance(motorModel('nema17'), { speed: 300 });
strength(gearModel({ module: 1, teeth: 18 }), { width: 6, material: { strength: 39, name: 'PLA' }, torque: drive.output.torqueNmm });
```

| What | Formula | Source |
|---|---|---|
| Stepper, moving | T = T_hold / √2, flat to the corner speed, then T_hold / √2 × n_c / n | Both phases are on at holding, one vector's worth moving; two-part curve as in Geckodrive's *Step Motor Basics* |
| Stepper's corner speed | n_c (rpm) = 60 V / (2 L I N), N the full steps per turn | The windings take L I / V to reach full current, and a step can't be shorter than the rise and fall |
| 28BYJ-48 | The datasheet's pull-in torque to 120 Hz, the rate it is measured at (1.76 rpm), then falling in a straight line to nothing at 600 Hz, the fastest it starts unloaded (8.8 rpm): the fall is an estimate | [Datasheet](https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf) |
| DC gear motor | T = T_stall (1 − n / n_free) | The DC motor's straight torque-speed line |
| Servo | Its stall torque, within its range | Datasheet; work it at under half |
| Brushless | T = K_t (V − n / KV) / R, at most K_t I_rated, K_t = 60 / (2π KV): nothing at its no-load speed, KV V | The motor constant in SI units (K_t = K_e); the back voltage takes the volts the winding resistance R has left. Without R, a straight line from K_t I_rated to nothing at KV V, marked an estimate |
| Through gears | T_out = T ratio η, n_out = n / ratio | |

`torqueCurve(model, { ratio, efficiency, at: { speed, load } })` from `@rulecad/motors/diagram` (its old name, `curve`, works for one more release) draws the torque against speed, as an SVG, with a working point and its load marked.

A stepper's real curve is on its datasheet when the maker gives one; the kit doesn't have one for any motor yet, says so
in `how`, and the straight model is on the cautious side of most motors but not all of them. Measure yours.

## Drivers and the power budget

A stepper's current is set on its driver, and the driver's heat and the supply's size follow from it. `driver(name)` reads a driver's rule set; `setting(d, current, { cooled, supply, microsteps })` gives the trimmer voltage and whatever is wrong with the choice; `powerBudget(parts, { voltage, current, margin, duty })` adds up the machine against a supply: the supply is sized for every part drawing at once, as they can, and each part's `duty` (the share of the time it draws, 1 unless given) only sets the average it reports beside that (`average`, W), for a battery or the heat.

A current is the peak per coil or its RMS: give `{ peak: 1.2 }` or `{ rms: 0.85 }`. A bare number is the peak. Each
driver's trimmer sets one of them (an A4988's and a DRV8825's the peak, a TMC2209's the RMS, the peak over √2), so
`setting()` turns the current into the driver's own measure, reads its heat limits in that measure, and fails with
`motor.driver` when the trimmer would need more than the driver's reference pin takes (`vref_max`) or a TMC2209 more
than its 2.8 A peak. A stepper's rated current, per phase on its sheet, is best set as the peak.

```js
import { driver, setting, powerBudget, load } from '@rulecad/motors'
await load(['a4988', 'tmc2209'])

setting(driver('a4988'), 1.2).vref                 // 0.653 V for 1.2 A peak, by the module's sense resistor: read yours
setting(driver('tmc2209'), { peak: 1.2 }).vref     // 1.195 V: the same coil current, set as 0.85 A RMS
setting(driver('tmc2209'), { rms: 2 }).findings    // fails: 2.82 V, past the 2.5 V its Vref pin takes
powerBudget([{ name: 'shoulder', current: 1.5, resistance: 1.1 }], { voltage: 24, current: 5 })
```

| Figure | Formula | Source |
|---|---|---|
| A4988 current limit | I = Vref / (8 Rs) | Pololu's A4988 carrier page |
| DRV8825 current limit | I = 2 Vref | Pololu's DRV8825 carrier page |
| TMC2209 current (Vref) | Irms = (325 mV / (Rs + 20 mΩ)) (1 / √2) (Vref / 2.5 V) | BigTreeTech and FYSETC module pages |
| Peak and RMS | I_rms = I_peak / √2, the sine a microstepping driver makes | |
| Most Vref | A4988 4 V, DRV8825 3.5 V, TMC2209 2.5 V | Allegro and TI datasheets, FYSETC's page |
| A stepper's draw | P = 2 I² R / 0.85, both coils at the set current, through a chopper about 85% efficient | Copper loss; the efficiency is an estimate |

A chopper draws power, not the phase current, so a motor set to 2 A takes much less than 2 A from a 24 V supply. Microsteps add resolution, not accuracy.

## Refusals

What a function can't take it refuses, in words that name it. For a program, every refusal carries a `code`, the `field`
refused and the value it `got`. Branch on `code` and `field`, never on the words, which may change between releases.

```js
import { mount, motorModel, load } from '@rulecad/motors';
await load(['nema17', 'm4']);

for (const part of [{ plate: 'thin' }, { plate: 5, screw: 'M4' }])
  try {
    mount(motorModel('nema17'), part);
  } catch (e) {
    console.log(e.code, e.field, e.got);
  }
```

```text
motors.input plate thin
motors.fit screw M4
```

`motors.input` is one value given wrong. `motors.fit` is sound values that do not go together: here, a screw of another
thread than the motor's holes. `motors.name` is a motor, a driver or a figure there is none of, `motors.kind` something
that is not a motor or a driver of the type the function takes, and `motors.figure` a sum that needs a figure the motor
does not have. `codes`, from `@rulecad/motors/codes`, lists them with the findings' codes. A call on a motor not loaded
yet carries the rule sets' own code (`rules.not-loaded`).

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
