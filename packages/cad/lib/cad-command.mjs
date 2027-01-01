// The cad command: make, check, preview, export and show rule-driven designs. Run `cad help`.
// bin/cad.mjs loads this module once it has read the command line and found a command that does work: cad --version
// and cad help answer from the table of commands alone, without loading the kit (issue #515). Everything this module
// imports is loaded before main() runs any command, so the sandbox (sandbox.mjs) and the guards are in place before
// any design is run or any file written, as they were when the command loaded them itself.
import fs from 'node:fs';
import path from 'node:path';
import { runProgram } from './programs.mjs';
import { fmt, insideWorkspace } from './rules.mjs';
import {
  wsRoot,
  TOOL,
  paths,
  workspace,
  printerOf,
  refusePrinterAsSetName,
  asks,
  trust,
  RULE_DIRS,
} from './workspace.mjs';
import { plainName, isPlainName, variantName } from './names.mjs';
import { fromKLE } from '@rulecad/keyboard-layout';
import { target, hasTarget } from './targets.mjs';
import { locate, locateIn, build, pick, readObject, printer, pcbEngine } from './design.mjs';
import { tags, materialise, printsFile } from './versions.mjs';
import { preview } from './preview.mjs';
import { measure, match } from './meshcmd.mjs';
import { cloneBoard } from './clone.mjs';
import {
  isAssembly,
  assemblyPath,
  duplicateIds,
  buildAssembly,
  assemblyOverrides,
  checkAssembly,
  shapes,
  wireTubesOf,
} from './assembly.mjs';
import { valuesOf, why } from './explain.mjs';
import { CadError, errorData } from './errors.mjs';
import { FORMAT, oneShape } from './answer.mjs';
import { parse, helpText, commandHelp, rowOf as commandRow } from './commands.mjs';
import { nameClash } from './name-clash.mjs';
import { variableInside } from './inside.mjs';
import { schemaFindings, stopsBuild } from './schema.mjs';
import { readJson } from './host.mjs';
import { writeCacheFile, readCacheText } from './cache-file.mjs';
import { writeOutput, madeElsewhere, checkDesign, writeDesign, copyDesignFolder } from './own-files.mjs';
import { optimisation, ownResults, readProblem, picture, problemFile, densitiesKey } from './optimise.mjs';
import { sig, howFar } from './analyses.mjs';
import { checkObject, checkAssembly as checkAssemblyAll, assemblyFindings, fileFindings, setSuffix } from './check.mjs';
import { agents as agentsNotes, topicsOf, topicHints } from './agents.mjs';
import { progressLine } from './progress.mjs';
import {
  setVariables,
  addToAssembly,
  fastenFromFitsEdit,
  parseValue,
  valueFor,
  parseSetting,
  newProject,
  setProject,
  newAssembly,
  newObject,
  setInAssembly,
  removeFromAssembly,
  removeVariable,
  moveInAssembly,
} from './edit.mjs';
import { threemf, stlFile, slotOf } from './threemf.mjs';
import { liveView, recorder, endOnly } from './live.mjs';
import { checkSets, drawSet, draftSet, draftPart, draftParts, draftPrinter, updateSet, listSets } from './sheet.mjs';
import {
  filaments,
  printMaterial,
  printBed,
  viewNote,
  objectLink,
  assemblyLink,
  shortLink,
  keepLinks,
  TOO_LONG,
  linkTarget as libLinkTarget,
} from './links.mjs';
import { status, diff, projects, projectFile } from './status.mjs';
import { release, history } from './releases.mjs';
import { endSandbox } from './sandbox.mjs';

// What the print file asks of the AMS: which filament each kind of part prints in
function filamentNotes(parts, fil) {
  const used = [...new Set(parts.map((p) => p.filament || 'base'))];
  const missing = used.filter((f) => f !== 'base' && !fil[f]);
  if (missing.length)
    return [{ level: 'fail', text: `parts print in ${missing.join(', ')}, which project.json's filaments don't list` }];
  return [
    {
      level: 'pass',
      text:
        used.length > 1
          ? `${used.length} filaments: ${used.map((f) => `${f} in AMS slot ${slotOf(fil, f)}${fil[f]?.name ? ` (${fil[f].name})` : ''}`).join(', ')}`
          : 'one filament',
    },
  ];
}

// What an STL leaves out: it is one mesh, so parts in other filaments (a legend) come out in one
function stlNotes(parts) {
  const used = [...new Set(parts.map((p) => p.filament || 'base'))];
  return used.length > 1
    ? [
        {
          level: 'info',
          text: `an STL is one mesh in one filament: the parts in ${used.filter((f) => f !== 'base').join(', ')} are in it too, in the same filament. Export without --stl for a 3MF with each part on its filament`,
        },
      ]
    : [{ level: 'pass', text: 'one filament' }];
}

// --open: the 3MF in Bambu Studio (macOS), else whatever opens .3mf files (each found on PATH, never in the workspace:
// lib/programs.mjs). Where it can't be opened (no Bambu Studio, no program for .3mf files), a plain refusal that says
// the file is written all the same, and where, never the program's own words alone (issue #526). The opener alone
// has no time limit (timeout 0; lib/programs.mjs gives every other program one): on a computer with no desktop to
// hand the file to, xdg-open runs the slicer itself and ends when the person closes it, and stopping it there would
// close the slicer they are looking at
const openInSlicer = (f) => {
  const options = /** @type {const} */ ({ stdio: 'pipe', timeout: 0 });
  try {
    if (process.platform === 'darwin')
      runProgram('open', ['-a', 'Bambu Studio', f], options, 'open, which opens the file in Bambu Studio,');
    else
      runProgram(
        process.platform === 'win32' ? 'explorer' : 'xdg-open',
        [f],
        options,
        process.platform === 'win32'
          ? "explorer, Windows' file browser,"
          : 'xdg-open, which opens a file in its program,',
      );
  } catch (e) {
    const said = String(e?.stderr || '').trim() || e?.message || String(e),
      where = path.relative(wsRoot(), f) || f;
    throw new Error(
      process.platform === 'darwin'
        ? `${where} is written, but Bambu Studio couldn't open it (${said}). Install Bambu Studio, or open the file in the slicer you use`
        : `${where} is written, but it couldn't be opened (${said}). Open the file in the slicer you use`,
    );
  }
};

// The command line, read once against the table of commands (lib/commands.mjs) when main starts: its row, its words
// (the command's first: cad values keyboard/case depth width --json) and its options, each read by its kind. An option
// the command does not take was refused there, by name, so what the run reads here is only what its row declares.
const args = process.argv.slice(2);
let given = null;
const opt = (k) => given?.o[k];
const positional = () => given?.pos ?? [];
// --allow-host name[,name …], as often as wanted: the names a live view (--watch) answers to beside this computer's own
// (lib/live-guard.mjs), such as a Tailscale name. A name only: a scheme, a path or a port is refused, as a typo.
const allowedHosts = () => {
  const names = (opt('allow-host') ?? []).flatMap((v) =>
    v === undefined ? [undefined] : v.split(',').map((n) => n.trim()),
  );
  if (names.length && !opt('watch'))
    throw new Error('--allow-host goes with --watch: it names the live view by another name, so watch the run too');
  for (const n of names)
    if (!n || !/^[\w.-]+$/.test(n))
      throw new Error(
        `--allow-host takes a computer's name, such as my-laptop or my-laptop.tail0000.ts.net (got "${n ?? ''}")`,
      );
  return names;
};
// --set name=value,name=value (a value may hold an = of its own)
const sets = () =>
  Object.fromEntries(
    String(opt('set') || '')
      .split(',')
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf('=');
        return i < 0 ? [p.trim(), undefined] : [p.slice(0, i).trim(), p.slice(i + 1).trim()];
      }),
  );
const suffix = setSuffix; // in file names: nothing that could name another folder (lib/check.mjs)

// The progress line: what a long build, sweep or check is doing, on one line of stderr (lib/progress.mjs). Always with
// --progress; a check shows it unasked on a terminal once it has run two seconds; never with --json unless asked
let progress = null;
const progressNow = () =>
  (progress ||= progressLine({ flag: !!opt('progress'), json: !!opt('json'), auto: given?.row.name === 'check' }));
const showProgress = (e) => progressNow().show(e);
const endProgress = () => progress?.end();
// The words of the command line after the command's own: what it is about (cad check bathroom/soap-tray), or null
const subjectRef = () => (given ? (given.pos[given.row.name.split(' ').length] ?? null) : null);
// What sort of thing a name is, for an answer's kind: an assembly, an object, or (no slash) a project
const kindOf = (ref) =>
  ref == null ? null : isAssembly(ref) ? 'assembly' : String(ref).includes('/') ? 'object' : 'project';
/**
 * The one shape of every --json answer that carries findings, schemas/check-output.schema.json (issue #504):
 * `{ format, command, subject, kind, ...the command's own keys, findings }`. format names the shape and its version
 * (FORMAT); command is the command that answered; subject what it is about (bathroom/soap-tray) and kind what sort of
 * thing that is (object, board, assembly, problem, project). The keys each command gave before the format came in
 * (object, assembly, title, version, ...) stay beside them for a release, so a program that reads them still works;
 * an assembly's own kind (fit, mechanism, plate) is assemblyKind, since kind is now the subject's sort. Each finding
 * takes the kit's one shape (oneShape).
 * @param {{ findings: import('../finding-type.mjs').Finding[], subject?: string | null, kind?: string | null,
 *   command?: string, [key: string]: any }} a
 */
function answer({ findings, subject, kind, command, ...own }) {
  subject ??= own.object ?? own.assembly ?? subjectRef();
  kind ??= kindOf(subject);
  return {
    format: FORMAT,
    command: command ?? given?.row.name ?? null,
    subject,
    kind,
    ...own,
    findings: findings.map(oneShape),
  };
}
/**
 * A --json answer that carries data and no findings (cad status, cad release, cad link, ...), in the same shape as
 * answer's but for the findings: `{ format, command, subject, kind, ...the command's own keys }`, printed (issue #505).
 * @param {{ subject?: string | null, kind?: string | null, command?: string, [key: string]: any }} a
 */
function printData({ subject, kind, command, ...own }) {
  if (subject === undefined) subject = subjectRef();
  if (kind === undefined) kind = kindOf(subject); // (null where it is none of answer's sorts: a model's file, a rule set)
  console.log(
    JSON.stringify({ format: FORMAT, command: command ?? given?.row.name ?? null, subject, kind, ...own }, null, 2),
  );
}
// An assembly check's about as an answer's keys: its own kind (fit, mechanism, ...) as assemblyKind (answer)
const assemblyAbout = ({ kind, ...about }) => ({
  subject: about.assembly,
  kind: 'assembly',
  ...about,
  ...(kind ? { assemblyKind: kind } : {}),
});
// How many findings there are of each level, for the line a check ends with and its --json answer's tally
const tallyOf = (findings) => {
  const n = { pass: 0, info: 0, warn: 0, fail: 0 };
  for (const r of findings) if (r.level in n) n[r.level]++;
  return n;
};
// The tally in words: '178 pass, 98 notes, 1 warning, 3 fail', each level only where there are some, so a check
// with nothing failing has no "fail" in it at all (a script that looks for the word still finds only failures)
const tallyText = (n) =>
  [
    n.pass && `${n.pass} pass`,
    n.info && `${n.info} note${n.info === 1 ? '' : 's'}`,
    n.warn && `${n.warn} warning${n.warn === 1 ? '' : 's'}`,
    n.fail && `${n.fail} fail`,
  ]
    .filter(Boolean)
    .join(', ');
// A check longer than this many lines has its warnings and failures said again at its end, together, so they are not
// lost among the passes (an assembly's check runs to hundreds of lines; an object's to a dozen, which read as they are)
const REPEAT_PAST = 20;
// Findings: as text (a mark and the words), or with --json as data, the one shape of answer above (answer). `about` is
// the answer's keys: subject and kind where the command line doesn't say them, and the command's own. A check (any
// list with a pass, a warning or a failure in it) ends with its tally, and a long one with its warnings and failures
// again, together; --fails (cad check) prints only those and the tally, and with --json gives only those findings
// (the tally still counts them all). `after`: lines said after the findings, before the tally (issue #526)
function report(findings, about = {}, { after = [] } = {}) {
  endProgress();
  const tally = tallyOf(findings),
    checked = tally.pass + tally.warn + tally.fail > 0,
    needs = (r) => r.level === 'warn' || r.level === 'fail',
    fails = !!opt('fails');
  if (opt('json'))
    console.log(
      JSON.stringify(
        answer({ ...about, ...(checked ? { tally } : {}), findings: fails ? findings.filter(needs) : findings }),
        null,
        2,
      ),
    );
  else {
    const mark = { pass: '✓', warn: '!', fail: '✗', info: '·' },
      line = (r) => console.log(`  ${mark[r.level]} ${r.text}`),
      bad = findings.filter(needs);
    for (const r of fails ? bad : findings) line(r);
    if (!fails) for (const l of after) console.log(l);
    if (!fails && bad.length && findings.length > REPEAT_PAST && bad.length < findings.length) {
      console.log(`  The ${bad.length === 1 ? 'one' : bad.length} to look at again, together:`);
      for (const r of bad) line(r);
    }
    if (checked) console.log(`  ${tallyText(tally)}`);
  }
  return findings.some((r) => r.level === 'fail');
}
const say = (...a) => {
  endProgress();
  if (!opt('json')) console.log(...a);
}; // text output that --json leaves out

// cad optimise: run a problem (with a progress line), then report it and draw it: a 2D layout as an SVG of its
// densities, a 3D one as the preview's views of its surface
async function optimiseProblem(ref, { preview: previewing = false } = {}) {
  const [project, name] = String(ref).split('/');
  if (!project || !name) throw new Error('usage: cad optimise <project>/<problem>[:variant]');
  const allowHosts = allowedHosts();
  const file = problemFile(project, name.split(':')[0]);
  if (fs.existsSync(file)) {
    const bad = schemaFindings(readJson(file), 'problem', path.relative(wsRoot(), file));
    if (bad.length) {
      report(bad, { subject: String(ref), kind: 'problem' });
      process.exitCode = 1;
      return;
    }
  }
  const live = !opt('json') && process.stderr.isTTY;
  // --watch [port]: the live view, served while it runs (a watched run is always run afresh, so there is something to watch)
  const watch = opt('watch');
  if (watch && watch !== true && !(Number(watch) > 0 && Number(watch) < 65536))
    throw new Error(`--watch takes a port number (got "${watch}")`);
  const view = watch
    ? await liveView({ port: watch === true ? 8090 : Number(watch), title: `cad optimise ${ref}`, allowHosts })
    : null;
  if (view) say(`watching at ${view.url}`);
  let r;
  const rec = recorder(); // each step kept, so the run can be watched again (cad preview <project>/problems/<name>)
  try {
    ownResults();
    r = await optimisation(project, name, {
      fresh: !!opt('fresh') || !!view,
      // before it optimises: why, and what it will take (its grid, its steps, the time and memory to expect)
      onRun: (reason, estimate) => console.error(`optimising ${ref} (${reason}): ${estimate}`),
      onStep: (s) => {
        rec.step(s);
        if (live)
          process.stderr.write(
            `\r\x1b[Kstep ${s.step}/${s.steps}  compliance ${s.compliance.toPrecision(5)} N·mm  change ${s.change.toFixed(3)}  sharpness ${s.beta}`,
          );
        if (view) {
          view.step(s);
          if (view.stopped()) throw new Error(`stopped from the live view at step ${s.step}`);
        }
      },
    });
  } catch (e) {
    await view?.close(e.message);
    throw e;
  } finally {
    if (live) process.stderr.write('\r\x1b[K');
  }
  // The page keeps showing the end for ten minutes (the process waits for it), so a finished run isn't a dead link
  if (view) {
    view.close(`finished: ${r.steps} steps${r.converged ? '' : ', not settled'}`, { hold: 10 * 60e3 });
    say(`the live view shows the result for ten more minutes (its Close the view button, or Ctrl-C, ends it)`);
  }
  const p = await readProblem(project, name),
    cells = r.dim === 3 ? `${r.grid.nx} × ${r.grid.ny} × ${r.grid.nz}` : `${r.grid.nx} × ${r.grid.ny}`;
  const lines = [
    `${p.material.name}${r.dim === 2 ? `, ${fmt(r.thickness)} mm thick` : ''}: ${r.cases.map((c) => (c.moment ? `${c.name} ${sig((c.angle * 180) / Math.PI)}° (${sig(((c.torsion / 1000) * Math.PI) / 180)} N·m/°)` : `${c.name} ${sig(c.deflection)} mm (${sig(c.stiffness)} N/mm)`)).join(', ')}`,
    `${fmt(r.volume * 100)}% of the space, ${cells} cells of ${fmt(r.grid.h)} mm, ${r.steps} steps${r.converged ? '' : ' (stopped: not settled)'}${r.overhang ? `, printable built ${r.overhang}` : ''}${r.stress ? `, peak stress ${sig(r.stress.peak)} MPa (limit ${sig(r.stress.limit)}${r.stress.within === false ? overLimit(r) : ''})` : ''}${r.dropped ? `; ${r.dropped.length} loose ${r.dropped.length === 1 ? 'piece' : 'pieces'} dropped (${sig(r.dropped.reduce((t, v) => t + v, 0))} mm³)` : ''}${r.emptied ? `; ${r.emptied} ${r.emptied === 1 ? 'cell' : 'cells'} that wouldn't print emptied` : ''}${r.cleared ? `; sliced as the printer will, ${r.cleared} ${r.cleared === 1 ? 'cell' : 'cells'} under islands emptied` : ''}`,
    ...(r.unsupported > 0.01
      ? [
          `${fmt(r.unsupported * 100)}% of the kept regions has nothing holding it up (at ${r.overhang ? "the printer's overhang limit" : '45°'} or less): give the part more material to stand them on, or keep less`,
        ]
      : []),
    ...(r.process ? [processLine(r)] : []),
    ...(r.feature ? [featureLine(r)] : []),
    ...(r.voids?.length ? [voidsLine(r)] : []),
  ];
  let out;
  if (r.dim === 3) {
    out = paths.preview(project, `${name.replace(':', '-')}-optimised.png`);
    const triangles = r.mesh.faces.map((f) => f.map((i) => r.mesh.vertices[i]));
    await preview([{ name: 'body', label: r.title, triangles }], { title: r.title, meta: lines.join(' · '), out });
  } else {
    out = paths.preview(project, `${name.replace(':', '-')}-optimised.svg`);
    writeOutput(out, picture(r, { title: r.title, lines }));
  }
  // The run, to watch again: kept by the densities' key when it was recorded here, else its end alone
  const done = `finished: ${r.steps} steps${r.converged ? '' : ', not settled'}`,
    kept = paths.cache('runs', `${densitiesKey(p.problem)}.html`);
  if (rec.steps()) writeCacheFile(kept, rec.page(`cad optimise ${ref}`, done));
  const run = paths.preview(project, `${name.replace(':', '-')}-run.html`),
    recorded = readCacheText(kept); // (only a page this user's cad recorded: one that came with the workspace is not shown)
  writeOutput(
    run,
    recorded !== undefined
      ? recorded
      : endOnly(
          `cad optimise ${ref}`,
          r,
          `${done} (its steps weren't recorded: run it again with --fresh to watch them)`,
        ),
  );
  if (opt('json')) return console.log(JSON.stringify((({ density, history, mesh, ...x }) => x)(r), null, 2));
  console.log(
    `${r.title}${r.cached ? ' (cached)' : r.shipped ? ` (from the project's shipped result, ${r.shipped})` : ` (${fmt(r.seconds)} s)`}`,
  );
  for (const c of r.cases) console.log(`  ${c.name}: ${howFar(c)}`);
  if (r.mechanism)
    console.log(
      `  the output moves ${sig(r.mechanism.travel)} mm its way for ${sig(r.mechanism.input)} mm of push: an advantage of ${sig(r.mechanism.advantage)}`,
    );
  if (r.mechanism?.barelyMoves)
    console.log(
      `  warning: this mechanism barely moves: its output ${r.mechanism.travel < 0 ? 'goes the wrong way' : `travels only ${sig(r.mechanism.travel / r.mechanism.firstTravel)} times the ${sig(r.mechanism.firstTravel)} mm the even block the optimiser started from moved it`}, so it does not do the job asked. Run it again with the volume a hair either side (a ten-thousandth more or less)${r.stress && !(r.stress.runs > 1) ? ', or with a looser stress or strain limit' : ''}, and check the output's travel before making it`,
    );
  if (r.stress && r.mechanism)
    console.log(
      `  peak stress ${sig(r.stress.peak)} MPa at its input force${r.stress.strain != null ? ` (strain ${sig(r.stress.strain * 100)}%)` : ''}, the limit ${sig(r.stress.limit)} MPa${r.stress.strainLimit != null ? ` (${sig(r.stress.strainLimit * 100)}%)` : ''}: ${r.stress.force == null ? (r.stress.drawn.apart === 'support' ? 'no push is given for the limit, as only its springs hold the part as drawn' : 'the push that reaches the limit is not known, as the part as drawn comes apart') : `it reaches the limit at ${sig(r.stress.force)} N of push, its output then ${sig(r.stress.travel)} mm along${r.stress.drawn.judged > r.stress.peak ? `, by its surface as drawn (${sig(r.stress.drawn.judged)} MPa at its input force)` : ''}`}`,
    );
  else if (r.stress)
    console.log(
      `  peak stress ${sig(r.stress.peak)} MPa, the limit ${sig(r.stress.limit)} MPa${r.stress.held < r.stress.limit ? ` (held to ${sig(r.stress.held)} MPa at the cells' centres, optimised ${r.stress.runs} times: the first read over the limit at its surface)` : ''}${r.stress.peak > r.stress.limit * 1.02 ? ': over it (raise the volume, ease the limit, or use a smaller cell)' : ''}`,
    );
  // The part as drawn (each cell solid or empty at half density): at the cells' centres, as the limit reads it, and at
  // its surface, as cad check's strength checks read it, said beside a support or load as cad's analysis says it; the
  // limit is judged at the surface, away from them (topopt's stress.within)
  if (r.stress?.drawn) {
    const d = r.stress.drawn,
      at = (pt) => (pt ? ` at (${pt.map(fmt).join(', ')})` : '');
    console.log(
      `  as drawn, peak stress ${sig(d.peak)} MPa at the cells' centres, ${sig(d.surface)} MPa at its surface${at(d.at)} (what cad check's min_safety reads)${d.beside ? `, beside ${d.beside === 'support' ? 'a support' : 'the load'}, where stress at a support or load acting on a few points reads higher the smaller the cells (away from supports and loads: ${d.away ? `${sig(d.away.stress)} MPa${at(d.away.at)}` : 'every cell is beside one'})` : ''}`,
    );
    if (r.mechanism) {
      if (r.stress.force == null || Math.max(r.stress.peak, d.judged) > r.stress.limit * 1.02)
        console.log(`  warning: ${strengthLine(r, p.problem)}`);
    } else if (r.stress.within === false && d.judged > r.stress.limit * 1.02)
      console.log(
        `  warning: as drawn, the part reads ${sig(d.judged)} MPa at its surface${d.beside && d.away ? ' away from supports and loads' : ''}, ${sig((d.judged / r.stress.limit - 1) * 100)}% over the limit of ${sig(r.stress.limit)} MPa${r.stress.runs > 1 ? `, after ${r.stress.runs} runs holding the cells' centres lower` : ''}: give a lower limit or a smaller cell, and check the part with cad check (min_safety) before making it`,
      );
  }
  // How a mechanism is joined, with a limit or without (one apart under a limit has just been said to be, above)
  if (r.mechanism?.joined === false && !(r.stress && r.mechanism.apart))
    console.log(`  warning: ${hingeLine(r, p.problem)}`);
  if (r.mechanism?.loose && !r.mechanism.outline) console.log(`  warning: ${chipLine(r)}`);
  if (r.mechanism && r.stress?.runs > 1)
    console.log(
      `  optimised twice: held to the limit it came out in pieces, ${r.stress.held === null ? `so this layout was optimised without it, and the limit only decides the push it may be given${r.mechanism.joined ? '' : '. It is in pieces too, so a looser limit will not join it'}` : 'and so did the layout optimised without it, so a looser limit will not join it (this is the first of the two)'}`,
    );
  if (r.stress?.copies)
    console.log(
      `  made a little thin, peak stress ${sig(r.stress.copies.eroded)} MPa; a little thick, ${sig(r.stress.copies.dilated)} MPa${Math.max(r.stress.copies.eroded, r.stress.copies.dilated) > r.stress.limit * 1.02 ? ` (over the limit: ${p.problem?.robust ? 'a smaller cell or a looser limit' : 'give the problem robust: true'})` : ''}`,
    );
  if (r.mechanism?.copies)
    console.log(
      `  made a little thin, its output moves ${sig(r.mechanism.copies.eroded)} mm; a little thick, ${sig(r.mechanism.copies.dilated)} mm`,
    );
  if (r.dim === 3)
    console.log(
      `  ${fmt(r.volume * 100)}% of the space filled: ${fmt(r.solid / 1000)} cm³ (${fmt((r.solid / 1000) * (p.material.density || 0))} g of ${p.material.name})${r.overhang ? `, printable built ${r.overhang}` : ''}`,
    );
  else
    console.log(
      `  ${fmt(r.volume * 100)}% of the space filled, outline ${fmt(r.area)} mm² (${fmt((r.area * r.thickness) / 1000)} cm³ before bosses and holes are made exact)`,
    );
  if (r.reduced)
    console.log(
      `  ${r.reduced.before} triangles reduced to ${r.reduced.after} (${fmt((r.reduced.after / r.reduced.before) * 100)}%), the surface kept within ${fmt(r.reduced.tolerance)} mm`,
    );
  console.log(
    `  ${cells} cells of ${fmt(r.grid.h)} mm, ${r.steps} steps${r.converged ? ', settled' : `: stopped before it settled (${raiseSteps(r, p.problem)})`}`,
  );
  if (r.process) console.log(`  ${processLine(r)}`);
  if (r.symmetry || r.extrude)
    console.log(
      `  ${[r.symmetry?.mirror ? `mirrored across ${[...r.symmetry.mirror].join(' and ')}` : '', r.symmetry?.turns ? `the same each ${r.symmetry.turns === 4 ? 'quarter' : 'half'} turn about ${r.symmetry.axis || 'z'}` : '', r.extrude ? `one section along ${r.extrude}` : ''].filter(Boolean).join(', ')}`,
    );
  if (r.feature) console.log(`  ${r.feature.thin ? 'warning: ' : ''}${featureLine(r)}`);
  if (r.grey > 0.1) console.log(`  warning: ${greyLine(r)}`);
  if (r.voids?.length) {
    console.log(`  error: ${voidsLine(r)}`);
    process.exitCode = 1;
  } else if (r.vented) console.log('  voids prevented: none enclosed, every empty pocket open to the outside');
  console.log(out);
  if (previewing)
    console.log(
      `${run}\n  ${recorded ? `the run, step by step: open it to watch it again (${r.steps} steps)` : "the run's end only: its steps weren't recorded (cad preview --fresh runs it again and records them)"}`,
    );
}
// What to do about a run whose steps ran out: raise them, but a robust mechanism under a limit may never settle
const raiseSteps = (r, problem) =>
  r.mechanism && r.stress && problem?.robust
    ? "raise steps once: a robust mechanism under a stress or strain limit may not settle at any number of them. If it runs out again, take its travel and peak as one run's figures, and read \"A mechanism's strength\" in @rulecad/topopt's README"
    : 'raise steps';
// How a result over its stress or strain limit is said in a line's brackets: a mechanism is judged at its input force
const overLimit = (r) =>
  !r.mechanism
    ? ', over it at its surface'
    : r.stress.force == null
      ? r.stress.drawn.apart === 'support'
        ? ', held by its springs alone'
        : ', in pieces as drawn'
      : r.stress.drawn.outline
        ? ', in pieces as drawn'
        : Math.max(r.stress.peak, r.stress.drawn.judged) > r.stress.limit * 1.02
          ? ', over it at its push'
          : ', with a loose chip as drawn';
// A mechanism over its limit at its input force (topopt's stress.within false): by which reading, by how much, and the
// push it may be given; or in pieces as drawn, so that no push can be given
function strengthLine(r, problem) {
  const { peak, limit, force, travel, drawn } = r.stress;
  if (force == null) {
    const loose =
      drawn.apart && LOOSE[drawn.apart] + (drawn.apart === 'support' ? '' : ', so its surface stress says nothing');
    return `as drawn, ${loose ?? 'no stress can be read in the part'}. No safe push is given: give it more steps, a larger volume or a smaller cell${smallerCell(r)}${wideFilter(r, problem) ? ' with a smaller filter' : ''}`;
  }
  const surface = drawn.judged > limit * 1.02,
    figure = surface ? drawn.judged : peak;
  return `at its input force it is over its limit: ${surface ? `as drawn, the part reads ${sig(figure)} MPa at its surface${drawn.beside && drawn.away ? ' away from supports and loads' : ''}` : `the part reads ${sig(figure)} MPa at its cells' centres`}, ${sig((figure / limit - 1) * 100)}% over the limit of ${sig(limit)} MPa. Push it with no more than ${sig(force)} N, its output then ${sig(travel)} mm along, and check the part with cad check (min_safety) before making it`;
}
const LOOSE = {
  push: 'the part comes apart: nothing is solid where it is pushed',
  output: 'the part comes apart: its push is not joined to its output',
  support: 'the push is not joined to a support, so only the springs hold the part',
};
// The cell size topopt says to try where a mechanism is not joined
const smallerCell = (r) => (r.mechanism.finer ? ` ("cell": ${r.mechanism.finer})` : '');
// Whether a problem's filter already spans the three cells a hinge needs, so that finer cells alone may not join it
const wideFilter = (r, problem) => (problem?.filter ?? 0) / r.grid.h >= 3 - 1e-9;
// A loose piece of a mechanism as drawn: its size, where it is, and that it holds a support when it does
const pieceOf = ({ size, at, support }) =>
  `about ${sig(size)} ${at.length === 3 ? 'mm³' : 'mm²'} at (${at.map(fmt).join(', ')})${support ? ', which holds a support' : ''}`;
// A mechanism whose cells hold together where the part made from them may not, or that comes apart (topopt's
// mechanism.joined false, with apart, corners or outline)
function hingeLine(r, problem) {
  const { apart, corners, outline, loose } = r.mechanism,
    wide = wideFilter(r, problem),
    give = wide
      ? `its filter's radius is already ${sig(problem.filter / r.grid.h)} cells, so its hinges may be too wide for a part this size: give it a smaller filter and a smaller cell with it${smallerCell(r)}, or a larger volume`
      : `give it a smaller cell${smallerCell(r)}, so that a hinge is three or more across`;
  if (apart)
    return `as drawn, ${LOOSE[apart]}: give it more steps, a larger volume or a smaller cell${smallerCell(r)}${wide ? ' with a smaller filter' : ''}`;
  if (!outline)
    return `it is joined only where cells meet at a corner, a hinge of no width, where the stress grows as the cells shrink${r.stress ? ', so it may take much less than the push above' : ''}: ${give}`;
  return `the shape drawn from it comes apart: ${corners ? 'it is joined only where cells meet at a corner, a hinge of no width' : `${loose ? `its largest loose piece is ${pieceOf(loose[0])}, joined` : 'it is joined'} to the rest by a bar one cell thick, drawn thinner than its cells or not at all, or by nothing`}. ${r.stress ? 'It does not count as within its limit, and the push above is read on the cells, not on that shape: do not trust it for a part made from it. ' : ''}${give[0].toUpperCase()}${give.slice(1)}`;
}
// Loose chips drawn beside a mechanism that is otherwise joined
function chipLine(r) {
  const { loose } = r.mechanism,
    one = loose.length === 1;
  return `${one ? 'a loose chip is' : `${loose.length} loose chips are`} drawn beside it: ${loose.slice(0, 3).map(pieceOf).join('; ')}${loose.length > 3 ? `; and ${loose.length - 3} smaller` : ''}. Take ${one ? 'it' : 'them'} out of the part before making it (cad check finds loose pieces)${r.stress ? `: it does not count as within its limit with ${one ? 'it' : 'them'} there` : ''}`;
}
// How a milled or cast result is made, and its undercuts (none, unless an avoid region or the space's own shape sits
// behind material: the optimiser keeps every cell as solid as those on its way out, but can't fill a cell it mustn't)
function processLine(r) {
  const p = r.process,
    sides = [p.mill].flat(),
    tool = p.tool ? ` by a tool of ${fmt(p.tool)} mm radius` : '';
  const draft = p.draft ? ` with a ${fmt(p.draft)}° draft (a step out every ${p.every} layers: ${fmt(p.made)}°)` : '';
  const how = p.mill
    ? `milled from ${sides.length > 1 ? `${sides.slice(0, -1).join(', ')} and ${sides.at(-1)}` : sides[0]}${tool}`
    : typeof p.cast === 'string'
      ? `cast, drawn off ${p.cast}${draft}`
      : `cast in two halves drawn off along ${p.cast.draw} from ${fmt(p.cast.parting)} mm${draft}`;
  const n = r.narrow,
    narrow = !n
      ? ''
      : [
          n.design ? `${n.design} ${n.design === 1 ? 'cell' : 'cells'} of the design too narrow for the tool` : '',
          n.avoided
            ? `${n.avoided} ${n.avoided === 1 ? 'cell' : 'cells'} of avoid regions narrower than the tool: drill those holes, or give a smaller tool`
            : '',
        ]
          .filter(Boolean)
          .join('; ');
  const tail = narrow ? `; ${narrow}` : n ? ', and nothing narrower than the tool' : '';
  return r.undercuts
    ? `${how}: ${r.undercuts} ${r.undercuts === 1 ? 'cell is' : 'cells are'} undercut (an avoid region, or the edge of the space, with material between it and the ${p.mill ? 'tool' : 'draw'}: move it, or make it from that side)${tail}`
    : `${how}: no undercuts${tail}`;
}
// The thinnest member asked (a printer's two lines): met by the grid itself, or held to three cells, with any cells left
// in members narrower
function featureLine(r) {
  const f = r.feature,
    h = f.holds / (2 * f.cells + 1);
  if (!f.cells)
    return `thinnest member ${fmt(f.asked)} mm: every member is at least a cell (${fmt(h)} mm), so the grid holds it`;
  return `thinnest member ${fmt(f.asked)} mm: held to three cells (${fmt(f.holds)} mm)${f.thin ? `, and ${f.thin} solid ${f.thin === 1 ? 'cell is' : 'cells are'} still in a narrower member or a square outside corner: give a bigger filter radius` : ', none narrower'}`;
}
// A grey result (warned of above a tenth): its design cells between a tenth and nine tenths solid. A clear design has
// a few per cent, on its surfaces (the 3D cantilever milled from above 5.3%, free 2D cantilevers 1 to 3%): a tenth
// is a choice from those, an estimate
function greyLine(r) {
  const head = `${fmt(r.grey * 100)}% of the design is grey (neither empty nor solid): the outline drawn at half density is a guess, not a part`;
  if (r.process || r.symmetry || r.extrude)
    return `${head}. A section milled, cast or extruded across its own plane often comes out so; give the problem in 3D, make it from another side, or allow more steps`;
  if (r.stress)
    return `${head}, and its peak stress is a blurred part's: check the part again on smaller cells${r.converged ? '' : ', with more steps'}`;
  return `${head}. Allow more steps, or use smaller cells`;
}
// Enclosed voids, refused by the problem (powder that can't get out, a trapped core)
function voidsLine(r) {
  return `${r.voids.length} enclosed ${r.voids.length === 1 ? 'void' : 'voids'} (${r.voids.map((v) => `${sig(v.volume)} ${r.dim === 3 ? 'mm³' : 'mm²'} at ${v.at.map(fmt).join(', ')}`).join('; ')})${r.vented ? ', left though voids were prevented (a keep region or the space walls it in)' : ''}: powder or a core can't get out: open ${r.voids.length === 1 ? 'it' : 'each'} to the outside with an avoid region (an escape hole), or allow voids`;
}

// cad rules update <set>: the workspace's copy of a kit set given the kit's newer figures and new rules (sheet.mjs
// kitDifference says which are the kit's to take), keeping the measured, the newer and the copy's own, and saying each
function updateRules(name) {
  plainName(name, 'rule set name');
  const u = updateSet(name),
    rel = `rules/${name}.json`;
  if (!u.copy) {
    const text = `no ${rel} in this workspace: the first design to use ${name} copies in the kit's as it is then`;
    return console.log(opt('json') ? JSON.stringify({ set: name, file: null, updated: false, text }, null, 2) : text);
  }
  const d = u.difference,
    taken = d.changed.length + d.refreshed.length + d.added.length + u.fields.length > 0,
    dry = !!opt('dry-run'),
    said = (v) => (typeof v === 'number' || typeof v === 'string' ? String(v) : JSON.stringify(v)),
    was = (k) => `${said(u.copy.rules[k]?.value)} here, ${said(u.kit.rules[k]?.value)} in the kit's`;
  if (taken && !dry) {
    insideWorkspace(u.file); // (never written through a link out of rules/)
    writeDesign(u.file, JSON.stringify(u.set, null, 2) + '\n'); // (whole: own-files.mjs)
  }
  if (opt('json'))
    return console.log(
      JSON.stringify(
        {
          set: name,
          file: rel,
          updated: taken && !dry,
          ...(dry ? { dryRun: true } : {}),
          changed: d.changed.map((k) => ({ rule: k, from: u.copy.rules[k]?.value, to: u.kit.rules[k]?.value })),
          added: d.added,
          refreshed: d.refreshed,
          fields: u.fields,
          kept: { measured: d.measured, newer: d.newer, own: d.own },
        },
        null,
        2,
      ),
    );
  const lines = [
    ...d.changed.map(
      (k) =>
        `  ${k}: ${said(u.copy.rules[k]?.value)} → ${said(u.kit.rules[k]?.value)} (the kit's, ${u.kit.rules[k].kind ?? 'no kind'}, checked ${u.kit.rules[k].checked})`,
    ),
    ...(d.added.length ? [`  added from the kit's: ${d.added.join(', ')}`] : []),
    ...(d.refreshed.length
      ? [
          `  the same figure, with what the kit's adds or has newer (its source, words, date or range): ${d.refreshed.join(', ')}`,
        ]
      : []),
    ...(u.fields.length ? [`  the set's own fields, as the kit's: ${u.fields.join(', ')}`] : []),
    ...(d.measured.length ? [`  kept as measured: ${d.measured.map((k) => `${k} (${was(k)})`).join(', ')}`] : []),
    ...(d.newer.length
      ? [`  kept as yours, checked on or after the kit's date: ${d.newer.map((k) => `${k} (${was(k)})`).join(', ')}`]
      : []),
    ...(d.own.length ? [`  kept, the kit has none: ${d.own.join(', ')}`] : []),
  ];
  console.log(
    taken
      ? `${dry ? 'would update' : 'updated'} ${rel} from the kit's ${name}${dry ? ' (--dry-run: nothing written)' : ''}:`
      : `${rel} is up to date with the kit's ${name}${lines.length ? ':' : ''}`,
  );
  for (const l of lines) console.log(l);
}

// cad rules list [word] [--part motor], cad rules find <word>: the sets there are, read from their files (issue #528)
function listRules(what, word) {
  if (what === 'find' && word == null) throw new Error('usage: cad rules find <word> [--part <part>] [--json]');
  const part = typeof opt('part') === 'string' ? opt('part') : undefined,
    found = listSets({ word, part });
  if (opt('json')) return console.log(JSON.stringify(found, null, 2));
  const order = ['measured', 'spec', 'community', 'default', 'derived', 'estimate'],
    rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
  for (const x of found) {
    const kinds = Object.entries(x.kinds)
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([k, n]) => `${n} ${k}`)
      .join(', ');
    console.log(
      `${x.name}  ${x.part ?? '(no part)'}  ${x.what}  ${x.rules} rule${x.rules === 1 ? '' : 's'}${kinds ? `: ${kinds}` : ''}${x.own ? '  (yours, in rules/)' : ''}`,
    );
  }
  const total = word == null && part == null ? found.length : listSets().length;
  return console.log(word == null && part == null ? `${total} rule sets` : `${found.length} of ${total} rule sets`);
}

// cad rules check / draw / draft / list / find: rule sets themselves, not a design's use of them
function ruleSheets(what, names) {
  if (what === 'check') {
    // a set fails on a finding of level fail; a warning or a note is said and the set still passes
    const results = checkSets(names),
      fails = (r) => r.findings.filter((x) => x.level === 'fail').length,
      bad = results.filter(fails),
      noted = results.filter((r) => r.findings.length && !fails(r));
    if (opt('json'))
      console.log(
        JSON.stringify(
          results.map((r) => ({ name: r.name, findings: r.findings, ...(r.notes ? { notes: r.notes } : {}) })),
          null,
          2,
        ),
      );
    else {
      for (const r of results.filter((x) => x.findings.length)) {
        console.log(`${r.name}: ${fails(r) ? `${fails(r)} to fix` : `passes, ${r.findings.length} to know`}`);
        for (const x of r.findings)
          console.log(`  ${{ fail: 'FAIL', warn: 'WARN', info: 'NOTE' }[x.level] ?? 'FAIL'}  ${x.text}  (${x.code})`);
      }
      // notes never fail: an alias names one line per set, what a copy lacks of the kit's set says it whole
      for (const r of results.filter((x) => x.notes)) {
        const alias = r.notes.filter((x) => x.code === 'rules.alias'),
          rest = r.notes.filter((x) => x.code !== 'rules.alias');
        if (alias.length)
          console.log(
            `${r.name}: NOTE  ${alias.map((x) => `${x.rule} is also read as ${x.values.alias}`).join(', ')}  (rules.alias)`,
          );
        for (const x of rest) console.log(`${r.name}: NOTE  ${x.text}  (${x.code})`);
      }
      console.log(
        `${results.length - bad.length} of ${results.length} rule sets pass${noted.length ? ` (${noted.length} with something to know)` : ''}`,
      );
    }
    process.exitCode = bad.length ? 1 : 0;
    return;
  }
  if (what === 'list' || what === 'find') return listRules(what, names[0]);
  const name = names[0];
  if (!name)
    throw new Error(
      `usage: cad rules ${what} <set>${what === 'draft' ? ` --from <file.pdf>, or cad rules draft ${[...draftParts(), 'printer'].join('|')} <name>` : ''}`,
    );
  if (what === 'update') return updateRules(name);
  if (what === 'draw') {
    // into .preview/rules/, where the other commands put their pictures (issue #528), unless --out says where
    const svg = drawSet(name),
      to = opt('out') ? path.resolve(opt('out')) : paths.preview('rules', `${plainName(name, 'rule set name')}.svg`);
    writeOutput(to, svg); // (in the workspace never through a link: own-files.mjs)
    return console.log(
      `drew ${path.relative(process.cwd(), to).split(path.sep).join('/')}: compare it with the datasheet`,
    );
  }
  return draftRules(name, names);
}

// cad rules draft: a printer of your own (printer <name>), a part's every field (profile <name>, ...), or the figures in
// a datasheet's text (<name> --from <file.pdf>), each into rules/<name>.json; --json says the file and what it holds
function draftRules(name, names) {
  const save = (as, set) => {
    refusePrinterAsSetName(as); // (rules/printer.json would stand for every project's printer: workspace.mjs ruleSetOf)
    const to = insideWorkspace(
      path.join(paths.rules ? paths.rules() : path.join(wsRoot(), 'rules'), `${plainName(as, 'rule set name')}.json`),
    ); // (from the command line: never ../, nor through a link out of rules/)
    if (fs.existsSync(to) && !opt('force'))
      throw new Error(`${path.relative(wsRoot(), to)} already exists (--force replaces it)`);
    writeDesign(to, JSON.stringify(set, null, 2) + '\n'); // (whole, never through a link: own-files.mjs)
    return to;
  };
  // cad rules draft printer <name>: the kit's X1C, every figure an estimate to set for the printer (issue #445)
  if (name === 'printer' && !opt('from')) {
    const as = names[1];
    if (!as) throw new Error('usage: cad rules draft printer <name>, as cad rules draft printer mk3s');
    plainName(as, 'rule set name');
    if (!opt('force') && fs.existsSync(path.join(RULE_DIRS.at(-1), `${as}.json`)))
      throw new Error(
        `the kit has a rule set "${as}" already: name it in your project as it is (cad set <project> printer=${as}), or give --force to draft one of your own in its place in rules/${as}.json`,
      );
    const to = save(as, draftPrinter(as));
    if (opt('json')) return printData({ subject: as, kind: null, file: rel(to), draft: 'printer' });
    return console.log(
      `a draft printer in ${path.relative(wsRoot(), to)}, every figure the X1C's, marked estimate: set each for your printer (docs/guides/your-printer.md), name it in a project with cad set <project> printer=${as}, then cad rules check ${as}`,
    );
  }
  // cad rules draft profile <name>: every field of the vocabulary for that part, to fill from a sheet
  if (draftParts().includes(name) && !opt('from')) {
    const part = name,
      as = names[1];
    if (!as) throw new Error(`usage: cad rules draft ${part} <name>`);
    const to = save(as, draftPart(part, as));
    if (opt('json')) return printData({ subject: as, kind: null, file: rel(to), draft: part });
    return console.log(
      `a draft ${part.replace('_', ' ')} in ${path.relative(wsRoot(), to)}, every figure an estimate: fill it from the maker's sheet (source, page, date), then cad rules check ${as} and cad rules draw ${as}`,
    );
  }
  if (!opt('from'))
    throw new Error(
      `usage: cad rules draft <name> --from <file.pdf>, or cad rules draft ${[...draftParts(), 'printer'].join('|')} <name>`,
    );
  refusePrinterAsSetName(name); // (before the sheet is read: rules/printer.json would stand for every project's printer)
  const { set, found } = draftSet(name, opt('from'));
  if (!found && opt('json')) return printData({ subject: name, kind: null, file: null, figures: 0 });
  if (!found)
    return console.log(
      `no figures in ${opt('from')}'s text: it's probably a picture of a drawing, so read it by eye and write rules/${name}.json by hand`,
    );
  const to = save(name, set);
  if (opt('json')) return printData({ subject: name, kind: null, file: rel(to), figures: found });
  return console.log(
    `${found} figures in ${path.relative(wsRoot(), to)}, every one an estimate: name them from the vocabulary, check them against the datasheet, then cad rules check ${name}`,
  );
}

async function main() {
  const first = args[0];
  if (!first || ['--help', '-h'].includes(first)) return console.log(helpText());
  if (['--version', '-v', 'version'].includes(first))
    return console.log(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  // cad <command> --help: that command's forms and options, as cad help <command> gives them
  if (args.some((a) => a === '--help' || a === '-h'))
    return console.log(commandHelp(args.find((a) => !a.startsWith('-')) ?? first));
  given = parse(args); // (a command, an option or a value that isn't there is refused by name: lib/commands.mjs)
  if (workspace().configError) throw workspace().configError;
  const { row, pos, o } = given,
    words = row.name.split(' ').length,
    ref = pos[words];
  if (pos.length - words < (row.min ?? 0))
    throw new CadError('command.usage', `usage: cad ${row.name} ${row.usage}`.trimEnd());
  refuseThirdPart(row, pos);
  // A name that is both an assembly and an object of its project is refused by both files, whatever the command: either
  // would be read in place of the other (issue #428)
  const clash = row.clash && ref !== undefined ? nameClash(ref) : null;
  if (clash) throw clash;
  return RUN[row.name]({ cmd: row.name, o, pos, ref });
}

// A design is named <project>/<name>, two parts: of a name with a third (cad new home/a/b) the rest was dropped without
// a word, and the command went on with home/a. It is refused by name here, for every command that takes a design's
// name. A path to a design's own file (projects/home/objects/a.json, or with no .json, and for cad why with the
// variable after it: projects/home/objects/a.width) and a problem's (cad preview home/problems/arm) have more parts,
// and are read as they were; and a name whose first two parts are not plain names (../p/block) is left to the refusal
// of those
function refuseThirdPart(row, pos) {
  const named = pos[row.name === 'add' ? 2 : row.name.split(' ').length];
  if (!(row.clash || row.name === 'new') || typeof named !== 'string' || named.includes('=')) return;
  const plain = named.split(/[:@]/)[0],
    [project, name, ...more] = plain.split('/');
  if (!more.length || !isPlainName(project) || !isPlainName(name.split('.')[0])) return;
  const stem = plain.replace(/\.[^/]*$/, ''), // (without what follows the file's name: .json, .width)
    file =
      /\.(js|json)$/i.test(plain) || path.isAbsolute(plain) || [plain, stem].some((f) => fs.existsSync(`${f}.json`)),
    problem = row.name === 'preview' && /^(?:projects\/)?[^/]+\/problems\/[^/]+$/.test(plain);
  if (file || problem) return;
  throw new CadError(
    'command.usage',
    `"${named}" has too many parts: a design is named <project>/<name>, with one / (as ${project}/${name}). A path to a design's own file is taken too, as projects/<project>/objects/<name>.json`,
  );
}

// What runs each command of the table (lib/commands.mjs), by its row's name: each is given the command's name, its
// options as one object, its words (the command's first) and the first word after the command's own (ref)
const RUN = {
  new: newRun,
  coupons: couponsCommand,
  'import-kle': importKle,
  clone: ({ o, pos, ref }) =>
    cloneBoard(ref, pos[2], {
      source: o.source,
      licence: o.licence || o.license,
      force: !!o.force,
      noModels: !!o['no-models'],
    }),
  agents: agentsCommand,
  trust: trustCommand,
  rules: designCommand,
  'rules check': ({ pos }) => ruleSheets('check', pos.slice(2)),
  'rules update': ({ pos }) => ruleSheets('update', pos.slice(2)),
  'rules list': ({ pos }) => ruleSheets('list', pos.slice(2)),
  'rules find': ({ pos }) => ruleSheets('find', pos.slice(2)),
  'rules draw': ({ pos }) => ruleSheets('draw', pos.slice(2)),
  'rules draft': ({ pos }) => ruleSheets('draft', pos.slice(2)),
  values: designCommand,
  set: ({ ref }) => (isAssembly(ref) ? editFields(ref) : !ref.includes('/') ? editProject(ref) : editVariables(ref)),
  add: ({ pos }) => editAssembly(pos[1], pos[2]),
  move: ({ pos, ref }) => removeOrMove('move', ref, pos[2]),
  remove: ({ pos, ref }) => removeOrMove('remove', ref, pos[2]),
  why: ({ ref }) => explainValue(ref),
  check: designCommand,
  preview: designCommand,
  animate: designCommand,
  optimise: ({ ref }) => optimiseProblem(ref),
  export: designCommand,
  show: designCommand,
  link: designCommand,
  status: ({ ref }) => statusRun(ref),
  release: releaseRun,
  // (cad history alone: the figures written with no assembly)
  history: ({ ref }) => historyRun(ref ?? null),
  diff: ({ pos, ref }) => diffRun(locate(ref), pos[2], pos[3] || null),
  printed: ({ ref }) => printed(locate(ref)),
  machine: ({ ref }) => machineCommand('machine', ref),
  plot: ({ ref }) => machineCommand('plot', ref),
  order: ({ ref }) => platesCommand('order', ref),
  plates: ({ ref }) => platesCommand('plates', ref),
  kit: ({ ref }) => kitCommand(ref),
  list: ({ ref }) => listCommand('list', ref),
  frame: ({ ref }) => frameCommand(ref),
  beams: ({ ref }) => listCommand('beams', ref),
  wires: ({ ref }) => listCommand('wires', ref),
  // (cad measured with no assembly: --export, or a figure written as it is)
  measured: ({ ref }) => measuredCommand(ref ?? null),
  measure: measureCommand,
  match: designCommand,
  variants: ({ ref }) => variants(locate(ref)),
  compare: ({ pos, ref }) => compareVariants(locate(ref), pos[2], pos[3]),
  help: ({ ref }) => console.log(ref ? commandHelp(ref) : helpText()),
};

// cad new: a project, an assembly (--assembly) or an object, from the template; --dry-run and --json as the other edits
function newRun({ o, ref }) {
  if (o.assembly || !String(ref || '').includes('/'))
    return newCommand(ref ?? (typeof o.assembly === 'string' ? o.assembly : undefined));
  const r = newObject(ref, { dryRun: !!o['dry-run'] }),
    [project, name] = String(ref).split('/');
  return edited(r, 'new', {}, `${r.dryRun ? 'would make' : 'made'} projects/${project}/objects/${name}.{js,json}`);
}

// cad trust: this workspace may do what its cad.config.json asks (designs outside the sandbox, its own targets)
function trustCommand() {
  const what = asks();
  // --json: what it asks for, and whether it is trusted now (nothing to trust: nothing written)
  if (!what.length)
    return opt('json')
      ? printData({ asks: [], trusted: false })
      : console.log('this workspace asks for nothing outside the sandbox: nothing to trust');
  trust();
  if (opt('json')) return printData({ asks: what, trusted: true });
  return console.log(
    `trusted ${wsRoot()} for ${what.join(' and ')} (kept in your own list; a workspace that asks for more is asked again)`,
  );
}

// cad agents: the notes for AI agents, into this workspace (AGENTS.md, or a topic's note into agents/, and CLAUDE.md
// pointing at it), never written through a link; --list names the topics (lib/agents.mjs)
function agentsCommand({ o, ref }) {
  const said = agentsNotes({ topic: ref, force: !!o.force, list: !!o.list });
  // --json: what it printed, as words in the answer
  if (opt('json')) return printData({ subject: ref ?? null, kind: null, message: said });
  return console.log(said);
}

// cad import-kle: a layout from keyboard-layout-editor.com into a project's layouts/
function importKle({ o, pos, ref }) {
  const [project, name] = String(pos[2] || '').split('/');
  if (!ref || !fs.existsSync(ref) || !project || !/^[a-z][a-z0-9-]*$/.test(name || ''))
    throw new Error(
      'usage: cad import-kle <layout.json> <project>/<name> (the JSON download, or a file with its Raw data)',
    );
  // (a project that is not there is refused, naming those there are: before issue #542 the layout was written into a
  // folder with no project.json, which no other command reads)
  projectFile(project);
  const { layout, notes } = fromKLE(fs.readFileSync(ref, 'utf8'));
  const keys = layout.rows.flat().filter((k) => !k.gap).length;
  if (!keys)
    throw new Error(
      `${ref} has no keys in it, so there is no layout to import: a layout is a list of rows, each a list of keys, as [["Esc","Q"],["Tab","A"]]`,
    );
  const to = path.join(paths.project(project), 'layouts', `${name}.json`);
  checkDesign(to); // (never through a link, a dangling one included: own-files.mjs)
  if (fs.existsSync(to) && !o.force)
    throw new Error(`${path.relative(wsRoot(), to)} already exists (--force to replace it)`);
  writeDesign(to, `${JSON.stringify({ title: layout.title || name, ...layout }, null, 1)}\n`);
  console.log(`made ${path.relative(wsRoot(), to)}: ${layout.rows.length} rows, ${keys} keys`);
  for (const n of notes) console.log(`  note: ${n}`);
}

// cad measure: a model from elsewhere measured, or a beam's profile read from a model or a DXF of its section (--profile)
async function measureCommand({ o, ref }) {
  if (!ref)
    throw new Error(
      'usage: cad measure <model.stl|model.3mf> [--along x] [--at 10,50] [--line 0.6,2.5] [--rules <name> --source <url>], or cad measure <beam.stl|3mf|section.dxf> --profile <name>',
    );
  if (o.profile) {
    const { measureProfile } = await import('./profilemeasure.mjs');
    const r = await measureProfile(ref, {
      profile: o.profile,
      along: o.along,
      tol: o.tol && o.tol !== true ? o.tol : undefined,
      source: o.source,
      licence: o.licence || o.license,
      force: !!o.force,
      pictures: !o['no-pictures'],
      quiet: !!o.json,
    });
    // --json: what it found (each slot and bore, the slot families) and the files it wrote; the section's outline is
    // in the file it names, rules/outlines/<name>.json
    if (o.json)
      return printData({
        subject: ref,
        kind: null,
        profile: r.name,
        features: r.features,
        groups: r.groups,
        files: r.files.map(rel),
      });
    return;
  }
  if (/\.dxf$/i.test(ref))
    throw new Error(
      "a DXF is a drawing of a section, not a model: cad measure <section.dxf> --profile <name> reads a beam's profile from it",
    );
  const list = (k) =>
    o[k] && o[k] !== true
      ? String(o[k])
          .split(k === 'line' ? ';' : ',')
          .filter(Boolean)
      : [];
  const r = await measure(ref, {
    along: o.along,
    at: list('at'),
    line: list('line'),
    rules: o.rules,
    source: o.source,
    licence: o.licence || o.license,
    force: !!o.force,
    pictures: !o['no-pictures'],
    quiet: !!o.json,
  });
  // --json: the report as data, its files by their paths in the workspace
  if (o.json)
    printData({
      subject: ref,
      kind: null,
      ...r,
      drawing: r.drawing && rel(r.drawing),
      rules: r.rules && { ...r.rules, file: rel(r.rules.file) },
    });
}

// The commands that build a design, an object or an assembly, and do what they do with it: check, preview, export,
// show, link, animate, match, values and rules (an object's); an assembly's go to assembly()
async function designCommand({ cmd, pos, ref }) {
  // A problem file's preview: its result drawn, and its run to watch again (or live, with --watch)
  const problemRef = /^(?:projects[\\/])?([^\\/]+)[\\/]problems[\\/]([^\\/:]+?)(?:\.json)?(:[^\\/]+)?$/.exec(ref || '');
  if (cmd === 'preview' && problemRef)
    return await optimiseProblem(`${problemRef[1]}/${problemRef[2]}${problemRef[3] || ''}`, { preview: true });
  if (isAssembly(ref)) return assembly(cmd, ref);
  const [base, at] = ref.split('@');
  const d = at ? materialise(locate(base), at) : locate(ref),
    set = sets();
  // A check reads the files against their schemas first: a broken .json is said as that, before a build fails on it
  if (cmd === 'check' && !at && fs.existsSync(d.json)) {
    const bad = fileFindings(d, readJson(d.json), { rules: false }).filter((f) => f.level === 'fail'); // (readJson: broken JSON is named with its file; the problems it reads too, before a build reads them: #523)
    if (bad.length) {
      say(`${d.project}/${d.name}`);
      report(bad, { object: `${d.project}/${d.name}` });
      process.exitCode = 1;
      return;
    }
  }
  if (cmd === 'match') matchTol(); // (a --tol that is no distance is refused before anything is built)
  // (cad animate too, with --progress: a mechanism's build works out every state, which can take minutes, issue #542)
  if (cmd === 'check' || cmd === 'animate') showProgress({ stage: 'step', text: `building ${d.name}` });
  const b = opt('part') ? pick(await build(d, set), { part: opt('part') }) : await build(d, set);
  if (cmd === 'check')
    showProgress({ stage: 'step', text: `checking ${d.name}: how it prints, its fixings and analyses` });
  const tag = `${d.variant ? `-${d.variant}` : ''}${suffix(set)}${opt('part') ? `-${opt('part')}` : ''}`; // in file names
  const title = `${b.object.title || b.object.name}${d.variant ? ` (${d.variant})` : ''}`,
    version = b.object.version || '0.0.0';

  if (b.circuit && ['check', 'preview', 'export'].includes(cmd)) return board(cmd, d, b, { title, version, tag });

  if (cmd === 'match') {
    const file = pos[2];
    if (!file || file.startsWith('--'))
      throw new Error(`usage: cad match ${ref} <model.stl|model.3mf> [--tol 0.2] [--place "rz90 t1,2,3"]`);
    const tol = matchTol() ?? printer(b, d).fit ?? 0.2;
    const r = await match(b, d, file, {
      place: opt('place'),
      tol,
      samples: Number(opt('samples')) || 20000,
      at: opt('at') ? String(opt('at')).split(',') : [],
      title: `${title} ${version}`,
      tag,
      pictures: !opt('no-pictures'),
      quiet: !!opt('json'),
    });
    // --json: the report as data, exit 1 as with words when the design is outside the tolerance
    if (opt('json'))
      printData({ subject: `${d.project}/${d.name}`, kind: 'object', version, ...r, pictures: r.pictures.map(rel) });
    process.exitCode = r.ok ? 0 : 1;
    return;
  }

  if (cmd === 'values') {
    const list = valuesOf(b, positional().slice(2));
    if (opt('json')) return console.log(JSON.stringify({ object: `${d.project}/${d.name}`, values: list }, null, 2));
    for (const v of list)
      console.log(`${v.name.padEnd(18)} ${`${fmt(v.value)} ${v.unit}`.padEnd(14)} ${v.expr ? `= ${v.expr}` : ''}`);
    return;
  }

  if (cmd === 'rules') {
    const read = readByDesign(b);
    if (opt('json'))
      return console.log(
        JSON.stringify(
          {
            object: `${d.project}/${d.name}`,
            // every variable and rule of its sets, each with whether the design reads it
            variables: b.entries.map((e) => ({
              name: e.name,
              value: e.value,
              unit: e.unit || null,
              expr: e.expr || null,
              rule: e.rule || null,
              ...(e.source ? { source: e.source, kind: e.kind || null } : {}),
              ...(e.printer ? { printer: e.printer } : {}), // (the printer that printer.<rule> stands for)
              read: read.has(e.name),
            })),
          },
          null,
          2,
        ),
      );
    // the design's own variables and the rules it reads; the rest of its sets only with --all (issue #428)
    const all = !!opt('all'),
      shown = b.entries.filter((e) => all || read.has(e.name)),
      left = b.entries.length - shown.length;
    for (const e of shown)
      console.log(
        `${shownName(e).padEnd(18)} ${`${fmt(e.value)} ${e.unit || ''}`.padEnd(14)} ${e.expr ? `= ${e.expr}  ` : ''}${e.rule || ''}${e.source ? `  [${e.kind ? `${e.kind}: ` : ''}${e.source}]` : ''}${e.set ? '  (set)' : ''}`,
      );
    if (left) {
      const from = [
        ...new Set(
          b.entries.filter((e) => !read.has(e.name)).map((e) => shownName({ ...e, name: e.name.split('.')[0] })),
        ),
      ];
      const named = from.length > 1 ? `${from.slice(0, -1).join(', ')} and ${from.at(-1)}` : from[0];
      console.log(
        `(${left} more rule${left === 1 ? '' : 's'} of ${named} that ${d.name} doesn't read: npx cad rules ${ref} --all lists every one. The checks read some of them, such as the printer's bed)`,
      );
    }
    return;
  }

  if (cmd === 'check') {
    say(`${title} ${version}${Object.keys(set).length ? ` (${suffix(set).slice(1)})` : ''}`);
    const { about, findings } = await checkObject(d, b, { set, tag }); // (lib/check.mjs: one list, for any program)
    // the first time a design uses a topic whose notes for agents the workspace lacks, the command that writes them
    findings.push(...topicHints(topicsOf({ object: b.object, source: fs.readFileSync(d.js, 'utf8') })));
    const failed = report(findings, about, {
      after: [
        ...(b.object.orientation ? [`  orientation: ${b.object.orientation}`] : []),
        ...(b.parts.length > 1
          ? [`  parts: ${b.parts.map((p) => `${p.name}${p.role === 'support' ? ' (support)' : ''}`).join(', ')}`]
          : []),
      ],
    });
    process.exitCode = failed ? 1 : 0;
    return;
  }

  if (cmd === 'animate') {
    if (!b.mechanism)
      throw new Error(
        `${d.project}/${d.name} isn't a lamina mechanism: cad animate plays the sequence of one made with flexures.lamina()`,
      );
    // The mechanism's own checks that fail are said before the files, which stay the last lines, and the command ends
    // with exit 1: the sequence is still drawn, as it shows what the mechanism does (before issue #542 a mechanism
    // that failed its checks was animated without a word of them)
    const failed = (b.mechanism.findings || []).filter((x) => x.level === 'fail');
    if (failed.length) {
      const count = failed.length === 1 ? 'one of its own checks fails' : `${failed.length} of its own checks fail`;
      endProgress();
      console.log(`${ref}: ${count} (cad check ${ref} says them all); its sequence is drawn as it is`);
      for (const x of failed) console.log(`  ✗ ${x.text}`);
      process.exitCode = 1;
    }
    showProgress({ stage: 'step', text: `drawing ${d.name}'s sequence` });
    const out = paths.preview(d.project, `${d.name}${tag}-sequence.svg`);
    writeOutput(
      out,
      (await import('./animate.mjs')).sequenceSvg(b.mechanism, {
        title: `${title} ${version}: ${(b.mechanism.sequence || []).join(', ')}`,
      }),
    );
    // and the sequence as data (shapes, forces, energies, strains each frame), with a page that plays it
    const { playerData, playerHtml } = await import('./player.mjs'),
      data = playerData(b.mechanism, { title, version, object: `${d.project}/${d.name}` });
    const json = paths.preview(d.project, `${d.name}${tag}-sequence.json`),
      html = paths.preview(d.project, `${d.name}${tag}-player.html`);
    writeOutput(json, JSON.stringify(data));
    writeOutput(html, playerHtml(data));
    endProgress();
    console.log(out);
    console.log(json);
    return console.log(html);
  }

  if (cmd === 'preview') {
    const out = paths.preview(d.project, `${d.name}${tag}${opt('explode') ? '-exploded' : ''}.png`);
    const size = (await import('@rulecad/printcheck'))
      .bounds(b.triangles)
      .size.map((n) => fmt(n))
      .join(' × ');
    const parts =
      b.parts.length > 1
        ? ` · ${b.parts.map((p) => (p.role === 'support' ? `${p.label} (faint)` : p.label)).join(', ')}`
        : '';
    await preview(b.parts, {
      title: `${title} ${version}${opt('part') ? `: ${b.parts[0].label}` : ''}`,
      meta: [`${size} mm`, b.object.material].filter(Boolean).join(' · ') + parts,
      out,
      explode: !!opt('explode'),
    });
    // --json: the picture it drew, by its path in the workspace
    if (opt('json'))
      return printData({ subject: `${d.project}/${d.name}`, kind: 'object', version, files: [rel(out)] });
    return console.log(out);
  }

  if (cmd === 'export') {
    const asStl = !!opt('stl'),
      out = paths.exports(d.project, `${d.name}@${version}${tag}.${asStl ? 'stl' : '3mf'}`);
    const fil = filaments(d.project); // one object, a part per part, each in its filament
    const name = `${d.name}${d.variant ? ` ${d.variant}` : ''}`;
    writeOutput(
      out,
      asStl
        ? stlFile(
            b.parts.map((p) => p.triangles),
            { name: `${d.project}/${name} ${version}` },
          ) // (one mesh, where it is drawn: a slicer puts an STL on its bed itself)
        : await threemf(
            [
              {
                name,
                parts: b.parts.map((p) => ({ name: p.label, triangles: p.triangles, slot: slotOf(fil, p.filament) })),
              },
            ],
            { material: printMaterial(d.project, b.object.material), bed: printBed(d.project) },
          ),
    );
    const notes = asStl ? stlNotes(b.parts) : filamentNotes(b.parts, fil);
    if (opt('open')) openInSlicer(out);
    if (opt('json'))
      return console.log(
        JSON.stringify(
          answer({ object: `${d.project}/${d.name}`, version, file: path.relative(wsRoot(), out), findings: notes }),
          null,
          2,
        ),
      ); // (one object: the file is in it, not a line after)
    report(notes);
    return console.log(out);
  }

  if (cmd === 'link')
    return await printLinks(await objectLink(d, b, set, { noRules: !!opt('no-rules'), target: linkTarget() }));

  if (cmd === 'show') {
    const light = b.object.mirror && !opt('part') ? await build(d, set, { mirror: true }) : b; // the object's mirror settings
    const shown = pick(light, { forMirror: true }); // the design itself, not what holds it up while printing, nor fine detail
    // The rules card: the variables marked show, one line each
    const items = b.entries
      .filter((e) => e.show)
      .slice(0, 6)
      .map((e) => `${e.label || e.name} ${fmt(e.value)} ${e.unit || ''}${e.set ? ' (set)' : ''}`.trim());
    await (
      await target('show')
    )({
      title: `${title} ${version}`,
      ttl: opt('ttl') || '10m',
      mesh: { polygons: shown.polygons },
      card: { title: `${title} rules`, items },
    });
    return await printLinks(await objectLink(d, b, set, { noRules: !!opt('no-rules'), target: linkTarget() }));
  }

  throw new Error(`cad ${cmd} doesn't work on an object`); // (no row sends another command here: RUN)
}

// ---------- boards ----------
// A circuit board (engine pcb): its checks are the board's (design rules, the fab's limits, the matrix), its preview is
// drawn from above as well as in 3D, and its export is the fab's zip plus KiCad's files, not a print file.
// cad set <project>/<object> name=value … [--unit mm] [--rule "…"] [--label "…"] [--new]: change (or add) variables,
// keeping the file's layout; refused if the variables wouldn't resolve
async function editVariables(ref) {
  const pairs = positional().slice(2);
  if (!ref || !pairs.length || pairs.some((p) => !p.includes('=')))
    throw new Error(
      'usage: cad set <project>/<object> name=value [name=value …] [--unit mm] [--rule "why"] [--label "Label"] [--new]',
    );
  const extra = Object.fromEntries(
    ['unit', 'rule', 'label'].filter((k) => typeof opt(k) === 'string').map((k) => [k, opt(k)]),
  );
  if (pairs.length > 1 && (extra.rule || extra.label))
    throw new Error(
      `--${extra.rule ? 'rule' : 'label'} describes one variable: set ${pairs.map((p) => p.split('=')[0]).join(' and ')} one at a time`,
    );
  // each value read by its variable's kind: text stays as typed (a legend 007), a number where the variable is one
  const vars = readObject(locate(ref)).variables || {};
  const changes = Object.fromEntries(
    pairs.map((p) => {
      const i = p.indexOf('='),
        name = p.slice(0, i).trim();
      return [
        name,
        { value: valueFor(Object.hasOwn(vars, name) ? vars[name] : undefined, p.slice(i + 1).trim()), ...extra },
      ];
    }),
  );
  const r = await setVariables(ref, changes, { create: !!opt('new'), dryRun: !!opt('dry-run') });
  // the answer every edit gives (edited): its file by its path in the workspace, each change, the checks; and, kept a
  // release beside them, the names it changed (issue #505)
  edited(
    r,
    'set',
    { changed: r.changed },
    `${r.dryRun ? 'would set' : 'set'} ${r.changed.join(', ')} in ${rel(r.file)}`,
  );
}

// cad add item --object tray --set legend=007: each value read by the object's variable's kind, as cad set reads it
// (text stays as typed); an object that can't be read yet leaves the values as parseValue reads them
// (for an item that is an assembly, <item>.<variable>: by the variable of the object inside it)
function itemSet(ref) {
  if (typeof opt('assembly') === 'string')
    return Object.fromEntries(
      Object.entries(sets()).map(([k, v]) => {
        const name = opt('assembly'),
          d = k.includes('.')
            ? variableInside(ref.split('/')[0], name, k, `--set ${k}`, {}, { releases: false })
            : undefined; // (cad add says how such a name is written)
        return [k, valueFor(d ?? undefined, v)];
      }),
    );
  let vars = {};
  try {
    if (typeof opt('object') === 'string')
      vars = readObject(locateIn(ref.split('/')[0], String(opt('object')).split(/[:@]/)[0])).variables || {};
  } catch {
    // (no such object: cad add names it when it checks the item)
  }
  return Object.fromEntries(
    Object.entries(sets()).map(([k, v]) => [k, valueFor(Object.hasOwn(vars, k) ? vars[k] : undefined, v)]),
  );
}

// cad add fit|joint|item|loop|pose|fasten|join <project>/<assembly> --key value …: add to an assembly, keeping its layout
async function editAssembly(what, ref) {
  const list = (k) =>
    typeof opt(k) === 'string'
      ? opt(k)
          .split(',')
          .map((x) => parseValue(x.trim()))
      : undefined;
  const pick = (keys) =>
    Object.fromEntries(
      keys
        .map((k) => [k, typeof opt(k) === 'string' ? parseValue(opt(k)) : undefined])
        .filter(([, v]) => v !== undefined),
    );
  const text = (keys) =>
    Object.fromEntries(keys.filter((k) => typeof opt(k) === 'string').map((k) => [k, String(opt(k))]));
  // (an item's at is a point, 1,2,3, or an address on a beam: --at x1.top@50%)
  const at = () =>
    typeof opt('at') !== 'string'
      ? {}
      : /^[a-z][\w-]*\./i.test(opt('at'))
        ? { at: String(opt('at')) }
        : { at: list('at') };
  let entry;
  if (what === 'fit')
    entry = {
      ...text(['a', 'b']),
      ...pick(['min', 'max']),
      ...(list('poses') ? { poses: list('poses').map(String) } : {}),
      ...text(['note', 'label']),
    };
  else if (what === 'joint')
    entry = {
      ...text(['id', 'type', 'parent', 'child', 'label', 'follow']),
      ...pick(['min', 'max', 'value', 'ratio']),
    };
  else if (what === 'beam') {
    if (typeof opt('profile') !== 'string')
      throw new Error(
        'usage: cad add beam <project>/<assembly> --id x1 --profile 2020-misumi-hfs5 --from 0,0,0 --to 300,0,0 [--roll 90] [--length 300] [--material al6063-t5], or --length 300 --at 0,0,0 --rotate 0,90,0',
      );
    entry = {
      ...text(['id']),
      beam: { profile: String(opt('profile')), ...pick(['length']), ...text(['material']) },
      ...(list('from') ? { from: list('from') } : {}),
      ...(list('to') ? { to: list('to') } : {}),
      ...pick(['roll']),
      ...at(),
      ...(list('rotate') ? { rotate: list('rotate') } : {}),
    };
  } else if (what === 'item')
    entry = {
      ...text(['id', 'object', 'assembly', 'variant']),
      ...at(),
      ...(list('rotate') ? { rotate: list('rotate') } : {}),
      ...(typeof opt('set') === 'string' ? { set: itemSet(ref) } : {}),
    };
  else if (what === 'loop') entry = text(['a', 'b', 'label']);
  else if (what === 'fasten' && opt('from-fits')) {
    // a holes fit and a fit that fastens, put as one fasten
    const s = await buildAssembly(ref),
      { fastenFromFits } = await import('./fasten.mjs');
    const r = fastenFromFitsEdit(ref, fastenFromFits(s), {
      screw: typeof opt('screw') === 'string' ? opt('screw') : undefined,
      dryRun: !!opt('dry-run'),
    });
    if (opt('json')) return console.log(JSON.stringify(answer({ subject: ref, kind: 'assembly', ...r, findings: [] })));
    if (r.dryRun) console.log('dry run, nothing written:');
    for (const x of r.added)
      console.log(
        `${r.dryRun ? 'would add' : 'added'} a fasten to ${rel(r.file)} in place of its holes fit and its fit that fastens: ${JSON.stringify(x)}`,
      );
    return console.log(`check its screws: cad check ${ref}`);
  } else if (what === 'fasten') {
    // --screw "M3 cap" --through bracket --into base --at bracket.h1,bracket.h2 | --holes bracket.body [--nut [hex] --washer --length 12 --torque 0.5 --note …]
    const names = (k) =>
      typeof opt(k) === 'string'
        ? opt(k)
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : undefined;
    entry = {
      ...text(['screw']),
      through: names('through') ?? [],
      ...text(['into']),
      ...(names('at') ? { at: names('at') } : {}),
      ...text(['holes']),
      ...(opt('nut') ? { nut: opt('nut') === true ? true : String(opt('nut')) } : {}),
      ...(opt('washer') ? { washer: true } : {}),
      ...pick(['length', 'torque']),
      ...text(['note']),
    };
  } else if (what === 'join') entry = text(['kind', 'a', 'b', 'fitting', 'screw', 'note']);
  else if (what === 'pose') {
    // its name by --name, or by id= as other entries take theirs (a joint is never called id)
    const all = positional().slice(3),
      ids = all.filter((p) => /^id=/.test(p)),
      pairs = all.filter((p) => !/^id=/.test(p));
    if (ids.length + (typeof opt('name') === 'string' ? 1 : 0) > 1)
      throw new Error(
        `give the pose's name once: --name open or id=open (got ${[typeof opt('name') === 'string' ? `--name ${opt('name')}` : null, ...ids].filter(Boolean).join(' and ')})`,
      );
    const poseName = typeof opt('name') === 'string' ? opt('name') : ids.length ? ids[0].slice('id='.length) : '';
    // (a joint with no value, or a value with no joint, is refused by name: "j9" alone ended in an error of Node's)
    const odd = pairs.find((p) => !/^[^=]+=./.test(p));
    if (odd)
      throw new CadError(
        'command.usage',
        `cad add pose: "${odd}" isn't joint=value. Give each joint the pose moves with its value, as hinge=90 (usage: cad add pose <project>/<assembly> --name open hinge=90 [joint=value …])`,
      );
    if (!poseName || !pairs.length)
      throw new Error(
        'usage: cad add pose <project>/<assembly> --name open hinge=90 [joint=value …] (or id=open for --name)',
      );
    entry = {
      name: poseName,
      values: Object.fromEntries(
        pairs.map((p) => {
          const [k, v] = p.split('=');
          return [k.trim(), v.includes(',') ? v.split(',').map(parseValue) : parseValue(v)];
        }),
      ),
    };
  } else if (what === 'load') entry = { ...text(['joint']), ...pick(['mass', 'torque']), ...at(), ...text(['note']) };
  else if (what === 'guide' || what === 'wire') entry = { ...text(['id', 'kind', 'note']) };
  else
    throw new Error(
      'usage: cad add fit|joint|item|beam|loop|pose|fasten|join|guide|load|wire <project>/<assembly> --key value … [field=value …]',
    );
  // field=value pairs, for any field (nested by dots: motor.model=nema17), over the options
  if (what !== 'pose')
    for (const [k, v] of pairsOf(positional().slice(3), 'cad add')) {
      const keys = k.split('.');
      let o = entry;
      for (const x of keys.slice(0, -1)) o = o[x] ??= {};
      o[keys.at(-1)] = v;
    }
  const r = addToAssembly(ref, what === 'beam' ? 'item' : what, entry, { dryRun: !!opt('dry-run') });
  edited(
    r,
    'add',
    { added: entry },
    `${opt('dry-run') ? 'would add' : 'added'} ${/^[aeiou]/.test(what) ? 'an' : 'a'} ${what} to ${rel(r.file)} (${r.changes[0].path})`,
  );
}

// name=value pairs from the command line, each value as cad set takes it; refused by name where one has no =
function pairsOf(list, what) {
  const bad = list.find((p) => !p.includes('='));
  if (bad) throw new Error(`${what}: "${bad}" isn't field=value`);
  return list.map((p) => {
    const i = p.indexOf('=');
    return [p.slice(0, i).trim(), parseSetting(p.slice(i + 1))];
  });
}
const rel = (f) => path.relative(wsRoot(), f).split(path.sep).join('/');
const shownValue = (v) =>
  v === undefined
    ? 'nothing'
    : JSON.stringify(v).length > 70
      ? `${JSON.stringify(v).slice(0, 67)}...`
      : JSON.stringify(v);
// What an edit did, as words or as data (--json): its changes, then its checks
function edited(r, command, extra = {}, head = null) {
  if (opt('json'))
    return console.log(
      JSON.stringify(
        answer({
          command,
          // (by the file it edits: an assembly cad new has not written yet is one all the same)
          kind: /(^|\/)assemblies\//.test(rel(r.file))
            ? 'assembly'
            : /(^|\/)objects\//.test(rel(r.file))
              ? 'object'
              : 'project',
          file: rel(r.file),
          written: r.written,
          ...(r.dryRun ? { dryRun: true } : {}),
          ...(r.made ? { made: r.made.map(rel) } : {}),
          ...extra,
          changes: r.changes,
          findings: r.findings,
        }),
        null,
        2,
      ),
    );
  const verb = { set: 'set', add: 'added', remove: 'removed', make: 'made' },
    would = r.dryRun ? 'would be ' : '';
  console.log(
    `${r.dryRun ? 'dry run, nothing written: ' : ''}${head ?? `${rel(r.file)}${r.dryRun || r.written ? '' : ' (no change)'}`}`,
  );
  if (!head)
    for (const c of r.changes)
      console.log(
        `  ${would}${verb[c.op]} ${c.path}${c.op === 'set' ? `: ${shownValue(c.before)} → ${shownValue(c.after)}` : c.op === 'add' ? `: ${shownValue(c.after)}` : c.because ? ` (it ${c.because})` : ''}`,
      );
  report(r.findings);
}

// cad new <project> [--title --description --material --printer], cad new <project>/<assembly> --assembly [--frame ...]
async function newCommand(ref) {
  const dryRun = !!opt('dry-run'),
    str = (k) => (typeof opt(k) === 'string' ? opt(k) : undefined);
  if (!ref)
    throw new Error('usage: cad new <project>/<object>, cad new <project>, or cad new <project>/<assembly> --assembly');
  if (!ref.includes('/'))
    return edited(
      newProject(ref, {
        title: str('title'),
        description: str('description'),
        material: str('material'),
        printer: str('printer'),
        dryRun,
      }),
      'new',
    );
  let frame;
  // the frame's options go with --frame, and a join's fitting and screw with --join: none is dropped unsaid
  const FRAME_OPTS = ['inside', 'outside', 'profile', 'join', 'fitting', 'screw', 'estimate', 'feet', 'caps'],
    loose = FRAME_OPTS.filter((k) => opt(k) !== undefined);
  if (!opt('frame') && loose.length)
    throw new Error(
      `--${loose.join(', --')} ${loose.length === 1 ? 'is a frame option' : 'are frame options'}: give --frame box|portal|table|gantry|shelf with ${loose.length === 1 ? 'it' : 'them'}, or set the fields after with cad set ${ref} frame.<field>=…`,
    );
  const how = ['fitting', 'screw', 'estimate'].filter((k) => opt(k) !== undefined);
  if (opt('frame') && !str('join') && how.length)
    throw new Error(
      `--${how.join(' and --')} ${how.length > 1 ? 'say' : 'says'} how the join is made: give the join's kind with ${how.length > 1 ? 'them' : 'it'}, as --join blind`,
    );
  if (opt('frame')) {
    // a size is numbers in mm, one for each of the frame's sides, as 300,300,350
    const nums = (k) => {
      if (opt(k) === undefined) return undefined;
      const v = str(k)
        ?.split(',')
        .map((x) => parseValue(x.trim()));
      if (!v?.length || !v.every((x) => typeof x === 'number' && Number.isFinite(x)))
        throw new Error(
          `--${k} is numbers in mm, the frame's width, depth and height, as --${k} 300,300,350 (a portal's width and height, as 500,400) (got ${JSON.stringify(opt(k))})`,
        );
      return v;
    };
    const join =
      str('join') && how.length
        ? {
            kind: str('join'),
            ...(str('fitting') ? { fitting: str('fitting') } : {}),
            ...(str('screw') ? { screw: str('screw') } : {}),
            ...(opt('estimate') ? { estimate: true } : {}),
          }
        : str('join');
    frame = Object.fromEntries(
      Object.entries({
        kind: str('frame'),
        inside: nums('inside'),
        outside: nums('outside'),
        profile: str('profile'),
        join,
        feet: str('feet'),
        caps: str('caps') != null ? parseSetting(str('caps')) : undefined,
      }).filter(([, v]) => v !== undefined),
    );
    if (opt('frame') === true || !frame.profile || (!frame.inside && !frame.outside))
      throw new Error(
        'usage: cad new <project>/<assembly> --assembly --frame box|portal|table|gantry|shelf --inside 300,300,350 (or --outside) --profile <set> [--join blind] [--feet levelling]',
      );
  }
  edited(
    newAssembly(ref, {
      title: str('title'),
      kind: str('kind'),
      description: str('description'),
      frame,
      fields: Object.fromEntries(pairsOf(positional().slice(2), 'cad new')),
      project: { material: str('material'), printer: str('printer') },
      dryRun,
    }),
    'new',
  );
}

// cad set <project>/<assembly> <address>=<value> …
function editFields(ref) {
  const pairs = pairsOf(positional().slice(2), 'cad set');
  if (!pairs.length)
    throw new Error(
      `usage: cad set ${ref} <address>=<value> … (x1.at=[0,0,20], joins.0.kind=bracket, frame.join.fitting=printed)`,
    );
  edited(setInAssembly(ref, Object.fromEntries(pairs), { dryRun: !!opt('dry-run') }), 'set');
}
// cad set <project> field=value …
function editProject(project) {
  const pairs = pairsOf(positional().slice(2), 'cad set');
  if (!pairs.length) throw new Error(`usage: cad set ${project} material=PETG printer=x1c title="…"`);
  edited(setProject(project, Object.fromEntries(pairs), { dryRun: !!opt('dry-run') }), 'set');
}
// Whether <project>/<object> names an object of the workspace (its .json and .js), as locate finds it
const objectThere = (ref) => {
  try {
    return !!locate(ref);
  } catch {
    return false;
  }
};
// cad remove <project>/<assembly> <address> [--with-refs], cad remove <project>/<object> <variable>, cad move <project>/<assembly> <id> --at | --to [--rotate]
async function removeOrMove(cmd, ref, what) {
  // a variable of an object: cad remove <project>/<object> <variable>
  if (cmd === 'remove' && what && ref?.includes('/') && !isAssembly(ref) && objectThere(ref))
    return edited(await removeVariable(ref, what, { dryRun: !!opt('dry-run') }), 'remove');
  if (!what || !isAssembly(ref))
    throw new Error(
      `usage: cad ${cmd} ${commandRow([cmd]).usage}${ref && !isAssembly(ref) ? ` (there is no ${cmd === 'remove' ? 'assembly or object' : 'assembly'} ${ref})` : ''}`,
    );
  if (cmd === 'remove')
    return edited(removeFromAssembly(ref, what, { withRefs: !!opt('with-refs'), dryRun: !!opt('dry-run') }), 'remove');
  const list = (k) =>
    typeof opt(k) === 'string'
      ? opt(k)
          .split(',')
          .map((x) => parseValue(x.trim()))
      : undefined;
  const at = typeof opt('at') !== 'string' ? undefined : opt('at').includes(',') ? list('at') : parseValue(opt('at'));
  edited(
    moveInAssembly(ref, what, {
      at,
      to: typeof opt('to') === 'string' ? opt('to') : undefined,
      rotate: list('rotate'),
      dryRun: !!opt('dry-run'),
    }),
    'move',
  );
}

// --depth N: how many levels of what a value reads cad why explains; 0 is the value alone, and with no --depth it is
// why()'s own. Anything but a whole number, 0 or more, is refused: 0 and a word both printed the whole tree before
function depthAsked() {
  const d = opt('depth');
  if (d === undefined) return undefined;
  if (!/^\d+$/.test(String(d)))
    throw new CadError(
      'option.value',
      `--depth takes a whole number of levels, 0 (the value alone) or more (got "${d}")`,
    );
  return Number(d);
}

// A name as cad why and cad rules show it: printer.<rule> with the printer it stands for, "printer.line (x1c)"
const shownName = (e) => (e.printer ? `${e.name} (${e.printer})` : e.name);

// cad why <project>/<object>.<name>: the value, and what it reads, down to the rules (estimates marked)
async function explainValue(ref) {
  const m = /^([^/]+\/[^.]+)\.(.+)$/.exec(ref || '');
  if (!m)
    throw new Error(
      'usage: cad why <project>/<object>.<variable> (or .<set>.<rule>), e.g. cad why keyboard/case.depth',
    );
  const tree = await why(m[1], m[2], { depth: depthAsked() });
  if (opt('json')) return console.log(JSON.stringify(tree, null, 2));
  const line = (n, pad) => {
    const about = n.kind ? `  [${n.kind === 'estimate' ? 'ESTIMATE' : n.kind}${n.source ? `: ${n.source}` : ''}]` : '';
    const where = n.via ? `  (${n.object})` : '';
    console.log(
      `${pad}${shownName(n)} = ${fmt(n.value)}${n.unit ? ` ${n.unit}` : ''}${n.expr ? `  = ${n.expr}` : ''}${where}${n.seen ? '  (above)' : ''}${about}`,
    );
    if (!n.seen && n.rule && !pad) console.log(`  ${n.rule}`);
    if (n.problem) {
      // the result a problem variable picks, and what it is made from
      const q = n.problem,
        vals = Object.entries(q.variables);
      console.log(
        `${pad}  optimised from ${q.file}: ${q.title}, ${q.material}${
          q.set
            ? `, with ${Object.entries(q.set)
                .map(([k, v]) => `${k} = ${v}`)
                .join(', ')}`
            : ''
        }`,
      );
      console.log(`${pad}  rule sets: ${q.uses.join(', ')}`);
      if (vals.length)
        console.log(
          `${pad}  its values: ${vals.map(([k, v]) => `${k} = ${typeof v === 'number' ? fmt(v) : v}`).join(', ')}`,
        );
      if (q.parts.length) console.log(`${pad}  parts read: ${q.parts.join(', ')}`);
      if (q.assembly) {
        const A = q.assembly,
          bits = [
            ...(A.joints.length
              ? [`joints read: ${A.joints.map((j) => `${j.joint} at (${j.at.map(fmt).join(', ')})`).join(', ')}`]
              : []),
            ...(A.sweeps.length
              ? [
                  `swept: ${A.sweeps.map((w) => `${w.sweep} through ${w.through}, ${fmt(w.from)} to ${fmt(w.to)} in ${w.steps} steps`).join(', ')}`,
                ]
              : []),
          ];
        console.log(
          `${pad}  in the assembly ${A.name}, item ${A.item}${A.pose ? `, pose ${A.pose}` : ''}${bits.length ? `: ${bits.join('; ')}` : ''}`,
        );
      }
      if (q.anchors.length)
        console.log(
          `${pad}  anchors read: ${q.anchors.map((a) => `${a.anchor} at (${a.at.map(fmt).join(', ')})`).join(', ')}`,
        );
      console.log(`${pad}  filter ${fmt(q.filter.value)} mm: ${q.filter.from}`);
      console.log(
        `${pad}  ${q.made ? `kept in ${q.densities}` : `not made yet (cad optimise ${n.object.split('/')[0]}/${q.problem}); it will be kept in ${q.densities}`}: made again only when one of these, or the solver, changes`,
      );
    }
    for (const c of n.reads || []) line(c, `${pad}  `);
  };
  line(tree, '');
}

async function board(cmd, d, b, { title, version, tag }) {
  const pcb = await pcbEngine(),
    name = `${d.name}@${version}${tag}`;
  if (cmd === 'check') {
    say(`${title} ${version}`);
    // (lib/check.mjs: a board's findings are put together where an object's are, so it gets the same warnings)
    const { about, findings } = await checkObject(d, b);
    findings.push(...topicHints(topicsOf({ object: b.object, source: fs.readFileSync(d.js, 'utf8') }))); // (as an object's check)
    const failed = report(
      findings,
      { kind: 'board', ...about },
      { after: b.object.orientation ? [`  ${b.object.orientation}`] : [] },
    );
    process.exitCode = failed ? 1 : 0;
    return;
  }
  if (cmd === 'preview') {
    // (@rulecad/pcb writes each picture itself: made outside the workspace, then put in place, never through a link)
    const top = await madeElsewhere(paths.preview(d.project, `${d.name}${tag}-pcb.png`), (f) => pcb.png(b.circuit, f));
    const sch = await madeElsewhere(paths.preview(d.project, `${d.name}${tag}-schematic.png`), (f) =>
      pcb.schematicPng(b.circuit, f),
    );
    const size = (await import('@rulecad/printcheck'))
      .bounds(b.triangles)
      .size.map((n) => fmt(n))
      .join(' × ');
    const out = paths.preview(d.project, `${d.name}${tag}.png`);
    await preview(b.parts, { title: `${title} ${version}`, meta: `${size} mm · a circuit board`, out, explode: false });
    if (opt('json'))
      return printData({ subject: `${d.project}/${d.name}`, kind: 'board', version, files: [top, sch, out].map(rel) });
    return console.log(`${top}\n${sch}\n${out}`);
  }
  // export: exports/<project>/<name>-fab.zip (Gerbers, drills, BOM, placement: upload it to JLCPCB as it is), KiCad's
  // board and schematic beside it, and the matrix for firmware
  const dir = paths.exports(d.project),
    { zip: zipOf } = await import('@rulecad/model-link');
  const fab = await pcb.fabFiles(b.circuit, d.name, { source: b.source }),
    zip = path.join(dir, `${name}-fab.zip`);
  writeOutput(zip, await zipOf(Object.entries(fab)));
  const written = [zip];
  for (const [f, t] of Object.entries(await pcb.kicadFiles(b.circuit, name, { source: b.source }))) {
    writeOutput(path.join(dir, f), t);
    written.push(path.join(dir, f));
  }
  if (b.matrix) {
    const f = path.join(dir, `${name}-matrix.json`);
    writeOutput(f, JSON.stringify(b.matrix, null, 2) + '\n');
    written.push(f);
  }
  const done = [
    {
      level: 'pass',
      text: `fab zip: ${Object.keys(fab).length} files (${Object.keys(fab).filter((f) => !/\.(csv|DRL)$/.test(f)).length} Gerber layers, 2 drill files, BOM, placement)`,
    },
  ];
  if (opt('json'))
    return console.log(
      JSON.stringify(
        answer({
          kind: 'board',
          object: `${d.project}/${d.name}`,
          version,
          files: written.map((f) => path.relative(wsRoot(), f)),
          findings: done,
        }),
        null,
        2,
      ),
    );
  report(done);
  for (const f of written) console.log(f);
}

// ---------- assemblies ----------
async function assembly(cmd, ref) {
  const pose = typeof opt('pose') === 'string' ? opt('pose') : undefined;
  // A check reads the file against its schema first, and each id in it once: a mistake that would stop the build
  // (stopsBuild: anything but a key the schema does not list) is said as the findings that name its file and field,
  // before the build would fail on it (issue #523; any other command is refused by the build). A key the schema does
  // not list fails beside the other findings, as it always has.
  if (cmd === 'check') {
    const file = path.relative(wsRoot(), assemblyPath(ref)),
      json = readJson(assemblyPath(ref)),
      bad = [...schemaFindings(json, 'assembly', file), ...duplicateIds(json, file)].filter(stopsBuild);
    if (bad.length) {
      say(`${json && typeof json.title === 'string' ? json.title : ref}`);
      report(bad, assemblyAbout({ assembly: ref, kind: json?.kind || 'fit' }));
      process.exitCode = 1;
      return;
    }
  }
  // --set item.variable=value: that item built at the value (an unknown item or variable is refused by name)
  const set = sets(),
    overrides = assemblyOverrides(ref, set),
    setTag = suffix(set); // (in file names, as an object's)
  // The first check in a workspace builds every part and measures every pair that touches: minutes for a machine.
  // Said once, before it starts, where the progress line would show (a terminal, or --progress); the overlaps kept
  // (.cache/overlaps.json) are what a check before this one left
  if (
    cmd === 'check' &&
    !opt('json') &&
    (process.stderr.isTTY || opt('progress')) &&
    !fs.existsSync(paths.cache('overlaps.json'))
  )
    process.stderr.write(
      `The first check of an assembly builds every part and checks each pair that touches: it can take minutes. What it works out is kept (.cache), so later checks take seconds. To start smaller, check one part first (cad check ${ref.split('/')[0]}/<part>).\n`,
    );
  const s = await buildAssembly(ref, [], overrides, { pose, progress: showProgress }),
    a = s.a,
    title = `${a.title || s.name}${pose ? ` (${pose})` : ''}${setTag ? ` (${setTag.slice(1)})` : ''}`;
  const versions = [...new Map(s.objects.map((o) => [o.objName, `${o.objName} ${o.version}`])).values()].join(', ');
  const printed = s.parts.filter((p) => p.role !== 'reference');

  if (cmd === 'check') {
    say(`${title} (${a.kind || 'fit'}: ${versions})`);
    // Each pose (or the one asked for): what's the same in every pose is said once, the rest under the pose's name
    // (lib/check.mjs checkAssembly: the sweep and a plate's print checks with them)
    const sweepAll = opt('sweep'),
      { about, findings } = await checkAssemblyAll(s, {
        ref,
        pose,
        set,
        sweep: sweepAll ? (typeof sweepAll === 'string' ? sweepAll : true) : false,
        steps: sweepAll ? sweepSteps() : undefined,
        progress: showProgress,
      });
    findings.push(...topicHints(topicsOf({ assembly: a }))); // (as an object's check: lib/agents.mjs)
    process.exitCode = report(findings, assemblyAbout(about)) ? 1 : 0;
    return;
  }
  if (cmd === 'animate') {
    if (!s.gait) {
      // a motor turning what it drives: the gears cut across their shafts, the load's part turning with them
      const { driveSvg } = await import('./drive.mjs'),
        out = paths.preview(s.project, `${s.name}${setTag}-drive.svg`);
      writeOutput(out, driveSvg(s, { title, ...(opt('turns') ? { turns: Number(opt('turns')) } : {}) }));
      return console.log(out);
    }
    const { gaitSvg, gaitData } = await import('./animate.mjs'),
      { framesOf } = await import('./gait.mjs'),
      r = framesOf(s);
    if (!r.frames.length)
      throw new Error(`${ref}'s gait has nothing to play: ${r.findings.map((x) => x.text).join('; ')}`);
    const svg = paths.preview(s.project, `${s.name}${setTag}-gait.svg`),
      json = paths.preview(s.project, `${s.name}${setTag}-gait.json`);
    writeOutput(
      svg,
      gaitSvg(s, r, { title: `${title}: ${typeof a.gait.pattern === 'string' ? a.gait.pattern : 'a gait'}` }),
    );
    writeOutput(json, JSON.stringify(gaitData(s, r)));
    console.log(svg);
    return console.log(json);
  }
  if (cmd === 'preview') {
    const check = !!opt('check'); // the check view: each motor's torque labelled at its joints, never on the rest view
    const out = paths.preview(
      s.project,
      `${s.name}${pose ? `-${pose}` : ''}${setTag}${opt('explode') ? '-exploded' : ''}${check ? '-check' : ''}.png`,
    );
    let marks = null;
    if (check) {
      if (!s.motion?.drives?.length)
        throw new Error(`${ref} has no motor: cad preview --check labels the torque a motor sends through its joints`);
      marks = (await import('./motorsvg.mjs')).workMarks(s);
    }
    const size = (await import('@rulecad/printcheck'))
      .bounds(s.triangles)
      .size.map((n) => fmt(n))
      .join(' × ');
    const built = s.a.show === 'built'; // (show: built: references drawn solid, as the thing built)
    const faint = [
      ...new Set(
        s.parts
          .filter((p) => p.role !== 'part' && !(built && p.role === 'reference'))
          .map((p) => `${p.object || p.item}${p.role === 'support' ? ' supports' : ''}`),
      ),
    ]; // each kind once
    await preview([...s.parts, ...wireTubesOf(s)], {
      title: check ? `${title}: the motor at work` : title,
      meta: `${size} mm · ${versions}${faint.length ? ` · faint: ${faint.join(', ')}` : ''}`,
      out,
      explode: !!opt('explode'),
      marks,
      built,
    });
    // each motor at work beside it: its curve with the working point, and the torque through its train (said before
    // the picture, which stays the last line, for whatever reads it; with --json, every file in one answer)
    const drawn = [];
    if (s.motion?.drives?.length && !pose && !opt('explode') && !check) {
      const { motorWork, workCurve, trainSvg } = await import('./motorsvg.mjs');
      for (const w of motorWork(s)) {
        for (const [kind, svg] of [
          ['curve', workCurve(w)],
          ['train', trainSvg(w)],
        ]) {
          const file = paths.preview(s.project, `${s.name}-${w.id}-${kind}.svg`);
          writeOutput(file, svg);
          drawn.push(file);
          say(file);
        }
      }
    }
    if (opt('json')) return printData({ subject: ref, kind: 'assembly', files: [...drawn, out].map(rel) });
    return console.log(out);
  }
  if (cmd === 'export') {
    if (a.kind !== 'plate')
      throw new Error(
        `${ref} is a fit assembly, for checking: export its objects, or make a plate (kind: plate) to print them together`,
      );
    const asStl = !!opt('stl'),
      out = paths.exports(s.project, `${s.name}${setTag}.${asStl ? 'stl' : '3mf'}`);
    // One object per printed thing (a keycap with its legend and supports), a part per part, each in its filament;
    // kept where the plate lays them out, the plate centred on the bed
    const fil = filaments(s.project),
      things = new Map();
    for (const p of printed) {
      if (!things.has(p.leaf)) things.set(p.leaf, []);
      things.get(p.leaf).push({ name: p.label, triangles: p.triangles, slot: slotOf(fil, p.filament) });
    }
    writeOutput(
      out,
      asStl
        ? stlFile(
            printed.map((p) => p.triangles),
            { name: `${s.project}/${s.name}` },
          )
        : await threemf(
            [...things].map(([name, parts]) => ({ name, parts })),
            { material: printMaterial(s.project, s.a.packed?.material), bed: printBed(s.project), title },
          ),
    );
    // (with --json the file is in the answer, not a line after it, so what is printed reads as JSON: issue #504)
    report(asStl ? stlNotes(printed) : filamentNotes(printed, fil), {
      subject: ref,
      kind: 'assembly',
      file: path.relative(wsRoot(), out),
    });
    if (opt('open')) openInSlicer(out);
    return opt('json') ? undefined : console.log(out);
  }
  const link = async () => {
    const l = await assemblyLink(s, {
      title,
      versions,
      set,
      noRules: !!opt('no-rules'),
      steps: opt('no-steps') ? false : opt('steps'),
      target: linkTarget(),
    });
    if (l.steps)
      say(`carries the drawing ${l.steps.name ?? '(unnamed)'} (${l.steps.blocks} blocks; --no-steps to leave it out)`);
    return l;
  };
  if (cmd === 'link') return await printLinks(await link());
  if (cmd === 'show') {
    // Each shape once, placed for every copy: nine keys cost one keycap in the mirror's link. Built with each object's
    // mirror settings (fewer segments), so the display gets a lighter mesh; checks and links use the real one
    const m = await buildAssembly(ref, [], overrides, { mirror: true, pose });
    const placed = shapes(m.parts.filter((p) => p.role !== 'support' && p.mirror !== false));
    // The card: what the checks found, one short line each
    const items = checkAssembly(s)
      .filter((x) => x.card)
      .slice(0, 6)
      .map((x) => x.card);
    await (
      await target('show')
    )({
      title,
      ttl: opt('ttl') || '10m',
      mesh: { shapes: placed.shapes.map((x) => x.polygons), place: placed.place },
      card: { title: a.kind === 'plate' ? `${title}: ${versions}` : `${title}: checks`, items },
    });
    return await printLinks(await link());
  }
  throw new Error(`cad ${cmd} doesn't work on an assembly (check, preview, export, show, link do)`);
}

// The names a design reads (cad rules): its own variables, the rules their values rest on, the ones its code read
// (v.x1c.line) and the ones a hole or seat it drew rests on (v.fixings's pilot on x1c.pilot_m3), and the rules those
// rest on in turn (x1c.wall_min = line * 2). Not the rules a check reads on its own, such as the printer's bed: those
// are the printer's, whatever the design
function readByDesign(b) {
  const own = new Set(Object.keys(b.object.variables || {})),
    drawn = [...(b.fixings || []), ...(b.seats || [])].map((f) => f.refs?.rule).filter(Boolean),
    read = new Set(),
    next = [...b.entries.filter((e) => own.has(e.name) || e.used).map((e) => e.name), ...drawn];
  while (next.length) {
    const n = next.pop();
    if (read.has(n)) continue;
    read.add(n);
    next.push(...(b.deps?.[n] || []));
  }
  return read;
}

// The links options of the command line, as lib/links.mjs takes them
const linkOptions = () => ({ md: !!opt('md'), long: !!opt('long'), short: !!opt('short') });
const linkTarget = () => libLinkTarget(linkOptions());

// cad link and cad show: the links (lib/links.mjs objectLink, assemblyLink), short where linkTarget says so. --md: one
// line of labelled Markdown links, the form agents paste into chat (CLAUDE.md, "Replies with links"). Short (a Gist)
// unless --long; plain output is long (nothing uploaded) unless --short.
async function printLinks(l) {
  if (linkTarget() === 'gist') l = await shortLink(l);
  // (on stderr, so that --md still prints one line to paste)
  if (viewNote()) console.error(viewNote());
  if (!l.short && l.view.length > TOO_LONG)
    console.error(
      `this link is ${(l.view.length / 1024).toFixed(0)} KB, too long for chat or email. ${
        hasTarget('shorten')
          ? 'Leave out --long for a short one.'
          : 'For short links, add "shorten": "gist" to "targets" in cad.config.json: each model you share is then stored in a secret GitHub Gist (needs the gh command, signed in).'
      }`,
    );
  if (opt('json')) return printLinkData(l); // (the notes above on stderr, as with words)
  // One link: the page picks which parts go in a download (all of them, one key, only the case)
  if (opt('md'))
    return console.log(
      `**${[l.title, l.version].filter(Boolean).join(' ')}**${l.src.includes('+') ? ' (not a release)' : ''}: [View and download](${l.view})`,
    );
  console.log(
    `${l.src}, ${l.short ? 'short links (data in a secret Gist)' : `${(l.size / 1024).toFixed(1)} KB links`}${l.src.includes('+') ? ' (not a release: the link shows it)' : ''}`,
  );
  // A long link is the whole model: printed only when asked for (--long), else kept in a file of .cache/links
  // (lib/links.mjs keepLinks; where that can't be written, a link in a cloned workspace's .cache, they are printed)
  if (!l.short && !opt('long')) {
    const f = keepLinks(l);
    if (f)
      return console.log(
        `  links in ${path.relative(wsRoot(), f)} (--md: one ${hasTarget('shorten') ? 'short ' : ''}link for chat; --long: print them)`,
      );
  }
  console.log(`  view  ${l.view}`);
  console.log(`  stl   ${l.stl}`);
  console.log(`  3mf   ${l['3mf']}`);
}

// cad link --json (and cad show): the link as data. Its title and version, which design it is (src) and whether that
// is a release, the long link's size, and the links themselves (with the one Markdown line --md prints) where they are
// short or --long or --md asks for them; else the file of .cache/links they are kept in, as the words say it (a long
// link is the whole model, megabytes for a keyboard)
function printLinkData(l) {
  const isRelease = !l.src.includes('+'),
    md = `**${[l.title, l.version].filter(Boolean).join(' ')}**${isRelease ? '' : ' (not a release)'}: [View and download](${l.view})`,
    kept = !l.short && !opt('long') && !opt('md') ? keepLinks(l) : null,
    links = kept ? { file: rel(kept) } : { markdown: md, view: l.view, stl: l.stl, '3mf': l['3mf'] };
  return printData({
    title: l.title,
    version: l.version,
    src: l.src,
    release: isRelease,
    short: !!l.short,
    size: l.size,
    ...(l.steps ? { steps: l.steps } : {}),
    ...links,
  });
}

// ---------- versions ----------
const today = () => new Date().toISOString().slice(0, 10);

// cad release: each release (lib/releases.mjs) said as it is about to be made, and again once tagged
async function releaseRun({ o, ref }) {
  const options = {
    message: o.m,
    bump: o.bump,
    force: !!o.force,
    dryRun: !!o['dry-run'],
    push: !!o.push,
    trailer: o.trailer,
    all: !!o.all,
  };
  // --json: nothing said as it goes; the releases made (or, with --dry-run, that would be) as data once done
  if (o.json) {
    const { releases } = await release(ref, options);
    return printData({ kind: kindOf(ref), ...(options.dryRun ? { dryRun: true } : {}), releases });
  }
  return release(ref, options, {
    onPlan: (r) => {
      if (r.objects)
        return console.log(
          `${r.tag} (${r.kind}): ${Object.entries(r.objects)
            .map(([n, v]) => `${n}@${v}`)
            .join(', ')}`,
        );
      console.log(`${r.tag} (${r.kind}${r.from ? `, from ${r.from}` : ''})`);
      for (const x of r.reasons) console.log(`  ${x.kind.padEnd(5)} ${x.text}`);
    },
    onTagged: (r) =>
      console.log(
        r.objects // (a project's release)
          ? `tagged ${r.tag}`
          : `tagged ${r.tag}${r.pushed ? ' and pushed' : ' (not pushed: --push, or git push --follow-tags)'}`,
      ),
  });
}

// The object's variants, one a line: name, then its inputs
function variants(d) {
  const v = readObject(d).variants || {};
  if (opt('json')) return console.log(JSON.stringify({ object: `${d.project}/${d.name}`, variants: v }, null, 2));
  if (!Object.keys(v).length)
    return console.log(`${d.name} has no variants: add "variants": { "name": { …inputs } } to its .json`);
  for (const [n, set] of Object.entries(v))
    console.log(
      `${`${d.project}/${d.name}:${n}`.padEnd(32)} ${Object.entries(set)
        .map(([k, x]) => `${k}=${x}`)
        .join(', ')}`,
    );
}

// Two variants or releases side by side in one preview, the second to the right of the first. --set builds both sides
// at the values given, and the picture's name and title say so: before issue #542 the picture kept the name of the
// two as they are filed, and replaced it
async function compareVariants(d, a, b) {
  if (!a || !b) throw new Error('usage: cad compare <project>/<object> <variant or version> <variant or version>');
  const set = sets(),
    setTag = suffix(set); // (in the file's name, as a check's or a preview's)
  const one = async (x) =>
    build(/^\d+\.\d+\.\d+$/.test(x) ? materialise(d, x) : { ...d, variant: variantName(x) }, set);
  const [A, B] = [await one(a), await one(b)];
  const { bounds } = await import('@rulecad/printcheck');
  const gap = (bounds(A.triangles).size[0] + bounds(B.triangles).size[0]) / 4,
    dx = bounds(A.triangles).hi[0] - bounds(B.triangles).lo[0] + gap;
  const moved = (p) => ({ ...p, triangles: p.triangles.map((t) => t.map(([x, y, z]) => [x + dx, y, z])) });
  const parts = [
    ...A.parts.map((p) => ({ ...p, item: a, label: `${a}: ${p.label}` })),
    ...B.parts.map((p) => moved({ ...p, item: b, label: `${b}: ${p.label}` })),
  ];
  const out = paths.preview(d.project, `${d.name}-${a}-vs-${b}${setTag}.png`);
  await preview(parts, {
    title: `${A.object.title || d.name}: ${a} and ${b}${setTag ? ` (${setTag.slice(1)})` : ''}`,
    meta: `${a} on the left, ${b} on the right${setTag ? `, both built with ${setTag.slice(1)}` : ''}`,
    out,
    explode: false,
  });
  if (opt('json'))
    return printData({
      subject: `${d.project}/${d.name}`,
      kind: 'object',
      left: a,
      right: b,
      ...(setTag ? { set } : {}),
      files: [rel(out)],
    });
  console.log(out);
}

// cad status: each project and its objects, from lib/status.mjs status()
async function statusRun(project) {
  // --json: the projects status() gives, each object with its last release and what changed since (the workspace's
  // own folder left out: the paths a program reads are the workspace's, issue #505)
  if (opt('json')) {
    const { projects: list } = await status(project ?? null);
    return printData({ subject: project ?? null, kind: project ? 'project' : null, projects: list });
  }
  if (!project && !projects().length)
    return console.log(`no projects in ${wsRoot()} yet: cad new <project>/<object> starts one`);
  printStatus(await status(project ?? null));
}
function printStatus(st) {
  for (const p of st.projects) {
    console.log(`${p.project}${p.version ? `@${p.version}` : ''}`);
    for (const x of p.objects)
      console.log(
        `  ${x.name.padEnd(16)} ${x.last ? x.last.padEnd(8) : 'unreleased'} ${x.kind === 'first' ? '' : x.kind ? `changed since: needs a ${x.kind} release` : 'up to date'}`,
      );
    // (designs in objects/ that project.json leaves out: named, so a project shows all it holds, issue #442)
    if (p.unlisted?.length) console.log(`  not listed in project.json: ${p.unlisted.join(', ')}`);
  }
}

async function machineCommand(what, ref) {
  needsAssembly(what, ref);
  const m = await import('./machine.mjs'),
    s = await buildAssembly(ref);
  if (what === 'machine') {
    const out = m.machineOf(s),
      file = m.writeMachine(s, out);
    (await import('./buildpage.mjs')).writeWiring(s);
    return console.log(opt('json') ? JSON.stringify(out, null, 2) : file);
  }
  const source = positional()[2],
    tol = opt('tol') != null ? Number(opt('tol')) : undefined;
  if (!source && !opt('calibrate') && s.gait && !s.task?.sheet) return gaitPlot(m, s, ref);
  if (!source && !opt('calibrate'))
    throw new Error(
      'usage: cad plot <project>/<assembly> <drawing.svg> [--calibrate], or cad plot <project>/<assembly> on an assembly with a gait',
    );
  const { sheetFrame } = await import('@rulecad/robots'),
    f = s.task?.sheet ? sheetFrame(s.task.sheet) : null;
  const svg = opt('calibrate') ? m.CALIBRATION(f?.width ?? 148, f?.height ?? 210) : fs.readFileSync(source, 'utf8'),
    base = `${s.name}-${opt('calibrate') ? 'calibration' : path.basename(source, path.extname(source))}`;
  const r = m.plot(s, svg, { tolerance: tol, name: base });
  const failed = !r.ok;
  if (opt('json')) {
    console.log(
      JSON.stringify(
        answer({
          subject: ref,
          kind: 'assembly',
          ok: r.ok,
          findings: r.findings,
          ...(r.time ? { time: r.time } : {}),
          ...(r.ok ? { file: m.writePlot(s, r, base).file } : {}),
        }),
        null,
        2,
      ),
    );
    process.exitCode = failed ? 1 : 0;
    return;
  }
  report(r.findings, { assembly: ref, title: `${ref}: ${base}` });
  if (r.ok) {
    const w = m.writePlot(s, r, base);
    console.log(path.relative(wsRoot(), w.file));
    console.log(path.relative(wsRoot(), w.preview));
  }
  process.exitCode = failed ? 1 : 0;
}

// A gait as a step file: --cycles (3), --period (s a cycle; default the gait's), --pose (where it starts and ends; default the one shown)
async function gaitPlot(m, s, ref) {
  const cycles = opt('cycles') != null ? Number(opt('cycles')) : 3,
    period = opt('period') != null ? Number(opt('period')) : undefined;
  if (!Number.isInteger(cycles) || cycles < 1)
    throw new Error(`--cycles is a whole number, 1 or more (got ${opt('cycles')})`);
  if (period != null && !(period > 0))
    throw new Error(`--period is the seconds of one cycle, above 0 (got ${opt('period')})`);
  const r = m.plotGait(s, { cycles, period, from: opt('pose') });
  if (opt('json')) {
    console.log(
      JSON.stringify(
        answer({
          subject: ref,
          kind: 'assembly',
          ok: r.ok,
          findings: r.findings,
          time: r.time,
          ...(r.ok ? { file: m.writeGait(s, r).file } : {}),
        }),
        null,
        2,
      ),
    );
    process.exitCode = r.ok ? 0 : 1;
    return;
  }
  report(r.findings, { assembly: ref, title: `${ref}: its gait` });
  if (r.ok) {
    const w = m.writeGait(s, r);
    console.log(path.relative(wsRoot(), w.file));
    console.log(path.relative(wsRoot(), w.preview));
  }
  process.exitCode = r.ok ? 0 : 1;
}

// What a command that takes an assembly (cad kit, plates, order, list, beams, frame, machine, plot) says of a name that
// is none: that it is an object, where it is one, named in any way a design is (its variant, its release or its file's
// path with it; before issue #542 they said there was nothing of that name), else that there is nothing of that name.
// The object is looked for as it is named and then without its variant: a variant whose name a design may not be built
// under (home/box:../up, lib/names.mjs variantName) still names an object, and none of these commands builds it
function needsAssembly(what, ref) {
  if (isAssembly(ref)) return;
  const named = String(ref).split('@')[0];
  let object = null;
  for (const name of new Set([named, named.replace(/:[^:]*$/, '')])) {
    try {
      object ??= locate(name);
    } catch {
      // (no object by that name)
    }
  }
  throw new Error(
    object
      ? `cad ${what} works on an assembly (<project>/<assembly>), and ${object.project}/${object.name} is an object: name the assembly it is built into (cad new ${object.project}/<name> --assembly starts one)`
      : `cad ${what} works on an assembly (<project>/<assembly>), and there is no "${ref}"`,
  );
}

// cad order --preview: the steps of each frame inside an assembly, each picture named by the way to the frame
// (after a dot, which no assembly's own name has: box-inner is another assembly's name, whose pictures these are not)
async function insidePictures(s, inside, picturesOf) {
  for (const { items, build: own, s: sub } of inside)
    for (const { n, parts } of picturesOf(sub, own)) {
      const out = paths.preview(s.project, `${s.name}.${items[0]}-step-${String(n).padStart(2, '0')}.png`);
      await preview(parts, {
        title: `${items.join(', ')}: step ${n} of ${own.steps.length}`,
        meta: own.steps[n - 1].text,
        out,
      });
      console.log(path.relative(wsRoot(), out));
    }
}

async function platesCommand(what, ref) {
  needsAssembly(what, ref);
  const s = await buildAssembly(ref);
  if (what === 'order') {
    const { orderOf, orderText, stepPictures } = await import('./order.mjs'),
      { withPreload } = await import('./slotnuts.mjs'),
      r = withPreload(s, orderOf(s));
    // a frame (beams with joins): from bars to a square frame, its sides built flat, nuts loaded before the join that would shut them in
    // and each frame inside it, built the same way by itself before the item it is in goes on
    const frame = await import('./framebuild.mjs'),
      where = () => (opt('json') ? 'its steps are in frames' : 'its steps are above'),
      inside = frame.toldInside(frame.buildsInside(s), where),
      told = (x) => frame.withInside(x, inside, where),
      fb = s.joins?.length ? told(frame.frameBuild(s)) : null,
      stuck = r.stuck || fb?.stuck || inside.some((g) => g.build.stuck);
    if (stuck) process.exitCode = 1;
    if (opt('json')) {
      const frames = inside.map((g) => ({ items: g.items, assembly: g.assembly, ...g.build }));
      console.log(
        JSON.stringify({ ...told(r), ...(fb ? { frame: fb } : {}), ...(frames.length ? { frames } : {}) }, null, 2),
      );
      return;
    }
    for (const g of inside) console.log(frame.frameBuildText(frame.insideSaid(g), g.build));
    console.log(fb ? frame.frameBuildText(ref, fb) : orderText(ref, told(r)));
    if (stuck) return;
    if (opt('preview')) await insidePictures(s, inside, frame.frameStepPictures);
    if (opt('preview') && fb) {
      for (const { n, parts } of frame.frameStepPictures(s, fb)) {
        const st = fb.steps[n - 1],
          out = paths.preview(s.project, `${s.name}-step-${String(n).padStart(2, '0')}.png`);
        await preview(parts, { title: `${s.a.title || s.name}: step ${n} of ${fb.steps.length}`, meta: st.text, out });
        console.log(path.relative(wsRoot(), out));
      }
      return;
    } // (numbered as the frame's build is)
    if (opt('preview')) {
      const pics = stepPictures(s, r);
      for (const [i, parts] of pics.entries()) {
        const st = r.steps[i],
          out = paths.preview(s.project, `${s.name}-step-${String(st.n).padStart(2, '0')}.png`);
        await preview(parts, {
          title: `${s.a.title || s.name}: step ${st.n} of ${r.steps.length}`,
          meta: st.text,
          out,
        });
        console.log(path.relative(wsRoot(), out));
      }
    }
    return;
  }
  const { platesOf, checkPlate, nameSaid } = await import('./plates.mjs'),
    gap = opt('gap') != null ? Number(opt('gap')) : undefined;
  if (gap != null && !(gap > 0)) throw new Error(`--gap is a distance in mm, above 0 (got ${opt('gap')})`);
  // a frame's jigs (its beams' drill and tap guides, length stops and squaring corners) on beds of their own, in the
  // project's plastic: exports/<project>/<assembly>.jigs.3mf, as cad beams --jigs writes them (--no-jigs leaves them)
  const { cutListOf } = await import('./beams.mjs'),
    jigs = !opt('no-jigs') && cutListOf(s) ? await (await import('./jigs.mjs')).writeJigs(s) : null;
  let r;
  try {
    r = await platesOf(s, { write: true, gap });
  } catch (e) {
    if (e.code !== 'plates.empty' || !jigs?.jigs.length) throw e;
    r = { bed: null, gap: null, plates: [], touched: [], removed: [], renamed: [], kept: [], off: [], findings: [] };
    r.left = e.left ?? [];
  } // (bought fittings only: the jigs are what it prints)
  const results = [];
  // (one that stood though the printer changed is checked again, for the printer there is now)
  for (const p of r.plates.filter((x) => !x.stood || x.recheck))
    results.push({ name: p.name, findings: await checkPlate(`${s.project}/${p.name}`) });
  const jigRows = jigs
    ? {
        plates: jigs.plates.map((p) => ({ ...p, file: path.relative(wsRoot(), p.file) })),
        count: jigs.jigs.length,
        grams: +jigs.jigs.reduce((t, x) => t + x.grams, 0).toFixed(1),
        findings: jigs.findings,
      }
    : null;
  const fails = [...r.findings, ...results.flatMap((x) => x.findings), ...(jigs?.findings ?? [])].some(
    (x) => x.level === 'fail',
  );
  if (opt('json')) {
    console.log(
      JSON.stringify(
        answer({
          kind: 'assembly',
          assembly: ref,
          bed: r.bed,
          gap: r.gap,
          plates: r.plates,
          repacked: r.touched,
          removed: r.removed,
          renamed: r.renamed,
          kept: keptFiles(r),
          off: r.off,
          left: r.left,
          findings: r.findings,
          checks: results,
          ...(jigRows ? { jigs: jigRows } : {}),
        }),
        null,
        2,
      ),
    );
    process.exitCode = fails ? 1 : 0;
    return;
  }
  report(r.findings);
  // (one that stood as it was laid out with another gap has its own said, on its line)
  if (r.plates.length)
    say(
      `${ref}: ${r.plates.length} plate${r.plates.length === 1 ? '' : 's'}${r.plates.some((p) => p.gap == null) ? `, parts ${r.gap} mm apart (the first layer's rule)` : ''}`,
    );
  for (const p of r.plates)
    say(
      `  ${p.name}${p.edited ? ` (as edited by hand${p.gap != null ? `, laid out ${p.gap} mm apart` : ''})` : p.stood ? ' (unchanged)' : ''}: ${p.material}, ${p.filament}, ${p.parts.length} part${p.parts.length === 1 ? '' : 's'}, ${p.grams} g, about ${p.minutes} min: ${p.parts.map(nameSaid).join(', ')}`,
    );
  const gone = r.removed.filter((n) => !r.renamed.some((x) => x.from === n));
  if (gone.length) say(`  removed ${gone.join(', ')} (nothing is on them now)`);
  const failed = new Set(r.findings.map((x) => x.refs?.item)); // (said above already: too big for the bed)
  sayEdits({ ...r, left: r.left.filter((x) => !failed.has(x.part)) }, nameSaid);
  for (const x of results) {
    const bad = x.findings.filter((y) => (y.level === 'fail' || y.level === 'warn') && y.code !== 'rules.estimate');
    say(`  ${x.name}: ${bad.length ? `${bad.length} to look at` : 'prints clean'}`);
    for (const y of bad) say(`    [${y.level}] ${y.text}`);
  }
  if (jigRows?.count) {
    say(
      `${ref}: ${jigRows.count} jig${jigRows.count === 1 ? '' : 's'} for its beams, ${jigRows.grams} g, on ${jigRows.plates.length} plate${jigRows.plates.length === 1 ? '' : 's'} of their own (cad beams ${ref} --jigs says what each is for)`,
    );
    for (const p of jigRows.plates)
      say(`  ${p.file}: ${p.material}, ${p.parts.length} part${p.parts.length === 1 ? '' : 's'}`);
    for (const f of jigRows.findings) say(`  [${f.level}] ${f.text}`);
  }
  process.exitCode = fails ? 1 : 0;
}

// What a run did with the plates edited by hand (plates.mjs, issue #1106), for cad plates and cad kit: each it had to
// pack again, with the file the edited one is kept in; each it moved to another name; each part that is on none, and why
// (nameSaid is plates.mjs's, which is read only when it is needed)
const keptFiles = (r) => r.kept.map((k) => ({ ...k, file: path.relative(wsRoot(), k.file) }));
function sayEdits(r, nameSaid) {
  for (const k of keptFiles(r))
    say(
      `  ${k.plate} ${k.edited ? 'was edited by hand' : 'is from an earlier cad, which did not note whether it was edited by hand'}, and could not stand: ${k.why}. It is kept as it was in ${k.file}`,
    );
  for (const x of r.renamed) say(`  ${x.from} is now ${x.to}, as it was edited: an object of the project has its name`);
  for (const x of r.off) say(`  ${nameSaid({ ...x, id: x.part })} is on no plate: it was taken off ${x.plate} by hand`);
  for (const x of r.left) say(`  ${x.part}${x.count > 1 ? ` (${x.count} of them)` : ''} is on no plate: ${x.why}`);
}

// cad match --tol <mm>: how far the model may stand off the design, a distance above 0; undefined when not given (the
// printer's fit is used). Before issue #542 `--tol abc` was read as "not a number", which no distance is within, so a
// perfect match failed
function matchTol() {
  const v = opt('tol');
  if (v == null) return undefined;
  const n = Number(v);
  if (String(v).trim() === '' || !Number.isFinite(n) || !(n > 0))
    throw new Error(`--tol takes a distance in mm, above 0, as --tol 0.2 (got "${v}")`);
  return n;
}

// cad check --sweep --steps <n>: how many steps each joint is swept in, a whole number 1 or more (24 when not given)
function sweepSteps() {
  const v = opt('steps');
  if (v === undefined) return 24;
  const n = Number(v);
  if (v === true || !Number.isInteger(n) || n < 1)
    throw new Error(
      `--steps takes a whole number of steps, 1 or more, as --steps 24 (got ${v === true ? 'none' : `"${v}"`})`,
    );
  return n;
}

// cad kit: the folder to build an assembly from, without the model (lib/kit.mjs)
async function kitCommand(ref) {
  needsAssembly('kit', ref);
  // (laying out its plates reads the printer's rule set: a fresh workspace gets its own copy in rules/, as cad plates
  // gives it, and the kit says which it copied)
  const rulesDir = path.join(wsRoot(), 'rules'),
    had = new Set(fs.existsSync(rulesDir) ? fs.readdirSync(rulesDir) : []);
  const s = await buildAssembly(ref),
    { writeKit } = await import('./kit.mjs');
  const r = await writeKit(s, assemblyFindings(s), { pictures: !!opt('pictures'), preview });
  const copied = (fs.existsSync(rulesDir) ? fs.readdirSync(rulesDir) : [])
    .filter((f) => f.endsWith('.json') && !had.has(f))
    .map((f) => `rules/${f}`);
  const shown = {
    assembly: ref,
    dir: path.relative(wsRoot(), r.dir),
    files: r.files,
    copied,
    plates: r.plates.map(({ name, material, filament, parts, grams, minutes, file, issues }) => ({
      name,
      material,
      filament,
      parts: parts.length,
      grams,
      minutes,
      file,
      issues,
    })),
    jigs: r.jigs,
    sheets: r.sheets,
    steps: r.steps,
    ...(r.frames.length ? { frames: r.frames } : {}),
    kept: keptFiles(r),
    renamed: r.renamed,
    off: r.off,
    left: r.left,
    warnings: r.findings.map((f) => f.text),
  };
  if (opt('json')) return console.log(JSON.stringify(shown, null, 2));
  say(`${ref}: the kit to build it from, in ${shown.dir}${path.sep}`);
  say(
    `  README.md: what the checks say, what to buy, what to print${r.sheets.length ? ', the cut list, the drilling and tapping' : ''}${r.steps ? `, and the build in ${r.steps} step${r.steps === 1 ? '' : 's'}` : ''}`,
  );
  for (const x of r.frames)
    say(
      `  README.md: the build of ${x.items.join(', ')} (${x.assembly}), ${x.items.length > 1 ? 'each ' : ''}by itself first, in ${x.steps} steps`,
    );
  say('  buy.csv: the shopping list');
  for (const p of shown.plates)
    say(
      `  ${p.file}: ${p.material}, ${p.parts} part${p.parts === 1 ? '' : 's'}, ${p.grams} g, about ${p.minutes} min${p.issues.length ? ` (${p.issues.length} to look at)` : ''}`,
    );
  sayEdits(r, (await import('./plates.mjs')).nameSaid);
  for (const p of r.jigs?.plates ?? []) say(`  ${p.file}: ${r.jigs.count} jigs for the beams, ${p.parts} parts`);
  for (const x of r.sheets) say(`  ${x.file}: mark ${x.mark} (${x.items.join(', ')})`);
  const pics = r.files.filter((f) => f.startsWith('pictures/'));
  if (pics.length) say(`  pictures/: ${pics.length} pictures (the whole, and the steps of the build)`);
  for (const w of shown.warnings) say(`  warning: ${w}`);
  for (const f of copied)
    say(
      `and copied ${f} into this workspace: the rule set its plates were laid out by, yours to keep and edit (the next kit reads your copy)`,
    );
}

// cad frame --size: the design it would write (next, built as n), checked as cad check checks it: null where every check
// passes, else what fails, in words (said: how many checks, by code; first: the first three in full)
function failingAsWritten(next, n) {
  const failing = assemblyFindings(n, { raw: next }).filter((x) => x.level === 'fail');
  if (!failing.length) return null;
  const count = new Map();
  for (const x of failing) count.set(x.code ?? 'check', (count.get(x.code ?? 'check') ?? 0) + 1);
  const codes = [...count].map(([c, k]) => (k > 1 ? `${c} x${k}` : c)).join(', '),
    first = failing
      .slice(0, 3)
      .map((x) => x.text)
      .join('; ');
  return { said: `cad check would fail ${failing.length} check${failing.length > 1 ? 's' : ''} (${codes})`, first };
}

// cad frame --size: the lightest profiles, with the figures of the frame as it would be written; --write writes them in
async function sizeCommand(ref, file, raw, expandFrame) {
  const { frameSizing, sizingChanges, writtenSizing, writeSizing, sizeOption } = await import('./framesize.mjs'),
    { placeItems, jointValues } = await import('@rulecad/model-link'),
    { mul } = await import('@rulecad/model-link/matrix');
  const helpers = { placeItems, jointValues, mul },
    s = await buildAssembly(ref),
    tried = frameSizing(s, helpers, sizeOption(s) ?? undefined);
  if (!tried)
    throw new Error(`${ref} has no frame to size: its beams need joins between them, or "frame": { "supports" }`);
  const write = !!opt('write');
  if (write && !tried.ok)
    throw new Error(
      `${ref}: no profile in the list meets every limit, so nothing is written (cad frame ${ref} --size says how near it comes)`,
    );
  const changes = tried.ok && sizingChanges(tried),
    next = () => writeSizing(raw, raw.frame?.kind != null ? expandFrame(raw, s.num).a : raw, tried);
  if (!write) {
    const { r, unwritten } = changes ? await sizedAsWritten(ref, tried, next, helpers) : { r: tried, unwritten: null };
    return saySizing(ref, r, {
      more: unwritten ? { unwritten } : {},
      note: `(${sizingNote(ref, r, changes, unwritten)})`,
    });
  }
  // the profiles drawn are already the ones chosen: nothing to write, and a generated frame stays generated
  if (!changes)
    return saySizing(ref, tried, {
      more: { file: rel(file), written: false, unchanged: true },
      note: `nothing written: every beam already has the profile chosen for it, so ${rel(file)} stays as it is`,
    });
  const a = next(),
    built = await buildAssembly(ref, [], {}, { assembly: a });
  const failing = failingAsWritten(a, built);
  if (failing)
    throw new Error(
      `${ref}: with the sized profiles written in, ${failing.said}, so nothing is written. The first: ${failing.first}. Fix what they name in the design, or leave the profile that breaks them out of frame.size.profiles, then size again`,
    );
  const r = writtenSizing(tried, built, helpers);
  if (!r.asWritten.ok) {
    const w = r.asWritten.worst;
    throw new Error(
      `${ref}: as written, the frame breaks its ${w.limit} limit at ${w.where} ${+w.ratio.toFixed(3)} times over (its beams move and change length with the profiles they meet), so nothing is written. Leave the profile that breaks it out of frame.size.profiles, then size again`,
    );
  }
  if (opt('dry-run'))
    // the sizing and the checks above, nothing written
    return saySizing(ref, r, {
      more: { file: rel(file), written: false, dryRun: true },
      note: `dry run, nothing written: would write ${rel(file)}, which cad check passes`,
    });
  writeDesign(file, `${JSON.stringify(a, null, 2)}\n`); // (whole, never through a link: own-files.mjs)
  return saySizing(ref, r, {
    more: { file: path.relative(wsRoot(), file) },
    note: `wrote ${path.relative(wsRoot(), file)}: ${r.rows.reduce((t, x) => t + x.beams.length, 0)} beams given their profiles${raw.frame?.kind != null ? ' (the generated frame written out expanded, as --expand does, as a generator takes one profile)' : ''}; their lines are kept (a deeper beam that would stand past the end of the one it meets moves along it), so check the joins and ends of any beam that changed size`,
  });
}

// cad frame --size without --write, where a beam would change: the sizing with the figures of the frame as written (those
// tried, where the profiles cannot be written in), and why --write would write nothing, null where it would write
async function sizedAsWritten(ref, tried, next, helpers) {
  const { writtenSizing } = await import('./framesize.mjs');
  let a, built;
  try {
    a = next();
    built = await buildAssembly(ref, [], {}, { assembly: a });
  } catch (e) {
    // (a fault in the code is thrown on, not said as a design that cannot be written)
    if (e instanceof TypeError || e instanceof ReferenceError) throw e;
    return { r: tried, unwritten: `the profiles cannot be written in: ${e.message}` };
  }
  const r = writtenSizing(tried, built, helpers),
    failing = failingAsWritten(a, built);
  if (failing) return { r, unwritten: `with these profiles written in, ${failing.said}` };
  return { r, unwritten: r.asWritten.ok ? null : 'as written, the frame breaks a limit it met as tried' };
}

// what cad frame --size ends with: how to write the profiles in, only where that changes something, else why not
function sizingNote(ref, r, changes, unwritten) {
  if (!r.ok) return 'nothing to write in: no profile in the list meets every limit';
  if (!changes) return 'nothing to write in: every beam already has the profile chosen for it';
  if (!r.asWritten) return `these figures are of the frame as drawn, as ${unwritten}`;
  if (unwritten)
    return `--write would write nothing: ${unwritten}. Leave the profile that breaks it out of frame.size.profiles, or fix the design`;
  return `cad frame ${ref} --size --write writes these profiles into the assembly`;
}

// a sizing said: its data with --json (more added), else its table and a note under it
async function saySizing(ref, r, { more = {}, note }) {
  const { sizingText } = await import('./framesize.mjs');
  if (opt('json')) {
    const { ok, total, drawn, tried, search, rows: groups, limits, sags, turnedDown, unchecked, asWritten } = r,
      said = { ok, total, drawn, tried, search, groups, limits, sags, turnedDown, unchecked };
    return console.log(
      JSON.stringify({ assembly: ref, ...said, ...(asWritten ? { asWritten } : {}), ...more }, null, 2),
    );
  }
  console.log(`${opt('write') ? '' : `${ref}: `}${sizingText(r).join('\n')}\n${note}`);
}

// cad frame: a generated frame as it expands, and --expand writes the expansion into the assembly, to edit by hand
async function frameCommand(ref) {
  needsAssembly('frame', ref);
  const { expandFrame, frameText } = await import('./framegen.mjs');
  const file = assemblyPath(ref),
    raw = readJson(file);
  if (opt('size')) return sizeCommand(ref, file, raw, expandFrame);
  if (raw.frame?.kind == null)
    throw new Error(
      `${ref} asks for no generated frame: give it "frame": { "kind": "box", "inside": [300, 300, 350], "profile": "2020-misumi-hfs5", "join": "blind" }`,
    );
  const s = await buildAssembly(ref),
    m = s.generated,
    out = expandFrame(raw, s.num).a;
  if (opt('expand') && opt('dry-run')) {
    if (opt('json'))
      return console.log(
        JSON.stringify(
          { assembly: ref, file: rel(file), written: false, dryRun: true, frame: m, expanded: out },
          null,
          2,
        ),
      );
    return console.log(
      `dry run, nothing written: would write ${rel(file)}: the ${m.kind} as ${m.beams.length + (m.moving ? 1 : 0)} beams, ${m.joins.length} joins and ${m.ends.length + m.panels.length} fittings`,
    );
  }
  if (opt('expand')) {
    writeDesign(file, `${JSON.stringify(out, null, 2)}\n`); // (whole, never through a link: own-files.mjs)
    if (opt('json'))
      return console.log(JSON.stringify({ assembly: ref, file: path.relative(wsRoot(), file), frame: m }, null, 2));
    return console.log(
      `wrote ${path.relative(wsRoot(), file)}: the ${m.kind} as ${m.beams.length + (m.moving ? 1 : 0)} beams, ${m.joins.length} joins and ${m.ends.length + m.panels.length} fittings, to edit by hand (its "frame" keeps only how it is solved)`,
    );
  }
  if (opt('json')) return console.log(JSON.stringify({ assembly: ref, frame: m, expanded: out }, null, 2));
  console.log(
    `${ref}: ${frameText(m).join('\n')}\n(cad frame ${ref} --expand writes these into the assembly, to edit by hand)`,
  );
}

async function listCommand(what, ref) {
  needsAssembly(what, ref);
  const s = await buildAssembly(ref, [], assemblyOverrides(ref, sets())); // (--set item.variable=value, as cad check)
  if (what === 'list') {
    const { shoppingList, listText } = await import('./list.mjs'),
      l = shoppingList(s);
    return console.log(opt('json') ? JSON.stringify(l, null, 2) : listText(ref, l));
  }
  if (what === 'beams' && opt('jigs')) {
    const { writeJigs, jigsText } = await import('./jigs.mjs'),
      r = await writeJigs(s),
      rel = (f) => path.relative(wsRoot(), f);
    const shown = { ...r, plates: r.plates.map((p) => ({ ...p, file: rel(p.file) })) };
    if (opt('preview') && r.parts.length) {
      const out = paths.preview(s.project, `${s.name}-jigs.png`);
      await preview(
        r.parts.flatMap((o) =>
          o.parts.map((p) => ({ name: p.name, label: p.name, role: 'part', triangles: p.triangles })),
        ),
        {
          title: `${s.a.title || s.name}: jigs`,
          meta: `${r.jigs.length} jigs on ${r.plates.length} plate${r.plates.length === 1 ? '' : 's'}`,
          out,
        },
      );
      shown.preview = rel(out);
    }
    delete shown.parts;
    process.exitCode = r.findings.some((f) => f.level === 'fail') ? 1 : 0;
    if (opt('json')) return console.log(JSON.stringify(answer({ subject: ref, kind: 'assembly', ...shown }), null, 2));
    console.log(jigsText(ref, shown));
    if (shown.preview) say(shown.preview);
    return;
  }
  if (what === 'beams') {
    const { writeBeamSheets } = await import('./beams.mjs'),
      sheets = writeBeamSheets(s);
    if (opt('json'))
      return console.log(
        JSON.stringify(
          sheets.map((x) => ({ ...x, file: path.relative(wsRoot(), x.file) })),
          null,
          2,
        ),
      );
    if (!sheets.length) return console.log(`${ref} has no beams`);
    for (const x of sheets)
      say(`  mark ${x.mark} (${x.items.join(', ')}), 1:${x.scale}: ${path.relative(wsRoot(), x.file)}`);
    const { writeFrameShape, writeFrameMode } = await import('./framecheck.mjs'),
      sag = writeFrameShape(s),
      mode = writeFrameMode(s);
    if (sag)
      say(
        `  the frame's sag, drawn ${+sag.scale.toPrecision(3)} times its size (a check view): ${path.relative(wsRoot(), sag.file)}`,
      );
    if (mode)
      say(
        `  the frame's lowest mode, ${+mode.Hz.toPrecision(3)} Hz, animated (a check view): ${path.relative(wsRoot(), mode.file)}`,
      );
    return;
  }
  const { wiresFor } = await import('./assembly.mjs'),
    { wiringSheet } = await import('./wires.mjs'),
    rows = wiresFor(s);
  if (opt('json'))
    return console.log(
      JSON.stringify(
        rows.map(({ route, ...r }) => r),
        null,
        2,
      ),
    );
  if (!rows.length) return console.log(`${ref} has no "wires"`);
  if (opt('out')) {
    writeOutput(path.resolve(opt('out')), wiringSheet(rows) + '\n'); // (inside the workspace, never through a link)
    return console.log(`wrote ${opt('out')}`);
  }
  const { writeWiring } = await import('./buildpage.mjs'),
    file = writeWiring(s);
  console.log(wiringSheet(rows));
  say(path.relative(wsRoot(), file));
}

// cad coupons: the kit's coupons as a project of this workspace's own, projects/coupons, with the MEASURE.md that says
// how to read each and the cad measured command that writes it back. Copied, never linked: the maker prints and keeps
// them as they are, and a workspace that has the project already keeps it (a newer kit's comes in under another name)
function couponsCommand() {
  const to = paths.project('coupons'),
    from = path.join(TOOL, 'templates', 'coupons');
  checkDesign(to, { folder: true }); // (never copied through a link, a dangling one included: own-files.mjs)
  if (fs.existsSync(to))
    throw new CadError(
      'coupons.exists',
      "projects/coupons is here already, and is kept as it is: to get the kit's newest, rename yours first (projects/coupons-old) and run cad coupons again",
    );
  copyDesignFolder(from, to);
  say(
    'made projects/coupons: the fixings, holds and slot coupons, and MEASURE.md, which says how to print and read each and the command that writes it back',
  );
  say('  npx cad export coupons/fixings-coupon (and holds-coupon, slot-coupon): each as a 3MF to print');
  say(
    `  npx cad measured printer.pilot_m3=<figure>: a result written back into rules/${printerOf(null)}.json, for every design here to follow`,
  );
  say('  npx cad measured --export: what you measured, as a change to send to the kit');
  // --json: the project made, its objects and the page that says how to read them
  if (opt('json'))
    printData({
      subject: 'coupons',
      kind: 'project',
      made: 'projects/coupons',
      objects: readJson(path.join(to, 'project.json')).objects ?? [],
      measure: 'projects/coupons/MEASURE.md',
    });
}

// cad measured [<project>/<assembly>] <name>=<value> …: with an assembly, its checks run either side and what moved is
// said; without one (the first word a name=value, or no word at all for --export and --strike), a rule measured on a
// coupon is written all the same, into the workspace's ledger
async function measuredCommand(ref) {
  const { recordMeasured, assumptions, assumptionsTable, writeTable, ledgerLines, strikeLedger, exportMeasured } =
    await import('./measured.mjs');
  const onto = ref && ref.includes('/') ? ref : null;
  if (opt('export')) return exportCommand(exportMeasured);
  if (opt('table') && !onto)
    throw new CadError(
      'measured.usage',
      'usage: cad measured <project>/<assembly> --table: the figures that assembly rests on (a table is of one assembly)',
    );
  if (opt('table')) {
    // --json: the same rows as data, in the answers' shape, the printer's own set named (printer: x1c), as the
    // table's rows name its rules (issue #505)
    if (opt('json')) return printData({ subject: ref, kind: 'assembly', ...(await assumptions(ref)) });
    const table = await assumptionsTable(ref);
    if (opt('out')) {
      writeTable(path.resolve(opt('out')), table);
      return console.log(`wrote the table to ${opt('out')}`);
    }
    return console.log(table);
  }
  if (opt('strike') !== undefined) return strikeCommand(onto, strikeLedger);
  const values = Object.fromEntries(
    positional()
      .slice(onto ? 2 : 1)
      .map((x) => {
        const i = x.indexOf('=');
        if (i < 1)
          throw new Error(
            `usage: cad measured [<project>/<assembly>] <name>=<value> … (got "${x}"): an assembly is <project>/<assembly>`,
          );
        const v = x.slice(i + 1).trim();
        // (Number('') is 0: an empty figure would be written as 0, the most trusted kind)
        if (!v)
          throw new CadError(
            'measured.value',
            `${x.slice(0, i)} has no figure after its "=": give the one measured (${x.slice(0, i)}=0.25)`,
          );
        return [x.slice(0, i), Number(v)];
      }),
  );
  const r = await recordMeasured(onto, values, {
    unit: opt('unit'),
    source: opt('source'),
    rule: opt('rule'),
    force: !!opt('force'),
  });
  if (opt('json')) return console.log(JSON.stringify({ entries: r.entries, moved: r.moved }, null, 2));
  for (const l of ledgerLines(r.entries)) say(l);
  for (const m of r.moved)
    say(
      m.figure
        ? `  ${m.figure}: ${Number(m.from.toFixed(4))} ${m.unit} to ${Number(m.to.toFixed(4))} ${m.unit}`
        : `  ${m.code}: ${m.text}`,
    );
  if (!onto)
    say(
      `  kept in ledger.jsonl (cad history shows it); give an assembly first to see what it moves there (cad measured <project>/<assembly> ${Object.keys(values)[0]}=…)`,
    );
  else if (!r.moved.length) say('  nothing the checks say has moved');
}

// cad measured --export: what this workspace measured that the kit lacks, as a diff of the kit's rule sets to send it
function exportCommand(exportMeasured) {
  const r = exportMeasured();
  if (opt('json')) return console.log(JSON.stringify(r, null, 2));
  if (!r.sets.length && !r.alone.length)
    return say(
      'nothing measured here that the kit lacks: cad measured writes a figure from a coupon (cad coupons adds them), and this lists it once it is',
    );
  if (r.diff) process.stdout.write(r.diff);
  // (on stderr, so the diff alone goes to a file: cad measured --export > measured.diff)
  for (const a of r.alone)
    console.error(
      `${a.file} is a set the kit has no file for; send its measured figures as they are: ${a.rules.map((x) => `${x.name} = ${x.value}${x.unit ? ` ${x.unit}` : ''}`).join(', ')}`,
    );
  if (r.sets.length)
    console.error(
      `${r.sets.reduce((t, x) => t + x.rules.length, 0)} measured figure(s) the kit lacks, as a change to ${r.sets.map((x) => x.file).join(', ')}: send it to https://github.com/JoniBach/rulecad/issues with the printer and plastic you printed in`,
    );
}

// cad measured <project>/<assembly> --strike <date> <name>: a row taken out of the ledger (a slip written as measured).
// The rule set it went into is a file of its own: the command says what it still holds, and leaves it as it is
// (with no assembly, a row written without one: the workspace's ledger)
async function strikeCommand(ref, strikeLedger) {
  const date = opt('strike'),
    names = positional().slice(ref ? 2 : 1);
  if (names.length !== 1)
    throw new CadError(
      'measured.usage',
      `usage: cad measured [<project>/<assembly>] --strike <date> <name>[=<figure>]: the date and the name of the row to take out, as cad history${ref ? ` ${ref}` : ''} shows them`,
    );
  const r = strikeLedger(ref, date, names[0]);
  if (opt('json')) return console.log(JSON.stringify(r, null, 2));
  say(
    `struck ${r.struck.length === 1 ? 'a row' : `${r.struck.length} rows`} from ${ref ? `projects/${ref.split('/')[0]}/` : ''}ledger.jsonl:`,
  );
  for (const l of r.lines) say(`  ${l}`);
  if (r.rule) say(r.rule.said);
}

async function ledger(project, name) {
  const { readLedger, ledgerLines } = await import('./measured.mjs');
  const rows = readLedger(project).filter((e) => !name || e.assembly === name); // (project null: the workspace's)
  return { rows, lines: ledgerLines(rows) };
}

// cad history: the ledger (measured.mjs) alone, an assembly's, or a project's or an object's releases (lib/releases.mjs)
async function historyRun(ref) {
  // cad history alone: the figures written with no assembly (cad measured x1c.pilot_m3=2.9), the workspace's ledger
  if (!ref) {
    const { rows, lines } = await ledger(null);
    if (opt('json')) return console.log(JSON.stringify({ ledger: rows }, null, 2));
    if (!lines.length)
      return say(
        "nothing measured here without an assembly yet (cad measured x1c.pilot_m3=<value>); cad history <project> shows a project's",
      );
    say('measured on coupons, predicted against measured:');
    for (const l of lines) say(`  ${l}`);
    return;
  }
  const [project, name] = ref.split('/');
  if (name && isAssembly(ref)) {
    const { rows, lines } = await ledger(project, name);
    if (opt('json')) return console.log(JSON.stringify({ assembly: ref, ledger: rows }, null, 2));
    if (!lines.length) return say(`${ref}: nothing measured yet (cad measured ${ref} <name>=<value>)`);
    say('predicted against measured:');
    for (const l of lines) say(`  ${l}`);
    return;
  }
  if (!name) {
    const { rows, lines } = await ledger(project);
    if (lines.length && !opt('json')) {
      console.log('predicted against measured:');
      for (const l of lines) console.log(`  ${l}`);
    }
    const h = await history(project);
    if (opt('json')) return console.log(JSON.stringify({ project, releases: h.releases, ledger: rows }, null, 2));
    for (const t of h.releases) console.log(`${t.tag}  ${t.date}  ${t.kind}  ${t.message}`);
    return printStatus(await status(project));
  }
  const h = await history(ref);
  if (opt('json'))
    return console.log(
      JSON.stringify(
        {
          object: h.object,
          unreleased: h.unreleased && { kind: h.unreleased.kind, reasons: h.unreleased.reasons.map((r) => r.text) },
          releases: h.releases,
        },
        null,
        2,
      ),
    );
  if (h.unreleased) {
    console.log(`unreleased (needs ${h.unreleased.kind}):`);
    for (const r of h.unreleased.reasons) console.log(`  ${r.text}`);
  }
  for (const t of h.releases) {
    console.log(`${t.version.padEnd(8)} ${t.date}  ${t.kind.padEnd(5)}  ${t.message}`);
    for (const p of t.prints)
      console.log(
        `         printed ${p.date} in ${p.material}: ${p.result}${p.note ? `, ${p.note}` : ''}${p.set ? ` (${p.set})` : ''}`,
      );
  }
}

// cad diff: what changed between two releases, or since one (lib/status.mjs diff)
async function diffRun(d, from, to) {
  const r = await diff(d, from, to);
  // --json: what diff() gives, the release the changes need as bump (kind is the subject's sort, as in every answer)
  if (opt('json')) {
    const { kind: bump, ...rest } = r;
    return printData({ subject: r.object, kind: 'object', ...rest, bump });
  }
  console.log(`${r.object} ${r.from} → ${r.to || 'now'}: ${r.kind ? `a ${r.kind} change` : 'no changes'}`);
  for (const x of r.reasons) console.log(`  ${x.kind.padEnd(5)} ${x.text}`);
}

function printed(d) {
  const result = opt('result');
  if (!['ok', 'failed'].includes(result))
    throw new Error('--result ok or --result failed (and --note "what happened")');
  const object = readObject(d),
    released = tags(d.project, d.name).map((t) => t.version),
    version = opt('version') || released.at(-1) || object.version;
  if (opt('version') && version !== object.version && !released.includes(version))
    throw new Error(
      `${d.name} has no version ${version} (${released.length ? `releases: ${released.join(', ')}` : `unreleased, at ${object.version}`})`,
    );
  const entry = {
    date: today(),
    object: d.name,
    version,
    ...(opt('set') ? { set: opt('set') } : {}),
    material: opt('material') || object.material,
    result,
    ...(opt('note') ? { note: opt('note') } : {}),
  };
  fs.appendFileSync(insideWorkspace(printsFile(d)), JSON.stringify(entry) + '\n'); // (never through a link: rules.mjs)
  if (opt('json'))
    return printData({ subject: `${d.project}/${d.name}`, kind: 'object', file: rel(printsFile(d)), entry });
  console.log(`logged in ${path.relative(wsRoot(), printsFile(d))}: ${d.name}@${version} ${result}`);
}

// A reader that leaves before cad has printed everything (cad status home | head -2, a pager closed part way) closes
// the pipe cad prints to. That is no fault of the command: it is passed over, as Node passes it over for what
// console.log prints, where anything written to stdout directly (the diff of cad measured --export) ended in a stack
// trace. The command goes on to its end without printing, so one that writes files is never stopped half way. Any
// other failure to print (a full disk under a file the output goes to) is said in one line, and the command fails
process.stdout.on('error', (e) => {
  if (e?.code === 'EPIPE') return;
  console.error(`cad could not print its answer: ${e?.message ?? e}`);
  process.exitCode = 1;
});

// How long a command that failed waits for work still in hand to finish before it lets it go, in milliseconds
const LET_GO = 5000;
main().catch(async (e) => {
  endProgress();
  if (given ? opt('json') : args.includes('--json'))
    console.log(
      JSON.stringify(
        {
          // (the answers' one shape, schemas/check-output.schema.json: a refusal in place of the findings)
          format: FORMAT,
          // (a command line refused before it was read whole, an option its command does not take say, still names
          // the command it was for)
          command: given?.row.name ?? commandRow(args.filter((a) => !a.startsWith('-')))?.name ?? null,
          error: errorData({ ...e, message: e.message, code: e.code, file: e.file && path.relative(wsRoot(), e.file) }),
        },
        null,
        2,
      ),
    );
  else
    console.error(
      `${e.message}${e.file ? ` (${path.relative(wsRoot(), e.file)}${e.line ? `:${e.line}` : ''}${e.path ? `: ${e.path}` : ''})` : ''}`,
    );
  // Nothing of this command is left running in the workspace once it returns (a script may move or remove the folder
  // straight after, which Windows refuses while a process sits in it): a command that ends by itself waits in
  // sandbox.mjs; this one may still have work in hand (a board's thread, say), so it waits here
  process.exitCode = 1;
  await endSandbox();
  // and then ends as a command that succeeds does, when Node has nothing left to do, not by process.exit: on Node 24
  // process.exit can wait for ever on V8's helper threads, a compile running on one as it exits (nodejs/node#64274).
  // It held a test's `cad check` that was refused a second after it started, having loaded Manifold's WASM, until
  // the test stopped it eight minutes on (issue #798). Work still in hand after a few seconds is let go: process.exit,
  // as before, from a timer that doesn't itself keep the command running
  setTimeout(() => process.exit(1), LET_GO).unref();
});
