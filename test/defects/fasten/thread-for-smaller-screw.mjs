import { bracketOnBase } from './_bracket.mjs';
// two M10 cap screws into M8 threads drawn to print in the base: the M8 thread's tips, about 7.1 mm across, stand in
// the way of the M10 screw's thread (drawn with tips 8.874 mm across at the least), which would cut the plastic away
// to go in (issue #749)
export const threaded = (thread, screw = 'M10') => {
  const ws = bracketOnBase(),
    joint = ws.files['projects/demo/assemblies/joint.json'];
  ws.files['projects/demo/objects/base.js'] = ws.files['projects/demo/objects/base.js'].replace(
    "v.fixings.hole('M3', { kind: 'pilot'",
    `v.fixings.hole('${thread}', { kind: 'thread'`,
  );
  ws.files['projects/demo/objects/bracket.js'] = ws.files['projects/demo/objects/bracket.js'].replace(
    "'M3'",
    `'${screw}'`,
  );
  joint.fasten = [{ ...joint.fasten[0], screw: `${screw} cap` }];
  return ws;
};
export default threaded('M8');
