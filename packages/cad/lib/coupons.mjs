// The kit's small test prints (coupons), and which one measures a rule: read by cad measured (measured.mjs) and by what a
// check says to test first (estimates.mjs). No files are read here.
import { JOIN_SET } from '@rulecad/frames';

/**
 * One of the kit's coupons: the object printed, how a sentence names it, its rows in MEASURE.md, and the rules it
 * measures (of a printer's set, of a plastic's, or any other) with those it settles that a set may not hold yet (names).
 * @typedef {{ object?: string, said: string, rows: string, printer?: (string | RegExp)[], plastic?: (string | RegExp)[],
 *   names?: string[], other?: (set: string, key: string, data: RuleData) => boolean, here?: (findings: object[]) => boolean }} Coupon
 */
/** A rule set as read, what of it is looked at here. @typedef {{ part?: string, rules?: Record<string, object> } | null} RuleData */

// The coupons that settle a printer's or a plastic's figures (examples/bench/projects/benchmarks/MEASURE.md): the
// object printed, its rows there, and the rules it measures (a pattern for one per thread). `names` are the ones it
// settles that a set may not hold yet, listed for an assembly the coupon is in until each is measured
/** @type {Coupon[]} */
export const COUPONS = [
  { object: 'fit-bar', said: 'the fit bar', rows: '4', printer: ['hole_comp'] },
  { object: 'seats-coupon', said: 'the seats coupon', rows: '21', printer: ['press', 'slip'] },
  {
    object: 'fixings-coupon',
    said: 'the fixings coupon',
    rows: '22 to 28',
    printer: [
      /^pilot_m[\d_]+(_[a-z][a-z0-9]*)?$/,
      /^insert_m[\d_]+(_[a-z][a-z0-9]*)?$/,
      'nut_fit',
      'nut_slip',
      'thread_gap',
      'thread_flank',
    ],
    names: [
      'pilot_m2',
      'pilot_m2_5',
      'pilot_m3',
      'pilot_m4',
      'pilot_m5',
      'insert_m2',
      'insert_m3',
      'nut_fit',
      'nut_slip',
      'thread_gap',
      'thread_flank',
    ],
    // (a thread set's pilot and insert hole are the starting figures the coupon's x1c.pilot_m3 and the like replace)
    other: (set, key) => /^m\d[\d_]*$/.test(set) && ['pilot', 'insert_hole'].includes(key),
  },
  {
    object: 'holds-coupon',
    said: 'the holds coupon',
    rows: '40 to 46',
    printer: ['snap_barb', 'snap_clearance', 'pin_press', 'pin_slip', 'magnet_press', 'magnet_crush'],
    plastic: ['strength_z'],
    names: ['snap_barb', 'snap_clearance', 'pin_press', 'pin_slip', 'magnet_press', 'magnet_crush'],
  },
  {
    object: 'slot-coupon',
    said: 'the slot coupon',
    rows: '29 to 33',
    printer: ['slot_fit', 'printed_slot_fit'],
    names: ['slot_fit', 'printed_slot_fit'],
  },
  // (these two are settled through the drops and sags their assemblies predict: cad measured <ref> c1.drop=<mm>)
  {
    object: 'joint-hanger',
    said: 'the joint rig',
    rows: '34 to 37',
    other: (set, key, data) =>
      set === JOIN_SET || (data?.part === 'fitting' && /_stiffness$/.test(key)) || key === 'hold_along',
  },
  {
    said: 'the beam coupon',
    rows: '38 and 39',
    plastic: [/^beam_(modulus|strength)(_z)?$/],
    here: (findings) => findings.some((x) => x.code === 'beam.coupon'),
  },
];
/**
 * The coupon that measures a rule, if one in the kit does.
 * @param {string} set the rule's set
 * @param {string} key the rule's name in it
 * @param {RuleData} data the set, as read (its part and rules), or null
 * @param {string} printer the set that is the printer's
 * @returns {Coupon | null} its entry of COUPONS, or null
 */
export function couponOf(set, key, data, printer) {
  const is = (list) => (list ?? []).some((p) => (typeof p === 'string' ? p === key : p.test(key)));
  return (
    COUPONS.find(
      (c) =>
        (set === printer && is(c.printer)) ||
        (data?.rules?.density != null && is(c.plastic)) ||
        c.other?.(set, key, data),
    ) ?? null
  );
}
