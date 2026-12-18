// A case's port is checked by fitting the cable's plug through it (issue #536): the example box with a USB-C port
// (examples/bench, project enclosures) and the kit's USB-C plug (@rulecad/shapes plug(), from the usb-c rule set) pass
// cad check as drawn, and the same port placed 3.45 mm low (wallOpening's at put on the opening's bottom edge rather
// than its centre) fails it, by the fit and by the overlap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workspace, object, write } from './helpers.mjs';

const EXAMPLE = new URL('../../../examples/bench/projects/enclosures/', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, EXAMPLE), 'utf8');

test("a box's USB-C port passes a fit against the kit's plug, and the same port 3.45 mm low fails it", () => {
  const { ws, cad, done } = workspace();
  try {
    const box = read('objects/usb-box.js');
    object(ws, 'enclosures/usb-box', JSON.parse(read('objects/usb-box.json')), box);
    object(ws, 'enclosures/usbc-plug', JSON.parse(read('objects/usbc-plug.json')), read('objects/usbc-plug.js'));
    write(ws, 'projects/enclosures/assemblies/usb-box-plug.json', JSON.parse(read('assemblies/usb-box-plug.json')));
    const check = () => {
      const r = cad.run('check', 'enclosures/usb-box-plug', '--json');
      const of = (code) => (r.json?.findings ?? []).filter((x) => x.code === code && x.level === 'fail');
      return { status: r.status, fit: of('fit'), overlap: of('overlap'), out: r.out };
    };
    const right = check();
    assert.equal(right.status, 0, right.out);
    assert.deepEqual([right.fit, right.overlap], [[], []], right.out);

    // the port's at on its bottom edge: half the port's 6.9 mm height low
    const low = box.replace('v.port_z]', 'v.port_z - v.port_height / 2]');
    assert.notEqual(low, box, 'the example still places its port at v.port_z');
    write(ws, 'projects/enclosures/objects/usb-box.js', low);
    const wrong = check();
    assert.equal(wrong.status, 1, wrong.out);
    assert.equal(wrong.fit.length, 1, wrong.out);
    assert.match(JSON.stringify(wrong.fit[0]), /overlap 0\.7\d* mm deep/, wrong.out);
    assert.equal(wrong.overlap.length, 1, wrong.out);
  } finally {
    done();
  }
});
