// A caught refusal's words without the name of the function that refused, for a flexure's model that says them again
// under its own name. @rulecad/fixings has the same helper (reason, in its util.mjs), but that module brings the
// kit's printer and material figures with it, and a lamina's kept results (cad's .cache/stages) rest on flexures'
// modules importing none: cad's cache-salts test holds them to that.

/**
 * @param {unknown} e the error caught @param {string} name the function whose name may lead its words
 * @returns {string} "teeth is a whole number" for "gearModel: teeth is a whole number"; other words as they were
 */
export function reason(e, name) {
  const text = String(/** @type {any} */ (e)?.message ?? e),
    lead = `${name}: `;
  return text.startsWith(lead) ? text.slice(lead.length) : text;
}
