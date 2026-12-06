import { bracketOnBase } from './_bracket.mjs';
// the same screws done up to 0.09 N m, under half what the seat under each head takes
const ws = bracketOnBase(),
  joint = ws.files['projects/demo/assemblies/joint.json'];
joint.fasten = [{ ...joint.fasten[0], torque: 0.09 }];
export default ws;
