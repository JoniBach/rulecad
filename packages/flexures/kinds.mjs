// Every flexure kind a mechanism can name, in one place: what each one is drawn by (its generator), what it does (its
// model), where it attaches (its ports), the beams the physics bends (its centre lines), and how the lamina treats it
// where it meets its bodies. compose.mjs (ports, models), physics.mjs (centrelines), the lamina's stages (layout.mjs,
// rest.mjs) and flooded.mjs all read this registry, so adding a kind is one entry here, and a kind with no entry is
// refused by name rather than given another kind's rounds, blocks and legs.
// test/kinds-registry.test.mjs holds every entry to having every slot.
//
// An entry's slots:
//   shape        the generator: params -> the flexure's JSCAD shape, drawn flat (core.mjs, curves.mjs)
//   model        (params, material) -> its model: stiffness, strain at a travel, the travel a strain allows
//   ports        (params, z) -> { root, end, moves, ... }: where it attaches, in its own frame (z: half its width up)
//   centrelines  (params) -> its centre lines in its own frame, each { path, thickness } (root at the origin, along
//                x); null when there is none beam theory can follow (a notch, a cartwheel, a shape of your own): the
//                physics then leaves the mechanism unsolved, and says which joint stopped it
//   ownBlocks    true when it is drawn with blocks of its own at its ends (guides, serpentines, hinges): it meets each
//                body once, through its block, and is rounded into the block already
//   ownRounds    true when it draws its own rounds where it meets its bodies, so the lamina adds none (every kind with
//                blocks of its own, and the curve, whose ends flare in true quarter circles)
//   leafLike     true when it moves as one leaf bending from its root (the pseudo-rigid-body leaf: its tip turns
//                about a point along it), rather than sliding along an axis or turning about a pivot
// Units: mm.
import { curve, curvePath, curveModel, curveLines } from './curves.mjs';
import {
  leaf,
  fixedGuided,
  parallelGuide,
  compoundGuide,
  foldedGuide,
  serpentine,
  waveSpring,
  pivotPair,
  notchHinge,
  ellipticalHinge,
  filletHinge,
  hyperbolicHinge,
  spiralSpring,
  pinnedLeaf,
  cartwheel,
  livingHinge,
  letJoint,
  bistable,
  constantForce,
  contactLeaf,
  parallelogram,
  tweezers,
  snapHook,
  waveSpringModel,
  waveSpringPath,
  pivotPairModel,
  leafModel,
  fixedGuidedModel,
  parallelGuideModel,
  compoundGuideModel,
  foldedGuideModel,
  serpentineModel,
  notchHingeModel,
  ellipticalHingeModel,
  filletHingeModel,
  hyperbolicHingeModel,
  spiralSpringModel,
  pinnedLeafModel,
  cartwheelModel,
  livingHingeModel,
  letJointModel,
  bistableModel,
  constantForceModel,
  contactLeafModel,
  parallelogramModel,
  tweezersModel,
  snapHookModel,
  beamProfile,
} from './core.mjs';
import { refuse } from '@rulecad/fea';

/** @typedef {{ at: number[], dir: number[] }} Port a point on a flexure and the direction a mating part faces from it */
/** @typedef {{ path: number[][], thickness: number[] }} Centreline a beam's line and the thickness of each span */
/**
 * @typedef {{
 *   shape: (p: object) => any,
 *   model: (p: object, material: any) => any,
 *   ports: (p: object, z: number) => { root: Port, end: Port, moves: 'x' | 'y' | 'turn', [name: string]: any },
 *   centrelines: ((p: object) => Centreline[]) | null,
 *   ownBlocks: boolean,
 *   ownRounds: boolean,
 *   leafLike: boolean,
 * }} Kind
 */

const X = [1, 0, 0],
  Y = [0, 1, 0],
  mX = [-1, 0, 0],
  mY = [0, -1, 0];
const SPANS = 24; // spans a shaped beam's profile is sampled in

// One straight beam of a flexure, along x at height y: one span when it is even, else its profile (a taper, rounds
// at its ends) sampled in SPANS spans, held at its ends as a leaf or as a guided beam
function beamLine(p, ends, y = 0) {
  const L = p.length,
    t = p.thickness;
  if (!(p.taper || p.fillet))
    return {
      path: [
        [0, y],
        [L, y],
      ],
      thickness: [t],
    };
  const half = beamProfile(p, ends),
    xs = Array.from({ length: SPANS + 1 }, (_, i) => (L * i) / SPANS);
  return { path: xs.map((x) => [x, y]), thickness: xs.slice(1).map((x, i) => 2 * half((x + xs[i]) / 2)) };
}

// The ports of a straight leaf from its root to its tip, moving across
const leafPorts = (p, z) => ({ root: { at: [0, 0, z], dir: mX }, end: { at: [p.length, 0, z], dir: X }, moves: 'y' });

/** @type {Record<string, Kind>} every flexure kind, by its generator's name */
export const KINDS = Object.freeze({
  curve: {
    shape: curve,
    model: curveModel,
    ports(p, z) {
      const c = curvePath(p),
        a = c.path[0],
        b = c.path.at(-1),
        d = (i, j) => {
          const u = [c.path[j][0] - c.path[i][0], c.path[j][1] - c.path[i][1]],
            l = Math.hypot(...u) || 1;
          return [u[0] / l, u[1] / l, 0];
        };
      return {
        root: { at: [a[0], a[1], z], dir: d(1, 0) },
        end: { at: [b[0], b[1], z], dir: d(c.path.length - 2, c.path.length - 1) },
        moves: p.moves ?? 'y',
        ...(p.moves === 'turn' ? { pivot: { at: [p.about[0], p.about[1], z], dir: [0, 0, 1] } } : {}),
      };
    }, // drawn where it is: its ends where its points start and stop
    centrelines: (p) => curveLines(p),
    ownBlocks: false,
    ownRounds: true, // (its ends flare into their seats in true quarter circles)
    leafLike: false,
  },
  waveSpring: {
    shape: waveSpring,
    model: waveSpringModel,
    ports(p, z) {
      const w = waveSpringPath(p),
        end = w.path.at(-1);
      return {
        root: { at: [0, 0, z], dir: mX },
        end: { at: [end[0], end[1], z], dir: p.turns % 2 ? X : mX },
        moves: 'y',
      };
    }, // squashed along its stack
    centrelines: (p) => [waveSpringPath(p)],
    ownBlocks: false,
    ownRounds: false,
    leafLike: false,
  },
  pivotPair: {
    shape: pivotPair,
    model: pivotPairModel,
    ports: (p, z) => ({
      root: { at: [0, 0, z], dir: mX },
      end: { at: [0, 0, z], dir: X },
      moves: 'turn',
      pivot: { at: [0, 0, z], dir: [0, 0, 1] },
    }), // the leaves meet at the origin: the pivot
    centrelines: (p) =>
      p.angles.map((a) => {
        // each leaf from its root, out along its line, in towards the point
        const r = (a * Math.PI) / 180,
          c = Math.cos(r),
          s = Math.sin(r),
          one = beamLine(p, 'guided');
        return {
          path: one.path.map(([x]) => {
            const d = p.near + p.length - x;
            return [c * d, s * d];
          }),
          thickness: one.thickness,
        };
      }),
    ownBlocks: false,
    ownRounds: false,
    leafLike: false,
  },
  leaf: {
    shape: leaf,
    model: leafModel,
    ports: leafPorts,
    centrelines: (p) => [beamLine(p, 'leaf')],
    ownBlocks: false,
    ownRounds: false,
    leafLike: true,
  },
  fixedGuided: {
    shape: fixedGuided,
    model: fixedGuidedModel,
    ports: leafPorts,
    centrelines: (p) => [beamLine(p, 'guided')],
    ownBlocks: false,
    ownRounds: false,
    leafLike: false,
  },
  parallelGuide: {
    shape: parallelGuide,
    model: parallelGuideModel,
    ports(p, z) {
      const end = Math.max(3, 2 * p.thickness),
        s = p.shuttle ?? end,
        b = p.base ?? end;
      return { root: { at: [-b, 0, z], dir: mX }, end: { at: [p.length + s, 0, z], dir: X }, moves: 'y' };
    },
    centrelines(p) {
      const y = (p.gap + p.thickness) / 2;
      return [beamLine(p, 'guided', y), beamLine(p, 'guided', -y)];
    },
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  compoundGuide: {
    shape: compoundGuide,
    model: compoundGuideModel,
    ports(p, z) {
      const end = Math.max(3, 2 * p.thickness),
        s = p.shuttle ?? end,
        b = p.base ?? end,
        c = p.clearance ?? p.gap / 2;
      return {
        root: { at: [-s - c - b, 0, z], dir: mX },
        end: { at: [-s, 0, z], dir: mX },
        moves: 'y',
        shuttle: { at: [-s, 0, z], dir: mX },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  foldedGuide: {
    shape: foldedGuide,
    model: foldedGuideModel,
    ports(p, z) {
      const e = p.end ?? Math.max(3, 2 * p.thickness),
        c = p.clearance ?? p.gap / 2,
        y2 = -(p.gap / 2 + p.thickness / 2);
      return {
        root: { at: [0, y2 - p.thickness / 2 - c - e, z], dir: mY },
        end: { at: [0, p.gap / 2 + p.thickness, z], dir: Y },
        moves: 'y',
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  serpentine: {
    shape: serpentine,
    model: serpentineModel,
    ports(p, z) {
      const step = p.pitch ?? 3 * p.thickness,
        last = (p.turns - 1) * step;
      return {
        root: { at: [0, 0, z], dir: mX },
        end: { at: [p.turns % 2 ? p.length : 0, last, z], dir: p.turns % 2 ? X : mX },
        moves: 'y',
      };
    },
    centrelines(p) {
      const L = p.length,
        t = p.thickness,
        step = p.pitch ?? 3 * t,
        joint = Math.max(1.5 * t, 1),
        path = [[0, 0]],
        th = [];
      for (let i = 0; i < p.turns; i++) {
        const end = i % 2 ? joint / 2 : L - joint / 2,
          last = i === p.turns - 1;
        path.push([last ? (i % 2 ? 0 : L) : end, i * step]);
        th.push(t);
        if (!last) {
          path.push([end, (i + 1) * step]);
          th.push(joint);
        }
      }
      return [{ path, thickness: th }];
    },
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  notchHinge: {
    shape: notchHinge,
    model: notchHingeModel,
    ports(p, z) {
      const a = p.arms ?? 4 * p.radius;
      return {
        root: { at: [0, 0, z], dir: mX },
        end: { at: [2 * a + 2 * p.radius, 0, z], dir: X },
        moves: 'turn',
        pivot: { at: [a + p.radius, 0, z], dir: [0, 0, 1] },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  ellipticalHinge: {
    shape: ellipticalHinge,
    model: ellipticalHingeModel,
    ports(p, z) {
      const a = p.arms ?? 4 * p.along;
      return {
        root: { at: [0, 0, z], dir: mX },
        end: { at: [2 * a + 2 * p.along, 0, z], dir: X },
        moves: 'turn',
        pivot: { at: [a + p.along, 0, z], dir: [0, 0, 1] },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  filletHinge: {
    shape: filletHinge,
    model: filletHingeModel,
    ports(p, z) {
      const a = p.arms ?? Math.max(3, 4 * p.radius),
        n = p.flex + 2 * p.radius;
      return {
        root: { at: [0, 0, z], dir: mX },
        end: { at: [2 * a + n, 0, z], dir: X },
        moves: 'turn',
        pivot: { at: [a + n / 2, 0, z], dir: [0, 0, 1] },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  hyperbolicHinge: {
    shape: hyperbolicHinge,
    model: hyperbolicHingeModel,
    ports(p, z) {
      const a = p.arms ?? 4 * p.along;
      return {
        root: { at: [0, 0, z], dir: mX },
        end: { at: [2 * a + 2 * p.along, 0, z], dir: X },
        moves: 'turn',
        pivot: { at: [a + p.along, 0, z], dir: [0, 0, 1] },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  spiralSpring: {
    shape: spiralSpring,
    model: spiralSpringModel,
    ports(p, z) {
      const f = 2 * Math.PI * p.turns,
        ro = p.hub + p.pitch * p.turns,
        c = Math.cos(f),
        s = Math.sin(f),
        Rb = p.anchor ?? Math.max(2, 2 * p.thickness),
        o = ro + Rb - p.thickness;
      return {
        root: { at: [o * c, o * s, z], dir: [c, s, 0] },
        end: { at: [0, 0, z], dir: [0, 0, 1] },
        moves: 'turn',
        pivot: { at: [0, 0, z], dir: [0, 0, 1] },
      };
    }, // the boss's centre, the hub's
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  pinnedLeaf: {
    shape: pinnedLeaf,
    model: pinnedLeafModel,
    ports(p, z) {
      const T = p.link ?? Math.max(2, 3 * p.thickness),
        e = p.ends ?? Math.max(3, 2 * p.thickness),
        n = 2 * (p.flex + T - p.thickness) + p.length;
      return { root: { at: [0, 0, z], dir: mX }, end: { at: [2 * e + n, 0, z], dir: X }, moves: 'y' };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  cartwheel: {
    shape: cartwheel,
    model: cartwheelModel,
    ports(p, z) {
      const r = p.hub ?? Math.max(2, 2 * p.thickness),
        Ro = r + p.spoke + (p.rim ?? 3),
        reach = p.arm ?? 2 * p.spoke;
      return {
        root: { at: [0, -Ro, z], dir: mY },
        end: { at: [Ro + reach, 0, z], dir: X },
        moves: 'turn',
        pivot: { at: [0, 0, z], dir: [0, 0, 1] },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  livingHinge: {
    shape: livingHinge,
    model: livingHingeModel,
    ports(p, z) {
      const a = p.arms ?? 10;
      return {
        root: { at: [-a, 0, z], dir: mX },
        end: { at: [p.flex + a, 0, z], dir: X },
        moves: 'turn',
        pivot: { at: [p.flex / 2, 0, z], dir: [0, 0, 1] },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  letJoint: {
    shape: letJoint,
    model: letJointModel,
    ports(p) {
      const a = p.panel ?? p.width,
        c = p.slot / 2 + p.bar + p.slot,
        h = p.thickness;
      return {
        root: { at: [-(a + c), 0, h / 2], dir: mX },
        end: { at: [a + c, 0, h / 2], dir: X },
        moves: 'turn',
        pivot: { at: [0, 0, h / 2], dir: Y },
      };
    }, // (printed on its face: its height is its thickness)
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  bistable: {
    shape: bistable,
    model: bistableModel,
    ports(p, z) {
      const e = p.ends ?? Math.max(3, 3 * p.thickness);
      return {
        root: { at: [-e, 0, z], dir: mX },
        end: { at: [p.length / 2, p.rise, z], dir: Y },
        moves: 'y',
        far: { at: [p.length + e, 0, z], dir: X },
      };
    },
    centrelines: null,
    ownBlocks: true,
    ownRounds: true,
    leafLike: false,
  },
  constantForce: {
    shape: constantForce,
    model: constantForceModel,
    ports(p, z) {
      const s = p.slider ?? Math.max(3, 2 * p.thickness);
      return {
        root: { at: [-s, 0, z], dir: mX },
        end: { at: [p.leaf, 0, z], dir: X },
        moves: 'x',
        pin: { at: [p.leaf, 0, z], dir: [0, 0, 1] },
      };
    },
    centrelines: null,
    ownBlocks: false,
    ownRounds: false,
    leafLike: false,
  },
  contactLeaf: {
    shape: contactLeaf,
    model: contactLeafModel,
    ports: leafPorts,
    centrelines: (p) => [beamLine(p, 'leaf')],
    ownBlocks: false,
    ownRounds: false,
    leafLike: true,
  },
  parallelogram: {
    shape: parallelogram,
    model: parallelogramModel,
    ports(p, z) {
      const R = p.radius,
        bar = p.bar ?? 6,
        top = bar / 2 + R + p.link + R + bar / 2;
      return { root: { at: [p.apart / 2, 0, z], dir: mY }, end: { at: [p.apart / 2, top, z], dir: Y }, moves: 'x' };
    },
    centrelines: null,
    ownBlocks: false,
    ownRounds: false,
    leafLike: false,
  },
  tweezers: {
    shape: tweezers,
    model: tweezersModel,
    ports(p, z) {
      const bar = p.bar ?? 4,
        jaw = p.jaw ?? 6;
      return {
        root: { at: [0, 0, z], dir: mX },
        end: { at: [bar + p.arm + jaw, 0, z], dir: X },
        moves: 'y',
        jaws: [
          { at: [bar + p.arm + jaw, p.open / 2, z], dir: mY },
          { at: [bar + p.arm + jaw, -p.open / 2, z], dir: Y },
        ],
      };
    },
    centrelines: null,
    ownBlocks: false,
    ownRounds: false,
    leafLike: false,
  },
  snapHook: {
    shape: snapHook,
    model: snapHookModel,
    ports: leafPorts,
    centrelines: (p) => [beamLine(p, 'leaf')],
    ownBlocks: true,
    ownRounds: true,
    leafLike: true,
  },
});

/** The slots every entry has, in KINDS's order (the registry's test holds every entry to them) */
export const SLOTS = Object.freeze(['shape', 'model', 'ports', 'centrelines', 'ownBlocks', 'ownRounds', 'leafLike']);

/**
 * A flexure kind's entry, or a refusal (code `flexure.kind`) naming the kinds there are when it has none: a kind the
 * registry doesn't know is never given another's ports, rounds, blocks or legs.
 * @param {string} kind the generator's name (leaf, notchHinge, compoundGuide, …)
 * @param {string} [what] what was asked for, to open the refusal (default 'no flexure kind')
 * @returns {Kind}
 */
export function kindOf(kind, what = 'no flexure kind') {
  if (typeof kind === 'string' && Object.hasOwn(KINDS, kind)) return KINDS[kind];
  refuse('flexure.kind', `${what} ${kind}: give a generator's name (${Object.keys(KINDS).join(', ')})`, {
    field: 'kind',
    got: kind,
  });
}
