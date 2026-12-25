# @rulecad/keyboard-layout

A keyboard layout as plain JSON that everything else can read: the plate, the keycaps, the case and the circuit board
all take their positions from one file. No dependencies; browsers and Node 22.13 or later.

```json
{
  "defaults": { "legend": "@label" },
  "rows": [
    { "row": "R1", "keys": ["Esc", "Q", "W", "E"] },
    { "row": "R2", "keys": [["Tab", 1.5], "A", { "label": "F", "homing": true }] }
  ]
}
```

```js
import { keys, width, depth } from '@rulecad/keyboard-layout';

const layout = {                                  // the layout above, as read from its file
  defaults: { legend: '@label' },
  rows: [
    { row: 'R1', keys: ['Esc', 'Q', 'W', 'E'] },
    { row: 'R2', keys: [['Tab', 1.5], 'A', { label: 'F', homing: true }] },
  ],
};
keys(layout)   // [{ label: 'Esc', u: 1, row: 'R1', legend: 'Esc', x: -1.5, y: 0.5, … }, …]
width(layout)  // 4: the widest row, in key units
depth(layout)  // 2 rows
```

- A key is a label (`"Q"`, 1u wide), `[label, units]`, or an object with `label`, `u` and any other properties. A width
  is a number above 0: text (`["Tab", "1.5"]`), 0 or less is refused, naming the key.
- A row is a list of keys, or an object whose other properties apply to every key in it. `defaults` apply to every
  key, and a key's own properties win. `"@label"` means the key's own label.
- Rows run back to front and start at the same left edge. `x` and `y` are each key's centre in key units, with the
  layout centred on 0 (x to the right, y to the back). Multiply by your pitch (19.05 mm for Cherry MX).
- `project(layout, fields)` keeps only the fields something reads, so you can tell whether an edit matters to it.
- `{ "gap": 0.5 }` in a row is space between keys, such as the groups of a function row.

## From keyboard-layout-editor.com

```js
import { fromKLE } from '@rulecad/keyboard-layout';

const rawData = `["Esc","Q","W","E"],
[{w:1.5},"Tab","A","S"]`;                      // its JSON download, or the text from its "Raw data" tab
const { layout, notes } = fromKLE(rawData);
console.log(JSON.stringify(layout.rows), notes.length);
```

```text
[["Esc","Q","W","E"],[["Tab",1.5],"A","S"]] 0
```

Rows, widths, gaps and legends come across, and a shifted legend ("!" over "1") becomes `legend2`. What this format
has no place for (rotated keys, rows nudged up or down, tall or stepped keys such as ISO Enter) is listed in `notes`,
and those keys keep their place in the row. Decals (text or pictures on the case) and ghosted keys are left out, their
space kept, and `notes` says how many. With the `cad` command: `npx cad import-kle layout.json keyboard/mine`.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
