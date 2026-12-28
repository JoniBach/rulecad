// What the stand-ins for Node's own modules in a browser throw (lib/web/: zlib, child-process, worker-threads): the work
// asked for needs Node, which a page does not have, so it is refused in plain words rather than done badly.
/**
 * The error for work only Node can do, code `browser.needs-node`.
 * @param {string} what the work, as a person would name it @returns {Error}
 */
export const needsNode = (what) =>
  Object.assign(new Error(`${what} needs Node, which a browser does not have: run it with the cad command instead`), {
    code: 'browser.needs-node',
  });
