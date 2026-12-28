// How long cad waits for Chrome to make a picture (lib/preview.mjs): a minute for a user, and longer in cad's own
// tests, where a slow Windows runner once took Chrome past the minute and failed a test of cad optimise that had
// nothing wrong with it (issue #878). A stand-in for Chrome that takes a second and a half shows both sides of the wait.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { remove, PROCESS_LIMIT } from './helpers.mjs';

const GIVEN = process.env.RULECAD_TEST_CHROME_SECONDS;

test("cad's tests give Chrome longer than a user's minute, and less than the whole command may take", () => {
  assert.ok(Number(GIVEN) > 60, `RULECAD_TEST_CHROME_SECONDS is ${GIVEN}`);
  assert.ok(
    Number(GIVEN) * 1000 < PROCESS_LIMIT,
    'or a Chrome that hangs would be told of only as a command that ran on',
  );
});

test(
  'the wait for Chrome is the one the tests give: a picture that takes longer is refused, one that does not is made',
  // (preview.mjs starts Chrome as a program, without a shell)
  { skip: process.platform === 'win32' ? 'a script cannot stand in for chrome.exe on Windows' : false },
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-chrome-wait-')),
      chrome = path.join(dir, 'chrome'),
      out = path.join(dir, 'page.png');
    try {
      fs.writeFileSync(
        chrome,
        `#!${process.execPath}
const shot = process.argv.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length);
setTimeout(() => require('node:fs').writeFileSync(shot, 'a picture'), 1500);
`,
        { mode: 0o755 },
      );
      process.env.CAD_CHROME = chrome; // (read once, as preview.mjs loads)
      const { picture } = await import('../lib/preview.mjs');
      process.env.RULECAD_TEST_CHROME_SECONDS = '0.2';
      await assert.rejects(picture('<!doctype html>', out), /Chrome took too long to render the preview/);
      assert.ok(!fs.existsSync(out), 'no picture is left from the refused one');
      process.env.RULECAD_TEST_CHROME_SECONDS = GIVEN;
      await picture('<!doctype html>', out);
      assert.equal(fs.readFileSync(out, 'utf8'), 'a picture');
    } finally {
      process.env.RULECAD_TEST_CHROME_SECONDS = GIVEN;
      remove(dir);
    }
  },
);
