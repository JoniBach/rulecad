// thread-overlap. Input: { thread, options } for threadModel() of @rulecad/fixings. Findings: threadModel()'s own for
// one thread as it prints (thread.drawn, thread.clearance, thread.printable, thread.overlap with info, warn or fail).
import { threadModel } from '@rulecad/fixings';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ thread, options }) => threadModel(thread, options).findings;
