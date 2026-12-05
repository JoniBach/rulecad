import { bracketOnBase } from './_bracket.mjs';
// the same screws done up to 0.1 N m, under half what the pilot is estimated to strip at
const ws = bracketOnBase(),
  joint = ws.files['projects/demo/assemblies/joint.json'];
joint.fasten = [{ ...joint.fasten[0], washer: true, torque: 0.1 }];
export default ws;
