// What a machine takes to build, in numbers: the bought items by rule set with quantities, every screw, nut, washer and
// insert (fasten.count: from the fasten relations, a motor's mounting screws, and fits that name a fastener or pins), each by
// thread, length and head with its mass and the packs it is bought in, wires by gauge, the printed parts with their
// grams and an estimate of the minutes, and the beams' cut list (each mark, the bars to buy and the cuts on each:
// @rulecad/frames' cutList).
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { placeItems, jointValues } from '@rulecad/model-link';
import { screwModel, pinModel, magnetModel } from '@rulecad/fixings';
import { peekRuleSet as loadRuleSet } from './rules.mjs';
import { motorScrews } from './motors.mjs';
import { paths, printerOf } from './workspace.mjs';
import { readJson } from './host.mjs';
import path from '#path';
import { volume } from './mesh.mjs';
import { wiresFor } from './wires.mjs';
import { companions } from './fittings.mjs';
import { cutListOf, cutListData } from './beams.mjs';
import { cutListText, printedCost } from '@rulecad/frames';

const n = (x, d = 1) => Number(x.toFixed(d));

export function materialOf(project) {
  let name = 'pla';
  try {
    name = String(readJson(path.join(paths.project(project), 'project.json')).material || 'pla')
      .toLowerCase()
      .split(/\s/)[0];
  } catch {
    // (no project.json to read: PLA)
  }
  try {
    const set = loadRuleSet(name);
    return { name, density: set.rules.density.value, ...(set.rules.cost ? { cost: set.rules.cost } : {}) };
  } catch {
    return { name, density: 1.25, assumed: true };
  }
}

// How fast the project's printer lays plastic, for the minutes: its rule set's print_flow (mm³/s), the printer named by
// project.json or cad.config.json (workspace.mjs printerOf), as cad check reads it. Where that rule set gives none (or
// cannot be read), 12 mm³/s, a usual print flow, marked assumed so the list says so.
export function flowOf(project) {
  let printer = null;
  try {
    printer = printerOf(project);
    const f = loadRuleSet(printer).rules.print_flow?.value;
    if (typeof f === 'number' && f > 0) return { printer, flow: f };
  } catch {
    // (no printer named, or its rule set unreadable: the usual flow, said to be assumed)
  }
  return { printer, flow: 12, assumed: true };
}

// Every printed thing in the assembly, once for each copy: its volume, grams and minutes
export function printedParts(s) {
  const mat = materialOf(s.project);
  const { flow } = flowOf(s.project);
  const by = new Map();
  for (const p of s.parts) {
    if (p.role !== 'part' && p.role != null) continue;
    // (a printed beam's part is drawn solid and printed with walls and infill: its fill is the share of plastic laid)
    const key = p.leaf ?? p.item,
      mm3 = p.triangles.length ? volume(p.triangles) * (p.fill ?? 1) : 0, // (a part drawn empty weighs nothing)
      o = by.get(key) ?? { id: key, object: p.object ?? null, volume: 0 };
    o.volume += mm3;
    by.set(key, o);
  }
  // and what comes with a placed part, printed beside it (a levelling foot's pad), by its model's grams
  for (const c of companions(s))
    if (c.grams > 0) by.set(c.id, { id: c.id, object: null, volume: (c.grams / mat.density) * 1000, with: c.of });
  return [...by.values()].map((o) => ({
    ...o,
    volume: n(o.volume, 0),
    grams: n((o.volume / 1000) * mat.density),
    minutes: n(o.volume / flow / 60, 0),
  }));
}

// The items printed together in place (the assembly's printInPlace) as the one print they are: one row, their grams and
// the minutes of the whole, in the place of the first of them
function inPlaceRow(s, printed) {
  const ids = Array.isArray(s.a?.printInPlace) ? s.a.printInPlace : [],
    members = printed.filter((p) => ids.includes(p.id));
  if (members.length < 2) return printed;
  const mat = materialOf(s.project);
  const { flow } = flowOf(s.project);
  const volume = members.reduce((t, p) => t + p.volume, 0),
    row = {
      id: members.map((p) => p.id).join(', '),
      object: null,
      volume: n(volume, 0),
      grams: n((volume / 1000) * mat.density),
      minutes: n(volume / flow / 60, 0),
      inPlace: members.map((p) => p.id),
    };
  const at = printed.indexOf(members[0]);
  return [...printed.slice(0, at), row, ...printed.slice(at).filter((p) => !members.includes(p))];
}

/** The whole list. @returns {{ bought: object[], fasteners: object[], wires: object[], printed: object[], cut: object | null, totals: object }} */
export function shoppingList(s) {
  const mat = materialOf(s.project),
    printed = inPlaceRow(s, printedParts(s)),
    bought = new Map(),
    fasteners = new Map();
  for (const o of s.objects)
    if (o.bought && !o.unplaced) {
      // (a beam by its profile and length: one line for each length cut, lib/beams.mjs)
      // (a panel by its sheet and size: lib/panels.mjs)
      const len = o.bought.length != null ? Number(o.bought.length.toFixed(2)) : null,
        size = o.bought.size ?? null,
        inHand = o.have === true, // ("have": in hand, not to buy; set on each copy and on a component's parts by lib/assembly.mjs)
        key = `${o.bought.set}|${o.bought.variant ?? ''}|${len ?? ''}|${size ?? ''}|${inHand}`;
      const line = bought.get(key) ?? {
        set: o.bought.set,
        variant: o.bought.variant,
        part: o.bought.part,
        ...(len != null ? { length: len } : {}),
        ...(size ? { size } : {}),
        ...(inHand ? { have: true } : {}),
        qty: 0,
        grams: o.bought.mass != null ? o.bought.mass * 1000 : null,
        ...(o.bought.cost ? { cost: o.bought.cost.value, currency: o.bought.cost.unit } : {}),
        items: [],
      };
      line.qty++;
      line.items.push(o.id);
      bought.set(key, line);
    }
  // fasten.count: the hardware a fasten placed (a component's too), one part a piece; a motor's mounting screws; and a fit
  // that names its fastener by hand. Summed by name, which is the thread, length and head, or the nut's kind
  const add = (name, n, from, more = {}) => {
    const line = fasteners.get(name) ?? { fastener: name, qty: 0, from: [], ...more };
    line.qty += n;
    if (!line.from.includes(from)) line.from.push(from);
    fasteners.set(name, line);
  };
  // (a printed bolt is no bought screw: it goes with the printed parts, by its name, with its grams and minutes)
  const bolts = new Map();
  for (const p of s.parts)
    if (p.hardware?.printed) {
      const h = p.hardware,
        b = bolts.get(h.name) ?? { id: h.name, object: null, count: 0, grams: 0, bolt: true, from: [] };
      b.count++;
      b.grams += h.grams ?? 0;
      if (!b.from.includes(h.from)) b.from.push(h.from);
      bolts.set(h.name, b);
    }
  const printer = flowOf(s.project),
    { flow } = printer;
  for (const b of bolts.values()) {
    const mm3 = (b.grams / mat.density) * 1000;
    printed.push({
      id: b.id,
      object: null,
      volume: n(mm3, 0),
      grams: n(b.grams),
      minutes: n(mm3 / flow / 60, 0),
      count: b.count,
      bolt: true,
      from: b.from,
    });
  }
  for (const p of s.parts)
    if (p.hardware && !p.hardware.printed) {
      const h = p.hardware;
      add(h.name, 1, h.from ?? h.name, {
        kind: h.kind,
        thread: h.thread ?? null,
        length: h.length ?? null,
        head: h.head ?? null,
        grams: h.grams ?? null,
      });
    }
  for (const m of motorScrews(s, { placeItems, jointValues })) {
    let grams = null;
    try {
      grams = screwModel(m.thread, { length: m.length, head: m.head, anyLength: true }).mass;
    } catch {
      // (not a screw the fixings can weigh: listed with no weight)
    }
    add(m.name, m.count, `${m.item} on ${m.other} (its mount, a fit that fastens)`, {
      kind: 'screw',
      thread: m.thread,
      length: m.length,
      head: m.head,
      grams,
    });
  }
  // what a printed fitting takes besides its screws: a hinge's pin and its nut, a catch's magnet and strike (lib/fittings.mjs)
  // (a nut carrier's nuts that a fasten placed in it are listed with that fasten, not again)
  // (and a castor plate's bolts, with their nuts and washers, that a fasten puts at its c1 .. c4)
  const screwedAt = new Set((s.a.fasten || []).flatMap((x) => x.at ?? [])),
    boltsAt = (o) => ['c1', 'c2', 'c3', 'c4'].filter((c) => screwedAt.has(`${o.id}.${c}`)).length;
  const placedIn = (o, h) =>
    o.fitting.fitting === 'nut-carrier'
      ? s.parts.filter((p) => p.hardware?.kind === h.kind && p.hardware.thread === h.thread && p.moves === o.id).length
      : o.fitting.fitting === 'castor-plate'
        ? boltsAt(o)
        : 0;
  for (const o of s.objects)
    if (o.fitting?.hardware && !o.unplaced)
      for (const h of o.fitting.hardware) {
        const n = (h.count ?? 1) - placedIn(o, h);
        if (n > 0)
          add(h.name, n, `${o.id} (${h.why ?? 'its fitting'})`, {
            kind: h.kind,
            thread: h.thread ?? null,
            length: h.length ?? null,
            head: h.head ?? null,
            grams: null,
          });
      }
  // (pins and magnets a fit names by the schema's form: by name, with their mass and whether they are bought, cut from filament or printed)
  for (const x of s.fits)
    if (x.fastener && x.fasten == null) {
      let more = {};
      if (x.pin)
        try {
          const m = pinModel(x.fastener, { material: mat.name });
          more = { kind: 'pin', made: m.made, thread: null, length: m.length, grams: m.grams };
        } catch {
          // (not a pin the fixings know: listed as it is named)
        }
      if (x.magnet)
        try {
          more = { kind: 'magnet', made: 'bought', thread: null, length: null, grams: magnetModel(x.fastener).grams };
        } catch {
          // (not a magnet the fixings know: listed as it is named)
        }
      add(x.fastener, x.count != null ? x.num(x.count) : 1, x.note || `${x.a} / ${x.b}`, more);
    }
  // Rounded up to whole packs (packs.pack), the spares said
  let pack = null;
  try {
    const r = loadRuleSet('packs').rules.pack;
    pack = { size: r.value, rule: 'packs.pack', kind: r.kind };
  } catch {
    // (no packs rule set: fixings are listed one by one)
  }
  const fixings = [...fasteners.values()]
    .map((l) => ({
      ...l,
      ...(l.grams != null ? { grams: n(l.grams, 3), mass: n(l.grams * l.qty, 2) } : {}),
      ...(l.kind && pack && (l.kind !== 'pin' || l.made === 'bought')
        ? {
            packs: Math.ceil(l.qty / pack.size),
            buy: Math.ceil(l.qty / pack.size) * pack.size,
            spare: Math.ceil(l.qty / pack.size) * pack.size - l.qty,
          }
        : {}),
    }))
    .sort(
      (a, b) =>
        (a.kind ? 0 : 1) - (b.kind ? 0 : 1) ||
        ['screw', 'nut', 'washer', 'insert', 'pin', 'magnet'].indexOf(a.kind) -
          ['screw', 'nut', 'washer', 'insert', 'pin', 'magnet'].indexOf(b.kind) ||
        String(a.thread).localeCompare(String(b.thread)) ||
        (a.length ?? 0) - (b.length ?? 0) ||
        a.fastener.localeCompare(b.fastener),
    );
  const rows = s.wires?.length ? wiresFor(s) : [],
    wires = new Map();
  for (const w of rows) {
    const key = w.gauge ?? 'gauge not given',
      l = wires.get(key) ?? { gauge: w.gauge, conductors: 0, length: 0, runs: [] };
    l.length += w.length * w.conductors;
    l.conductors += w.conductors;
    l.runs.push(w.id);
    wires.set(key, l);
  }
  const boughtList = [...bought.values()]
    .map((b) => ({ ...b, grams: b.grams != null ? n(b.grams) : null }))
    .sort((a, b) => a.part.localeCompare(b.part) || a.set.localeCompare(b.set) || (b.length ?? 0) - (a.length ?? 0));
  const printedGrams = printed.reduce((t, p) => t + p.grams, 0),
    boughtGrams = boughtList.reduce((t, b) => t + (b.grams ?? 0) * b.qty, 0),
    unknown = boughtList.filter((b) => b.grams == null).map((b) => b.set);
  const cut = cutListData(cutListOf(s));
  const fixingsGrams = fixings.reduce((t, f) => t + (f.mass ?? 0), 0);
  // what it costs, where prices are given: the bought items' by their sets, the printed parts' plastic by the material's
  // price a kilogram; fixings and bars are not priced, and the list says which lines have no price
  const priced = boughtList.filter((b) => b.cost != null && !b.have),
    currencies = [...new Set(priced.map((b) => b.currency))];
  const plastic =
    printedGrams > 0 ? printedCost(printedGrams, { name: mat.name, rules: mat.cost ? { cost: mat.cost } : {} }) : null;
  const cost =
    priced.length || plastic
      ? {
          bought:
            priced.length && currencies.length === 1
              ? n(
                  priced.reduce((t, b) => t + b.cost * b.qty, 0),
                  2,
                )
              : null,
          currency: currencies.length === 1 ? currencies[0] : (plastic?.unit ?? null),
          ...(currencies.length > 1 ? { currencies } : {}),
          unpriced: [...new Set(boughtList.filter((b) => b.cost == null && !b.have).map((b) => b.set))],
          printed: plastic ? n(plastic.value, 2) : null,
          ...(plastic ? { printedUnit: plastic.unit, printedRule: plastic.rule } : {}),
        }
      : null;
  return {
    bought: boughtList,
    fasteners: fixings,
    wires: [...wires.values()],
    printed,
    cut,
    ...(cost ? { cost } : {}),
    totals: {
      printedGrams: n(printedGrams),
      boughtGrams: n(boughtGrams),
      fixingsGrams: n(fixingsGrams),
      machineGrams: n(printedGrams + boughtGrams + fixingsGrams),
      ...(pack && fixings.some((f) => f.packs) ? { pack } : {}),
      minutes: n(
        printed.reduce((t, p) => t + p.minutes, 0),
        0,
      ),
      material: mat.name,
      ...(mat.assumed ? { densityAssumed: true, density: mat.density } : {}),
      printer: printer.printer,
      flow,
      ...(printer.assumed ? { flowAssumed: true } : {}),
      ...(unknown.length ? { noMassFor: unknown } : {}),
    },
  };
}

/** Whose flow a list's minutes are from, and what was assumed (a printer without a print_flow, a material without a density). @param {object} t a list's totals @returns {string} */
export const flowText = (t) =>
  `${t.flowAssumed ? `the usual flow (${t.printer ? `${t.printer} gives no print_flow` : 'no printer named'}: ${t.flow} mm³/s assumed)` : `${t.printer ?? 'the printer'}'s flow, ${t.flow} mm³/s`}${t.densityAssumed ? `; no density known for ${t.material}: ${t.density} g/cm³ assumed for the grams` : ''}`;

export function listText(ref, l) {
  const out = [`${ref}: what it takes to build`];
  const row = (a) => out.push(a.join('  '));
  // (with parts in hand, those to buy come first, then what is in hand: neither is left off the list)
  const boughtRow = (b) =>
    row([
      `  ${String(b.qty).padStart(3)} ×`,
      `${b.set}${b.variant ? ` (${b.variant})` : ''}${b.length != null ? ` x ${b.length} mm` : ''}${b.size ? ` cut ${b.size[0]} x ${b.size[1]} mm` : ''}`,
      `a ${b.part}`,
      b.grams != null ? `${b.grams} g each` : 'mass not given',
      ...(b.cost != null ? [`${b.cost} ${b.currency} each`] : []),
      b.items.join(', '),
    ]);
  const toBuy = l.bought.filter((b) => !b.have),
    inHand = l.bought.filter((b) => b.have);
  if (l.bought.length && !inHand.length) {
    out.push('', 'Bought');
    toBuy.forEach(boughtRow);
  } else if (l.bought.length) {
    out.push('', toBuy.length ? 'Bought, to buy' : 'Bought: nothing to buy, all in hand');
    toBuy.forEach(boughtRow);
    out.push('', 'Bought, in hand (marked "have" in the assembly)');
    inHand.forEach(boughtRow);
  }
  if (l.cut) {
    out.push(
      '',
      `Cut list (kerf ${l.cut.rules.kerf.value} mm, trim ${l.cut.rules.trim.value} mm; a sheet for each mark: cad beams ${ref})`,
      ...cutListText(l.cut),
    );
  }
  if (l.fasteners.length) {
    out.push('', 'Fasteners');
    for (const f of l.fasteners)
      row([
        `  ${String(f.qty).padStart(3)} ×`,
        f.fastener,
        ...(f.mass != null ? [`${f.grams} g each, ${f.mass} g`] : []),
        ...(f.packs ? [`${f.packs} pack${f.packs > 1 ? 's' : ''} of ${l.totals.pack.size}, ${f.spare} spare`] : []),
        f.from.join('; '),
      ]);
    if (l.totals.pack)
      out.push(
        `  (packs of ${l.totals.pack.size}: ${l.totals.pack.rule}, ${/^[aeiou]/.test(l.totals.pack.kind) ? 'an' : 'a'} ${l.totals.pack.kind}; masses are estimates from each piece's outline)`,
      );
  }
  if (l.wires.length) {
    out.push('', 'Wire');
    for (const w of l.wires) row([`  ${w.length} mm of`, w.gauge ?? 'gauge not given', `in ${w.runs.join(', ')}`]);
  }
  if (l.printed.length) {
    out.push('', `Printed (${l.totals.material})`);
    for (const p of l.printed)
      row([
        `  ${String(p.grams).padStart(7)} g`,
        `about ${p.minutes} min`,
        `${p.id}${p.object && p.object !== p.id ? ` (${p.object})` : ''}${p.inPlace ? ' (printed together in place: one print)' : ''}${p.with ? ` (comes with ${p.with}: printed beside it, screwed into it by hand)` : ''}${p.bolt ? ` (${p.count} printed bolt${p.count > 1 ? 's' : ''}, standing on ${p.count > 1 ? 'their heads' : 'its head'}: ${p.from.join('; ')})` : ''}`,
      ]);
  }
  out.push(
    '',
    `Total: ${l.totals.printedGrams} g printed, about ${l.totals.minutes} min of printing (an estimate from volume and ${flowText(l.totals)}), ${l.totals.fixingsGrams ? `${l.totals.fixingsGrams} g of fixings, ` : ''}${l.totals.machineGrams} g as a machine${l.totals.noMassFor ? ` (no mass given for ${l.totals.noMassFor.join(', ')})` : ''}`,
  );
  if (l.cost) {
    const c = l.cost,
      parts = [];
    if (c.bought != null)
      parts.push(
        `${c.bought} ${c.currency} bought${c.unpriced.length ? ` (no price given for ${c.unpriced.join(', ')})` : ''}`,
      );
    else if (c.currencies) parts.push(`bought items priced in ${c.currencies.join(' and ')}, not added together`);
    if (c.printed != null)
      parts.push(`${c.printed} ${c.printedUnit} of ${l.totals.material} printed (the plastic alone)`);
    out.push(
      `Cost: ${parts.join(', ')}; fixings and bars are not priced. Prices are each set's, on the date it was checked`,
    );
  }
  return out.join('\n');
}
