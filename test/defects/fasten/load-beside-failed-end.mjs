import { bracketOnBase } from './_bracket.mjs';
// two M3 cap screws into clearance holes in the base, with 0.2 kg hung on the bracket: nothing holds the screws, so
// fasten.end fails, and the load shared out to them has nothing behind it (issue #749; before, fasten.load passed
// with a margin beside the failed end)
export const loaded = (kind) => {
  const ws = bracketOnBase(),
    joint = ws.files['projects/demo/assemblies/joint.json'];
  ws.files['projects/demo/objects/base.js'] = ws.files['projects/demo/objects/base.js'].replace(
    "{ kind: 'pilot'",
    `{ kind: '${kind}'`,
  );
  Object.assign(joint, { gravity: [0, 0, 1], loads: [{ mass: 0.2, at: 'bracket.h2' }] });
  return ws;
};
export default loaded('clearance');
