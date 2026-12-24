// v.frames: @rulecad/frames as a design gets it, reading the workspace's own profile, slot and material sets (a profile
// measured with cad measure --profile, with its outline beside it) before the kit's. No files are read here: the
// sandbox's runner imports this module, so it reads nothing and imports nothing that does. framesContext
// (lib/frames-context.mjs) reads the sets for the build, and the runner is handed what it found.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import * as frames from '@rulecad/frames';

// profileModel's third argument for a profile by name: the workspace's sets, and its measured outline if it has one
export const givenFor = (context, profile, given = {}) => {
  const name =
    typeof profile === 'string'
      ? context.sets?.[profile]
        ? profile
        : context.sets?.[`profile-${profile}`]
          ? `profile-${profile}`
          : null
      : null;
  const outline = name && context.outlines?.[name];
  return {
    ...given,
    sets: { ...(context.sets || {}), ...(given.sets || {}) },
    ...(outline && !given.outline ? { outline } : {}),
  };
};

/**
 * @rulecad/frames as a design gets it (v.frames): every export, with profileModel, slotModel, beamModel, beam, carrierModel
 * and carrier reading the workspace's own rule sets (a profile measured with cad measure --profile, with its outline, or
 * a slot measured by caliper on the slot coupon) before the kit's.
 * @param {{ sets?: Record<string, object>, outlines?: Record<string, object> }} [context] framesContext()'s
 * @returns {Record<string, any>}
 */
export function designFrames(context = {}) {
  const bound = { ...frames };
  // (a name is looked up in given.sets before the kit's, with or without its profile- prefix)
  bound.profileModel = (which, change = {}, given = {}) =>
    frames.profileModel(which, change, givenFor(context, which, given));
  bound.slotModel = (which, change = {}, given = {}) =>
    frames.slotModel(which, change, { ...given, sets: { ...(context.sets || {}), ...(given.sets || {}) } });
  bound.beamModel = (profile, o = {}) =>
    frames.beamModel(typeof profile === 'string' ? bound.profileModel(profile, {}, o.given) : profile, {
      ...o,
      given: givenFor(context, profile, o.given),
    });
  bound.beam = (m, o = {}) =>
    frames.beam(
      m?.kind === 'beam' || m?.kind === 'profile' ? m : typeof m === 'string' ? bound.profileModel(m, {}, o.given) : m,
      o,
    );
  // (a printed carrier drawn from the workspace's slot, as measured by caliper on the slot coupon)
  bound.carrierModel = (where, o = {}) =>
    frames.carrierModel(where, { ...o, given: givenFor(context, where, o?.given) });
  bound.carrier = (m, o = {}) =>
    frames.carrier(m, m?.kind === 'slot-carrier' ? o : { ...o, given: givenFor(context, m, o?.given) });
  return bound;
}
