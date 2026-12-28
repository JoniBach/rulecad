// The arm's and leg's sender (send.mjs) against a board that is not there: a fake serial port, a stream the sender reads
// and one it writes, with a fake streamer at the far end. A board that falls silent, one that restarts mid-job, an error
// answer and Ctrl-C each end the job within seconds, naming the line, with ! (stop) and d (drivers off) written last; the
// greeting is needed before anything is sent; a home carries the most steps it may take before its switch closes.
// The streamer itself runs on a simulated board in CI's firmware job (scripts/firmware.mjs --simulate).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ARM = fileURLToPath(new URL('../machines/arm/projects/arm/', import.meta.url));
const send = await import(pathToFileURL(`${ARM}send.mjs`).href);
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/** A fake board on a fake serial pair: rd is what the sender reads (the board's answers), wr what it writes (lines to the
 * board). answer(line, board) gives the board's reply to each whole line, or null to say nothing.
 * @param {(line: string, b: object) => string | null} answer @param {{ greet?: string | null }} [o] */
function board(answer, { greet = 'streamer ready, 3 axes' } = {}) {
  const rd = new PassThrough({ encoding: 'utf8' }),
    wr = new PassThrough({ encoding: 'utf8' });
  const b = { rd, wr, got: [], say: (l) => rd.write(`${l}\r\n`) };
  let text = '';
  wr.on('data', (d) => {
    text += d;
    let i;
    while ((i = text.indexOf('\n')) >= 0) {
      const l = text.slice(0, i);
      text = text.slice(i + 1);
      b.got.push(l);
      const a = answer(l, b);
      if (a != null) setImmediate(() => b.say(a));
    }
  });
  if (greet) setImmediate(() => b.say(greet));
  return b;
}
/** A board that answers every line as the streamer does when all is well: "ok", and "?" with nothing queued. */
const willing = (l) => (l === '?' ? 'q 0 0 0 0' : 'ok');
// a block of 100 steps at 1000 steps/s, 0.1 s on the motors
const BLOCK = 'm 100 0 0 1000 1000 1000 10000 0 0';

test('the sender streams a job to a board that answers: the greeting first, each line answered, ? until still, then d', async () => {
  const b = board(willing),
    said = [];
  await send.talk(b.rd, b.wr, ['e', BLOCK, BLOCK, 'd'], { say: (l) => said.push(l) });
  assert.deepEqual(said, ['streamer ready, 3 axes', '0 of 4'], 'the greeting, then every hundredth line');
  assert.deepEqual(b.got, ['e', BLOCK, BLOCK, '?', '?', 'd'], 'two reports alike before d, and no ! or second d');
});

test('the greeting is needed before the first line, and must name the axes the lines are written for', async () => {
  const quiet = board(() => null, { greet: null });
  await assert.rejects(
    send.talk(quiet.rd, quiet.wr, ['e', 'd'], { wait: 200 }),
    /the board did not say "streamer ready" within 0\.2 s of the port opening, nor answer "\?": flash the streamer \(firmware\/\), and check that this is its port/,
  );
  assert.deepEqual(quiet.got, ['?'], 'no line of the job is sent to a board that has not said it is ready');
  const mega = board(willing, { greet: 'streamer ready, 8 axes' });
  await assert.rejects(
    send.talk(mega.rd, mega.wr, ['e', 'd'], { wait: 200 }),
    /the board's streamer has 8 axes, and the lines are written for 3: flash the streamer built for this machine's controller/,
  );
  assert.deepEqual(mega.got, []);
});

test('a board that did not restart as the port opened (a second job: the port is set -hupcl) is asked "?" instead', async () => {
  // it says nothing, but answers "?" as the streamer does: three positions, so three axes
  const b = board(willing, { greet: null });
  await send.talk(b.rd, b.wr, ['e', BLOCK, 'd'], { wait: 200 });
  assert.deepEqual(b.got, ['?', 'e', BLOCK, '?', '?', 'd']);
  // a report of eight positions is a Mega's streamer, and the lines are written for the Uno's three
  const mega = board((l) => (l === '?' ? 'q 0 0 0 0 0 0 0 0 0' : 'ok'), { greet: null });
  await assert.rejects(
    send.talk(mega.rd, mega.wr, ['e', 'd'], { wait: 200 }),
    /the board's streamer has 8 axes, and the lines are written for 3/,
  );
  assert.deepEqual(mega.got, ['?']);
});

test('a silent board ends the job within seconds, naming the line and "no reply from the board", with ! and d sent', async () => {
  // it answers the drivers and the first block, then nothing: a pulled cable, a lost newline, a hung board
  const b = board((l, x) => (x.got.length <= 2 ? 'ok' : null)),
    lines = ['e', BLOCK, BLOCK, BLOCK, 'd'],
    limit = send.replyTimeouts(lines)[2];
  // the third line's wait: the block that may be ahead of it and its own, 0.2 s on the motors, a quarter more, and 2 s
  assert.ok(Math.abs(limit - (send.REPLY_MARGIN + 1.25 * 0.2)) < 1e-9, `${limit} s`);
  const t0 = Date.now();
  await assert.rejects(
    send.talk(b.rd, b.wr, lines),
    /^Error: line 3 \("m 100 0 0 1000 1000 1000 10000 0 0"\): no reply from the board in 2\.3 s: its position is lost, home again\. The board was sent ! \(stop\) and d \(drivers off\)$/,
  );
  const took = (Date.now() - t0) / 1000;
  assert.ok(took >= limit - 0.05 && took < limit + 1.5, `ended after ${took} s`);
  assert.deepEqual(b.got.slice(-2), ['!', 'd'], 'stop, then drivers off, last');
});

test('a board that restarts mid-job (its greeting again) ends the job: its position is lost, home again', async () => {
  // the board resets as the fourth line arrives: it says it is ready again and answers nothing more
  const b = board((l, x) => (x.got.length === 4 ? 'streamer ready, 3 axes' : x.got.length < 4 ? 'ok' : null)),
    said = [];
  const t0 = Date.now();
  await assert.rejects(
    send.talk(b.rd, b.wr, ['e', BLOCK, BLOCK, BLOCK, BLOCK, 'd'], { say: (l) => said.push(l) }),
    /^Error: the board restarted at line 4: its position is lost, home again\. The board was sent ! \(stop\) and d \(drivers off\)$/,
  );
  assert.ok(Date.now() - t0 < 1500, 'at once, not after the wait for an answer');
  assert.deepEqual(said, ['streamer ready, 3 axes', '0 of 6', 'streamer ready, 3 axes']);
  assert.deepEqual(b.got, ['e', BLOCK, BLOCK, BLOCK, '!', 'd']);
});

test('an error answer stops the board and turns its drivers off before the sender exits', async () => {
  const b = board((l) => (l.startsWith('h ') ? 'error: endstop not found after 44773 steps' : willing(l)));
  await assert.rejects(
    send.talk(b.rd, b.wr, ['e', 'h 0 -1 1000 507 44773', BLOCK, 'd']),
    /^Error: line 2 \("h 0 -1 1000 507 44773"\): error: endstop not found after 44773 steps\. The board was sent ! \(stop\) and d \(drivers off\)$/,
  );
  assert.deepEqual(b.got, ['e', 'h 0 -1 1000 507 44773', '!', 'd']);
});

test('Ctrl-C mid-job sends ! and d, waits for them to be written, and names the line', async () => {
  // the board takes the first blocks, then holds the next one back (its queue full) until it hears !
  const b = board((l, x) => {
    if (l === '!') return 'error: stopped';
    if (l === 'd') return 'ok';
    return x.got.length <= 3 ? 'ok' : null;
  });
  const ctrlC = new AbortController(),
    lines = ['e', ...new Array(8).fill(BLOCK), 'd'];
  setTimeout(() => ctrlC.abort(), 150);
  const t0 = Date.now();
  await assert.rejects(
    send.talk(b.rd, b.wr, lines, { signal: ctrlC.signal }),
    /^Error: stopped at line 4 \(Ctrl-C\)\. The board was sent ! \(stop\) and d \(drivers off\)$/,
  );
  assert.ok(Date.now() - t0 < 1000, 'at once');
  assert.deepEqual(b.got, ['e', BLOCK, BLOCK, BLOCK, '!', 'd']);
  // the command hands Ctrl-C to talk, and exits only once talk has written the stop
  const src = read(`${ARM}send.mjs`);
  assert.match(src, /process\.on\('SIGINT', \(\) => ctrlC\.abort\(\)\);/);
  assert.match(src, /send\(opt\('port'\), lines, console\.log, st\.axes, ctrlC\.signal\)/);
  assert.match(
    src,
    /await talk\(fs\.createReadStream\(port\), fs\.createWriteStream\(port\), lines, \{ say, axes, signal \}\)/,
  );
});

test('the board asked where it is before d: a board that stops answering "?" ends the job too', async () => {
  const b = board((l) => (l === '?' ? null : 'ok'));
  await assert.rejects(
    send.talk(b.rd, b.wr, ['e', BLOCK, 'd']),
    /^Error: line 3 \("\?"\): no reply from the board in 2\.0 s/,
  );
  assert.deepEqual(b.got, ['e', BLOCK, '?', '!', 'd']);
});

test("a home carries the most steps to its switch, the joint's travel and 10%, and the dry run checks it", () => {
  // the arm's out joint as cad machine describes it: -116 to 125 degrees, 168.888889 steps a degree; 241 x 168.888889 x
  // 1.1 = 44772.4, so 44773 steps (265 degrees), where the streamer's 60 s at 1000 steps/s were 60000 (355 degrees)
  const out = {
      name: 'out',
      stepsPerUnit: 168.888889,
      limits: [-116, 125],
      maxRate: 8000,
      homing: { direction: -1, rate: 1000, back: 507 },
    },
    elbow = { ...out, name: 'elbow', limits: [0, 160], homing: { direction: 1, rate: 1000, back: 507 } };
  assert.equal(send.HOME_MARGIN, 1.1);
  assert.equal(send.homeMost(out), 44773);
  assert.deepEqual(send.homeLines({ axes: [out, elbow] }), ['h 0 -1 1000 507 44773', 'h 1 1 1000 507 29725']);
  // no travel in the description: the line as before, with the streamer's 60 s alone
  assert.equal(send.homeMost({ homing: out.homing }), null);
  assert.deepEqual(send.homeLines({ axes: [{ homing: out.homing }] }), ['h 0 -1 1000 507']);
  // the dry run takes a home with or without its most steps, and refuses one that is no number of steps
  assert.equal(send.dryRun(['h 0 -1 1000 507 44773', 'h 1 1 1000 507']).h, 2);
  for (const bad of ['h 0 -1 1000 507 0', 'h 0 -1 1000 507 -5', 'h 0 -1 1000 507 44773 1', 'h 0 -1 1000'])
    assert.throws(
      () => send.dryRun([bad]),
      /a home is an axis 0, 1 or 2, a direction, a rate over 0, the steps back, and the most steps to its switch/,
      bad,
    );
  // the home's wait is its most steps and its steps back at its rate: 44.773 + 0.507 s, a quarter more, and 2 s
  assert.ok(Math.abs(send.replyTimeouts(['h 0 -1 1000 507 44773'])[0] - (2 + 1.25 * 45.28)) < 1e-9);
  // a line with no most steps (a streamer flashed before) waits the streamer's 60 s
  assert.ok(Math.abs(send.lineTime('h 0 -1 1000 507') - 60.507) < 1e-9);
  // the streamer reads the fifth number and names the steps when the switch has not closed
  const ino = read(`${ARM}firmware/arm/arm.ino`);
  assert.match(ino, /long axis = a\(0\), dir = a\(1\), hz = a\(2\), back = a\(3\), most = a\(4\);/);
  assert.match(ino, /if \(most > 0 && taken >= most\) return PAST_MOST;/);
  assert.match(
    ino,
    /Serial\.print\(F\("error: endstop not found after "\)\); Serial\.print\(most\); Serial\.println\(F\(" steps"\)\);/,
  );
  // and h waits for a pen move's dwell or a wait to finish, as d does
  assert.match(ino, /if \(c == 'h'\) \{\n    if \(running \|\| waiting \|\| count\(\)\) return false;/);
});

test("each line's wait: what can be ahead of it on the board, its own run, a quarter more, and 2 s", () => {
  // a cruise: 1000 steps at 1000 steps/s, 1 s
  assert.equal(send.blockTime('m 1000 0 0 1000 1000 1000 10000 0 0'), 1);
  // from rest (the streamer's 80 steps/s at least) up to 1000 steps/s over 100 steps at 10000 steps/s²: 0.092 s to reach
  // the peak after 49.68 steps, 0.0503 s for the other 50.32; 0.8 s at the peak; down the same way to 80 steps/s, where
  // the last 50.32 steps crawl, 0.629 s
  const t = send.blockTime('m 1000 0 0 0 1000 0 10000 100 100');
  assert.ok(Math.abs(t - 1.66332) < 1e-4, `${t} s`);
  // the eight numbers of a Mega's block read as such
  assert.equal(send.blockTime('m 1000 0 0 0 0 0 0 500 1000 1000 1000 10000 0 0'), 1);
  assert.equal(send.lineTime('p 30 250'), 0.25);
  assert.equal(send.lineTime('w 1500'), 1.5);
  for (const l of ['e', 'd', '?', '!']) assert.equal(send.lineTime(l), 0, l);
  // d waits for everything still on the board: the 12 lines before it at most (the streamer's queue)
  const lines = ['e', ...new Array(20).fill('m 1000 0 0 1000 1000 1000 10000 0 0'), 'd'],
    limits = send.replyTimeouts(lines);
  assert.equal(send.QUEUE, 12);
  assert.equal(limits[0], 2);
  assert.equal(limits[1], 2 + 1.25);
  assert.equal(limits.at(-1), 2 + 1.25 * 12);
  // a home is answered once it and everything before it have run, so a block after it does not wait for it
  const homed = send.replyTimeouts(['e', 'h 0 -1 1000 507 44773', 'm 1000 0 0 1000 1000 1000 10000 0 0']);
  assert.ok(Math.abs(homed[1] - (2 + 1.25 * 45.28)) < 1e-9);
  assert.equal(homed[2], 2 + 1.25);
});

test('a dry run read slowly through a pipe still ends with its summary line', { timeout: 60_000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sender-'));
  try {
    // more than a pipe holds (about 1 MB said), so that its last lines are still waiting when the sender is done
    const n = 40_000,
      file = path.join(dir, 'long.steps.json');
    fs.writeFileSync(
      file,
      JSON.stringify({
        format: 'rulecad.steps/1',
        axes: [{ name: 'out' }],
        blocks: Array.from({ length: n }, () => ({ type: 'dwell', time: 1000 })),
      }),
    );
    const sender = spawn(process.execPath, [`${ARM}send.mjs`, file, '--dry-run'], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const ended = new Promise((done) => sender.on('close', done));
    await new Promise((go) => setTimeout(go, 500)); // (nobody reads yet)
    let out = '';
    sender.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    assert.equal(await ended, 0);
    const lines = out.trimEnd().split('\n');
    assert.match(lines.at(-1), /^dry run: 40002 lines, 0 blocks/);
    assert.equal(lines.length, n + 3, 'e, the waits, d, and the summary');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
