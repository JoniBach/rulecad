// "How far to trust the numbers": how many of the kit's figures were measured on a print and how many are predicted,
// counted from the rule sets' kinds (packages/rules/*.json) and the bench's ledgers, and written between markers into
// the front README and the bench's README (issue #434). test/trust-note.test.mjs fails while either block differs from
// what this writes, and while the bench is described as printed before its ledger holds a reading.
//
//   node scripts/trust-note.mjs           writes both blocks afresh
//   node scripts/trust-note.mjs --check   says whether both are as the files give them (exit 1 if not)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The six kinds a rule can have, most trusted first (packages/rules/README.md, "How far to trust a value") */
export const KINDS = ['measured', 'spec', 'community', 'default', 'derived', 'estimate'];

/** What each kind means for someone reading a figure, in one line */
const MEANING = {
  measured: 'Measured on the real part or a test print, saying how and when.',
  spec: 'From the maker’s data sheet or a standard, named in its source: it needs no test print.',
  community: 'A widely used figure from a shop, a wiki or a forum: likely right, never checked by the kit.',
  default:
    'A setting that works, such as a slicer’s: `cad measured <project>/<assembly> --table` lists those a design assumes.',
  derived: 'Worked out from other figures, or read off someone else’s model: check it against the real thing.',
  estimate: 'A reasoned guess nobody has published: `cad check` names each one a design rests on, to measure.',
};

/** The files the blocks are written into, from the repository's root */
export const TARGETS = { front: 'README.md', bench: 'examples/bench/README.md' };
const START =
    '<!-- trust: written by node scripts/trust-note.mjs from the rule sets and the bench ledgers; do not edit by hand -->',
  END = '<!-- /trust -->';

// Files in packages/rules that are not rule sets. packs.json is one (its pack size is an estimate), though
// packages/rules/test/kinds.test.mjs leaves it out of its check of spec sources.
const NOT_SETS = ['package.json', 'vocabulary.json'];

const read = (root, rel) => fs.readFileSync(`${root}/${rel}`, 'utf8');
const json = (root, rel) => JSON.parse(read(root, rel));
const named = (o) => Object.keys(o ?? {}).filter((k) => k !== '_doc');

/**
 * Every figure in the rule sets by its kind: each entry of a set's `rules` and `variants` carries one, and so does each
 * rule a variant carries.
 * @param {string} [root] @returns {{ counts: Record<string, number>, total: number, sets: number }}
 */
export function ruleKinds(root = ROOT) {
  const counts = Object.fromEntries(KINDS.map((k) => [k, 0]));
  const files = fs.readdirSync(`${root}/packages/rules`).filter((f) => f.endsWith('.json') && !NOT_SETS.includes(f));
  const count = (f, where, entry) => {
    if (!KINDS.includes(entry?.kind))
      throw new Error(
        `packages/rules/${f}: ${where} has kind ${JSON.stringify(entry?.kind)}, not one of ${KINDS.join(', ')}`,
      );
    counts[entry.kind]++;
  };
  for (const f of files) {
    const set = json(root, `packages/rules/${f}`);
    for (const [name, entry] of Object.entries(set.rules ?? {})) count(f, `rules.${name}`, entry);
    // A variant has a kind of its own, and some carry rules of their own as well, each with its kind
    for (const [name, variant] of Object.entries(set.variants ?? {})) {
      count(f, `variants.${name}`, variant);
      for (const [r, entry] of Object.entries(variant?.rules ?? {})) count(f, `variants.${name}.rules.${r}`, entry);
    }
  }
  return { counts, total: Object.values(counts).reduce((a, b) => a + b, 0), sets: files.length };
}

/**
 * The lever and bracket benches' ledger (examples/bench/results.json): a specimen is measured once any of its prints
 * holds a reading.
 * @param {string} [root] @returns {{ predicted: string[], measured: string[] }}
 */
export function benchLedger(root = ROOT) {
  const r = json(root, 'examples/bench/results.json');
  const predicted = named(r.predicted);
  return { predicted, measured: predicted.filter((s) => (r.measured?.[s] ?? []).some((p) => p?.length > 0)) };
}

/**
 * The flexure samplers' ledger (examples/bench/projects/flexures/results.json): a specimen is measured once it holds a
 * reading or a failure.
 * @param {string} [root] @returns {{ predicted: string[], measured: string[] }}
 */
export function flexuresLedger(root = ROOT) {
  const r = json(root, 'examples/bench/projects/flexures/results.json');
  const predicted = named(r.predicted);
  const has = (m) => (m?.readings ?? []).length > 0 || m?.failure?.travel_mm != null || m?.failure?.angle_deg != null;
  return { predicted, measured: predicted.filter((s) => has(r.measured?.[s])) };
}

/**
 * The benchmark prints' measurements (examples/bench/projects/benchmarks/MEASURE.md): each numbered row of its table,
 * and whether its last column has a result.
 * @param {string} [root] @returns {{ rows: number[], done: number[] }}
 */
export function measureRows(root = ROOT) {
  const rows = [],
    done = [];
  for (const line of read(root, 'examples/bench/projects/benchmarks/MEASURE.md').split(/\r?\n/)) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 4 || !/^\d+$/.test(cells[1])) continue;
    const n = Number(cells[1]);
    rows.push(n);
    if (cells[cells.length - 2]) done.push(n);
  }
  return { rows, done };
}

/** Everything the notes are written from. @param {string} [root] */
export function census(root = ROOT) {
  return {
    rules: ruleKinds(root),
    bench: benchLedger(root),
    flexures: flexuresLedger(root),
    measure: measureRows(root),
  };
}

const n = (x) => x.toLocaleString('en-GB');

/** The bench's ledgers in three lines. @param {ReturnType<typeof census>} c @param {string} at the path to examples/bench */
function ledgerLines(c, at) {
  const { bench, flexures, measure } = c;
  return [
    `- The lever and bracket benches ([\`results.json\`](${at}results.json)): ${n(bench.predicted.length)} specimens predicted, ${n(bench.measured.length)} measured.`,
    `- The flexure samplers ([\`projects/flexures/results.json\`](${at}projects/flexures/results.json)): ${n(flexures.predicted.length)} specimens predicted, ${n(flexures.measured.length)} measured.`,
    `- The benchmark prints ([\`projects/benchmarks/MEASURE.md\`](${at}projects/benchmarks/MEASURE.md)): ${n(measure.done.length)} of ${n(measure.rows.length)} measurements have a result.`,
  ];
}

/** The front README's block. @param {ReturnType<typeof census>} [c] @returns {string} */
export function frontNote(c = census()) {
  const { counts, total, sets } = c.rules;
  return [
    `Of the ${n(total)} figures in the kit's ${n(sets)} rule sets ([\`packages/rules\`](packages/rules)), ${n(counts.measured)} ${counts.measured === 1 ? 'was' : 'were'} measured on a print. Each figure carries its kind, which says how far to trust it:`,
    '',
    '| Kind | Figures | What it means |',
    '|---|---|---|',
    ...KINDS.map((k) => `| ${k} | ${n(counts[k])} | ${MEANING[k]} |`),
    '',
    'The bench holds the test pieces that measure the kit, and a ledger for each:',
    '',
    ...ledgerLines(c, 'examples/bench/'),
    '',
    'So a margin, a stiffness, a fit or a pass from `cad check` is a prediction made from these figures until a print has',
    'measured it. Measure the figures your design rests on, on your own printer, before you rely on them.',
  ].join('\n');
}

/** The bench README's block. @param {ReturnType<typeof census>} [c] @returns {string} */
export function benchNote(c = census()) {
  const printed = c.bench.measured.length > 0;
  return [
    printed
      ? `**What is measured so far.** These figures follow the ledgers:`
      : '**Nothing here has been printed and load-tested yet.** Every figure below is a prediction until a ledger holds readings:',
    '',
    ...ledgerLines(c, ''),
  ].join('\n');
}

/**
 * How the bench may describe itself: "printed and load-tested" once the ledger holds a reading, "to be printed and
 * load-tested" until then.
 * @param {ReturnType<typeof census>} [c] @returns {string}
 */
export const benchWording = (c = census()) =>
  c.bench.measured.length > 0 ? 'printed and load-tested' : 'to be printed and load-tested';

/** The block in a README's text, between its markers, or null when it has none. @param {string} text @returns {string | null} */
export function noteIn(text) {
  const t = text.replace(/\r\n/g, '\n'),
    a = t.indexOf(START),
    b = t.indexOf(END);
  return a < 0 || b < a ? null : t.slice(a + START.length, b).trim();
}

/** A README's text with its block written afresh. @param {string} text @param {string} note @returns {string} */
export function withNote(text, note) {
  const t = text.replace(/\r\n/g, '\n'),
    a = t.indexOf(START),
    b = t.indexOf(END);
  if (a < 0 || b < a) throw new Error(`no ${START} … ${END} markers to write the note between`);
  return `${t.slice(0, a + START.length)}\n${note}\n${t.slice(b)}`;
}

/**
 * What is stale: each block that differs from what the files give, and each description of the bench that does not
 * follow its ledger. An empty list when all is as it should be.
 * @param {string} [root] @returns {string[]}
 */
export function stale(root = ROOT) {
  const c = census(root),
    out = [];
  const notes = { front: frontNote(c), bench: benchNote(c) };
  for (const [k, rel] of Object.entries(TARGETS))
    if (noteIn(read(root, rel)) !== notes[k])
      out.push(`${rel}: the trust note is stale: run node scripts/trust-note.mjs`);
  const wording = benchWording(c);
  const descriptions = {
    // Its opening paragraph, before the block this writes (which says "printed and load-tested" in its own way)
    'examples/bench/README.md': read(root, 'examples/bench/README.md').split(START)[0].replace(/\s+/g, ' '),
    'examples/bench/package.json': json(root, 'examples/bench/package.json').description,
    'examples/bench/projects/bench/project.json': json(root, 'examples/bench/projects/bench/project.json').description,
  };
  for (const [rel, text] of Object.entries(descriptions)) {
    const said = /\bto be printed and load-tested\b/.test(text)
      ? 'to be printed and load-tested'
      : /\bprinted and load-tested\b/.test(text)
        ? 'printed and load-tested'
        : null;
    if (said !== wording) out.push(`${rel}: describe the bench as "${wording}", as its ledger stands`);
  }
  out.push(...projectFaults(read(root, TARGETS.front), root));
  out.push(...printedTableFaults(read(root, TARGETS.front), c, root));
  return out;
}

// "printed and measured", "printed and tested", "printed and load-tested", but not "to be printed and ..."
const SAYS_PRINTED = /(?<!\bto be )\bprinted and (?:load-)?(?:measured|tested)\b/i;

/**
 * Every other project on the bench that calls itself printed and measured (or tested) in its description, while the
 * front README's table has none of its pieces marked printed. The bench project itself follows its ledger (stale).
 * @param {string} text the front README @param {string} [root] @returns {string[]}
 */
export function projectFaults(text, root = ROOT) {
  const printed = markedPrinted(text),
    out = [];
  for (const name of fs.readdirSync(`${root}/examples/bench/projects`)) {
    const rel = `examples/bench/projects/${name}/project.json`;
    if (name === 'bench' || !fs.existsSync(`${root}/${rel}`)) continue;
    if (!SAYS_PRINTED.test(json(root, rel).description ?? '')) continue;
    if (PIECES.some((p) => p.project === name && printed.has(p.issue))) continue;
    out.push(`${rel}: says it was printed and measured, but none of its pieces is marked printed: say "to be printed"`);
  }
  return out;
}

/**
 * The test pieces waiting to be printed, each by its issue, the bench project that holds it (where one does), and for
 * those with a ledger here whether it holds their readings yet. The front README's "Printed and measured" table has a
 * row for each.
 */
const someRows = (from, to) => (c) => c.measure.done.some((r) => r >= from && r <= to);
export const PIECES = [
  { issue: 32, project: 'bench', measured: (c) => c.bench.measured.some((s) => s.startsWith('lever')) },
  { issue: 36, project: 'bench', measured: (c) => c.bench.measured.some((s) => s.startsWith('bracket')) },
  { issue: 129 },
  { issue: 130, project: 'gears' },
  { issue: 163 },
  { issue: 190 },
  { issue: 197 },
  { issue: 202 },
  { issue: 223, project: 'benchmarks', measured: (c) => someRows(22, 28)(c) || someRows(40, 47)(c) },
  { issue: 251, project: 'benchmarks', measured: someRows(29, 33) },
  { issue: 264, project: 'benchmarks', measured: someRows(34, 37) },
  { issue: 276 },
];
const NOT_YET = 'Not yet printed';

/** The rows of the front README's "Printed and measured" table, each as its cells. @param {string} text */
const tableRows = (text) => {
  const at = text.indexOf('### Printed and measured');
  return at < 0
    ? []
    : text
        .slice(at)
        .split('\n')
        .filter((l) => /^\|/.test(l))
        .map((l) => l.split('|').map((x) => x.trim()));
};
const rowOf = (rows, issue) => rows.find((r) => r.some((x) => x.includes(`/issues/${issue})`)));

/** The issues whose row in the table says the piece was printed. @param {string} text the front README */
function markedPrinted(text) {
  const rows = tableRows(text);
  return new Set(PIECES.filter((p) => (rowOf(rows, p.issue)?.[4] ?? NOT_YET) !== NOT_YET).map((p) => p.issue));
}

/**
 * What is wrong with the front README's "Printed and measured" table: a waiting piece with no row, or a row that says
 * a piece was printed without a photograph in the repository, or before its ledger holds a reading.
 * @param {string} text the README @param {ReturnType<typeof census>} c @param {string} [root] @returns {string[]}
 */
export function printedTableFaults(text, c, root = ROOT) {
  if (!text.includes('### Printed and measured')) return ['README.md has no "### Printed and measured" table'];
  const rows = tableRows(text);
  const out = [];
  for (const p of PIECES) {
    const row = rowOf(rows, p.issue);
    if (!row) {
      out.push(`README.md: "Printed and measured" has no row for issue #${p.issue}`);
      continue;
    }
    const [, , , , said, photo] = row;
    if (said === NOT_YET) continue;
    const img = /\]\(([^)]+\.(?:jpe?g|png|webp))\)/i.exec(photo ?? '')?.[1];
    if (!img || !fs.existsSync(`${root}/${img}`))
      out.push(`README.md: #${p.issue} is marked printed, but its row links no photograph in the repository`);
    if (p.measured && !p.measured(c))
      out.push(`README.md: #${p.issue} is marked printed, but its ledger holds no reading for it yet`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  if (process.argv.includes('--check')) {
    const faults = stale();
    console.log(faults.length ? faults.join('\n') : 'the trust notes are as the rule sets and the ledgers give them');
    process.exitCode = faults.length ? 1 : 0;
  } else {
    const c = census();
    const notes = { front: frontNote(c), bench: benchNote(c) };
    for (const [k, rel] of Object.entries(TARGETS)) {
      fs.writeFileSync(`${ROOT}/${rel}`, withNote(read(ROOT, rel), notes[k]));
      console.log(`wrote the trust note into ${rel}`);
    }
  }
}
