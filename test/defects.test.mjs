// Seeded defects, the quick checks' cases (test/defects/_run.mjs runs them): every case in test/defects/ is well made,
// and each whose check is quick gives the finding its .expect.json names. The slow checks' cases (a lamina's) are in
// test/defects-slow.test.mjs. How a case is written: test/defects/README.md.
import { wellMade, everyCheckUsed, runCases } from './defects/_run.mjs';

wellMade();
everyCheckUsed();
runCases({ slow: false });
