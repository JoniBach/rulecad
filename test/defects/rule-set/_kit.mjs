// The kit's own rule sets, read as cad reads them, for the cases to spoil one figure of
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
/** A fresh copy of the kit's set by name. @param {string} name */
export const kit = (name) =>
  JSON.parse(fs.readFileSync(fileURLToPath(import.meta.resolve(`@rulecad/rules/${name}.json`)), 'utf8'));
