// The tool's own work on a sandboxed board design's circuit, in a thread of its own (design.mjs boardWork): making the
// board's solid (pcb solids) and checking it (pcb checks). The circuit is the design's to say, and both take far
// longer the more it holds: drilling 1000 holes nearly two minutes, checking 1000 tracks laid over each other more
// than a minute (each against every other). A design that hands back thousands would otherwise keep the tool itself
// busy for hours after its own process had ended inside its time limit. Here the thread can be stopped at that limit,
// and holds no more memory than the design may.
import { parentPort, workerData } from 'node:worker_threads';

const pcb = await import('@rulecad/pcb');
const { job, args } = workerData;
if (job !== 'solids' && job !== 'checks') throw new Error(`no such board job: ${job}`);
parentPort.postMessage(await pcb[job](...args));
