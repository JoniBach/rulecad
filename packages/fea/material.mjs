// A material in the one shape every model of the kit reads. The kit spells Young's modulus and Poisson's ratio two
// ways: the analysis models (fea, topopt, gears' tooth analysis, flexures' models) read E and nu, and the rule sets of
// @rulecad/rules give modulus and poisson (as frames, fixings and flexures' lamina read them). material() takes either
// spelling, or a rule set itself, and gives both, so a material from any of them goes into any model unchanged.
// Plain JavaScript, no dependencies: it runs in browsers and Node alike.

import { refuse } from './refuse.mjs';

const NUMBER_PAIRS = [
  ['E', 'modulus', "Young's modulus, in MPa"],
  ['nu', 'poisson', "Poisson's ratio"],
];

// A rule set's values: { name, rules: { modulus: { value: 2680, ... }, ... } } as { name, modulus: 2680, ... }
function valuesOf(set) {
  const out = {};
  for (const [k, v] of Object.entries(set)) if (k !== 'rules' && k !== '_doc' && k !== 'variants') out[k] = v;
  for (const [k, v] of Object.entries(set.rules)) {
    const x = v && typeof v === 'object' && !Array.isArray(v) ? v.value : v;
    if (typeof x === 'number') out[k] = x;
  }
  return out;
}

/**
 * A material in the one shape every model reads: the values it was given, with Young's modulus as both E and modulus
 * (MPa) and Poisson's ratio as both nu and poisson, wherever either spelling was given. Takes { E, nu } (the analysis
 * models' spelling), { modulus, poisson } (a rule set's values, as @rulecad/rules gives them), or a rule set itself
 * ({ name, rules: { modulus: { value }, ... } }), whose numbers are read from their values. Anything that is not an
 * object comes back as it was, for the model to refuse in its own words. Nothing is checked here but that two
 * spellings given together agree: each model holds the values to what it needs.
 * @param {object} m the material
 * @returns {object} the material's values, both spellings set (a new object: the one given is not changed)
 * @example material({ modulus: 2680, poisson: 0.36, strength: 39 }) // { modulus: 2680, poisson: 0.36, strength: 39, E: 2680, nu: 0.36 }
 */
export function material(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return m;
  const flat = m.rules && typeof m.rules === 'object' && !Array.isArray(m.rules) ? valuesOf(m) : { ...m };
  for (const [a, b, says] of NUMBER_PAIRS) {
    const x = flat[a] ?? flat[b];
    if (flat[a] != null && flat[b] != null && flat[a] !== flat[b])
      refuse(
        'fea.material',
        `material: ${a} and ${b} are the same figure, ${says}, and this material gives two (${a} ${flat[a]}, ` +
          `${b} ${flat[b]}): give one`,
        { field: a, got: flat[a], also: { [b]: flat[b] } },
      );
    if (x !== undefined) {
      flat[a] = x;
      flat[b] = x;
    }
  }
  return flat;
}
