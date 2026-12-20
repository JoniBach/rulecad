// Lamina mechanisms: a whole mechanism drawn in one plane and printed flat, the way working printed blasters are
// made (Howell's lamina emergent mechanisms; the BYU one-piece blaster, PLOS ONE 2026). Everything is a 2D shape
// extruded the same height off the bed, so every flexure bends within its layers, every moving part stands on the
// bed, and every clearance is a slot in the drawing. The mechanism is a tree of rigid bodies joined to the ground
// and to each other by flexures; states say how far each flexure is moved, and the checks read them:
//   free       at rest, everything clears everything it isn't joined to by the printer's gap (else it fuses), and
//              each flexure touches its two bodies and nothing else
//   stops      something hard stops each flexure before its strain limit (displacement-driven design: the travel,
//              not the force, sets the stress)
//   strain     each flexure's strain at the most any state moves it, and how it prints
//   states     nothing that isn't joined runs into anything in any state, or on the way between them
//   holds      a latch holds: in a state, moving a flexure back towards rest runs its body into the catch
//   energy     what each state stores, and the forces
//   bodies     each body, though it moves as a rigid piece, under what pushes on it at the worst moment of each
//              step: its peak strain against the limit, and how far it bends against its spring's travel
// Flexures are drawn bent between states by their own shape: each point moves by the part of its joint's motion
// that its distance along the flexure (from root to tip, inside the shape) gives it. Units: mm, N, degrees.
//
// lamina() is a pipeline of named stages over one mechanism object (mechanism.mjs, which lists them and where each
// lives): read the spec, lay out the parts, their motion, the checks at rest, the kinematics, the energy, the
// physics, the print, the frames and the room, the bodies, and the report. The plane's geometry is plane.mjs; a
// flexure drawn bent and its finite-element peak are bent.mjs; a flooded frame is flooded.mjs; the slow stages are
// kept between builds by cache.mjs.

import { material as asMaterial, refuse } from '@rulecad/fea';
import * as flexures from './core.mjs';
import { timer } from './cache.mjs';
import { ready } from './plane.mjs';
import { flooded } from './flooded.mjs';
import { readSpec } from './mechanism.mjs';
import { layOut } from './layout.mjs';
import { moves } from './motion.mjs';
import { rigidCheck, seatCheck, freeCheck } from './rest.mjs';
import { statesOf, kinematics, energyCheck } from './kinematics.mjs';
import { strainAndStops } from './strain.mjs';
import { solvePhysics, readPhysics } from './behaviour.mjs';
import { printStage } from './print3d.mjs';
import { planFrames, beamFrames, roomCheck } from './frames.mjs';
import { bodyStage } from './bodies.mjs';
export { timer }; // (kept here too, for anything that took it from this module)
// The stages, in the order lamina() runs them, for an editor that shows each step. @internal: not part of the
// package's public names (flexures.mjs leaves them out); each is documented where it lives
export {
  readSpec,
  layOut,
  moves,
  rigidCheck,
  seatCheck,
  freeCheck,
  statesOf,
  kinematics,
  strainAndStops,
  energyCheck,
  solvePhysics,
  readPhysics,
  printStage,
  planFrames,
  beamFrames,
  roomCheck,
  bodyStage,
};

/**
 * What lamina() hands back, from the mechanism its stages made: the print (the solid, and the loose parts printed
 * beside it), the findings, the energy each state stores, the frames (as the beams solved them, or as planned) and
 * the planned ones, the print and the outlines in any state, and the mechanism as plain data (its states, its
 * joints, the physics' force curves and the shot). @internal: the last stage of lamina(), for an editor that shows
 * each step; not part of the package's public names.
 * @param {object} mech the mechanism, every stage run
 * @returns {object} lamina()'s result
 */
export function resultOf(mech) {
  const { spec, findings, energy, frames, planned, solve, state, shapesAt, extrude, outline } = mech;
  const { height, seq, states, material, sim, joints, follows } = mech;
  return {
    parts: { body: mech.solid, ...(spec.loose || {}) },
    findings,
    energy,
    frames,
    planned: planned ?? frames,
    at: (s) => extrude(shapesAt(solve(state(s)).v)),
    outlines: (s) => outline(solve(state(s)).v),
    mechanism: {
      height,
      sequence: seq,
      states: Object.keys(states),
      limit: material.strainLimit,
      ...(sim
        ? {
            curves: sim.transitions.map((tr) => ({
              from: tr.from,
              to: tr.to,
              curve: tr.curve,
              events: tr.events.map((e) => ({ body: e.body, t: e.t, jump: e.jump })),
              ...(tr.holding ? { holding: tr.holding } : {}),
            })),
            physical: true,
            friction: sim.friction,
            ...(sim.trip ? { trip: sim.trip } : {}),
            ...(sim.fire
              ? {
                  shot: {
                    from: spec.fire.from,
                    disc: spec.fire.disc,
                    exit: sim.fire.exit,
                    stored: sim.fire.stored,
                    speeds: sim.fire.speeds,
                  },
                }
              : {}),
          }
        : {}),
      joints: Object.fromEntries(
        Object.entries(joints).map(([n, j]) => [
          n,
          { from: j.from, to: j.to, kind: j.kind || 'own', ...(follows[n] ? { follows: follows[n].by } : {}) },
        ]),
      ),
    },
  };
}

// ---------- the mechanism ----------
// LAMINA_TIMES=1 prints each stage's time to stderr (where a long build's minutes go: timer, in cache.mjs)
/**
 * A mechanism in one plane, printed flat.
 * @param {object} spec
 * @param {number} spec.height how tall it prints (z): every part's height, and the flexures' width
 * @param {number} spec.gap the least gap that prints apart: the printer's gap for parts printed in place
 * @param {{ E: number, strainLimit: number, name?: string }} spec.material (flexureMaterial(rules) makes one)
 * @param {{ line: number, layer: number, wall_min?: number }} [spec.printer] for the flexures' print findings
 * @param {object | object[]} spec.ground the fixed body: 2D shapes (or prisms, read as their outlines)
 * @param {Record<string, object>} [spec.bodies] the rigid moving bodies, drawn at rest
 * @param {Record<string, { kind?: string, params?: object, at?: number[], angle?: number, shape?: object, from: string, to: string,
 *   axis?: number[], pivot?: number[], stiffness?: number }>} spec.joints a flexure from one body (or 'ground') to another:
 *   a generator's kind and params placed at `at`, turned `angle` degrees (its root at `at`, its length along the turned x),
 *   or your own `shape` with how its `to` end moves (`axis`, a unit direction, or `pivot`, a point) and its `stiffness`
 *   (N/mm, or N·mm a degree for a pivot). A curve given `pin: { d, at, under, clearance?, lip?, lift?, base? }` turns
 *   on a pin printed in place at `at`, standing on `from` on a floor (`under`) and capped; the curve only springs it
 * @param {Record<string, Record<string, number>>} [spec.states] how far the joints you move are moved in each state:
 *   mm along an axis, degrees about a pivot; a leaf's (leaf, snapHook, contactLeaf) is its tip's travel in mm. rest is
 *   all zeros. A follower set by a state (a trigger pulled) starts there, and gives further if it must.
 * @param {Record<string, { by: string[], give?: 1 | -1 }>} [spec.follows] joints moved by contact, not only by hand (a
 *   latch, a sear, a pusher a sear presses back): wherever the bodies `by` run into one, it gives (in the `give`
 *   direction of its travel) just as far as it must to clear them, and springs back when they've passed. A joint being
 *   moved from one state to the next drives; one standing still gives. A contact steeper than friction lets a push turn
 *   into the give (a square face) can't push it: there the driver jams, which is what a latch is for and what a
 *   trigger must undo.
 * @param {string[]} [spec.sequence] the states in the order they happen; every step between two is checked
 * @param {Record<string, [string, string][]>} [spec.holds] in a state, [joint, catch]: the joint pushing back towards
 *   rest must jam on the catch, or run into it
 * @param {Record<string, object>} [spec.loose] parts printed beside it, not joined (a disc), as 3D shapes
 * @param {(solid: object) => object} [spec.finish] 3D work on the printed solid (holes through it, chamfers)
 * @param {false | { steps?: number, force?: number, contact?: number, friction?: number, iterations?: number }} [spec.physics]
 *   the mechanism solved as it would behave (physics.mjs): off with false (then only the flexures' room is looked at,
 *   bent as the kinematic model draws them); `iterations`, the most the solver takes at a step (80)
 * @param {{ step: string, joint?: string, peak?: number[], click?: number, end?: number[] }[]} [spec.requires] what a
 *   driven step's force curve must do: its peak and end force (N), and the share it drops after its peak (a click)
 * @param {number} [spec.round] every inside corner of the ground and the bodies rounded to this radius
 * @param {object | object[]} [spec.fixtures] fixed shapes the physics sees but the print leaves out (another layer's walls)
 * @param {Record<string, { shape: object, mass: number }>} [spec.free] parts not joined to anything and not printed
 *   with it (a disc): in the physics only, held still while a hand works the mechanism, mass in grams
 * @param {Record<string, number[]>} [spec.grips] where a hand takes a joint's body to drive it, at rest (a trigger's
 *   blade, where the finger pulls): its force curve is then the finger's. Default: the body's centre
 * @param {{ from: string, disc: string, hold?: Record<string, number>, duration?: number, dt?: number, most?: number, least?: number, seat?: number[] }} [spec.fire] let go
 *   from a state and step through time, a hand keeping the joints in `hold` at those travels (a finger on the trigger):
 *   the bodies' speeds and the disc's exit speed and energy (J), against `most`; where the rest of what the springs
 *   stored has gone as it leaves, and the mass added to keep the steps stable (warned past a tenth). `dt`: the time
 *   step, s (default from the flexures' shortest element, at most 3 µs)
 * @param {{ slack?: number, steps?: number, cell?: number, friction?: number | { pass?: number, hold?: number }, step?: number, bite?: number, side?: number, body?: boolean }} [spec.check]
 *   how deep a touch may be (default a tenth of the gap); the fewest steps between states (8), and the most any body
 *   moves in one (`step`, a quarter of a mm); the grid flexures are bent on (a quarter of the thinnest); friction at
 *   contacts, the cautious way for each check: `pass` for what must move (0.5), `hold` for what must hold (0.1); `bite`:
 *   the least a catch's load must press it in, in degrees (5); `side`: the push across the plane (N, default the hand's
 *   pull 15° off the plane); `body: false` leaves out the bodies' strength (lamina.body)
 * @returns {Promise<{ parts: Record<string, object>, findings: object[], energy: Record<string, number>, at: (state: string | object) => object,
 *   outlines: (state: string | object) => Record<string, number[][][]>, frames: object[], mechanism: object }>} (async: the plane's
 *   geometry is manifold-3d's WASM, loaded the first time)
 */
export async function lamina(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec))
    refuse(
      'lamina.input',
      `lamina: give the mechanism, { ground, bodies, joints, height, gap, material } (got ${flexures.said(spec)})`,
      { field: 'spec', got: spec },
    );
  await ready();
  if (spec.flood) return flooded(spec, lamina); // (handed the solver, so flooded.mjs needn't import this module back)
  const mech = readSpec(spec);
  layOut(mech);
  moves(mech);
  mech.mark('set up');
  rigidCheck(mech);
  seatCheck(mech);
  mech.mark('rigid and seats');
  freeCheck(mech);
  statesOf(mech);
  await kinematics(mech);
  mech.mark('holds');
  energyCheck(mech);
  mech.mark('energy');
  await solvePhysics(mech);
  readPhysics(mech);
  mech.mark('physics');
  printStage(mech);
  planFrames(mech);
  beamFrames(mech);
  await roomCheck(mech);
  mech.mark('across');
  // ---- bodies: the physics moves each body as a rigid piece, so whether a catch's lip or a trigger bends or snaps
  // under what pushes on it is a plate of its own, held where its flexures and pins meet it (bodies.mjs) ----
  if (spec.check?.body !== false) await bodyStage(mech);
  mech.mark('bodies');
  return resultOf(mech);
}

/**
 * A material for flexures from its rule set ({ modulus, strength }): the strain it may see is its strength over its
 * modulus, the strain where it starts to yield, over a safety factor. The ratio is the figure of merit for compliant
 * mechanisms (Howell): the higher it is, the further a flexure of a given size can bend. PLA's is about 1.5%,
 * PETG's 1.9%, nylon's higher still. A rubber (TPU) is different: it never yields as a plastic does, and its strength
 * over its modulus (3.2 for TPU 95A) is far past where its stiffness holds. Its rule set gives flex_strain, the strain
 * a flexure in it is sized to, and that is the limit as it stands (it is a design figure already, not divided again).
 * @param {{ modulus: number, strength: number, name?: string, density?: number, flex_strain?: number }} rules the
 *   rule set's values, or the rule set itself ({ name, rules: { modulus: { value }, ... } }), or { E, strength }
 * @param {{ safety?: number }} [o] (default 1.5)
 */
export function flexureMaterial(rules, { safety = 1.5 } = {}) {
  // a safety factor divides the strain a material yields at: under 1 it allows more than that (0 allows any strain at
  // all, and an infinite limit passes every strain check), below 0 it makes a limit no flexure can meet
  if (!(typeof safety === 'number' && Number.isFinite(safety) && safety >= 1))
    refuse(
      'flexure.material',
      `flexureMaterial: safety is a factor of 1 or more, the strain it yields at over the strain a flexure may see (got ${flexures.said(safety)}): 1.5 is the default`,
      { field: 'safety', got: safety },
    );
  const { modulus, strength, name, density, flex_strain } = asMaterial(rules) ?? {};
  if (!(modulus > 0) || !(strength > 0))
    refuse(
      'flexure.material',
      `flexureMaterial: a flexure material needs its modulus and strength in MPa, as a rule set gives them (got ${flexures.said(modulus)} and ${flexures.said(strength)})`,
      { field: modulus > 0 ? 'strength' : 'modulus', got: modulus > 0 ? strength : modulus },
    );
  if (flex_strain !== undefined && !(flex_strain > 0 && flex_strain < flexures.STRAIN_CAP))
    refuse(
      'flexure.material',
      `flexureMaterial: a flexure material's flex_strain is the strain a flexure in it is sized to, a fraction above 0 and under ${flexures.STRAIN_CAP}: 0.25 for 25% (got ${flexures.said(flex_strain)})`,
      { field: 'flex_strain', got: flex_strain },
    );
  const yieldStrain = strength / modulus;
  if (flex_strain === undefined && yieldStrain > flexures.STRAIN_CAP)
    refuse(
      'flexure.material',
      `flexureMaterial: a flexure material with a strength over its modulus of ${yieldStrain.toFixed(2)} is a rubber, whose stiffness does not hold that far: give its flex_strain (the rule set's), the strain a flexure in it is sized to`,
      { field: 'flex_strain', got: flex_strain },
    );
  return {
    E: modulus,
    strength,
    yieldStrain,
    strainLimit: flex_strain ?? yieldStrain / safety,
    safety,
    ...(name ? { name } : {}),
    ...(density ? { density } : {}),
  }; // density g/cm³, for firing
}
