// The launcher's shaped springs keep within their strain limit, or the project says plainly that they don't (issue
// #436). Each spring of the in-line action is a curve the beam solver shaped (shape-inline.mjs, shape-hinge.mjs,
// shape-slide.mjs) and wrote, frozen as coordinates, to a generated file in objects/. The file's header says what the
// shaping found, and the file keeps the job it was shaped for (with the material's strain limit and the share of it
// the shape is meant to keep to, its margin) and the peak strain it reached. A spring over its limit was shipped
// silently once: the hinge and the slide's spring both said "its peak strain 1.13% is over 1.00%" while the project
// called the launcher done and left the in-line action out of `cad status`. So: every generated spring is within its
// limit, or the project's description and README both say the design is in progress and give that spring's strain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const home = path.join(root, 'examples', 'bench', 'projects', 'launcher');
const objects = path.join(home, 'objects');

// Every file in objects/ that a shaping script wrote: its first line says so
const generated = fs
  .readdirSync(objects)
  .filter((f) => f.endsWith('.mjs'))
  .filter((f) => /^\/\/ generated: /.test(fs.readFileSync(path.join(objects, f), 'utf8')))
  .sort();

// A spring's figures: its peak strain and the most it is meant to reach (the material's limit times the margin it was
// shaped to, 0.8 unless the job says), as fractions, with the header's words
async function springOf(file) {
  const text = fs.readFileSync(path.join(objects, file), 'utf8');
  const { shaped } = await import(pathToFileURL(path.join(objects, file)).href);
  const job = JSON.parse(shaped.job);
  return {
    file,
    header: text.split('\n').slice(0, 2).join('\n'),
    strain: shaped.strain,
    most: job.limit * (job.margin ?? 0.8),
  };
}
const percent = (x) => `${(x * 100).toFixed(2)}%`;

test('the launcher has shaped springs to check', () => {
  assert.ok(
    generated.length >= 3,
    `expected the in-line action's three shaped springs in objects/, found ${generated}`,
  );
});

test("each shaped spring's header says over its limit exactly when its strain is", async () => {
  for (const file of generated) {
    const s = await springOf(file);
    assert.ok(Number.isFinite(s.strain) && Number.isFinite(s.most), `${file} keeps its strain and its job's limit`);
    const says = /its peak strain [\d.]+% is over [\d.]+%/.test(s.header);
    assert.equal(says, s.strain > s.most, `${file}: header ${JSON.stringify(s.header)}`);
  }
});

test('every shaped spring is within its strain limit, or the launcher is marked in progress with its strain', async () => {
  const project = JSON.parse(fs.readFileSync(path.join(home, 'project.json'), 'utf8'));
  const readme = fs.readFileSync(path.join(home, 'README.md'), 'utf8');
  const inProgress = /^In progress\b/.test(project.description ?? '');
  for (const file of generated) {
    const s = await springOf(file);
    if (s.strain <= s.most) continue;
    const said = percent(s.strain);
    assert.ok(
      inProgress,
      `${file} reaches ${said} peak strain, over its ${percent(s.most)}: reshape it within the limit, or start the launcher's project.json description with "In progress" and say so`,
    );
    assert.ok(
      project.description.includes(said),
      `${file} reaches ${said} peak strain: the launcher's project.json description should give that figure`,
    );
    const name = file.replace(/\.mjs$/, '');
    assert.ok(
      readme.includes(name) && readme.includes(said) && /in progress/i.test(readme),
      `${file} reaches ${said} peak strain: the launcher README should say the design is in progress and give ${name}'s ${said}`,
    );
  }
});

test('cad status lists the objects the README is about', () => {
  const project = JSON.parse(fs.readFileSync(path.join(home, 'project.json'), 'utf8'));
  const drawn = fs
    .readdirSync(objects)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -'.json'.length))
    .filter((n) => fs.existsSync(path.join(objects, `${n}.js`)));
  for (const name of drawn) assert.ok(project.objects.includes(name), `project.json lists ${name}`);
});
