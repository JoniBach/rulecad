// The environment's settings (CAD_NO_CACHE, CAD_TRUST, ...): Node's process.env, or none in a browser, which has no
// process. Read through here by the modules a page loads, so that each still loads and runs there.
/** @type {Record<string, string | undefined>} */
export const env = globalThis.process?.env ?? {};
