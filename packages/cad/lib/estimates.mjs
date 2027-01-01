// What a design rests on that is only an estimate, said as one warning (rules.estimate) by an object's check and an
// assembly's alike: AGENTS.md promises that a figure nobody has measured is flagged where it is used. No files are read
// here (an assembly hands in what its own rule names are, kindOf), so a seeded defect can run it as it is.
//
// The riskiest estimate comes first (issue #1190: a snap that was a guess stood in a long list, the same on every check,
// under "20 pass"). Which is riskier is settled by how the part fails if the guess is wrong, and how soon:
//   1. a snap or a catch: it has to give and then hold, so a tenth of a millimetre either way and it does neither
//   2. another fit: a press, a slide, a gap, a pilot hole: the parts do not go together, or fall apart
//   3. a strength or a load: the part works until it is loaded
//   4. the rest: a size read off a picture, a weight, a time
// It is told by the rule's own name first (x1c.pin_press), then by what the rule says. Of two alike, the first read.
import { couponOf } from './coupons.mjs';

const RISKS = [
  {
    sort: 'snap',
    name: /^(snaps?|click|clicks|latch|catch|barb|bead|undercut)$/,
    says: /\b(snaps?|clicks?|latch(es)?|catch(es)?|barbs?|undercut)\b/i,
  },
  {
    sort: 'fit',
    name: /^(fits?|press|slip|slide|slides|gap|clearance|clear|play|comp|pilot|insert|interference|crush|glue|tolerance)$/,
    says: /\b(fits?|press(ed)?|slides?|slips?|clearance|play)\b/i,
  },
  {
    sort: 'strength',
    name: /^(strength|strain|stress|modulus|stiffness|friction|torque|load|shear|fatigue|preload|drag|grip|twist|deflection|efficiency|mass)$/,
    says: /\b(strengths?|strain|stress|friction|torque|breaks?|loads?)\b/i,
  },
];
const LAST = 'size';
// What a rule's name or words make it: 'snap', 'fit', 'strength' or 'size'. (support_gap is the gap a support breaks off
// at, no fit of two parts; a size's own words may speak of a fit, as a plug's height does, so a name that says it is a
// height, a width or a length settles it)
function sortOf(name, says = '') {
  const words = name
    .slice(name.indexOf('.') + 1)
    .split(/_|(?<=[a-z])(?=[A-Z])/)
    .map((w) => w.toLowerCase());
  if (words.includes('support')) return LAST;
  const named = RISKS.find((r) => words.some((w) => r.name.test(w)));
  if (named) return named.sort;
  if (
    words.some((w) =>
      /^(height|width|depth|length|thickness|thick|diameter|spacing|pitch|density|poisson|bridge|overhang|line|layer|wall)$/.test(
        w,
      ),
    )
  )
    return LAST;
  return RISKS.find((r) => r.says.test(says))?.sort ?? LAST;
}
const ORDER = [...RISKS.map((r) => r.sort), LAST],
  riskOf = (sort) => ORDER.indexOf(sort);
// A rule's own words as one short clause: to its first stop, colon or bracket, and never past a hundred characters
function clause(says) {
  const c = String(says ?? '')
    .split(/[.:;](?:\s|$)| \(/)[0]
    .trim();
  return c.length <= 100 ? c : `${c.slice(0, 100).replace(/[\s,]+\S*$/, '')}…`;
}
// How many estimates the warning names before it counts the rest
const NAMED = 3;

// What the builds rest on: the estimates among their entries (est), each rule's own words where a build holds them
// (says), the seats drawn to an estimated fit (seats), and the sets that are a printer's (printers: one with a line width)
function gathered(builds) {
  const est = new Set(),
    says = new Map(),
    seats = new Map(),
    printers = new Set(['printer']);
  for (const b of builds) {
    for (const e of b?.entries ?? []) {
      if (e.rule && !says.has(e.name)) says.set(e.name, e.rule);
      if (e.name.endsWith('.line')) printers.add(e.name.slice(0, -'.line'.length));
      if (e.kind === 'estimate' && (e.used || !e.name.includes('.'))) est.add(e.name);
    }
    for (const s of Array.isArray(b?.seats) ? b.seats : [])
      if (s?.refs?.kind === 'estimate' && typeof s.refs.rule === 'string')
        seats.set(`${s.refs.helper} ${s.refs.rule}`, { helper: s.refs.helper, rule: s.refs.rule, fit: s.refs.fit });
  }
  return { est, says, seats, printers };
}

/**
 * The warning that a design rests on estimates (rules.estimate), for an object's check and an assembly's alike: the
 * rule-set entries that are only estimates (those the design read, and the object's own variables marked so), the
 * assembly's own rule names that are (seen), and the seats v.shapes drew to an estimated fit (lib/designshapes.mjs).
 * Its words name the riskiest three and count the rest, with the command that lists them; its refs hold them all.
 * Null where nothing rests on an estimate.
 * @param {{ entries?: object[], seats?: object[] | null }[]} builds each object's build (an assembly's every item's)
 * @param {{ ref: string, seen?: Iterable<string>, kindOf?: (name: string) => string | undefined, assembly?: boolean }} o
 *   ref: the object or assembly, project/name; seen: rule names (set.rule) the assembly itself read, with kindOf to
 *   give each one's kind; assembly: whether ref is an assembly, which cad measured takes
 * @returns {(import('../finding-type.mjs').Finding & { level: 'warn', short: string, code: 'rules.estimate', refs: { rules: string[],
 *   seats?: { helper: string, rule: string, fit: any }[], first: First } }) | null}
 */
export function estimatesFinding(builds, { ref, seen = [], kindOf = () => undefined, assembly = false }) {
  const { est, says, seats, printers } = gathered(builds);
  for (const n of seen) if (kindOf(n) === 'estimate') est.add(n);
  if (!est.size && !seats.size) return null; // (a seat drawn to an estimated fit always names that fit's rule)
  // (a seat drawn to a rule-set entry, x1c.press, is named once, as that rule, even where the design passed the
  // printer's figures as a copy and never read the rule itself: cad measured settles it; one drawn to a fit of
  // @rulecad/shapes' own, SHAFT_FITS.press, is settled by giving the fit that works, in mm each side)
  const seated = [...seats.values()],
    own = seated.filter((s) => s.rule.startsWith('SHAFT_FITS.'));
  for (const s of seated)
    if (!s.rule.startsWith('SHAFT_FITS.')) {
      est.add(s.rule);
      printers.add(s.rule.split('.')[0]); // (bearingSeat's press and slip are its printer's)
    }
  const rules = [...est],
    all = [
      ...rules.map((name) => ({ name, sort: sortOf(name, says.get(name)), says: clause(says.get(name)) })),
      ...own.map((s) => ({ name: `${s.helper}'s ${s.rule}`, sort: 'fit', says: 'How tightly it holds its shaft' })),
    ].sort((a, b) => riskOf(a.sort) - riskOf(b.sort)),
    shown = all.slice(0, NAMED).map((x) => x.name),
    more = all.length - shown.length,
    named = shown.join(', ') + (more ? ` and ${more} more` : ''),
    list = assembly ? `cad measured ${ref} --table` : `cad check ${ref} --json`;
  const settle = assembly
    ? `cad measured ${ref} <name>=<value>`
    : `cad measured <project>/<assembly> <name>=<value>, from an assembly that holds ${ref}`;
  return {
    level: 'warn',
    text:
      `uses estimates, not measurements: ${named}` +
      (more ? ` (the riskiest first; ${list} lists them all)` : '') +
      (rules.length ? `. Measure each and settle it with ${settle}` : '') +
      (own.length
        ? `. A seat drawn to an estimated fit is settled by pressing its part into a test print and giving the fit that works, in mm each side (fit: <mm>)`
        : ''),
    short: `Estimate: ${named}`,
    code: 'rules.estimate',
    refs: { rules, ...(seated.length ? { seats: seated } : {}), first: firstOf(all[0], printers) },
  };
}

/**
 * The estimate to test first: its name, its sort ('snap', 'fit', 'strength' or 'size'), what it decides in the rule's
 * own words where they are known, and the kit's test print that measures it, where there is one.
 * @typedef {{ name: string, sort: string, says?: string, coupon?: { said: string, object?: string } }} First
 */
/** @returns {First} */
function firstOf({ name, sort, says }, printers) {
  const dot = name.indexOf('.'),
    set = name.slice(0, dot),
    coupon =
      dot > 0 && !name.includes(' ') ? couponOf(set, name.slice(dot + 1), null, printers.has(set) ? set : '') : null;
  return {
    name,
    sort,
    ...(says ? { says } : {}),
    ...(coupon ? { coupon: { said: coupon.said, ...(coupon.object ? { object: coupon.object } : {}) } } : {}),
  };
}

// The coupons cad coupons adds to a workspace; the others are printed from the kit's own bench
const ADDED = ['fixings-coupon', 'holds-coupon', 'slot-coupon'];
/**
 * What to test first, as the one line a check says just before its tally: the riskiest estimate of those its findings
 * name, what it decides, and the small test piece to print. Null where nothing rests on an estimate.
 * @param {any[]} findings a check's
 * @returns {string | null}
 */
export function testFirst(findings) {
  const est = findings.filter((f) => f.code === 'rules.estimate' && f.refs?.first);
  if (!est.length) return null;
  const first = est.map((f) => f.refs.first).sort((a, b) => riskOf(a.sort) - riskOf(b.sort))[0],
    { name, sort, says, coupon } = first,
    many = estimateCount(findings);
  const piece = coupon
    ? `. Print ${coupon.said}, which measures it: ${
        ADDED.includes(coupon.object) ? 'npx cad coupons' : "examples/bench/projects/benchmarks in the kit's repository"
      }`
    : sort === 'snap' || sort === 'fit'
      ? '. Print a small test piece of that joint alone before the whole part'
      : '';
  return (
    `${sort === 'size' ? 'Measure' : 'Test'} first${many > 1 ? `, of the ${many} estimates it rests on` : ''}: ${name}` +
    (sort === 'size' ? '' : sort === 'strength' ? ', a strength or a load' : `, a ${sort}`) +
    (says ? ` (${says})` : '') +
    piece
  );
}

// How many estimates a check's findings say the design rests on, each counted once
const estimateCount = (findings) =>
  new Set(
    findings
      .filter((f) => f.code === 'rules.estimate')
      .flatMap((f) => [
        ...(f.refs?.rules ?? []),
        ...(f.refs?.seats ?? []).filter((s) => s.rule.startsWith('SHAFT_FITS.')).map((s) => `${s.helper} ${s.rule}`),
      ]),
  ).size;

/**
 * What a check says beside its count of passes: how many of them name an estimate they rest on (a screw's strength),
 * and how many estimates the design itself rests on, which every check of its shape takes as they are. Empty where
 * there are none.
 * @param {any[]} findings a check's
 * @returns {string}
 */
export function passesRest(findings) {
  const naming = findings.filter(
      (f) =>
        f.level === 'pass' &&
        (f.refs?.kind === 'estimate' ||
          f.refs?.rests === 'estimate' ||
          (Array.isArray(f.refs?.rests) && f.refs.rests.length)),
    ).length,
    many = estimateCount(findings),
    plural = (n) => `${n} estimate${n === 1 ? '' : 's'}`;
  return [
    naming && `${naming} ${naming === 1 ? 'says it rests' : 'say they rest'} on estimates`,
    many && `the design rests on ${plural(many)}`,
  ]
    .filter(Boolean)
    .join(', ');
}
