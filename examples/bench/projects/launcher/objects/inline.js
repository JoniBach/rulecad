// The launcher's action in line, one flat print. What flies is kept light, because the disc only gets its share of
// everything moving with it: a shuttle between the spring's two arms (a block the arms meet, a thin spine forward, a
// tooth under it and a nose whose hollow holds the disc's edge), and the arms, each a curve shaped by the beam solver
// (../shape-inline.mjs). What only draws stays behind: the pull ring on a slide, whose stem's lip hooks the head on
// the shuttle's tail (both leaning, so the pull draws the lip down on to it) and pulls the shuttle back, then goes home
// on a spring of its own (../shape-slide.mjs) while the trigger holds the shuttle; a pin of the frame's in a slot up
// the stem's tail, hung between two straps, keeps it from pitching and wedging in its channel, and in the plane. The shuttle's tooth is a filled triangle, its back
// sloping up into the spine. The trigger, under the shuttle ahead of the arms, is its own sear: its hook's face leans
// back past square to the line of its hinge, so the spring's pull turns it into the tooth, and the finger, in the crook
// in front of its body, turns it down and lets the shuttle go. The frame is flooded: solid everywhere inside the outline
// but the room the moving parts sweep; the disc and the shuttle's nose run in a channel open over the top (no roof
// at the barrel's front to stop the shot), ledges of floor under the disc. Holes in the corners take snap pins, should a plate either side ever
// be wanted. The variant `catch` prints the front half alone (the arms, the shuttle, the catch, the trigger and the
// tunnel), drawn by a knob on the shuttle's tail: the catch tried in print before the whole.
import jscad from '@jscad/modeling'
import { layout, catchOf, slideOf } from './inline-layout.mjs'
import { shaped } from './inline-spring.mjs'
import { shaped as hingeShaped } from './inline-hinge.mjs'
import { shaped as slideShaped } from './inline-slide.mjs'
const { polygon, circle, roundedRectangle } = jscad.primitives
const { subtract, union } = jscad.booleans
const { offset } = jscad.expansions
const { translate } = jscad.transforms

const rect = (x0, y0, x1, y1) => polygon({ points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] })
// every outside corner rounded: shrunk with sharp corners, then grown back round. (JSCAD's inward offset with round
// corners loops outwards at a sharp turn, which the outward one grew into a ball outside the shape, as it did at the
// trigger's front)
const rounded = (shape, r, segments) => offset({ delta: r, corners: 'round', segments }, offset({ delta: 0 - r, corners: 'edge' }, shape))

export function main (v) {
  const f = v.flexures, g = v.gap
  const material = f.flexureMaterial({ modulus: v.petg.modulus, strength: v.petg.strength, density: v.petg.density, name: 'PETG' }, { safety: v.safety })
  const printer = { line: v.x1c.line, layer: v.x1c.layer, wall_min: v.x1c.wall_min }
  const L = layout(v, f)
  // Each spring as shaped for this very job: if the layout or the rules have moved since, shape it again
  const same = (s, j, script) => { if (s.job !== JSON.stringify({ ...j, E: material.E, limit: material.strainLimit })) throw new Error(`a spring was shaped for another layout or material: run node examples/bench/projects/launcher/${script}`) }
  same(shaped, L.job, 'shape-inline.mjs')
  const spring = { ...shaped.params, into: v.into, fillet: v.spring_round }, height = shaped.params.width // printed as tall as the shaping found it must be
  const C = catchOf(v, height), S = slideOf(v, f, height)
  const piece = v.catch_piece > 0 // the catch test piece (below)
  same(hingeShaped, C.hingeJob, 'shape-hinge.mjs')
  same(slideShaped, S.job, 'shape-slide.mjs')
  const hinge = { ...hingeShaped.params, into: v.into, fillet: v.hinge_round }, home = { ...slideShaped.params, into: v.into, fillet: v.spring_round }

  // Along the barrel: the trigger's front, then the channel the disc runs in (its floor from just ahead of the trigger),
  // the loaded disc's middle ahead of where the tooth's follow-through reaches
  const r = v.launcher.disc / 2, slot = r + v.slide, out = L.top + v.wall
  const triggerFront = C.xs + v.head + v.ramp, floorFrom = triggerFront + v.room + 1, roofFrom = C.reachFront + v.room // (the floor's ledges let the tooth by)
  const loadedBack = Math.max(floorFrom, roofFrom) + 2 - r, noseFront = loadedBack - g + C.cock, front = loadedBack + 2 * slot + v.wall

  // The shuttle: the block the arms meet, the spine, the nose, the tooth, the tail
  const face = (dx) => (y) => C.xs + dx - (y - C.yc) * (C.n[1] / C.n[0]) // the hooked faces' line, moved along by dx: leaning back, square to the normal
  const toothFace = face(C.cock), toothBack = C.toothFront - v.tooth_w
  // its front leans to match the hook's face, and is a little round: tangent to that face where the tooth bears, falling
  // back from it either way, so tipped a little it rolls rather than bearing on its corner
  const t = [0 - C.n[1], C.n[0]], bear = [C.xs + C.cock, C.yc], sOf = (y) => (y - bear[1]) / t[1]
  const dropAt = (s) => (Math.abs(s) <= v.engage ? (s * s) / (2 * v.face_r) : (v.engage * v.engage) / (2 * v.face_r) + ((Math.abs(s) - v.engage) * v.engage) / v.face_r) // (round over the engagement, on along its tangent beyond)
  const roundFace = Array.from({ length: v.face_steps + 1 }, (_, i) => { const y = C.toothLow + v.chamfer + ((C.spineLow + v.round - C.toothLow - v.chamfer) * i) / v.face_steps, drop = dropAt(sOf(y)); return [toothFace(y) - drop * C.n[0], y - drop * C.n[1]]; })
  // Filled: its back slopes up from the foot into the spine, a gusset, so it has no neck to bend at, it stiffens the
  // spine where the catch pulls on it, and it rides the hook's ramp on a long slope as it's drawn
  const toothRoot = toothBack - v.tooth_gusset
  const tooth = polygon({ points: [[toothRoot, C.spineLow + v.round], [toothBack + v.tooth_w / 2, C.toothLow], [toothFace(C.toothLow) - v.chamfer, C.toothLow], ...roundFace] })
  const R = r + g, hollow = Array.from({ length: v.hollow_steps + 1 }, (_, i) => { const y = v.nose_w / 2 - (v.nose_w * i) / v.hollow_steps; return [noseFront + g + r - Math.sqrt(R * R - y * y), y]; }) // the nose's hollow, round the disc's edge
  const shuttle = [
    rect(0 - v.bar_back, 0 - L.half, v.bar_back, L.half),
    rect(v.bar_back - v.round, 0 - v.spine / 2, noseFront - v.nose_l + v.round, v.spine / 2),
    polygon({ points: [[noseFront - v.nose_l, 0 - v.nose_w / 2], ...hollow.slice().reverse(), [noseFront - v.nose_l, v.nose_w / 2]] }),
    tooth,
    // the tail: a bar back from the block with a slot up it, the slide's pin in the slot (in the test piece, draw it by
    // the slot with a finger or a pin)
    subtract(rect(S.tailEnd, 0 - v.link_tail / 2, S.back + v.round, v.link_tail / 2), rounded(rect(S.slot[0], 0 - S.rp - g, S.slot[1], S.rp + g), S.rp + g - v.hair, v.smooth)),
  ]

  // The slide: the ring on its stem, the stem's front square behind the shuttle's tail, and the link's pin ahead of it in
  // the tail's slot, between two straps from the stem's front, over the tail and under it (a clevis)
  const linkPin = circle({ radius: S.rp, center: [S.pin, 0], segments: v.smooth })
  const strap = union(rect(S.front - v.strap_into, 0 - v.strap_w / 2, S.pin, v.strap_w / 2), circle({ radius: v.strap_w / 2, center: [S.pin, 0], segments: v.smooth }))
  // A slot up the stem's tail, closed at both ends, and a pin of the frame's standing in it, hung between two straps
  // from the handle, over the tail and under it: the link's own mechanism again. The pin bears on the slot's sides far
  // behind the front of the stem, so the stem can't pitch across its channel and wedge, and the straps keep the tail in
  // the plane. (Above the middle, so the half under it, over the slide's spring, is the stem's full half; the half over
  // it is the ring's solid back, and behind the ring the tail stands taller)
  const G = S.guide, guideSlot = rounded(rect(G.slot[0], G.at[1] - G.r - v.fit, G.slot[1], G.at[1] + G.r + v.fit), G.r + v.fit - v.hair, v.smooth)
  const guidePost = circle({ radius: G.r, center: G.at, segments: v.smooth })
  const guideStrap = union(rect(S.end - G.travel - v.fit - v.strap_into, G.at[1] - v.strap_w / 2, G.at[0], G.at[1] + v.strap_w / 2), circle({ radius: v.strap_w / 2, center: G.at, segments: v.smooth }))
  const tailTop = rect(S.end, v.stem_h / 2 - v.round, S.ringBack + v.round, v.tail_tall)
  const stem = (x) => subtract(x, guideSlot)
  const stem0 = rect(S.end, 0 - v.stem_h / 2, S.front, v.stem_h / 2)
  const ring = subtract(union(circle({ radius: S.R, center: S.ringAt, segments: v.smooth }), rect(S.ringBack, 0, S.ringAt[0], S.ringAt[1])), circle({ radius: v.ring_in, center: S.ringAt, segments: v.smooth })) // its back filled out solid down to the stem
  const slide = [stem(stem0), stem(ring), stem(tailTop), linkPin]

  // The trigger: one solid part, its own sear. Its top carries the hook, ahead of the cocked tooth (the hooked face
  // behind, a flat top, a ramp in front for the tooth to ride as it's drawn back); its front comes down and curves back
  // to its toe on the frame's bottom, the finger's crook; its back runs up under the hinge to the hinge's tip
  const bottom = 0 - out + v.trigger_floor, hookFace = face(0), headTop = C.toothLow + v.engage
  const rear = C.tip[0] - v.into, along = (x) => C.tip[1] + (x - C.tip[0]) * (C.u[1] / C.u[0]) // the hinge's line
  // (its finger part, the crook, toe and heel, drawn turned forward about the hinge's middle by rest_up: with the pull
  // that much longer, pulled right back it comes to where it did before, and the frame behind it stands as it was)
  const turned = C.turned
  const neck = turned([triggerFront, C.under - v.trigger_neck]), toe = turned([v.trigger_toe, bottom]), heel = turned([v.trigger_heel, bottom])
  const crook = Array.from({ length: v.crook_steps + 1 }, (_, i) => { const t = i / v.crook_steps, ex = toe[0] - neck[0], ey = toe[1] - neck[1], l = Math.hypot(ex, ey), b = v.crook * Math.sin(Math.PI * t); return [neck[0] + ex * t + (ey / l) * b, neck[1] + ey * t - (ex / l) * b]; }) // bowed in from the straight line, a hollow for the finger
  const body = polygon({ points: [[rear, C.under], [triggerFront, C.under], ...crook, heel, turned([v.trigger_heel, bottom + v.heel_h]), [rear - v.trigger_waist, along(rear - v.trigger_waist) - v.hinge_clear], [rear, along(rear) - v.hinge_clear]] })
  // and a shoulder behind the hook, up round the hinge's tip, just behind where the tooth is drawn to
  const shoulderTop = Math.min(C.tip[1] + v.hinge_clear, C.spineLow - g - v.room), shoulderFront = C.xs + C.cock - L.draw - v.tooth_w - v.room
  // (its front corner cut back along the tooth's slope where the drawn tooth comes over it)
  const shoulder = subtract(rounded(rect(rear - v.trigger_waist, C.under - v.round * 2, shoulderFront, shoulderTop), v.round, v.smooth), offset({ delta: v.room + g, corners: 'round', segments: v.smooth }, translate([0 - L.draw, 0], tooth)))
  const sear = [
    rounded(body, v.trigger_round, v.smooth), shoulder,
    polygon({ points: [[hookFace(C.under), C.under], [triggerFront - v.round, C.under], [C.xs + v.head, headTop], [hookFace(headTop) + v.chamfer, headTop], [hookFace(headTop - v.chamfer), headTop - v.chamfer]] }), // the hook, solid all through
  ]
  const finger = [toe[0] + (neck[0] - toe[0]) * v.finger_at, toe[1] + (neck[1] - toe[1]) * v.finger_at] // where the finger pulls it, on the crook's face

  // The frame: the outline, flooded but for what moves, the disc's tunnel and the finger's room
  // The catch test piece: the front half alone (the arms, the shuttle, the catch, the trigger and the tunnel), drawn by
  // a knob on the shuttle's tail through the open room over it; no slide, ring or their spring
  const back = piece ? 0 - v.reach - v.wall - v.piece_back : S.end - S.slack - L.draw - v.handle // (behind the drawn slide, the handle)
  const outline = roundedRectangle({ size: [front - back, out * 2], center: [(front + back) / 2, 0], roundRadius: v.corner, segments: v.smooth })
  // in front of the crook, under the tunnel's floor: the hollow the finger sits in, its back the crook's own face (so no
  // lip of frame is left in it), and the room ahead of it, its far corners rounded
  const crookHollow = polygon({ points: [...crook, [neck[0], bottom]] })
  const fingerRoom = union(crookHollow, rounded(rect(neck[0] - v.finger_round, bottom, front - v.wall - v.finger_wall, neck[1]), v.finger_round, v.smooth))
  // (three in the corners; the fourth behind the stem's drawn end, since the slide's spring has the back corner below)
  const holes = [[back + v.plate_in, out - v.plate_in], [front - v.plate_in, out - v.plate_in], [front - v.plate_in, 0 - out + v.plate_in], piece ? [back + v.plate_in, 0 - out + v.plate_in] : [back + v.plate_low_in, v.plate_low]].map((at) => ({ at, diameter: v.plate_hole, wall: v.plate_wall }))
  // The disc lies flat in the channel ahead of the cocked nose, and leaves through the front. The floor under it stands
  // on the frame either side and the disc slides on it; nothing over it
  const channel = rect(loadedBack - g, 0 - slot, front + 1, slot)
  // (over the spine, a little more room than round the rest of the shuttle: the frame there bends towards it under the
  // springs' pull, and under it the room stays the gap, so the catch's pull can't tip it down)
  const spineTop = rect(v.bar_back, v.spine / 2, noseFront - v.nose_l + v.overshoot, v.spine / 2 + g + v.spine_top_clear)
  const disc = circle({ radius: r, center: [loadedBack + v.load_gap + r, 0], segments: v.smooth })
  const bridges = [
    // the floor: two ledges off the slot's walls, either side of where the nose and the tooth pass (they run between, not over)
    { shape: rect(loadedBack - g, v.nose_w / 2 + v.room, front, slot + v.bridge_foot), depth: v.floor_depth, gap: v.floor_gap, side: 'bottom' },
    { shape: rect(Math.max(loadedBack - g, floorFrom) + v.lower_ledge, 0 - slot - v.bridge_foot, front, C.toothLow - v.room), depth: v.floor_depth, gap: v.floor_gap, side: 'bottom' }, // (the lower one ahead of the trigger's swing)
    { shape: rect(Math.max(noseFront + v.overshoot, C.reachFront) + v.room + v.strip_clear, 0 - slot - v.bridge_foot, front, slot + v.bridge_foot), depth: v.floor_depth, gap: v.floor_gap, side: 'bottom' }, // and a strip across between them at the front, ahead of all the nose and the tooth ever reach
    { shape: rect(v.tie_from, C.spineLow - v.shuttle_clear - v.tie_foot, v.tie_to, 0 - C.spineLow + v.fit + v.bridge_foot) }, // the tie over the spine, so the frame the hinge roots in doesn't bend away under the pull
    // the link's straps, the slide's own, over the tail and under it: the pin held at both ends, so the tail can't come
    // off it either way (printed with the upper alone, the tail dropped off the pin's free end)
    ...(piece ? [] : [{ body: 'slide', shape: strap, depth: v.strap_depth, gap: v.strap_gap }, { body: 'slide', shape: strap, depth: v.strap_depth, gap: v.strap_gap, side: 'bottom' }]),
    // the guide's straps, the frame's own, from the handle to its pin in the stem's tail, over the tail and under it
    ...(piece ? [] : [{ strap: true, shape: guideStrap, depth: v.strap_depth, gap: v.guide_gap }, { strap: true, shape: guideStrap, depth: v.strap_depth, gap: v.guide_gap, side: 'bottom' }]),
  ]
  const drawn = 0 - L.draw, slideDrawn = 0 - L.draw - S.slack + g, cocked = 0 - C.cock // (the lips a gap short of the head: they bear on it in the physics)
  const whole = {
    bodies: { shuttle, slide, sear },
    joints: {
      spring: { kind: 'curve', params: spring, from: 'ground', to: 'shuttle' },
      hinge: { kind: 'curve', params: hinge, from: 'ground', to: 'sear' }, // a spring that is a hinge and a strut
      home: { kind: 'curve', params: home, from: 'ground', to: 'slide' }, // the slide's own spring, that brings it home
    },
    states: {
      drawn: { spring: drawn, home: slideDrawn },
      cocked: { spring: cocked, home: cocked - S.slack + g }, // let go of the shuttle: it comes forward on to the hook
      returned: { spring: cocked }, // let go of the ring: the slide goes home, the shuttle held
      pulled: { spring: cocked, hinge: 0 - v.pull },
      fired: { hinge: 0 - v.pull, spring: v.overshoot }, // the shot's run on past rest, its arms bringing it back
    },
    sequence: ['rest', 'drawn', 'cocked', 'returned', 'pulled', 'fired', 'rest'],
    holds: { returned: [['spring', 'sear']] }, // (with the slide home: cocked, the hand on the ring holds the shuttle too)
    grips: { hinge: finger, home: S.ringAt },
  }
  const front_ = {
    bodies: { shuttle, sear },
    joints: { spring: whole.joints.spring, hinge: whole.joints.hinge },
    states: { drawn: { spring: drawn }, cocked: { spring: cocked }, pulled: { spring: cocked, hinge: 0 - v.pull }, fired: whole.states.fired },
    sequence: ['rest', 'drawn', 'cocked', 'pulled', 'fired', 'rest'],
    holds: { cocked: [['spring', 'sear']] },
    grips: { hinge: finger },
  }
  const which = piece ? front_ : whole
  return f.lamina({
    height, gap: g, material, printer: { ...printer, bridge: Math.max(v.x1c.bridge, v.roof_span) }, round: v.round,
    flood: { outline, keep: [channel, fingerRoom, spineTop], clear: { default: v.room, shuttle: v.shuttle_clear, sear: v.trigger_room, spring: v.spring_clear, ...(piece ? {} : { slide: v.fit, home: v.home_clear }) }, least: v.least_frame, band: v.band, holes, posts: piece ? [] : [guidePost] }, // (the guide's pin: the frame's, though it stands apart from it in the plane; its straps join it)
    bridges, // (no guides for now: their ridges and grooves cut into the springs and through the ring)
    ...which,
    follows: { hinge: { by: ['shuttle'], give: -1 }, spring: { by: ['sear'], give: -1 } }, // the tooth rides the hook down as it's drawn; pulled, the hook's lean cams the shuttle back a little
    physics: { friction: v.friction },
    free: { disc: { shape: disc, mass: v.launcher.disc_mass } },
    fire: { from: 'pulled', disc: 'disc', most: v.launcher.disc_energy, least: v.shot_least, seat: [-1, 0] }, // (the disc dropped in the slot rests back on the nose) // from the moment the trigger lets it go
  })
}
