// A fingerprint of a routed board, to tell whether a fresh route of the module is the board that was released:
// the SHA-256 of its KiCad board (.kicad_pcb, from `cad export`) with every `(uuid …)` left out. The converter that
// writes the board gives a few items (the unnamed holes) a new random id on each export, so two exports of the same
// copper differ there and nowhere else; everything that is made (outline, pads, tracks, vias, zones, text) counts.
//   node scripts/board-hash.mjs exports/thin-picro/module@0.7.3.kicad_pcb                  prints the fingerprint
//   node scripts/board-hash.mjs exports/thin-picro/module@0.7.3.kicad_pcb boards/module@0.7.3.sha256
//                                                       compares it with the one recorded (exit 1 if they differ)
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const [file, recorded] = process.argv.slice(2);
if (!file) {
  console.error('usage: node scripts/board-hash.mjs <board.kicad_pcb> [<recorded .sha256 file>]');
  process.exit(1);
}
for (const f of [file, recorded].filter(Boolean))
  if (!fs.existsSync(f)) {
    console.error(`${f} is not there: give the path of a KiCad board (cad export writes it under exports/) and of a fingerprint (in boards/)`);
    process.exit(1);
  }
const text = fs
  .readFileSync(file, 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/^[ \t]*\((?:uuid|tstamp) [^()]*\)[ \t]*\n/gm, '') // an id on a line of its own
  .replace(/\s*\((?:uuid|tstamp) [^()]*\)/g, ''); // and one on the same line as other things
const hash = createHash('sha256').update(text).digest('hex');
if (!recorded) {
  console.log(`${hash}  ${file}`);
} else {
  const want = fs.readFileSync(recorded, 'utf8').trim().split(/\s+/)[0];
  if (hash === want) console.log(`same board as ${recorded}: ${hash}`);
  else {
    console.log(
      `a different board from ${recorded}:\n  this one  ${hash}\n  recorded  ${want}\n` +
        'Open both in KiCad to see what moved: a fresh route differs if the layout, the router or a rule changed.',
    );
    process.exitCode = 1;
  }
}
