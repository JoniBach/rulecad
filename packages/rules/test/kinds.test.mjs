// `kind` is the trust label on every rule, and spec is the most trusted a published figure can be: the maker's or the
// standard body's own document, named (README.md, "How far to trust a value"). This holds every spec rule to that
// (issue #386): its source names the document, and a shop's listing, a wiki, a forum or someone else's notes is not
// one. A figure read on such a page is spec only where the page copies a maker's or a standard's document and the
// source names that document ("ISO 262, as tabulated at ..."); otherwise it is community.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('..', import.meta.url));
const sets = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json', 'packs.json'].includes(f))
  .map((f) => ({ file: f, set: JSON.parse(fs.readFileSync(dir + f, 'utf8')) }));

// Places that are not a maker's or a standard body's: shops, wikis, forums and other people's notes
const THIRD_PARTY = [
  /(^|\.)robu\.in$/,
  /(^|\.)amazon\.[a-z.]+$/,
  /(^|\.)aliexpress\.[a-z.]+$/,
  /(^|\.)ebay\.[a-z.]+$/,
  /(^|\.)electrokit\.com$/,
  /(^|\.)wikipedia\.org$/,
  /(^|\.)wiki\.ai03\.com$/,
  /(^|\.)deskthority\.net$/,
  /(^|\.)geekhack\.org$/,
  /(^|\.)reddit\.com$/,
  /(^|\.)hackaday\.io$/,
  /(^|\.)manuals\.plus$/,
  /(^|\.)dyer\.lafayette\.edu$/,
];
// Words and numbers that name a document: a data sheet, a catalogue, a drawing, a standard and its tables, a page of one
const DOCUMENT =
  /data ?sheet|catalogu?e?|drawing|standard|manual|specification|\bspec\b|technical data|\bTDS\b|product (page|data|record)|brochure|handbook|documentation|\btables?\b|\bpages? \d|\b(ISO|DIN|EN|IEC|ASTM|ASME|ANSI|SAE|JIS|GB\/T|BS|IPC|NEMA) ?[A-Z]?\d/i;
const URL_RE = /https?:\/\/([^/\s,;)]+)/g;

/** What is wrong with a spec rule's source, or null */
function specSourceFault(source) {
  const s = String(source ?? '');
  if (/\b(listing|convention)\b/i.test(s))
    return 'is a listing or a convention, not a document: mark it community, or cite the maker’s own document';
  const urls = [...s.matchAll(URL_RE)];
  const third = urls.find((m) => THIRD_PARTY.some((re) => re.test(m[1].toLowerCase())));
  if (third && !DOCUMENT.test(s.slice(0, third.index)))
    return `is read on ${third[1]}, a shop, wiki or forum, and names no maker’s or standard’s document it copies: mark it community, or cite that document`;
  if (!DOCUMENT.test(s) && !urls.some((m) => !THIRD_PARTY.some((re) => re.test(m[1].toLowerCase()))))
    return 'names no document (a data sheet, catalogue, drawing or standard) and gives no maker’s page';
  return null;
}

test('the lint catches a listing, a wiki, a convention and a bare name, and passes a standard copied on a wiki', () => {
  for (const bad of [
    '2204 260KV brushless gimbal motor listing, https://robu.in/?p=57801',
    'https://wiki.ai03.com/books/case-and-plate-design/page/switch-dimensions',
    'Cherry MX keyboard layout convention',
    'https://dyer.lafayette.edu/makerspace/bambu-lab-x1-carbon/',
    'https://deskthority.net/wiki/Cherry_MX',
    'Electrokit, "Solid V Wheel Kit" (an OpenBuilds kit): "Material - Delrin (black)", https://www.electrokit.com/en/solid-v-wheel-kit',
    'ASM, Aluminum 6061-T6',
  ])
    assert.ok(specSourceFault(bad), `${bad} is not spec`);
  for (const good of [
    'ISO 261 and ISO 262 (general purpose metric threads), as tabulated at https://en.wikipedia.org/wiki/ISO_metric_screw_thread',
    'Kailh PG1350 drawing, as quoted at https://deskthority.net/wiki/Kailh_PG1350_series',
    'Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7',
    'Bambu Lab PLA Basic technical data sheet V2.0 (ISO 527), https://cdn.shopify.com/s/files/x.pdf',
    'https://jlcpcb.com/capabilities/pcb-capabilities',
  ])
    assert.equal(specSourceFault(good), null, good);
});

test("every spec rule's source names the maker's or the standard's own document", () => {
  const faults = [];
  const check = (file, where, rules) => {
    for (const [name, r] of Object.entries(rules ?? {})) {
      if (r?.kind !== 'spec') continue;
      const fault = specSourceFault(r.source);
      if (fault) faults.push(`${file}: ${where}${name} (${r.source}) ${fault}`);
    }
  };
  for (const { file, set } of sets) {
    check(file, '', set.rules);
    // a variant gives one kind and source for its values
    for (const [v, variant] of Object.entries(set.variants ?? {})) check(file, 'variants.', { [v]: variant });
  }
  assert.deepEqual(faults, []);
});
