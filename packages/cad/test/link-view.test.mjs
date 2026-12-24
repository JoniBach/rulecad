// cad link and the model page its links open: a workspace that names a page of its own in cad.config.json gets one
// line saying where its links lead, so a workspace from elsewhere can't send them to another site unseen.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, testDesign } from './helpers.mjs';

test("cad link says when its links open a model page other than the kit's", () => {
  const { ws, cad, done } = workspace();
  try {
    object(
      ws,
      'demo/cube',
      { variables: { s: { value: 10, unit: 'mm', rule: 'Size' } } },
      testDesign('cube-translated'),
    );
    const own = cad.run('link', 'demo/cube', '--md', '--long');
    assert.equal(own.status, 0, own.out);
    assert.doesNotMatch(own.stderr, /model page/, "nothing said for the kit's own page");
    assert.match(own.stdout, /\(https:\/\/jonibach\.github\.io\/rulecad\/#m=/);
    const file = path.join(ws, 'cad.config.json'),
      config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    fs.writeFileSync(file, JSON.stringify({ ...config, viewUrl: 'https://elsewhere.example/view/' }));
    const r = cad.run('link', 'demo/cube', '--md', '--long');
    assert.equal(r.status, 0, r.out);
    // golden message: link
    assert.match(
      r.stderr,
      /note: these links open https:\/\/elsewhere\.example\/view\/, the model page "viewUrl" in cad\.config\.json names, not the kit's own \(https:\/\/jonibach\.github\.io\/rulecad\/\)/,
    );
    assert.equal(r.stdout.trim().split('\n').length, 1, '--md still prints one line');
    assert.match(r.stdout, /\(https:\/\/elsewhere\.example\/view\/#m=/);
  } finally {
    done();
  }
});
