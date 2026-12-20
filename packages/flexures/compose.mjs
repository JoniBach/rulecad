// Composing flexures into mechanisms: where each one attaches (ports), how big one must be for a job (sizing), and one
// report for a mechanism's worth of them (report). Units: mm, N, MPa, radians. Each kind's ports and model are its
// entry in the registry, kinds.mjs.
import {
  leafModel,
  fixedGuidedModel,
  compoundGuideModel,
  serpentineModel,
  notchHingeModel,
  livingHingeModel,
  constantForceModel,
  printable,
  need,
} from './core.mjs';
import { KINDS, kindOf } from './kinds.mjs';
import { refuse, said } from '@rulecad/fea';

/** @typedef {{ at: number[], dir: number[] }} Port a point on a flexure and the direction a mating part faces from it */

/**
 * Where a flexure attaches: its root (the ground side) and its moving end, as points in the shape's own frame (root
 * at the origin, length along x, bending along y, width up z) with the direction a mating part faces from each, plus
 * what moves there (`moves`: the axis the end travels along, or 'turn' about z). A design places the shape and its
 * mates by these instead of by arithmetic. A kind the registry (kinds.mjs) has no entry for is refused, with the code
 * `flexure.kind`.
 * @param {string} kind the generator's name (leaf, fixedGuided, parallelGuide, compoundGuide, foldedGuide, serpentine,
 *   notchHinge, ellipticalHinge, filletHinge, hyperbolicHinge, cartwheel, livingHinge, letJoint, bistable, constantForce, contactLeaf,
 *   spiralSpring, pinnedLeaf, waveSpring, pivotPair, curve,
 *   parallelogram, tweezers, snapHook)
 * @param {object} p the generator's parameters
 * @returns {{ root: Port, end: Port, moves: 'x' | 'y' | 'turn', [name: string]: any }}
 */
export function ports(kind, p) {
  const k = kindOf(kind, 'no ports for'),
    w = p.width ?? 0;
  return k.ports(p, w / 2);
}

/** The model for a kind, by name: each kind's from the registry (kinds.mjs) */
export const models = Object.fromEntries(Object.entries(KINDS).map(([kind, k]) => [kind, k.model]));

const lines = (printer, from = 2, to = 8) =>
  Array.from({ length: to - from + 1 }, (_, i) => +((from + i) * printer.line).toFixed(4));
/**
 * How big a flexure must be for a job, from the models the other way round: the thinnest whole-line thickness and the
 * length that give the travel at the force, with the material's strain at that travel under its limit times a margin.
 * Each returns the parameters to hand the generator, with what it will do (`stiffness`, `strain` at the travel), or
 * null when no thickness up to eight lines manages it (then widen it, or allow a longer part).
 * @param {{ line: number }} printer the extrusion line, so thicknesses are whole lines
 */
export const size = {
  /**
   * Displacement first (Howell; the BYU blaster, PLOS ONE 2026): the travel and the strain limit set the length for a
   * thickness, and the force is set last, by the width (stress doesn't depend on it). Give `width` when the print fixes
   * it (a lamina's height): then the thickness sets the force, the thinnest whole-line one that reaches it, lengthened
   * until it gives exactly that. Leave `width` out and it's the thinnest thickness that prints, at the shortest length,
   * as wide (in whole layers) as the force needs, up to `maxWidth`.
   * @param {'leaf' | 'fixedGuided' | 'parallelGuide' | 'compoundGuide' | 'foldedGuide' | 'serpentine'} kind
   * @param {{ travel: number, force?: number, energy?: number, width?: number, maxWidth?: number, maxLength?: number, turns?: number,
   *   material: { E: number, strainLimit: number }, margin?: number, shape?: { taper?: number, fillet?: number, least?: number } }} job
   *   energy in N·mm (mJ); force at full travel, N; shape: a shaped beam's taper and rounds (leaf, fixed-guided, parallel guide),
   *   its thickness then the most it is
   * @param {{ line: number, layer: number }} printer
   * @returns {{ kind: string, length: number, thickness: number, width: number, turns?: number, stiffness: number, force: number,
   *   energy: number, strain: number, ratio: number } | null} ratio: travel over length, the paper's measure of how hard
   *   it works (it scales: the same ratio at any size is the same strain)
   */
  forTravel(
    kind,
    {
      travel,
      force,
      energy,
      width,
      maxWidth = Infinity,
      maxLength = Infinity,
      turns,
      material,
      margin = 0.8,
      shape = {},
    },
    printer,
  ) {
    material = need(`size.forTravel`, { travel, force, energy, width }, material);
    const model = models[kind];
    if (
      !model ||
      !['leaf', 'fixedGuided', 'parallelGuide', 'compoundGuide', 'foldedGuide', 'serpentine'].includes(kind)
    )
      refuse('flexure.kind', `size.forTravel: no beam model for ${kind}`, { field: 'kind', got: kind });
    const want = force ?? (energy != null ? (2 * energy) / travel : null),
      target = margin * material.strainLimit;
    if (!(want > 0))
      refuse('flexure.load', 'size.forTravel: give the force at full travel, or the energy to store', {
        field: 'force',
        got: force,
      });
    const mk = (L, t, w) =>
      model(
        { length: L, thickness: t, width: w, ...(kind === 'serpentine' ? { turns: turns ?? 2 } : {}), ...shape },
        material,
      );
    const solveL = (lo, hi, f) => {
      for (let i = 0; i < 50; i++) {
        const mid = (lo + hi) / 2;
        if (f(mid)) hi = mid;
        else lo = mid;
      }
      return hi;
    }; // the least L for which f holds (f holds above it)
    const shortest = (t) => solveL(t, 10000, (L) => mk(L, t, 1).strain(travel) <= target); // strain falls as it lengthens
    const out = (L, t, w) => {
      const m = mk(L, t, w);
      return {
        kind,
        length: +L.toFixed(2),
        thickness: t,
        width: w,
        ...(kind === 'serpentine' ? { turns: turns ?? 2 } : {}),
        ...shape,
        stiffness: m.stiffness,
        force: m.stiffness * travel,
        energy: (m.stiffness * travel * travel) / 2,
        strain: m.strain(travel),
        ratio: travel / L,
      };
    };
    for (const t of lines(printer, 2, 12)) {
      const L = Math.ceil(shortest(t) * 100) / 100;
      if (L > maxLength) return null; // thicker only needs longer
      if (width != null) {
        // the width is fixed: the thickness sets the force; lengthen it to give just that
        const most = mk(L, t, width).stiffness * travel;
        if (most < want) continue;
        const longer = solveL(
          L,
          Math.max(L * 10, maxLength === Infinity ? L * 10 : maxLength),
          (x) => mk(x, t, width).stiffness * travel <= want,
        ); // stiffness falls as it lengthens
        return out(Math.min(longer, maxLength), t, width);
      }
      const k1 = mk(L, t, 1).stiffness,
        w = Math.ceil(want / (k1 * travel) / printer.layer - 1e-9) * printer.layer; // the force from the width, whole layers
      if (w <= maxWidth) return out(L, t, +w.toFixed(4));
    }
    return null;
  },
  /** A leaf for a force at a travel: tip force F at travel δ. @returns {{ length: number, thickness: number, width: number, stiffness: number, strain: number } | null} */
  leaf({ travel, force, width, material, margin = 0.8, maxLength = Infinity }, printer) {
    material = need('size.leaf', { travel, force, width }, material);
    for (const t of lines(printer)) {
      const L = Math.cbrt((material.E * width * t ** 3 * travel) / (4 * force)),
        m = leafModel({ length: L, thickness: t, width }, material);
      if (L <= maxLength && m.strain(travel) <= margin * material.strainLimit)
        return { length: +L.toFixed(2), thickness: t, width, stiffness: m.stiffness, strain: m.strain(travel) };
    }
    return null;
  },
  /** A fixed-guided beam, or one leaf of a guide. */
  fixedGuided({ travel, force, width, material, margin = 0.8, maxLength = Infinity }, printer) {
    material = need('size.fixedGuided', { travel, force, width }, material);
    for (const t of lines(printer)) {
      const L = Math.cbrt((material.E * width * t ** 3 * travel) / force),
        m = fixedGuidedModel({ length: L, thickness: t, width }, material);
      if (L <= maxLength && m.strain(travel) <= margin * material.strainLimit)
        return { length: +L.toFixed(2), thickness: t, width, stiffness: m.stiffness, strain: m.strain(travel) };
    }
    return null;
  },
  /** A compound guide (or folded guide) for a force at a travel: each beam takes half the travel. */
  compoundGuide({ travel, force, width, material, margin = 0.8, maxLength = Infinity }, printer) {
    material = need('size.compoundGuide', { travel, force, width }, material);
    for (const t of lines(printer)) {
      const L = Math.cbrt((material.E * width * t ** 3 * travel) / force),
        m = compoundGuideModel({ length: L, thickness: t, width }, material);
      if (L <= maxLength && m.strain(travel) <= margin * material.strainLimit)
        return { length: +L.toFixed(2), thickness: t, width, stiffness: m.stiffness, strain: m.strain(travel) };
    }
    return null;
  },
  /** A serpentine for a force at a travel in a box: the fewest turns of the longest leaf that fits `box` along x. */
  serpentine({ travel, force, width, material, box, margin = 0.8 }, printer) {
    material = need('size.serpentine', { travel, force, width }, material);
    for (const t of lines(printer))
      for (let n = 2; n <= 12; n++) {
        const L = Math.min(box, Math.cbrt((material.E * width * t ** 3 * travel) / (n * force))),
          m = serpentineModel({ length: L, thickness: t, width, turns: n }, material);
        if (Math.abs(m.stiffness * travel - force) / force < 0.05 && m.strain(travel) <= margin * material.strainLimit)
          return {
            length: +L.toFixed(2),
            thickness: t,
            width,
            turns: n,
            stiffness: m.stiffness,
            strain: m.strain(travel),
          };
      }
    return null;
  },
  /** A notch hinge for an angle (radians) at a torque (N·mm): the thinnest neck and the radius that reach it within the strain limit. */
  notchHinge({ angle, torque, width, material, margin = 0.8, radii = [1.5, 2, 3, 4, 5, 6] }, printer) {
    for (const t of lines(printer))
      for (const R of radii) {
        if (!(t < 2 * R)) continue; // a neck as thick as both notches is no hinge (notchHingeModel refuses it)
        const m = notchHingeModel({ radius: R, neck: t, width }, material);
        if (m.strain(angle) <= margin * material.strainLimit && (torque == null || m.stiffness * angle <= torque))
          return { radius: R, neck: t, width, stiffness: m.stiffness, strain: m.strain(angle) };
      }
    return null;
  },
  /** A living hinge for an angle: the thinnest strip and the shortest length within the strain limit. */
  livingHinge({ angle, width, material, margin = 0.8 }, printer) {
    for (const t of lines(printer)) {
      const l = Math.ceil(((t * angle) / (2 * margin * material.strainLimit)) * 100) / 100,
        m = livingHingeModel({ flex: l, thickness: t, width }, material); // rounded up, so the margin holds
      return { flex: l, thickness: t, width, stiffness: m.stiffness, strain: m.strain(angle) };
    }
    return null;
  },
  /** A constant-force mechanism for a force over a stroke: the thinnest leaf (whole lines) and the length whose flat stretch covers the stroke at about the force. */
  constantForce({ force, stroke, width, material, margin = 0.8 }, printer) {
    material = need('size.constantForce', { force, stroke, width }, material);
    for (const t of lines(printer))
      for (let l = 20; l <= 120; l += 5) {
        const m = constantForceModel({ leaf: l, thickness: t, width }, material);
        if (m.flat.to >= stroke && m.flat.force >= force && m.strain(stroke) <= margin * material.strainLimit)
          return {
            leaf: l,
            thickness: t,
            width,
            crank: l / 2,
            force: m.flat.force,
            flat: m.flat,
            strain: m.strain(stroke),
          };
      }
    return null;
  },
};

/**
 * One report for a mechanism's worth of flexures: each one's print findings and its strain at the travel or angle
 * its pose gives it, and a line for the whole. Travels in mm for the ones that bend, angles in radians for the ones
 * that turn (`moves: 'turn'` in ports).
 * @param {{ name: string, kind: string, params: object, travel?: number, angle?: number, stop?: number | false }[]} parts
 * @param {{ line: number, layer: number, wall_min?: number }} printer @param {{ E: number, strainLimit?: number, name?: string }} material
 * @returns {{ findings: (import('./finding-type.mjs').Finding & { part: string })[], worst: { part: string, strain: number } | null, ok: boolean }}
 */
export function report(parts, printer, material) {
  if (!Array.isArray(parts))
    refuse('flexure.input', `report: parts is a list of { name, kind, params } (got ${said(parts)})`, {
      field: 'parts',
      got: parts,
    });
  parts.forEach((part, i) => {
    if (!part || typeof part !== 'object')
      refuse('flexure.input', `report: part ${i + 1} is { name, kind, params } (got ${said(part)})`, {
        field: `parts[${i}]`,
        got: part,
      });
  });
  const findings = [];
  let worst = null;
  for (const part of parts) {
    if (!Object.hasOwn(models, part.kind)) {
      findings.push({
        level: 'fail',
        text: `${part.name}: no model for ${part.kind} (kinds: ${Object.keys(models).join(', ')})`,
        code: 'flexure.kind',
        part: part.name,
      });
      continue;
    }
    const model = models[part.kind](part.params, material),
      turning = ports(part.kind, part.params).moves === 'turn';
    const travel = turning ? part.angle : part.travel,
      dims = { thickness: part.params.thickness ?? part.params.neck ?? part.params.bar, width: part.params.width };
    for (const f of printable(
      { ...dims, travel: turning ? undefined : travel, stop: part.stop },
      printer,
      material,
      model,
    ))
      findings.push({ ...f, part: part.name });
    if (travel != null && model.strain != null) {
      const e = typeof model.strain === 'function' ? model.strain(travel) : model.strain,
        limit = material.strainLimit; // (a bistable beam's strain is one number: it has one travel)
      if (turning && limit != null)
        findings.push({
          level: e <= limit ? 'pass' : 'fail',
          text: `${part.name}: at ${((travel * 180) / Math.PI).toFixed(1)}° the material sees ${(e * 100).toFixed(2)}% strain${e <= limit ? ', within' : ', over'} the limit of ${(limit * 100).toFixed(1)}%`,
          code: 'flexure.strain',
          part: part.name,
        });
      if (!worst || e > worst.strain) worst = { part: part.name, strain: e };
    }
  }
  const ok = !findings.some((f) => f.level === 'fail');
  findings.push({
    level: ok ? 'pass' : 'fail',
    text: worst
      ? `${parts.length} flexures; the most strained is ${worst.part} at ${(worst.strain * 100).toFixed(2)}%${ok ? ': all within their limits' : ''}`
      : `${parts.length} flexures`,
    code: 'mechanism',
    part: '',
  });
  return { findings, worst, ok };
}
