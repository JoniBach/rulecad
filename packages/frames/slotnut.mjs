// Slot nuts: the bought nuts a slot takes (each a rule set in @rulecad/rules: slide-in, drop-in, roll-in, hammer,
// square, T-bolt), held to the slot they go in, weighed and drawn; the nut for a profile's face and a thread; and a
// printed carrier that holds a hex nut or a heat-set insert and slides in the slot, drawn from the slot's own rules with
// the printer's fit.
//
// A slot's frame here: x along the slot, y across it, z out of the face, the face at z = 0 and the slot's middle on
// y = 0. A bought nut is drawn pulled up against the lips, as it sits once its screw is tight. A carrier is drawn
// clear of the slot all round by the printer's fit; laid on the bed it prints floor down. Units: mm, grams, newtons.
import jscad from '@jscad/modeling';
import { nutTrapModel, nutTrap, holeModel, hole, DEFAULTS as FIX } from '@rulecad/fixings';
import x1c from '@rulecad/rules/x1c.mjs';
import pla from '@rulecad/rules/pla.mjs';
import petg from '@rulecad/rules/petg.mjs';
import { SETS, FIELDS, every, threadSetName } from './catalogue.mjs';
import { anticlockwise } from '@rulecad/fea/geom';
import { profileModel, slotModel, slotPath, slotNuts } from './profile.mjs';
import {
  isNum,
  shown,
  mm2 as mm,
  r3,
  finding,
  printerSet as printerOf,
  materialOf as sharedMaterialOf,
} from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';
/**
 * @typedef {import('./profile.mjs').FrameModel} FrameModel a part's model: its kind, name, figures and findings
 */
/**
 * @typedef {import('./profile.mjs').Solid} Solid a JSCAD solid (geom3)
 */
/**
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */

const { cuboid, cylinder, polygon } = jscad.primitives,
  { extrudeLinear } = jscad.extrusions,
  { subtract, union, intersect } = jscad.booleans;
const { translate, transform, rotateX, rotateZ } = jscad.transforms,
  { measureVolume } = jscad.measurements;
const KINDS = FIELDS.nut_kind.choice,
  TURNED = ['drop-in', 'hammer', 't-bolt'];
/** The kinds of slot nut, as a fasten's "nut" names them (slide-in, drop-in, roll-in, hammer, square, t-bolt). */
export const NUT_KINDS = [...KINDS];
const COS30 = Math.cos(Math.PI / 6);

/**
 * The rules this module adds, each with what it comes from.
 * @type {Record<string, { value: number, unit: string, rule: string, kind: string, source: string }>}
 */
export const CARRIER_DEFAULTS = {
  floor: {
    value: 3,
    unit: 'layers',
    rule: "A carrier keeps this many whole layers under its nut, so its first layer is one solid piece and the nut's slot does not open on to the bed",
    kind: 'default',
    source: "The kit's standard for printed parts: a simple solid first layer",
    checked: '2026-11-15',
  },
  wall: {
    value: 1,
    unit: 'lines',
    rule: "The least plastic left beside a nut's corners, across the slot, where the carrier narrows toward the slot's floor",
    kind: 'estimate',
    source:
      "A working margin of this module: the nut is closed in by the slot's walls once in, so one line only keeps it off them",
    checked: '2026-11-15',
  },
  roof: {
    value: 2,
    unit: 'lines',
    rule: "The least plastic over a nut's slot, up to the carrier's top: what the nut pulls against",
    kind: 'estimate',
    source: 'A working margin of this module, to be checked by test (Frames 2.13)',
    checked: '2026-11-15',
  },
  end: {
    value: 2,
    unit: 'mm',
    rule: 'Plastic at each end of a carrier beyond its nut, along the slot',
    kind: 'estimate',
    source: 'A working margin of this module',
    checked: '2026-11-15',
  },
  margin: {
    value: 2,
    unit: '× load',
    rule: 'A printed carrier is sized to hold about twice the load it is given',
    kind: 'default',
    source: "The kit's standard for printed parts: sized from the load with about twice the margin",
    checked: '2026-11-15',
  },
};

// ---------- a bought nut ----------
const find = (given) => (name) => given?.sets?.[name] ?? given?.load?.(name) ?? SETS[name];
const nutSets = (given) => {
  const own = Object.values(given?.sets ?? {}).filter((s) => s?.part === 'slot_nut');
  return [
    ...own,
    // (every slot nut of the kit's is read: refused until they are all loaded, await frames.load(['slot_nut']))
    ...every('slot_nut', 'nutFor').filter((s) => !own.some((o) => o.name === s.name)),
  ];
};
const squash = (t) => String(t).toUpperCase().replace(/\s+/g, '');
const threadSet = (t, given) => {
  const k = String(t)
    .toLowerCase()
    .replace(/\./g, '_')
    .replace(/[^a-z0-9_]/g, '');
  const s = find(given)(k);
  if (s?.part === 'thread') return s;
  // (found by the thread the index says each set is for, then read: refused where that set is not loaded yet)
  const n = threadSetName((x) => squash(x) === squash(t));
  return n ? SETS[n] : null;
};

/**
 * @typedef {{ value: any, unit?: string, kind: string, source: string, rule?: string, checked?: string }} Figure
 * @typedef {{ kind: 'slot-nut', name: string, title: string, slot: string, thread: string, major: number | null, nutKind: string, entry: string,
 *   length: number, width: number, height: number, tongueWidth: number | null, tongueHeight: number, boltLength: number | null,
 *   hold: Figure | null, holdAlong: Figure | null, torque: Figure | null, material: string, density: Figure, volume: number, mass: number,
 *   figures: Record<string, Figure>, bought: true, printed: false, findings: object[] }} SlotNut
 *   volume (mm³) and mass (g) are worked out from the block (body, tongue, less the thread's hole; a T-bolt's shank added);
 *   the solid slotNut draws is that block cut back to its slot's flanks, up to 12 % less, so the mass errs heavy
 */

/**
 * A bought slot nut by name, from its rule set, or from one of your own in the same names.
 * @param {string | { name?: string, part?: string, rules: object }} which 'slot-nut-6-misumi-m5-slide-in', or a rule set with "part": "slot_nut"
 * @param {Record<string, any>} [change] a different or measured figure, by its rule's name
 * @param {{ sets?: object, load?: Function }} [given] rule sets of your own by name (a slot, a thread)
 * @returns {SlotNut}
 */
export function slotNutModel(which, change = {}, given = {}) {
  const what = 'slotNutModel',
    set = typeof which === 'string' ? find(given)(which) : which;
  if (typeof which === 'string' && !set)
    refuse(
      'frames.name',
      `${what}: no slot nut "${which}". There are ${slotNuts().length}, named slot-nut-<opening>[-<maker>]-<thread>-<kind> (${slotNuts().slice(0, 3).join(', ')}, ...); nutFor(profile, face, thread) finds the one for a slot`,
      { field: 'name' },
    );
  if (!set || typeof set !== 'object' || !set.rules)
    refuse('frames.input', `${what}: give a slot nut's name or a rule set, not ${shown(which)}`, {
      field: 'name',
      got: which,
    });
  if (set.part && set.part !== 'slot_nut')
    refuse('frames.kind', `${what}: ${set.name} is a ${set.part}, not a slot nut`, { field: 'input' });
  if (change == null || typeof change !== 'object' || Array.isArray(change))
    refuse('frames.input', `${what}: change is figures by their rules' names ({ height: 3.4 }), not ${shown(change)}`, {
      field: 'change',
      got: change,
    });
  const name = set.name ?? 'slot nut',
    figures = Object.fromEntries(Object.entries(set.rules).map(([k, r]) => [k, { ...r }]));
  for (const [k, c] of Object.entries(change)) {
    if (!figures[k] && !FIELDS[k])
      refuse(
        'frames.rule',
        `${what}: ${name} has no figure "${k}": a slot nut's are ${Object.keys(set.rules).join(', ')}`,
        { field: 'rules' },
      );
    figures[k] = { ...(figures[k] ?? {}), value: c, kind: 'given', source: `given to ${what}` };
  }
  const v = (k) => figures[k]?.value;
  for (const k of ['slot', 'thread', 'nut_kind', 'nut_entry'])
    if (typeof v(k) !== 'string' || !v(k))
      refuse('frames.input', `${what}: ${name}: ${k} is a word (got ${shown(v(k))})`, { field: k });
  const pos = (k) => {
    const x = v(k);
    if (!(isNum(x) && x > 0))
      refuse('frames.input', `${what}: ${name}: ${k} is a number above 0, in mm (got ${shown(x)})`, {
        field: k,
        got: x,
      });
    return x;
  };
  const opt = (k) => {
    const x = v(k);
    if (x == null) return null;
    if (!(isNum(x) && x >= 0))
      refuse('frames.input', `${what}: ${name}: ${k} is a number of 0 or more (got ${shown(x)})`, { field: k, got: x });
    return x;
  };
  const nutKind = v('nut_kind');
  if (!KINDS.includes(nutKind))
    refuse('frames.input', `${what}: ${name}: nut_kind is ${KINDS.join(', ')} (got ${shown(nutKind)})`, {
      field: 'nut_kind',
      got: nutKind,
    });
  const length = pos('length'),
    width = pos('width'),
    height = pos('height'),
    tongueWidth = opt('tongue_width'),
    tongueHeight = opt('tongue_height') ?? 0,
    boltLength = opt('bolt_length');
  if (nutKind === 't-bolt' && !boltLength)
    refuse('frames.rule', `${what}: ${name}: a T-bolt needs its bolt_length (20 for an M6x20)`, { field: 'sizes' });
  const ts = threadSet(v('thread'), given),
    major = ts?.rules.major_diameter?.value ?? null,
    material = String(v('material') ?? 'steel');
  const density = /stainless|a2|a4|sus3/i.test(material) ? FIX.stainless_density : FIX.steel_density;
  // the block as drawn: body, tongue (as wide as the nut's tongue, or 0.2 under the slot's opening where the sheet gives none), less the thread's hole
  const slot = find(given)(v('slot')),
    opening = slot?.part === 'slot' ? slot.rules.opening?.value : null,
    tw = tongueWidth ?? (tongueHeight && opening ? r3(opening - 0.2) : 0);
  const bore = nutKind === 't-bolt' || !major ? 0 : (Math.PI * major * major) / 4;
  const volume = r3(
    width * length * height +
      tw * length * tongueHeight -
      bore * (height + tongueHeight) +
      (nutKind === 't-bolt' && major
        ? (Math.PI * major * major * Math.max(0, boltLength - (tw ? tongueHeight : 0))) / 4
        : 0),
  );
  const mass = r3((volume * density.value) / 1000),
    hold = figures.hold ?? null,
    along = figures.hold_along ?? null,
    out = [];
  out.push(
    finding(
      'info',
      `${name} weighs ${mm(mass)} g: its drawn block, ${mm(volume)} mm³, at ${density.value} g/cm³ (${material})`,
      'slot_nut.mass',
      { values: { mass, volume, density: density.value } },
    ),
  );
  const trust = (f) =>
    f.kind === 'spec'
      ? "the maker's figure"
      : f.kind === 'measured'
        ? `measured${f.checked ? ` on ${f.checked}` : ''} (${f.source})`
        : `an estimate (${f.rule})`;
  if (hold)
    out.push(
      finding('info', `it holds ${hold.value} N straight out of the slot: ${trust(hold)}`, 'slot_nut.hold', {
        values: { hold: hold.value },
        refs: { kind: hold.kind },
      }),
    );
  // along the slot: the pull at which it slips, tightened; only a test gives it (the joint rig's luggage scale)
  if (along)
    out.push(
      finding(
        'info',
        `tightened, it slips along the slot at ${along.value} N: ${trust(along)}`,
        'slot_nut.hold_along',
        { values: { hold_along: along.value }, refs: { kind: along.kind } },
      ),
    );
  const title = `${v('thread')} ${nutKind}${nutKind === 't-bolt' ? ` x ${boltLength}` : ' nut'} for ${v('slot')}`;
  return {
    kind: 'slot-nut',
    name,
    title,
    slot: v('slot'),
    thread: v('thread'),
    major,
    nutKind,
    entry: v('nut_entry'),
    length,
    width,
    height,
    tongueWidth: tw || null,
    tongueHeight,
    boltLength,
    hold,
    holdAlong: along,
    torque: figures.tightening_torque ?? null,
    material,
    density,
    volume,
    mass,
    figures,
    bought: true,
    printed: false,
    findings: out,
  };
}

/**
 * How a bought nut sits in a slot, as findings: does it go in, does it hold, does its tongue stand proud. fail where
 * it cannot be fitted at all. Where a slot's lips slope underneath (lip_angle), the nut seats lower, on its top corners, and
 * the room under the lips is measured from there.
 * @param {SlotNut | string} nut @param {import('./profile.mjs').Slot | string} slot @param {{ sets?: object, load?: Function }} [given]
 * @returns {Finding[]} findings, code slot_nut.fit or slot_nut.entry
 */
export function nutFit(nut, slot, given = {}) {
  const n = typeof nut === 'string' || !nut?.kind ? slotNutModel(nut, {}, given) : nut,
    s = typeof slot === 'string' ? slotModel(slot, {}, given) : slot;
  if (n?.kind !== 'slot-nut')
    refuse('frames.kind', `nutFit: give a slot nut (slotNutModel), not ${shown(nut)}`, { field: 'nut', got: nut });
  if (s?.kind !== 'slot')
    refuse('frames.kind', `nutFit: give a slot (slotModel), not ${shown(slot)}`, { field: 'slot', got: slot });
  // where its top seats: under the lips at the opening, lower where their undersides slope (lip_angle) and the nut is wider than the opening
  const seat = r3(
    s.lip + Math.max(0, (Math.min(n.width, s.cavityWidth) - s.opening) / 2) * Math.tan((s.lipAngle * Math.PI) / 180),
  );
  const out = [],
    room = r3(s.cavityDepth - seat),
    turned = TURNED.includes(n.nutKind);
  if (turned ? n.width > s.cavityWidth + 1e-9 : !(n.width < s.cavityWidth))
    out.push(
      finding(
        'fail',
        `it is ${n.width} mm across, and ${s.name} is ${s.cavityWidth} mm wide under its lips: it does not go in`,
        'slot_nut.fit',
        { rule: 'width', values: { width: n.width, cavity_width: s.cavityWidth } },
      ),
    );
  if (!(n.width > s.opening))
    out.push(
      finding(
        'fail',
        `it is ${n.width} mm across and ${n.length} long, and ${s.name} opens ${s.opening} mm: it pulls straight out`,
        'slot_nut.fit',
        { rule: 'width', values: { width: n.width, opening: s.opening } },
      ),
    );
  if (!(n.height <= room + 1e-9))
    out.push(
      finding(
        'fail',
        `it is ${n.height} mm tall, and ${s.name} has ${room} mm under its lips: it does not go in`,
        'slot_nut.fit',
        { rule: 'height', values: { height: n.height, room } },
      ),
    );
  if (seat > s.lip + 0.05)
    out.push(
      finding(
        'info',
        `${s.name}'s lips slope underneath at ${s.lipAngle}°, so it seats ${mm(seat)} mm under the face, its top corners bearing on them rather than its whole top: the lips push apart as it is pulled`,
        'slot_nut.seat',
        { rule: 'lip_angle', values: { seat, lip: s.lip, lip_angle: s.lipAngle } },
      ),
    );
  if (n.tongueWidth && n.tongueWidth > s.opening + 1e-9)
    out.push(
      finding(
        'fail',
        `its tongue is ${n.tongueWidth} mm wide, and ${s.name} opens ${s.opening} mm: the tongue does not go up into it`,
        'slot_nut.fit',
        { rule: 'tongue_width', values: { tongue_width: n.tongueWidth, opening: s.opening } },
      ),
    );
  else if (n.tongueWidth && n.tongueWidth > s.opening - 1e-9)
    out.push(
      finding(
        'warn',
        `its tongue is ${n.tongueWidth} mm wide, as wide as ${s.name}'s opening: the figures leave it no play, so one of them is rounded (measure it)`,
        'slot_nut.fit',
        { rule: 'tongue_width', values: { tongue_width: n.tongueWidth, opening: s.opening } },
      ),
    );
  if (n.tongueHeight > s.lip + 1e-9)
    out.push(
      finding(
        'warn',
        `its tongue stands ${mm(n.tongueHeight - s.lip)} mm proud of the face (${n.tongueHeight} mm against ${s.name}'s ${s.lip} mm lip): what it clamps must clear it`,
        'slot_nut.fit',
        { rule: 'tongue_height', values: { tongue_height: n.tongueHeight, lip: s.lip } },
      ),
    );
  if (n.entry === 'anywhere' && turned && n.length > s.opening + 1e-9)
    out.push(
      finding(
        'warn',
        `it is ${n.length} mm long and ${s.name} opens ${s.opening} mm: it goes in tilted, not straight down`,
        'slot_nut.entry',
        { rule: 'length', values: { length: n.length, opening: s.opening } },
      ),
    );
  return out;
}

/**
 * A bought nut's reference solid in the slot's frame (x along, y across, z out of the face, the face at z = 0): its
 * body pulled up under the lips, its tongue in the opening, the thread's hole through it; a T-bolt's shank standing out.
 * Where its slot's set is known, the body and tongue are cut back to the slot's cavity (its flanks), as a nut's sides are
 * shaped to sit on them.
 * @param {SlotNut | string} nut @param {{ at?: number[], display?: 'preview' | 'link', given?: object }} [o]
 *   at: where its middle goes on the face (default the origin); display: link draws the body alone
 * @returns {Solid & { model: FrameModel }} a JSCAD geom3, with .model
 */
export function slotNut(nut, o = {}) {
  if (o === null || typeof o !== 'object' || Array.isArray(o))
    refuse('frames.input', `slotNut: the options are an object, { at, display, given } (got ${shown(o)})`, {
      field: 'options',
      got: o,
    });
  if (nut?.kind != null && nut.kind !== 'slot-nut')
    refuse('frames.kind', `slotNut: give a slot nut's name or model (slotNutModel), not ${shown(nut)}`, {
      field: 'nut',
      got: nut,
    });
  const n = typeof nut === 'string' || !nut?.kind ? slotNutModel(nut, {}, o.given) : nut,
    at = o.at ?? [0, 0, 0],
    display = o.display ?? 'preview';
  if (!['preview', 'link'].includes(display))
    refuse('frames.input', `slotNut: display is preview or link (got ${shown(o.display)})`, {
      field: 'display',
      got: o.display,
    });
  const slot = find(o.given)(n.slot),
    lip = slot?.part === 'slot' ? slot.rules.lip_thickness.value : n.tongueHeight;
  const body = translate([0, 0, -lip - n.height / 2], cuboid({ size: [n.length, n.width, n.height] }));
  if (display === 'link') return Object.assign(translate(at, body), { model: n });
  let solid =
    n.tongueHeight && n.tongueWidth
      ? union(
          body,
          translate([0, 0, -lip + n.tongueHeight / 2], cuboid({ size: [n.length, n.tongueWidth, n.tongueHeight] })),
        )
      : body;
  // held to its slot's cavity: a nut's sides are shaped to the flanks it sits on, so where the drawing's box would
  // reach past them (a drop-in 10 mm across, in a cavity 7.3 mm wide where its body ends) it is cut back to them, and
  // two nuts at one height in the neighbouring slots of a beam stand apart, as they do in the aluminium
  if (slot?.part === 'slot') {
    const path = slotPath(slotModel(n.slot, {}, o.given)).map(([u, v]) => [u, -v]),
      mouth = path[0][0];
    const prism = extrudeLinear({ height: n.length + 2 }, polygon({ points: [...path, [-mouth, 1], [mouth, 1]] }));
    solid = intersect(solid, translate([-n.length / 2 - 1, 0, 0], rotateZ(Math.PI / 2, rotateX(Math.PI / 2, prism))));
  }
  if (n.major && n.nutKind === 't-bolt')
    solid = union(
      solid,
      translate([0, 0, -lip + n.boltLength / 2], cylinder({ radius: n.major / 2, height: n.boltLength, segments: 24 })),
    );
  else if (n.major)
    solid = subtract(
      solid,
      translate(
        [0, 0, -lip],
        cylinder({ radius: n.major / 2, height: 2 * (n.height + n.tongueHeight) + 2, segments: 24 }),
      ),
    );
  return Object.assign(translate(at, solid), { model: n });
}

// ---------- the nut for a face ----------
const placeOf = (what, p, face) => {
  const m = /^(top|bottom|front|back)(?:\.(\d+))?$/.exec(String(face ?? ''));
  if (!m)
    refuse(
      'frames.input',
      `${what}: face is top, bottom, front or back, with .2 for its second slot (got ${shown(face)})`,
      { field: 'face', got: face },
    );
  const places = p.faces[m[1]],
    i = m[2] ? +m[2] : 1;
  if (!places?.length || i < 1 || i > places.length)
    refuse(
      'frames.input',
      `${what}: ${p.name}'s ${m[1]} face has ${places?.length ?? 0} slot${places?.length === 1 ? '' : 's'} (got ${shown(face)})`,
      { field: 'face', got: face },
    );
  const place = places[i - 1];
  if (!place.slot)
    refuse('frames.fit', `${what}: ${p.name}'s ${face} face is closed: there is no slot there to take a nut`, {
      field: 'sizes',
    });
  return { place, slot: p.slots[place.slot], address: `${m[1]}${places.length > 1 ? `.${i}` : ''}` };
};
const familyOf = (given, name) => {
  const s = find(given)(name);
  return s?.part === 'slot' ? String(s.rules.nut_family?.value ?? name) : name;
};
const said = (models) => models.map((n) => `${n.thread} ${n.nutKind} (${n.name})`).join(', ');

/**
 * The bought nut for a thread in a profile's face: one its maker makes for that slot's nut family, that fits it, of the
 * kind asked (any kind where none is asked), the strongest first. Refused by name where there is none, naming the
 * nuts made for that slot (and, where none of its family's would do, other makers' nuts that fit it by their sizes).
 * @param {string | import('./profile.mjs').Profile} profile a profile's name or model
 * @param {string} face 'top', 'front.2'
 * @param {string} thread 'M5'
 * @param {{ kind?: string, given?: { sets?: object, load?: Function } }} [o]
 * @returns {SlotNut & { face: string, profile: string, fits: object[], others: string[] }} others: the names of other nuts that would also do
 */
export function nutFor(profile, face, thread, o = {}) {
  const what = 'nutFor',
    given = o.given ?? {};
  if (o == null || typeof o !== 'object')
    refuse('frames.input', `${what}: options are { kind, given }, not ${shown(o)}`, { field: 'options', got: o });
  for (const k of Object.keys(o))
    if (!['kind', 'given'].includes(k))
      refuse('frames.input', `${what}: no option "${k}": it takes kind (${KINDS.join(', ')}) and given`, {
        field: k,
      });
  if (o.kind != null && !KINDS.includes(o.kind))
    refuse('frames.input', `${what}: kind is ${KINDS.join(', ')} (got ${shown(o.kind)})`, {
      field: 'kind',
      got: o.kind,
    });
  if (typeof thread !== 'string' || !threadSet(thread, given))
    refuse('frames.input', `${what}: thread is a thread as written, M3 to M8 for slot nuts (got ${shown(thread)})`, {
      field: 'thread',
      got: thread,
    });
  const p = profile?.kind === 'profile' ? profile : profileModel(profile, {}, given),
    { slot, address } = placeOf(what, p, face),
    family = slot.nutFamily;
  const made = nutSets(given)
    .filter((s) => familyOf(given, s.rules.slot?.value) === family)
    .map((s) => slotNutModel(s, {}, given));
  const fitting = (n) => !nutFit(n, slot, given).some((f) => f.level === 'fail');
  const want = (n) => squash(n.thread) === squash(thread) && (!o.kind || n.nutKind === o.kind);
  const fits = made
    .filter((n) => want(n) && fitting(n))
    .sort(
      (a, b) =>
        (b.slot === slot.name) - (a.slot === slot.name) ||
        (b.hold?.value ?? 0) - (a.hold?.value ?? 0) ||
        a.name.localeCompare(b.name),
    );
  const where = `${p.name}'s ${address} face (${slot.name}, nut family ${family})`,
    asked = `${thread}${o.kind ? ` ${o.kind}` : ''} nut`;
  if (!fits.length) {
    const others = nutSets(given)
      .filter((s) => familyOf(given, s.rules.slot?.value) !== family)
      .map((s) => slotNutModel(s, {}, given))
      .filter((n) => want(n) && fitting(n));
    let text = `${what}: no ${asked} is made for ${where}. ${made.length ? `Made for it: ${said(made.filter(fitting))}` : 'The kit has no nut sets for that family'}`;
    if (others.length)
      text += `. Of other families' nuts, these fit its slot by their sizes, though their makers do not promise it: ${said(others)}`;
    refuse(
      'frames.fit',
      `${text}. A rule set of your own (part slot_nut) for a nut in hand goes in given.sets; carrierModel prints one`,
      { field: 'thread', got: thread },
    );
  }
  const best = fits[0];
  return {
    ...best,
    face: address,
    profile: p.name,
    fits: nutFit(best, slot, given),
    others: fits.slice(1).map((n) => n.name),
  };
}

// ---------- a printed carrier ----------
const printerFigure = (pr, k) => {
  const r = pr.rules?.[k] ?? x1c.rules[k];
  const v = isNum(r?.value) ? r.value : k === 'wall_min' ? 2 * x1c.rules.line.value : null;
  return { value: v, name: `${pr.rules?.[k] ? pr.name : 'x1c'}.${k}`, kind: r?.kind, source: r?.source };
};
// a carrier's plastic, pla or petg by name or a rule set of its own: its strength and density (a carrier is sized by
// its strength alone, so it needs no modulus)
const materialOf = (what, m) =>
  sharedMaterialOf(what, m, null, { kit: { pla, petg }, modulus: false, needs: ['density'], workspace: false }).set;

// The slot's cavity as a closed loop [u across, v down from the face], clockwise as v grows down, and its inward offset
// by c: lines moved in and met where the cavity's corner is convex, a round of radius c about the corner where it is
// re-entrant (a lip's tip), so the carrier stands c clear of every point of the slot and no further
function offsetLoop(loop, c) {
  const n = loop.length,
    area = loop.reduce((s, p, i) => s + p[0] * loop[(i + 1) % n][1] - loop[(i + 1) % n][0] * p[1], 0) / 2,
    sgn = area > 0 ? 1 : -1,
    out = [];
  const normal = (a, b) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy);
    return [(-dy / l) * sgn, (dx / l) * sgn];
  }; // inward
  for (let i = 0; i < n; i++) {
    const p = loop[i],
      a = loop[(i + n - 1) % n],
      b = loop[(i + 1) % n],
      n0 = normal(a, p),
      n1 = normal(p, b);
    const turn = ((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) * sgn;
    if (turn >= -1e-12) {
      // convex: the two offset lines meet
      const d = [n0[0] + n1[0], n0[1] + n1[1]],
        k = c / (1 + n0[0] * n1[0] + n0[1] * n1[1]);
      out.push([p[0] + d[0] * k, p[1] + d[1] * k]);
    } else {
      // re-entrant: a round about the corner
      const a0 = Math.atan2(n0[1], n0[0]);
      let a1 = Math.atan2(n1[1], n1[0]),
        da = a1 - a0;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const steps = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 12)));
      const R = c / Math.cos(Math.abs(da) / steps / 2); // (the chords, not the corners, stand c off)
      for (let s = 0; s <= steps; s++) {
        const t = a0 + (da * s) / steps,
          r = R;
        out.push([p[0] + r * Math.cos(t), p[1] + r * Math.sin(t)]);
      }
    }
  }
  return out;
}
// Where a level v crosses a loop: [least u, most u], or null
function across(loop, v) {
  const us = [];
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    if ((a[1] - v) * (b[1] - v) <= 0 && a[1] !== b[1]) us.push(a[0] + ((v - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
  }
  return us.length ? [Math.min(...us), Math.max(...us)] : null;
}
function down(loop, u) {
  // where a line u crosses a loop: [least v, most v]
  const vs = [];
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    if ((a[0] - u) * (b[0] - u) <= 0 && a[0] !== b[0]) vs.push(a[1] + ((u - a[0]) * (b[1] - a[1])) / (b[0] - a[0]));
  }
  return vs.length ? [Math.min(...vs), Math.max(...vs)] : null;
}
function segGap(p, q) {
  // least distance between two closed loops' edges
  const d = (a, b, x) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((x[0] - a[0]) * dx + (x[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a[0] + t * dx - x[0], a[1] + t * dy - x[1]);
  };
  let least = Infinity;
  for (let i = 0; i < p.length; i++)
    for (let j = 0; j < q.length; j++)
      least = Math.min(least, d(q[j], q[(j + 1) % q.length], p[i]), d(p[i], p[(i + 1) % p.length], q[j]));
  return least;
}

/**
 * @typedef {{ kind: 'slot-carrier', name: string, title: string, slot: string, profile: string | null, face: string | null, thread: string, holds: 'nut' | 'insert',
 *   clearance: number, section: number[][], cavity: number[][], length: number, count: number, pitch: number, total: number, at: number[],
 *   levels: { top: number, bottom: number, shoulder: number, nutBottom?: number, nutTop?: number, roofTop?: number, insertTop?: number },
 *   nut: object | null, insert: object | null, screwHole: number, hold: { value: number, punch: number, shoulders: number, shear: number },
 *   load: number | null, margin: number | null, volume: number, grams: number, material: string, printer: string, least: number, rests: object[], findings: object[] }} Carrier
 *   section: the carrier's section in the slot's frame [y across, z out of the face]; cavity: the slot's, the same way;
 *   at: each nut's place along the strip from its start; levels: depths below the face (mm); least: the least gap between carrier and slot
 */

/**
 * A printed carrier for a slot: a block drawn from the slot's own rules, the printer's fit clear of it all round, that
 * holds a hex nut (slid into a slot across it, from the side) or a heat-set insert (pressed in from below) and slides
 * along the slot like a bought slide-in nut. Several at a pitch make a strip. Refused by name where the nut or insert
 * does not fit the slot.
 * @param {string | object} where a slot (name or slotModel) or a profile (name or model) with face
 * @param {{ face?: string, thread: string, holds?: 'nut' | 'insert', length?: number, count?: number, pitch?: number, load?: number,
 *   printer?: object, material?: string | object, given?: object, sets?: object }} o
 *   thread: the screw's; holds: nut (default) or insert; length: of one carrier along the slot (default the nut's or
 *   insert's width and the ends', or longer where a load asks it); count and pitch: a strip; load: the pull on each nut
 *   (N), sized to hold twice it; printer: its rule set or values (default the X1C: its fit is the clearance); material:
 *   pla (default), petg or a rule set; given: profiles and slots of your own; sets: thread sets of your own (fixings)
 * @returns {Carrier}
 */
export function carrierModel(where, o = {}) {
  const what = 'carrierModel',
    OPTS = ['face', 'thread', 'holds', 'length', 'count', 'pitch', 'load', 'printer', 'material', 'given', 'sets'];
  if (o == null || typeof o !== 'object' || Array.isArray(o))
    refuse('frames.input', `${what}: options are { ${OPTS.join(', ')} }, not ${shown(o)}`, {
      field: 'options',
      got: o,
    });
  for (const k of Object.keys(o))
    if (!OPTS.includes(k))
      refuse('frames.input', `${what}: no option "${k}": it takes ${OPTS.join(', ')}`, { field: k });
  const given = o.given ?? {},
    holds = o.holds ?? 'nut';
  if (!['nut', 'insert'].includes(holds))
    refuse('frames.input', `${what}: holds is nut or insert (got ${shown(o.holds)})`, { field: 'holds', got: o.holds });
  if (typeof o.thread !== 'string')
    refuse('frames.input', `${what}: thread is the screw's, as written: { thread: 'M5' }`, { field: 'thread' });
  let slot,
    profile = null,
    face = null;
  if (where?.kind === 'slot') slot = where;
  else if (
    where?.kind === 'profile' ||
    (typeof where === 'string' && (find(given)(where) ?? find(given)(`profile-${where}`))?.part === 'profile') ||
    where?.part === 'profile'
  ) {
    const p = where?.kind === 'profile' ? where : profileModel(where, {}, given),
      pl = placeOf(what, p, o.face ?? 'top');
    slot = pl.slot;
    profile = p.name;
    face = pl.address;
  } else slot = slotModel(where, {}, given);
  const pr = printerOf(what, o.printer),
    mat = materialOf(what, o.material ?? 'pla'),
    fx = { ...(o.sets ? { sets: o.sets } : {}), printer: pr };
  // (a printer's slot_fit, measured on the slot coupon, before its general fit)
  const F = (k) => printerFigure(pr, k),
    fitKey = isNum(pr.rules?.slot_fit?.value) ? 'slot_fit' : 'fit',
    c = F(fitKey).value,
    layer = F('layer').value,
    line = F('line').value,
    overhang = F('overhang').value;
  if (!(c >= 0 && layer > 0 && line > 0))
    refuse(
      'frames.input',
      `${what}: the printer's fit, layer and line are numbers above 0 (got ${shown([c, layer, line])})`,
      { field: 'input' },
    );
  const count = o.count ?? 1;
  if (!(Number.isInteger(count) && count >= 1))
    refuse('frames.input', `${what}: count is a whole number, 1 or more (got ${shown(o.count)})`, {
      field: 'count',
      got: o.count,
    });
  if (count > 1 && !(isNum(o.pitch) && o.pitch > 0))
    refuse(
      'frames.input',
      `${what}: a strip of ${count} needs a pitch, the distance between its nuts along the slot (mm)`,
      { field: 'input' },
    );
  if (o.load != null && !(isNum(o.load) && o.load > 0))
    refuse('frames.input', `${what}: load is the pull on each nut in N, above 0 (got ${shown(o.load)})`, {
      field: 'load',
      got: o.load,
    });
  // the section: the cavity (no groove: the carrier stands over it) offset in by the fit
  const cavity = [...slotPath({ ...slot, grooveWidth: 0, grooveDepth: 0 })],
    loop = offsetLoop(cavity, c);
  const top = Math.min(...loop.map((p) => p[1])),
    bottom = Math.max(...loop.map((p) => p[1])),
    shoulder = r3(slot.lip + c),
    least = segGap(loop, [...cavity]);
  if (!(least > c - 1e-6) || bottom - top < 2 * layer)
    refuse(
      'frames.fit',
      `${what}: ${slot.name} is too small for a carrier ${mm(c)} mm clear of it (it comes ${least} mm from the slot)`,
      { field: 'sizes' },
    );
  const half = (v) => {
    const x = across(loop, v);
    return x ? Math.min(-x[0], x[1]) : 0;
  };
  const out = [],
    rests = [
      { name: F(fitKey).name, value: c, kind: F(fitKey).kind },
      { name: F('layer').name, value: layer },
      { name: F('line').name, value: line },
    ];
  const floor = r3(CARRIER_DEFAULTS.floor.value * layer),
    wall = CARRIER_DEFAULTS.wall.value * line,
    roofMin = CARRIER_DEFAULTS.roof.value * line;
  const ts = threadSet(o.thread, { sets: { ...(given.sets ?? {}), ...(o.sets ?? {}) } }),
    tr = ts?.rules;
  if (!tr) refuse('frames.name', `${what}: no thread set for ${shown(o.thread)}`, { field: 'name' });
  const screwHole = holeModel(o.thread, { kind: 'clearance', ...fx }).diameter,
    tau = r3(mat.rules.strength.value * FIX.shear_ratio.value);
  let nut = null,
    insert = null,
    levels = { top: r3(top), bottom: r3(bottom), shoulder },
    width,
    punch;
  if (holds === 'nut') {
    // from the side, its corners across the slot; or, where the carrier is too narrow for that and it is one carrier,
    // from its end, its flats across the slot. The lowest place for the nut, floor layers above the carrier's bottom,
    // where the carrier is wide enough round it
    // (the slot's roof is drawn to fixings' flat, a share of the printer's bridge for a margin; where the carrier has no
    // room for the higher roof that makes, to the printer's whole bridge, and its finding says the margin is gone)
    const place = (into, flat) => {
      const t = nutTrapModel(o.thread, { axis: 'z', into, depth: 20, ...fx, ...(flat ? { flat } : {}) }),
        corner = r3(t.width / COS30),
        acrossIt = into === '+y' ? corner : t.width;
      for (let vb = r3(bottom - floor); vb - t.gap - t.rise - roofMin >= top - 1e-9; vb = r3(vb - layer))
        if (half(vb) >= acrossIt / 2 + wall - 1e-9 && half(vb - t.gap) >= acrossIt / 2 + wall - 1e-9)
          return { t, corner, vb, into, along: into === '+y' ? t.width : corner };
      return { t, corner, into };
    };
    const tryAll = (flat) => {
      const side = place('+y', flat);
      return side.vb == null && count === 1 ? place('+x', flat) : side;
    };
    let pick = tryAll();
    if (pick.vb == null) {
      const whole = tryAll(pick.t.bridge);
      if (whole.vb != null) pick = whole;
    }
    const { t, corner, vb } = pick;
    if (vb == null) {
      const widest = Math.max(...[...Array(41)].map((_, i) => half(top + ((bottom - top) * i) / 40)));
      refuse(
        'frames.fit',
        `${what}: ${a(o.thread)} hex nut does not fit a carrier in ${slot.name}: drawn with its slip it is ${mm(t.width)} mm across the flats and ${mm(corner)} across the corners, and ${mm(t.gap)} mm high in its slot${t.rise ? ` under a ${mm(t.rise)} mm roof` : ''}; the carrier is ${mm(bottom - top)} mm deep and at most ${mm(2 * widest)} mm wide, and it needs ${mm(floor)} mm under the nut, ${mm(roofMin)} over it and ${mm(wall)} beside it${count > 1 ? ' (a strip takes its nuts from the side, corners across)' : ''}. A smaller thread, an insert ({ holds: 'insert' }) or a larger slot will do`,
        { field: 'sizes' },
      );
    }
    const nutTop = r3(vb - t.gap),
      roofTop = r3(nutTop - t.rise);
    levels = { ...levels, nutBottom: vb, nutTop, roofTop };
    nut = { model: t, flats: t.width, corner, gap: t.gap, rise: t.rise, from: pick.into === '+y' ? 'side' : 'end' };
    width = pick.along;
    punch = r3(tau * 2 * Math.sqrt(3) * tr.nut_flats.value * (roofTop - top));
    out.push(...t.findings.filter((f) => f.code === 'nutTrap.printable'));
  } else {
    const h = holeModel(o.thread, { kind: 'insert', into: '+z', ...fx }),
      d = h.diameter,
      depth = h.depth,
      least = tr.insert_wall?.value;
    const insertTop = r3(bottom - depth);
    if (insertTop - roofMin < top - 1e-9)
      refuse(
        'frames.fit',
        `${what}: ${a(o.thread)} insert's hole is ${mm(depth)} mm deep, and a carrier in ${slot.name} is ${mm(bottom - top)} mm deep: it needs ${mm(roofMin)} mm over it. A smaller thread or a nut will do`,
        { field: 'sizes' },
      );
    const thin = [...Array(21)]
      .map((_, i) => r3(bottom - (depth * i) / 20))
      .map((v) => [v, r3(half(v) - d / 2)])
      .sort((x, y) => x[1] - y[1])[0];
    if (thin[1] < least - 1e-9)
      refuse(
        'frames.fit',
        `${what}: ${a(o.thread)} insert's ${mm(d)} mm hole leaves ${mm(thin[1])} mm of wall ${mm(thin[0])} mm below the face of a carrier in ${slot.name}, and the insert asks ${mm(least)} mm (${tr.insert_wall ? `${ts.name}.insert_wall` : 'its rule'}). A smaller thread or a larger slot will do`,
        { field: 'sizes' },
      );
    levels = { ...levels, insertTop };
    insert = { model: h, diameter: d, depth, wall: thin[1], from: '+z' };
    width = r3(d + 2 * least);
    punch = r3(tau * Math.PI * tr.insert_diameter.value * (insertTop - top));
  }
  // the length, and the shoulders' shear: the two planes up the sides of the opening, from the shoulder to the bottom, less the nut's slot
  const edge = slot.opening / 2,
    span = down(loop, edge) ?? down(loop, edge - c),
    hs = span ? Math.max(0, span[1] - shoulder) : 0;
  const shear = (L) => r3(tau * 2 * Math.max(0, L * hs - (nut ? width * nut.gap : 0)));
  const end = CARRIER_DEFAULTS.end.value,
    need = o.load != null ? CARRIER_DEFAULTS.margin.value * o.load : 0;
  let length = o.length ?? Math.ceil(width + 2 * end);
  if (!(isNum(length) && length > 0))
    refuse('frames.input', `${what}: length is one carrier's along the slot, in mm above 0 (got ${shown(o.length)})`, {
      field: 'length',
      got: o.length,
    });
  if (length < width + 2 * line - 1e-9)
    refuse(
      'frames.fit',
      `${what}: a carrier ${mm(length)} mm long leaves no plastic beside its ${mm(width)} mm ${holds}: ${mm(Math.ceil(width + 2 * end))} mm or more`,
      { field: 'sizes' },
    );
  if (o.length == null && need) while (shear(length) < need && length < 200) length += 1;
  const pitch = count > 1 ? o.pitch : length;
  if (count > 1 && pitch < width + 2 * line - 1e-9)
    refuse(
      'frames.fit',
      `${what}: a pitch of ${mm(pitch)} mm puts the ${holds}s ${mm(pitch - width)} mm apart: ${mm(width + 2 * line)} mm or more`,
      { field: 'sizes' },
    );
  const each = Math.min(length, pitch),
    shoulders = shear(each),
    held = Math.min(punch, shoulders),
    total = r3((count - 1) * pitch + length);
  const at = [...Array(count)].map((_, i) => r3(length / 2 + i * pitch)),
    margin = o.load != null ? r3(held / o.load) : null;
  // printable floor down: every face that looks down, other than the bed, within the printer's overhang
  let worst = 0;
  for (let i = 0; i < loop.length; i++) {
    const [p, q] = [loop[i], loop[(i + 1) % loop.length]],
      dz = q[1] - p[1],
      du = q[0] - p[0];
    if (Math.abs(dz) < 1e-9 && Math.abs(p[1] - bottom) < 1e-9) continue; // the bed
    const n = offsetLoopSide(loop, i),
      facesDown = n[1] > 1e-9; // (v grows down)
    if (facesDown) worst = Math.max(worst, (Math.acos(Math.min(1, Math.abs(dz) / Math.hypot(du, dz))) * 180) / Math.PI);
  }
  const model = {
    kind: 'slot-carrier',
    name: `carrier-${slot.name.replace(/^slot-/, '')}-${o.thread.toLowerCase()}-${holds}${count > 1 ? `-x${count}` : ''}`,
    title: `printed carrier for ${a(o.thread)} ${holds} in ${slot.name}${count > 1 ? `, ${count} at ${mm(pitch)} mm` : ''}`,
    slot: slot.name,
    profile,
    face,
    thread: o.thread,
    holds,
    clearance: c,
    section: loop.map(([u, v]) => [r3(u), r3(-v)]),
    cavity: cavity.map(([u, v]) => [u, -v]),
    length,
    count,
    pitch,
    total,
    at,
    levels,
    nut,
    insert,
    screwHole,
    hold: { value: held, punch, shoulders, shear: tau },
    load: o.load ?? null,
    margin,
    volume: 0,
    grams: 0,
    material: mat.name,
    printer: pr.name,
    least: r3(least),
    overhang: r3(worst),
    rests: [
      ...rests,
      { name: `${mat.name}.strength`, value: mat.rules.strength.value },
      { name: 'fixings.shear_ratio', value: FIX.shear_ratio.value },
    ],
    findings: out,
  };
  const solid = carrierSolid(model, fx);
  model.volume = r3(measureVolume(solid));
  model.grams = r3((model.volume * mat.rules.density.value) / 1000);
  out.unshift(
    finding(
      'info',
      `${slot.name}'s cavity offset in by ${F(fitKey).name} ${mm(c)} mm: ${mm(2 * half(shoulder + 0.01))} mm wide under the lips, ${mm(2 * half(top + 0.01))} mm in the opening, ${mm(bottom - top)} mm deep; it stands ${mm(least)} mm clear of the slot at its nearest, its inside corners at the tongue rounded ${mm(c)} mm (as round as the fit allows against a sharp lip)`,
      'carrier.fit',
      { values: { clearance: c, least: r3(least), depth: r3(bottom - top) } },
    ),
  );
  out.push(
    finding(
      worst <= overhang + 0.25 ? 'pass' : 'warn',
      `laid floor down, its steepest face looking down is ${mm(worst)}° from upright (the printer's overhang ${mm(overhang)}°): ${worst <= overhang + 0.25 ? 'it prints without supports' : 'it needs supports there, or a slot with steeper flanks'}`,
      'carrier.printable',
      { values: { overhang: r3(worst), limit: overhang } },
    ),
  );
  out.push(
    finding(
      'pass',
      `its first layer is one solid piece, ${mm(2 * half(bottom - 0.01))} mm across and ${mm(total)} mm long${insert ? `, with the insert's ${mm(insert.diameter)} mm hole${count > 1 ? 's' : ''} in it` : `, with ${mm(floor)} mm (${CARRIER_DEFAULTS.floor.value} layers) under each nut and the screw's ${mm(screwHole)} mm hole through it, room for a long screw's end`}`,
      'carrier.first-layer',
      { values: { width: r3(2 * half(bottom - 0.01)), length: total } },
    ),
  );
  out.push(
    finding(
      margin == null ? 'info' : margin >= CARRIER_DEFAULTS.margin.value - 1e-9 ? 'pass' : 'fail',
      `each ${holds} holds about ${Math.round(held)} N straight out of the slot (${punch <= shoulders ? `the ${mm(levels.roofTop != null ? levels.roofTop - top : levels.insertTop - top)} mm of plastic over it shears through first` : 'the shoulders under the lips shear off first'}: ${Math.round(punch)} N through the top, ${Math.round(shoulders)} N at the shoulders, at ${tau} MPa, ${mat.name}'s strength over √3: an estimate until tested, Frames 2.13)${margin == null ? '' : `: ${margin}× the ${o.load} N load, ${margin >= CARRIER_DEFAULTS.margin.value ? 'within' : 'short of'} the ${CARRIER_DEFAULTS.margin.value}× asked`}`,
      'carrier.hold',
      { values: { hold: held, punch, shoulders, ...(margin != null ? { load: o.load, margin } : {}) } },
    ),
  );
  out.push(
    finding(
      'info',
      `${count > 1 ? `the strip of ${count}` : 'it'} weighs ${mm(model.grams)} g of ${mat.name} (${mm(model.volume)} mm³ at ${mat.rules.density.value} g/cm³)`,
      'carrier.mass',
      { values: { grams: model.grams, volume: model.volume } },
    ),
  );
  return model;
}
// The inward normal's v part of a loop's edge i, as offsetLoop takes it: > 0 where the material lies below (the face looks up), < 0 where it looks down
function offsetLoopSide(loop, i) {
  const n = loop.length,
    area = loop.reduce((s, p, k) => s + p[0] * loop[(k + 1) % n][1] - loop[(k + 1) % n][0] * p[1], 0) / 2,
    sgn = area > 0 ? 1 : -1,
    [a, b] = [loop[i], loop[(i + 1) % n]];
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = Math.hypot(dx, dy),
    inward = [(-dy / l) * sgn, (dx / l) * sgn];
  return [-inward[0], -inward[1]]; // outward: its v > 0 looks down (v grows down)
}
const a = (t) => (/^[aeiouAEFHILMNORSX]/.test(t) ? `an ${t}` : `a ${t}`);

function carrierSolid(m, fx) {
  // the section drawn in x, y as (y across, z up), extruded the strip's length along z, then turned so that its z runs along x
  const prism = extrudeLinear({ height: m.total }, polygon({ points: anticlockwise(m.section) }));
  const solid = transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1], prism);
  const cuts = [];
  for (const x of m.at) {
    cuts.push(
      translate([x, 0, 0], cylinder({ radius: m.screwHole / 2, height: 4 * (m.levels.bottom + 2), segments: 24 })),
    );
    if (m.nut) {
      const half = Math.max(...m.section.map(([y]) => Math.abs(y))) + 1,
        mid = -(m.levels.nutBottom + m.levels.nutTop) / 2;
      cuts.push(
        m.nut.from === 'side'
          ? nutTrap(m.thread, {
              axis: 'z',
              into: '+y',
              depth: half,
              at: [x, -half, mid],
              ...fx,
              flat: m.nut.model.flat,
            })
          : nutTrap(m.thread, { axis: 'z', into: '+x', depth: x + 1, at: [-1, 0, mid], ...fx, flat: m.nut.model.flat }),
      );
    } else cuts.push(hole(m.thread, { kind: 'insert', into: '+z', at: [x, 0, -m.levels.bottom], ...fx }));
  }
  return subtract(solid, ...cuts);
}

/**
 * A printed carrier's solid, from carrierModel's model or its arguments. In the slot's frame (x along from the strip's
 * start, y across, z out of the face, the face at z = 0), or laid on the bed floor down to print.
 * @param {Carrier | string | object} m @param {object} [o] carrierModel's options, and pose: 'slot' (default) or 'print'
 * @returns {Solid & { model: FrameModel }} a JSCAD geom3, with .model
 */
export function carrier(m, o = {}) {
  const { pose = 'slot', ...rest } = o ?? {};
  if (!['slot', 'print'].includes(pose))
    refuse('frames.input', `carrier: pose is slot or print (got ${shown(pose)})`, { field: 'pose', got: pose });
  const model = m?.kind === 'slot-carrier' ? m : carrierModel(m, rest),
    fx = { ...(rest.sets ? { sets: rest.sets } : {}), printer: printerOf('carrier', rest.printer) };
  const solid = carrierSolid(model, fx);
  return Object.assign(pose === 'print' ? translate([0, 0, model.levels.bottom], solid) : solid, { model });
}
