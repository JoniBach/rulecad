// The progress line: what a long command is doing, on one line of stderr, written over as it goes (issue #517).
// With --progress it is always shown, as it always was. A check shows it without being asked once it has run for two
// seconds, when stderr is a terminal: a maker's first check of a machine builds every part and takes minutes, and
// minutes of silence look like a hang. Output to a file or a pipe, and --json, are left as they were: no line.
// The line is cleared before anything else is printed, so the findings start on a clean line.

/** How long a check runs before its progress line shows without --progress, in milliseconds. */
export const AUTO_AFTER = 2000;
// (no more than one line every tenth of a second: a check of a thousand pairs writes a few dozen, not a thousand)
const EVERY = 100;

/**
 * Whether the progress line shows.
 * @param {{ flag?: boolean, json?: boolean, auto?: boolean, tty?: boolean, elapsed?: number }} how `flag`: --progress
 *   was given; `json`: --json was; `auto`: the command shows it unasked (cad check); `tty`: stderr is a terminal;
 *   `elapsed`: how long the command has run, in milliseconds
 * @returns {boolean}
 */
export function progressShown({ flag = false, json = false, auto = false, tty = false, elapsed = 0 }) {
  if (flag) return true;
  return !json && auto && tty && elapsed >= AUTO_AFTER;
}

/**
 * The words of one progress event.
 * @param {{ stage: string, item?: string, done?: number, of?: number, joint?: string, step?: number,
 *   steps?: number, what?: string, text?: string, pose?: string }} e an event: `build` (an assembly's item built,
 *   `done` so far), `sweep` (a joint moved, `step` of `steps`), `overlaps` (part `done` of `of` checked against the
 *   rest), `fits` (fit `done` of `of`), `check` (a group of checks begun: `what`), `gait` (`done` poses of the gait
 *   checked for clashes) or `step` (`text` as it is); `pose`: the pose the checks are in, where there are several
 * @returns {string}
 */
export function progressText(e) {
  const words =
    e.stage === 'sweep'
      ? `sweeping ${e.joint} ${e.step}/${e.steps}`
      : e.stage === 'build'
        ? `building ${e.item} (${e.done})`
        : e.stage === 'overlaps'
          ? `checking overlaps: part ${e.done} of ${e.of}`
          : e.stage === 'fits'
            ? `checking fits: ${e.done} of ${e.of}`
            : e.stage === 'gait'
              ? `checking the gait for clashes: pose ${e.done}`
              : e.stage === 'check'
                ? `checking ${e.what}`
                : String(e.text ?? e.stage);
  return e.pose ? `${e.pose}: ${words}` : words;
}

/**
 * A progress line on a stream: `show(e)` writes the event over the line when it shows (progressShown), and
 * `end()` clears the line, if one was written, before other output.
 * @param {{ flag?: boolean, json?: boolean, auto?: boolean, stream?: { isTTY?: boolean, write: (s: string) => any },
 *   now?: () => number }} how as progressShown takes, with the stream (stderr unless given) and the clock
 * @returns {{ show: (e: any) => void, end: () => void }}
 */
export function progressLine({ flag = false, json = false, auto = false, stream = process.stderr, now = Date.now }) {
  const started = now();
  let shown = false,
    last = -Infinity,
    lastStage = '',
    waiting = null,
    timer = null;
  const write = (e) => {
    stream.write(`\r\x1b[K${progressText(e)}`);
    shown = true;
    last = now();
    lastStage = e.stage;
  };
  const show = (e) => {
    const on = progressShown({ flag, json, auto, tty: !!stream.isTTY, elapsed: now() - started });
    if (!on) {
      // (not yet two seconds in: the latest event waits, and shows at two seconds if the command is still busy then
      // and not holding the event loop; a check that holds it shows the next event after two seconds instead)
      if (!json && auto && stream.isTTY && !flag) {
        waiting = e;
        timer ??= setTimeout(
          () => {
            if (waiting) write(waiting);
            waiting = null;
          },
          Math.max(0, AUTO_AFTER - (now() - started)),
        );
        timer.unref?.();
      }
      return;
    }
    waiting = null;
    if (e.stage === lastStage && now() - last < EVERY) return;
    write(e);
  };
  const end = () => {
    waiting = null;
    if (timer) clearTimeout(timer);
    timer = null;
    if (shown) stream.write('\r\x1b[K');
    shown = false;
  };
  return { show, end };
}
