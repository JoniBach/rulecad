// lamina. Input: a lamina's spec for lamina() of @rulecad/flexures, built by an .mjs case (it holds JSCAD shapes).
// Findings: lamina()'s own, lamina.frame, lamina.room, … with pass, warn or fail.
// Slow: the physics runs, a minute or two a case, so its cases are in test/defects-slow.test.mjs. The flexures are
// loaded when asked for, so the quick checks' cases do not wait on them and their physics loading.

/** This check's cases take a minute or more each: test/defects-slow.test.mjs runs them, not test/defects.test.mjs */
export const slow = true;

/** @param {any} spec @returns {Promise<import('../checks.mjs').Finding[]>} */
export const check = async (spec) => (await (await import('@rulecad/flexures')).lamina(spec)).findings;
