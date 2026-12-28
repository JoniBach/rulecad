// File URLs in a browser, where '#url' leads (package.json "imports"; Node's own node:url everywhere else): a file's
// path, as a workspace in memory names it (a POSIX path), and its file: URL, each from the other, as Node's do.

/** The file: URL of an absolute path. @param {string} p @returns {URL} */
export function pathToFileURL(p) {
  const abs = p.startsWith('/') ? p : `/${p}`;
  return new URL(`file://${abs.split('/').map(encodeURIComponent).join('/')}`);
}

/** The path a file: URL names. @param {string | URL} u @returns {string} */
export function fileURLToPath(u) {
  const url = typeof u === 'string' ? new URL(u) : u;
  if (url.protocol !== 'file:')
    throw Object.assign(new TypeError(`The URL must be of scheme file: ${url.href}`), {
      code: 'ERR_INVALID_URL_SCHEME',
    });
  return decodeURIComponent(url.pathname);
}

export default { pathToFileURL, fileURLToPath };
