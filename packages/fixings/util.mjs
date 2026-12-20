// The small helpers @rulecad/fixings, @rulecad/frames and @rulecad/motors share: how a number or a value is said in a
// message, a finding and a rule in the kit's one shape, a step rounded up to, the printer's and a material's rule sets
// from what a function was handed. Internal: the three packages import it as @rulecad/fixings/internal, and it may
// change in any release. Each package keeps the precision its messages always had: mm says three decimals, as
// fixings and motors always have; frames imports mm2 as its mm, two decimals; fixed says as many as asked.
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import pla from '@rulecad/rules/pla.json' with { type: 'json' };
import petg from '@rulecad/rules/petg.json' with { type: 'json' };
import abs from '@rulecad/rules/abs.json' with { type: 'json' };
import asa from '@rulecad/rules/asa.json' with { type: 'json' };
import pa_cf from '@rulecad/rules/pa_cf.json' with { type: 'json' };
import al6061 from '@rulecad/rules/al6061.json' with { type: 'json' };
import al7075 from '@rulecad/rules/al7075.json' with { type: 'json' };
import s275 from '@rulecad/rules/s275.json' with { type: 'json' };
import ss304 from '@rulecad/rules/ss304.json' with { type: 'json' };

/** How far a cutter starts outside the face it enters by, mm, so no faces lie on each other. */
export const OUT = 0.1;

/** @param {number} x @returns {number} x to a tenth */
export const n1 = (x) => +x.toFixed(1);
/** @param {number} x @returns {number} x to a hundredth */
export const n2 = (x) => +x.toFixed(2);
/** @param {number} x @returns {number} x to a thousandth */
export const r3 = (x) => +x.toFixed(3);
/**
 * A number as a message says it, to so many decimals and no trailing zeros (a number as text is read as the number).
 * @param {number} x @param {number} digits @returns {string}
 */
export const fixed = (x, digits) => String(+Number(x).toFixed(digits));
/**
 * A number as fixings' and motors' messages say it: to three decimals. It takes one argument, so lengths.map(mm) says
 * each length (a second, the index map hands it, is never read as decimals).
 * @param {number} x @returns {string}
 */
export const mm = (x) => fixed(x, 3);
/** A number as frames' messages say it, to two decimals (frames imports it as its mm). @param {number} x */
export const mm2 = (x) => fixed(x, 2);
/** @param {unknown} x @returns {x is number} whether x is a finite number */
export const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
/**
 * What a function was handed, as a message shows it: undefined as "nothing", NaN and Infinity as themselves (JSON
 * writes them as null), anything else as JSON, cut to 80 characters so a whole rule set handed in by mistake is not
 * printed back.
 * @param {unknown} v @returns {string}
 */
export const shown = (v) => {
  const s =
    v === undefined
      ? 'nothing'
      : typeof v === 'number' && !Number.isFinite(v)
        ? String(v)
        : (JSON.stringify(v) ?? String(v));
  return s.length > 80 ? `${s.slice(0, 77)}...` : s;
};
/**
 * The edits between two names, to suggest the nearest.
 * @param {string} a @param {string} b @returns {number}
 */
export const near = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
/**
 * x rounded up to a whole number of steps (a part's thickness to whole layers), with a billionth of a step's grace so a
 * figure that is a whole number of steps already is not raised one by a rounding error.
 * @param {number} x @param {number} step @returns {number}
 */
export const up = (x, step) => Math.ceil(x / step - 1e-9) * step;
/**
 * A finding in the kit's one shape (finding-type.mjs).
 * @param {import('./finding-type.mjs').Level} level @param {string} text @param {string} code @param {object} [extra]
 * @returns {import('./finding-type.mjs').Finding}
 */
export const finding = (level, text, code, extra = {}) => ({ level, text, code, ...extra });
/**
 * A maker of a package's working figures in the kit's one rule shape, each dated by when it was last checked.
 * @param {string} checked the date the figures were checked, YYYY-MM-DD
 * @typedef {{ value: any, unit?: string, rule: string, kind: string, source: string, checked: string }} Rule
 * @returns {(value: any, unit: string | null, text: string, kind: string, source: string) => Rule}
 */
export const ruleAt = (checked) => (value, unit, text, kind, source) => ({
  value,
  ...(unit ? { unit } : {}),
  rule: text,
  kind,
  source,
  checked,
});
/** A rule set's figure by name, or undefined. @param {{ rules: object }} s @param {string} k @returns {any} */
export const fig = (s, k) => s.rules[k]?.value;
/**
 * Keeps with a part's model the printer it was drawn for (not a figure of it, so left out of its JSON) and its fit.
 * @param {object} m the model @param {{ pr: object, fit: any }} k
 */
export const keep = (m, k) => {
  Object.defineProperty(m, 'pr', { value: k.pr, enumerable: false });
  m.fit = k.fit;
};
/**
 * A printer's rule set from what a function was handed: the kit's X1C where nothing is, a rule set ({ name, rules }) as
 * it is, or plain numbers ({ fit: 0.2, layer: 0.2 }) made into a rule set of figures marked as given. (fixings'
 * printerOf reads a printer further, borrowing the clearances it lacks from the X1C.)
 * @param {string} what the function asking, for its messages @param {any} p @returns {{ name: string, rules: object }}
 */
export const printerSet = (what, p) => {
  if (p == null) return x1c;
  if (typeof p !== 'object' || Array.isArray(p))
    throw new Error(
      `${what}: printer is a rule set ({ name, rules }) or its values ({ fit: 0.2, layer: 0.2 }), not ${shown(p)}`,
    );
  return p.rules
    ? p
    : {
        name: p.name ?? 'the printer',
        rules: Object.fromEntries(
          Object.entries(p)
            .filter(([, v]) => isNum(v))
            .map(([k, v]) => [k, { value: v, kind: 'given', source: 'given as a number' }]),
        ),
      };
};

/** The kit's material rule sets, by name. */
export const MATERIAL_SETS = Object.freeze({ pla, petg, abs, asa, pa_cf, al6061, al7075, s275, ss304 });
/** The class of a material by its stiffness, MPa: under 20 GPa a plastic, under 100 GPa an aluminium, else a steel. */
export const classOfModulus = (/** @type {number} */ E) => (E < 20000 ? 'plastic' : E < 100000 ? 'aluminium' : 'steel');
/**
 * The class of a frame's stock from its material's modulus, MPa, as frames' joins and machining read it: aluminium
 * where no modulus is given (an extrusion is aluminium unless told).
 * @param {{ modulus?: number } | null | undefined} mat @returns {string}
 */
export const classOfStock = (mat) => (mat?.modulus == null ? 'aluminium' : classOfModulus(mat.modulus));
/** The classes of material the kit's rules are read by (engagement.json has a rule for each). */
export const MATERIAL_CLASSES = Object.freeze(['plastic', 'aluminium', 'steel']);
/**
 * Other names a material is known by, each with what it is read as: one of the kit's material sets, or a class. Looked
 * up in lower case with anything but letters and digits left out, so '6061-T6' is '6061t6'. A name in none of these,
 * the classes or the sets is refused, never guessed at.
 * @type {Readonly<Record<string, string>>}
 */
export const MATERIAL_NAMES = Object.freeze({
  aluminum: 'aluminium', // (the American spelling)
  stainless: 'steel',
  stainlesssteel: 'steel',
  mildsteel: 'steel',
  6061: 'al6061',
  '6061t6': 'al6061',
  '6061t651': 'al6061',
  7075: 'al7075',
  '7075t6': 'al7075',
  '7075t651': 'al7075',
  304: 'ss304',
  s275jr: 's275',
});
/**
 * The class of material a rule is read by (plastic, aluminium or steel), the one way the kit tells it. A material is
 * a class by name ('aluminium'), a set's name among the kit's or the workspace's ('al6061', 'PETG'), a rule set itself
 * ({ name, rules }), or another of its names (MATERIAL_NAMES: '6061-T6', 'stainless'); a set's class is told by its
 * modulus (classOfModulus), so the name and the stiffness never disagree. Anything else is refused by name.
 * @param {string} what the function asking, for its messages
 * @param {any} material
 * @param {object[] | Record<string, object>} [sets] the workspace's own sets, by name or as a list
 * @returns {{ cls: string, name: string | null }} name: the set read, null for a class given by name
 */
export function materialClass(what, material, sets) {
  const read = (m) => {
    const got = materialOf(what, m, sets);
    return { cls: got.cls, name: got.name };
  };
  if (typeof material === 'string') {
    const said = material.trim().toLowerCase(),
      key = said.replace(/[^a-z0-9]/g, ''),
      other = Object.hasOwn(MATERIAL_NAMES, key) ? MATERIAL_NAMES[key] : null;
    if (MATERIAL_CLASSES.includes(said)) return { cls: said, name: null };
    // (a set of the workspace's or the kit's by the name given first, then the name's other)
    try {
      return read(said);
    } catch (e) {
      if (!String(e.message).startsWith(`${what}: no material `)) throw e;
      if (!other)
        throw new Error(
          `${e.message}. Or give its class, if it is none of these: ${MATERIAL_CLASSES.join(', ')} ` +
            `(material: 'aluminium')`,
          { cause: e },
        );
    }
    return MATERIAL_CLASSES.includes(other) ? { cls: other, name: null } : read(other);
  }
  if (material == null)
    throw new Error(
      `${what}: give a material: a class (${MATERIAL_CLASSES.join(', ')}) or a material ` +
        `(${Object.keys(MATERIAL_SETS).join(', ')})`,
    );
  return read(material);
}
/**
 * @typedef {{ value: number, name: string, kind?: string, source?: string }} MaterialFigure
 * @typedef {{ name: string, cls: string | null, strength: MaterialFigure, across: MaterialFigure | null,
 *   modulus: MaterialFigure | null, density: MaterialFigure | null, poisson: MaterialFigure | null,
 *   set: { name?: string, rules: object } }} Material
 */
/**
 * A material from what a function was handed: a set's name among the kit's ('PLA'), the workspace's set of that name
 * (sets), or a rule set itself. Its figures are numbers above 0 where it gives them; it must give a strength, and a
 * modulus unless told it need not (frames' slot-nut carrier reads none), and any other figure named in needs. Its class
 * is told by its modulus (classOfModulus), null where it gives none.
 * @param {string} what the function asking, for its messages
 * @param {any} material
 * @param {object[] | Record<string, object>} [sets] the workspace's own sets, by name or as a list
 * @param {{ kit?: Record<string, object>, modulus?: boolean, needs?: string[], workspace?: boolean }} [o] kit: the
 *   sets a name is read among (all the kit's materials unless told); modulus: whether a modulus is needed (yes unless
 *   told); needs: other figures that must be there (frames' fittings weigh themselves, so need a density); workspace:
 *   whether the caller takes the workspace's sets, so a message may suggest them (yes unless told)
 * @returns {Material}
 */
export function materialOf(
  what,
  material,
  sets,
  { kit = MATERIAL_SETS, modulus: needModulus = true, needs = [], workspace = true } = {},
) {
  const names = Object.keys(kit),
    wanted = ['strength', ...(needModulus ? ['modulus'] : []), ...needs].join(', ');
  if (material == null)
    throw new Error(
      `${what}: give a material, what the thread is in or the head sits on: ${names.join(', ')}, or a ` +
        `rule set with a strength ({ name, rules })`,
    );
  let set = null;
  if (typeof material === 'object' && material.rules && typeof material.rules === 'object') set = material;
  else if (typeof material === 'string') {
    const key = material.trim().toLowerCase(),
      own =
        sets && typeof sets === 'object'
          ? Array.isArray(sets)
            ? sets.find((s) => s?.name === key)
            : Object.hasOwn(sets, key)
              ? sets[key]
              : null
          : null;
    // (a set's own names only: "constructor" is no material)
    set = own?.rules ? { name: key, ...own } : Object.hasOwn(kit, key) ? kit[key] : null;
    if (!set)
      throw new Error(
        `${what}: no material "${material}". There are: ${names.join(', ')}. For another, hand in its ` +
          `rule set ({ name, rules: { ${wanted} } })${workspace ? ", or the workspace's sets with it in" : ''}`,
      );
  } else
    throw new Error(
      `${what}: material is a material's name (${names.join(', ')}) or its rule set ({ name, rules }), ` +
        `not ${shown(material)}`,
    );
  const name = set.name ?? 'the material',
    num = (k) => {
      const f = set.rules[k];
      if (f && !(isNum(f.value) && f.value > 0))
        throw new Error(`${what}: ${name}.${k} is a number above 0 (got ${shown(f.value)})`);
      return f ? { ...f, name: `${name}.${k}` } : null;
    };
  const strength = num('strength'),
    across = num('strength_z'),
    modulus = num('modulus'),
    density = num('density'),
    poisson = num('poisson');
  if (!strength)
    throw new Error(`${what}: ${name} has no strength in its rule set: a tensile or yield strength in MPa is needed`);
  if (!modulus && needModulus)
    throw new Error(`${what}: ${name} has no modulus in its rule set, which tells a plastic from a metal`);
  for (const k of needs) if (!num(k)) throw new Error(`${what}: ${name} has no ${k} in its rule set`);
  return {
    name,
    cls: modulus ? classOfModulus(modulus.value) : null,
    strength,
    across,
    modulus,
    density,
    poisson,
    set,
  };
}
