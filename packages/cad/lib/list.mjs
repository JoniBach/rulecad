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
import { printerOf } from './workspace.mjs';
import { volume } from './mesh.mjs';
import { wiresFor } from './wires.mjs';
import { companions } from './fittings.mjs';
import { cutListOf, cutListData } from './beams.mjs';
import { cutListText, printedCost } from '@rulecad/frames';
import { projectMaterial, partMaterials, assumedAmong } from './materials.mjs';

// (the project's, where cad's own modules and tests look for it)
export { projectMaterial as materialOf } from './materials.mjs';

const n = (x, d = 1) => Number(x.toFixed(d));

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

/**
 * Every part of the assembly that is not bought, once for each copy, weighed in its own material (lib/materials.mjs: its
 * own where it names one, else the project's). A plastic part is a print, with an estimate of its minutes; a part of a
 * metal is made some other way, so it has a weight and no minutes.
 * @param {object} s a built assembly
 * @returns {{ id: string, object: string | null, volume: number, grams: number, material: string, printed: boolean,
 *   minutes?: number, assumed?: string, with?: string }[]} assumed: the density taken where the material gives none
 */
export function madeParts(s) {
  const of = partMaterials(s);
  const { flow } = flowOf(s.project);
  const by = new Map();
  for (const p of s.parts) {
    if (p.role !== 'part' && p.role != null) continue;
    // (a printed beam's part is drawn solid and printed with walls and infill: its fill is the share of plastic laid)
    const key = p.leaf ?? p.item,
      mm3 = p.triangles.length ? volume(p.triangles) * (p.fill ?? 1) : 0, // (a part drawn empty weighs nothing)
      o = by.get(key) ?? { id: key, object: p.object ?? null, volume: 0, mat: of(key) };
    o.volume += mm3;
    by.set(key, o);
  }
  // and what comes with a placed part, printed beside it (a levelling foot's pad), by its model's grams
  for (const c of companions(s))
    if (c.grams > 0) {
      const mat = of(c.of);
      by.set(c.id, { id: c.id, object: null, volume: (c.grams / mat.density) * 1000, with: c.of, mat });
    }
  return [...by.values()].map(({ mat, ...o }) => ({
    ...o,
    volume: n(o.volume, 0),
    grams: n((o.volume / 1000) * mat.density),
    ...(mat.printed ? { minutes: n(o.volume / flow / 60, 0) } : {}),
    material: mat.name,
    ...(mat.assumed ? { assumed: mat.assumed } : {}),
    printed: mat.printed,
  }));
}
const withoutPrinted = ({ printed: _, ...row }) => row;

// Every printed thing in the assembly, once for each copy: its volume, grams, minutes and plastic
export const printedParts = (s) =>
  madeParts(s)
    .filter((p) => p.printed)
    .map(withoutPrinted);

/**
 * The printed bolts an assembly's fastens place, one row a name: how many, their grams, and the fastens they are of.
 * @param {object} s a built assembly
 * @returns {{ id: string, count: number, grams: number, from: string[] }[]}
 */
export function printedBolts(s) {
  const bolts = new Map();
  for (const p of s.parts)
    if (p.hardware?.printed) {
      const h = p.hardware,
        b = bolts.get(h.name) ?? { id: h.name, count: 0, grams: 0, from: [] };
      b.count++;
      b.grams += h.grams ?? 0;
      if (!b.from.includes(h.from)) b.from.push(h.from);
      bolts.set(h.name, b);
    }
  return [...bolts.values()];
}

// The items printed together in place (the assembly's printInPlace) as the one print they are: one row, their grams and
// the minutes of the whole, in the place of the first of them
function inPlaceRow(s, printed) {
  const ids = Array.isArray(s.a?.printInPlace) ? s.a.printInPlace : [],
    members = printed.filter((p) => ids.includes(p.id));
  if (members.length < 2) return printed;
  const { flow } = flowOf(s.project),
    of = partMaterials(s);
  const volume = members.reduce((t, p) => t + p.volume, 0),
    assumed = assumedAmong(members),
    row = {
      id: members.map((p) => p.id).join(', '),
      object: null,
      volume: n(volume, 0),
      grams: n(members.reduce((t, p) => t + p.volume * of(p.id).density, 0) / 1000),
      minutes: n(volume / flow / 60, 0),
      material: [...new Set(members.map((p) => p.material))].join(' and '),
      ...(assumed.length ? { assumed: assumed.join('; ') } : {}),
      inPlace: members.map((p) => p.id),
    };
  const at = printed.indexOf(members[0]);
  return [...printed.slice(0, at), row, ...printed.slice(at).filter((p) => !members.includes(p))];
}

// What the plastic of the printed parts costs, each plastic by its own set's price a kilogram: the sum where they are
// priced in one currency, and the plastics no price is given for
function plasticCost(grams, materials) {
  const got = [...grams].map(([name, g]) => {
      const { cost } = materials.get(name);
      return { name, cost: g > 0 ? printedCost(g, { name, rules: cost ? { cost } : {} }) : null };
    }),
    priced = got.filter((x) => x.cost),
    units = [...new Set(priced.map((x) => x.cost.unit))];
  return {
    value: units.length === 1 ? priced.reduce((t, x) => t + x.cost.value, 0) : null,
    unit: units.length === 1 ? units[0] : null,
    rule: priced.map((x) => x.cost.rule).join(', '),
    units,
    priced: priced.map((x) => x.name),
    unpriced: got.filter((x) => !x.cost && grams.get(x.name) > 0).map((x) => x.name),
  };
}

/**
 * The whole list. A printed part is under `printed`, in its own plastic; a part of a metal is under `unprinted`, weighed
 * and not timed, priced or counted with the prints.
 * @returns {{ bought: object[], fasteners: object[], wires: object[], printed: object[], unprinted?: object[],
 *   cut: object | null, totals: object }}
 */
export function shoppingList(s) {
  const mat = projectMaterial(s.project),
    made = madeParts(s),
    prints = made.filter((p) => p.printed).map(withoutPrinted),
    unprinted = made.filter((p) => !p.printed).map(withoutPrinted),
    printed = inPlaceRow(s, prints),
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
  // (a printed bolt is no bought screw: it goes with the printed parts, by its name, with its grams and minutes. It
  // names no plastic of its own: it is printed in the project's, as lib/fasten.mjs weighs it)
  const printer = flowOf(s.project),
    { flow } = printer;
  for (const b of printedBolts(s)) {
    const mm3 = (b.grams / mat.density) * 1000;
    printed.push({
      id: b.id,
      object: null,
      volume: n(mm3, 0),
      grams: n(b.grams),
      minutes: n(mm3 / flow / 60, 0),
      material: mat.name,
      ...(mat.assumed ? { assumed: mat.assumed } : {}),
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
  // (and so are a castor plate's bolts that a fasten places, with the nut and the washer that fasten gives them)
  const placedIn = (o, h) =>
    o.fitting.fitting === 'nut-carrier'
      ? s.parts.filter((p) => p.hardware?.kind === h.kind && p.hardware.thread === h.thread && p.moves === o.id).length
      : o.fitting.fitting === 'castor-plate'
        ? s.parts.filter((p) => p.hardware?.kind === h.kind && p.hardware.castorPlate === o.id).length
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
    unprintedGrams = unprinted.reduce((t, p) => t + p.grams, 0),
    boughtGrams = boughtList.reduce((t, b) => t + (b.grams ?? 0) * b.qty, 0),
    unknown = boughtList.filter((b) => b.grams == null).map((b) => b.set);
  const cut = cutListData(cutListOf(s));
  const fixingsGrams = fixings.reduce((t, f) => t + (f.mass ?? 0), 0);
  // what it costs, where prices are given: the bought items' by their sets, the printed parts' plastic by the material's
  // price a kilogram; fixings and bars are not priced, and the list says which lines have no price
  const priced = boughtList.filter((b) => b.cost != null && !b.have),
    currencies = [...new Set(priced.map((b) => b.currency))];
  const of = partMaterials(s),
    materials = new Map([mat, ...s.objects.map((o) => of(o.id))].map((m) => [m.name, m])),
    byPlastic = new Map();
  for (const p of [...prints, ...printed.filter((x) => x.bolt)])
    byPlastic.set(p.material, (byPlastic.get(p.material) ?? 0) + p.grams);
  // (one plastic: the total itself, which counts a print made in one piece as one row, rounded once)
  if (byPlastic.size === 1) byPlastic.set([...byPlastic.keys()][0], printedGrams);
  const plastic = plasticCost(byPlastic, materials),
    anyPlastic = plastic.priced.length > 0;
  const cost =
    priced.length || anyPlastic
      ? {
          bought:
            priced.length && currencies.length === 1
              ? n(
                  priced.reduce((t, b) => t + b.cost * b.qty, 0),
                  2,
                )
              : null,
          currency: currencies.length === 1 ? currencies[0] : plastic.unit,
          ...(currencies.length > 1 ? { currencies } : {}),
          unpriced: [...new Set(boughtList.filter((b) => b.cost == null && !b.have).map((b) => b.set))],
          printed: plastic.value != null ? n(plastic.value, 2) : null,
          ...(anyPlastic ? { printedUnit: plastic.unit, printedRule: plastic.rule, plastics: plastic.priced } : {}),
          ...(plastic.units.length > 1 ? { plasticUnits: plastic.units } : {}),
          ...(plastic.unpriced.length ? { unpricedPlastics: plastic.unpriced } : {}),
        }
      : null;
  const assumed = assumedAmong([...made, ...printed, ...(mat.assumed ? [mat] : [])]);
  return {
    bought: boughtList,
    fasteners: fixings,
    wires: [...wires.values()],
    printed,
    ...(unprinted.length ? { unprinted } : {}),
    cut,
    ...(cost ? { cost } : {}),
    totals: {
      printedGrams: n(printedGrams),
      boughtGrams: n(boughtGrams),
      fixingsGrams: n(fixingsGrams),
      ...(unprinted.length ? { unprintedGrams: n(unprintedGrams) } : {}),
      machineGrams: n(printedGrams + unprintedGrams + boughtGrams + fixingsGrams),
      ...(pack && fixings.some((f) => f.packs) ? { pack } : {}),
      minutes: n(
        printed.reduce((t, p) => t + p.minutes, 0),
        0,
      ),
      material: mat.name,
      // (each plastic's grams; material is the project's, which a part with none of its own prints in)
      materials: Object.fromEntries([...byPlastic].map(([k, g]) => [k, n(g)])),
      ...(mat.assumed ? { densityAssumed: true, density: mat.density } : {}),
      ...(assumed.length ? { assumed } : {}),
      printer: printer.printer,
      flow,
      ...(printer.assumed ? { flowAssumed: true } : {}),
      ...(unknown.length ? { noMassFor: unknown } : {}),
    },
  };
}

/**
 * Whose flow a list's minutes are from, and what was assumed (a printer without a print_flow, a material without a
 * density, whichever part names it).
 * @param {object} t a list's totals @returns {string}
 */
export const flowText = (t) =>
  `${t.flowAssumed ? `the usual flow (${t.printer ? `${t.printer} gives no print_flow` : 'no printer named'}: ${t.flow} mm³/s assumed)` : `${t.printer ?? 'the printer'}'s flow, ${t.flow} mm³/s`}${t.assumed?.length ? `; ${t.assumed.join('; ')} for the grams` : ''}`;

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
  // (each plastic under its own heading, the project's first)
  const plastics = [...new Set(l.printed.map((p) => p.material))].sort(
    (a, b) => (b === l.totals.material ? 1 : 0) - (a === l.totals.material ? 1 : 0),
  );
  for (const plastic of plastics) {
    out.push('', `Printed (${plastic})`);
    for (const p of l.printed.filter((x) => x.material === plastic))
      row([
        `  ${String(p.grams).padStart(7)} g`,
        `about ${p.minutes} min`,
        `${p.id}${p.object && p.object !== p.id ? ` (${p.object})` : ''}${p.inPlace ? ' (printed together in place: one print)' : ''}${p.with ? ` (comes with ${p.with}: printed beside it, screwed into it by hand)` : ''}${p.bolt ? ` (${p.count} printed bolt${p.count > 1 ? 's' : ''}, standing on ${p.count > 1 ? 'their heads' : 'its head'}: ${p.from.join('; ')})` : ''}`,
      ]);
  }
  if (l.unprinted?.length) {
    out.push('', 'Not printed (made some other way: weighed, and no print time or price)');
    for (const p of l.unprinted)
      row([
        `  ${String(p.grams).padStart(7)} g`,
        p.material,
        `${p.id}${p.object && p.object !== p.id ? ` (${p.object})` : ''}`,
      ]);
  }
  out.push(
    '',
    `Total: ${l.totals.printedGrams} g printed, about ${l.totals.minutes} min of printing (an estimate from volume and ${flowText(l.totals)}), ${l.totals.unprintedGrams ? `${l.totals.unprintedGrams} g not printed, ` : ''}${l.totals.fixingsGrams ? `${l.totals.fixingsGrams} g of fixings, ` : ''}${l.totals.machineGrams} g as a machine${l.totals.noMassFor ? ` (no mass given for ${l.totals.noMassFor.join(', ')})` : ''}`,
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
      parts.push(
        `${c.printed} ${c.printedUnit} of ${c.plastics.join(' and ')} printed (the plastic alone${c.unpricedPlastics ? `; no price given for ${c.unpricedPlastics.join(', ')}` : ''})`,
      );
    else if (c.plasticUnits) parts.push(`plastics priced in ${c.plasticUnits.join(' and ')}, not added together`);
    out.push(
      `Cost: ${parts.join(', ')}; fixings and bars are not priced. Prices are each set's, on the date it was checked`,
    );
  }
  return out.join('\n');
}
