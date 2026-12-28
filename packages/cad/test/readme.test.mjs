// Every JavaScript block of this package's README runs as written, as a reader who copies it into a file of their
// own runs it, and prints what the README shows under it (issue #431; the blocks are read and run by
// scripts/readme-blocks.mjs, which says how a block that cannot run says why).
import { test } from 'node:test';
import { readmeTests } from '../../../scripts/readme-blocks.mjs';

// (its library examples moved with the text round them to the topic pages in docs/, whose blocks
// test/reference-pages.test.mjs runs the same way: issue #439)
readmeTests(test, new URL('../README.md', import.meta.url), { atLeast: 0 });
