# @rulecad/variables

Design values you can trace. Every measurement is a variable, and every variable can say where it comes from: a
printer's spec, a standard, a community figure, or something you measured (`kind`: spec, community, measured or
estimate, with its `source`). Expressions are parsed, never `eval`'d, so a JSON file can't run code. No dependencies;
browsers and Node 22.13 or later.

```js
import { resolve } from '@rulecad/variables';

const printer = { name: 'printer', rules: {
  line: { value: 0.42, unit: 'mm', kind: 'spec', source: 'Bambu Lab wiki' },
  wall: { value: 'line * 3' },
} };
const tray = {
  uses: ['printer'],
  variables: {
    wall:   { value: 'printer.wall', label: 'Wall' },
    length: { value: 120, unit: 'mm', tweak: { min: 80, max: 160 } },
    inner:  { value: 'length - 2 * wall' },
  },
};

const { values, entries } = resolve(tray, { sets: { printer }, set: { length: 140 } });
values.inner          // 137.48
entries               // every variable and rule with its value, source and whether anything used it
```

- **Expressions:** `+ - * /`, brackets, `min`, `max`, `round(x, step)`, and `sind`/`cosd`/`tand` in degrees, over
  numbers and names. `evaluate(src, lookup)` runs one on its own. Each function takes its own number of values
  (`sind(30, 99)` is refused), and `round(x, 0)` is refused for its step of 0. An expression is at most 10,000
  characters, and nests brackets, signs and functions at most 200 deep: past either it is refused (`var.too-long`);
  write it in steps, a variable for each.
- **Names:** a variable is read by its name (`stem_arm`), a rule as `<set>.<rule>` (`x1c.line`), with the set's name
  as its file has it: `pla-prusament.strength_z`, `28byj48.shaft_diameter`. The older way, with `_` for each `-`
  (`pla_prusament.strength_z`), still reads. A `-` inside a rule set's name in use is part of the name, so to subtract,
  put spaces round the minus. Two rule sets whose names differ only by `-` and `_` (`pa-cf` and `pa_cf`) can't both be
  in `uses` (`rules.clash`). `__proto__`, `constructor` and `prototype` can't name a variable or a rule (`var.name`),
  as every object in JavaScript carries them. A name that isn't there is refused with the nearest one that is
  (`no rule "lnie" in printer (did you mean "line"?)`).
- **Text:** a rule with no unit may hold words, which a design reads as they are (`"radial"`, `"t-slot"`, a pinout).
  Such a value is text when it is one word (letters, digits and `_`, joined by `-`) or doesn't read as an expression
  (`"Bambu Lab"`, or a note of any length). Any other, such as `"lnie * 3"`, is an expression, and one that names
  something that isn't there, or calls a function with the wrong number of values (`"sind(30, 99)"`), is refused
  (with the rule's path), rather than handed to the design as text. An expression that reads
  a rule holding text is refused too: `"printer.kind" is text ("radial"), not a number` (`var.text`).
- **Units:** an expression's names are held to their units: mixing millimetres and degrees, or a value that comes to
  another unit than it says, is listed. A unit of several parts is read part by part (`N m`, `N/mm`, `g/cm³`), a power
  as `mm²`, `mm4` or `mm^4`, and `MPa` is a newton per square millimetre, so a force over an area is a stress and a
  stress plus a length is listed. `Pa` is a newton per square metre, and `GPa`, `kPa`, `psi` and `ksi` are each a unit
  of their own: a stiffness of 2.1 GPa added to a figure in MPa, or used where a value says MPa, is listed by both names, never
  scaled to fit (a modulus in GPa read as MPa is a thousand times out). A unit that starts with a part that isn't physical (`rpm`, `teeth`, `EUR`) is not
  checked; one that starts with a physical unit but has another part the check doesn't know (`mm/min`, `W/mK`) is held
  whole, as a unit of its own.
- **Lists:** a rule may hold a list, `"value": [5, 6, 8, 10]` with one `unit` for all of it (the lengths a screw is
  sold in). Each entry is a number or an expression. A design reads it as an array; in an expression only `min()` and
  `max()` take a list, and anything else refuses it by name.
- **Ranges:** a rule may give the range it is found in, `"low"` and `"high"` beside its value, in its unit. An
  expression reads either end as `<set>.<rule>.low` or `<set>.<rule>.high` (`pa_cf.strength.low`), and the plain name
  still reads the value. Reading an end a rule does not give is refused by name (`var.range`), with the rules in that set
  that do give one.
- **Rule sets** are handed in through `sets`, or fetched by name with `load: (name) => …` (from files, a URL, anywhere).
- **The printer, by any name:** `printer` in `uses` stands for the rule set the `printer` option names, so
  `resolve(design, { printer: 'mk4', load })` reads `printer.line` from the `mk4` set (and a design reads it as
  `values.printer`). One design then prints on whichever printer its project names; `cad` names the project's.
  A design that names a printer's set itself (`x1c.line`) reads it as before, and a set handed in as `sets.printer` is
  read as it is. `printer` in `uses` with no printer named is refused (`rules.missing`), saying so.
- **Tweaks:** only variables with a `tweak` range can be set, and only within it. The range's ends
  are plain numbers: an end written as an expression is refused. A value set is a number, or a number written in
  figures (`"12.5"`, `"-2"`, `"1e3"`): an empty value, `true` or `"0x5"` is refused rather than read as 0, 1 or 5.
  Errors say which variable and why.
- **Names, not numbers:** `choice: [...]`, `type: 'text'` or `type: 'anchor'` (one of `ANCHORS`: tl tc tr / ml mc
  mr / bl bc br) hold names, and they're checked too.
- **display:** values for a lighter on-screen copy (fewer segments, no fine detail). They aren't checked and they
  don't change what prints.
- **`lint(source)`** lists the number literals in a design's code that should be variables. It's how "every measurement
  is a variable" gets checked. Anything in comments, strings or regex patterns (`/\d{3}/`) is not read.
  - 0, 1 and 2 pass, but not in a sum of their own that comes to another number: `(2 + 2) * 2` is listed as `2 + 2`,
    though `v.w / 2 / 2` and a half, `1 / 2`, pass.
  - A number that only picks passes: an index, a whole number alone in the brackets after a list (`list[3]`).
  - A number that only converts passes: the 180 of `(v.lean * Math.PI) / 180` or `180 / Math.PI`, and the 100 of a
    percentage in a message, as in `` `${(strain * 100).toFixed(1)}% strain` ``.
  - Each listed number has a `kind` where the code shows one: `'sum'` (`2 * 2`), `'turn'` (the 4 of `Math.PI / 4`) or
    `'count'` (the 4 of `for (let i = 0; i < 4; i++)`).
- **`unnamedAngles(source)`** lists the angles worked out from written numbers alone: `Math.atan(1)` is 45 degrees and
  does not say so. `lint` lets them through; `cad check` warns of them.
- **`generatedBy(source)`** reads the generated-data line a file a script wrote starts with,
  `// generated: <script> …`: the script's path, or null. `cad check` lets such a file's numbers through once it has
  seen the script is there and names the file.

## Refusals

Every refusal is an `Error` whose message says, in words, what is wrong and what to give instead. For a program it
carries a `code`: branch on that, never on the words, which may change between releases. What `resolve` refuses carries
the `path` of the figure to put right too, where there is one (`variables.wall.value`). What `evaluate` and `checkName`
refuse carries the `field` refused and the value it `got`: `src` for the expression, or the name in it at fault.

```js
import { evaluate } from '@rulecad/variables';

for (const src of ['1 +', 'wall * 2', 'kind + 1'])
  try {
    evaluate(src, (name) => ({ wall: [1.2, 1.6], kind: 'radial' })[name]);
  } catch (e) {
    console.log(e.code, e.field, JSON.stringify(e.got));
  }
```

```text
var.expression src "1 +"
var.list wall [1.2,1.6]
var.text kind "radial"
```

`codes`, from `@rulecad/variables/codes`, lists every code with what it means and what to do. `refuse(code, text,
{ field, got })` is the helper that throws them, which `@rulecad/shapes` throws through too.

## In TypeScript

The package's types (`variables.d.mts`) name a design, its variables and what `resolve` gives, units included:

```ts
import { resolve } from '@rulecad/variables';
import type { DesignObject } from '@rulecad/variables';

const design: DesignObject = {
  variables: {
    width: { value: 40, unit: 'mm' },
    angle: { value: 30, unit: 'deg' },
    sum: { value: 'width + angle', unit: 'mm' },
  },
};
const { values, units } = resolve(design);
for (const u of units) console.log(u.path, u.message); // variables.sum.value "sum" = width + angle: adds deg to mm
console.log(values.width);
```

## The kit's rule sets as plain values

The researched rule sets in [`@rulecad/rules`](https://github.com/JoniBach/rulecad/tree/main/packages/rules#readme)
are files of this shape. A cad design is handed the sets it names as `v` (`v.x1c.line`); anywhere else, four lines give
the same plain values: import each set's file, and resolve them.

```js
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import bearing608 from '@rulecad/rules/bearing-608.json' with { type: 'json' };
const v = resolve({ uses: ['x1c', 'bearing-608'] }, { sets: { x1c, 'bearing-608': bearing608 } }).values;

console.log(v.x1c.line, v['bearing-608'].outer_diameter); // the printer's line width and the bearing's outside, mm
```

```text
0.42 22
```

Name each set in `uses` as its file is named (`bearing-608` for `bearing-608.json`), and hand it in under that name.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
