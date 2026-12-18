// The kit's USB-C plug, pushed home in its socket: the socket's mouth at the origin, going in along +y. Not printed: a
// reference to fit a case's port against.
export function main (v) {
  return { plug: v.shapes.plug(v['usb-c'], { into: '+y', length: v.reach }) }
}
