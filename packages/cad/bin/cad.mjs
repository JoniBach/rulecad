#!/usr/bin/env node
// cad: make, check, preview, export and show rule-driven designs. Run `cad help`.
// First of all: on a Node older than cad runs on, one plain line and exit 1 (lib/node-version.mjs), before the rest loads
import '../lib/node-version.mjs';
import fs from 'node:fs';
import { parse, helpText, commandHelp } from '../lib/commands.mjs';

// What cad can say from its table of commands alone (lib/commands.mjs), without loading the kit: its version, cad help
// and a command's --help. Loading the kit (JSCAD, the helper packages and every rule set) takes most of a second, and
// an agent runs cad dozens of times in a task (issue #515). Null for every other command line, and for one these can't
// answer as it is: the whole command (lib/cad-command.mjs) then runs it, and reports any fault in its own words.
async function answered(args) {
  const first = args[0];
  if (!first || ['--help', '-h'].includes(first)) return helpText();
  if (['--version', '-v', 'version'].includes(first))
    return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  if (args.some((a) => a === '--help' || a === '-h')) return commandHelp(args.find((a) => !a.startsWith('-')) ?? first);
  if (first !== 'help') return null;
  const { row, pos } = parse(args);
  if (row.name !== 'help') return null;
  // (a cad.config.json that doesn't read is reported by every command but those above: cad help too)
  if ((await import('../lib/workspace.mjs')).workspace().configError) return null;
  return pos[1] ? commandHelp(pos[1]) : helpText();
}

let text = null;
try {
  text = await answered(process.argv.slice(2));
} catch {
  // (the whole command refuses it again, with its code, and --json as asked)
}
if (text !== null) console.log(text);
else await import('../lib/cad-command.mjs');
