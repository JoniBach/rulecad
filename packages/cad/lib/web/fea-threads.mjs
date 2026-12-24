// The finite elements' threads in a browser, where '#fea-threads' leads (package.json "imports"; @rulecad/fea/threads
// everywhere else, which shares a big solve over the machine's cores with Node's threads). A page solves in its own
// thread, so every grid gets the solver's plain backend (JavaScript, one thread), with the same answers.
import { jsBackend } from '@rulecad/fea';

/** The backend a solve on this grid runs on: in a browser, the plain one whatever its size. @returns {typeof jsBackend} */
export const backendFor = () => jsBackend;
/** The threads backend: none in a browser. */
export const threadsBackend = null;
