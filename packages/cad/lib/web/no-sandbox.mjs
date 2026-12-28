// The sandbox in a browser, where '#sandbox' leads (package.json "imports"; lib/sandbox.mjs everywhere else). The
// sandbox is another Node process, which a page cannot start: so a page has none (canSandbox is false), and a design
// of a workspace held in memory there runs only when the caller trusts it (design.mjs mayRunHere). What the build asks
// only of Node's host (whether its designs run sandboxed, the links it refuses before one runs, the limits it runs
// under) is refused here rather than answered: never "not sandboxed", so that a page, or a Node run with the browser's
// condition that hands the build Node's host, can never have a design run outside the sandbox by asking this module.
import { needsNode } from './needs-node.mjs';

const refuse = (what) => () => {
  throw needsNode(what);
};
/** Whether this platform can start the sandbox: a browser cannot. */
export const canSandbox = () => false;
/** Whether designs run sandboxed on Node's host: not asked in a browser, so refused. */
export const sandboxed = refuse('the design sandbox');
/** The limits a sandboxed design runs under: refused (no sandbox here). */
export const designLimits = refuse("the design sandbox's limits");
/** The sandbox's look for a link out of a design's project: refused (no sandbox here). */
export const linkedDesign = refuse("the design sandbox's look for links");
/** The sandbox's look for a link out of a design's project: refused (no sandbox here). */
export const projectLinkOut = refuse("the design sandbox's look for links");
