// The keyboard: keys in a matrix, one diode each, and a Pico beside them. Nothing is autorouted: the keyboard router
// draws every track by rule, from the switch's footprint (mx rules) and our margins (the board's track and clear):
//   columns  on the front copper: down each column from pin 2 to pin 2, jogging between the centre post and the left
//            peg; then below the keys, right, and up a lane beside the Pico to its pin
//   diodes   SOD-123s on the back, under each switch below the centre post, turned half round so that pad 1, the
//            cathode, is on the row's side; the switch's pin 1 runs to the anode (pad 2) up a lane right of the right peg
//   rows     on the back copper: cathode to cathode under each row of switches, then right and up or down a lane
//            beside the Pico to its pin
// Diodes point from the switch to the row (COL2ROW in QMK's terms).
import { PICO, SWITCH, bodied, loadRuleSet, mountHole, mx, pad, picoGpio, picoPin } from './parts.mjs';
import { figures, given, listOf, maybe, named, num, object, refuse } from './given.mjs';

/**
 * Keys from a layout file (lib/layout.mjs keys, in key units) -> [{ r, c, x, y, u, n, label }] in mm. The matrix row
 * is the layout row; the matrix column comes from lining every row up with the widest one: each row's keys take, in
 * order, the columns whose positions they are closest to (so a row with fewer keys leaves the columns it has no key
 * for).
 * @param {{ index: number, x: number, y: number, u?: number, label?: string }[]} layout the keys
 * @param {number} pitch the width of a key of 1 unit, in mm
 * @returns {{ r: number, c: number, x: number, y: number, u: number, n: number, label: string }[]}
 */
export function fromLayout(layout, pitch) {
  given(
    'fromLayout',
    'layout',
    layout,
    listOf(object({ index: num, x: num, y: num }, 'a key'), "a layout's list of keys"),
  );
  given('fromLayout', 'pitch', pitch, num);
  const ks = layout.map((k, i) => ({ label: k.label, u: k.u, n: i + 1, r: k.index, x: k.x * pitch, y: k.y * pitch }));
  const rows = [...new Set(ks.map((k) => k.r))].sort((a, b) => a - b),
    inRow = (r) => ks.filter((k) => k.r === r).sort((a, b) => a.x - b.x);
  const anchors = inRow(rows.reduce((best, r) => (inRow(r).length > inRow(best).length ? r : best), rows[0])).map(
    (k) => k.x,
  );
  for (const r of rows) {
    const row = inRow(r),
      n = row.length,
      M = anchors.length,
      f = [],
      from = [];
    // f[i][j]: the least total offset placing the first i + 1 keys with key i on column j (columns rising left to right)
    for (let i = 0; i < n; i++) {
      f[i] = [];
      from[i] = [];
      for (let j = 0; j < M; j++) {
        const cost = Math.abs(row[i].x - anchors[j]);
        if (i === 0) {
          f[i][j] = cost;
          continue;
        }
        let best = Infinity,
          at = -1;
        for (let q = 0; q < j; q++)
          if (f[i - 1][q] < best) {
            best = f[i - 1][q];
            at = q;
          }
        f[i][j] = best + cost;
        from[i][j] = at;
      }
    }
    let j = f[n - 1].indexOf(Math.min(...f[n - 1]));
    for (let i = n - 1; i >= 0; i--) {
      row[i].c = j;
      j = from[i][j];
    }
  }
  return ks;
}

// keyboard(v, keys) -> { board (as circuit.mjs describes it), matrix }; v holds the mx, pico, sod123, m2 and jlcpcb rules and
// the board's variables:
//   track, clear      our track width and the gap we keep to anything
//   margin            board edge beyond the keys (and the Pico, beside them)
//   controller        beside: the Pico on the front, right of the keys, every track drawn by rule (the macropad)
//                     under: the Pico on header pins under the board, components down, turned so its two rows of pins
//                     lie in the gaps either side of key row mcu_row + 1, its USB out the mcu_side edge; the matrix is
//                     drawn by rule and the connections to the Pico autorouted
//   mcu_gap, mcu_side, mcu_row, mount_holes (1: an M2 hole in each corner, mountHole('M2'): m2.clearance), thickness
// matrix: each key's row and column and the GPIO each row and column uses, for checks and firmware.
/**
 * The order of the lanes beside the Pico, nearest first. Each runs from `from` to `to` (its pin's height) and then in
 * to its pin, across every lane nearer than it, so a lane may be given a nearer place only if its run covers none of
 * the other lanes' pins. { id: place }, 0 the nearest. (When no lane qualifies, the shortest run takes the place: the
 * checks say)
 */
export function laneOrder(lanes) {
  given('laneOrder', 'lanes', lanes, listOf(object({ id: named, from: num, to: num }, 'a lane'), 'a list of lanes'));
  const out = {},
    left = [...lanes],
    covers = (l, y) => y > Math.min(l.from, l.to) - 1e-9 && y < Math.max(l.from, l.to) + 1e-9;
  for (let place = 0; left.length; place++) {
    const next =
      left.find((l) => left.every((o) => o === l || !covers(l, o.to))) ??
      [...left].sort((a, b) => Math.abs(a.to - a.from) - Math.abs(b.to - b.from))[0];
    out[next.id] = place;
    left.splice(left.indexOf(next), 1);
  }
  return out;
}

// What keyboard reads of the design's variables and rule sets, and of its keys
function keyboardGiven(v, keys) {
  const what = 'keyboard',
    under = v?.controller === 'under';
  figures(what, 'v', v, `track clear margin ${under ? 'mcu_row' : 'mcu_gap'}`);
  if (under && !(Number.isInteger(v.mcu_row) && v.mcu_row >= 0))
    refuse('pcb.input', `keyboard: v.mcu_row is a whole number, 0 or more (got ${v.mcu_row})`, {
      field: 'v.mcu_row',
      got: v.mcu_row,
    });
  figures(what, 'v.mx', v.mx, `${SWITCH} pitch`);
  figures(what, 'v.pico', v.pico, `${PICO}${under ? ' usb_overhang' : ''}`);
  figures(what, 'v.sod123', v.sod123, 'pad_x pad_w pad_h');
  figures(what, 'v.jlcpcb', v.jlcpcb, 'silk_line silk_text annular');
  const key = object({ r: num, c: num, x: num, y: num, n: named, u: maybe(num) }, 'a key, { r, c, x, y, n }');
  given(what, 'keys', keys, listOf(key, 'a list of keys, as keyGrid and fromLayout give them', 1));
}

export function keyboard(v, keys) {
  keyboardGiven(v, keys);
  const m = v.mx,
    p = v.pico,
    d = v.sod123,
    lane = v.track + v.clear,
    half = m.pitch / 2,
    under = v.controller === 'under';
  const rows = [...new Set(keys.map((k) => k.r))].sort((a, b) => a - b),
    cols = [...new Set(keys.map((k) => k.c))].sort((a, b) => a - b);
  const keyBox = {
    left: Math.min(...keys.map((k) => k.x - (k.u || 1) * half)),
    right: Math.max(...keys.map((k) => k.x + (k.u || 1) * half)),
    top: Math.max(...keys.map((k) => k.y)) + half,
    bottom: Math.min(...keys.map((k) => k.y)) - half,
  };
  const rowY = (r) =>
    (
      keys.find((k) => k.r === r) ??
      refuse('pcb.input', `keyboard: no key in row ${r}: the rows are numbered one after another`, {
        field: 'keys',
        got: keys,
      })
    ).y;

  // Around each switch (from its centre): the diode on the back below the post, its anode lane right of the right peg,
  // the row line below the diodes; the column lane on the front between the post and the left peg
  const anodeX = m.pcb_peg_x + m.pcb_peg_hole / 2 + v.clear + v.track / 2;
  // On the back, turned half round, the diode's pad 1 (its cathode, as KiCad and assemblers number it) is at -pad_x
  // and its anode at +pad_x: the anode by its switch's pin, the cathode on the row line's side
  const diode = { x: anodeX - d.pad_x, y: -(m.pcb_centre_hole / 2 + v.clear + d.pad_h / 2) };
  const cathodeX = anodeX - 2 * d.pad_x,
    lineY = diode.y - d.pad_h / 2 - v.clear - v.track / 2;
  const jogX = -(m.pcb_centre_hole / 2 + (m.pcb_peg_x - m.pcb_peg_hole / 2 - m.pcb_centre_hole / 2) / 2),
    slant = Math.abs(m.pcb_pin2_x) - Math.abs(jogX);
  const pegEdge = m.pcb_peg_x + m.pcb_peg_hole / 2 + v.clear + v.track / 2; // a track this far from a key's centre clears its pegs
  // Between key rows r and r + 1 the front copper is free from below row r's posts to above row r + 1's pins
  const bandTop = (r) => rowY(r) - m.pcb_centre_hole / 2 - v.clear - v.track / 2;
  const bandBottom = (r) => rowY(r + 1) + m.pcb_pin1_y + m.pcb_pin_pad / 2 + v.clear + v.track / 2;

  // ---- the Pico ----
  const SX = 3,
    SY = 2.5; // schematic grid
  const other = Object.entries(loadRuleSet('pico').rules.other_pins.pins).map(([pin, name]) => ({
    pin: Number(pin),
    gpio: name,
  }));
  const gpio = [...picoGpio('left'), ...picoGpio('right')];
  const pinLabels = Object.fromEntries([...gpio, ...other].map((g) => [`pin${g.pin}`, g.gpio]));
  const sch = { x: (cols.length + 1.5) * SX, y: (-(rows.length - 1) * SY) / 2, pinLabels };
  let left = keyBox.left - v.margin,
    right = keyBox.right + v.margin,
    pico0,
    pinAt,
    pinRows = [];
  if (under) {
    // Its pin rows in the gaps below key rows mcu_row and mcu_row + 1: clear of the row line above (back copper), the
    // next row's pins below and the switch housings either side, and 0.7 in apart
    const r0 = rows[v.mcu_row],
      r1 = rows[v.mcu_row + 1],
      r2 = rows[v.mcu_row + 2];
    if (r2 == null)
      refuse(
        'pcb.fit',
        `mcu_row ${v.mcu_row}: the Pico's pins need the two gaps below it, and there are ${rows.length} rows`,
        { field: 'v.mcu_row', got: v.mcu_row },
      );
    const keep = p.pin_pad / 2 + v.clear + v.track / 2;
    const bodyKeep = m.pcb_body / 2 + v.clear + p.pin_pad / 2; // header joints stay out from under the switch housings
    const hi = (r) => Math.min(rowY(r) + lineY - keep, rowY(r) - bodyKeep),
      lo = (r) =>
        Math.max(rowY(r + 1) + m.pcb_pin1_y + m.pcb_pin_pad / 2 + v.clear + p.pin_pad / 2, rowY(r + 1) + bodyKeep);
    const top = Math.min(hi(r0), hi(r1) + p.pin_rows),
      bottom = Math.max(lo(r0), lo(r1) + p.pin_rows);
    if (top < bottom)
      refuse('pcb.fit', "the Pico's pin rows don't fit between the key rows", { field: 'keys', got: keys });
    const ya = (top + bottom) / 2,
      cy = ya - p.pin_rows / 2,
      toLeft = v.mcu_side !== 'right';
    const cx = toLeft ? left + p.usb_overhang + p.length / 2 : right - p.usb_overhang - p.length / 2;
    // Seen from above the board the Pico is upside down (mirrored), USB towards mcu_side
    pinAt = (n) => {
      const q = picoPin(n, p),
        mx_ = -q.x,
        my = q.y;
      return toLeft ? { x: cx - my, y: cy + mx_ } : { x: cx + my, y: cy - mx_ };
    };
    pico0 = { x: cx, y: cy, toLeft };
    for (const [gap, ys] of [
      [r0, ya],
      [r1, ya - p.pin_rows],
    ]) {
      const xs = Array.from({ length: 40 }, (_, i) => pinAt(i + 1))
        .filter((q) => Math.abs(q.y - ys) < p.pin_pitch / 2)
        .map((q) => q.x)
        .sort((a, b) => a - b);
      pinRows.push({ gap, y: ys, xs, keep });
    }
  } else {
    // Beside the keys, mcu_gap off them, or further out when the lanes to its pins (one a column on the front, one a
    // row on the back, a lane apart) wouldn't fit between the keys and its pins
    const lanesWide = Math.max(cols.length, rows.length) * lane,
      pinsIn = p.width / 2 + picoPin(1, p).x - p.pin_pad / 2 - v.clear - v.track / 2; // the left pins' near edge and clearance, in from the Pico's edge
    const cx = keyBox.right + Math.max(v.mcu_gap, lanesWide + v.clear - pinsIn) + p.width / 2,
      cy = (keyBox.top + keyBox.bottom) / 2;
    pinAt = (n) => {
      const q = picoPin(n, p);
      return { x: cx + q.x, y: cy + q.y };
    };
    pico0 = { x: cx, y: cy };
    right = cx + p.width / 2 + v.margin;
  }
  const picoPart = {
    name: 'U1',
    ftype: 'simple_chip',
    mpn: 'Raspberry Pi Pico',
    package: 'Raspberry Pi Pico, 0.1 in header pins',
    x: pico0.x,
    y: pico0.y,
    layer: 'top',
    sch,
    pads: Array.from({ length: 40 }, (_, i) => {
      const q = pinAt(i + 1);
      return pad(`pin${i + 1}`, q.x - pico0.x, q.y - pico0.y, p.pin_hole, p.pin_pad);
    }),
    ...(under ? { courtyard: null } : bodied(p.width, p.length)),
  };

  const parts = [picoPart],
    traces = [];
  const pts = (list) => list.map(([x, y]) => ({ x, y })); // a track's corners between its two pads, on the board
  for (const k of keys) {
    parts.push(mx(`K${k.n}`, k.x, k.y, m, { x: k.c * SX, y: -k.r * SY }), {
      name: `D${k.n}`,
      ftype: 'simple_diode',
      footprint: 'sod123',
      package: 'SOD-123',
      mpn: '1N4148W',
      x: k.x + diode.x,
      y: k.y + diode.y,
      layer: 'bottom',
      rotation: 180,
      sch: { x: k.c * SX + 1, y: -k.r * SY - 0.8 },
    });
    traces.push({
      from: [`D${k.n}`, 'anode'],
      to: [`K${k.n}`, 'pin1'],
      width: v.track,
      path: pts([[k.x + anodeX, k.y + m.pcb_pin1_y]]),
    });
  }

  // ---- rows: cathode to cathode along the back ----
  for (const r of rows) {
    const ks = keys.filter((k) => k.r === r).sort((a, b) => a.x - b.x);
    for (let i = 1; i < ks.length; i++) {
      const a = ks[i - 1],
        b = ks[i];
      traces.push({
        from: [`D${a.n}`, 'cathode'],
        to: [`D${b.n}`, 'cathode'],
        width: v.track,
        path: pts([
          [a.x + cathodeX, a.y + lineY],
          [b.x + cathodeX, b.y + lineY],
        ]),
      });
    }
  }

  // ---- columns: pin 2 to pin 2 down the front ----
  // Down the lane between post and left peg; between rows, across the free band to the next key's lane (a key of
  // another column in the way: through the gap between two keys of that row); past the Pico's pins, between two of them
  const corridor = (r, x) => {
    const ks = keys.filter((k) => k.r === r).sort((a, b) => a.x - b.x),
      gaps = [];
    for (let i = 1; i < ks.length; i++) gaps.push([ks[i - 1].x + pegEdge, ks[i].x - pegEdge]);
    gaps.push([-Infinity, ks[0].x - pegEdge], [ks.at(-1).x + pegEdge, Infinity]);
    const ok = gaps.filter(([a, b]) => b - a > 0).map(([a, b]) => Math.min(Math.max(x, a + v.track), b - v.track));
    return ok.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
  };
  const throughPins = (pr, a, b, t) => {
    if (Math.max(a, b) < pr.xs[0] - p.pin_pitch / 2 || Math.min(a, b) > pr.xs.at(-1) + p.pin_pitch / 2) return null;
    const mids = pr.xs.slice(1).map((x, i) => (x + pr.xs[i]) / 2);
    return mids.sort((u, w) => Math.abs(u - t) - Math.abs(w - t))[0];
  };
  const columnPath = (A, B) => {
    let x = A.x + jogX;
    const pts = [[x, A.y + m.pcb_pin2_y - slant]];
    for (let r = A.r; r < B.r; r++) {
      const next = rows[rows.indexOf(r) + 1],
        target = next === B.r ? B.x + jogX : corridor(next, x);
      pts.push([x, bandTop(r)]);
      const pr = pinRows.find((q) => q.gap === r),
        xg = pr && throughPins(pr, x, target, target);
      if (xg != null) pts.push([xg, pr.y + pr.keep], [xg, pr.y - pr.keep]);
      pts.push([target, bandBottom(r)]);
      x = target;
      if (next === B.r) break;
      r = next - 1;
    }
    pts.push([x, B.y + m.pcb_pin2_y + slant]);
    return pts;
  };
  for (const c of cols) {
    const ks = keys.filter((k) => k.c === c).sort((a, b) => a.r - b.r);
    for (let j = 1; j < ks.length; j++) {
      const a = ks[j - 1],
        b = ks[j];
      traces.push({ from: [`K${a.n}`, 'pin2'], to: [`K${b.n}`, 'pin2'], width: v.track, path: pts(columnPath(a, b)) });
    }
  }

  // ---- the Pico's connections ----
  const rowPin = {},
    colPin = {};
  if (under) {
    // Each row and column takes the free GPIO nearest it, nearest pairs first; then a track the autorouter finds
    const ends = [
      ...rows.map((r) => ({
        kind: 'row',
        id: r,
        at: keys
          .filter((k) => k.r === r)
          .map((k) => ({ x: k.x + cathodeX, y: k.y + diode.y, sel: [`D${k.n}`, 'cathode'] })),
      })),
      ...cols.map((c) => ({
        kind: 'col',
        id: c,
        at: keys
          .filter((k) => k.c === c)
          .map((k) => ({ x: k.x + m.pcb_pin2_x, y: k.y + m.pcb_pin2_y, sel: [`K${k.n}`, 'pin2'] })),
      })),
    ];
    const free = [...gpio];
    const dist = (e, g) => Math.min(...e.at.map((q) => Math.hypot(q.x - pinAt(g.pin).x, q.y - pinAt(g.pin).y)));
    const left_ = [...ends];
    while (left_.length) {
      if (!free.length)
        refuse('pcb.fit', `the Pico has ${gpio.length} GPIO; this matrix needs ${ends.length}`, {
          field: 'keys',
          got: keys,
        });
      let best = null;
      for (const e of left_)
        for (const g of free) {
          const dd = dist(e, g);
          if (!best || dd < best.dd) best = { e, g, dd };
        }
      left_.splice(left_.indexOf(best.e), 1);
      free.splice(free.indexOf(best.g), 1);
      (best.e.kind === 'row' ? rowPin : colPin)[best.e.id] = best.g;
      const q = pinAt(best.g.pin),
        near = [...best.e.at].sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0];
      traces.push({ from: near.sel, to: ['U1', `pin${best.g.pin}`], width: v.track }); // no path: the autorouter's
    }
  } else {
    // Beside: rows take the free left-edge pins nearest their row lines, top row first and each below the last's
    // (so none cross), columns the pins nearest the lanes' depth below the keys. Every track drawn: a row right along
    // its line then up or down a lane beside the Pico (back copper) to its pin's height and in; a column down below
    // the keys, right, and up or down a lane (front) to its pin's height and in. Each lane runs in to its pin across
    // the lanes nearer the Pico, so those must end before it: lanes are given out nearest first to whichever would
    // cross none of the rest (laneOrder), and the depths below the keys the same way
    const nearPins = pinAt(1).x - p.pin_pad / 2 - v.clear - v.track / 2,
      free = picoGpio('left'),
      take = (pin) =>
        free.splice(
          free.findIndex((g) => g.pin === pin),
          1,
        )[0];
    let above = Infinity; // the last row's pin: the next row's is below it, leaving enough below for the rest
    rows.forEach((r, i) => {
      const y = rowY(r) + lineY,
        rest = rows.length - 1 - i;
      const best = free
        .filter((g) => pinAt(g.pin).y < above && free.filter((o) => pinAt(o.pin).y < pinAt(g.pin).y).length >= rest)
        .sort((a, b) => Math.abs(pinAt(a.pin).y - y) - Math.abs(pinAt(b.pin).y - y))[0];
      if (!best) refuse('pcb.fit', `the Pico's left edge has no GPIO left for row ${r}`, { field: 'keys', got: keys });
      rowPin[r] = take(best.pin);
      above = pinAt(best.pin).y;
    });
    // The columns' pins: the nearest to the runs below the keys, all above them or all below (lanes up or lanes
    // down, not both: their runs would cross each other's lanes), above when there are enough
    const depthLine = keyBox.bottom - ((cols.length + 1) / 2) * lane;
    const byDepth = (list) =>
      [...list].sort((a, b) => Math.abs(pinAt(a.pin).y - depthLine) - Math.abs(pinAt(b.pin).y - depthLine));
    const over = free.filter((g) => pinAt(g.pin).y > depthLine),
      belowLine = free.filter((g) => pinAt(g.pin).y <= depthLine);
    const nearDepth = byDepth(over.length >= cols.length ? over : belowLine.length >= cols.length ? belowLine : free);
    if (nearDepth.length < cols.length)
      refuse(
        'pcb.fit',
        `${cols.length} columns need ${cols.length} more GPIO on the Pico's left edge; ${nearDepth.length} are left`,
        { field: 'keys', got: keys },
      );
    cols.forEach((c, i) => {
      colPin[c] = nearDepth[i];
    });
    const rowLane = laneOrder(rows.map((r) => ({ id: r, from: rowY(r) + lineY, to: pinAt(rowPin[r].pin).y })));
    for (const r of rows) {
      const last = keys
          .filter((k) => k.r === r)
          .sort((a, b) => a.x - b.x)
          .at(-1),
        pinY = pinAt(rowPin[r].pin).y,
        laneX = nearPins - rowLane[r] * lane;
      traces.push({
        from: [`D${last.n}`, 'cathode'],
        to: ['U1', `pin${rowPin[r].pin}`],
        width: v.track,
        path: pts([
          [last.x + cathodeX, last.y + lineY],
          [laneX, last.y + lineY],
          [laneX, pinY],
        ]),
      });
    }
    // The depths: a lane's run below the keys crosses the lanes further out on its way in, so where their pins are
    // above the runs the nearer lane runs deeper (and ends lower), where below, shallower
    const pinsAbove = cols.filter((c) => pinAt(colPin[c].pin).y > depthLine).length >= cols.length / 2;
    const colLane = laneOrder(cols.map((c) => ({ id: c, from: depthLine, to: pinAt(colPin[c].pin).y })));
    cols.forEach((c) => {
      const last = keys.filter((k) => k.c === c).sort((a, b) => b.r - a.r)[0],
        i = colLane[c],
        depth = keyBox.bottom - (pinsAbove ? cols.length - i : i + 1) * lane,
        laneX = nearPins - i * lane;
      traces.push({
        from: [`K${last.n}`, 'pin2'],
        to: ['U1', `pin${colPin[c].pin}`],
        width: v.track,
        path: pts([
          [last.x + jogX, last.y + m.pcb_pin2_y - slant],
          [last.x + jogX, depth],
          [laneX, depth],
          [laneX, pinAt(colPin[c].pin).y],
        ]),
      });
    });
  }

  // ---- the board ----
  const lanesBelow = under ? 0 : cols.length * lane;
  const top = Math.max(keyBox.top, under ? -Infinity : pico0.y + p.length / 2) + v.margin;
  const bottom = Math.min(keyBox.bottom - lanesBelow, under ? Infinity : pico0.y - p.length / 2) - v.margin;
  const cx = (left + right) / 2,
    cy = (top + bottom) / 2,
    inset = v.margin / 2;
  const corners = v.mount_holes
    ? [
        [left + inset, top - inset],
        [right - inset, top - inset],
        [left + inset, bottom + inset],
        [right - inset, bottom + inset],
      ]
    : [];
  // Silkscreen for whoever solders it: the Pico's outline (on the side it's fitted) with USB marked, each switch's
  // outline, and a bar at each diode's cathode (on the back, between its pads, next to the cathode)
  const silk = v.jlcpcb.silk_line * 2,
    text = v.jlcpcb.silk_text * 2;
  const rect = (x, y, w, ht, layer) => ({ rect: { x, y, w, h: ht }, layer });
  const outline = (x, y, w, ht, layer = 'top') => [
    rect(x, y + ht / 2, w, silk, layer),
    rect(x, y - ht / 2, w, silk, layer),
    rect(x - w / 2, y, silk, ht, layer),
    rect(x + w / 2, y, silk, ht, layer),
  ];
  const usbAt = under
    ? { x: pico0.x + (pico0.toLeft ? -1 : 1) * (p.length / 2 - text * 1.5), y: pico0.y }
    : { x: pico0.x, y: pico0.y + p.length / 2 - text };
  const marks = [
    ...(under ? outline(pico0.x, pico0.y, p.length, p.width, 'bottom') : outline(pico0.x, pico0.y, p.width, p.length)),
    { text: 'USB', x: usbAt.x, y: usbAt.y, size: text, layer: under ? 'bottom' : 'top' },
    ...keys.flatMap((k) => outline(k.x, k.y, m.pcb_body, m.pcb_body)),
    ...keys.map((k) => rect(k.x + cathodeX + d.pad_w / 2 + silk * 2, k.y + diode.y, silk, d.pad_h, 'bottom')),
    ...(v.margin >= text * 2
      ? [
          {
            text: 'rulecad: diodes point to the rows',
            x: (keyBox.left + keyBox.right) / 2,
            y: bottom + v.margin / 2,
            size: text,
            layer: 'bottom',
          },
        ]
      : []),
  ];
  const board = {
    center: { x: cx, y: cy },
    width: right - left,
    height: top - bottom,
    thickness: v.thickness,
    autoroute: under,
    silk_line: v.jlcpcb.silk_line,
    silk_text: v.jlcpcb.silk_text,
    via_hole: 0.3,
    via_pad: 0.3 + 2 * v.jlcpcb.annular,
    fab: v.jlcpcb, // (vias with the ring the fab recommends; the fab's minimums for the router)
    parts,
    traces,
    silk: marks,
    holes: corners.map(([x, y]) => mountHole('M2', x, y, { set: v.m2 })),
  }; // (the m2 rules' clearance hole, as the fab drills it)
  const matrix = {
    keys: keys.map((k) => ({ key: `K${k.n}`, ...(k.label ? { label: k.label } : {}), row: k.r, col: k.c })),
    rows: Object.fromEntries(rows.map((r) => [r, rowPin[r].gpio])),
    cols: Object.fromEntries(cols.map((c) => [c, colPin[c].gpio])),
    ...(under ? { pico: { x: pico0.x, y: pico0.y, usb: pico0.toLeft ? 'left' : 'right' } } : {}),
  };
  return { board, matrix };
}
