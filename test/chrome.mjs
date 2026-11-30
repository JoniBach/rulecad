// Headless Chrome for the browser tests, started the same way for each: its own profile, software GL where asked
// (a CI machine has no GPU, and Chrome no longer falls back to software unasked), and a wait for it that allows a
// cold machine's first start. What Chrome says is kept, so a test that fails can show it.
//   const chrome = await startChrome({ profile, size: '1200,800' }); ... finally { await chrome.stop(); }
import fs from 'node:fs';
import { spawn } from 'node:child_process';

export const CHROME =
  process.env.CAD_CHROME ||
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
    '/opt/pw-browsers/chromium',
  ].find((f) => fs.existsSync(f));

// A first start on a fresh CI machine reads Chrome from a cold disk: up to half a minute there, against a second or two
// once warm. Two minutes is ample, and a Chrome that dies first says so at once.
const START = 120000;

export async function startChrome({ profile, size = '1200,800', softwareGL = true }) {
  const t0 = Date.now();
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      `--window-size=${size}`,
      ...(softwareGL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
      ...(process.env.CI ? ['--no-sandbox'] : []),
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let said = '';
  chrome.stderr.on('data', (d) => {
    said += d;
    if (said.length > 100000) said = said.slice(-50000);
  });
  const exited = () => chrome.exitCode !== null || chrome.signalCode !== null;
  const gone = (ms) =>
    exited()
      ? Promise.resolve(true)
      : Promise.race([
          new Promise((r) => chrome.once('exit', () => r(true))),
          new Promise((r) => setTimeout(() => r(false), ms).unref()),
        ]);
  // Stopped for sure: it can ignore a polite stop, and while its output pipe is open Node can't finish
  const stop = async () => {
    chrome.kill();
    if (!(await gone(3000))) {
      chrome.kill('SIGKILL');
      await gone(3000);
    }
    chrome.stderr.destroy();
  };
  const tail = (n = 1500) => said.slice(-n).trim();
  try {
    const wsUrl = await new Promise((res, rej) => {
      const look = () => {
        const m = said.match(/ws:\/\/\S+/);
        if (m) res(m[0]);
      };
      chrome.stderr.on('data', look);
      chrome.once('error', rej);
      chrome.once('exit', (code, signal) =>
        rej(new Error(`Chrome stopped before it started (${signal || `exit ${code}`}). It said:\n${tail()}`)),
      );
      setTimeout(
        () => rej(new Error(`Chrome did not start within ${START / 1000} s. It said:\n${tail()}`)),
        START,
      ).unref();
    });
    return { chrome, wsUrl, startedIn: Date.now() - t0, said: tail, stop };
  } catch (e) {
    await stop();
    throw e;
  }
}

// A DevTools session on a new blank tab of a started Chrome, as every browser test opens its page:
//   const { send, sessionId, run, value, errors } = await devtools(chrome.wsUrl, { domains: ['Runtime', 'Page'] });
// send(method, params, sessionId, ms) asks Chrome and fails after ms (timeout) if it never answers; its late answer is
// dropped. run(expression) is the page's answer, undefined if the page threw or is mid-reload; value(expression) the
// same, but throws what the page threw. errors collects what the page throws, and, with the Log domain, what it logs as
// an error (but what ignore matches); pass errors to collect into a list of the test's own. onEvent sees every message.
export async function devtools(
  wsUrl,
  { domains = ['Runtime'], timeout = 30000, errors = [], ignore = null, onEvent = null } = {},
) {
  const ws = new WebSocket(wsUrl);
  await new Promise((r, no) => {
    ws.addEventListener('open', r, { once: true });
    ws.addEventListener('error', () => no(new Error("couldn't reach Chrome's DevTools")), { once: true });
  });
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) {
      waiting.get(m.id)(m);
      waiting.delete(m.id);
    }
    if (m.method === 'Runtime.exceptionThrown')
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !ignore?.test(m.params.entry.text))
      errors.push(`${m.params.entry.text}${m.params.entry.url ? ` ${m.params.entry.url}` : ''}`);
    onEvent?.(m);
  });
  const send = (method, params = {}, sessionId, ms = timeout) =>
    new Promise((r, no) => {
      const i = ++id;
      waiting.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params, sessionId }));
      setTimeout(() => {
        if (waiting.delete(i)) no(new Error(`Chrome didn't answer ${method} within ${ms / 1000} s`));
      }, ms).unref();
    });
  const {
    result: { targetId },
  } = await send('Target.createTarget', { url: 'about:blank' });
  const {
    result: { sessionId },
  } = await send('Target.attachToTarget', { targetId, flatten: true });
  for (const d of domains) await send(`${d}.enable`, {}, sessionId);
  const evaluate = (expression, ms) =>
    send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId, ms);
  const run = async (expression, ms) => (await evaluate(expression, ms)).result?.result?.value;
  const value = async (expression, ms) => {
    const r = await evaluate(expression, ms);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'page error');
    return r.result.result.value;
  };
  return { send, sessionId, targetId, run, value, errors, close: () => ws.close() };
}
