import { bracketOnBase } from './_bracket.mjs';
// two M3 cap screws, no washers, their heads on the PLA bracket, done up to 0.18 N m
const ws = bracketOnBase(),
  joint = ws.files['projects/demo/assemblies/joint.json'];
joint.fasten = [{ ...joint.fasten[0], torque: 0.18 }];
export default ws;
