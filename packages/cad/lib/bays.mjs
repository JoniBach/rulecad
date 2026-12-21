// Where each join of beams meets them, as stations along each beam: cad order and the build page (lib/framebuild.mjs)
// hand these to the bays finder, baysOf, which is @rulecad/frames/check's since issue #507 (the frame's structural
// check and its solve find bays there too).

/**
 * Where each join of beams meets them: a's end on b's axis, as stations along each beam (mm from its end a).
 * @param {{ items: string[], end: string, model: { b: { end?: string, distance?: number } } }[]} joins the assembly's
 *   joins (s.joins)
 * @param {(id: string) => number | undefined} lengthOf each beam's length, undefined for an item that is no beam
 * @returns {{ a: string, b: string, za: number, zb: number, j: object }[]}
 */
export function joinStations(joins, lengthOf) {
  const out = [];
  for (const j of joins ?? []) {
    const [a, b] = j.items,
      La = lengthOf(a),
      Lb = lengthOf(b);
    if (La == null || Lb == null || a === b) continue;
    const e = j.end?.[0] ?? 'a',
      zb = j.model?.b?.end != null ? (j.model.b.end === 'a' ? 0 : Lb) : (j.model?.b?.distance ?? 0);
    out.push({ a, b, za: e === 'a' ? 0 : La, zb, j });
  }
  return out;
}
