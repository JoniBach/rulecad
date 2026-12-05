// fit-range. Input: { a, b, min, max, overlap }, two JSCAD solids and a fit's range between them (mm; overlap
// "allowed" lets them overlap by any amount), as cad check holds an assembly's fit (packages/cad/lib/assembly.mjs:
// overlapDepth, fitHolds). Findings: fit (pass where the fit holds, fail where it does not), its text the depth
// ("1 mm deep") where the two overlap, else the gap ("gap 3 mm").
import jscad from '@jscad/modeling';

/** @param {any} input @returns {Promise<import('../checks.mjs').Finding[]>} */
export const check = async ({ a, b, min, max, overlap }) => {
  const [{ overlapDepth, fitHolds }, { closest }] = await Promise.all([
    import('../../../packages/cad/lib/assembly.mjs'),
    import('@rulecad/fit'),
  ]);
  const lo = min ?? -Infinity,
    hi = max ?? Infinity,
    allowed = overlap === 'allowed';
  const v = Math.abs(jscad.measurements.measureVolume(jscad.booleans.intersect(a, b)));
  const faces = (g) => jscad.geometries.geom3.toPolygons(g).map((q) => q.vertices);
  const depth = v > 0.01 ? overlapDepth(a, b) : null,
    gap = depth == null ? closest(faces(a), faces(b), Math.max(2, ...[lo, hi].filter(Number.isFinite)) + 1) : -depth; // (looking past the range, as cad check does)
  const r = (x) => Number(x.toFixed(3));
  return [
    {
      level: fitHolds({ lo, hi, allowed, depth, gap }) ? 'pass' : 'fail',
      code: 'fit',
      text: depth != null ? `${r(depth)} mm deep` : `gap ${r(gap)} mm`,
    },
  ];
};
