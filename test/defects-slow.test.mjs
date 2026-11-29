// Seeded defects, the slow checks' cases (test/defects/_run.mjs runs them): each case whose check takes a minute or
// more (a lamina's, whose physics runs) gives the finding its .expect.json names. The rest are in test/defects.test.mjs.
import { runCases } from './defects/_run.mjs';

runCases({ slow: true });
