// Slot nuts in a frame: what a fasten into a beam's slot (lib/fasten.mjs) asks of the joins round it. A slide-in nut
// (and a plain square nut) goes into a slot only from an open end of it; a drop-in, roll-in, hammer-head nut or T-bolt
// goes in through the opening anywhere along it. A slot's end is closed by a join that butts on it (the beam's end
// meets another beam), or, for the stretch of slot a nut is in, by a blind join's head sitting in that slot between
// the nut and the end; an item placed at the end (a cap, a foot) closes it too, though it comes off again.
//   frame.nut: the nuts whose stretch of slot joins close at both ends. Once those joins are made a slide-in nut has
//     no way in, so the check fails and names the nut of that thread that goes in through the opening.
//   frame.preload: the nuts with a way in that a join closes and none that stays open (the other end capped): they
//     go into the slot before that join is made. cad order and the build page list them at the step that makes it.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { nutFor } from '@rulecad/frames';
import { fixingModel } from '@rulecad/fixings';
import { framesContext } from './beams.mjs';
import { givenFor } from './frames.mjs';
import { mm2 as mm } from './helpers.mjs';

const r3 = (x) => +x.toFixed(3);
const EPS = 1e-3; // mm: a closure this near a nut is where the nut is, not beside it
/** The slot nut kinds that go in through a slot's opening anywhere along it, in the order one is offered or chosen. */
export const THROUGH = ['drop-in', 'roll-in', 'hammer', 't-bolt'];
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const an = (t) => (/^(?:[aeiou8]|M\d)/i.test(String(t)) ? 'an' : 'a');

/**
 * Each fasten's nuts in one slot: the relation, the beam and its slot (place: top.1, as joins name it; named: top, as
 * said where the face has one slot), the nut, its kind and entry, the part it holds, where along the beam each screw is
 * (at) and the stretch of slot each nut takes, its length either side of its screw (spans).
 * @param {object} s a built assembly
 * @returns {{ rel: object, item: string, place: string, named: string, nut: string, kind: string, entry: string, thread: string, part: string, at: number[], spans: number[][], screws: object[] }[]}
 */
export function nutGroupsOf(s) {
  const out = new Map();
  for (const rel of s.fastened?.relations ?? [])
    for (const sc of rel.screws) {
      if (!sc.slot) continue;
      const key = `${rel.index}|${sc.slot.item}|${sc.slot.place}`; // (place: top.1, as joins name it; named: top, as said where the face has one slot)
      if (!out.has(key)) out.set(key, { rel, ...sc.slot, at: [], spans: [], screws: [] });
      out.get(key).at.push(sc.slot.distance);
      out.get(key).spans.push(sc.slot.span ?? [sc.slot.distance, sc.slot.distance]);
      out.get(key).screws.push(sc);
    }
  return [...out.values()];
}

/**
 * What closes a beam's slot, and where along it: joins at its ends, blind joins' heads in that slot, items at its ends.
 * @param {object} s a built assembly @param {string} item the beam @param {string} place its slot (top.1)
 * @returns {{ at: number, end: string|null, join?: object, head?: boolean, item?: string }[]}
 */
export function closuresOf(s, item, place) {
  const L = s.objects.find((o) => o.id === item)?.beam?.length ?? 0,
    out = [],
    endAt = (e) => (e === 'a' ? 0 : L);
  for (const j of s.joins ?? []) {
    if (j.items[0] === item) out.push({ at: endAt(j.end[0]), end: j.end[0], join: j });
    if (j.items[1] === item && j.model.b.end) out.push({ at: endAt(j.model.b.end[0]), end: j.model.b.end[0], join: j });
    if (j.items[1] === item && j.kind === 'blind' && j.model.b.place === place)
      out.push({ at: j.model.b.distance, end: null, join: j, head: true });
  }
  for (const it of s.a.items || []) {
    const m = typeof it.at === 'string' ? /^([\w-]+)\.([ab])(\.|$)/.exec(it.at.trim()) : null;
    if (m && m[1] === item) out.push({ at: endAt(m[2]), end: m[2], item: it.id });
  }
  return out;
}

// The two ways out of a stretch of slot from lo to hi along the beam: every closure toward each end, nearest first (a
// join before an item where both stand at one place). A way is closed by a join where any closure on it is a join, not
// only the nearest: a head between the nuts and an end closed further along closes it as much as that end
function waysOf(s, item, place, lo, hi) {
  const cs = closuresOf(s, item, place),
    near = (far) => (p, q) => (far ? q.at - p.at : p.at - q.at) || (q.join ? 1 : 0) - (p.join ? 1 : 0);
  const all = {
    a: cs.filter((c) => c.at < lo - EPS).sort(near(true)),
    b: cs.filter((c) => c.at > hi + EPS).sort(near(false)),
  };
  return {
    a: all.a[0] ?? null,
    b: all.b[0] ?? null,
    all,
    join: { a: all.a.find((c) => c.join) ?? null, b: all.b.find((c) => c.join) ?? null },
  };
}
const closerSays = (g, w) =>
  w.head
    ? `the head of the ${w.join.label} at ${mm(w.at)} mm`
    : w.join
      ? `${g.item}'s end ${w.end} (the ${w.join.label})`
      : `${g.item}'s end ${w.end} (${w.item} placed there)`;
// Where nuts in one slot are in each other's way: each nut takes its length of the slot, so two whose stretches
// overlap cannot both be there, and nor can a nut and the head of a blind join sitting in that slot. Each crowding is
// the nut, its stretch, and what it runs into (another nut, or a join's head) with how far
function crowdedOf(s, groups) {
  const out = [],
    slots = new Map();
  for (const g of groups)
    g.spans.forEach((span, i) => {
      const key = `${g.item}|${g.place}`;
      if (!slots.has(key)) slots.set(key, []);
      slots.get(key).push({ g, i, at: g.at[i], span });
    });
  for (const nuts of slots.values()) {
    nuts.sort((p, q) => p.span[0] - q.span[0]);
    for (let i = 0; i < nuts.length; i++)
      for (let j = i + 1; j < nuts.length && nuts[j].span[0] < nuts[i].span[1] - EPS; j++)
        out.push({ nut: nuts[j], other: nuts[i], by: nuts[i].span[1] - nuts[j].span[0] });
    const { g } = nuts[0];
    for (const c of closuresOf(s, g.item, g.place).filter((q) => q.head)) {
      // (the head is no point either: it takes its own width of the slot, half either side of the join's screw)
      const half = headAcross(c.join) / 2,
        lo = c.at - half,
        hi = c.at + half;
      for (const n of nuts)
        if (lo < n.span[1] - EPS && hi > n.span[0] + EPS)
          out.push({ nut: n, head: c, across: 2 * half, by: Math.min(hi - n.span[0], n.span[1] - lo) });
    }
  }
  return out;
}
// How wide a blind join's screw head is across, from its thread set (0 where the screw does not read)
function headAcross(join) {
  try {
    return fixingModel(String(join.model.screws[0].screw), {}, { anyLength: true }).head?.across ?? 0;
  } catch {
    return 0; // (a screw the kit cannot read is said by the join's own checks)
  }
}
const nutsSay = (g) => `${g.at.length} ${g.kind} nut${g.at.length > 1 ? 's' : ''} (${g.nut})`;

// The nut of that thread made for the slot that goes in through its opening: a drop-in first, then the other kinds
function throughNut(s, g) {
  const b = s.objects.find((o) => o.id === g.item)?.beam;
  for (const kind of THROUGH) {
    try {
      return nutFor(b.profile, g.place, g.thread, { kind, given: givenFor(framesContext(), b.profile.name) });
    } catch {
      // (this kind of nut doesn't fit the slot: the next kind is tried)
    }
  }
  return null;
}

/**
 * The nuts that must be in a slot before a join closes it: slide-in and square nuts whose stretch of slot has no way
 * that stays open, and a way a join closes. @param {object} s a built assembly
 * @returns {{ fasten: number, label: string, item: string, place: string, named: string, part: string, nut: string, count: number, end: string|null, way: string, at: number, join: object, closers: object[], other: object|null, text: string }[]}
 *   join: the nearest join on the way the nuts go in; closers: every join on that way, nearest the nuts first (any of them
 *   made shuts the way, so the nuts go in before the first of them is made)
 */
export function preloadOf(s) {
  const out = [];
  for (const g of nutGroupsOf(s)) {
    if (g.entry !== 'end') continue;
    const w = waysOf(s, g.item, g.place, Math.min(...g.at), Math.max(...g.at));
    if (!w.a || !w.b || (w.join.a && w.join.b) || (!w.join.a && !w.join.b)) continue; // (a way stays open; or joins close both: frame.nut's; or only items placed at the ends do, which go on after the nuts)
    // every join on that way closes it (a head nearer the end as much as the nearest), so the nuts go in before the first
    // made; an item at that end (a foot, a cap) is off until then too
    const way = w.join.a ? 'a' : 'b',
      other = way === 'a' ? 'b' : 'a',
      by = w.join[way],
      ends = w.all[other].filter((c) => c.item),
      caps = w.all[way].filter((c) => c.item);
    const closers = [...new Map(w.all[way].filter((c) => c.join).map((c) => [c.join.index, c])).values()];
    const end = closers.find((c) => c.end)?.end ?? null,
      heads = closers.filter((c) => c.head);
    const from =
      closers.length > 1 || !end
        ? `from end ${way}${heads.length ? `, past ${list(heads.map((c) => `${mm(c.at)}`).reverse())} mm` : ''}`
        : `through its end ${end}`;
    const capped = caps.length ? ` (${list(caps.map((c) => c.item))} off until then)` : '';
    const before =
      closers.length > 1
        ? `before the first made of ${list(closers.map((c) => `the ${c.join.label}`).reverse())}, each of which closes that way`
        : `before the ${by.join.label} closes it`;
    const or = ends.length
      ? ` (or through end ${other} before ${list(ends.map((c) => c.item))} go${ends.length > 1 ? '' : 'es'} on)`
      : '';
    const how = `${from}${capped}, ${before}${or}`;
    out.push({
      fasten: g.rel.index,
      label: g.rel.label,
      item: g.item,
      place: g.place,
      named: g.named,
      part: g.part,
      nut: g.nut,
      count: g.at.length,
      end: by.end,
      way,
      at: by.at,
      join: by.join,
      closers: closers.map((c) => c.join),
      other: ends[0] ?? null,
      how,
      text: `load ${g.at.length} × ${g.nut} into ${g.item}'s ${g.named} slot ${from}${capped}, for ${g.part}, ${before}${or}`,
    });
  }
  return out;
}

/**
 * The slide-in and square nuts that joins shut in: their stretch of slot closed at both ends by joins (frame.nut's
 * failures), each with the two joins and the nut that goes in through the opening, where there is one.
 * @param {object} s a built assembly
 * @returns {{ fasten: number, label: string, item: string, place: string, named: string, nut: string, kind: string, count: number, part: string, at: number[], joins: object[], alternative: object|null }[]}
 */
export function trappedOf(s) {
  const out = [];
  for (const g of nutGroupsOf(s)) {
    if (g.entry !== 'end') continue;
    const w = waysOf(s, g.item, g.place, Math.min(...g.at), Math.max(...g.at));
    if (w.join.a && w.join.b)
      out.push({
        fasten: g.rel.index,
        label: g.rel.label,
        item: g.item,
        place: g.place,
        named: g.named,
        nut: g.nut,
        kind: g.kind,
        count: g.at.length,
        part: g.part,
        at: g.at,
        joins: [w.join.a.join, w.join.b.join],
        alternative: throughNut(s, g),
      });
  }
  return out;
}

/**
 * frame.nut and frame.preload, in the assembly's findings shape. @param {object} s a built assembly @param {Function} f the findings' sink
 */
export function slotNutChecks(s, f) {
  const groups = nutGroupsOf(s);
  if (!groups.length) return;
  const pre = preloadOf(s);
  for (const c of crowdedOf(s, groups)) {
    const { g, at, span } = c.nut,
      where = `${g.item}'s ${g.named} slot`,
      sc = g.screws[c.nut.i],
      len = span[1] - span[0];
    const what = c.head
      ? `the head of the ${c.head.join.label}, which sits in that slot at ${mm(c.head.at)} mm${c.across ? ` (${mm(c.across)} mm across)` : ''}, by ${mm(c.by)} mm`
      : `the nut at ${mm(c.other.at)} mm${c.other.g.rel !== g.rel ? ` (${c.other.g.rel.label})` : ''}, by ${mm(c.by)} mm`;
    f(
      'fail',
      `${g.rel.label}: the nut at ${mm(at)} mm in ${where} (${g.nut}, ${mm(len)} mm long, from ${mm(span[0])} to ${mm(span[1])} mm along it) runs into ${what}: two things cannot take the same stretch of slot. Move ${g.part}'s screw at least ${mm(c.by)} mm along, or ${c.head ? 'the join' : "space the screws a nut's length apart"}`,
      `${g.rel.label}: nut`,
      {
        code: 'frame.nut',
        at: sc.at.map(r3),
        values: { along: at, span: span.map(r3), by: r3(c.by) },
        refs: {
          fasten: g.rel.index,
          item: g.item,
          place: g.place,
          nut: g.nut,
          ...(c.head ? { join: c.head.join.index } : { other: { fasten: c.other.g.rel.index, along: c.other.at } }),
        },
      },
    );
  }
  for (const g of groups) {
    const lo = Math.min(...g.at),
      hi = Math.max(...g.at),
      where = `${g.item}'s ${g.named} slot`,
      first = g.screws[0];
    const refs = { fasten: g.rel.index, item: g.item, place: g.place, nut: g.nut, kind: g.kind, along: g.at };
    if (g.entry !== 'end') {
      f(
        'pass',
        `${g.rel.label}: ${nutsSay(g)} go${g.at.length > 1 ? '' : 'es'} into ${where} through its opening, anywhere along it`,
        null,
        { code: 'frame.nut', at: first.at.map(r3), refs },
      );
      continue;
    }
    const w = waysOf(s, g.item, g.place, lo, hi);
    if (w.join.a && w.join.b) {
      const alt = throughNut(s, g),
        joins = [w.join.a.join.index, w.join.b.join.index];
      f(
        'fail',
        `${g.rel.label}: ${nutsSay(g)} go${g.at.length > 1 ? '' : 'es'} into ${where} at ${g.at.map(mm).join(' and ')} mm, between ${closerSays(g, w.join.a)} and ${closerSays(g, w.join.b)}, which close it at both ends: a ${g.kind} nut goes in only from an open end. ${alt ? `${alt.name} (${an(alt.thread)} ${alt.thread} ${alt.nutKind} nut) goes in through the opening anywhere: give "nut": "${alt.nutKind}"` : `No ${g.thread} nut made for ${g.slot} goes in through its opening: load these before the later of the two joins, or move them to a slot with an open end`}`,
        `${g.rel.label}: nut`,
        {
          code: 'frame.nut',
          at: first.at.map(r3),
          values: { nuts: g.at.length },
          refs: { ...refs, joins, ...(alt ? { alternative: alt.name, kind_needed: alt.nutKind } : {}) },
        },
      );
      continue;
    }
    const open = !w.a ? 'a' : !w.b ? 'b' : null,
      pl = open ? null : pre.find((p) => p.fasten === g.rel.index && p.item === g.item && p.place === g.place);
    f(
      'pass',
      `${g.rel.label}: ${nutsSay(g)} go${g.at.length > 1 ? '' : 'es'} into ${where} ${open ? `from its end ${open}, which nothing closes` : pl ? `before a join closes its way, ${pl.how} (frame.preload)` : `from an end before ${list(['a', 'b'].map((e) => w.all[e].filter((c) => c.item).map((c) => c.item)).flat())} go on`}`,
      null,
      { code: 'frame.nut', at: first.at.map(r3), refs },
    );
  }
  for (const p of pre)
    f('info', `${p.label}: ${p.text}`, null, {
      code: 'frame.preload',
      values: { nuts: p.count },
      refs: {
        fasten: p.fasten,
        item: p.item,
        place: p.place,
        nut: p.nut,
        join: p.join.index,
        joins: p.closers.map((j) => j.index),
        end: p.end,
        way: p.way,
      },
    });
  if (!pre.length)
    f('pass', 'no slot nut has to be in its slot before a join closes it', null, { code: 'frame.preload' });
}

/**
 * The order of assembly with the nuts to load first: each preload at the step that makes the join that closes its slot
 * (the step its later item goes on in), as that step's load. @param {object} s a built assembly @param {object} r orderOf's
 * @returns {object} r, its steps copied with load: string[] where there are nuts to load before them
 */
export function withPreload(s, r) {
  if (!r?.steps?.length) return r;
  const pre = preloadOf(s);
  if (!pre.length) return r;
  const steps = r.steps.map((st) => ({ ...st })),
    stepOf = (id) => steps.findIndex((st) => st.items.includes(id));
  for (const p of pre) {
    const i = Math.min(...p.closers.map((j) => Math.max(0, ...j.items.map(stepOf)))); // (the step that makes the first of the joins on the way)
    (steps[i].load ||= []).push(p.text);
  }
  return { ...r, steps };
}
