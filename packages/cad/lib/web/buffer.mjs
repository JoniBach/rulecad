// Node's buffer module in a browser, where '#buffer' leads (package.json "imports"; Node's own node:buffer everywhere
// else): only the limit the core reads, the longest string the JavaScript engine holds (V8's, as Node gives it on a
// 64-bit machine: Chrome's is the same engine).
export const constants = { MAX_STRING_LENGTH: 2 ** 29 - 24, MAX_LENGTH: 2 ** 32 };
export default { constants };
