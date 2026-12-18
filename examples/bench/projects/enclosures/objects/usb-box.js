// A small open box with a USB-C port in its front wall. The port is centred on the socket's mouth (wallOpening's at is
// the opening's centre, not its bottom edge), the plug's overmould and the printer's fit each side, and its roof rises
// at 45° to a flat the printer bridges, so it prints without support. The assembly usb-box-plug fits the kit's USB-C
// plug through it, so a port placed wrong fails cad check.
export function main (v) {
  const box = v.shapes.shell({ width: v.width, height: v.length, depth: v.height, wall: v.wall, floor: v.floor, round: v.round, bottom: v.x1c.chamfer })
  const port = v.shapes.wallOpening({ width: v.port_width, height: v.port_height, depth: v.wall, at: [0, -v.length / 2, v.port_z], into: '+y', bridge: v.x1c.bridge })
  return v.ops.subtract(box, port)
}
