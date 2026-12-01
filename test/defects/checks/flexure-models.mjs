// flexure-models. Input: { model, params, material, options? }: the name of one of @rulecad/flexures's models that
// judges a strain (a name ending in Model, or foldCheck), its parameters, its material and its options. Findings: the
// model's own (flexure.strain, fold.strain, …); a material it refuses is a fail with the refusal's code
// (flexure.material, fold.material, …) and its message as the text.

/** @param {any} input @returns {Promise<import('../checks.mjs').Finding[]>} */
export const check = async ({ model, params, material, options }) => {
  const f = await import('@rulecad/flexures');
  if (!(typeof model === 'string' && (/Model$/.test(model) || model === 'foldCheck') && typeof f[model] === 'function'))
    throw new Error(`flexure-models: no model "${model}" in @rulecad/flexures`);
  try {
    return (await f[model](params, material, options)).findings;
  } catch (e) {
    if (!e.code) throw e;
    return [{ level: 'fail', code: e.code, text: e.message }];
  }
};
