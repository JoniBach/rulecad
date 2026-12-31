// Optimisation problems and analysis: problems/<name>.json in a project describes a part to optimise, flat (2D) or
// solid (3D): where material may go, what stays solid or empty, supports, loads, material. @rulecad/topopt finds the
// stiffest layout, and @rulecad/fea analyses any part under the same problem's loads (an object's "analysis", run by
// cad check). The problem file is the source: a result is derived from it, cached by everything it's made from, and
// remade only when one of those changes. A name may pick a variant: lever:both. A 3D region can be a named part of
// another design in the project ({ "part": "envelope.body" }), as it's built.
import fs from '#fs';
import { env as ENV } from './env.mjs';
import path from '#path';
import crypto from '#crypto';
import os from '#os';
import zlib from '#zlib';
import { AsyncLocalStorage } from '#async-hooks';
import { host, readJson, kitFile } from './host.mjs';
import { writeCacheFile, readCacheJson, notOwn } from './cache-file.mjs';
import { wsRoot, paths, printerOf, noLinksOut } from './workspace.mjs';
import { refuseMalformed } from './schema.mjs';
import { plainName, variantName } from './names.mjs';
import { resolve, fmt } from './rules.mjs';
import { evaluateNamed } from './expressions.mjs';
import { located } from './errors.mjs';
import { positive } from './ranges.mjs';
import {
  discretise,
  optimise,
  outlines,
  surface,
  area,
  bounds,
  resultant,
  // topopt's printableDensities, by its old name here: optimised() calls it, and its code, comments and all, is part
  // of the key cached densities are kept by, so a new name there would optimise every cached problem again
  printableDensities as printable,
  refine,
  despike,
  reduce,
  undercuts,
  voids,
  grey,
  featureCells,
  thin,
  inside,
  growRegion,
} from '@rulecad/topopt';
import { islands } from '@rulecad/printcheck';
import { placeItems, jointValues } from '@rulecad/model-link';
import { turn, mul, inv } from '@rulecad/model-link/matrix';
import { section, loops, slabLevels, MESH_LIMITS } from './mesh.mjs';
import { codeOnly } from './code-text.mjs';
import { backendFor as feaBackendFor } from '#fea-threads'; // the solver's work shared over the machine's cores, on grids big enough to pay (backendFor, below, holds it to the memory cap)
import { grid as makeGrid, analyse, positions, besideHolds, jsBackend } from '@rulecad/fea';
import { isNamed } from './helpers.mjs';

const VERSION = 2;
// A module's text by its name, for the keys of the slow results below (a change to the code makes them again): a
// package's main module ('@rulecad/fea'), one of its exported paths ('@rulecad/fea/threads', '@rulecad/fea/geom': fea's
// main module imports the second, so each key that reads fea.mjs reads geom.mjs too), or one of topopt's
// modules by its file name ('@rulecad/topopt/model.mjs', read from beside its main module, as it is not exported).
// topopt by its name alone is every one of its modules, each file's name with its text: its main module only gathers
// the others, so its own text would not change with theirs
const source = (m) => {
  if (m === '@rulecad/topopt')
    return topoptModules(['topopt.mjs'])
      .map(([file, text]) => `${file}\n${text}`)
      .join('\n');
  const beside = /^(@rulecad\/topopt)\/([\w-]+\.mjs)$/.exec(m);
  return host.readText(beside ? path.join(path.dirname(kitFile(beside[1])), beside[2]) : kitFile(m)); // (through the host)
};
// topopt's modules reached from the given ones through their imports of each other (from './x.mjs'), each file's name
// with its text, in order of name
const IMPORTS_BESIDE = /^(?:import|export)\b[^;]*?\bfrom '\.\/([\w-]+\.mjs)'/gm;
function topoptModules(roots, read = source) {
  const found = new Map(),
    todo = [...roots];
  while (todo.length) {
    const file = todo.shift();
    if (found.has(file)) continue;
    const text = read(`@rulecad/topopt/${file}`);
    found.set(file, text);
    for (const [, next] of text.matchAll(IMPORTS_BESIDE)) todo.push(next);
  }
  return [...found].sort(([a], [b]) => (a < b ? -1 : 1));
}
// The modules that decide an optimisation's densities: discretise's (regions.mjs) and optimise's (optimise.mjs), and
// every module they import. topopt's draw.mjs, which only draws a result, is imported by none of them
const SOLVER = ['regions.mjs', 'optimise.mjs'];
/**
 * A module's text as the keys of cad's slow results read it: '@rulecad/topopt' is every one of topopt's modules.
 * @param {string} m a module's name ('@rulecad/fea', '@rulecad/topopt', '@rulecad/topopt/draw.mjs') @returns {string}
 */
export const moduleSource = (m) => source(m);
/**
 * The file an optimisation problem is kept in: projects/<project>/problems/<name>.json; the name must be plain.
 */
export const problemFile = (project, name) =>
  path.join(paths.project(project), 'problems', `${plainName(name, 'problem name')}.json`); // (a name from a design's file: never ../)
/**
 * Whether the project has the problem a reference names (name, or name:variant).
 */
export const hasProblem = (project, ref) => host.exists(problemFile(project, String(ref).split(':')[0]));

/**
 * A problem with every expression worked out: what @rulecad/topopt takes, with its material and settings.
 * @param {string} project @param {string} ref name, or name:variant
 */
export async function readProblem(project, ref) {
  // The problems being read above this one, each with the design it reads that is built from the next: a problem met
  // again on that chain is refused by name, since each would need the other's result before its own could be made
  const name = String(ref).split(':')[0],
    chain = reading.getStore() || [],
    key = `${project}/${name}`;
  if (chain.some((c) => c.key === key)) {
    const from = chain.slice(chain.findIndex((c) => c.key === key)),
      steps = from.map((c, i) => `${c.name} reads ${c.object}, built from ${(from[i + 1] || { name })?.name}`);
    throw new Error(
      `${name}.json: problems read each other through designs built from them: ${steps.join(', then ')}. Fix one of them to a part or anchor of a design that is not made from the others`,
    );
  }
  const link = { key, name, object: null };
  return reading.run([...chain, link], () => readOne(project, ref, link));
}
// A solid result's surface is thinned by default to within this many mm of where it was drawn: a quarter of an X1C's
// 0.42 mm print line, so the printer cannot tell. On the bracket bench's printable result it takes 75,592 triangles to
// 21,124 and 27.808 cm³ to 27.806 (35.04 g of PLA either way). "outline": { "reduce": false } keeps every triangle.
// Fewer triangles is on unless outline.reduce is false: within outline.reduce mm of the surface as drawn, closed, and no
// more overhang or tips. (Said here, not in optimised(), whose text is part of the densities key: see densityCode)
const REDUCE = 0.1;
const reading = new AsyncLocalStorage();
async function readOne(project, ref, link) {
  const [name, variant] = String(ref).split(':'),
    file = problemFile(project, name);
  variantName(variant); // (it goes into the names of the pictures and reports cad writes of the problem)
  if (!host.exists(file)) throw new Error(`no problem "${name}" (projects/${project}/problems/${name}.json)`);
  // (read against its schema first: a mistake is named by its field, not met as a JavaScript error: issue #523)
  const p = refuseMalformed(readJson(file), 'problem', path.relative(wsRoot(), file));
  if (variant && !p.variants?.[variant])
    throw new Error(
      `problem ${name} has no variant "${variant}" (variants: ${Object.keys(p.variants || {}).join(', ') || 'none'})`,
    );
  const uses = [...new Set([...(p.uses || []), p.material])];
  let values;
  try {
    ({ values } = resolve(
      { uses, variables: p.variables || {} },
      { set: variant ? p.variants[variant] : {}, project },
    ));
  } catch (e) {
    throw located(e, file, 'var');
  }
  const lookup = (n) => {
    const v = n.split('.').reduce((o, k) => (o == null ? o : o[k]), values);
    if (typeof v !== 'number')
      throw new Error(
        `${path.basename(file)}: "${n}" isn't a number here (variables: ${Object.keys(p.variables || {}).join(', ')})`,
      );
    return v;
  };
  const ev = (x) => evaluateNamed(x, lookup, Object.keys(values)),
    pt = (a) => a.map(ev),
    flat = p.thickness != null;
  // Another design in the project, built once with its defaults, for its parts and anchors. One whose default is built
  // from this very problem is refused: it would need the result before the result could be made.
  const designs = new Map();
  const design = (object, what) => {
    // (the build kept as it starts: regions are read side by side)
    if (!designs.has(object))
      designs.set(
        object,
        (async () => {
          const { build, locateIn, readObject } = await import('./design.mjs'),
            d = locateIn(project, object, `${path.basename(file)}: ${what}`);
          const own = Object.entries(readObject(d).variables || {}).find(
            ([, v]) => v.type === 'problem' && String(v.value).split(':')[0] === name,
          );
          if (own)
            throw new Error(
              `${path.basename(file)}: ${what} is on ${object}, which is built from this problem (its variable ${own[0]}): name a part or anchor of what it is fixed to instead`,
            );
          const chain = reading.getStore(); // this problem's place on the chain names the design it reads
          return reading.run([...chain.slice(0, -1), { ...link, object }], () => build(d));
        })(),
      );
    return designs.get(object);
  };
  // A named part of another design in the project, as triangles (built with its defaults)
  const parts = new Map();
  const part = async (ref) => {
    if (!parts.has(ref)) {
      const [object, partName] = ref.split('.'),
        b = await design(object, `the part "${ref}"`);
      const found = partName ? b.parts.find((q) => q.name === partName) : b.parts.find((q) => q.role !== 'support');
      if (!found)
        throw new Error(
          `${path.basename(file)}: ${object} has no part "${partName}" (parts: ${b.parts.map((q) => q.name).join(', ')})`,
        );
      parts.set(ref, found.triangles);
    }
    return parts.get(ref);
  };
  // An anchor of another design (object.anchor): where it is and its axis, in that design's frame, worked out from its
  // values as built. A region at an anchor follows the design: move the anchor, and the problem (and its result) moves.
  const anchors = new Map();
  const anchor = async (ref) => {
    if (!anchors.has(ref)) {
      const [object, a, ...more] = String(ref).split('.');
      if (!object || !a || more.length)
        throw new Error(`${path.basename(file)}: name an anchor as <object>.<anchor> (got "${ref}")`);
      const b = await design(object, `the anchor "${ref}"`),
        spec = b.object.anchors?.[a];
      if (!spec)
        throw new Error(
          `${path.basename(file)}: ${object} has no anchor "${a}" (anchors: ${Object.keys(b.object.anchors || {}).join(', ') || 'none'})`,
        );
      const its = (n) => {
          const v = n.split('.').reduce((o, k) => (o == null ? o : o[k]), b.values);
          if (typeof v !== 'number')
            throw new Error(
              `${path.basename(file)}: the anchor "${ref}" reads "${n}", which isn't one of ${object}'s numbers`,
            );
          return v;
        },
        num = (x) => evaluateNamed(x, its, Object.keys(b.values));
      // Its axis is its z, as an assembly reads it: turned by its rotate (degrees about x, then y, then z) where it has one
      const m = spec.rotate && turn(spec.rotate.map(num)),
        axis = m ? [m[2], m[6], m[10]].map((c) => (Math.abs(c) < 1e-12 ? 0 : c)) : (spec.axis || [0, 0, 1]).map(num);
      anchors.set(ref, { anchor: ref, at: (spec.at || [0, 0, 0]).map(num), axis });
    }
    return anchors.get(ref);
  };
  // The assembly the problem is placed in ("in": { "assembly", "item", "pose", "z" }): its coordinates are that item's
  // own there, as the item's design draws the result. Built once, in its pose (default the one it shows), for its
  // joints and its moving parts; the item itself, and any other made from this very problem, is drawn without a result
  // (its problem variables set to none), since the result can't be needed to place the problem it comes from.
  const fileName = path.basename(file);
  let placing = null;
  const inAssembly = (what) => {
    if (!p.in)
      throw new Error(
        `${fileName}: ${what} needs the problem placed in an assembly: "in": { "assembly": "<name>", "item": "<the item it is drawn in>" }`,
      );
    return (placing ||= (async () => {
      const { buildAssembly, assemblyPath } = await import('./assembly.mjs'),
        { locateIn, readObject } = await import('./design.mjs'),
        { byItem, insideValues, itemsIn } = await import('./inside.mjs');
      const ref = `${project}/${p.in.assembly}`;
      if (!host.exists(assemblyPath(ref)))
        throw new Error(
          `${fileName}: no assembly "${p.in.assembly}" to place the problem in (projects/${project}/assemblies/${p.in.assembly}.json)`,
        );
      // The variables that pick this problem, each by its whole name (plate.outline, or arm.plate.outline in an item that
      // is itself an assembly), with what each item is given: values by whole name, from the assembly outside it
      const picking = (items, given, within = []) =>
        items.flatMap((it) => {
          if (it.assembly) {
            const inner = within.includes(it.assembly) ? null : itemsIn(project, String(it.assembly)), // (one that holds itself: the build says so)
              its = Object.entries(given).filter(([k]) => k.startsWith(`${it.id}.`));
            if (!inner) return [];
            const sets = {
              ...insideValues(it.set, `item ${it.id}: set`),
              ...Object.fromEntries(its.map(([k, v]) => [k.slice(it.id.length + 1), v])),
            };
            return picking(inner, sets, [...within, it.assembly]).map((n) => `${it.id}.${n}`);
          }
          if (typeof it.object !== 'string') return [];
          let vars = {};
          try {
            vars = readObject(locateIn(project, it.object.split(/[:@]/)[0])).variables || {};
          } catch {
            return [];
          }
          return Object.entries(vars)
            .filter(
              ([k, v]) =>
                v.type === 'problem' &&
                ((!within.length && it.id === p.in.item) ||
                  String(given[`${it.id}.${k}`] ?? it.set?.[k] ?? v.value).split(':')[0] === name),
            )
            .map(([k]) => `${it.id}.${k}`);
        });
      const items = readJson(assemblyPath(ref)).items || [],
        overrides = byItem(Object.fromEntries(picking(items, {}).map((n) => [n, 'none'])));
      const chain = reading.getStore();
      const s = await reading.run([...chain.slice(0, -1), { ...link, object: `the assembly ${p.in.assembly}` }], () =>
        buildAssembly(ref, [], overrides, { pose: p.in.pose, onePose: true }),
      );
      const k = s.motion.items.findIndex((x) => x[0] === p.in.item);
      if (k < 0)
        throw new Error(
          `${fileName}: ${p.in.assembly} has no item "${p.in.item}" (items: ${s.motion.items.map((x) => x[0]).join(', ')})`,
        );
      return { s, k, W0: placeItems(s.motion, s.jointValues) };
    })());
  };
  // A joint of that assembly, where it is in the item's frame: the joint's anchor on the item when the item is one of
  // its ends (the same in every pose), else the parent's anchor as the pose places it. Its axis is the anchor's z.
  const joints = new Map(),
    clean = (c) => (Math.abs(c) < 1e-9 ? 0 : round(c, 9));
  const jointAt = async (id) => {
    if (!joints.has(id)) {
      const { s, k, W0 } = await inAssembly(`the joint "${id}"`),
        j = s.motion.joints.find((x) => x.id === id);
      if (!j)
        throw new Error(
          `${fileName}: ${p.in.assembly} has no joint "${id}" (joints: ${s.motion.joints.map((x) => x.id).join(', ') || 'none'})`,
        );
      const F =
        j.child === k ? j.b : j.parent === k ? j.a : mul(inv(W0[k]), j.parent < 0 ? j.a : mul(W0[j.parent], j.a));
      joints.set(id, { joint: id, at: [F[3], F[7], F[11]].map(clean), axis: [F[2], F[6], F[10]].map(clean) });
    }
    return joints.get(id);
  };
  // A part of the assembly swept through a joint's range, as regions to keep clear: the part at each step, in the
  // item's frame (the other joints held at the pose). Steps by default so no point of it moves more than half a cell
  // between two (its travel measured in 32 pieces of the range). In a flat problem, each step is all of the part that
  // lies within the plate's thickness (about in.z, default half its thickness, a plate drawn up from z 0): its sections
  // at heights close enough that, together, they cover it to half a cell, each distinct one a region. A part dipping
  // into the plate's top or bottom is kept clear; one only passing over or under it, or touching a face, is not.
  const sweeps = [];
  const swept = async (r) => {
    const { s, k, W0 } = await inAssembly(`the sweep of "${r.sweep}"`),
      item = p.in.item,
      cell = ev(p.cell);
    const moving = s.parts.filter((q) => isNamed(q, r.sweep));
    if (!moving.length)
      throw new Error(
        `${fileName}: ${p.in.assembly} has no item or part "${r.sweep}" to sweep (items: ${s.motion.items.map((x) => x[0]).join(', ')})`,
      );
    if (moving.some((q) => (q.moves ?? q.item) === item))
      throw new Error(
        `${fileName}: "${r.sweep}" is ${item} itself, the item this problem is in: sweep a part that moves against it`,
      );
    const free = s.motion.joints.filter((j) => !j.follow && j.dofs.length),
      through = [r.through ?? []].flat();
    if (!through.length)
      throw new Error(
        `${fileName}: the sweep of "${r.sweep}" needs the joint it moves through: "through": "<joint>" (joints: ${free.map((j) => j.id).join(', ') || 'none'})`,
      );
    const apply = (M, [x, y, z]) => [
      M[0] * x + M[1] * y + M[2] * z + M[3],
      M[4] * x + M[5] * y + M[6] * z + M[7],
      M[8] * x + M[9] * y + M[10] * z + M[11],
    ];
    const idx = moving.map((q) => s.motion.items.findIndex((x) => x[0] === (q.moves ?? q.item)));
    const local = moving.map((q, i) => {
      const L = inv(W0[idx[i]]);
      return q.triangles.map((t) => t.map((v) => apply(L, v)));
    }); // each in its own item's frame
    const sample = local.map((tris) => {
      const v = tris.flat(),
        n = Math.ceil(v.length / 400);
      return v.filter((_, i) => i % n === 0);
    }); // (no more than about 400 points a part)
    const held = Object.fromEntries(
      Object.entries(s.jointValues).filter(([id]) => !s.motion.joints.find((x) => x.id === id).follow),
    );
    const z = flat ? (p.in.z != null ? ev(p.in.z) : ev(p.thickness) / 2) : null,
      zlo = flat ? z - ev(p.thickness) / 2 : null,
      zhi = flat ? z + ev(p.thickness) / 2 : null,
      out = [];
    for (const id of through) {
      const j = free.find((x) => x.id === id);
      if (!j)
        throw new Error(
          `${fileName}: ${p.in.assembly} has no joint "${id}" that moves on its own to sweep "${r.sweep}" through (joints: ${free.map((x) => x.id).join(', ') || 'none'})`,
        );
      j.dofs.forEach(([lo, hi], d) => {
        const at = (v) => {
          const W = placeItems(
              s.motion,
              jointValues(s.motion, { ...held, [id]: held[id].map((x, i) => (i === d ? v : x)) }),
            ),
            T = inv(W[k]);
          return idx.map((m) => mul(T, W[m]));
        };
        let travel = 0,
          before = at(lo).map((M, m) => sample[m].map((v) => apply(M, v)));
        for (let i = 1; i <= 32; i++) {
          const now = at(lo + ((hi - lo) * i) / 32).map((M, m) => sample[m].map((v) => apply(M, v)));
          travel += Math.max(
            0,
            ...now.flatMap((pts, m) => pts.map((q, n) => Math.hypot(...q.map((c, a) => c - before[m][n][a])))),
          );
          before = now;
        }
        const what = `${id}${j.dofs.length > 1 ? ` (its value ${d + 1})` : ''}`;
        if (!(travel > 1e-6))
          throw new Error(
            `${fileName}: ${what} doesn't move "${r.sweep}" against ${item} (from ${round(lo)} to ${round(hi)}): sweep it through a joint between them`,
          );
        const steps = r.steps ?? Math.max(1, Math.ceil((2 * travel) / cell));
        if (r.steps == null && steps > 360)
          throw new Error(
            `${fileName}: sweeping "${r.sweep}" through ${what} would take ${steps} steps on ${cell} mm cells (its farthest point travels ${round(travel, 1)} mm): give the sweep its steps, or larger cells`,
          );
        let made = 0;
        for (let i = 0; i <= steps; i++) {
          const v = lo + ((hi - lo) * i) / steps,
            Ms = at(v);
          for (const [m, tris] of local.entries()) {
            const moved = tris.map((t) => t.map((q) => apply(Ms[m], q).map(clean)));
            if (!flat) {
              out.push({ triangles: moved, sweep: r.sweep, joint: id, value: round(v, 6) });
              made++;
              continue;
            }
            // Each section's outlines, each a ring turned solid on its left (an outline counter-clockwise, a hole in it
            // clockwise), for the design to cut exactly (rings); and for the solver one polygon of them all, each closed and
            // back to the first one's start, so a point is inside where it is inside an odd number of them (a hole in the
            // part stays open) and the joins cancel out. A point within 0.001 mm of the line through its neighbours (where a face's diagonal is
            // cut, or a boolean left a sliver) is dropped, and a section whose corners all lie within 0.01 mm of one already taken at this step is left out.
            const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9,
              kept = [];
            const off = (q, a, b) => {
              const d = [b[0] - a[0], b[1] - a[1]],
                L = Math.hypot(...d);
              return L < 1e-12
                ? Math.hypot(q[0] - a[0], q[1] - a[1])
                : Math.abs(d[0] * (q[1] - a[1]) - d[1] * (q[0] - a[0])) / L;
            };
            const straight = (ring) => {
              const l = [...ring];
              for (let n = 0; n < l.length && l.length > 3;)
                if (off(l[n], l[(n + l.length - 1) % l.length], l[(n + 1) % l.length]) < 1e-3) {
                  l.splice(n, 1);
                  n = Math.max(0, n - 1);
                } else n++;
              return l;
            };
            for (const h of slabLevels(moved, zlo, zhi, cell)) {
              const rings = loops(section(moved, 2, h))
                .map((l) => straight((same(l[0], l.at(-1)) ? l.slice(0, -1) : l).map((q) => q.map(clean))))
                .filter((l) => l.length >= 3);
              if (!rings.length) continue;
              const within = (q, P) => {
                let c = false;
                for (let a = 0, b = P.length - 1; a < P.length; b = a++)
                  if (
                    P[a][1] > q[1] !== P[b][1] > q[1] &&
                    q[0] < ((P[b][0] - P[a][0]) * (q[1] - P[a][1])) / (P[b][1] - P[a][1]) + P[a][0]
                  )
                    c = !c;
                return c;
              };
              const turned = rings.map((l, n) => {
                const depth = rings.filter((o, m) => m !== n && within(l[0], o)).length,
                  ccw =
                    l.reduce((t, q, a) => t + q[0] * l[(a + 1) % l.length][1] - l[(a + 1) % l.length][0] * q[1], 0) > 0;
                return ccw === (depth % 2 === 0) ? l : [...l].reverse();
              });
              const near = (l, o) =>
                l.length === o.length && l.every((q) => o.some((w) => Math.hypot(q[0] - w[0], q[1] - w[1]) < 0.01));
              if (kept.some((k) => k.length === turned.length && turned.every((l) => k.some((o) => near(l, o)))))
                continue;
              kept.push(turned);
              const start = turned[0][0],
                points = turned.flatMap((l, n) => [...l, l[0], ...(n ? [start] : [])]);
              out.push({ points, rings: turned, sweep: r.sweep, joint: id, value: round(v, 6) });
              made++;
            }
          }
        }
        sweeps.push({ sweep: r.sweep, through: what, from: round(lo, 6), to: round(hi, 6), steps, regions: made });
      });
    }
    if (!out.length)
      throw new Error(
        `${fileName}: "${r.sweep}" never reaches into the plate (z ${round(zlo)} to ${round(zhi)} mm in ${item}) through ${through.join(', ')}: nothing to keep clear there (set in.z, the plate's middle, if it lies elsewhere)`,
      );
    return out;
  };
  // The build direction: a direction ('+z'), or a variable holding one
  const overhang = p.overhang ? (typeof values[p.overhang] === 'string' ? values[p.overhang] : p.overhang) : null;
  // The sides it is milled from, and a one-way mould's draw, likewise: or a variable holding them ('+z', '+z +x', or
  // 'none': not milled, not cast), so a variant can switch the process
  const named = (v) => (typeof v === 'string' && typeof values[v] === 'string' ? values[v] : v);
  const millSides = (() => {
    const v = named(p.mill);
    if (typeof v !== 'string') return v;
    const list = v
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    return v === 'none' ? null : list.length > 1 ? list : v;
  })();
  const castWay = (() => {
    const v = named(p.cast);
    return v === 'none' ? null : v;
  })();
  // A teardrop's point: a direction, or up or down the build direction (+z, as drawn, when it's free)
  const point = (t) => {
    const up = overhang && overhang !== 'none' ? overhang : '+z';
    return t === 'up' ? up : t === 'down' ? (up[0] === '-' ? '+' : '-') + up[1] : t;
  };
  const region = async (r) => {
    if (r.sweep != null)
      throw new Error(
        `${path.basename(file)}: a swept part ("${r.sweep}") is a region to keep clear: put it under avoid`,
      );
    if (r.anchor || r.joint) {
      // at an anchor, or an assembly's joint: its place (x and y in a flat problem), and a cylinder along its axis unless it names one
      const kind = r.anchor ? 'anchor' : 'joint',
        named = `the ${kind} "${r.anchor || r.joint}"`;
      if (r.anchor && r.joint)
        throw new Error(
          `${path.basename(file)}: a region is at an anchor or at a joint, not both ("${r.anchor}", "${r.joint}")`,
        );
      if (r.at)
        throw new Error(
          `${path.basename(file)}: a region at an ${kind} ("${r.anchor || r.joint}") takes no at: the ${kind} places it`,
        );
      const a = r.anchor ? await anchor(r.anchor) : await jointAt(r.joint),
        along = a.axis.map((c) => Math.abs(c) > 1e-9);
      if (r.length != null && !r.axis && along.filter(Boolean).length !== 1)
        throw new Error(
          `${path.basename(file)}: ${named} points along [${a.axis.map((c) => round(c, 3)).join(', ')}], not along x, y or z: give the cylinder an axis`,
        );
      return region({
        ...r,
        anchor: undefined,
        joint: undefined,
        at: flat ? a.at.slice(0, 2) : a.at,
        ...(r.length != null && !r.axis ? { axis: 'xyz'[along.indexOf(true)] } : {}),
      });
    }
    if (r.part) {
      // with where it is (its box's centre), for a load's or support's resultant
      const triangles = await part(r.part),
        lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity];
      for (const t of triangles)
        for (const q of t)
          for (let a = 0; a < 3; a++) {
            lo[a] = Math.min(lo[a], q[a]);
            hi[a] = Math.max(hi[a], q[a]);
          }
      const at = lo.map((x, a) => (x + hi[a]) / 2);
      return flat ? { triangles, part: r.part, at: at.slice(0, 2), flat: true } : { triangles, part: r.part, at }; // flat: its section halfway up
    }
    if (r.points) return { points: r.points.map(pt) };
    if (r.size) return { at: pt(r.at), size: r.size.map(ev) };
    if (r.length != null) {
      const axis = r.axis || 'z',
        t = r.teardrop && point(r.teardrop);
      return { at: pt(r.at), r: ev(r.r), length: ev(r.length), axis, ...(t && t[1] !== axis ? { teardrop: t } : {}) };
    } // along its axis, a teardrop has no point
    return { at: pt(r.at), ...(r.r != null ? { r: ev(r.r) } : {}) };
  };
  const regions = (list) => Promise.all([list || []].flat().map(region));
  const m = values[p.material];
  if (typeof m?.modulus !== 'number' || typeof m?.poisson !== 'number')
    throw new Error(`material ${p.material}: its rule set needs modulus (MPa) and poisson`);
  // The filter's radius is about the thinnest member: a cell and a half unless the problem gives one, and never under two
  // of the printer's lines, the thinnest wall it lays solid (so it only binds on cells under 0.56 mm on a 0.42 mm line)
  const printer = printerOf(project),
    line = printer ? resolve({ uses: [printer] }).values[printer]?.line : null,
    lines = typeof line === 'number' ? 2 * line : 0;
  const space = await regions(p.space),
    dim = flat
      ? 2
      : space[0].triangles || space[0].length != null || (space[0].size || space[0].at)?.length === 3
        ? 3
        : 2;
  const problem = {
    space,
    keep: await regions(p.keep),
    avoid: (
      await Promise.all([p.avoid || []].flat().map(async (r) => (r.sweep != null ? swept(r) : [await region(r)])))
    ).flat(),
    supports: await Promise.all(
      p.supports.map(async (s) => ({ ...(await region(s)), fix: s.fix || 'xyz'.slice(0, dim) })),
    ),
    loads: await Promise.all(
      p.loads.map(async (l) => ({ ...(await region(l)), force: pt(l.force), case: l.case || 'load' })),
    ),
    cases: Object.fromEntries(Object.entries(p.cases || {}).map(([k, w]) => [k, ev(w)])),
    material: { E: m.modulus, nu: m.poisson },
    ...(dim === 2 ? { thickness: ev(p.thickness) } : {}),
    cell: ev(p.cell),
    ...(p.volume != null ? { volume: ev(p.volume) } : {}),
    ...(p.stress != null ? { stress: ev(p.stress) } : {}),
    ...(p.strain != null ? { strain: ev(p.strain) } : {}),
    ...(p.robust ? { robust: true } : {}),
    ...(p.filter != null ? { filter: ev(p.filter) } : lines > ev(p.cell) * 1.5 ? { filter: lines } : {}),
    ...(p.penal != null ? { penal: ev(p.penal) } : {}),
    ...(p.projection != null ? { projection: p.projection } : {}),
    ...(p.steps != null ? { steps: p.steps } : {}),
    ...(overhang && overhang !== 'none' ? { overhang } : {}),
    // How it's made other than printed: milled from a side, cast in a mould; symmetric, extruded (topopt's filters)
    ...(millSides ? { mill: millSides } : {}),
    ...(castWay
      ? {
          cast:
            typeof castWay === 'string'
              ? castWay
              : { draw: castWay.draw, ...(castWay.parting != null ? { parting: ev(castWay.parting) } : {}) },
        }
      : {}),
    // (a tool or draft with the process switched off by its variable is left out with it; one with no such process
    // at all goes on, for topopt to refuse by name)
    ...(p.tool != null && (millSides || !p.mill) ? { tool: ev(p.tool) } : {}),
    ...(p.draft != null && (castWay || !p.cast) ? { draft: ev(p.draft) } : {}),
    ...(p.voids === 'prevented' ? { voids: 'prevented' } : {}),
    ...(p.feature != null ? { feature: ev(p.feature) } : {}),
    ...(p.symmetry ? { symmetry: p.symmetry } : {}),
    ...(p.extrude ? { extrude: p.extrude } : {}),
    // A mechanism: where the output should move, along one axis, against a spring; a spring the input pushes against
    ...(p.output
      ? {
          output: {
            ...(await region(p.output)),
            direction: pt(p.output.direction),
            ...(p.output.spring != null ? { spring: ev(p.output.spring) } : {}),
          },
        }
      : {}),
    ...(p.input_spring != null ? { input_spring: ev(p.input_spring) } : {}),
  };
  if (dim === 2 && !(problem.thickness > 0))
    throw new Error(`${path.basename(file)}: a flat (2D) problem needs a thickness`);
  problemFigures(problem, p, path.relative(wsRoot(), file), dim);
  const outline = {
    smooth: p.outline?.smooth ?? 4,
    minArea: p.outline?.min_area != null ? ev(p.outline.min_area) : problem.cell ** 2 * 2,
    fine: p.outline?.fine != null ? ev(p.outline.fine) : 1.25,
    ...(dim === 3 && p.outline?.reduce !== false
      ? { reduce: p.outline?.reduce != null ? ev(p.outline.reduce) : REDUCE }
      : {}),
  }; // fine: the cells a printable solid is cleaned and drawn on, mm (its own cells if smaller)
  // A printable solid's surface is kept within the printer's overhang limit too (smoothing can tip faces past it)
  // (outline.tip: faces the smoothing left steeper than the limit are tipped back to it too; off unless asked, since
  // tipped corners leave dips that slice as islands, and the layers step out no further for it)
  if (dim === 3 && problem.overhang) {
    const n = printerOf(project),
      pr = resolve({ uses: [n] }).values[n];
    outline.overhang = {
      up: problem.overhang,
      angle: pr?.overhang ?? 45,
      bridge: pr?.bridge ?? 5,
      layer: pr?.layer ?? 0.2,
      line: pr?.line ?? 0.42,
      ...(p.outline?.tip ? { tip: true } : {}),
    };
    problem.bridge = outline.overhang.bridge;
  } // (the optimiser bridges half that)
  // What the result is made from, for cad why: the rule sets, the problem's own values, the parts and anchors of other
  // designs it reads, and where its filter came from
  const inputs = {
    uses,
    variables: Object.fromEntries(Object.keys(p.variables || {}).map((k) => [k, values[k]])),
    ...(variant ? { set: p.variants[variant] } : {}),
    parts: [...parts.keys()].sort(),
    ...(p.in
      ? {
          assembly: {
            name: p.in.assembly,
            item: p.in.item,
            pose: placing ? (await placing).s.pose : (p.in.pose ?? null),
            joints: [...joints.values()]
              .sort((a, b) => (a.joint < b.joint ? -1 : 1))
              .map(({ joint: j, at }) => ({ joint: j, at: at.map((c) => round(c, 4)) })),
            sweeps,
          },
        }
      : {}),
    anchors: [...anchors.values()]
      .sort((a, b) => (a.anchor < b.anchor ? -1 : 1))
      .map(({ anchor: a, at }) => ({ anchor: a, at: at.map((c) => round(c, 4)) })),
    filter:
      p.filter != null
        ? { value: problem.filter, from: `the problem: ${p.filter}` }
        : problem.filter
          ? { value: problem.filter, from: `two of ${printer}'s lines (2 × ${line} mm), more than a cell and a half` }
          : { value: round(problem.cell * 1.5), from: 'a cell and a half' },
  };
  return {
    ref,
    name,
    variant,
    file,
    dim,
    title: p.title || name,
    material: { name: p.material, ...m },
    problem,
    outline,
    critical: !!p.critical,
    inputs,
    voids: p.voids || 'allowed',
  };
}

// A problem's figures held to sense once they are read, each refused by its file and field (issue #524): a cell no
// larger than the space (a 500 mm cell on a 60 mm space gave "cell 0's stiffness is NaN"), a force on each load that
// pushes some way (a force of [0, 0] gave the same), and a stress or strain limit above 0 (a stress of 0 was taken
// for no limit, and the problem then asked for a volume it did not need). Expressions come here as numbers
function problemFigures(problem, p, where, dim) {
  positive(problem.cell, where, 'cell', "the side of the grid's cells", 'mm');
  const all = problem.space.map(bounds),
    sides = [...Array(dim).keys()].map(
      (a) => Math.max(...all.map((b) => b[dim + a])) - Math.min(...all.map((b) => b[a])),
    ),
    least = Math.min(...sides);
  if (problem.cell > least)
    throw new Error(
      `${where}: "cell" is ${problem.cell} mm, more than the space is across (${sides.map((x) => fmt(x)).join(' by ')} mm): the space would be less than a cell. Give a cell a fraction of ${fmt(least)} mm`,
    );
  problem.loads.forEach((l, i) => {
    if (!l.force.every(Number.isFinite) || !l.force.some((c) => c !== 0))
      throw new Error(
        `${where}: "loads[${i}].force" is the force on it in N, one figure along each axis, not all naught (got [${l.force.join(', ')}])`,
      );
  });
  if (p.stress != null) positive(problem.stress, where, 'stress', 'the most stress allowed in any cell', 'MPa');
  if (p.strain != null) positive(problem.strain, where, 'strain', 'the most strain allowed, a share of the length');
}

/**
 * The optimised layout for a problem, from the cache when nothing it depends on has changed. A 2D result has outlines
 * (closed loops in mm); a 3D one has a mesh ({ vertices, faces }, a closed surface in mm).
 * @param {string} project @param {string} ref
 * @param {{ onStep?: Function, onRun?: (why: string) => void, fresh?: boolean }} [options] fresh: run it even if it's cached;
 *   onRun: called once if it has to optimise, with why (no result yet, or the solver has changed since the last one)
 */
// Nodes no cell that may be solid touches (the grid's corners outside a shaped space, the inside of avoided pockets)
// are held: at the void's near-nothing stiffness they are what the solver crawls through, and they carry no material
function holdEmpty(spec) {
  const g = makeGrid(spec.grid),
    dim = spec.grid.nz ? 3 : 2,
    corners = 1 << dim,
    on = new Uint8Array(g.nodes);
  for (let e = 0; e < g.cells; e++)
    if (spec.passive[e] >= 0) for (let k = 0; k < corners; k++) on[g.edof[e * g.cellDofs + dim * k] / dim] = 1;
  for (let m = 0; m < g.nodes; m++) if (!on[m]) for (let a = 0; a < dim; a++) spec.fixed[dim * m + a] = 1;
  return spec;
}
// How a result is made, and what that process can't make in it: for a milled or cast part, the cells a tool or mould
// half could not reach (undercuts, none by construction unless an avoid region or the space's own shape leaves material between a cell and its side), how grey it is; where enclosed voids are
// refused or prevented (a powder bed print, a trapped core), each void left with its volume (mm³, or mm² in 2D) and
// where it is, and with prevented that they were
function made(r, spec, density) {
  const p = r.problem,
    out = {};
  if (p.mill || p.cast) {
    const c = spec.cast,
      from = p.mill || (typeof c === 'string' ? c : c.draw),
      tool = p.tool ? p.tool / spec.grid.h : undefined;
    const u = undercuts(spec.grid, density, {
      from,
      ...(c && typeof c === 'object' ? { parting: c.parting } : {}),
      ...(p.draft ? { draft: p.draft } : {}),
    });
    // With a tool's size: the cells it can't get its end into besides, in the design (none, by construction) and in
    // avoid regions (a hole narrower than the tool: drilled, or a smaller tool)
    if (tool) {
      const hidden = new Set(u.cells),
        narrow = undercuts(spec.grid, density, { from, tool }).cells.filter((e) => !hidden.has(e));
      out.narrow = {
        design: narrow.filter((e) => spec.passive[e] === 0).length,
        avoided: narrow.filter((e) => spec.passive[e] === -1).length,
      };
    }
    // (a draft at the grid: a step out every whole number of layers in 1 / tan, so the angle made is atan of one over it)
    const every = p.draft ? Math.max(1, Math.floor(1 / Math.tan((p.draft * Math.PI) / 180) + 1e-9)) : 0;
    out.process = p.mill
      ? { mill: p.mill, ...(p.tool ? { tool: p.tool } : {}) }
      : {
          cast: typeof c === 'string' ? c : { draw: c.draw, parting: round(c.at, 3) },
          ...(every ? { draft: p.draft, every, made: round((Math.atan(1 / every) * 180) / Math.PI, 2) } : {}),
        };
    out.undercuts = u.count;
  }
  if (p.symmetry) out.symmetry = p.symmetry;
  if (p.extrude) out.extrude = p.extrude;
  // How grey it came out, for every result: a process or a tie can leave no clear part (a 2D section milled from its
  // side), and a stress-limited run that did not sharpen leaves a blurred part whose peak stress is not the drawn one's
  out.grey = round(grey(density, spec.passive), 3);
  if (r.voids === 'refused' || r.voids === 'prevented')
    out.voids = voids(spec.grid, density, { origin: spec.origin }).map((v) => ({
      volume: round(v.volume, 3),
      at: v.at.map((x) => round(x, 3)),
    }));
  if (r.voids === 'prevented') out.vented = true;
  // The thinnest member asked: the ball's radius on the grid, the width it holds members to (a cell, where the grid
  // already does), and the solid cells left in members narrower (or on a square outside corner)
  if (p.feature != null) {
    const h = spec.grid.h,
      cells = featureCells(p.feature, h);
    out.feature = {
      asked: p.feature,
      cells,
      holds: round((2 * cells + 1) * h, 3),
      thin: cells ? thin(spec.grid, density, { radius: cells }).count : 0,
    };
  }
  return out;
}
const digest = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
/**
 * Throws (code workspace.outside, naming the link) where the kept results optimised() reads (.cache/optimise,
 * .cache/densities) hold a link out of the workspace: a cloned workspace may carry a .cache/ of its own. Called before
 * optimised(), as its own text is part of the densities key (densityCode).
 */
export const ownResults = () => noLinksOut([paths.cache('optimise'), paths.cache('densities')]);
/**
 * The code an optimisation's densities are made by, each piece by name: this file's VERSION, topopt's solver (each of
 * its modules that decide the densities, by file name: regions.mjs and optimise.mjs and every module they import,
 * cache-salts.test.mjs holds it so), the FE's code and its threads backend (the solver's products), the geometry and
 * small solves both of those take from @rulecad/fea/geom (regions.mjs's point in a polygon, mma.mjs's and fea.mjs's
 * small solves), and cad's own code
 * that readies the problem for the solver (holdEmpty, and optimised, which calls it). Drawing a shape from the
 * densities (topopt's draw.mjs) is not in it. Each is the code without its comment lines and blank lines (codeOnly),
 * so rewording a comment keeps the densities, and any change to the code optimises again.
 * @param {(module: string) => string} [read] reads a module's text by its name, as '@rulecad/fea' or
 *   '@rulecad/topopt/model.mjs' (tests read an edited copy)
 * @returns {{ version: number, solver: string, fea: string, threads: string, geom: string, cad: string }}
 */
export const densityCode = (read = source) => ({
  version: VERSION,
  solver: topoptModules(SOLVER, read)
    .map(([file, text]) => `${file}\n${codeOnly(text)}`)
    .join('\n'),
  fea: codeOnly(read('@rulecad/fea')),
  threads: codeOnly(read('@rulecad/fea/threads')),
  geom: codeOnly(read('@rulecad/fea/geom')),
  cad: codeOnly(`${holdEmpty.toString()}\n${optimised.toString()}`),
});
/**
 * The key an optimisation's densities are kept by (.cache/densities/<key>.json): the problem and every piece of
 * densityCode (cad's own share is holdEmpty and optimised, which readies the problem and calls the solver with its
 * settings), so a change to any of them optimises again, in this checkout or in another commit's copy that shares
 * the folder (scripts/dimension-diff.mjs). With a mark, "kept 1", since each kept file began with the line that vouches
 * for it (cache-file.mjs sealKept): an older cad, which would take that file for spoiled and write its own over it, keeps
 * its densities under another name, so the two never undo each other's in a folder they share (the dimension diff's
 * base commit and the one under test).
 * @param {object} problem readProblem's problem @param {ReturnType<typeof densityCode>} [code] @returns {string}
 */
export const densitiesKey = (problem, code = densityCode()) =>
  digest(['kept 1', code.version, problem, code.solver, code.fea, code.threads, code.geom, code.cad]);

// ---------- results shipped with a project (issue #520) ----------
// A first `cad check` of a solid part spent minutes optimising it (the showcase's twisted tube over eight). So a project
// may carry its problems' densities in a folder of its own, results/<problem>.json (results/<problem>.<variant>.json
// for a variant), made by scripts/shipped-results.mjs. They are kept by the problem as read (readProblem: every value
// worked out, the rule sets' figures in it) and by SOLVER_VERSION, which a person raises, not by the code's text as
// .cache/densities is: so an edit to the solver that leaves its answers as they were keeps them, and a fresh copy of
// the examples checks in seconds. Raise SOLVER_VERSION when a change to topopt's solver, the finite elements or cad's
// share (holdEmpty, optimised) changes what a problem's densities come out as, and run the script:
// packages/cad/test/shipped-results.test.mjs fails until every shipped file is made again. A file holds the shape drawn
// from its densities too (drawing a solid takes half a minute more), kept by the problem and how it is drawn (its
// outline settings): the same test draws the twisted tube's again and fails when this cad draws it otherwise, and a
// shape drawn with other settings is drawn again here from the densities.
// A shipped file comes with the workspace, from whoever handed it over, like a .cache/ folder (issue #708): it is read
// only when it is a plain file (no link on its way from the workspace), no bigger than SHIPPED_MOST, reads as one, is for
// this solver version and this very problem, and its densities are one figure from 0 to 1 for each cell of the
// problem's grid. Otherwise it is passed over, the run says why, and the result is made here as if it were not there.
// What it holds is then the problem's result: the drawing and the checks of the part run on it as on one made here.
/**
 * The solver version a project's shipped results are made by: raised by hand when the solver's answers change.
 */
export const SOLVER_VERSION = 1;
/** The largest shipped results file read, in bytes: the showcase's are a few hundred kilobytes. */
export const SHIPPED_MOST = 8 * 1024 * 1024;
const SHIPPED_KIND = 'rulecad optimisation result';
/**
 * The key a problem's shipped result is kept by: the problem as read, and the solver version.
 * @param {object} problem readProblem's problem @param {number} [version] @returns {string}
 */
export const shippedKey = (problem, version = SOLVER_VERSION) => digest(['shipped', version, problem]);
/**
 * Where a project's shipped result for a problem is: results/<name>.json, or results/<name>.<variant>.json; null for
 * a variant whose name is not a plain word (it could not name a file there).
 * @param {string} project @param {string} ref name, or name:variant @returns {string | null}
 */
export function shippedFile(project, ref) {
  const [name, variant] = String(ref).split(':');
  if (variant != null && !/^[\w-]+$/.test(variant)) return null;
  return path.join(
    paths.project(project),
    'results',
    `${plainName(name, 'problem name')}${variant != null ? `.${variant}` : ''}.json`,
  );
}
// The fields of an optimisation's result besides its densities a shipped file may hold, each held to its kind (a
// field it does not know, a mechanism's or a stress limit's, is refused: the script makes none of them yet)
const finite = (x) => typeof x === 'number' && Number.isFinite(x),
  fraction = (x) => finite(x) && x >= 0 && x <= 1;
const RESULT_FIELDS = {
  compliance: finite,
  volume: fraction,
  grey: fraction,
  unsupported: fraction,
  steps: (x) => Number.isInteger(x) && x >= 0 && x <= 1e6,
  converged: (x) => typeof x === 'boolean',
  seconds: (x) => finite(x) && x >= 0,
  history: (x) => Array.isArray(x) && x.length <= 1e6 && x.every(finite),
  warnings: (x) => Array.isArray(x) && x.length <= 100 && x.every((w) => typeof w === 'string' && w.length <= 2000),
  cases: (x) =>
    Array.isArray(x) &&
    x.length <= 1000 &&
    x.every(
      (c) =>
        c &&
        typeof c === 'object' &&
        !Array.isArray(c) &&
        typeof c.name === 'string' &&
        Object.entries(c).every(([k, v]) => k === 'name' || finite(v) || v === null),
    ),
};
const NEEDED = ['compliance', 'volume', 'steps', 'converged', 'cases'];
// A problem whose result holds more than RESULT_FIELDS (a stress or strain limit's report, a mechanism's travel): never
// shipped, as a file without those would read as a result that was never held to them
const limited = (problem) => problem.stress != null || problem.strain != null || problem.output != null;
// The shape drawn from the densities, as optimised() makes it (a solid's surface, a flat part's outlines, and what the
// drawing did), each field held to its kind
const count = (x) => Number.isInteger(x) && x >= 0,
  point = (n) => (q) => Array.isArray(q) && q.length === n && q.every(finite),
  listOf = (most, each) => (x) => Array.isArray(x) && x.length <= most && x.every(each);
// (no more triangles, or corners, than cad reads from a mesh file, MESH_LIMITS: a drawing of the kit's parts makes some
// tens of thousands, and a small file that unpacks to millions would hold a check for many minutes)
const DRAWN_FIELDS = {
  3: {
    mesh: (m) =>
      m &&
      typeof m === 'object' &&
      Object.keys(m).length === 2 &&
      listOf(MESH_LIMITS.triangles, point(3))(m.vertices) &&
      listOf(
        MESH_LIMITS.triangles,
        (f) => Array.isArray(f) && f.length === 3 && f.every((i) => count(i) && i < m.vertices.length),
      )(m.faces),
    solid: finite,
    iso: fraction,
    reduced: (x) =>
      x &&
      typeof x === 'object' &&
      count(x.before) &&
      count(x.after) &&
      finite(x.tolerance) &&
      Object.keys(x).length === 3,
    dropped: listOf(1e5, finite),
    emptied: count,
    cleared: count,
  },
  2: {
    outlines: (x) =>
      listOf(1e5, listOf(MESH_LIMITS.triangles, point(2)))(x) &&
      x.reduce((n, l) => n + l.length, 0) <= MESH_LIMITS.triangles,
    area: finite,
  },
};
const DRAWN_NEEDED = { 3: ['mesh', 'solid', 'iso'], 2: ['outlines', 'area'] };
// Densities as a shipped file holds them: each cell's figure in 65,535ths (to within 0.00001 of the solver's), two
// bytes each, little end first, deflated, in base64; the shape as JSON, deflated, in base64
const LEVELS = 65535,
  DRAWN_MOST = 64 * 1048576; // (the most a shipped shape unpacks to, in bytes)
const pack = (bytes) => zlib.deflateRawSync(bytes, { level: 9 }).toString('base64');
/**
 * The key a shipped shape is kept by: the problem as read, how its shape is drawn (the outline's settings, voids)
 * and the solver version. The drawing's code is not in it: shipped-results.test.mjs draws the twisted tube's again
 * from its shipped densities, and fails when this cad draws it otherwise.
 * @param {{ problem: object, outline: object, voids: string }} r readProblem's result @returns {string}
 */
export const drawnKey = (r) => digest(['shipped shape', SOLVER_VERSION, r.problem, r.outline, r.voids]);
// The drawn shape's fields of an optimised() result
const drawnOf = (result) =>
  Object.fromEntries(Object.keys(DRAWN_FIELDS[result.dim]).flatMap((k) => (k in result ? [[k, result[k]]] : [])));
/**
 * A problem's result as a shipped file holds it (scripts/shipped-results.mjs writes it to results/): the solver
 * version and the key, the grid, the result's figures and its densities, packed; and, with `drawn`, the shape drawn
 * from those densities as unpacked (an optimised() result made from them), so a check need not draw it again.
 * @param {string} ref @param {{ problem: object, outline: object, voids: string }} r readProblem's result
 * @param {{ density: ArrayLike<number> }} o what topopt's optimise gave
 * @param {{ nx: number, ny: number, nz?: number, h: number }} grid @param {object} [drawn] optimised()'s result
 * @returns {string}
 */
export function shippedText(ref, r, o, grid, drawn) {
  // (a stress limit's or a mechanism's result holds more than a shipped file keeps: those are made where they are used)
  const unkept = Object.keys(o).filter((k) => k !== 'density' && !Object.hasOwn(RESULT_FIELDS, k));
  if (unkept.length || limited(r.problem))
    throw new Error(
      `${ref}: its result holds ${unkept.length ? unkept.join(' and ') : 'a stress limit or a mechanism'}, which a shipped result does not keep: leave it out of the shipped results (--only names the problems to make)`,
    );
  const levels = new Uint16Array(o.density.length);
  for (let e = 0; e < levels.length; e++) levels[e] = Math.round(Math.min(1, Math.max(0, o.density[e])) * LEVELS);
  const bytes = new Uint8Array(levels.length * 2);
  levels.forEach((v, e) => {
    bytes[2 * e] = v & 255;
    bytes[2 * e + 1] = v >> 8;
  });
  const result = Object.fromEntries(Object.keys(RESULT_FIELDS).flatMap((k) => (o[k] !== undefined ? [[k, o[k]]] : [])));
  return `${JSON.stringify(
    {
      kind: SHIPPED_KIND,
      about: `What cad optimise found for ${ref}, shipped with the project so that a check needs no optimisation: made by scripts/shipped-results.mjs, read only while the problem and the solver version are what it was made for`,
      problem: ref,
      solver: SOLVER_VERSION,
      key: shippedKey(r.problem),
      grid,
      result,
      density: pack(bytes),
      ...(drawn
        ? { shape: { key: drawnKey(r), drawn: pack(Buffer.from(JSON.stringify(drawnOf(drawn)), 'utf8')) } }
        : {}),
    },
    null,
    1,
  )}\n`;
}
/**
 * A project's shipped result for a problem, read and held to what it says it is: { o } (topopt's result, its densities a
 * Float64Array) and, where the file holds one for the problem as it is drawn now, { drawn } (the shape's fields of
 * optimised()'s result); { skipped } (why the file there was passed over: it is made again here), or {} (there is none).
 * @param {string} project @param {string} ref
 * @param {{ problem: object, outline: object, voids: string, dim: number }} r readProblem's result
 * @param {{ nx: number, ny: number, nz?: number, h: number }} grid the problem's grid, as discretised
 * @returns {{ o?: object, drawn?: object, skipped?: string, file?: string }}
 */
export function readShipped(project, ref, r, grid) {
  const file = host.name === 'node' ? shippedFile(project, ref) : null;
  if (!file) return {};
  const shown = path.relative(wsRoot(), file).split(path.sep).join('/');
  let st;
  try {
    st = fs.lstatSync(file);
  } catch {
    return {}; // (none)
  }
  try {
    const s = shippedJson(file, st);
    heldTo(s, r, grid);
    const o = { ...s.result, density: densitiesOf(s, grid) };
    // Its shape, if it has one drawn as this problem is drawn now (else the shape is drawn here, from the densities)
    if (s.shape === undefined || s.shape?.key !== drawnKey(r)) return { o, file: shown };
    return { o, drawn: shippedShape(s, r.dim), file: shown };
  } catch (e) {
    if (!e.passed) throw e;
    return { skipped: `its shipped result ${shown} was not used: ${e.message}`, file: shown };
  }
}
// Why a shipped file is passed over, thrown to readShipped
const passOver = (why) => {
  throw Object.assign(new Error(why), { passed: true });
};
// A shipped file read: a plain file, and plain folders down to it from the workspace (never read through a link), no
// bigger than SHIPPED_MOST, as JSON
function shippedJson(file, st) {
  if (notOwn(file, wsRoot()) !== null) passOver('it, or a folder on its way, is a link or not a plain file');
  if (st.size > SHIPPED_MOST)
    passOver(`it is ${round(st.size / 1048576, 1)} MB, more than the ${SHIPPED_MOST / 1048576} MB a result may be`);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return passOver('it does not read as JSON');
  }
}
// A shipped file held to what it says it is: a result, for this solver version, this very problem and its grid, its
// figures each what an optimisation gives
function heldTo(s, r, grid) {
  if (!s || typeof s !== 'object' || s.kind !== SHIPPED_KIND) passOver(`it is not a "${SHIPPED_KIND}"`);
  if (s.solver !== SOLVER_VERSION)
    passOver(`it was made by solver version ${JSON.stringify(s.solver)}, and this cad's is ${SOLVER_VERSION}`);
  if (s.key !== shippedKey(r.problem))
    passOver('it was made for another problem (the problem file, or a rule it reads, has changed since)');
  if (limited(r.problem))
    passOver('the problem has a stress or strain limit or is a mechanism, whose results are made here, never shipped');
  const g = s.grid;
  if (!g || g.nx !== grid.nx || g.ny !== grid.ny || (g.nz ?? null) !== (grid.nz ?? null) || g.h !== grid.h)
    passOver("its grid is not the problem's");
  const res = s.result;
  if (!res || typeof res !== 'object' || Array.isArray(res)) passOver('it has no result');
  const bad =
    Object.keys(res).find((k) => !Object.hasOwn(RESULT_FIELDS, k) || !RESULT_FIELDS[k](res[k])) ??
    NEEDED.find((k) => !(k in res));
  if (bad) passOver(`its result's "${bad}" is not what an optimisation gives`);
}
// Packed text unpacked to no more than it can be: a small file that would unpack to gigabytes stops there
const unpack = (text, most) => {
  if (typeof text !== 'string') throw new Error('not text');
  return zlib.inflateRawSync(Buffer.from(text, 'base64'), { maxOutputLength: most });
};
// A shipped file's densities, one for each of the grid's cells, each 0 to 1
function densitiesOf(s, grid) {
  const cells = grid.nx * grid.ny * (grid.nz || 1);
  let bytes;
  try {
    bytes = unpack(s.density, cells * 2);
  } catch {
    bytes = null;
  }
  if (bytes?.length !== cells * 2) passOver(`its densities do not unpack to the problem's ${cells} cells`);
  const density = new Float64Array(cells);
  for (let e = 0; e < cells; e++) density[e] = (bytes[2 * e] | (bytes[2 * e + 1] << 8)) / LEVELS; // (0 to 1, all of them)
  return density;
}
// A shipped file's shape, each of its fields what a drawing gives
function shippedShape(s, dim) {
  let drawn;
  try {
    drawn = JSON.parse(unpack(s.shape.drawn, DRAWN_MOST).toString('utf8'));
  } catch {
    passOver('its shape does not unpack');
  }
  const fields = DRAWN_FIELDS[dim];
  const wrong =
    drawn && typeof drawn === 'object' && !Array.isArray(drawn)
      ? (Object.keys(drawn).find((k) => !Object.hasOwn(fields, k) || !fields[k](drawn[k])) ??
        DRAWN_NEEDED[dim].find((k) => !(k in drawn)))
      : 'shape';
  if (wrong) passOver(`its shape's "${wrong}" is not what a drawing gives`);
  return drawn;
}
/**
 * The key optimised() keeps a result's shape by (.cache/optimise/<key>.json), worked out as it works it out: by
 * everything, this file's text among it. (Kept in step with optimised(), whose text is pinned: shipped-results.test.mjs
 * holds the two to the same key.)
 * @param {{ problem: object, outline: object, voids: string }} r readProblem's result @returns {string}
 */
export const shapeKey = (r) =>
  digest([
    VERSION,
    r.problem,
    r.outline,
    r.voids,
    source('@rulecad/topopt'),
    source('@rulecad/fea'),
    source('@rulecad/fea/geom'),
    fs.readFileSync(new URL(import.meta.url), 'utf8'),
  ]);
// optimised()'s result, put together from its parts as it puts it together (kept in step with it: shipped-results.test
// .mjs holds a result put together from a shipped shape to the one optimised() made)
function assembled(ref, r, spec, o, drawn, hash) {
  const named = (regions) => regions.map(({ triangles, ...x }) => x);
  return {
    problem: ref,
    title: r.title,
    hash,
    dim: r.dim,
    material: r.material.name,
    ...(r.dim === 2 ? { thickness: r.problem.thickness } : {}),
    grid: spec.grid,
    origin: spec.origin,
    regions: { keep: named(spec.regions.keep), avoid: named(spec.regions.avoid) },
    ...drawn,
    ...made(r, spec, o.density),
    volume: o.volume,
    compliance: o.compliance,
    cases: o.cases,
    ...(o.unsupported ? { unsupported: o.unsupported } : {}),
    overhang: r.problem.overhang || null,
    steps: o.steps,
    converged: o.converged,
    seconds: o.seconds,
    history: o.history,
    density: Array.from(o.density, (d) => round(d, 3)),
    supports: named(r.problem.supports),
    loads: named(r.problem.loads),
  };
}

// ---------- what an optimisation will take (issue #520) ----------
// Measured with cad optimise on the examples (issue #520), on an eight-core laptop of 2020 with 8 GB, under other work
// (a load of 10 to 25): cells times steps a second, the middle of the showcase's three (the twisted tube, 23,040 cells,
// 500 steps in 1,939 s: 5,900; the bin, 76,800 cells, 433 steps in 7,413 s: 4,500; the tree stand, 76,800 cells, 413
// steps in 10,211 s: 3,100) and the lever bench's (5,600 cells, 211 steps in 57 s); and the memory the process held at
// its most, a cell, past what it holds before it starts (the tree stand: 13.8 kB a cell with the threads, 4.7 kB
// without; the threads' own workers some 350 MB more). A machine of its own runs quicker; the figures are for what to
// expect, not a promise.
const RATE = { 2: 20_000, 3: 4_500 },
  BYTES_A_CELL = { js: { 2: 1_600, 3: 5_000 }, threads: { 2: 3_200, 3: 10_000 } },
  BASE_BYTES = { js: 150 * 1048576, threads: 500 * 1048576 };
/**
 * The memory an optimisation or an analysis on a check may use, in bytes: $CAD_OPTIMISE_MEMORY megabytes if set (a
 * number, 16 or more), else half the machine's memory. (Set from the environment only, never from a workspace's
 * cad.config.json, so that a workspace handed over cannot lift it.)
 * @param {Record<string, string | undefined>} [env] @returns {number}
 */
export function optimiseMemory(env = ENV) {
  const raw = env.CAD_OPTIMISE_MEMORY;
  if (raw == null || raw === '') return os.totalmem() / 2;
  const n = Number(raw);
  if (!(Number.isFinite(n) && n >= 16))
    throw Object.assign(
      new Error(
        `CAD_OPTIMISE_MEMORY is ${JSON.stringify(raw)}: it should be a number of megabytes (16 or more), or unset for half this machine's memory`,
      ),
      { code: 'optimise.memory' },
    );
  return n * 1048576;
}
/**
 * The memory the finite elements on a grid are expected to hold, in bytes, on the plain backend or the threads one.
 * @param {{ nx: number, ny: number, nz?: number }} grid @param {'js' | 'threads'} kind @returns {number}
 */
export const memoryFor = (grid, kind) =>
  BASE_BYTES[kind] + grid.nx * grid.ny * (grid.nz || 1) * BYTES_A_CELL[kind][grid.nz ? 3 : 2];
// The backend the solver runs on: fea's choice by the grid's size (the threads on a big grid), unless the threads would
// hold more than optimiseMemory allows and the plain backend would not (the threads keep each worker's operators)
const backendFor = (grid) => {
  const fea = feaBackendFor(grid);
  return fea === jsBackend || memoryFor(grid, 'threads') <= optimiseMemory() ? fea : jsBackend;
};
const mb = (b) => (b >= 1073741824 ? `${round(b / 1073741824, 1)} GB` : `${Math.round(b / 1048576)} MB`);
/**
 * What an optimisation on this grid will take, for a line before it starts: its cells, steps, the time expected
 * (from RATE) and the memory (memoryFor, on the backend backendFor picks). steps and seconds are one run's: a flat
 * robust mechanism under a limit, on cells of a third of its filter or less, may be optimised twice (topopt's
 * optimise), and the line gives the steps and the time of both.
 * @param {{ grid: { nx: number, ny: number, nz?: number, h: number }, steps?: number, filter?: number, stress?: number, robust?: boolean, output?: object }} spec discretise's spec
 * @returns {{ cells: number, steps: number, seconds: number, bytes: number, line: string }}
 */
export function optimiseEstimate(spec) {
  const { grid } = spec,
    dim = grid.nz ? 3 : 2,
    cells = grid.nx * grid.ny * (grid.nz || 1),
    steps = spec.steps ?? (dim === 3 ? 500 : 300),
    seconds = (cells * steps) / RATE[dim],
    bytes = memoryFor(grid, backendFor(grid) === jsBackend ? 'js' : 'threads');
  const time = (took) =>
      took < 60
        ? 'under a minute'
        : took < 5400
          ? `about ${Math.round(took / 60) === 1 ? 'a minute' : `${Math.round(took / 60)} minutes`}`
          : `about ${round(took / 3600, 1)} hours`,
    twice = dim === 2 && spec.output && spec.robust && spec.stress > 0 && spec.filter / grid.h >= 3 - 1e-9,
    both = time(twice ? 2 * seconds : seconds);
  const across = dim === 3 ? `${grid.nx} × ${grid.ny} × ${grid.nz}` : `${grid.nx} × ${grid.ny}`;
  return {
    cells,
    steps,
    seconds,
    bytes,
    line: `${across} cells (${cells.toLocaleString('en-GB')}), up to ${steps} steps${twice ? ', and as many again if its limit leaves it in pieces' : ''}: expect ${time(seconds)}${both === time(seconds) ? '' : ` (${both} for both)`} and ${mb(bytes)} of memory (on a laptop's eight cores; it stops sooner once it settles)`,
  };
}

/**
 * The optimised layout for a problem: from the workspace's cache when nothing it depends on has changed, else from the
 * project's shipped result (results/: readShipped) when there is a sound one, else optimised here. A 2D result has
 * outlines (closed loops in mm); a 3D one has a mesh ({ vertices, faces }, a closed surface in mm). Before it
 * optimises, onRun is told why and what it will take (optimiseEstimate's line). On a check (capped), a run that would
 * hold more memory than optimiseMemory allows is refused (code optimise.memory), naming cad optimise to run it alone.
 * @param {string} project @param {string} ref
 * @param {{ onStep?: Function, onRun?: (why: string, estimate: string) => void, fresh?: boolean, capped?: boolean, shipped?: boolean | 'densities' }} [options]
 *   fresh: run it even if it's cached or shipped; onRun: called once if it has to optimise, with why (no result yet, the
 *   solver has changed since the last one, the shipped one was passed over and why) and what to expect; capped: a
 *   check's run, held to the memory cap; shipped: false to leave the project's shipped results unread, 'densities' to
 *   read their densities and draw the shape here (scripts/shipped-results.mjs, which makes them)
 * @returns {Promise<object>} the result, with shipped (the file it was taken from) when it came from one this time
 */
export async function optimisation(
  project,
  ref,
  { onStep, onRun, fresh = false, capped = false, shipped = true } = {},
) {
  const reuse = !fresh && !ENV.CAD_NO_CACHE;
  const r = await readProblem(project, ref),
    densities = paths.cache('densities', `${densitiesKey(r.problem)}.json`);
  let spec = null,
    skipped = null,
    from = null;
  const discretised = () => (spec ??= discretise(r.problem));
  // A sound shipped result, where the workspace keeps none, is taken into its cache as its own: the run below reads it
  // there as one made here; with its shape, the shape too (else the run draws it from the densities)
  // On a check (capped), a grid past the memory cap is not read from a shipped file either: drawing a shape from its
  // densities holds memory by the cell as the optimisation does (a few kilobytes each), so a small file for a grid of
  // millions of cells would hold the machine's memory where the check refuses at once without it (the run below refuses
  // with optimise.memory, naming cad optimise, which reads the file uncapped)
  const pastCap = () => capped && optimiseEstimate(discretised()).bytes > optimiseMemory();
  if (reuse && shipped && !readCacheJson(densities) && !pastCap()) {
    const s = readShipped(project, ref, r, discretised().grid);
    if (s.o && writeCacheFile(densities, JSON.stringify({ ...s.o, density: Array.from(s.o.density) }))) {
      from = s.file;
      const key = shapeKey(r);
      if (s.drawn && shipped !== 'densities')
        writeCacheFile(
          paths.cache('optimise', `${key}.json`),
          JSON.stringify(assembled(ref, r, spec, s.o, s.drawn, key)),
        );
    } else skipped = s.skipped ?? null;
  }
  // Called by the run just before it optimises (never when it has the densities or the shape kept): on a check, refused
  // past the memory cap; then onRun is told why, what was passed over, and what it will take
  const held = () => {
    const estimate = optimiseEstimate(discretised());
    if (capped && estimate.bytes > optimiseMemory())
      throw located(
        new Error(
          `optimising ${ref} would hold about ${mb(estimate.bytes)} of memory (${estimate.cells.toLocaleString('en-GB')} cells), more than building a design may use here (${mb(optimiseMemory())}: half this machine's memory, or CAD_OPTIMISE_MEMORY megabytes). Run it on its own first, with cad optimise ${project}/${ref}: the check, and every build, then reads the result it keeps`,
        ),
        r.file,
        'optimise.memory',
      );
    return estimate;
  };
  const before = (why) => onRun?.(skipped ? `${why}; ${skipped}` : why, held().line);
  // (with CAD_NO_CACHE the run optimises without calling onRun, as before: the cap still holds)
  if (ENV.CAD_NO_CACHE && !fresh) held();
  const result = await optimised(project, ref, { onStep, fresh, onRun: before });
  return from ? { ...result, cached: false, shipped: from } : result;
}
async function optimised(project, ref, { onStep, onRun, fresh = false } = {}) {
  const r = await readProblem(project, ref),
    topopt = source('@rulecad/topopt');
  // Two keeps: the densities, by the problem and the code that decides them (the slow part), and the shape drawn from
  // them, by everything: a change to how shapes are drawn redraws them without optimising again
  // The shape's key holds this file too, so a change to how cad draws a result (anchored below) redraws it
  const hash = digest([
      VERSION,
      r.problem,
      r.outline,
      r.voids,
      topopt,
      source('@rulecad/fea'),
      source('@rulecad/fea/geom'),
      fs.readFileSync(new URL(import.meta.url), 'utf8'),
    ]),
    file = paths.cache('optimise', `${hash}.json`);
  const shapeKept = !fresh && !process.env.CAD_NO_CACHE && readCacheJson(file); // (one cut short or spoiled: a miss)
  if (shapeKept) return { ...shapeKept, cached: true };
  const spec = holdEmpty(discretise(r.problem)),
    densities = paths.cache('densities', `${densitiesKey(r.problem)}.json`);
  // A mark that this problem has been optimised before (by any solver), so a run can say whether it's the solver that changed
  const seen = paths.cache('densities', `${digest([VERSION, r.problem])}.seen`);
  const densitiesKept = !fresh && !process.env.CAD_NO_CACHE ? readCacheJson(densities) : undefined;
  if (!fresh && !process.env.CAD_NO_CACHE && !densitiesKept)
    onRun?.(host.exists(seen) ? 'the solver has changed since its last result' : 'no result yet');
  else if (fresh) onRun?.('asked to run afresh');
  const o = densitiesKept
    ? (({ density, ...x }) => ({ ...x, density: Float64Array.from(density) }))(densitiesKept)
    : optimise(spec, {
        backend: backendFor(spec.grid),
        onStep: onStep && ((st) => onStep({ ...st, grid: spec.grid })),
      });
  if (!host.exists(densities)) writeCacheFile(densities, JSON.stringify({ ...o, density: Array.from(o.density) }));
  if (!host.exists(seen)) writeCacheFile(seen, '');
  // Regions as data: a part's triangles are named, not copied
  const named = (list) => list.map(({ triangles, ...x }) => x);
  const shape =
    r.dim === 2
      ? (() => {
          const loops = outlines(spec.grid, o.density, spec.origin, r.outline);
          return {
            outlines: loops.map((l) => l.map(([x, y]) => [round(x), round(y)])),
            area: loops.reduce((s, l) => s + area(l), 0),
          };
        })()
      : (() => {
          // The surface's level, found so the solid holds as much material as the optimised densities do (drawn at 0.5,
          // thin members come out thinner than they are)
          // Printed without supports: before it's drawn at a level, whatever wouldn't print at that level (hanging with nothing
          // under it) is emptied (printable, in topopt); kept regions stay. A bridge may run out half the printer's span.
          const ov = r.outline.overhang,
            coarseKeep = Uint8Array.from(spec.passive, (p) => (p === 1 ? 1 : 0)),
            emptied = new Map();
          const cleaned = (grid, density, keep, iso) => {
            if (!ov) return density;
            const reach = Math.floor(ov.bridge / 2 / grid.h);
            // Spikes off the underside first (a hanging cell with few neighbours), then whatever is left hanging, in turn until neither finds any
            let d = density,
              gone = 0;
            for (let round = 0; round < 10; round++) {
              const sp = despike(grid, d, { up: ov.up, iso, keep }),
                c = printable(grid, sp.density, { up: ov.up, iso, keep, reach });
              d = c.density;
              gone += sp.emptied + c.emptied;
              if (!sp.emptied && !c.emptied) break;
            }
            emptied.set(iso, gone);
            return d;
          };
          // The surface's level, found so the solid holds as much material as the optimised densities do (drawn at 0.5,
          // thin members come out thinner than they are): found on the grid it was optimised on, which is quick
          const want = o.density.reduce((t, d) => t + d, 0) * spec.grid.h ** 3,
            draw = (grid, density, keep, iso) =>
              surface(grid, cleaned(grid, density, keep, iso), spec.origin, {
                smooth: r.outline.smooth,
                iso,
                overhang: ov,
              });
          let lo = 0.2,
            hi = 0.8,
            best = draw(spec.grid, o.density, coarseKeep, 0.5),
            iso = 0.5;
          for (let k = 0; k < 10 && Math.abs(meshVolume(best.vertices, best.faces) / want - 1) > 0.003; k++) {
            if (meshVolume(best.vertices, best.faces) < want) hi = iso;
            else lo = iso; // a lower level encloses more
            iso = (lo + hi) / 2;
            best = draw(spec.grid, o.density, coarseKeep, iso);
          }
          // Then drawn on a finer grid (cells no bigger than the outline's fine size, 1 mm), so the cleaning works at nearer
          // the printer's resolution: between two coarse cells the surface can dip under the overhang line, which sliced is an
          // island; on the fine grid those dips are cells of their own, and go. One correction of the level for the volume.
          const cells = spec.grid.nx * spec.grid.ny * spec.grid.nz,
            factor = ov
              ? Math.max(
                  1,
                  Math.min(Math.ceil(spec.grid.h / (r.outline.fine ?? 1) - 1e-9), Math.floor(Math.cbrt(2e6 / cells))),
                )
              : 1; // and no more than about two million fine cells
          const fine = factor > 1 ? refine(spec.grid, o.density, factor, { keep: coarseKeep, smooth: 1 }) : null;
          let cleared = 0;
          if (fine) {
            best = draw(fine.grid, fine.density, fine.keep, iso);
            const ratio = meshVolume(best.vertices, best.faces) / want;
            if (Math.abs(ratio - 1) > 0.01) {
              iso = Math.min(0.8, Math.max(0.2, iso + (ratio - 1) * 0.3));
              best = draw(fine.grid, fine.density, fine.keep, iso);
            } // a touch up or down the level
            // Then as the printer will see it: sliced into layers, each against the one below. Wherever a layer's region has
            // nothing under it (an island, which the printer lays on air), the fine cells it starts from are emptied, the
            // cleaning takes whatever hung on them, and it's drawn again, until a slice finds none (each round a redraw)
            const { nx, ny, nz, h } = fine.grid,
              [ox, oy, oz] = spec.origin;
            if ('xyz'.indexOf(ov.up[1]) === 2)
              for (let round = 0; round < 4; round++) {
                // (the slicer's layers are along z: a part is drawn in its print orientation); a safety net: the drawing leaves none as a rule
                const found = islands(
                  best.faces.map((f) => f.map((n) => best.vertices[n])),
                  { layer: ov.layer, overhang: ov.angle, line: ov.line },
                ).islands;
                if (!found.length) break;
                let hit = 0;
                const clear = (i, j, k) => {
                  if (i < 0 || i >= nx || j < 0 || j >= ny || k < 0 || k >= nz) return 0;
                  const e = (k * ny + j) * nx + i;
                  if (fine.density[e] > 0 && !fine.keep[e]) {
                    fine.density[e] = 0;
                    return 1;
                  }
                  return 0;
                };
                for (const isl of found) {
                  let own = 0;
                  for (const [x, y] of isl.cells) {
                    const i = Math.floor((x - ox) / h),
                      j = Math.floor((y - oy) / h),
                      k0 = Math.floor((isl.z - oz) / h);
                    own += clear(i, j, k0) + clear(i, j, k0 + 1);
                  } // the cell the island starts in and the one above it
                  // Its own cells already empty: the island is drawn from the cells round them, so those go too
                  if (!own)
                    for (const [x, y] of isl.cells) {
                      const i0 = Math.floor((x - ox) / h),
                        j0 = Math.floor((y - oy) / h),
                        k0 = Math.floor((isl.z - oz) / h);
                      for (let k = k0; k <= k0 + 1; k++)
                        for (let j = j0 - 1; j <= j0 + 1; j++)
                          for (let i = i0 - 1; i <= i0 + 1; i++) own += clear(i, j, k);
                    }
                  hit += own;
                }
                cleared += hit;
                if (!hit) break;
                best = draw(fine.grid, fine.density, fine.keep, iso);
              }
          }
          const anchors = [...r.problem.supports, ...r.problem.loads, ...(r.problem.keep || [])].map(bounds);
          let { vertices, faces, dropped } = anchored(best, anchors, (fine ?? { grid: spec.grid }).grid.h),
            reduced = null;
          // Fewer triangles, if asked: within outline.reduce mm of the surface as drawn, closed, and no more overhang or tips
          if (r.outline.reduce != null) {
            const { nx, ny, nz, h } = spec.grid,
              lo = spec.origin,
              hi = [lo[0] + nx * h, lo[1] + ny * h, lo[2] + nz * h],
              before = faces.length;
            ({ vertices, faces } = reduce(
              { vertices, faces },
              { tolerance: r.outline.reduce, lo, hi, ...(ov ? { overhang: { up: ov.up, angle: ov.angle } } : {}) },
            ));
            reduced = { before, after: faces.length, tolerance: r.outline.reduce };
          }
          return {
            mesh: { vertices: vertices.map((v) => v.map((c) => round(c, 3))), faces },
            solid: meshVolume(vertices, faces),
            iso,
            ...(reduced ? { reduced } : {}),
            ...(dropped.length ? { dropped } : {}),
            ...(emptied.get(iso) ? { emptied: emptied.get(iso) } : {}),
            ...(cleared ? { cleared } : {}),
          };
        })();
  const result = {
    problem: ref,
    title: r.title,
    hash,
    dim: r.dim,
    material: r.material.name,
    ...(r.dim === 2 ? { thickness: r.problem.thickness } : {}),
    grid: spec.grid,
    origin: spec.origin,
    regions: { keep: named(spec.regions.keep), avoid: named(spec.regions.avoid) },
    ...shape,
    ...made(r, spec, o.density),
    volume: o.volume,
    compliance: o.compliance,
    cases: o.cases,
    ...(o.unsupported ? { unsupported: o.unsupported } : {}),
    ...(o.mechanism ? { mechanism: o.mechanism } : {}),
    ...(o.stress ? { stress: o.stress } : {}),
    overhang: r.problem.overhang || null,
    steps: o.steps,
    converged: o.converged,
    seconds: o.seconds,
    history: o.history,
    density: Array.from(o.density, (d) => round(d, 3)),
    supports: named(r.problem.supports),
    loads: named(r.problem.loads),
  };
  writeCacheFile(file, JSON.stringify(result));
  return result;
}

// Where a flat problem's region is, to draw its mark and to sum a case's loads about: its place, or a polygon's (which
// has none) the middle of its box
const placeOf = (r) => {
  if (r.at) return r.at;
  const b = bounds(r);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
};

/**
 * What a design gets as v.problems[name]: the outlines and regions to build from, and the numbers to report
 */
export const forDesign = ({ density, history, ...r }) => r;

/**
 * Analyse a part under a problem's supports and loads, on its grid. A flat part (2D problem: triangles, z up, the
 * plate lying on the bed): each cell is as solid as the share of the problem's thickness the part fills above it. A
 * solid part (3D): each cube is solid if its centre is inside the part. Each load case reports how far it moves its load
 * (and the stiffness), the largest stress and where, and the largest movement anywhere and where.
 * @param {number[][][]} triangles @param {string} project @param {string} ref
 * @param {{ cell?: number }} [options] cell: a finer cell size than the problem's, to check a final shape
 */
export async function analysePart(triangles, project, ref, { cell } = {}) {
  const r = await readProblem(project, ref),
    { problem } = r,
    h = cell || problem.cell;
  if (r.dim === 3) {
    // kept: a fine analysis of a solid takes minutes
    const file = paths.cache(
      'analysis',
      `${crypto
        .createHash('sha256')
        .update(
          JSON.stringify([
            VERSION,
            triangles,
            problem,
            h,
            source('@rulecad/topopt'),
            source('@rulecad/fea'),
            source('@rulecad/fea/geom'),
            fs.readFileSync(new URL(import.meta.url), 'utf8'),
          ]),
        )
        .digest('hex')}.json`,
    );
    const kept = !ENV.CAD_NO_CACHE && readCacheJson(file);
    if (kept) {
      const { density, ...x } = kept;
      return { ...x, density: Float64Array.from(density) };
    }
    const out = analyseSolid(triangles, r, h);
    writeCacheFile(file, JSON.stringify({ ...out, density: Array.from(out.density) }));
    return out;
  }
  // The grid covers the part and the problem's space
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const t of triangles)
    for (const [x, y] of t) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  const nx = Math.max(1, Math.ceil((x1 - x0) / h)),
    ny = Math.max(1, Math.ceil((y1 - y0) / h));
  const density = fill(triangles, { nx, ny, h, origin: [x0, y0] }, problem.thickness);
  const g = makeGrid({ nx, ny, h }),
    at = positions(g).map(([x, y]) => [x + x0, y + y0]);
  // Supports and loads on the nodes of the part inside their regions, read as topopt's discretise reads them for cad
  // optimise: grown by three quarters of a cell by topopt's own rule (growRegion: a box, a ball or a cylinder all round,
  // a polygon or another design's part, its section halfway up, as drawn). (Once a point and a radius only: a box
  // clamping an edge became one point there and the plate came out nine times too soft, and a polygon crashed the check.)
  const onPart = new Uint8Array(g.nodes);
  for (let e = 0; e < density.length; e++)
    if (density[e] >= 0.5) for (let k = 0; k < 4; k++) onPart[g.edof[e * 8 + 2 * k] / 2] = 1;
  const near = (zone, what) => {
    const grown = growRegion(zone, h * 0.75),
      found = [];
    for (let n = 0; n < g.nodes; n++) if (onPart[n] && inside(grown, at[n])) found.push(n);
    if (!found.length)
      throw new Error(
        `${what}${zone.at ? ` at ${zone.at.join(', ')}` : ''} isn't on the part: is it placed as the problem expects?`,
      );
    return found;
  };
  const fixed = new Uint8Array(g.dofs);
  for (const s of problem.supports)
    for (const n of near(s, 'a support')) {
      if (s.fix.includes('x')) fixed[2 * n] = 1;
      if (s.fix.includes('y')) fixed[2 * n + 1] = 1;
    }
  const names = [...new Set(problem.loads.map((l) => l.case))];
  const loads = names.map((name) => {
    const f = new Float64Array(g.dofs);
    for (const l of problem.loads.filter((x) => x.case === name)) {
      const ns = near(l, `the load "${name}"`);
      for (const n of ns) {
        f[2 * n] += l.force[0] / ns.length;
        f[2 * n + 1] += l.force[1] / ns.length;
      }
    }
    return f;
  });
  const a = analyse({ grid: g, density, material: problem.material, thickness: problem.thickness, fixed, loads });
  const cases = names.map((name, c) => {
    const { size, moment } = resultant(
      problem.loads.filter((l) => l.case === name).map((l) => ({ ...l, at: placeOf(l) })),
    );
    return measures(name, size, moment, a, c, density, { nx, ny, nz: 1, h }, [x0, y0], besideHolds(g, fixed, loads[c]));
  });
  return {
    problem: ref,
    dim: 2,
    material: r.material,
    critical: r.critical,
    cases,
    findings: caseFindings(a.findings, names, [x0, y0]),
    thin: a.thin,
    volume: Math.abs(meshVolume(triangles)),
    grid: { nx, ny, h },
    origin: [x0, y0],
    density,
  };
}

// A solid part on the problem's grid: the part itself is the space (keep and avoid regions don't apply), so the
// supports and loads land on it as they would on an optimised layout
function analyseSolid(triangles, r, cell) {
  const { problem } = r,
    spec = discretise({ ...problem, cell, space: { triangles }, keep: [], avoid: [], volume: 1 });
  const g = makeGrid(spec.grid),
    density = solidFill(triangles, spec.grid, spec.origin);
  if (!density.some((d) => d)) throw new Error('the part is smaller than one cell of the problem: use a smaller cell');
  const a = analyse({
    grid: g,
    density,
    material: problem.material,
    fixed: spec.fixed,
    loads: spec.loads.map((l) => l.force),
    backend: backendFor(g),
  });
  const cases = spec.loads.map((l, c) =>
    measures(l.name, l.size, l.moment, a, c, density, spec.grid, spec.origin, besideHolds(g, spec.fixed, l.force)),
  );
  return {
    problem: r.ref,
    dim: 3,
    material: r.material,
    critical: r.critical,
    cases,
    findings: caseFindings(
      a.findings,
      spec.loads.map((l) => l.name),
      spec.origin,
    ),
    thin: a.thin,
    volume: Math.abs(meshVolume(triangles)),
    grid: spec.grid,
    origin: spec.origin,
    density,
  };
}

// fea's own findings (fea.coarse-stress: the peak is in a member too thin to read stress closely), each with its load
// case named and placed in the problem's frame (fea places it on the grid, from its corner)
function caseFindings(findings, names, origin) {
  const place = (p) => p.map((x, q) => round(x + origin[q], 3));
  return findings.map(({ text, values, at, box, ...f }) => ({
    ...f,
    case: names[values.load],
    text: `${names[values.load]}: ${text.replace(/ under load \d+/, '')}`,
    values,
    ...(at ? { at: place(at) } : {}),
    ...(box ? { box: { lo: place(box.lo), hi: place(box.hi) } } : {}),
  }));
}

// A load case's numbers: how far the load moves along itself (compliance over force) and the stiffness (a twist: the
// angle it turns, compliance over its moment, and the torsion, N·mm a radian), the largest
// stress in the part and the centre of the cell it's in, and the largest movement of any point of the part and where.
// The stress is fea's surface stress (analyse().surface): read at the cells' centres, half a cell inside the part, a
// bending part's peak reads 10 to 30% low on the cells a part is usually analysed on, and min_safety passed parts
// that beam theory fails. The peak is the largest anywhere, the cautious one judged against min_safety; when it is in
// a cell beside a support or this case's load (fea's besideHolds, within 3 mm), beside says which, and away gives the
// largest stress in the cells beside neither (null if there are none), nearer what a part held over the face it
// really bears on reads
function measures(name, force, moment, a, c, density, { nx, ny, h }, origin, mark) {
  const deflection = force ? a.compliance[c] / force : 0,
    angle = moment ? a.compliance[c] / moment : 0;
  let most = 0,
    cellAt = 0,
    clear = 0,
    clearAt = -1;
  for (let e = 0; e < density.length; e++)
    if (density[e] >= 0.5) {
      const s = a.surface[c][e];
      if (s > most) {
        most = s;
        cellAt = e;
      }
      if (!mark[e] && s > clear) {
        clear = s;
        clearAt = e;
      }
    }
  const where = (e) => {
    const index = [e % nx, Math.floor(e / nx) % ny, Math.floor(e / (nx * ny))];
    return origin.map((o, q) => round(o + (index[q] + 0.5) * h, 2));
  };
  const beside = mark[cellAt] === 1 ? 'support' : mark[cellAt] === 2 ? 'load' : null,
    d = a.deflection[c];
  return {
    name,
    ...(moment
      ? { moment, angle, torsion: moment / angle }
      : { force, deflection, stiffness: deflection ? force / deflection : Infinity }),
    stress: most,
    stressAt: where(cellAt),
    ...(beside ? { beside, away: clearAt < 0 ? null : { stress: clear, at: where(clearAt) } } : {}),
    movement: d.most,
    movementAt: d.at.map((x, q) => round(x + origin[q], 2)),
  };
}

/**
 * The check of an analysis's check (fea.settled): how much a load case's stiffness and peak stress moved on cells a
 * quarter bigger. It settles when the stiffness moves 5% or less; when the part is held to a safety factor
 * (min_safety), the peak stress must too, as the cells can be fine enough for the stiffness while the stress still reads
 * low. A peak stress at a sharp inside corner, or beside a support or load held at a few points, keeps rising as the
 * cells shrink (there it has no limit in theory): a fillet, or the hold spread over the face it acts on, is the answer.
 * @param {string} problem the problem's name @param {string} name the load case's
 * @param {{ stiffness: number, stress: number, cell: number }} change each as a fraction (0.05 is 5%), cell the coarser cells' size
 * @param {boolean} strength whether the peak stress is judged too (min_safety was given)
 * @returns {import('../finding-type.mjs').Finding & { code: 'fea.settled', values: { stiffness: number, stress: number, cell: number } }}
 */
export function settledFinding(problem, name, change, strength) {
  const pct = (x) => `${x >= 0 ? '+' : ''}${fmt(x * 100)}%`,
    stiff = Math.abs(change.stiffness) <= 0.05,
    strong = !strength || Math.abs(change.stress) <= 0.05,
    ok = stiff && strong;
  return {
    level: ok ? 'pass' : 'warn',
    code: 'fea.settled',
    values: { stiffness: change.stiffness, stress: change.stress, cell: change.cell },
    text: `${problem} ${name}: stiffness ${pct(change.stiffness)} from ${fmt(change.cell)} mm cells, peak stress ${pct(change.stress)}${
      ok
        ? `, settled (${strength ? 'both' : 'the stiffness'} within 5%)`
        : `: not settled, use a smaller cell${strong ? '' : ' (a peak stress that keeps rising as the cells shrink is where stress concentrates: at a sharp inside corner, round it; at a support or load on a few points, spread it over the face it acts on)'}`
    }`,
  };
}

// How much of each cube the part fills, from 0 to 1, so a wall between cell centres counts for what it is (a 6 mm
// plate on 2.5 mm cubes, solid only where a cube's centre is inside, is 5 mm thick, and bends 40% more). Rays run up
// through each column of cubes, n × n of them (exact up the column, to within half their spacing across it); each enters the part through a face facing down and leaves through
// one facing up, and the lengths inside each cube are averaged.
/**
 * How much of each cube of a grid the part fills, from 0 to 1, measured by rays run up through each column, so a wall
 * between cell centres counts for what it is.
 */
export function solidFill(triangles, { nx, ny, nz, h }, origin, n = 4) {
  const R = nx * n,
    hits = Array.from({ length: R * ny * n }, () => []),
    jx = h * 1e-4 * Math.SQRT2,
    jy = h * 1e-4 * Math.PI;
  for (const [a, b, c] of triangles) {
    const d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(d) < 1e-12) continue; // a wall: the ray runs alongside it
    const i0 = Math.max(0, Math.floor(((Math.min(a[0], b[0], c[0]) - origin[0]) / h) * n - 1)),
      i1 = Math.min(R - 1, Math.ceil(((Math.max(a[0], b[0], c[0]) - origin[0]) / h) * n));
    const j0 = Math.max(0, Math.floor(((Math.min(a[1], b[1], c[1]) - origin[1]) / h) * n - 1)),
      j1 = Math.min(ny * n - 1, Math.ceil(((Math.max(a[1], b[1], c[1]) - origin[1]) / h) * n));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = origin[0] + ((i + 0.5) / n) * h + jx,
          y = origin[1] + ((j + 0.5) / n) * h + jy;
        const w0 = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / d,
          w1 = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / d,
          w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        hits[j * R + i].push([w0 * a[2] + w1 * b[2] + w2 * c[2], Math.sign(d)]);
      }
  }
  const density = new Float64Array(nx * ny * nz),
    share = 1 / (n * n * h);
  hits.forEach((list, ray) => {
    if (!list.length) return;
    list.sort((p, q) => p[0] - q[0]);
    const ci = Math.floor((ray % R) / n),
      cj = Math.floor(Math.floor(ray / R) / n);
    let depth = 0,
      from = 0;
    for (const [z, sign] of list) {
      const was = depth;
      depth -= sign; // a face facing down (its normal's z below 0, counter-clockwise from above: sign -1) is the way in
      if (was <= 0 && depth > 0) from = z;
      else if (was > 0 && depth <= 0)
        for (let k = Math.max(0, Math.floor((from - origin[2]) / h)); k < nz && origin[2] + k * h < z; k++) {
          const lo = Math.max(from, origin[2] + k * h),
            hi = Math.min(z, origin[2] + (k + 1) * h);
          if (hi > lo) density[(k * ny + cj) * nx + ci] += (hi - lo) * share;
        }
    }
  });
  return density.map((x) => Math.min(1, x));
}

// How much of the thickness the part fills over each cell's centre: a ray straight up through the part enters it
// through faces that face down and leaves through faces that face up, so the filled length is the sum of the up
// faces' heights there less the down faces'
function fill(triangles, { nx, ny, h, origin }, thickness) {
  const length = new Float64Array(nx * ny),
    jx = h * 1e-4 * Math.SQRT2,
    jy = h * 1e-4 * Math.PI; // off-centre, so no ray meets an edge exactly
  for (const [a, b, c] of triangles) {
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(nz) < 1e-12) continue; // a wall: the ray runs alongside it
    const lo = [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1])],
      hi = [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1])];
    const i0 = Math.max(0, Math.floor((lo[0] - origin[0]) / h)),
      i1 = Math.min(nx - 1, Math.ceil((hi[0] - origin[0]) / h));
    const j0 = Math.max(0, Math.floor((lo[1] - origin[1]) / h)),
      j1 = Math.min(ny - 1, Math.ceil((hi[1] - origin[1]) / h));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = origin[0] + (i + 0.5) * h + jx,
          y = origin[1] + (j + 0.5) * h + jy;
        const w0 = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / nz,
          w1 = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / nz,
          w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        length[j * nx + i] += Math.sign(nz) * (w0 * a[2] + w1 * b[2] + w2 * c[2]);
      }
  }
  return length.map((l) => Math.min(1, Math.max(0, l / thickness)));
}

/**
 * A closed mesh's volume (mm³), by the divergence theorem: signed, more than 0 when its faces wind outward (take
 * Math.abs where the winding is not known). Of a list of triangles ([[a, b, c], ...]), or of points and the faces that
 * index them (meshVolume(vertices, faces)).
 * @param {number[][][] | number[][]} mesh @param {number[][]} [faces] @returns {number}
 */
function meshVolume(mesh, faces) {
  let v = 0;
  for (const t of faces ?? mesh) {
    const [a, b, c] = faces ? [mesh[t[0]], mesh[t[1]], mesh[t[2]]] : t;
    v +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
  }
  return v;
}

const round = (n, d = 4) => Number(n.toFixed(d));

/**
 * A picture of a density field (an optimised result, or an analysed part) as SVG: cells shaded by density, outlines,
 * supports (triangles) and loads (arrows).
 * @param {{ grid: { nx: number, ny: number, h: number }, origin: number[], density: ArrayLike<number>, outlines?: number[][][], supports?: any[], loads?: any[] }} r
 * @param {{ title?: string, lines?: string[] }} [label]
 */
export function picture(r, { title = '', lines = [] } = {}) {
  const { nx, ny, h } = r.grid,
    s = Math.max(2, Math.min(8, Math.floor(1100 / (nx * h)))),
    pad = 24,
    top = 30 + lines.length * 16;
  const W = nx * h * s + 2 * pad,
    H = ny * h * s + pad + top + 12;
  const X = (x) => pad + (x - r.origin[0]) * s,
    Y = (y) => top + (ny * h - (y - r.origin[1])) * s;
  const cells = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const d = r.density[j * nx + i];
      if (d > 0.02)
        cells.push(
          `<rect x="${X(r.origin[0] + i * h).toFixed(1)}" y="${Y(r.origin[1] + (j + 1) * h).toFixed(1)}" width="${(h * s + 0.3).toFixed(1)}" height="${(h * s + 0.3).toFixed(1)}" fill-opacity="${d.toFixed(2)}"/>`,
        );
    }
  const loops = (r.outlines || []).map(
    (l) => `<path d="M${l.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('L')}Z"/>`,
  );
  const supports = (r.supports || []).map((p) => `<path d="M${X(placeOf(p)[0])},${Y(placeOf(p)[1])}l-6,10h12z"/>`);
  const loads = (r.loads || []).map((l) => {
    const len = Math.hypot(...l.force) || 1,
      dx = (l.force[0] / len) * 30,
      dy = (-l.force[1] / len) * 30,
      x = X(placeOf(l)[0]),
      y = Y(placeOf(l)[1]);
    return `<path d="M${x - dx},${y - dy}L${x},${y}"/><circle cx="${x}" cy="${y}" r="3"/>`;
  });
  const text = [title, ...lines].map(
    (t, i) =>
      `<text x="${pad}" y="${20 + i * 16}" font-size="${i ? 12 : 14}"${i ? '' : ' font-weight="600"'}>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif">
<rect width="100%" height="100%" fill="#fff"/>${text.join('')}
<g fill="#2b4c7e">${cells.join('')}</g>
<g fill="none" stroke="#e8a33d" stroke-width="1.5">${loops.join('')}</g>
<g fill="#3a9d5d">${supports.join('')}</g>
<g stroke="#c0392b" fill="#c0392b" stroke-width="2.5">${loads.join('')}</g>
</svg>
`;
}

// Loose pieces: drawn from cells, a few grey cells away from the rest can close into a piece of their own, which would
// print as a stray bit. Only pieces touching a support, a load or a kept region (within a cell) stay; the volumes of
// the rest, mm³, come back as dropped.
export function anchored({ vertices, faces }, anchors, h) {
  const up = vertices.map((_, i) => i),
    find = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  for (const [a, b, c] of faces) {
    up[find(a)] = find(b);
    up[find(b)] = find(c);
  }
  const pieces = new Map();
  for (const f of faces) {
    const r = find(f[0]),
      p = pieces.get(r) ?? { faces: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    p.faces.push(f);
    for (const v of f)
      for (let k = 0; k < 3; k++) {
        p.lo[k] = Math.min(p.lo[k], vertices[v][k]);
        p.hi[k] = Math.max(p.hi[k], vertices[v][k]);
      }
    pieces.set(r, p);
  }
  if (pieces.size < 2) return { vertices, faces, dropped: [] };
  const touches = (p) => anchors.some((b) => [0, 1, 2].every((k) => p.lo[k] <= b[3 + k] + h && p.hi[k] >= b[k] - h));
  const kept = [],
    dropped = [];
  for (const p of pieces.values()) (touches(p) ? kept : dropped).push(p);
  if (!kept.length) return { vertices, faces, dropped: [] }; // nothing anchored: keep it all rather than nothing
  const index = new Map(),
    out = [];
  const keptFaces = kept
    .flatMap((p) => p.faces)
    .map((f) =>
      f.map((v) => {
        if (!index.has(v)) {
          index.set(v, out.length);
          out.push(vertices[v]);
        }
        return index.get(v);
      }),
    );
  return { vertices: out, faces: keptFaces, dropped: dropped.map((p) => round(meshVolume(vertices, p.faces), 3)) };
}
