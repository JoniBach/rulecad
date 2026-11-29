// A board's solid made from its circuit, in a thread of its own (design.mjs boardSolids). The circuit is a sandboxed
// design's reply, and drilling a board takes far longer the more holes it has (500 holes some 20 s, 1000 nearly two
// minutes): a design that hands back thousands would otherwise keep the tool itself busy for hours after its own
// process had ended inside its time limit. Here the thread can be stopped at that limit, and holds no more memory
// than the design may.
import { parentPort, workerData } from 'node:worker_threads';

const pcb = await import('@rulecad/pcb');
const { circuit, ...options } = workerData;
parentPort.postMessage(pcb.solids(circuit, options));
