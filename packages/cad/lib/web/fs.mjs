// A page's disc, where '#fs' leads (package.json "imports"; Node's own node:fs everywhere else): there is none. The
// core reads and writes a workspace's files through its host (host.mjs), a workspace in memory in a page; what is left
// of Node's file system in it looks at the disc itself (links out of a workspace, the cache's locks and its key in the
// home folder, the folders a sandbox may read), on Node's host alone. Here every file is missing (code ENOENT), so a
// look finds nothing, and a write is refused (code EROFS) with what to do instead: never a silent success.
const missing = (what, f) =>
  Object.assign(new Error(`ENOENT: a browser has no disc, so there is no ${what} '${f}': read it through the host`), {
    code: 'ENOENT',
    path: String(f),
  });
const refused = (f) =>
  Object.assign(new Error(`EROFS: a browser has no disc to write '${f}' to: write it through the host`), {
    code: 'EROFS',
    path: String(f),
  });
const look = (what) => (f) => {
  throw missing(what, f);
};
const write = (f) => {
  throw refused(f);
};

export const existsSync = () => false;
export const readFileSync = look('file');
export const readdirSync = look('folder');
export const statSync = look('file');
export const lstatSync = look('file');
export const fstatSync = look('file');
export const openSync = look('file');
export const readSync = look('file');
export const closeSync = () => {};
export const realpathSync = Object.assign(look('file'), { native: look('file') });
export const accessSync = look('file');
export const opendirSync = look('folder');
export const writeFileSync = write;
export const appendFileSync = write;
export const mkdirSync = write;
export const mkdtempSync = write;
export const renameSync = write;
export const rmSync = write;
export const rmdirSync = write;
export const unlinkSync = write;
export const linkSync = write;
export const symlinkSync = write;
export const utimesSync = write;
export const copyFileSync = write;
export const cpSync = write;
export const chmodSync = write;
export const constants = { O_RDONLY: 0, O_NONBLOCK: 0, F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1 };
const fs = {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  lstatSync,
  fstatSync,
  openSync,
  readSync,
  closeSync,
  realpathSync,
  accessSync,
  opendirSync,
  writeFileSync,
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  rmdirSync,
  unlinkSync,
  linkSync,
  symlinkSync,
  utimesSync,
  copyFileSync,
  cpSync,
  chmodSync,
  constants,
};
export default fs;
