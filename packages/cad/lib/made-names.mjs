// The names a build gives the items and joints it makes from an assembly's entries: a guide's carriage (g1-carriage-1),
// a panel's clip (front-clip), a mounted board's mount (psu-mount), a join's bracket (y1-x1-bracket). Each maker
// (lib/guides.mjs, panels.mjs, services.mjs, fittings.mjs, wires.mjs, assembly.mjs) keeps a table of the endings it puts
// after an entry's id and builds every such name from that table with madeName. Edit validation (lib/edit.mjs madeBy)
// reads the same tables with madeMatcher, so a name a maker adds or renames is one an edit can give at once (issue #472:
// before, edit.mjs kept its own copy of every pattern, which nothing kept in step with the makers).
//
// A table is { items: { <key>: <ending> }, joints?: { <key>: <ending> }, renumbered?: true }. In an ending, # stands for
// a whole number (a carriage's count, a repeated item's place); '' is the entry's own id (a rail guide's rail).
// renumbered: the maker gives an item name already taken the next free -2, -3 (front-clip, front-clip-2).

const esc = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The name a maker gives what it makes for the entry `id`: `id`, a dash and `ending` with each # in turn replaced by
 * the next of `counts` ('' is `id` itself). An ending the table does not hold (undefined) is refused, so a maker that
 * names a part its table lacks fails where it is built rather than making a name edit validation refuses.
 * @param {string} id the entry's id (a join's two beams' ids as "<a>-<b>")
 * @param {string | undefined} ending an entry of the maker's table
 * @param {...number} counts
 * @returns {string}
 */
export function madeName(id, ending, ...counts) {
  if (typeof ending !== 'string') throw new Error(`madeName: ${id}: no such ending in the maker's table of names`);
  if (ending === '') return String(id);
  let k = 0;
  return `${id}-${ending.replace(/#/g, () => String(counts[k++]))}`;
}

/**
 * Whether a name is one a maker's table makes for an entry: (name, id) => boolean. `list` is 'items' or 'joints'.
 * Only the whole ending after `id` and a dash counts, so rail-3 is not a name rail makes unless an ending says so.
 * @param {{ items: Record<string, string>, joints?: Record<string, string>, renumbered?: boolean }} table
 * @param {'items' | 'joints'} [list]
 * @returns {(name: string, id: string) => boolean}
 */
export function madeMatcher(table, list = 'items') {
  const endings = Object.values(table[list] || {}),
    self = endings.includes(''),
    again = table.renumbered && list === 'items' ? '(?:-\\d+)?' : '',
    re = endings.filter((e) => e !== '').map((e) => new RegExp(`^${esc(e).replace(/#/g, '\\d+')}${again}$`));
  return (name, id) => {
    const n = String(name),
      head = `${id}-`;
    if (self && n === String(id)) return true;
    return n.startsWith(head) && re.some((x) => x.test(n.slice(head.length)));
  };
}
