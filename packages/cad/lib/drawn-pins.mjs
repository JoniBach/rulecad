// The snap pins a design drew itself (v.flexures.snapPin, v.fixings.snapPin), as lib/fixings.mjs records them with
// its build, checked as cad check checks them. A module of its own, read by cad check alone: what it says is not what a
// build makes, so it is not in a build's key (design.mjs BUILD_MODULES), and changing its wording makes nothing again.
import { mm, reason } from './helpers.mjs';
import { alloyWanted } from './fixings.mjs';
import { readMaterial, anyMetal } from './materials.mjs';

/**
 * pin.strain for each snap pin a design drew itself (v.flexures.snapPin, v.fixings.snapPin: build's pins, recorded by
 * lib/fixings.mjs), held to the strain a pin named as a fastener is (@rulecad/fixings' pinModel, against the plastic
 * the object is printed in, its own where it names one, and the printer's socket clearance): a pin drawn by hand that
 * would snap as it goes in fails as the same pin named would (issue #752). Pins alike are said once, with their count.
 * @param {object[] | null | undefined} pins the build's pins: each { diameter, length, lip, slot, gap, lead, back, head,
 *   count }, null where snapPin's default was taken
 * @param {{ F: { pinModel: Function }, material?: string }} bound @rulecad/fixings bound to the project's printer and
 *   rule sets (fasten.mjs fixingsOf), and the object's material (its own, else the project's). In a metal that names no
 *   alloy a pin is not judged, as no strength is known for it
 * @returns {object[]} findings
 */
export function drawnPins(pins, { F, material }) {
  if (!Array.isArray(pins) || !pins.length) return [];
  const metal = material != null && anyMetal(readMaterial(material));
  return pins.map((p) => {
    const count = Number.isInteger(p?.count) && p.count > 1 ? p.count : 1,
      many = count > 1 ? `, ${count} of them alike` : '',
      code = 'pin.strain';
    if (![p?.diameter, p?.length, p?.lip].every((x) => typeof x === 'number' && x > 0))
      return {
        level: 'fail',
        code,
        text: `a snap pin the design draws (snapPin${many}) has a diameter, length or barb (lip) that is not a number above 0 mm, so its halves' strain cannot be checked: give each a number above 0 mm`,
        values: { count },
      };
    const name = `snap pin ${mm(p.diameter)}x${mm(p.length)}${p.lip !== 0.4 ? ` barb ${mm(p.lip)}` : ''}`,
      // (its figures past the name that bear on the strain, where they are not snapPin's defaults: two pins drawn
      // alike but for these are told apart)
      more = [
        ['slot', p.slot, null],
        ['gap', p.gap, 1],
        ['lead', p.lead, 45],
        ['back', p.back, 45],
      ]
        .filter(([, x, by]) => typeof x === 'number' && x !== by)
        .map(([k, x]) => ` ${k} ${mm(x)}`)
        .join(''),
      said = `a snap pin the design draws (snapPin, ${name}${more}${many})`;
    if (metal)
      return {
        level: 'info',
        code,
        text: `${said} is not judged: ${alloyWanted([material])}`,
        values: { count },
        refs: { drawn: 'snapPin' },
      };
    try {
      const m = F.pinModel(name, {
        material,
        ...Object.fromEntries(
          ['slot', 'gap', 'lead', 'back', 'head'].filter((k) => typeof p[k] === 'number').map((k) => [k, p[k]]),
        ),
      });
      const s = m.findings.find((x) => x.code === code),
        // (the barb that passes as snapPin takes it, its lip, rather than by a pin's name)
        text = s.text.replace(/\('snap pin [^']*? barb ([\d.]+)'/, '(lip: $1');
      return { ...s, text: `${said}: ${text}`, values: { ...s.values, count }, refs: { ...s.refs, drawn: 'snapPin' } };
    } catch (e) {
      return { level: 'fail', code, text: `${said}: ${reason(e, 'pinModel')}`, values: { count } };
    }
  });
}
