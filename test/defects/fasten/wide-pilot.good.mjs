import { bracketOnBase } from './_bracket.mjs';
// the same screws and torque into pilots drawn 2.9 mm, x1c.pilot_m3's own size
const ws = bracketOnBase({ bore: 2.9 }),
  joint = ws.files['projects/demo/assemblies/joint.json'];
joint.fasten = [{ ...joint.fasten[0], washer: true, torque: 0.1 }];
export default ws;
