#!/usr/bin/env node
// Sends a step file (rulecad.steps/1, from cad plot: an arm's drawing or a leg's gait) to the streamer, line by line, each
// after the last was answered. The streamer runs on an Uno under a CNC Shield V3 (three axes) or a Mega 2560 (eight): the
// machine description's controller says which. The streamer answers a block when it is queued, not when it has run, so
// before the last line (d, drivers off) the sender asks the board where it is until nothing is queued and nothing moves.
// It waits for the streamer's greeting before the first line, and for each answer only as long as the board can need
// (replyTimeouts); a board that falls silent, a board that restarts (its greeting mid-job), an error answer or Ctrl-C
// ends the job: the sender sends ! (stop) and d (drivers off), and exits saying at which line.
//   node send.mjs <file.steps.json> --port /dev/tty.usbmodem101 [--machine arm.machine.json] [--no-home]
//   node send.mjs <file.steps.json> --dry-run [--machine arm.machine.json] [--quiet]
//                                                 echoes each line it would send with the answer the streamer would give,
//                                                 checked against the protocol, the streamer's MAX_RATE and the machine's rates
// The protocol is written up in STREAMER.md, beside this file.
// No dependencies: a serial port is a file, set up with stty.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** The fastest block the streamer takes, steps/s on its major axis: arm.ino's RATE_LIMIT (a test holds the two equal). */
export const MAX_RATE = 8000;

/** The boards the streamer is built for: its axes (a block line has a signed step count for each) and the longest line it
 * reads (its LINE_MAX), as arm.ino has them. */
export const STREAMERS = { uno: { board: 'Uno under a CNC Shield V3', axes: 3, lineMax: 95 }, mega: { board: 'Mega 2560', axes: 8, lineMax: 127 } };
/** The streamer a machine's files go to: its controller's board (cad machine writes it), the Uno where it names none.
 * @param {object} [machine] @returns {{ name: string, board: string, axes: number, lineMax: number }} */
export function streamerOf(machine) {
  const name = machine?.controller?.board ?? 'uno';
  if (!STREAMERS[name]) throw new Error(`the machine's controller.board is "${name}", and the streamer runs on ${Object.keys(STREAMERS).join(' or ')}`);
  return { name, ...STREAMERS[name] };
}

/** The serial line's time for one byte, s: 115200 baud, 10 bits a byte (a start bit, 8 data bits, a stop bit). */
export const BYTE_TIME = 10 / 115200;
/** The bytes of the streamer's answer to a block: "ok", then CR and LF (Serial.println). */
export const ANSWER_BYTES = 4;
/** The time a line and its answer wait in the USB link, past their own bytes on the wire, s: an estimate. The Uno's
 * USB chip (an ATmega16U2 running Arduino-usbserial) passes the streamer's answer on to the computer when its timer 0
 * overflows, every 256 x 256 / 16 MHz = 4.1 ms (Arduino-usbserial.c in ArduinoCore-avr, "TCCR0B = (1 << CS02)" and the
 * TOV0 flush, read 2026-11-23), and the computer sends the next line in a USB frame, every 1 ms at full speed. A board
 * with another USB chip (a CH340 on many copies) differs: the bench test times it. */
export const TURNAROUND = 0.0051;

/** The least time a block must last for the streamer to keep up, s: its line's bytes and newline, then the answer, on the
 * wire, and the turnaround. The sender sends a line only after the last was answered, so a run of shorter blocks empties
 * the queue and the motors stop between blocks. On a simulated Uno the streamer answers a line as soon as its last byte
 * is in (it parses each character as it arrives), so the line and its answer are the whole of its cost there.
 * @param {string} line @param {{ turnaround?: number }} [o] turnaround 0 for a board with no USB link (the simulation) */
export function leastBlockTime(line, { turnaround = TURNAROUND } = {}) {
  return (line.length + 1 + ANSWER_BYTES) * BYTE_TIME + turnaround;
}

/** One step file as the protocol's lines, in order. @param {object} file
 * @param {{ pen?: { up: number, down: number }, axes?: number, names?: string[] }} [o] axes: the streamer's (3 on the Uno,
 * 8 on the Mega), a number for each in a block's line; names: the machine's axes in order (cad machine's description),
 * which the file's must match, so a file written for one machine never drives another's motors */
export function linesOf(file, { pen = { up: 90, down: 30 }, axes = 3, names } = {}) {
  if (file?.format !== 'rulecad.steps/1') throw new Error(`not a step file (format is ${JSON.stringify(file?.format)}, wanted rulecad.steps/1)`);
  const own = (file.axes || []).map((a) => a?.name);
  if (names && own.every(Boolean) && (own.length > names.length || own.some((n, k) => n !== names[k]))) throw new Error(`the file's axes are ${own.join(', ')}, and the machine's are ${names.join(', ')}: this file was written for another machine (cad plot it for this one)`);
  if (file.axes.length > axes) throw new Error(`${file.axes.length} axes in the file, and the streamer has ${axes}${axes < STREAMERS.mega.axes ? ` (on an Uno; give --machine with a Mega 2560 as its controller for up to ${STREAMERS.mega.axes})` : ''}`);
  const lines = [];
  for (const b of file.blocks) {
    if (b.type === 'pen') lines.push(`p ${b.state === 'down' ? pen.down : pen.up} ${Math.round(b.dwell * 1000)}`);
    else if (b.type === 'dwell') lines.push(`w ${Math.round(b.time * 1000)}`);
    else if (b.type === 'move') {
      const s = Array.from({ length: axes }, (_, k) => b.steps[k] ?? 0), r = b.rate;
      lines.push(`m ${s.join(' ')} ${Math.round(r.entry)} ${Math.max(1, Math.round(r.peak))} ${Math.round(r.exit)} ${Math.max(1, Math.round(r.accel))} ${b.accelSteps} ${b.decelSteps}`);
    } else throw new Error(`a block of type ${JSON.stringify(b.type)}`);
  }
  return lines;
}

/** How far past a joint's whole travel a home may step before the streamer gives up on its switch: 10% more. */
export const HOME_MARGIN = 1.1;
/** The most steps a home may take before its switch closes: the joint's travel (its limits in cad machine's description,
 * in degrees or mm, times its steps a degree or mm) and HOME_MARGIN, rounded up. A switch unplugged or broken reads as
 * open, so this is what stops the joint before it grinds into its end; the arm's out joint, -116 to 125 degrees at 168.9
 * steps a degree, gets 44773 steps (265 degrees). Null where the description gives no travel: the streamer's 60 s is then
 * the only limit. @param {object} axis an axis of cad machine's description @returns {number | null} */
export function homeMost(axis) {
  const [lo, hi] = axis?.limits ?? [], per = axis?.stepsPerUnit;
  if (![lo, hi, per].every(Number.isFinite) || hi <= lo || per <= 0) return null;
  return Math.ceil((hi - lo) * per * HOME_MARGIN);
}

/** The lines to home a machine, from cad machine's description: axis, direction, rate, steps back, and the most steps to
 * the switch (homeMost) where the description gives the joint's travel. A streamer flashed before it took the most steps
 * reads the line as before, with its 60 s limit alone. @param {object} machine */
export function homeLines(machine) {
  return machine.axes.flatMap((a, i) => {
    if (!a.homing) return [];
    const most = homeMost(a);
    return [`h ${i} ${a.homing.direction} ${a.homing.rate} ${a.homing.back}${most ? ` ${most}` : ''}`];
  });
}

/** A home line's numbers as the streamer takes them: an axis it has, a direction, a rate over 0, the steps back, and the
 * most steps to the switch (over 0) or none. @param {number[]} x @param {number} n the streamer's axes */
const goodHome = (x, n) => x.length >= 4 && x.length <= 5 && x[0] >= 0 && x[0] < n && x[2] > 0 && !(x[4] <= 0);

/** What the streamer would answer to each line, so the protocol can be tested with no board. Throws at the first line it
 * would refuse, naming it, and at a block too short for the streamer to keep up with (leastBlockTime). With a machine
 * (cad machine's description), each axis's share of a block's rate is held to that axis's maxRate too, and the streamer is
 * its controller's (streamerOf: the Uno's three axes where it names none). A dry run has no clock, so it takes each block as
 * finished before the next line: `?` answers the positions summed from the blocks so far (a home sets its axis to 0) with
 * 0 blocks queued, and `!` answers `ok`.
 * @param {string[]} lines @param {{ machine?: object, turnaround?: number }} [o] turnaround as leastBlockTime takes it
 * @returns {{ lines: number, m: number, p: number, w: number, h: number, e: number, d: number, '?': number, '!': number, peakRate: number, axisPeaks: number[], position: number[], said: string[] }} */
export function dryRun(lines, { machine, turnaround = TURNAROUND } = {}) {
  const st = streamerOf(machine), n = st.axes, all = Array.from({ length: n }, (_, k) => k);
  const seen = { m: 0, p: 0, w: 0, h: 0, e: 0, d: 0, '?': 0, '!': 0 }, axisPeaks = all.map(() => 0), position = all.map(() => 0), said = [];
  let peak = 0;
  for (const [i, l] of lines.entries()) {
    const [c, ...args] = l.split(' '), x = args.map(Number), at = `line ${i + 1} ("${l}")`;
    if (l.length > st.lineMax) throw new Error(`${at}: longer than the streamer's ${st.lineMax} characters`);
    if (!(c in seen)) throw new Error(`${at}: no such command (the streamer takes e, d, h, p, w, m, ? and !)`);
    if (x.some((v) => !Number.isInteger(v))) throw new Error(`${at}: its numbers are whole`);
    if (c === 'h' && !goodHome(x, n)) throw new Error(`${at}: a home is an axis ${n === 3 ? '0, 1 or 2' : `0 to ${n - 1}`}, a direction, a rate over 0, the steps back, and the most steps to its switch (over 0; homeLines writes the joint's travel and 10%)`);
    if (c === 'm') {
      if (x.length !== n + 6) throw new Error(`${at}: a block is ${n + 6} numbers (a step count for each of the streamer's ${n} axes, then six rates and counts)`);
      const major = Math.max(...x.slice(0, n).map(Math.abs)), [entry, top, exit, accel] = x.slice(n, n + 4);
      if (!major) throw new Error(`${at}: a block that moves nothing`);
      if (top <= 0 || accel <= 0) throw new Error(`${at}: a block's peak rate and acceleration are over 0`);
      const fastest = Math.max(entry, top, exit);
      if (fastest > MAX_RATE) throw new Error(`${at}: ${fastest} steps/s is past the streamer's MAX_RATE of ${MAX_RATE} (it would answer "error: rate")`);
      for (const k of all) {
        const r = (fastest * Math.abs(x[k])) / major, axis = machine?.axes?.[k];
        axisPeaks[k] = Math.max(axisPeaks[k], r);
        if (axis?.maxRate && r > axis.maxRate * (1 + 1e-6) + 0.5) throw new Error(`${at}: axis ${axis.name ?? k} at ${Math.round(r)} steps/s, past the machine's ${axis.maxRate} for it`);
      }
      // the block is over in major / fastest seconds at the soonest
      const least = leastBlockTime(l, { turnaround });
      if (major / fastest < least) throw new Error(`${at}: ${major} steps at up to ${fastest} steps/s can be over in ${(major / fastest * 1000).toFixed(2)} ms, and the streamer needs ${(least * 1000).toFixed(2)} ms for each block's line and answer: it would fall behind and stop between blocks (plan with a least block time, task.blockTime for cad plot, or a lower speed)`);
      peak = Math.max(peak, fastest);
      for (const k of all) position[k] += x[k];
    }
    if (c === 'h') position[x[0]] = 0;
    seen[c]++;
    said.push(`${l}  ${c === '?' ? `q ${position.join(' ')} 0` : 'ok'}`);
  }
  return { lines: lines.length, ...seen, peakRate: peak, axisPeaks, position, said };
}

/** The lines of a whole job, in the order send.mjs sends them: drivers on, each axis homed (where the machine has a switch
 * for it, and unless home is false), the file's blocks, drivers off. Throws as linesOf does, before anything is sent.
 * @param {object} file a step file @param {object | null} [machine] cad machine's description @param {{ home?: boolean }} [o] */
export function jobLines(file, machine, { home = true } = {}) {
  const st = streamerOf(machine);
  return ['e', ...(machine && home ? homeLines(machine) : []), ...linesOf(file, { ...(machine?.pen ? { pen: machine.pen } : {}), axes: st.axes, ...(machine ? { names: machine.axes.map((a) => a.name) } : {}) }), 'd'];
}

/** The streamer's queue, QUEUE in arm.ino: 12 places, so up to 11 lines wait behind the block running. */
export const QUEUE = 12;
/** The slowest the streamer steps, MIN_RATE in arm.ino, steps/s: a block's entry and exit rates are held to it at least. */
export const MIN_RATE = 80;

/** The time a block line runs on the streamer, s, as its start() and tick() step it: from its entry rate up to its peak
 * over its up steps (v² = v0² + 2as, then at the peak), at that rate, then down towards its exit rate over its down steps;
 * the entry and exit rates MIN_RATE at least. The streamer's axes are the line's numbers less the six after them.
 * @param {string} line an "m" line @returns {number} */
export function blockTime(line) {
  const x = line.split(' ').slice(1).map(Number), n = x.length - 6;
  const major = Math.max(0, ...x.slice(0, n).map(Math.abs)), [entry, peak, exit, accel, up, down] = x.slice(n);
  if (!major || !(accel > 0) || !(peak > 0)) return 0;
  const v0 = Math.max(entry, MIN_RATE), su = Math.min(Math.max(up, 0), major), sd = Math.min(Math.max(down, 0), major - su);
  const top = Math.max(v0, Math.min(peak, Math.sqrt(v0 ** 2 + 2 * accel * su))), rising = (top ** 2 - v0 ** 2) / (2 * accel);
  const bottom = Math.min(top, Math.max(exit, MIN_RATE, Math.sqrt(Math.max(0, top ** 2 - 2 * accel * sd)))), falling = (top ** 2 - bottom ** 2) / (2 * accel);
  return (top - v0) / accel + Math.max(0, su - rising) / top + (major - su - sd) / top + (top - bottom) / accel + Math.max(0, sd - falling) / bottom;
}

/** The time a line keeps the streamer busy, s: a block's run (blockTime), a pen move's or a wait's milliseconds, a home's
 * steps to its switch (the most it may take, or 60 s on a line without) and back at its rate; nothing for the rest.
 * @param {string} line */
export function lineTime(line) {
  const [c, ...args] = line.split(' '), x = args.map(Number);
  if (c === 'm') return blockTime(line);
  if (c === 'p') return Math.max(0, x[1] || 0) / 1000;
  if (c === 'w') return Math.max(0, x[0] || 0) / 1000;
  if (c === 'h' && x[2] > 0) return (x[4] > 0 ? x[4] / x[2] : 60) + Math.max(0, x[3] || 0) / x[2];
  return 0;
}

/** The least the sender waits for any answer, s: the serial line, the USB link and a slow computer, with room to spare. */
export const REPLY_MARGIN = 2;
/** The longest the sender waits for each line's answer, s. The streamer answers a line once it has room for it, and d and h
 * once everything before them has run, so the wait is at most the time of the lines that can be ahead of it on the board
 * (the QUEUE before it, all of which may still be queued or running, back to the last h or d, answered only once all
 * before it had run) and its own (a home's), a quarter more for a board that steps a little slow, and REPLY_MARGIN. Past
 * it the board is taken as lost: a cable pulled, a line or its answer garbled on the way (a newline lost), the board hung.
 * @param {string[]} lines @returns {number[]} */
export function replyTimeouts(lines) {
  const own = lines.map(lineTime);
  let from = 0;
  return own.map((_, i) => {
    const ahead = own.slice(Math.max(from, i - QUEUE), i + 1).reduce((t, x) => t + x, 0);
    if (/^[hd]( |$)/.test(lines[i])) from = i + 1;
    return REPLY_MARGIN + 1.25 * ahead;
  });
}

/** How long the sender waits between two questions to the board while its last moves run, ms. The slowest a block steps
 * is the streamer's MIN_RATE, 80 steps/s, a step every 12.5 ms, so a moving machine always moves between two questions. */
export const POLL = 100;

/** The streamer's answer to `?` read: "q <a position for each axis> <blocks queued>". Null for any other line.
 * @param {string} line @returns {{ position: number[], queued: number } | null} */
export function report(line) {
  if (!/^q( -?\d+){2,}$/.test(line ?? '')) return null;
  const x = line.slice(2).split(' ').map(Number);
  return { position: x.slice(0, -1), queued: x.at(-1) };
}

/** Wait until the board has run everything it was sent: ask it `?` every POLL ms until no block is queued and no axis has
 * moved since the last answer. `?` counts the blocks waiting, not the one running, so 0 alone can mean the last block is
 * still under way. A streamer flashed before d waited for its queue (it turned the drivers off at once, with up to 12
 * blocks still to run) is kept safe by this; the streamer now waits too. A final wait or pen move, with no axis moving,
 * is not waited for here (the streamer's own d waits for it).
 * @param {(line: string, ms?: number, at?: number) => Promise<string> | string} ask sends a line, gives its answer (as stream
 * takes it: each "?" answered in REPLY_MARGIN) @param {(ms: number) => Promise<void> | void} [pause]
 * @param {number} [at] the line it waits before (d's), for a message @returns {Promise<string>} the board's last report */
export async function settle(ask, pause = (ms) => new Promise((res) => setTimeout(res, ms)), at) {
  let last = null;
  for (;;) {
    const a = await ask('?', REPLY_MARGIN * 1000, at), r = report(a);
    if (!r) throw new Error(`the board answered "?" with "${a}", and the streamer answers "q <positions> <blocks queued>"`);
    if (r.queued === 0 && last && r.position.join(' ') === last.position.join(' ')) return a;
    last = r;
    await pause(POLL);
  }
}

/** Send a job's lines, each after the last was answered "ok", waiting for the board to finish moving (settle) before d.
 * Throws at the first line answered otherwise, naming it, after stop() (the sender's "!": stop at once); an ask that
 * throws (no answer in time, the board restarted) is passed on after stop() too.
 * @param {string[]} lines @param {(line: string, ms?: number, at?: number) => Promise<string> | string} ask sends a line,
 * gives its answer; ms: the longest to wait for it (replyTimeouts), at: the line's number in the job, for a message
 * @param {{ pause?: (ms: number) => Promise<void> | void, say?: (text: string) => void, stop?: () => void }} [o] */
export async function stream(lines, ask, { pause, say = () => {}, stop = () => {} } = {}) {
  const limits = replyTimeouts(lines);
  for (const [i, l] of lines.entries()) {
    let reply;
    try {
      if (l === 'd') await settle(ask, pause, i + 1);
      reply = await ask(l, limits[i] * 1000, i + 1);
    } catch (e) { stop(); throw e; }
    if (reply !== 'ok') { stop(); throw new Error(`line ${i + 1} ("${l}"): ${reply}`); }
    if (i % 100 === 0) say(`${i} of ${lines.length}`);
  }
}

/** What a gait's step file is, for the summary: its cycles, time and start pose (nothing for a drawing). @param {object} file */
export const gait = (file) => (file?.kind === 'gait' ? `, ${file.cycles} cycle${file.cycles === 1 ? '' : 's'} of a gait, ${Number(file.time).toFixed(1)} s${file.pose ? ` from the pose "${file.pose}" and back` : ''}` : '');

/** How long the sender waits for the streamer's greeting once the port is open, ms: the board restarts when its port
 * opens, and its bootloader waits for a new program for about 1.6 s before the streamer starts and says it is ready. */
export const GREETING_WAIT = 5000;
/** How long the sender waits for its stop (! and d) to be written to a port that may be gone, ms. */
export const HALT_WAIT = 1000;

/** Stream a job to a board over its serial port, opened as a stream to read and one to write. The streamer's greeting
 * ("streamer ready, <n> axes") must come first, with the axes the lines are written for; a board that did not restart as
 * the port opened (so says nothing) must answer "?" with a report of that many positions instead. Each line waits for its answer
 * no longer than replyTimeouts allows. The job ends at the first error answer, a silence past that time, the greeting
 * again (the board restarted: its position is lost), the port closing, or signal (Ctrl-C): the sender writes ! (stop
 * at once, empty the queue) and d (drivers off), waits for them to be written, and throws, naming the line.
 * @param {import('node:stream').Readable} rd @param {import('node:stream').Writable} wr @param {string[]} lines
 * @param {{ say?: (text: string) => void, axes?: number, wait?: number, signal?: AbortSignal }} [o] axes: the streamer's
 * the lines are written for (3, the Uno's); wait: for the greeting, ms (GREETING_WAIT); signal: Ctrl-C's */
export async function talk(rd, wr, lines, { say = () => {}, axes = 3, wait = GREETING_WAIT, signal } = {}) {
  let buffer = '', pending = null, greeting = null, greeted = () => {}, started = false, at = 0, failure = null;
  const fail = (e) => {
    failure ??= e;
    greeted();
    if (pending) { const p = pending; pending = null; clearTimeout(p.timer); p.reject(failure); }
  };
  const onData = (d) => {
    buffer += d;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const l = buffer.slice(0, i).trim(), g = /^streamer ready, (\d+) axes$/.exec(l);
      buffer = buffer.slice(i + 1);
      if (g) {
        say(l);
        // the greeting mid-job: the board restarted (its power, its reset button, the cable), so its queue and position are gone
        if (started) fail(new Error(`the board restarted at line ${at}: its position is lost, home again`));
        else { greeting = +g[1]; greeted(); }
      } else if (pending && /^(ok|error|q )/.test(l)) { const p = pending; pending = null; clearTimeout(p.timer); p.resolve(l); }
      else if (l) say(l);
    }
  };
  const lost = (why) => fail(new Error(started ? `the port closed at line ${at} (${why}): the board's position is lost, home again` : `the port closed (${why}) before the board said it was ready`));
  const onEnd = () => lost('no more to read'), onError = (e) => lost(e.code ?? e.message);
  const onAbort = () => fail(new Error(started ? `stopped at line ${at} (Ctrl-C)` : 'stopped (Ctrl-C)'));
  rd.on('data', onData); rd.on('end', onEnd); rd.on('error', onError); wr.on('error', onError);
  signal?.addEventListener('abort', onAbort);
  if (signal?.aborted) onAbort();
  // stop at once, then drivers off: the board may be gone, so the wait for the write is bounded
  const halt = () => new Promise((res) => { const t = setTimeout(res, HALT_WAIT); try { wr.write('!\nd\n', () => { clearTimeout(t); res(); }); } catch { clearTimeout(t); res(); } });
  try {
    // the board restarts when the port first opens: no job line is sent until the streamer says it is ready
    await new Promise((res) => { const t = setTimeout(res, wait); greeted = () => { clearTimeout(t); res(); }; if (greeting != null || failure) greeted(); });
    if (failure) throw failure;
    if (greeting == null) {
      // a board that did not restart says nothing: the port settings above (-hupcl) keep the port's next opening, a second
      // job's, from restarting it. It is asked where it is instead, and its report's positions are its axes
      const q = await new Promise((resolve) => {
        const timer = setTimeout(() => { pending = null; resolve(null); }, REPLY_MARGIN * 1000);
        pending = { resolve, reject: () => resolve(null), timer };
        wr.write('?\n');
      });
      if (failure) throw failure;
      if (greeting == null && report(q)) greeting = report(q).position.length;
    }
    if (greeting == null) throw new Error(`the board did not say "streamer ready" within ${wait / 1000} s of the port opening, nor answer "?": flash the streamer (firmware/), and check that this is its port`);
    // the streamer says how many axes it was built for: lines written for another board would be misread
    if (greeting !== axes) throw new Error(`the board's streamer has ${greeting} axes, and the lines are written for ${axes}: flash the streamer built for this machine's controller`);
    started = true;
    const ask = (l, ms = REPLY_MARGIN * 1000, n = at) => new Promise((resolve, reject) => {
      at = n;
      if (failure) return reject(failure);
      const timer = setTimeout(() => fail(new Error(`line ${n} ("${l}"): no reply from the board in ${(ms / 1000).toFixed(1)} s: its position is lost, home again`)), ms);
      pending = { resolve, reject, timer };
      wr.write(`${l}\n`);
    });
    try { await stream(lines, ask, { say }); } catch (e) {
      await halt();
      e.message += '. The board was sent ! (stop) and d (drivers off)';
      throw e;
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    rd.off('data', onData); rd.off('end', onEnd);
    rd.destroy(); wr.end();
  }
}

async function send(port, lines, say, axes = 3, signal) {
  const r = spawnSync('stty', [process.platform === 'darwin' ? '-f' : '-F', port, '115200', 'raw', '-echo', '-hupcl'], { encoding: 'utf8' });
  if (r.status) throw new Error(`stty ${port}: ${r.stderr}`);
  await talk(fs.createReadStream(port), fs.createWriteStream(port), lines, { say, axes, signal });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; }, has = (k) => args.includes(`--${k}`);
  const fileName = args.find((a, i) => !a.startsWith('--') && !['--port', '--machine'].includes(args[i - 1]));
  if (!fileName) { console.error('usage: node send.mjs <file.steps.json> --port <device> [--machine <file>] [--no-home] | --dry-run'); process.exit(2); }
  const file = JSON.parse(fs.readFileSync(fileName, 'utf8')), machine = opt('machine') ? JSON.parse(fs.readFileSync(opt('machine'), 'utf8')) : null;
  // the whole file is checked before anything moves: a block refused halfway through a drawing would spoil it
  let r, lines, st;
  try { st = streamerOf(machine); lines = jobLines(file, machine, { home: !has('no-home') }); } catch (e) { console.error(`${has('dry-run') ? 'dry run' : 'not sent'}: ${e.message}`); process.exit(1); }
  try { r = dryRun(lines, { machine }); } catch (e) { console.error(`${has('dry-run') ? 'dry run' : 'not sent'}: ${e.message}`); process.exit(1); }
  // a dry run ends by itself: process.exit would drop the lines a pipe has not taken yet, the last one first
  if (has('dry-run')) {
    if (!has('quiet')) for (const s of r.said) console.log(s);
    console.log(`dry run: ${r.lines} lines, ${r.m} blocks, ${r.p} pen moves, ${r.h} homes, peak ${r.peakRate} steps/s (the streamer on ${st.name === 'uno' ? 'an' : 'a'} ${st.board} takes ${MAX_RATE})${machine ? `, axes at most ${r.axisPeaks.slice(0, machine.axes.length).map((x, k) => `${Math.round(x)} of ${machine.axes[k].maxRate}`).join(', ')} steps/s` : ''}${gait(file)}`);
  } else {
    if (!opt('port')) { console.error('--port <device>, or --dry-run'); process.exit(2); }
    // a gait has no home: the streamer counts from where the motors stand when it starts, so the leg must be in its pose
    if (file.kind === 'gait') console.log(`a gait${gait(file)}: the streamer counts from where the motors stand now, so the leg must be in ${file.pose ? `its pose "${file.pose}"` : "the cycle's first frame"}`);
    // Ctrl-C ends the job as an error does: ! and d written to the board before the sender exits
    const ctrlC = new AbortController();
    process.on('SIGINT', () => ctrlC.abort());
    send(opt('port'), lines, console.log, st.axes, ctrlC.signal).then(() => { console.log('done'); process.exit(0); }).catch((e) => { console.error(e.message); process.exit(1); });
  }
}
