import { bracketOnBase } from './_bracket.mjs';
// two M3 cap screws on washers into the base's PLA pilots, no load on the joint, done up to 0.5 N m
const ws = bracketOnBase(),
  joint = ws.files['projects/demo/assemblies/joint.json'];
joint.fasten = [{ ...joint.fasten[0], washer: true, torque: 0.5 }];
export default ws;
