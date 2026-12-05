import { bracketOnBase } from './_bracket.mjs';
// two M3 cap screws on washers done up to 0.1 N m into pilots drawn 2.95 mm, 0.05 mm wider than x1c.pilot_m3: still
// taken for a pilot, they print 2.85 mm and leave a shallower tooth than the pilot's own size does (issue #710)
const ws = bracketOnBase({ bore: 2.95 }),
  joint = ws.files['projects/demo/assemblies/joint.json'];
joint.fasten = [{ ...joint.fasten[0], washer: true, torque: 0.1 }];
export default ws;
