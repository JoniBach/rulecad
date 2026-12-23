// @rulecad/flexures/inputs: the package's checks on what a model is given, for a model or a print check of your own
// (issue #491). need refuses a size left out, misspelt or not a number by name, where it would give NaN; printerOf
// reads a printer's values and refuses one that is not a number; said shows a value as the package's messages do.
// need is here alone: the main entry no longer gives it, as it is a helper rather than a flexure. said and printerOf
// are in the main entry too.
export { need, said, printerOf } from './core.mjs';
