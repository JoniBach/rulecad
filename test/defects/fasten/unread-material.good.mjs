import { bracketOnBase } from './_bracket.mjs';
// the same base of "mild steel": read as steel by its whole name (before, as "mild", no material, so plastic)
const ws = bracketOnBase();
ws.files['projects/demo/objects/base.json'].material = 'mild steel';
ws.files['projects/demo/objects/base.js'] = ws.files['projects/demo/objects/base.js'].replace(
  "kind: 'pilot'",
  "kind: 'tap'",
);
export default ws;
