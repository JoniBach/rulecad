// Keyboard layouts: where the keys go, as plain JSON that a plate, keycaps, a case and a circuit board can all read:
//   { "title": "…", "note": "…", "defaults": { "anchor": "mc" },
//     "rows": [ { "row": "R1", "keys": ["Esc", ["Tab", 1.25], { "label": "F", "legend": "F", "homing": true }] }, … ] }
// A { "gap": 0.25 } in a row is space between keys (a function row's groups). fromKLE() reads keyboard-layout-editor.com.
// Rows run back to front and start at the same left edge, as on a keyboard. A key is a label (1u), [label, units], or
// an object with label, u and any other properties. A row can be a plain list of keys, or an object whose other
// properties apply to every key in it (row: "R1"); defaults apply to every key. A key's own properties win. A value of
// "@label" is the key's label: "defaults": { "legend": "@label" } gives every key its label as its legend.
// No imports and no file access: the format alone, for browsers and Node alike.

/** @typedef {string | [string, number] | { label: string, u?: number, [property: string]: any }} KeySpec a key: "Q", ["Tab", 1.5] or an object */
/** @typedef {{ rows: (KeySpec[] | { keys: KeySpec[], [property: string]: any })[], defaults?: object, title?: string }} Layout */
/** @typedef {{ label: string, u: number, units: number, row: string | number, index: number, col: number, x: number, y: number, [property: string]: any }} Key */

// Refuses input as every library of the kit does (packages/fea/refuse.mjs): an Error with the words as its message
// and, for programs, its code (codes.mjs), the field refused and the value it got
/** @param {string} code @param {string} text @param {{ field: string, got?: unknown }} refused @returns {never} */
function refuse(code, text, { field, got }) {
  throw Object.assign(new Error(text), { code, field, got });
}

// A value as a message shows it: "1.5" in quotes when it is text, NaN as NaN, "nothing" where it is left out
const shown = (v) => (v === undefined ? 'nothing' : typeof v === 'number' ? String(v) : JSON.stringify(v));
// A key's width, refused unless it is a number above 0: text would join onto the positions ("1.5" after -0.75 is
// "-0.751.5"), and a width of 0 or less would put keys on top of each other
const checkWidth = (label, u) => {
  if (typeof u !== 'number' || !Number.isFinite(u) || u <= 0)
    refuse(
      'layout.input',
      `the width of key ${shown(label)} is a number above 0, in key units, such as 1.5 (got ${shown(u)})`,
      { field: 'u', got: u },
    );
};
// A key as { label, u, …properties }
const key = (k) => {
  if (typeof k !== 'string' && (!k || typeof k !== 'object'))
    refuse('layout.input', `a key is a label ("Q"), [label, units] or an object with a label (got ${shown(k)})`, {
      field: 'key',
      got: k,
    });
  const made =
    typeof k === 'string' ? { label: k, u: 1 } : Array.isArray(k) ? { label: k[0], u: k[1] ?? 1 } : { u: 1, ...k };
  checkWidth(made.label, made.u);
  return made;
};
const rowOf = (r) => {
  const row = Array.isArray(r) ? { keys: r } : r;
  if (!row || typeof row !== 'object' || (row.keys !== undefined && !Array.isArray(row.keys)))
    refuse('layout.input', `a row is a list of keys, or an object with its keys as a list (got ${shown(r)})`, {
      field: 'row',
      got: r,
    });
  return row;
};
// A layout's rows, refused by name where it has none to read (a layout of no rows, { rows: [] }, is a layout)
const rowsOf = (layout) => {
  if (!Array.isArray(layout?.rows))
    refuse('layout.input', 'a layout is { rows: [ … ] }: a list of rows, each a list of keys', {
      field: 'rows',
      got: layout?.rows,
    });
  return layout.rows.map(rowOf);
};
// A gap between keys: { "gap": 0.5 } in a row, in key units (no key there, but the keys after it move along)
const isGap = (k) => k && typeof k === 'object' && !Array.isArray(k) && k.gap != null && k.label == null;
const gapOf = (k) => {
  if (typeof k.gap !== 'number' || !Number.isFinite(k.gap))
    refuse('layout.input', `a gap is a number, in key units, such as 0.5 (got ${shown(k.gap)})`, {
      field: 'gap',
      got: k.gap,
    });
  return k.gap;
};

// keys(layout) -> [{ row, col, label, u, units, x, y, …properties }]: each key's centre in key units, the layout
// centred on 0 (x to the right, y to the back). units is u, under its older name.
/**
 * Each key with its centre in key units (the layout centred on 0, x right, y to the back) and its properties.
 * Refused: a layout with no list of rows, and a width that is not a number above 0.
 * @param {Layout} layout
 * @returns {Key[]}
 */
export function keys(layout) {
  const rows = rowsOf(layout),
    defaults = layout.defaults || {};
  const across = width(layout),
    out = [];
  rows.forEach((r, row) => {
    const { keys: list = [], ...shared } = r;
    let x = -across / 2,
      col = 0;
    list.forEach((k) => {
      if (isGap(k)) {
        x += gapOf(k);
        return;
      }
      const props = { ...defaults, ...shared, ...key(k) };
      for (const [n, v] of Object.entries(props)) if (v === '@label') props[n] = props.label; // e.g. legend: the key's label
      out.push({
        ...props,
        row: props.row ?? row,
        index: row,
        col: col++,
        units: props.u,
        x: x + props.u / 2,
        y: (rows.length - 1) / 2 - row,
      });
      x += props.u;
    });
  });
  return out;
}

// width(layout): the widest row, in key units; depth(layout): the number of rows
/** The widest row, in key units; 0 for a layout of no rows. @param {Layout} layout @returns {number} */
export const width = (layout) => {
  const across = rowsOf(layout).map((r) => (r.keys || []).reduce((s, k) => s + (isGap(k) ? gapOf(k) : key(k).u), 0));
  return across.length ? Math.max(...across) : 0;
};
/** The number of rows. @param {Layout} layout @returns {number} */
export const depth = (layout) => rowsOf(layout).length;

// project(layout, fields): only the fields something reads, key by key, so a change to anything else (a legend, when
// only positions matter) isn't a change to it. Positions always count.
/** Only the fields something reads, key by key (positions always). @param {Layout} layout @param {string[]} [fields] @returns {object[]} */
export const project = (layout, fields = []) =>
  keys(layout).map((k) =>
    Object.fromEntries(['row', 'index', 'col', 'u', 'x', 'y', ...fields].map((f) => [f, k[f] ?? null])),
  ); // (x and y too: a gap moves the keys after it)

/**
 * A layout from keyboard-layout-editor.com: its JSON download, or the "Raw data" text. Rows, widths and the gaps
 * between keys come across; what this format has no place for (rotated keys, rows nudged up or down, tall or
 * stepped keys such as ISO Enter) is listed in notes, and those keys keep their place in the row. Decals (text or
 * pictures drawn on the case) and ghosted keys are not keys: they are left out, their space kept as a gap, with a note.
 * A key's label is its main legend; a second legend (the shifted symbol, "!" over "1") becomes legend2.
 * @param {string | any[]} kle
 * @returns {{ layout: Layout, notes: string[] }}
 */
export function fromKLE(kle) {
  const data = typeof kle === 'string' ? parseRaw(kle) : kle;
  if (!Array.isArray(data))
    refuse('layout.kle', "this isn't a keyboard-layout-editor layout (a list of rows)", { field: 'kle', got: kle });
  // (ghost: KLE's g holds for every key after it, in later rows too, until it is set again; its d is for one key)
  const seen = { notes: new Set(), ghost: false, decals: 0, ghosts: 0 },
    settings = data.filter((row) => row && typeof row === 'object' && !Array.isArray(row)), // the layout's own
    rows = data.filter(Array.isArray).map((row) => rowFromKLE(row, seen));
  // (a row of decals alone, a title drawn above the keys, is no row at the layout's back or front)
  while (rows[0]?.bare) rows.shift();
  while (rows.at(-1)?.bare) rows.pop();
  const title = settings.at(-1)?.name,
    notes = [...seen.notes];
  if (seen.decals) notes.push(`decals left out (text or pictures on the case, not keys): ${seen.decals}`);
  if (seen.ghosts) notes.push(`ghosted keys left out (drawn faint, not there to press): ${seen.ghosts}`);
  return { layout: { ...(title ? { title } : {}), rows: rows.map((r) => r.keys) }, notes };
}

// One of KLE's rows, its settings between its keys: { keys, bare }, bare where all it held was left out. seen: the notes,
// the counts of what was left out, and whether keys are ghosted, carried from row to row
function rowFromKLE(row, seen) {
  const keys = [];
  let next = {},
    space = 0, // before the next key, in key units: its own gap and what was left out
    left = false;
  for (const item of row) {
    if (item && typeof item === 'object') {
      next = { ...next, ...item };
      if (item.g != null) seen.ghost = !!item.g;
      if (item.r || item.rx || item.ry) seen.notes.add('rotated keys are placed as if straight');
      if (item.y) seen.notes.add('rows nudged up or down are placed one row apart');
      continue;
    }
    const { label, legend2 } = legendOf(item),
      u = next.w || 1;
    checkWidth(label, u);
    if (next.x) space += gapOf({ gap: next.x });
    if (next.d || seen.ghost) {
      seen[next.d ? 'decals' : 'ghosts']++;
      space += u;
      left = true;
    } else {
      if (space) keys.push({ gap: space });
      space = 0;
      if (tallOrStepped(next)) seen.notes.add(`${label || 'a key'} is tall or stepped: placed as ${u}u wide`);
      keys.push(legend2 ? { label, u, legend2 } : u === 1 ? label : [label, u]);
    }
    next = {};
  }
  return { keys, bare: left && !keys.length };
}
const tallOrStepped = ({ h, w2, h2, x2, y2 }) => (h && h !== 1) || w2 || h2 || x2 || y2;

// "Raw data" from keyboard-layout-editor.com is JSON with its object keys unquoted and the outer brackets left off
function parseRaw(text) {
  // (one row on its own is a list with no lists in it: a three-key macropad's raw data. It is a layout of one row)
  const rows = (data) => (Array.isArray(data) && data.length && !data.some(Array.isArray) ? [data] : data);
  try {
    return rows(JSON.parse(text));
  } catch {
    // (not JSON as written: read below as a raw KLE text, its keys unquoted)
  }
  // (a string is matched whole and left as it is, so a legend such as "x, y: z" is not read as an object's key)
  const quoted = `[${text}]`.replace(/"(?:[^"\\]|\\.)*"|([{,]\s*)([A-Za-z_]\w*)\s*:/g, (all, before, name) =>
    name ? `${before}"${name}":` : all,
  );
  try {
    return rows(JSON.parse(quoted));
  } catch {
    refuse('layout.kle', "this isn't keyboard-layout-editor data: paste its Raw data, or use its JSON download", {
      field: 'kle',
      got: text,
    });
  }
}

// A key's legends: "Q", or "!\n1" (top-left shifted, bottom-left main), up to twelve positions
function legendOf(text) {
  const all = String(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return all.length > 1 ? { label: all[all.length - 1], legend2: all[0] } : { label: all[0] || '' };
}
