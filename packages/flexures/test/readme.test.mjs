// Every JavaScript block of this package's README runs as written, as a reader who copies it into a file of their
// own runs it, and prints what the README shows under it (issue #431; the blocks are read and run by
// scripts/readme-blocks.mjs, which says how a block that cannot run says why).
import { test } from 'node:test';
import { readmeTests } from '../../../scripts/readme-blocks.mjs';

// a block marked slow in the README runs only with the slowest tests (CONTRIBUTING.md)
const SLOW = {
  skip: process.env.RULECAD_SLOW_TESTS
    ? false
    : 'one of the slowest tests: it runs nightly and on release pull requests (RULECAD_SLOW_TESTS=1 runs it here)',
};

readmeTests(test, new URL('../README.md', import.meta.url), { atLeast: 18 }, SLOW);
