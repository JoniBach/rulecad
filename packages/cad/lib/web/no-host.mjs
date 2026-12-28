// The host in a browser until a page sets one, where '#default-host' leads there (package.json "imports"; Node's host,
// lib/host-node.mjs, everywhere else). A page has no disc, so this host holds no file: every look finds nothing
// (code ENOENT) and every write is refused (code EROFS), and it runs no design and loads no module. A page opens its
// workspace on a host of its own: openWorkspace(root, memoryHost(files, { root, outside })), or useHost(...) (host.mjs).
// The kit's files (its rule sets, cad's schemas and templates) are looked for at /node_modules/<package>/<file>, where
// a page that holds them in memory puts them (host.mjs kitFile).
const missing = (f) =>
  Object.assign(
    new Error(`ENOENT: no such file, '${f}' (a page's workspace is read through a host it sets: useHost)`),
    {
      code: 'ENOENT',
    },
  );
const refused = (f) =>
  Object.assign(
    new Error(`EROFS: '${f}' can't be written: a page has no disc (write through a host it sets: useHost)`),
    {
      code: 'EROFS',
    },
  );
const none = (f) => {
  throw missing(f);
};
const write = (f) => {
  throw refused(f);
};

/** A host with no files: what a browser has until a page sets one. */
export const defaultHost = {
  name: 'none',
  exists: () => false,
  readText: none,
  readBytes: none,
  writeText: write,
  list: () => [],
  mtime: none,
  size: none,
  remove: write,
  touch: write,
  /** @param {string} spec @returns {string} */
  kitFile: (spec) => `/node_modules/${spec}`,
};
