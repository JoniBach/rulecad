// Edits to JSON text that keep everything else as it was: key order, indentation, line breaks and characters (a ×
// stays a ×). A small scanner finds where each value is in the text; an edit replaces that span, or adds a key to an
// object (or an entry to an array) in the indentation already there. Used by cad set and cad add.

// Where every value is: [{ path: ['variables', 'w', 'value'], start, end, key? }], in the order they appear; key is
// where an object's member starts, at its key as the file writes it (which may spell it with an escape, "b\u0041" for
// "bA": the text of a key is not always what JSON.stringify would write for it)
function spans(text) {
  // (the scanner below takes the text to be JSON: one that isn't would send it past the end, so that's settled first)
  try {
    JSON.parse(text);
  } catch (e) {
    throw Object.assign(new Error(`not valid JSON, so it can't be edited: ${e.message}`), { code: 'json' });
  }
  const out = [];
  let i = 0;
  const ws = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };
  const str = () => {
    const s = i++;
    while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
    i++;
    return JSON.parse(text.slice(s, i));
  };
  const value = (path, key) => {
    ws();
    const start = i,
      c = text[i];
    if (c === '{') {
      i++;
      ws();
      if (text[i] === '}') i++;
      else
        for (;;) {
          ws();
          const at = i,
            k = str();
          ws();
          i++;
          value([...path, k], at);
          ws();
          if (text[i++] === '}') break;
        }
    } else if (c === '[') {
      i++;
      ws();
      if (text[i] === ']') i++;
      else
        for (let n = 0; ; n++) {
          value([...path, n]);
          ws();
          if (text[i++] === ']') break;
        }
    } else if (c === '"') str();
    else {
      while (i < text.length && /[^\s,\]}]/.test(text[i])) i++;
    }
    out.push({ path, start, end: i, ...(key === undefined ? {} : { key }) });
  };
  value([]);
  return out;
}
const same = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);
// The one value at a path, or undefined. A key written twice in one object is refused by name: JSON.parse reads the
// last of them and an edit here would change the first, so the file would read as before, or lose the wrong one. So is
// a key written once inside an object that is itself written twice: it may be in the one that is not read
const find = (text, path) => {
  const all = spans(text);
  let found = [];
  for (let n = 0; n <= path.length; n++) {
    const to = path.slice(0, n);
    found = all.filter((s) => same(s.path, to));
    if (found.length > 1) throw writtenTwice(to, found.length);
  }
  return found[0];
};
const writtenTwice = (path, times) =>
  Object.assign(
    new Error(
      `${path.join('.')} is written ${times === 2 ? 'twice' : `${times} times`} in the file, so an edit could change the wrong one: remove all but one of them by hand, then make the change again`,
    ),
    { code: 'edit.twice' },
  );
// The indentation of the line a position is on
const indentAt = (text, at) => {
  const line = text.lastIndexOf('\n', at - 1) + 1;
  return /^[ \t]*/.exec(text.slice(line))[0];
};
// How the file is laid out: its line ending, and what one level of indentation is (two spaces, unless its first
// indented line says otherwise: a tab, four spaces)
const styleOf = (text) => ({
  eol: text.includes('\r\n') ? '\r\n' : '\n',
  unit: (/\n([ \t]+)\S/.exec(text) || [null, '  '])[1],
});
// A value as JSON, laid out like the file (from the given indentation); short arrays of numbers and expressions stay
// on one line, as people write them
function render(v, indent, style) {
  if (Array.isArray(v) && v.every((x) => typeof x !== 'object' || x === null) && JSON.stringify(v).length <= 80)
    return `[${v.map((x) => JSON.stringify(x)).join(', ')}]`;
  const inner = `${indent}${style.unit}`,
    { eol } = style;
  if (Array.isArray(v))
    return v.length
      ? `[${eol}${v.map((x) => `${inner}${render(x, inner, style)}`).join(`,${eol}`)}${eol}${indent}]`
      : '[]';
  if (v && typeof v === 'object') {
    const e = Object.entries(v);
    return e.length
      ? `{${eol}${e.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${render(x, inner, style)}`).join(`,${eol}`)}${eol}${indent}}`
      : '{}';
  }
  return JSON.stringify(v);
}

/** The value at a path, or undefined. @param {string} text @param {(string | number)[]} path */
export function getAt(text, path) {
  const s = find(text, path);
  return s ? JSON.parse(text.slice(s.start, s.end)) : undefined;
}

/**
 * Set the value at a path: replace it where it is, or add the key at the end of its object.
 * @param {string} text @param {(string | number)[]} path @param {any} value @returns {string}
 */
export function setAt(text, path, value) {
  const s = find(text, path);
  if (s) return text.slice(0, s.start) + render(value, indentAt(text, s.start), styleOf(text)) + text.slice(s.end);
  const parent = find(text, path.slice(0, -1));
  if (!parent)
    throw Object.assign(new Error(`no ${path.slice(0, -1).join('.') || 'top level'} to add ${path.at(-1)} to`), {
      code: 'edit.path',
    });
  const body = text.slice(parent.start, parent.end);
  if (body[0] !== '{')
    throw Object.assign(new Error(`${path.slice(0, -1).join('.')} isn't an object`), { code: 'edit.path' });
  return insert(text, parent, `${JSON.stringify(path.at(-1))}: `, value);
}

/** Add an entry at the end of the array at a path. @param {string} text @param {(string | number)[]} path @param {any} value @returns {string} */
export function appendAt(text, path, value) {
  const s = find(text, path);
  if (!s) throw Object.assign(new Error(`no ${path.join('.')} to add to`), { code: 'edit.path' });
  if (text[s.start] !== '[') throw Object.assign(new Error(`${path.join('.')} isn't a list`), { code: 'edit.path' });
  return insert(text, s, '', value);
}

// Add a member before an object's } or an array's ], after its last one, indented like it
function insert(text, s, key, value) {
  const close = s.end - 1,
    inner = text.slice(s.start + 1, close);
  const outer = indentAt(text, close),
    empty = !inner.trim();
  // Its own members (not theirs): the last one is where the new one goes after; the first says how they're indented
  const members = spans(text)
    .filter((x) => x.path.length === s.path.length + 1 && same(x.path.slice(0, -1), s.path))
    .sort((a, b) => a.start - b.start);
  const last = members.at(-1),
    multi = empty || inner.includes('\n');
  const first = members.length ? text.lastIndexOf('\n', members[0].start) : -1;
  const style = styleOf(text),
    { eol } = style;
  const indent = empty ? `${outer}${style.unit}` : multi ? /^[ \t]*/.exec(text.slice(first + 1))[0] : outer;
  const piece = `${key}${render(value, indent, style)}`;
  if (empty) return `${text.slice(0, s.start + 1)}${eol}${indent}${piece}${eol}${outer}${text.slice(close)}`;
  const after = last.end;
  return multi
    ? `${text.slice(0, after)},${eol}${indent}${piece}${text.slice(after)}`
    : `${text.slice(0, after)}, ${piece}${text.slice(after)}`;
}

/**
 * Remove the value at a path: a key from its object, or an entry from its array, with the comma and the line it was on.
 * @param {string} text @param {(string | number)[]} path @returns {string}
 */
export function removeAt(text, path) {
  const s = find(text, path);
  if (!s || !path.length)
    throw Object.assign(new Error(`no ${path.join('.') || 'value'} to remove`), { code: 'edit.path' });
  const parent = find(text, path.slice(0, -1)),
    all = spans(text);
  const members = all
    .filter((x) => x.path.length === path.length && same(x.path.slice(0, -1), parent.path))
    .sort((a, b) => a.start - b.start);
  // where a member starts: at its key in an object (as the scanner found it), else at its value
  const startOf = (m) => m.key ?? m.start;
  const k = members.findIndex((m) => same(m.path, path));
  if (members.length === 1) return `${text.slice(0, parent.start + 1)}${text.slice(parent.end - 1)}`; // the only one: {} or []
  // not the first: from the end of the one before (its comma, the line break) to this one's end; the first: to the next one's start
  if (k > 0) return text.slice(0, members[k - 1].end) + text.slice(s.end);
  return text.slice(0, startOf(s)) + text.slice(startOf(members[1]));
}
