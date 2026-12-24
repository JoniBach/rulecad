// cad's tests of a tightening torque given for a screw, held against what the seat under its head takes (issue #639):
// fixings.load_margin times over it passes, past half of it warns naming the most to tighten to, past all of it fails,
// as a torque into a thread in plastic is judged (fasten.torque, issue #582). On a flat seat and on a beam slot's lips.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { seating } from '@rulecad/fixings';
import { workspace, fastened, BIN, runNode } from './helpers.mjs';
import { relClose } from '../../../test/assert.mjs';

test('fasten.seat: a cap screw on PLA given 0.45, 0.6, 0.9 and 1.1 times what its seat takes passes, warns, warns and fails', () => {
  const { ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    // By hand: an M3 cap head on PLA (35 MPa, pla.strength_z) bears on its 5.07 mm face round its 3.5 mm hole,
    // 10.57 mm², taking about 370 N; T = K d F = 0.2 × 3 mm × 370 N is 0.222 N m, and half that 0.11 N m rounded down.
    // Into a steel nut (a trap) nothing else holds the torque lower.
    write({ base: { end: 'trap' } });
    let r = check();
    const free = r.of('fasten.seat')[0];
    assert.equal(free.level, 'pass', free.text);
    const takes = free.values.torque;
    assert.ok(Math.abs(takes - 0.222) < 0.002, `the seat takes ${takes} N m`);
    // each share of what the seat takes, to the hundredth of a N m: 0.1, 0.13, 0.2 and 0.25 N m
    // and at each, fixings' seating() of the same head on the same plastic gives the same verdict (issue #751: it
    // keeps the margin cad keeps, so a caller of the library is told what cad check tells)
    const at = (share) => {
      const torque = +(share * takes).toFixed(2);
      write({ base: { end: 'trap' }, fasten: { torque } });
      r = check();
      const seat = r.of('fasten.seat'),
        lib = seating('M3', { head: 'cap', material: 'pla', torque: torque * 1000 }).findings[0]; // (fixings: N·mm)
      assert.equal(lib.level, seat[0]?.level, `fixings at ${torque} N m: ${lib.text}`);
      return seat;
    };
    // under half of what the seat takes passes; 0.6 times is past half, and warns (the issue's "0.6 passes" read the
    // margin of two the wrong way: half the take is the most that passes)
    let seat = at(0.45);
    assert.deepEqual(
      seat.map((x) => x.level),
      ['pass'],
      seat.map((x) => x.text).join('\n'),
    );
    seat = at(0.6);
    assert.deepEqual(
      seat.map((x) => x.level),
      ['warn'],
      seat.map((x) => x.text).join('\n'),
    );
    assert.match(seat[0].text, /tighten to 0\.11 N m at most/);
    seat = at(0.9);
    assert.deepEqual(
      seat.map((x) => x.level),
      ['warn'],
      seat.map((x) => x.text).join('\n'),
    );
    assert.deepEqual([seat[0].code, seat[0].level, seat[0].values.limit], ['fasten.seat', 'warn', 35]);
    relClose(seat[0].values.pressure, 31.4, 0.02, 'the pressure under the head');
    assert.match(seat[0].text, /at 0\.2 N m the screw clamps with 333\.3 N, 31\.\d MPa under the head on pla/);
    assert.match(seat[0].text, /so the head may crush the plastic under it as it is done up\./);
    assert.match(
      seat[0].text,
      /The seat takes 3[67]\d N, a tightening of 0\.22 N m, so tighten to 0\.11 N m at most, half that/,
    );
    assert.equal(seat[0].values.most, 0.11);
    // the washer brings it under half its strength, and is named
    assert.match(
      seat[0].text,
      /or the M3 washer, 7 mm across, brings it to 1\d(\.\d)? MPa, under half: give "washer": true$/,
    );
    seat = at(1.1);
    assert.deepEqual(
      seat.map((x) => x.level),
      ['fail'],
      seat.map((x) => x.text).join('\n'),
    );
    // the washer brings 1.1 times under half its strength, and is named as such (by hand: 417 N on the M3 washer's
    // 28.9 mm², 14.4 MPa)
    assert.match(
      seat[0].text,
      /The M3 washer, 7 mm across, brings it to 14\.\d MPa, under half its strength: give "washer": true$/,
    );
    // the most it names passes its own check
    write({ base: { end: 'trap' }, fasten: { torque: 0.11 } });
    r = check();
    assert.deepEqual(
      r.of('fasten.seat').map((x) => x.level),
      ['pass'],
    );
  } finally {
    done();
  }
});

test("fasten.seat: a torque given for a join's button head on a beam slot's lips is held to the same rule", () => {
  const { ws, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/frame', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
    fs.writeFileSync(
      at('assemblies/tee.json'),
      JSON.stringify({
        title: 'Tee',
        kind: 'fit',
        items: [
          { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [300, 0, 0] },
          { id: 'y1', beam: { profile: '2020-misumi-hfs5' }, from: [120, 10, 0], to: [120, 210, 0] },
        ],
        joins: [{ kind: 'blind', a: 'y1.a', b: 'x1.back@120' }],
      }),
    );
    // A join gives its screw no torque: one is put on the join's fasten as built, and the fasten checked again
    const seatAt = (torque) =>
      JSON.parse(
        runNode(
          'the seatAt script',
          [
            '--input-type=module',
            '-e',
            `
      const { buildAssembly, checkAssembly } = await import(${JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), '../lib/assembly.mjs')).href)});
      let s = await buildAssembly('frame/tee');
      const torque = ${JSON.stringify(torque)};
      if (torque != null) s = { ...s, a: { ...s.a, fasten: s.a.fasten.map((x) => ({ ...x, torque })) }, fastened: null };
      console.log(JSON.stringify(checkAssembly(s).filter((f) => f.code === 'fasten.seat').map(({ level, text, values }) => ({ level, text, values }))));
    `,
          ],
          { cwd: ws, env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
        ),
      );
    const free = seatAt(null);
    assert.deepEqual(
      free.map((x) => x.level),
      ['pass'],
    );
    // By hand (as frame.test.mjs): the M5 button's 9.5 mm head either side of the 6 mm opening bears on 17.9 mm² of
    // al6n01-t5 at 205 MPa, 3677 N, a tightening of 3.68 N m; half that, 1838.5 N, is 1.83 N m rounded down
    const takes = free[0].values.torque,
      most = 1.83;
    assert.equal(takes, 3.68);
    assert.ok(!('clamp' in free[0].values), 'no torque given: no clamp judged');
    let seat = seatAt(+(0.45 * takes).toFixed(2));
    assert.deepEqual(
      seat.map((x) => x.level),
      ['pass'],
      seat.map((x) => x.text).join('\n'),
    );
    assert.match(seat[0].text, /times under what the lips take$/);
    seat = seatAt(+(0.9 * takes).toFixed(2));
    assert.deepEqual(
      seat.map((x) => x.level),
      ['warn'],
      seat.map((x) => x.text).join('\n'),
    );
    assert.match(
      seat[0].text,
      new RegExp(`more than half what the lips take, .*Tighten to ${String(most).replace('.', '\\.')} N m at most$`),
    );
    assert.equal(seat[0].values.most, most);
    seat = seatAt(+(1.1 * takes).toFixed(2));
    assert.deepEqual(
      seat.map((x) => x.level),
      ['fail'],
      seat.map((x) => x.text).join('\n'),
    );
    assert.match(seat[0].text, /more than the lips take, so tightening it that far crushes them/);
  } finally {
    done();
  }
});
