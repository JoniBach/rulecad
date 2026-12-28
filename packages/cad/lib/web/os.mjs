// The machine, in a browser, where '#os' leads (package.json "imports"; Node's own node:os everywhere else). A page has
// no home folder and no temporary folder of its own: the paths given are names in memory, which no file of a
// workspace in memory lies under unless a page puts one there.
export const homedir = () => '/home';
export const tmpdir = () => '/tmp';
export const totalmem = () => 0;
export const cpus = () => [];
export const availableParallelism = () => globalThis.navigator?.hardwareConcurrency || 1;
export const platform = () => 'browser';
export const EOL = '\n';
export default { homedir, tmpdir, totalmem, cpus, availableParallelism, platform, EOL };
