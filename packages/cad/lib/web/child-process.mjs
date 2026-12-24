// Programs in a browser, where '#child-process' leads (package.json "imports"; Node's own node:child_process
// everywhere else): a page can start none, so each way to start one is refused (lib/web/needs-node.mjs).
import { needsNode } from './needs-node.mjs';
const refuse = () => {
  throw needsNode('starting a program');
};
export const spawn = refuse,
  spawnSync = refuse,
  execFile = refuse,
  execFileSync = refuse;
export default { spawn, spawnSync, execFile, execFileSync };
