// Threads in a browser, where '#worker-threads' leads (package.json "imports"; Node's own node:worker_threads
// everywhere else). The core runs a board's own work in a Node thread under the design's limits; a page has no such
// thread, and no board engine to run in it, so it is refused (lib/web/needs-node.mjs).
import { needsNode } from './needs-node.mjs';
export class Worker {
  constructor() {
    throw needsNode("a board's work in a thread of its own");
  }
}
export const isMainThread = true;
export default { Worker, isMainThread };
