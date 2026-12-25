// Bought parts in assemblies: a bearing, a switch, a driver, a board, a supply or a frame's fitting named by its rule set, drawn from the
// set's figures as a faint reference (never on a plate), with anchors from what it is. A motor is the same thing with a
// shaft that turns a joint, so its item is built here too (lib/motors.mjs).
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import crypto from '#crypto';
import fs from '#fs';
import jscad from '@jscad/modeling';
import { peekRuleSet as loadRuleSet } from './rules.mjs';
import { RULE_DIRS } from './workspace.mjs';
import { framesContext } from './frames-context.mjs';
import { readJson } from './host.mjs';
import { named } from './parts.mjs';
import { closeNames } from './close-names.mjs';
import { boughtFittingModel, boughtFitting } from '@rulecad/frames';

const { cuboid, cylinder, polygon } = jscad.primitives,
  { translate } = jscad.transforms,
  { union, subtract } = jscad.booleans,
  { extrudeRotate } = jscad.extrusions;
const SEG = 48;

// Rule sets that are bought parts, for saying what there is
export function boughtSets() {
  const out = new Map();
  for (const d of RULE_DIRS)
    if (fs.existsSync(d))
      for (const f of fs.readdirSync(d)) {
        if (!f.endsWith('.json') || f === 'vocabulary.json' || f === 'package.json') continue;
        try {
          const set = readJson(`${d}/${f}`);
          if (set.part && !out.has(set.name)) out.set(set.name, set.part);
        } catch {
          // (a rule set that can't be read is cad rules check's to name: here it is just not a bought part)
        }
      }
  return out;
}

// A reference item the assembly can place, from its parts, anchors and figures: what a motor and any bought part share
export function referenceBuilt({ id, key, objName, name, parts, anchors, entries, values, extra = {} }) {
  const b = {
    object: { name, title: name, role: 'reference', version: '0.0.0', anchors },
    values,
    entries,
    deps: [],
    units: {},
    parts,
    polygons: parts.flatMap((p) => p.polygons),
    triangles: parts.flatMap((p) => p.triangles),
    hash: crypto
      .createHash('sha256')
      .update(JSON.stringify([values, entries.map((e) => e.name)]))
      .digest('hex')
      .slice(0, 16),
  };
  return { key: `${key}:${id}:${b.hash}`, objName, b, version: '0.0.0', role: 'reference', ...extra };
}

const z = (at, axis = [0, 0, 1]) => ({ at, axis });
const box = (w, d, h, x = 0, y = 0, z0 = 0) => translate([x, y, z0 + h / 2], cuboid({ size: [w, d, h] }));

// What each kind of part looks like, from its figures. Each returns { parts: { name: solid }, anchors }
const SHAPES = {
  bearing(v) {
    const r = v.bore / 2,
      R = v.outer_diameter / 2,
      w = v.width,
      c = Math.min(v.chamfer ?? 0.2, (R - r) / 4, w / 4);
    const flange = v.flange_diameter ? v.flange_diameter / 2 : 0,
      f = v.flange_width ?? 0;
    const pts = flange
      ? [
          [r + c, 0],
          [R - c, 0],
          [R, c],
          [R, w - f],
          [flange, w - f],
          [flange, w],
          [r + c, w],
          [r, w - c],
          [r, c],
        ]
      : [
          [r + c, 0],
          [R - c, 0],
          [R, c],
          [R, w - c],
          [R - c, w],
          [r + c, w],
          [r, w - c],
          [r, c],
        ];
    return {
      parts: { body: extrudeRotate({ segments: SEG }, polygon({ points: pts })) },
      anchors: { bore: z([0, 0, w / 2]), outer: z([0, 0, w / 2]), face: z([0, 0, 0]), top: z([0, 0, w]) },
    };
  },
  switch(v) {
    const w = v.body_width,
      d = v.body_depth,
      h = v.body_length,
      holes = (v.mount_hole_spacing ?? 0) / 2,
      up = h / 2;
    const pin = (x) =>
      translate(
        [x, 0, up],
        jscad.transforms.rotateX(
          Math.PI / 2,
          cylinder({ radius: (v.mount_hole_diameter ?? 2.4) / 2, height: d + 2, segments: 24 }),
        ),
      );
    const body = holes ? subtract(box(w, d, h), pin(-holes), pin(holes)) : box(w, d, h);
    return {
      parts: { body, lever: box(w, Math.min(4, d), 0.4, w * 0.1, 0, h + 2) },
      anchors: {
        lever: z([w * 0.6, 0, h + 2]),
        left: z([-holes, 0, up], [0, 1, 0]),
        right: z([holes, 0, up], [0, 1, 0]),
        base: z([0, 0, 0]),
      },
    };
  },
  board(v, set) {
    const w = v.body_width,
      d = v.body_depth,
      t = v.board_thickness ?? 1.6;
    const axes = [
      ...new Set(
        Object.keys(set.rules)
          .map((k) => /^step_pin_(\w+)$/.exec(k)?.[1])
          .filter(Boolean),
      ),
    ].map((a) => a.toUpperCase());
    // Where a board's axis connectors are along its edge is for routing a wire, no closer than that
    const sockets = Object.fromEntries(
      axes.map((a, i) => [a, z([-w / 2 + ((i + 0.5) * w) / axes.length, d / 2, t], [0, 1, 0])]),
    );
    // its mounting holes, where its set gives them, drawn through it so a screw's clearance is measured in them
    const flat = set.rules.mount_holes?.value,
      holes =
        Array.isArray(flat) && v.mount_hole_diameter
          ? Array.from({ length: Math.floor(flat.length / 2) }, (_, i) => [flat[2 * i], flat[2 * i + 1]])
          : [];
    const body = holes.length
      ? subtract(
          box(w, d, t),
          ...holes.map(([x, y]) =>
            translate([x, y, t / 2], cylinder({ radius: v.mount_hole_diameter / 2, height: t + 2, segments: 32 })),
          ),
        )
      : box(w, d, t);
    return {
      parts: { body },
      anchors: { centre: z([0, 0, t / 2]), top: z([0, 0, t]), bottom: z([0, 0, 0]), ...sockets },
    };
  },
  driver(v) {
    const w = v.body_width,
      d = v.body_depth,
      t = 1.6,
      row = v.row_spacing / 2,
      pins = v.pin_count / 2,
      pitch = v.pin_pitch,
      run = pitch * (pins - 1),
      pin = 0.64,
      drop = 8;
    const rows = [-row, row].flatMap((y) =>
      Array.from({ length: pins }, (_, i) => box(pin, pin, drop + t, -run / 2 + i * pitch, y, -drop)),
    );
    return {
      parts: { body: union(box(w, d, t), box(5, 5, 1, 0, 0, t)), pins: union(rows) },
      anchors: { header: z([0, 0, 0]), top: z([0, 0, t]) },
    };
  },
  encoder(v, set) {
    return SHAPES.board(v, set);
  },
  linear_bearing(v) {
    // bore along z, from z = 0
    const r = v.bore / 2,
      R = v.outer_diameter / 2,
      L = v.length,
      c = 0.3;
    return {
      parts: {
        body: extrudeRotate(
          { segments: SEG },
          polygon({
            points: [
              [r + c, 0],
              [R - c, 0],
              [R, c],
              [R, L - c],
              [R - c, L],
              [r + c, L],
              [r, L - c],
              [r, c],
            ],
          }),
        ),
      },
      anchors: { bore: z([0, 0, L / 2]), face: z([0, 0, 0]), top: z([0, 0, L]) },
    };
  },
  rod(v) {
    return {
      parts: {
        body: translate([0, 0, v.length / 2], cylinder({ radius: v.diameter / 2, height: v.length, segments: SEG })),
      },
      anchors: { bottom: z([0, 0, 0]), top: z([0, 0, v.length]) },
    };
  },
  // a bought fitting for a frame (@rulecad/frames' bought.mjs): drawn in the printed fittings' frames, an anchor on
  // each screw's axis at its head's seat (b1, b2 .. into b; a1 .. into a); one that lies in the slots (an inner or an
  // anchor connector) is inside the beams by design, so the overlap check leaves it out
  fitting(v, set) {
    const m = boughtFittingModel({ name: set.name, part: 'fitting', rules: set.rules }),
      count = { a: 0, b: 0 };
    const anchors = Object.fromEntries(
      m.screws.map((q) => [
        `${q.leg}${++count[q.leg]}`,
        z(
          q.at,
          q.axis.map((c) => (c ? -c : 0)),
        ),
      ]),
    );
    return {
      parts: { body: boughtFitting(m, { pose: 'fit' }) },
      anchors: { origin: z([0, 0, 0]), ...anchors },
      inside: ['hidden', 'anchor'].includes(m.fitting),
      model: m,
    };
  },
  supply(v) {
    const w = v.body_width,
      d = v.body_depth,
      h = v.body_length;
    return {
      parts: { body: box(w, d, h) },
      anchors: { base: z([0, 0, 0]), top: z([0, 0, h]), terminals: z([0, -d / 2, h / 2], [0, -1, 0]) },
    };
  },
};

// How many names the refusal of an unknown bought part offers at most, its guess among them
const FEW = 5;
// What a name that is no bought part's is told: the one it most likely meant and a few others close to it, never every
// bought part of the kit (over 250 names, issue #884); cad rules find finds the rest
function unknownBought(name, names) {
  // (the likeliest is the first, so a name that holds what was typed, bearing-608 for 608, comes before a short one a
  // letter or two away, m8)
  const [guess, ...others] = closeNames(name, names, FEW);
  return (
    `no bought part "${name}"${guess ? ` (did you mean "${guess}"?)` : ''}` +
    (others.length ? `; others close to it: ${others.join(', ')}` : '') +
    `. cad rules find <word> finds a rule set by a word in its name, its part or what it is`
  );
}

export function boughtModel(name, variant) {
  const sets = boughtSets();
  if (!sets.has(name)) throw new Error(unknownBought(name, [...sets.keys()]));
  const set = loadRuleSet(name);
  let rules = set.rules;
  if (variant != null) {
    const vs = set.variants || {};
    if (!vs[variant]) throw new Error(`${name} has no variant "${variant}" (${Object.keys(vs).join(', ') || 'none'})`);
    // (its values take the variant's kind and source; its rules, where it has them, are whole rules with their own)
    rules = {
      ...set.rules,
      ...Object.fromEntries(
        Object.entries(vs[variant].values ?? {}).map(([k, value]) => [
          k,
          {
            ...set.rules[k],
            value,
            kind: vs[variant].kind ?? set.rules[k]?.kind,
            source: vs[variant].source ?? set.rules[k]?.source,
          },
        ]),
      ),
      ...(vs[variant].rules ?? {}),
    };
  }
  return { name, part: set.part, variant: variant ?? null, rules };
}

// An item with "bought": built like any other, a reference, its figures in values and its rules in entries
export function boughtBuilt(spec, it, num, id) {
  const m = boughtModel(spec, it.variant);
  // Figures that differ from the set's, by name: a smaller supply, a measured bearing
  for (const [k, x] of Object.entries(it.set || {})) {
    if (!m.rules[k]) throw new Error(`item ${id}: ${spec} has no figure "${k}" (${Object.keys(m.rules).join(', ')})`);
    m.rules = { ...m.rules, [k]: { ...m.rules[k], value: num(x), kind: 'estimate', source: 'set on this item' } };
  }
  if (!SHAPES[m.part])
    throw new Error(
      `item ${id}: ${spec} is a ${m.part}: bought parts are ${Object.keys(SHAPES).join(', ')}, and a motor goes in "motor"`,
    );
  const values = Object.fromEntries(
    Object.entries(m.rules)
      .filter(([, r]) => typeof r.value === 'number')
      .map(([k, r]) => [k, r.value]),
  );
  let shape;
  try {
    shape = SHAPES[m.part](values, m);
  } catch (e) {
    throw new Error(`item ${id}: ${spec} doesn't say enough to draw it: ${e.message}`);
  }
  const missing = Object.entries(shape.anchors)
    .filter(([, a]) => a.at.some((c) => !Number.isFinite(c)))
    .map(([k]) => k);
  if (missing.length) throw new Error(`item ${id}: ${spec}: its rules don't place the anchors ${missing.join(', ')}`);
  const parts = named(
    shape.parts,
    Object.fromEntries(Object.keys(shape.parts).map((k) => [k, { label: `${m.name} ${k}` }])),
  );
  if (shape.inside) parts[0].collide = jscad.geometries.geom3.create(); // (in the slots, inside the beams by design)
  const entries = Object.entries(m.rules).map(([k, r]) => ({
    name: `${m.name}.${k}`,
    value: r.value,
    unit: r.unit,
    rule: r.rule,
    kind: r.kind,
    source: r.source,
    checked: r.checked,
    set: m.name,
  }));
  return referenceBuilt({
    id,
    key: 'bought',
    objName: `bought:${m.name}`,
    name: m.name,
    parts,
    anchors: shape.anchors,
    entries,
    values,
    extra: {
      bought: {
        set: m.name,
        variant: m.variant,
        part: m.part,
        mass: values.mass ?? null,
        mount: mountOf(m),
        ...(m.rules.cost ? { cost: { value: m.rules.cost.value, unit: m.rules.cost.unit } } : {}),
        ...(shape.model ? { fitting: shape.model } : {}),
      },
    },
  });
}

/**
 * A bought part's mounting holes from its rules (mount_holes: x then y for each), as a printed mount and the fasten checks read them: { holes ([[x, y], ...]), thread,
 * reach, diameter, thickness, face }, or null where its set gives none. A thread means tapped holes (a supply's), a
 * diameter plain ones (a board's). @param {{ name: string, part: string, rules: object }} m boughtModel's
 */
export function mountOf(m) {
  const r = m.rules,
    flat = r.mount_holes?.value; // (x then y for each hole, as the vocabulary keeps a list)
  if (!Array.isArray(flat) || !flat.length || flat.length % 2) return null;
  const holes = Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]]);
  return {
    set: m.name,
    holes,
    thread: typeof r.mount_hole_thread?.value === 'string' ? r.mount_hole_thread.value : null,
    reach: r.mount_hole_reach?.value ?? null,
    diameter: r.mount_hole_diameter?.value ?? null,
    thickness: m.part === 'board' ? (r.board_thickness?.value ?? 1.6) : null,
    body: [r.body_width?.value, r.body_depth?.value],
    height: m.part === 'board' ? (r.board_thickness?.value ?? 1.6) : (r.body_length?.value ?? null),
    kind: r.mount_holes.kind,
    source: r.mount_holes.source,
  };
}

// One line in the check for each bought item, so the shopping list and the wiring can read it
export function boughtFindings(s, f) {
  // a frame's bought fitting placed at a beam's address (an end cap at x1.a, a foot, a hinge on a face): does it fit
  // that beam's profile (its size, its slot family, a foot's stem against the end's bore)
  const items = new Map((s.a?.items ?? []).map((it) => [it.id, it]));
  for (const o of s.objects)
    if (o.bought?.fitting && !o.unplaced && items.get(o.id)?.join == null) {
      const at = items.get(o.id)?.at,
        beam = typeof at === 'string' ? s.objects.find((x) => x.id === at.trim().split('.')[0])?.beam : null;
      if (!beam) continue;
      for (const x of boughtFittingModel(o.bought.fitting.set, {
        profile: beam.profile,
        given: { sets: framesContext(RULE_DIRS[0]).sets }, // (the workspace's own bought fittings, as the joins read them)
      }).findings.filter((y) => y.code === 'fitting.fit'))
        f(x.level, `${o.id}: ${x.text}`, x.level === 'fail' ? `${o.id}: fit` : null, {
          code: x.code,
          ...(x.values ? { values: x.values } : {}),
          refs: { item: o.id, beam: beam.name, ...x.refs },
        });
    }
  for (const o of s.objects)
    if (o.bought)
      f(
        'info',
        `${o.id}: ${o.bought.set}${o.bought.variant ? ` (${o.bought.variant})` : ''}${o.bought.length != null ? ` x ${Number(o.bought.length.toFixed(2))} mm` : ''}, a ${o.bought.part}`,
        null,
        {
          code: 'bought.item',
          refs: {
            item: o.id,
            set: o.bought.set,
            variant: o.bought.variant,
            part: o.bought.part,
            ...(o.bought.length != null ? { length: o.bought.length } : {}),
          },
        },
      );
}
