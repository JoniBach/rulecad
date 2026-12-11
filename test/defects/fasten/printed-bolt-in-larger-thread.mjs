import { bracketOnBase } from './_bracket.mjs';
// two M8 printed bolts into M10 threads drawn to print in the base: the M10 thread's tips, about 8.9 mm across, stand
// clear of the bolt's 8 mm crests, so its teeth hold nothing (issue #749; #710's fail was for bought screws only)
export const threaded = (thread) => {
  const ws = bracketOnBase(),
    joint = ws.files['projects/demo/assemblies/joint.json'];
  ws.files['projects/demo/objects/base.js'] = ws.files['projects/demo/objects/base.js'].replace(
    "v.fixings.hole('M3', { kind: 'pilot'",
    `v.fixings.hole('${thread}', { kind: 'thread'`,
  );
  ws.files['projects/demo/objects/bracket.js'] = ws.files['projects/demo/objects/bracket.js'].replace("'M3'", "'M8'");
  joint.fasten = [{ ...joint.fasten[0], screw: 'M8 hex printed' }];
  return ws;
};
export default threaded('M10');
