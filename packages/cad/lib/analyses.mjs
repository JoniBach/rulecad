// An object's analyses, as cad check gives them (lib/check.mjs): each problem the object's "analysis" names, solved on
// the part (lib/optimise.mjs analysePart) under each of its load cases, with its stiffness, peak stress, safety factors
// and volume as findings, and a report of each written next to the previews (Markdown, and the same as JSON). Moved
// here from the cad command's own file (issue #498), so that a program other than the command gets the same findings.
// It prints nothing: it gives findings, and writes only the reports and pictures it names in them.
import path from 'node:path';
import { fmt, evaluate } from './rules.mjs';
import { wsRoot, paths } from './workspace.mjs';
import { writeOutput } from './own-files.mjs';
import { analysePart, readProblem, picture, settledFinding } from './optimise.mjs';

/**
 * A number to three significant figures, as text.
 * @param {number} n
 */
export const sig = (n) => (Number.isFinite(n) ? String(Number(n.toPrecision(3))) : String(n));
// A case's stiffness, and in words: a twist turns (degrees under N·m, N·m a degree), anything else moves along its load
const stiffOf = (c) => (c.moment ? c.torsion : c.stiffness);
/**
 * How far a load case moves its load, in words: a twist turns (degrees under N·m, N·m a degree), anything else moves
 * along its load (mm, N/mm).
 * @param {{ moment?: number, angle?: number, torsion?: number, deflection?: number, stiffness?: number }} c
 */
export const howFar = (c) =>
  c.moment
    ? `turns ${sig((c.angle * 180) / Math.PI)}° under ${sig(c.moment / 1000)} N·m, ${sig(((c.torsion / 1000) * Math.PI) / 180)} N·m a degree`
    : `moves ${sig(c.deflection)} mm along its load, ${sig(c.stiffness)} N/mm`;
// How an analysed case's strength finding (fea.strength) is judged, from its least safety factor (strength or fatigue
// strength over the peak stress): held to min_safety where the object gives one (pass or fail); a factor under 1 says
// the part breaks, so it warns where nothing fails it: with no min_safety, or one under 1 that lets it pass (issue
// #750). Anything else is information. Gives the level and the words to add to the finding's text.
function strengthJudged(least, minSafety, safety) {
  const held = minSafety != null ? ` (at least ${fmt(minSafety)}×)` : '';
  if (minSafety != null && !(least >= minSafety)) return { level: 'fail', say: held };
  if (!(least < 1)) return { level: minSafety != null ? 'pass' : 'info', say: held };
  const over =
    safety != null && safety < 1
      ? 'its peak stress is over its strength'
      : 'its peak stress is over its fatigue strength, so a load that comes and goes breaks it in time';
  const hold =
    minSafety != null
      ? `give the analysis a min_safety of 1 or more (such as 2): ${fmt(minSafety)} lets a part that breaks pass`
      : 'give the analysis a min_safety (such as 2) to hold it to a safety factor';
  return {
    level: 'warn',
    say: `${held}. Predicted to break: ${over}. Make the part stronger there, or the load smaller, and ${hold}`,
  };
}

// A part's triangles turned (degrees about x, then y, then z, as JSCAD's rotate), then moved
function place(triangles, [rx, ry, rz], move) {
  const [cx, sx, cy, sy, cz, sz] = [rx, ry, rz].flatMap((deg) => [
    Math.cos((deg * Math.PI) / 180),
    Math.sin((deg * Math.PI) / 180),
  ]);
  return triangles.map((t) =>
    t.map((p) => {
      let [x, y, z = 0] = p;
      [y, z] = [y * cx - z * sx, y * sx + z * cx];
      [x, z] = [x * cy + z * sy, -x * sy + z * cy];
      [x, y] = [x * cz - y * sz, x * sz + y * cz];
      return [x + move[0], y + move[1], z + (move[2] || 0)].slice(0, p.length);
    }),
  );
}

// A part's analysis report, in Markdown: what was analysed, how, each load case's numbers and where, and what it
// doesn't cover
function reportText({
  turn,
  object,
  title,
  version,
  a,
  r,
  m,
  strength,
  weaker,
  grid,
  limit,
  minSafety,
  records,
  found,
}) {
  const at = (p) => `(${p.map(fmt).join(', ')})`;
  const pct = (x) => `${x >= 0 ? '+' : ''}${fmt(x * 100)}%`;
  const rows = r.cases.map(
    (c) =>
      `| ${c.name} | ${c.moment ? `${sig(c.moment / 1000)} N·m | ${sig((c.angle * 180) / Math.PI)}° | ${sig(((c.torsion / 1000) * Math.PI) / 180)} N·m/°` : `${fmt(c.force)} | ${sig(c.deflection)} | ${sig(c.stiffness)}`}${c.change ? ` (${pct(c.change.stiffness)})` : ''} | ${sig(c.stress)}${c.change ? ` (${pct(c.change.stress)})` : ''} at ${at(c.stressAt)}${c.beside ? `, beside ${c.beside === 'support' ? 'a support' : 'the load'}${c.away ? `; ${sig(c.away.stress)} away from them, at ${at(c.away.at)}` : ''}` : ''} | ${strength ? `${sig(strength / c.stress)}×` : '–'}${m.fatigue ? ` (fatigue ${sig(m.fatigue / c.stress)}×)` : ''} | ${sig(c.movement)} at ${at(c.movementAt)} |`,
  );
  return [
    `# ${title}: analysed under ${a.problem}`,
    '',
    `${object} ${version || ''}. Analysed on ${grid}, ${m.name} (modulus ${fmt(m.modulus)} MPa${strength ? `, strength ${fmt(strength)} MPa${weaker ? ' across its layers' : ''}` : ''}${m.fatigue ? `, fatigue strength ${fmt(m.fatigue)} MPa` : ''}). Positions are in mm, in the problem's frame${turn ? ' (the part turned back from how it prints)' : ''}.${r.cases[0]?.change ? ` In brackets: the change from ${fmt(r.cases[0].change.cell)} mm cells. Stiffness that changes by 5% or less has settled${minSafety != null ? ', and with a least safety factor asked, the peak stress must too' : ''}; peak stress at a sharp inside corner, or beside a support or load held at a few points, keeps rising as cells shrink, so read it with its change.` : " On the problem's own cells: a quick check. Give the analysis a smaller cell to verify it."}`,
    '',
    '| Load case | Force (N) | Moves its load (mm) | Stiffness (N/mm) | Peak stress (MPa) | Safety factor | Largest movement (mm) |',
    '|---|---|---|---|---|---|---|',
    ...rows,
    '',
    `Volume ${fmt(r.volume)} mm³.${limit != null ? ` Limit on movement: ${fmt(limit)} mm.` : ''}${minSafety != null ? ` Least safety factor: ${fmt(minSafety)}×.` : ''}`,
    '',
    '## Findings',
    '',
    ...found.map((f) => `- ${f.level}: ${f.text}`),
    '',
    '## Verification',
    '',
    ...(records.length
      ? records.map(
          (v) => `- ${v.kind}, ${v.date}${v.by ? `, by ${v.by}` : ''}: ${v.summary}${v.source ? ` (${v.source})` : ''}`,
        )
      : [
          r.critical
            ? '**Unverified.** This part is safety-critical: do not rely on it until a test or an independent analysis is recorded.'
            : 'None recorded.',
        ]),
    '',
    "## What this doesn't cover",
    '',
    '- The analysis is linear and static, on cubes: a design aid, not engineering sign-off. Stress at sharp inside corners, and where supports and loads are applied, depends on the cell size; compare a finer cell before trusting a peak.',
    '- Material values are data-sheet figures. Printed parts vary with the printer, settings and spool, and are weaker across their layers; measure your own.',
    '- Buckling, impact, creep, heat and wear are not checked.',
    '',
  ].join('\n');
}

/**
 * An object's analyses for cad check: each problem's load cases on the part, and its volume against a target. Writes
 * each problem's report (and a flat part's picture) next to the previews, and names them in its findings.
 * @param {any} b the built object (lib/design.mjs build)
 * @param {{ project: string, name: string }} d the object, as lib/design.mjs locate gives it
 * @param {string} [tag] added to the names of the files written (a variant, the values set)
 * @returns {Promise<import('../finding-type.mjs').Finding[]>}
 */
export async function analyses(b, d, tag = '') {
  const lookup = (n) => {
    const v = n.split('.').reduce((o, k) => (o == null ? o : o[k]), b.values);
    if (typeof v !== 'number') throw new Error(`analysis: "${n}" isn't a number`);
    return v;
  };
  const all = [];
  for (const a of b.object.analysis || [])
    all.push(
      ...(await (async () => {
        const part = a.part ? b.parts.find((p) => p.name === a.part) : b.parts.find((p) => p.role !== 'support');
        if (!part) return [{ level: 'fail', text: `analysis: no part "${a.part}"`, code: 'fea.part' }];
        // A part drawn in its print orientation, turned back into the problem's frame: rotated (degrees about x, then y,
        // then z, as JSCAD's rotate), then moved
        const turn =
          (a.rotate || []).map((x) => evaluate(x, lookup)).some(Boolean) ||
          (a.move || []).map((x) => evaluate(x, lookup)).some(Boolean);
        const turned = turn
          ? place(
              part.triangles,
              (a.rotate || [0, 0, 0]).map((x) => evaluate(x, lookup)),
              (a.move || [0, 0, 0]).map((x) => evaluate(x, lookup)),
            )
          : part.triangles;
        const cell = a.cell != null ? evaluate(a.cell, lookup) : undefined;
        const r = await analysePart(turned, d.project, a.problem, { cell }),
          m = r.material;
        // A check of the check: with a cell given, the part is analysed again on cells a quarter bigger, and how much each
        // number changes says whether the cells are small enough (settledFinding). The peak stress is judged only where
        // the part is held to a safety factor (min_safety): at a sharp inside corner it never settles (in theory it's
        // endless there), so elsewhere it's reported, not judged.
        if (cell) {
          const coarser = await analysePart(turned, d.project, a.problem, { cell: cell * 1.25 });
          r.cases.forEach((c, n) => {
            const o = coarser.cases[n];
            c.change = {
              stiffness: stiffOf(c) / stiffOf(o) - 1,
              stress: c.stress / o.stress - 1,
              cell: coarser.grid.h,
            };
          });
        }
        const limit = a.max_deflection != null ? evaluate(a.max_deflection, lookup) : null;
        const minSafety = a.min_safety != null ? evaluate(a.min_safety, lookup) : null;
        let out = null;
        if (r.dim !== 3) {
          // a flat part's picture: its cells as analysed, with the supports and loads
          out = paths.preview(d.project, `${d.name}${tag}-analysis-${a.problem.replace(':', '-')}.svg`);
          writeOutput(
            out,
            picture(
              { ...r, ...(await readProblem(d.project, a.problem)).problem },
              {
                title: `${b.object.title || d.name}: ${a.problem}`,
                lines: r.cases.map(
                  (c) =>
                    `${c.name}: ${sig(c.deflection)} mm, ${sig(c.stiffness)} N/mm, peak stress ${sig(c.stress)} MPa`,
                ),
              },
            ),
          );
        }
        // Safety factors: against the material's strength (its weaker one across a print's layers, where it has one), and
        // its fatigue strength where it has one
        const strength = m.strength ? Math.min(m.strength, m.strength_z ?? Infinity) : null,
          weaker = m.strength_z != null && m.strength_z < m.strength;
        const grid = `${[r.grid.nx, r.grid.ny, r.grid.nz].filter(Boolean).join(' × ')} cells of ${fmt(r.grid.h)} mm`;
        const at = (p) => `(${p.map(fmt).join(', ')})`;
        const found = r.cases.flatMap((c) => {
          const safety = strength ? strength / c.stress : null,
            fatigue = m.fatigue ? m.fatigue / c.stress : null;
          const text = c.moment
            ? `${a.problem} ${c.name}: ${howFar(c)}`
            : `${a.problem} ${c.name}: moves ${sig(c.deflection)} mm under ${fmt(c.force)} N, ${sig(c.stiffness)} N/mm`;
          const values = {
            ...(c.moment
              ? { angle: c.angle, moment: c.moment, torsion: c.torsion }
              : { deflection: c.deflection, force: c.force, stiffness: c.stiffness }),
            stress: c.stress,
            ...(limit != null ? { limit } : {}),
          };
          const refs = {
            problem: a.problem,
            part: part.name,
            ...(out ? { picture: path.relative(wsRoot(), out) } : {}),
          };
          const least = Math.min(safety ?? Infinity, fatigue ?? Infinity),
            judged = strengthJudged(least, minSafety, safety);
          // A peak beside a support or load is said, with the peak away from the cells beside them: there a hold on a few
          // points reads higher the smaller the cells. The peak beside it stays the one judged, as the cautious one,
          // against min_safety and, without it, for the warning that a part is predicted to break (issue #750)
          const away = c.beside
            ? `, beside ${c.beside === 'support' ? 'a support' : 'the load'}, where stress at a support or load acting on a few points reads higher the smaller the cells (away from supports and loads: ${c.away ? `${sig(c.away.stress)} MPa at ${at(c.away.at)}` : 'every cell is beside one'})${safety != null ? (judged.level !== 'info' ? '; judged on the peak beside it' : '; the safety factor is for the peak beside it') : ''}`
            : '';
          const strong = `peak stress ${sig(c.stress)} MPa at ${at(c.stressAt)}${away}${safety != null ? `: ${sig(safety)}× under ${m.name}'s ${weaker ? 'strength across its layers' : 'strength'}${fatigue != null ? `, ${sig(fatigue)}× under its fatigue strength` : ''}` : ''}`;
          const settled = c.change ? [settledFinding(a.problem, c.name, c.change, minSafety != null)] : [];
          return [
            {
              level: limit == null || c.moment ? 'info' : c.deflection <= limit ? 'pass' : 'fail',
              text: limit == null ? text : `${text} (at most ${fmt(limit)})`,
              code: 'fea.deflection',
              values,
              refs,
            },
            ...settled,
            {
              level: judged.level,
              text: `${a.problem} ${c.name}: ${strong}${judged.say}`,
              code: 'fea.strength',
              values: {
                stress: c.stress,
                at: c.stressAt,
                ...(c.beside ? { beside: c.beside, away: c.away } : {}),
                ...(safety != null ? { safety } : {}),
                ...(fatigue != null ? { fatigue } : {}),
                ...(minSafety != null ? { min: minSafety } : {}),
              },
              refs,
            },
          ];
        });
        // fea's own warnings (fea.coarse-stress: a peak in a member too few cells thick to read stress closely), each
        // with its problem and load case named
        for (const f of r.findings || [])
          found.push({
            ...f,
            text: `${a.problem} ${f.text}`,
            refs: { problem: a.problem, part: part.name, case: f.case },
          });
        // Members the grid is too coarse for: under four cells thick, a cell's stiffness is a rough figure
        if (r.thin && r.thin.share > 0.05)
          found.push({
            level: 'warn',
            code: 'fea.coarse',
            values: { share: r.thin.share, cells: r.thin.cells, cell: r.grid.h },
            refs: { problem: a.problem, part: part.name },
            text: `${a.problem}: ${fmt(r.thin.share * 100)}% of the part is in members under ${r.thin.cells} cells (${fmt(r.thin.cells * r.grid.h)} mm) thick, where the stiffness is rough: use a smaller cell (${fmt(r.grid.h / 2)} mm) and see that it settles`,
          });
        const grams = m.density ? ` (${fmt((r.volume / 1000) * m.density)} g of ${m.name})` : '';
        if (a.volume != null) {
          const want = evaluate(a.volume, lookup),
            tol = a.tolerance ?? 0.01,
            off = (r.volume - want) / want;
          found.push({
            level: Math.abs(off) <= tol ? 'pass' : 'fail',
            text: `volume ${fmt(r.volume)} mm³${grams}: ${off >= 0 ? '+' : ''}${fmt(off * 100)}% from ${fmt(want)} (within ${fmt(tol * 100)}%)`,
            code: 'fea.volume',
            values: { volume: r.volume, target: want, off },
          });
        } else
          found.push({
            level: 'info',
            text: `volume ${fmt(r.volume)} mm³${grams}`,
            code: 'fea.volume',
            values: { volume: r.volume },
          });
        // A safety-critical part stays unverified until a test or an independent analysis is recorded against it
        const records = b.object.verification || [];
        if (r.critical)
          found.push(
            records.length
              ? {
                  level: 'pass',
                  text: `${a.problem} is safety-critical: verified by ${records.map((v) => `${v.kind} (${v.date})`).join(', ')}`,
                  code: 'fea.verified',
                  values: { records },
                }
              : {
                  level: 'warn',
                  text: `${a.problem} is safety-critical and unverified: rulecad's analysis is a design aid. Test it, or have it analysed independently, and record that under "verification"`,
                  code: 'fea.unverified',
                },
          );
        // The report: everything above, with where, written next to the previews
        const report = paths.preview(d.project, `${d.name}${tag}-report-${a.problem.replace(':', '-')}.md`);
        writeOutput(
          report,
          reportText({
            turn,
            object: `${d.project}/${d.name}${tag}`,
            title: b.object.title || d.name,
            version: b.object.version,
            a,
            r,
            m,
            strength,
            weaker,
            grid,
            limit,
            minSafety,
            records,
            found,
          }),
        );
        writeOutput(
          report.replace(/\.md$/, '.json'),
          JSON.stringify(
            {
              object: `${d.project}/${d.name}${tag}`,
              version: b.object.version,
              problem: a.problem,
              critical: r.critical,
              verification: records,
              material: {
                name: m.name,
                modulus: m.modulus,
                strength: m.strength,
                ...(m.strength_z != null ? { strength_z: m.strength_z } : {}),
                ...(m.fatigue != null ? { fatigue: m.fatigue } : {}),
              },
              grid: r.grid,
              volume: r.volume,
              cases: r.cases,
              findings: found.map(({ level, code, text }) => ({ level, code, text })),
            },
            null,
            2,
          ) + '\n',
        );
        found.push({
          level: 'info',
          text: `report (${grid}): ${path.relative(wsRoot(), report)}`,
          code: 'fea.report',
          refs: { report: path.relative(wsRoot(), report) },
        });
        return found;
      })()),
    );
  return all;
}
