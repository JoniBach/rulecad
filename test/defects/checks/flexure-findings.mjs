// flexure-findings. Input: { findings, params, printer, material?, model?, options? }: the name of one of
// @rulecad/flexures's findings functions (a name ending in Findings), its parameters, the printer, the material, the
// name of the model to build from the parameters and the material and hand it (coneFourBarModel, latticeBlockModel, …),
// and its options. Findings: the function's own (lattice.slender, developable.gap, …); a design it refuses is a fail
// with the refusal's code and its message as the text.

/** @param {any} input @returns {Promise<import('../checks.mjs').Finding[]>} */
export const check = async ({ findings, params, printer, material, model, options }) => {
  const f = await import('@rulecad/flexures');
  if (!(typeof findings === 'string' && /Findings$/.test(findings) && typeof f[findings] === 'function'))
    throw new Error(`flexure-findings: no findings function "${findings}" in @rulecad/flexures`);
  if (model != null && !(typeof model === 'string' && /Model$/.test(model) && typeof f[model] === 'function'))
    throw new Error(`flexure-findings: no model "${model}" in @rulecad/flexures`);
  try {
    const built = model ? await f[model](params, material) : undefined;
    return await f[findings](params, printer, material, built, options);
  } catch (e) {
    if (!e.code) throw e;
    return [{ level: 'fail', code: e.code, text: e.message }];
  }
};
