// The small helpers @rulecad/fixings, @rulecad/frames and @rulecad/motors share: how a number or a value is said in a
// message, a finding and a rule in the kit's one shape, a step rounded up to, the printer's and a material's rule sets
// from what a function was handed. Internal: the three packages, and @rulecad/pcb (isNum and shown), import it as
// @rulecad/fixings/internal, and it may change in any release. Each package keeps the precision its messages always
// had: mm says three decimals, as fixings and motors always have; frames imports mm2 as its mm, two decimals; fixed
// says as many as asked.
import x1c from '@rulecad/rules/x1c.mjs';
import pla from '@rulecad/rules/pla.mjs';
import petg from '@rulecad/rules/petg.mjs';
import abs from '@rulecad/rules/abs.mjs';
import asa from '@rulecad/rules/asa.mjs';
import pa_cf from '@rulecad/rules/pa_cf.mjs';
import al6061 from '@rulecad/rules/al6061.mjs';
import al7075 from '@rulecad/rules/al7075.mjs';
import s275 from '@rulecad/rules/s275.mjs';
import ss304 from '@rulecad/rules/ss304.mjs';
import { rethrowUnloaded } from './rule-sets.mjs';
// (the catalogue that loads a package's rule sets when asked, issue #509, and fixings' own, which frames and motors
// follow)
export { ruleCatalogue, rethrowUnloaded, adoptRuleSets } from './rule-sets.mjs';
export { fixingsRuleSets } from './catalogue.mjs';

/** How far a cutter starts outside the face it enters by, mm, so no faces lie on each other. */
export const OUT = 0.1;

/**
 * A number rounded to a tenth.
 * @param {number} x @returns {number} x to a tenth
 */
export const n1 = (x) => +x.toFixed(1);
/**
 * A number rounded to a hundredth.
 * @param {number} x @returns {number} x to a hundredth
 */
export const n2 = (x) => +x.toFixed(2);
/**
 * A number rounded to a thousandth.
 * @param {number} x @returns {number} x to a thousandth
 */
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
/**
 * Whether x is a finite number.
 * @param {unknown} x @returns {x is number} whether x is a finite number
 */
export const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
// A value as JSON, or undefined where it cannot be (a function, a loop of objects)
const inJson = (v) => {
  try {
    return JSON.stringify(v);
  } catch {
    return undefined;
  }
};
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
      : typeof v === 'bigint' || (typeof v === 'number' && !Number.isFinite(v))
        ? String(v)
        : (inJson(v) ?? (v && typeof v === 'object' ? 'an object it cannot show' : String(v)));
  return s.length > 80 ? `${s.slice(0, 77)}...` : s;
};
/**
 * What a refusal carries for programs, beside its words: the same shape as @rulecad/fea's (its refuse.mjs).
 * @typedef {{ field: string, got?: unknown, [more: string]: unknown }} Refused
 *   field: the input refused, by name ('length', 'printer'; the whole input as 'input', 'sizes' or the like); got: the
 *   value refused, as it was given (undefined where it was left out); more: anything else that helps
 */
/**
 * Refuses input: throws an Error whose message is `text`, in plain words for people, and which carries for programs a
 * `code` (what kind of fault: 'fixings.input', 'frames.fit'; the codes are listed in the fixings and frames READMEs),
 * the `field` refused and the value it `got`. A program branches on `code`, never on the words, which may change. It
 * gives the error @rulecad/fea's refuse() gives (frames imports that one; fixings, which does not depend on
 * @rulecad/fea, keeps this copy, and a test holds the two to the same shape).
 * @param {string} code what was refused: '<package>.<what>'
 * @param {string} text what is wrong and what to give instead
 * @param {Refused} refused the field refused and the value it got, and anything else worth carrying
 * @returns {never}
 */
export function refuse(code, text, { field, got, ...more }) {
  const e = Object.assign(new Error(text), { code, field, got, ...more });
  // (a stack keeps ten calls: this one is left out, so there is room for the line of the design that asked)
  Error.captureStackTrace?.(e, refuse);
  throw e;
}
/**
 * A caught refusal's words without the name of the function that refused ("hole: ..." is "..."), for a caller that
 * says them again under its own name, keeping the refusal's code (passOn). Where names are given, only those are
 * taken off; else any one word before a colon. Words with no such name are as they were.
 * @param {unknown} e the error caught @param {...string} names the functions whose name may lead its words
 * @returns {string}
 */
export function reason(e, ...names) {
  const text = String(/** @type {any} */ (e)?.message ?? e),
    // (a name given may have a colon of its own: a join's note, "corner: left")
    head = names.length ? names.find((n) => text.startsWith(`${n}: `)) : text.match(/^\w+(?=: )/)?.[0];
  return head === undefined ? text : text.slice(head.length + 2);
}
/**
 * Refuses again, under a caller's own words, what a function it called refused: the code, the field and the value got
 * are the first refusal's, so a program sees what was wrong whichever function found it. An error that carries no
 * code is no refusal but a fault in the kit, and is thrown on as it is, its own words the clue to it.
 * @param {any} e the error caught @param {string} text the new words
 * @returns {never}
 */
export function passOn(e, text) {
  if (typeof e?.code !== 'string') throw e;
  const { code, field = 'input', got, ...more } = e;
  refuse(code, text, { ...more, field, got, cause: e });
}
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
    refuse(
      'fixings.input',
      `${what}: printer is a rule set ({ name, rules }) or its values ({ fit: 0.2, layer: 0.2 }), not ${shown(p)}`,
      { field: 'printer', got: p },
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
      rethrowUnloaded(e);
      // (a name it has no set for is refused with fixings.name; anything else wrong with the set is passed on)
      if (e?.code !== 'fixings.name') throw e;
      if (!other)
        passOn(
          e,
          `${e.message}. Or give its class, if it is none of these: ${MATERIAL_CLASSES.join(', ')} ` +
            `(material: 'aluminium')`,
        );
    }
    return MATERIAL_CLASSES.includes(other) ? { cls: other, name: null } : read(other);
  }
  if (material == null)
    refuse(
      'fixings.input',
      `${what}: give a material: a class (${MATERIAL_CLASSES.join(', ')}) or a material ` +
        `(${Object.keys(MATERIAL_SETS).join(', ')})`,
      { field: 'input' },
    );
  return read(material);
}
/**
 * What a part's material, as a person wrote it, is read as: the one way the kit reads such a name (issues #857, #995).
 * The whole name first ('mild steel', '6061-T6'); then each word in it on its own ('aluminium 6061', 'PLA+', and each
 * side of a hyphen: 'aluminium-6061'), a word that names a material's set ahead of one that names only a class. A
 * hyphen may stand for the underscore of a set's name ('PA-CF' is pa_cf). Words that read as different classes
 * ('aluminium on steel') are not guessed between: null, as for a name with nothing in it known.
 * @param {string} said the name as written
 * @param {(name: string) => ({ name: string | null, cls: string } | null)} read reads one name: its set's name (null
 *   for a class) and its class, or null where it is neither (materialClass, for the caller's sets)
 * @returns {{ name: string, cls: string, set: boolean, whole: boolean, partly: boolean } | null} name: the set or class
 *   read; set: whether it is a set's; whole: whether the whole name was read, rather than a word in it; partly: whether
 *   something in the name was not read, or read as another material ('PETG-CF' is read as petg, and nothing is known of
 *   its CF; every word of 'aluminium 6061' is read)
 */
export function readMaterialName(said, read) {
  const text = String(said ?? '')
      .trim()
      .toLowerCase(),
    one = (/** @type {string} */ m) => {
      const got = read(m);
      return got && { name: got.name ?? got.cls, cls: got.cls, set: got.name != null };
    };
  if (!text) return null;
  const whole = one(text);
  if (whole) return { ...whole, whole: true, partly: false };
  // ('PA-CF' and 'PA CF' name pa_cf whole, though 'pa' and 'cf' name nothing)
  const joined = one(text.replace(/[\s-]+/g, '_'));
  if (joined?.set) return { ...joined, whole: false, partly: false };
  const tokens = text.split(/[\s,;/()]+/).filter(Boolean),
    snake = (/** @type {string} */ w) => w.replaceAll('-', '_'),
    words = [...new Set(tokens.flatMap((w) => [w, w.replace(/[^a-z0-9]/g, ''), snake(w), ...w.split('-')]))].filter(
      Boolean,
    ),
    got = words.map(one).filter((g) => g != null),
    best = got.find((g) => g.set) ?? got[0];
  if (!best || new Set(got.map((g) => g.cls)).size > 1) return null;
  const agrees = (/** @type {string} */ w) => {
      const g = one(w);
      return g != null && (g.name === best.name || !g.set);
    },
    isRead = (/** @type {string} */ w) =>
      agrees(w) || agrees(snake(w)) || (w.includes('-') && w.split('-').filter(Boolean).every(agrees));
  return { ...best, whole: false, partly: !tokens.every(isRead) };
}
/**
 * readMaterialName among the kit's materials and a workspace's sets: what fixings bound to those sets reads the name
 * as.
 * @param {string} said @param {object[] | Record<string, object>} [sets] the workspace's own sets, by name or as a list
 */
export const readMaterial = (said, sets) =>
  readMaterialName(said, (m) => {
    try {
      return materialClass('material', m, sets);
    } catch (e) {
      rethrowUnloaded(e);
      return null;
    }
  });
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
    refuse(
      'fixings.input',
      `${what}: give a material, what the thread is in or the head sits on: ${names.join(', ')}, or a ` +
        `rule set with a strength ({ name, rules })`,
      { field: 'input' },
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
      refuse(
        'fixings.name',
        `${what}: no material "${material}". There are: ${names.join(', ')}. For another, hand in its ` +
          `rule set ({ name, rules: { ${wanted} } })${workspace ? ", or the workspace's sets with it in" : ''}`,
        { field: 'name' },
      );
  } else
    refuse(
      'fixings.input',
      `${what}: material is a material's name (${names.join(', ')}) or its rule set ({ name, rules }), ` +
        `not ${shown(material)}`,
      { field: 'material', got: material },
    );
  const name = set.name ?? 'the material',
    num = (k) => {
      const f = set.rules[k];
      if (f && !(isNum(f.value) && f.value > 0))
        refuse('fixings.rule', `${what}: ${name}.${k} is a number above 0 (got ${shown(f.value)})`, {
          field: 'value',
          got: f.value,
        });
      return f ? { ...f, name: `${name}.${k}` } : null;
    };
  const strength = num('strength'),
    across = num('strength_z'),
    modulus = num('modulus'),
    density = num('density'),
    poisson = num('poisson');
  if (!strength)
    refuse(
      'fixings.rule',
      `${what}: ${name} has no strength in its rule set: a tensile or yield strength in MPa is needed`,
      { field: 'rules' },
    );
  if (!modulus && needModulus)
    refuse('fixings.rule', `${what}: ${name} has no modulus in its rule set, which tells a plastic from a metal`, {
      field: 'rules',
    });
  for (const k of needs)
    if (!num(k)) refuse('fixings.rule', `${what}: ${name} has no ${k} in its rule set`, { field: 'rules' });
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
