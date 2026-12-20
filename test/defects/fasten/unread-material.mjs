import { bracketOnBase } from './_bracket.mjs';
// the base said to be made of "unobtainium", its holes to tap: no material the screw check knows, so it is judged as
// plastic, and that must be said (issue #857: before, it was judged as plastic without a word)
const ws = bracketOnBase();
ws.files['projects/demo/objects/base.json'].material = 'unobtainium';
ws.files['projects/demo/objects/base.js'] = ws.files['projects/demo/objects/base.js'].replace(
  "kind: 'pilot'",
  "kind: 'tap'",
);
export default ws;
