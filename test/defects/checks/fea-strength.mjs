// fea-strength. Input: { files, ref }: a small workspace, each file's path in it and its text (or JSON), and the
// object to check, "<project>/<object>", whose `analysis` names a problem. The workspace is written to a folder of its
// own, given the repository's packages, and `cad check <ref> --json` is run in it. Findings: the check's own fea.*
// findings (fea.strength, fea.deflection, ...), each with its level and text; a run that prints no findings gives
// fea-strength.run at fail with what it said. Slow: each case runs cad itself, so its cases are in
// test/defects-slow.test.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** This check's cases run cad itself: test/defects-slow.test.mjs runs them, not test/defects.test.mjs */
export const slow = true;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'),
  BIN = path.join(ROOT, 'packages/cad/bin/cad.mjs');

/** @param {{ files: Record<string, any>, ref: string }} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ files, ref }) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-defect-'));
  try {
    fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module' }));
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(ws, 'node_modules'), 'junction');
    for (const [f, x] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(ws, f)), { recursive: true });
      fs.writeFileSync(path.join(ws, f), typeof x === 'string' ? x : JSON.stringify(x));
    }
    const r = spawnSync(process.execPath, [BIN, 'check', ref, '--json'], {
      cwd: ws,
      encoding: 'utf8',
      maxBuffer: 1 << 26,
      env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
    });
    let j = null;
    try {
      j = JSON.parse(r.stdout);
    } catch {
      j = null; // (said below as fea-strength.run)
    }
    if (!Array.isArray(j?.findings))
      return [{ level: 'fail', code: 'fea-strength.run', text: `${r.stdout}${r.stderr}`.slice(0, 2000) }];
    return j.findings.map((x) => ({ level: x.level, code: x.code, text: x.text }));
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
};
