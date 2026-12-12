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
  numbers and names. `evaluate(src, lookup)` runs one on its own.
- **Lists:** a rule may hold a list, `"value": [5, 6, 8, 10]` with one `unit` for all of it (the lengths a screw is
  sold in). Each entry is a number or an expression. A design reads it as an array; in an expression only `min()` and
  `max()` take a list, and anything else refuses it by name.
- **Ranges:** a rule may give the range it is found in, `"low"` and `"high"` beside its value, in its unit. An
  expression reads either end as `<set>.<rule>.low` or `<set>.<rule>.high` (`pa_cf.strength.low`), and the plain name
  still reads the value. Reading an end a rule does not give is refused by name (`var.range`), with the rules in that set
  that do give one.
- **Rule sets** are handed in through `sets`, or fetched by name with `load: (name) => …` (from files, a URL, anywhere).
- **Tweaks:** only variables with a `tweak` range can be set, and only within it. The range's ends
  are plain numbers: an end written as an expression is refused. Errors say which variable and why.
- **Names, not numbers:** `choice: [...]`, `type: 'text'` or `type: 'anchor'` (one of `ANCHORS`: tl tc tr / ml mc
  mr / bl bc br) hold names, and they're checked too.
- **display:** values for a lighter on-screen copy (fewer segments, no fine detail). They aren't checked and they
  don't change what prints.
- **`lint(source)`** lists the number literals in a design's code that should be variables. Only 0, 1 and 2 pass, plus
  anything in comments, strings or regex patterns (`/\d{3}/`), and not even 0, 1 and 2 in a sum of their own that
  comes to another number: `(2 + 2) * 2` is listed as `2 + 2`, though `v.w / 2 / 2` and a half, `1 / 2`, pass. A 100
  that turns a share into a percentage in a message passes too: multiplied, inside a template's `${…}` that a `%`
  follows, as in `` `${(strain * 100).toFixed(1)}% strain` ``. It's how "every measurement is a variable" gets checked.
- **`generatedBy(source)`** reads the generated-data line a file a script wrote starts with,
  `// generated: <script> …`: the script's path, or null. `cad check` lets such a file's numbers through once it has
  seen the script is there and names the file.
