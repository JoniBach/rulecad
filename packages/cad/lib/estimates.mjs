// What a design rests on that is only an estimate, said as one warning (rules.estimate) by an object's check and an
// assembly's alike: AGENTS.md promises that a figure nobody has measured is flagged where it is used. No files are read
// here (an assembly hands in what its own rule names are, kindOf), so a seeded defect can run it as it is.

/**
 * The warning that a design rests on estimates (rules.estimate), for an object's check and an assembly's alike: the
 * rule-set entries that are only estimates (those the design read, and the object's own variables marked so), the
 * assembly's own rule names that are (seen), and the seats v.shapes drew to an estimated fit (lib/designshapes.mjs).
 * Null where nothing rests on an estimate.
 * @param {{ entries?: object[], seats?: object[] | null }[]} builds each object's build (an assembly's every item's)
 * @param {{ ref: string, seen?: Iterable<string>, kindOf?: (name: string) => string | undefined, assembly?: boolean }} o
 *   ref: the object or assembly, project/name; seen: rule names (set.rule) the assembly itself read, with kindOf to
 *   give each one's kind; assembly: whether ref is an assembly, which cad measured takes
 * @returns {(import('../finding-type.mjs').Finding & { level: 'warn', short: string, code: 'rules.estimate', refs: { rules: string[],
 *   seats?: { helper: string, rule: string, fit: any }[] } }) | null}
 */
export function estimatesFinding(builds, { ref, seen = [], kindOf = () => undefined, assembly = false }) {
  const est = new Set();
  for (const b of builds)
    for (const e of b?.entries ?? []) if (e.kind === 'estimate' && (e.used || !e.name.includes('.'))) est.add(e.name);
  for (const n of seen) if (kindOf(n) === 'estimate') est.add(n);
  const seats = new Map();
  for (const b of builds)
    for (const s of Array.isArray(b?.seats) ? b.seats : [])
      if (s?.refs?.kind === 'estimate' && typeof s.refs.rule === 'string')
        seats.set(`${s.refs.helper} ${s.refs.rule}`, { helper: s.refs.helper, rule: s.refs.rule, fit: s.refs.fit });
  if (!est.size && !seats.size) return null; // (a seat drawn to an estimated fit always names that fit's rule)
  // (a seat drawn to a rule-set entry, x1c.press, is named once, as that rule, even where the design passed the
  // printer's figures as a copy and never read the rule itself: cad measured settles it; one drawn to a fit of
  // @rulecad/shapes' own, SHAFT_FITS.press, is settled by giving the fit that works, in mm each side)
  const seated = [...seats.values()],
    own = seated.filter((s) => s.rule.startsWith('SHAFT_FITS.'));
  for (const s of seated) if (!s.rule.startsWith('SHAFT_FITS.')) est.add(s.rule);
  const rules = [...est],
    named = [...rules, ...own.map((s) => `${s.helper}'s ${s.rule}`)];
  const settle = assembly
    ? `cad measured ${ref} <name>=<value>`
    : `cad measured <project>/<assembly> <name>=<value>, from an assembly that holds ${ref}`;
  return {
    level: 'warn',
    text:
      `uses estimates, not measurements: ${named.join(', ')}` +
      (rules.length ? `. Measure each and settle it with ${settle}` : '') +
      (own.length
        ? `. A seat drawn to an estimated fit is settled by pressing its part into a test print and giving the fit that works, in mm each side (fit: <mm>)`
        : ''),
    short: `Estimate: ${named.join(', ')}`,
    code: 'rules.estimate',
    refs: { rules, ...(seated.length ? { seats: seated } : {}) },
  };
}
