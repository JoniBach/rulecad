// The checks a seeded defect can be run through. Each takes a case's input and gives findings in one shape,
// { level, code, text }, the shape @rulecad/printcheck already gives, so that every case's .expect.json reads the same
// way. Where a library gives an answer rather than findings (fit gives a gap, versions a release kind), the finding
// codes below are this folder's own, and are listed in README.md.
import { check as printcheck } from '@rulecad/printcheck';
import { closestAt } from '@rulecad/fit';
import { compare } from '@rulecad/versions';
import { resolve, lint } from '@rulecad/variables';
import { keys } from '@rulecad/keyboard-layout';
import { screwLoad } from '@rulecad/fixings';
import { beamModel } from '@rulecad/frames';
import { gearModel, internalModel, rackModel, mesh, contact } from '@rulecad/gears';
import { encode, decode } from '@rulecad/model-link';
import { sizing } from '@rulecad/fea/frame';

/** @typedef {{ level: string, code: string, text?: string }} Finding */

/** @type {Record<string, (input: any) => Finding[] | Promise<Finding[]>>} */
export const checks = {
  // { triangles, printer, options }: printcheck's own findings, as they are
  printcheck: ({ triangles, printer, options }) => printcheck(triangles, printer, options),

  // { a, b, reach }: fit.overlap (fail) where the two solids run into each other, fit.clear (pass) otherwise
  fit: ({ a, b, reach = 2 }) => {
    const r = closestAt(a, b, reach);
    return [
      r.overlap
        ? { level: 'fail', code: 'fit.overlap', text: `the solids run into each other at ${JSON.stringify(r.at)}` }
        : { level: 'pass', code: 'fit.clear', text: `gap ${r.gap} mm` },
    ];
  },

  // { before, after }, each { object, sets?, js? }: versions.release at the level of the release it needs (major,
  // minor or patch; none for no change), with its reasons as the text
  versions: ({ before, after }) => {
    const snap = (s) => ({
      object: s.object,
      entries: resolve(s.object, { sets: s.sets || {} }).entries,
      js: s.js ?? '',
    });
    const { kind, reasons } = compare(snap(before), snap(after));
    return [
      { level: kind ?? 'none', code: 'versions.release', text: reasons.map((r) => `${r.kind}: ${r.text}`).join('; ') },
    ];
  },

  // { object, sets, set }: the error's own code (fail) if resolve() refuses, var.resolved (pass) if it gives values
  variables: ({ object, sets = {}, set = {} }) => {
    try {
      const { values } = resolve(object, { sets, set });
      return [{ level: 'pass', code: 'var.resolved', text: JSON.stringify(values) }];
    } catch (e) {
      return [{ level: 'fail', code: e.code || 'var.error', text: e.message }];
    }
  },

  // { source }: lint.number (fail) for each number the design should have named, lint.clean (pass) if none
  lint: ({ source }) => {
    const found = lint(source);
    return found.length
      ? found.map((n) => ({ level: 'fail', code: 'lint.number', text: `line ${n.line}: ${n.text}` }))
      : [{ level: 'pass', code: 'lint.clean', text: 'every measurement is a variable' }];
  },

  // { layout }: layout.refused (fail) if keys() refuses the layout, layout.keys (pass) with the keys it placed
  'keyboard-layout': ({ layout }) => {
    try {
      const k = keys(layout);
      return [{ level: 'pass', code: 'layout.keys', text: k.map((x) => `${x.label} at ${x.x}`).join(', ') }];
    } catch (e) {
      return [{ level: 'fail', code: 'layout.refused', text: e.message }];
    }
  },

  // { fixing, options }: screwLoad's own findings for one screw under its share (screwLoad.margin, screwLoad.slip)
  screwload: ({ fixing, options }) => screwLoad(fixing, options).findings,

  // { a, b, centre?, measure? }: a gear pair's parameters (b.kind 'internal' for a ring, 'rack' for a rack), as mesh()
  // reckons it, or as contact() measures it from the drawn teeth when measure is true: their own findings
  gears: ({ a, b, centre, measure }) => {
    const o = centre === undefined ? {} : { centre };
    if (measure) return contact(a, b, o).findings;
    const { kind, ...p } = b,
      B = kind === 'internal' ? internalModel(p) : kind === 'rack' ? rackModel(p) : gearModel(p);
    return mesh(gearModel(a), B, o).findings;
  },

  // a lamina's spec (an .mjs case, since it holds JSCAD shapes): lamina()'s own findings, lamina.frame and the rest
  // (loaded when asked for, so the quick checks' cases don't wait on the flexures and their physics loading)
  lamina: async (spec) => (await (await import('@rulecad/flexures')).lamina(spec)).findings,

  // { model }: a model as a link, encoded then opened as the page opens it: link.refused (fail) with decode()'s message,
  // or link.opened (pass) with the model's title
  'model-link': async ({ model }) => {
    try {
      const m = await decode(await encode(model));
      return [{ level: 'pass', code: 'link.opened', text: m.title ?? '' }];
    } catch (e) {
      return [{ level: 'fail', code: 'link.refused', text: e.message }];
    }
  },

  // { profile, length, ops }: the beam's own beam.op findings (warn or fail), as beamModel gives them; beam.ops.clean
  // (pass) if it has none
  'beam-ops': ({ profile, length, ops }) => {
    const found = beamModel(profile, { length, ops }).findings.filter(
      (f) => f.code === 'beam.op' && f.level !== 'info',
    );
    return found.length
      ? found
      : [{ level: 'pass', code: 'beam.ops.clean', text: 'no operation runs off the beam or into another' }];
  },

  // { board }: a board as @rulecad/pcb's render() takes it, drawn and checked against JLCPCB's rules. The board check
  // gives no codes of its own, so each of its findings is pcb.check at its own level, told apart by its text. (Loaded
  // here, not at the top: the board engine is big, and only these cases need it)
  pcb: async ({ board }) => {
    const { render, checks: boardChecks } = await import('@rulecad/pcb');
    const rules = (await import('@rulecad/rules/jlcpcb.json', { with: { type: 'json' } })).default.rules;
    const jlcpcb = Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, r.value]));
    return (await boardChecks(await render(board), { jlcpcb })).map((f) => ({
      level: f.level,
      code: 'pcb.check',
      text: f.text,
    }));
  },

  // { model, options } for sizing() of @rulecad/fea/frame: its refusal's own code (fail) if it refuses, else
  // sizing.met (pass) or sizing.not-met (fail), with each group's choice as the text
  'frame-sizing': ({ model, options }) => {
    try {
      const r = sizing(model, options),
        text = r.groups.map((g) => `${g.name}: ${g.choice}`).join(', ');
      return [r.ok ? { level: 'pass', code: 'sizing.met', text } : { level: 'fail', code: 'sizing.not-met', text }];
    } catch (e) {
      return [{ level: 'fail', code: e.code || 'sizing.error', text: e.message }];
    }
  },
};
