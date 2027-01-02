// The codes @rulecad/cad's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/cad/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/cad's findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'agents.topic': {
    levels: ['info'],
    meaning:
      'The design uses something (a frame, a motor, gears, a board) that a topic note for AI agents covers, and the workspace has AGENTS.md but not that note.',
    fix: 'Nothing to do for a person. An AI agent runs the npx cad agents command it names and reads the note. Said once a topic.',
  },
  'agents.unknown': {
    levels: ['refused'],
    meaning: 'cad agents was given a topic it has no note on.',
    fix: 'Use one of the topics it lists (npx cad agents --list says what each is about).',
  },
  'assembly.exists': {
    levels: ['refused'],
    meaning: 'cad new was asked for an assembly that is already there.',
    fix: 'Change it with cad set, cad add, cad move and cad remove.',
  },
  'assembly.fastened': {
    levels: ['warn'],
    meaning:
      'A part is fastened to one that moves on a joint, but is placed where it stands, so it stays put in every pose.',
    fix: 'Put the part on the joint too (or its parent), so it moves with what it is fastened to.',
  },
  'assembly.frequency': {
    levels: ['info'],
    meaning: "A machine's lowest mode, from the tool's stiffness and the mass it carries.",
    fix: 'Nothing to do: a figure to read; stiffen the links or lighten the tool to raise it.',
  },
  'assembly.held': {
    levels: ['pass'],
    meaning: 'Every part turns or slides on a joint, or is fastened to the first item.',
    fix: 'Nothing to do.',
  },
  'assembly.ids': {
    levels: ['fail'],
    meaning: 'Two entries of an assembly share an id.',
    fix: 'Give each its own id.',
  },
  'assembly.loose': {
    levels: ['pass', 'warn'],
    meaning: 'Parts placed in an assembly that nothing holds: no join, fit, fasten or joint.',
    fix: 'Give each a join, a fit that fastens, a fasten or a joint.',
  },
  'assembly.missing': {
    levels: ['refused'],
    meaning: 'There is no assembly at the place given.',
    fix: 'Check the name (<project>/<assembly>), or make it with cad new.',
  },
  'assembly.order': {
    levels: ['pass', 'fail'],
    meaning: 'The order of assembly: each item can be reached and put in place after those before it.',
    fix: 'Open a way to the item named, or change the order.',
  },
  'assembly.set': {
    levels: ['refused'],
    meaning:
      "A value an assembly gives an item (its set or from, a layout's, a pose's) goes nowhere: nothing inside the item has the name, the variable does not take the value, or the item's kind does not read the field.",
    fix: "Name an item inside and a variable of its object (foot.w), with a value in the variable's range; the refusal says the field, and the names there are.",
  },
  'beam.coupon': {
    levels: ['info', 'fail'],
    meaning: "A printed beam's coupon: the figures it predicts, to measure on a test print.",
    fix: 'Print the coupon and measure it; where it is not predicted, read the error.',
  },
  'beam.creep': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A printed beam's sag after its plastic creeps under the frame's long-term load.",
    fix: 'A deeper printed section, a shorter span, a stiffer plastic, or a bought beam.',
  },
  'beam.printable': {
    levels: ['pass', 'info', 'fail'],
    meaning: "Which of a frame's beams are printed, and whether each prints.",
    fix: 'Read the finding for the beam named; a bought profile is cut, not printed.',
  },
  'belt.length': {
    levels: ['info'],
    meaning: "A belt's length to cut, round its pulley and idler.",
    fix: 'Nothing to do: cut the belt to it.',
  },
  'belt.rub': {
    levels: ['pass', 'fail'],
    meaning: 'Whether a belt rubs on a part along its run.',
    fix: "Move the part or the belt's line, or add an idler.",
  },
  'belt.stretch': {
    levels: ['info'],
    meaning: 'How far a belt stretches under its tension and load, and the error that adds at the carriage.',
    fix: 'Nothing to do: a figure to read; a wider belt stretches less.',
  },
  'belt.tension': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A belt's tension against its least static tension and its rated tension.",
    fix: 'Set the tension the finding asks.',
  },
  'bought.item': {
    levels: ['info'],
    meaning: 'A bought item of an assembly: what to buy, from its rule set.',
    fix: 'Nothing to do: the parts list.',
  },
  'cad.refused': {
    levels: ['refused'],
    meaning: 'cad refused the command for the reason its message gives: a refusal with no code of its own yet.',
    fix: 'Read the message: it says what was wrong and what to give instead.',
  },
  'command.unknown': {
    levels: ['refused'],
    meaning: 'There is no cad command by that name.',
    fix: 'Run cad help for the list (the message offers the nearest).',
  },
  'command.usage': {
    levels: ['refused'],
    meaning: 'A command was given the wrong arguments.',
    fix: 'Give them as the usage line says.',
  },
  'coupons.exists': {
    levels: ['refused'],
    meaning: 'projects/coupons is there already, and cad coupons keeps it as it is.',
    fix: "Rename yours first (projects/coupons-old) and run cad coupons again to get the kit's newest.",
  },
  'design.empty': {
    levels: ['refused'],
    meaning: 'main() returned no shape.',
    fix: 'Return a JSCAD solid, or named parts ({ cap, pillar }).',
  },
  'design.limit': {
    levels: ['refused'],
    meaning:
      "A design's time or memory limit (cad.config.json or the environment) is not a number of the unit it takes.",
    fix: 'Give a number at least the least the message names, or leave it out for the default.',
  },
  'design.link': {
    levels: ['refused'],
    meaning: 'cad would write through a link, or outside the workspace, so it wrote nothing there.',
    fix: "Keep the workspace's projects/, rules/ and models/ plain folders of its own.",
  },
  'design.main': {
    levels: ['refused'],
    meaning: 'The design has no exported main(v).',
    fix: 'Export a main function: export function main(v) { ... }.',
  },
  'design.memory': {
    levels: ['refused'],
    meaning: 'The design used more memory than its limit, and was stopped.',
    fix: 'Make the design lighter (fewer or coarser shapes), or raise the limit in cad.config.json.',
  },
  'design.missing': {
    levels: ['refused'],
    meaning: 'There is no design (its .js and .json) at the place given.',
    fix: 'Check the name (<project>/<object>), or make it with cad new.',
  },
  'design.place': {
    levels: ['refused'],
    meaning: "A design file is not in a project's objects folder, so it is not run.",
    fix: 'Put it at projects/<project>/objects/<name>.js with its .json beside it.',
  },
  'design.run': {
    levels: ['refused'],
    meaning: 'The design failed as it ran: the error it gave is in the message.',
    fix: 'Read the error and the line it names, and correct the design.',
  },
  'design.sandbox': {
    levels: ['refused'],
    meaning:
      "The design tried something the sandbox does not allow: an import outside the kit's list, a CommonJS file, or reaching Node's own modules.",
    fix: 'Import only what the message lists, as ES modules; do the work in the design itself.',
  },
  'design.time': {
    levels: ['refused'],
    meaning: 'The design ran longer than its time limit, and was stopped.',
    fix: 'Make the design quicker, or raise the limit in cad.config.json.',
  },
  'design.unknown': {
    levels: ['refused'],
    meaning: 'The design reads a variable it does not have.',
    fix: 'Add it to the .json\'s variables, or its rule set to "uses" (the message offers the nearest).',
  },
  'edit.address': {
    levels: ['refused'],
    meaning: 'cad set was given a place to change that the file does not have.',
    fix: 'Name it as <id>.<field>, <list>.<n>.<field> or a top-level field, as the message lists.',
  },
  'edit.ambiguous': {
    levels: ['refused'],
    meaning: 'A name matches more than one entry.',
    fix: 'Say which, as the message offers.',
  },
  'edit.broken': {
    levels: ['refused'],
    meaning: "The edit would break the file's JSON, so nothing was changed.",
    fix: 'Give the value as JSON, or as plain text.',
  },
  'edit.build': {
    levels: ['refused'],
    meaning: 'The edit would leave something that does not build, so nothing was changed.',
    fix: 'Read the reason in the message, and change what it names first.',
  },
  'edit.dangling': {
    levels: ['refused'],
    meaning: 'The edit would leave entries naming what is no longer there, so nothing was changed.',
    fix: 'Change or remove the entries the message names, first or with it.',
  },
  'edit.duplicate': {
    levels: ['refused'],
    meaning: 'An entry of that id is there already.',
    fix: 'Give the new entry another id.',
  },
  'edit.generated': {
    levels: ['refused'],
    meaning: "The entry is made by the assembly's generated frame, so it is not in the file to change.",
    fix: "Change the frame's own fields (frame.profile, frame.inside, frame.join), or write the frame out.",
  },
  'edit.incomplete': {
    levels: ['refused'],
    meaning: "A new entry lacks what it needs, such as a variable's value and rule, or a fasten's screw and parts.",
    fix: 'Give what the message lists.',
  },
  'edit.kind': {
    levels: ['refused'],
    meaning: "An assembly's kind is not fit.",
    fix: 'Make it a fit: a mechanism is a fit with joints, a machine a fit with a task.',
  },
  'edit.move': {
    levels: ['refused'],
    meaning: 'cad move was asked to move something it does not move, or a guide off its beam.',
    fix: 'Move items and guides only; change others with cad set.',
  },
  'edit.name': {
    levels: ['refused'],
    meaning: 'A name is not lower case with dashes, or not <project>/<name>.',
    fix: 'Give names in lower case with dashes.',
  },
  'edit.nothing': {
    levels: ['refused'],
    meaning: 'There is nothing to put the new entry in place of.',
    fix: 'Check the items named, or add the entry with cad add.',
  },
  'edit.object': {
    levels: ['refused'],
    meaning: 'An item names an object, a variant or an assembly the project does not have.',
    fix: 'Use one of the names the message lists (it offers the nearest).',
  },
  'browser.needs-node': {
    levels: ['refused'],
    meaning: 'This work needs Node (the disc, threads, programs, the sandbox or the board engine) and a page has none.',
    fix: 'Do this part in Node, or build only a trusted design from files held in memory.',
  },
  'host.packages': {
    levels: ['refused'],
    meaning: "The host in use cannot look up where the kit's packages are installed.",
    fix: "Run this with Node's host, or give the host a resolveFrom.",
  },
  'edit.part': {
    levels: ['refused'],
    meaning: 'A fit or a fasten names an item or a part that is not there.',
    fix: 'Use one of the items or parts the message lists.',
  },
  'edit.path': {
    levels: ['refused'],
    meaning: 'There is no place in the JSON to add the value to.',
    fix: 'Add the place first, or name one that is there.',
  },
  'edit.referenced': {
    levels: ['refused'],
    meaning: 'An entry to remove is named by others.',
    fix: 'Remove them first, or add --with-refs to remove them with it.',
  },
  'edit.refs': {
    levels: ['pass'],
    meaning: 'The names in the entries changed are all in the assembly.',
    fix: 'Nothing to do.',
  },
  'edit.renumber': {
    levels: ['refused'],
    meaning: 'The edit would renumber entries that have no id of their own, which others name by number.',
    fix: 'Give those entries ids first.',
  },
  'edit.rule': {
    levels: ['refused'],
    meaning: 'The edit would leave a rule set that its check fails, so nothing was changed.',
    fix: 'Read the reason in the message, and give the rule what it needs.',
  },
  'edit.twice': {
    levels: ['refused'],
    meaning:
      'The key an edit would change, or an object it is in, is written more than once in the file. Only the last is read, so an edit could change one that is not.',
    fix: 'Remove all but one of them from the file by hand, then make the edit again.',
  },
  'edit.unread': {
    levels: ['refused', 'info'],
    meaning: 'A name is not a rule this check can read, or the frame was not expanded here.',
    fix: 'Name a rule of the set; run cad check on the assembly to expand its frame.',
  },
  'edit.value': {
    levels: ['refused'],
    meaning: 'A value starts like JSON and is not.',
    fix: 'Write it as JSON (in single quotes in the shell), or as plain text.',
  },
  'edit.what': {
    levels: ['refused'],
    meaning: 'cad add was asked to add something it does not add.',
    fix: 'Add one of the kinds the message lists.',
  },
  'engine.unknown': {
    levels: ['refused'],
    meaning: '"engine" in cad.config.json is not one cad knows.',
    fix: 'Set it to "manifold" (with manifold-3d installed) or "jscad", or leave it out.',
  },
  'fasten.load': {
    levels: ['pass', 'info', 'warn'],
    meaning: "What a screwed joint carries, shared out to its screws, from the assembly's loads.",
    fix: 'Read the share each screw takes; where it warns, give the load path the message asks.',
  },
  'fasten.suggest': {
    levels: ['info'],
    meaning: 'A hole fit and a fit that fastens are one screwed joint: a fasten would say both and check the screw.',
    fix: 'Put a fasten in their place (cad add fasten).',
  },
  'fea.coarse': {
    levels: ['warn'],
    meaning: "An analysis's part has much of itself in members only a cell or two thick, where the stiffness is rough.",
    fix: 'Use a smaller cell.',
  },
  'fea.deflection': {
    levels: ['pass', 'info', 'fail'],
    meaning: 'How far an analysed part deflects under its load, against the limit given.',
    fix: 'Stiffen the part (thicker where it bends), or ease the limit if it is too strict.',
  },
  'fea.part': {
    levels: ['fail'],
    meaning: 'An analysis names a part the design does not have.',
    fix: "Name one of the design's parts.",
  },
  'fea.report': {
    levels: ['info'],
    meaning: 'Where the analysis report was written.',
    fix: 'Nothing to do: open the report.',
  },
  'fea.settled': {
    levels: ['pass', 'warn'],
    meaning: 'Whether an analysis has settled: its stiffness and peak stress against a coarser grid.',
    fix: 'Where it has not, use a smaller cell.',
  },
  'fea.slow': {
    levels: ['info'],
    meaning: 'The finite-element solve took the slow way, and why.',
    fix: 'A larger cell, or the setting the message names, speeds it.',
  },
  'fea.strength': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: "An analysed part's peak stress under each load, against its material's strength and the margin asked.",
    fix: 'Thicken the part where the stress peaks, round its inside corners, or use a stronger material.',
  },
  'fea.unverified': {
    levels: ['warn'],
    meaning: "A safety-critical analysis has no verification: rulecad's analysis is a design aid.",
    fix: 'Test the part, or have it analysed independently, and record that under "verification".',
  },
  'fea.verified': {
    levels: ['pass'],
    meaning: 'A safety-critical analysis is verified, by the records named.',
    fix: 'Nothing to do.',
  },
  'fea.volume': {
    levels: ['pass', 'info', 'fail'],
    meaning: "An optimised part's volume, against the share asked.",
    fix: 'Where it fails, run the optimisation again with more steps, or change the volume asked.',
  },
  fit: {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'A fit between two items: the clearance or press between them, against the fit asked.',
    fix: "Draw the parts to the fit the finding names (the fit's rule from the printer's rule set).",
  },
  'fit.engage': {
    levels: ['pass', 'fail'],
    meaning: 'How far one item engages the other along the joint that holds them.',
    fix: 'Lengthen the engagement, or add the joint the message says is missing.',
  },
  'fit.holes': {
    levels: ['pass', 'fail'],
    meaning: "Whether two items' holes line up.",
    fix: 'Move the holes (or the items) so they line up.',
  },
  'fit.magnet': {
    levels: ['fail'],
    meaning: 'A magnet fit could not be checked: the error it gave.',
    fix: 'Read the error, and give the fit what it asks.',
  },
  'fit.magnet.load': {
    levels: ['pass', 'info'],
    meaning: "A magnet fit's pull, and its hold against the load given.",
    fix: 'Give load to have it checked.',
  },
  'fit.missing': {
    levels: ['fail'],
    meaning: 'A fit names an item or a part that is not there.',
    fix: 'Use one of the items or parts the message lists.',
  },
  'fit.pin': {
    levels: ['fail'],
    meaning: 'A pin fit could not be checked: the error it gave.',
    fix: 'Read the error, and give the fit what it asks.',
  },
  'fit.pin.load': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      "A pin fit's strength under the load given: the pin's own, and that of the weaker of the two parts it is in.",
    fix: 'Nothing to do; a thicker pin or less load where it is short.',
  },
  'fit.range': {
    levels: ['fail'],
    meaning: "A fit's figure lies outside the range its rule allows.",
    fix: 'Give a figure within the range the message names.',
  },
  'fit.seat': {
    levels: ['pass', 'warn', 'fail'],
    meaning:
      "A bearing's seat: how much of its race the pocket holds, and its press on the project's printer, or that a figure of the printer's is no number, so it was not judged.",
    fix: 'Deepen the pocket, or draw it with bearingSeat; where it was not judged, put right the figure the message names.',
  },
  'fitting.margin': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: "A frame's fitting against the load the frame puts on it, with the margin asked.",
    fix: 'A larger or stronger fitting, or more of them.',
  },
  'frame.generated': {
    levels: ['pass', 'info'],
    meaning: "The assembly's frame expands: what it makes, and its size.",
    fix: 'Nothing to do.',
  },
  'frame.heat': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      "A frame's beams against the heat of what they carry (a motor, a heater) and their material's softening point.",
    fix: 'Move the heat away from printed beams, or print them in a plastic that softens higher.',
  },
  'frame.nut': {
    levels: ['pass', 'fail'],
    meaning: 'Slot nuts in the same slot run into each other, or into something else there.',
    fix: 'Move the joins apart along the beam.',
  },
  'frame.preload': {
    levels: ['pass', 'info'],
    meaning: "A slot-nut join's preload, from the torque it is tightened to.",
    fix: 'Nothing to do: tighten to the torque the finding names.',
  },
  'frame.refused': {
    levels: ['refused'],
    meaning: 'The edit would leave a frame that does not expand, so nothing was changed.',
    fix: 'Read the reason in the message.',
  },
  'frame.size': {
    levels: ['info', 'warn', 'fail'],
    meaning: 'Sizing a frame: the profile chosen for its loads, or that none of those given carries them.',
    fix: 'Allow larger profiles, add braces, or lower the loads.',
  },
  'frame.size.unchecked': {
    levels: ['info'],
    meaning: 'Some of the frame sizing was not checked, and why.',
    fix: 'Nothing to do: a note of what was not checked.',
  },
  'frame.solve': {
    levels: ['fail'],
    meaning: 'The frame could not be solved: the error it gave.',
    fix: 'Read the error; usually a beam is not joined, or nothing holds the frame.',
  },
  'frame.square': {
    levels: ['warn', 'fail'],
    meaning: "How square the frame's bays can be built, from the cut list and the joins' play.",
    fix: 'Tighter cuts, squaring jigs, or braces.',
  },
  'gait.clearance': {
    levels: ['pass', 'fail'],
    meaning: "A walking machine's swinging legs against the ground: below it, a leg drags.",
    fix: 'A higher body, a bigger lift, or a knee bent the other way.',
  },
  'gait.from': {
    levels: ['info'],
    meaning:
      "A pose named to start from does not set every joint, so the file starts and ends at the cycle's first frame.",
    fix: 'Give the pose every joint, or leave it out.',
  },
  'gait.sweep': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A walking machine's parts swept through its gait: whether any part hits another.",
    fix: 'Move or shorten the parts that hit, or change the gait.',
  },
  'gait.torque': {
    levels: ['warn'],
    meaning: "A joint's torque through the gait is not checked: nothing drives it.",
    fix: 'Give the joint a motor.',
  },
  'guide.budget': {
    levels: ['info'],
    meaning: "What a guide adds to the machine's error budget along its travel.",
    fix: 'Nothing to do: figures to read.',
  },
  'guide.coupler': {
    levels: ['pass', 'warn'],
    meaning: "A lead screw's coupler against the motor's shaft and the screw.",
    fix: 'Use the coupler the finding names.',
  },
  'guide.drive': {
    levels: ['info'],
    meaning: 'How a guide is driven: its belt or lead screw and its motor.',
    fix: 'Nothing to do: a note of the drive.',
  },
  'guide.endstop': {
    levels: ['info'],
    meaning: "A guide's endstop and where it trips.",
    fix: 'Nothing to do: a note of the endstop.',
  },
  'guide.jig': {
    levels: ['info', 'fail'],
    meaning: "The printed jig that lines a guide's rail up, or why there is none.",
    fix: 'Read the reason; line the rail up by hand where there is no jig.',
  },
  'guide.rating': {
    levels: ['info'],
    meaning: "A guide's rated loads against those it carries.",
    fix: 'Nothing to do: figures to read.',
  },
  'guide.travel': {
    levels: ['info'],
    meaning: "A guide's travel along its beam.",
    fix: 'Nothing to do: a figure to read.',
  },
  'inplace.bed': {
    levels: ['pass', 'fail'],
    meaning: 'Parts printed in place each stand on the bed: one that starts on another cannot come apart.',
    fix: 'Give each part a face on the bed.',
  },
  'inplace.first-layer': {
    levels: ['pass', 'fail'],
    meaning:
      'Parts printed in place stand far enough apart on the first layer, with its spread (print_gap and twice foot).',
    fix: 'Move the parts apart there, to the gap the finding names.',
  },
  'inplace.gap': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'Parts printed in place are far enough apart everywhere (print_gap) to print apart.',
    fix: 'Move the parts apart where the finding says; install manifold-3d to have the gaps measured.',
  },
  'inplace.parts': {
    levels: ['fail'],
    meaning: 'A design printed in place returns fewer than two parts.',
    fix: 'Return the parts that move apart as named parts ({ housing, sun, ... }), each described in the .json.',
  },
  'inplace.support': {
    levels: ['pass', 'fail'],
    meaning: 'Something printed in place needs support, and no support can come out from between the parts.',
    fix: 'Narrow the span to what the printer bridges, or give the underside something to start on.',
  },
  'jig.drill': {
    levels: ['warn'],
    meaning: 'A drilling operation has no drill guide, and why.',
    fix: 'Drill it by hand, measured, or change the operation so a guide fits.',
  },
  'jig.print': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: "A printed jig's own print check.",
    fix: "Read the jig's finding as any print finding.",
  },
  'jig.square': {
    levels: ['warn'],
    meaning: 'A join has no squaring corner jig that fits, and why.',
    fix: "Square the join with an engineer's square.",
  },
  'jig.tap': {
    levels: ['warn'],
    meaning: 'A tapping operation has no tap guide, and why.',
    fix: 'Tap it by hand, square.',
  },
  'join.drop': {
    levels: ['info'],
    meaning: 'How far a beam that hangs from one join drops, or that its drop is not predicted.',
    fix: 'Give the profile its second moments and its material a modulus to have it predicted.',
  },
  'join.end': {
    levels: ['pass', 'warn'],
    meaning: 'Beam ends that no join closes.',
    fix: 'Join or cap the open ends.',
  },
  'join.geometry': {
    levels: ['pass', 'fail'],
    meaning: 'Whether a join is made as it is drawn: its beams meet where it says.',
    fix: 'Move the beams to meet, or change the join, as the finding says.',
  },
  'join.stiffness': {
    levels: ['info'],
    meaning: "A join's stiffness, which the frame check uses.",
    fix: 'Nothing to do: a figure to read.',
  },
  'joint.moment': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning: "The moment a joint's bearings or carriage take, against their rating.",
    fix: 'Larger bearings or carriages, set further apart, or less load.',
  },
  'joint.moment.mass': {
    levels: ['warn'],
    meaning: 'Some parts have no mass known, so they weigh nothing in the moment.',
    fix: 'Give their rule sets a mass.',
  },
  'joint.range': {
    levels: ['fail'],
    meaning: 'A pose puts joints outside their range.',
    fix: "Give poses within the joints' ranges, or widen them.",
  },
  'joint.running': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A running fit on a joint's pin: the bore against the pin, after a printed bore comes out small.",
    fix: 'Draw the bore to the size the finding names.',
  },
  json: {
    levels: ['refused'],
    meaning: 'A file is not valid JSON.',
    fix: 'Correct the JSON at the place the message names.',
  },
  'kit.check': {
    levels: ['refused'],
    meaning: 'cad check fails the design, and a kit is written only for a design that passes.',
    fix: 'Fix the checks the message lists, then run cad kit again.',
  },
  'kit.empty': {
    levels: ['refused'],
    meaning: 'The design has nothing to build a kit from: no beams, nothing printed and nothing bought.',
    fix: 'Give the assembly its parts.',
  },
  'kit.order': {
    levels: ['refused'],
    meaning: 'The order of assembly is stuck, so there is no build to write.',
    fix: 'Open a way to the item named, or change the order.',
  },
  'kit.pictures': {
    levels: ['refused'],
    meaning: 'cad kit --pictures was given no preview to draw with.',
    fix: 'Run it where the preview is installed.',
  },
  'link.deflection': {
    levels: ['info'],
    meaning: "How far a machine's tool drops under its load, link by link, by finite elements from the parts as drawn.",
    fix: 'Nothing to do: stiffen the link that gives the most.',
  },
  'lint.numbers': {
    levels: ['pass', 'fail'],
    meaning:
      'Every measurement is a variable: numbers other than 0, 1 and 2 in a design, or in the files of the workspace it imports, fail, as does a sum made of them alone. A file a script of the workspace wrote, that says so on its first line, is let through.',
    fix: "Put each number in the design's variables, with its rule, or in a rule set.",
  },
  loop: {
    levels: ['pass', 'fail'],
    meaning: 'A closed loop of joints: whether it closes in each pose, within a gap and an angle.',
    fix: 'Change the lengths or the joints so the loop closes.',
  },
  'mass.parts': {
    levels: ['info'],
    meaning: 'The mass printed, and the heaviest parts.',
    fix: 'Nothing to do: figures to read.',
  },
  'measure.source': {
    levels: ['refused'],
    meaning: '--rules was given without --source.',
    fix: 'Say where the model comes from, with --source.',
  },
  'measured.assembly': {
    levels: ['refused'],
    meaning: 'cad measured names no assembly there is.',
    fix: 'Give <project>/<assembly>.',
  },
  'measured.name': {
    levels: ['refused'],
    meaning: "A measured figure is not named as <set>.<rule>, or by its check's code.",
    fix: "Name it as x1c.press, or by its check's code (task.accuracy).",
  },
  'measured.rule': {
    levels: ['refused'],
    meaning: 'A measured figure names a rule its set does not have.',
    fix: 'Add it with --rule "what it is", or give the assembly first to measure a prediction.',
  },
  'measured.strike': {
    levels: ['refused'],
    meaning: 'The ledger has no row, or more than one, for the date and name given to strike.',
    fix: 'Name the row as cad history shows it, with its figure where there are several.',
  },
  'measured.unit': {
    levels: ['refused'],
    meaning: "A measured figure is given in another unit than the rule's.",
    fix: "Give it in the rule's unit.",
  },
  'measured.usage': {
    levels: ['refused'],
    meaning: 'cad measured was given the wrong arguments.',
    fix: 'Give them as the usage line says.',
  },
  'measured.value': {
    levels: ['refused'],
    meaning: 'A measured figure is missing after its "=", or is not one the rule takes.',
    fix: 'Give the figure measured (name=0.25), as the message says.',
  },
  'mesh.bevel': {
    levels: ['fail'],
    meaning: "Two bevel gears' cones do not meet at one point, so they do not mesh.",
    fix: 'Move one along its axis until the apexes meet.',
  },
  'mesh.face': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "How much of two meshed gears' faces overlap along their axes.",
    fix: "Move one along its axis (its anchor's height, a spacer) until the faces line up.",
  },
  'mesh.ratio': {
    levels: ['info', 'warn'],
    meaning: "A gear pair's ratio, as a note, or against the joints' ratio where they differ.",
    fix: "Make the joints' ratio the gears' (their tooth counts).",
  },
  'motor.accel': {
    levels: ['info', 'warn', 'fail'],
    meaning:
      'Whether a motor gives the torque the load takes at the acceleration and speed asked: short of it, the motor stalls.',
    fix: 'Lower the acceleration or the speed, change the ratio, or use a stronger motor.',
  },
  'motor.axis': {
    levels: ['pass', 'fail'],
    meaning: "A motor's shaft against the joint it drives: square to a belt's travel, or along a lead screw.",
    fix: 'Turn the motor so its shaft lies as the finding says.',
  },
  'motor.driver': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A motor's driver against the current it is set to; nothing is checked where no driver is named.",
    fix: 'Name a bought driver item, and set the current within its rating.',
  },
  'motor.heat': {
    levels: ['pass', 'info', 'warn'],
    meaning:
      "A motor's case temperature against the softening point of the printed part it is mounted on; not checked where that plastic's rule set gives none.",
    fix: 'Lower the current, cool the motor, or mount it on a plastic that softens higher; give a set with none a softening rule.',
  },
  'motor.holds': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'Whether a joint holds its load with the power off: a brake, a lead screw that locks, or nothing.',
    fix: 'Add a brake, a lead screw that locks, or a counterweight.',
  },
  'motor.loads': {
    levels: ['warn'],
    meaning: "A motor's loads are not all known, so its torque is not fully checked.",
    fix: 'Give the masses and loads the finding names.',
  },
  'motor.model': {
    levels: ['info'],
    meaning: 'A motor of the assembly: its model, mass and what it drives.',
    fix: 'Nothing to do: a note.',
  },
  'motor.mount': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      "A motor's mount: its plate found at its screw holes, and the mount's own check in the plate's own material.",
    fix: "Draw the plate where the motor's screws go, or read the mount's finding.",
  },
  'motor.speed': {
    levels: ['info', 'fail'],
    meaning: 'The speed a motor is asked for, against what it does.',
    fix: 'Lower the speed or change the ratio, or use a faster motor.',
  },
  'motor.torque': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      'The torque a joint needs (through a gait, a task or its load), against what its motor gives, with the margin asked.',
    fix: 'A stronger motor, more ratio, or less load.',
  },
  'name.clash': {
    levels: ['refused'],
    meaning: 'A project has an assembly and an object of the same name, so cad cannot tell which is meant.',
    fix: 'Rename one of them.',
  },
  'object.exists': {
    levels: ['refused'],
    meaning: 'cad new was asked for an object that is already there.',
    fix: 'Change its variables with cad set <project>/<name> name=value.',
  },
  'object.no-name': {
    levels: ['warn'],
    meaning: 'The object has no "name".',
    fix: "Give it the file's name, so links and releases say what it is.",
  },
  'object.material': {
    levels: ['info', 'warn'],
    meaning:
      'What the object\'s own "material" is read as, where that is not plain: a name the kit does not know (a warning: it is judged as the project\'s plastic), one read in part, "plastic" alone, or a metal, whose part is still drawn and checked as a print.',
    fix: 'Name a material the kit has a rule set for (cad rules list names them), or add its set to rules/.',
  },
  'option.not-taken': {
    levels: ['refused'],
    meaning: 'An option was given that this command does not take.',
    fix: 'Run cad help <command> for the options it takes.',
  },
  'optimise.memory': {
    levels: ['refused'],
    meaning:
      'An optimisation would hold more memory than building a design may use, so it was not run during the build. Or CAD_OPTIMISE_MEMORY is not a number of megabytes.',
    fix: 'Run it on its own first with cad optimise <project>/<object>: builds and checks then read the result it keeps. Or set CAD_OPTIMISE_MEMORY to a number of megabytes, 16 or more.',
  },
  'option.unknown': {
    levels: ['refused'],
    meaning: 'There is no option by that name.',
    fix: 'Run cad help <command> for the list (the message offers the nearest).',
  },
  'option.value': {
    levels: ['refused'],
    meaning:
      'An option needs a value after it, was given one it cannot take (--depth abc), or takes none and was given one (--json=yes).',
    fix: 'Give the value after the option, or joined to it by an = (--bump minor, --bump=minor); the message says what it takes.',
  },
  'outline.schema': {
    levels: ['fail'],
    meaning: "A profile's outline file does not match its schema.",
    fix: 'Correct the outline at the place the finding names.',
  },
  'output.link': {
    levels: ['refused'],
    meaning: 'cad would write or remove through a link, so it did not.',
    fix: "Keep the folder a plain folder of the workspace's own.",
  },
  overlap: {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'Items of an assembly that overlap where nothing says they meet, in a pose.',
    fix: 'Move the items apart, or say how they meet (a fit or a join).',
  },
  'planetary.phase': {
    levels: ['fail'],
    meaning: 'A planet cannot mesh with the output ring where it is placed.',
    fix: 'Make every tooth count a multiple of the planets, or place the planets where they mesh.',
  },
  'plate.bed': {
    levels: ['fail'],
    meaning:
      "A part is bigger than the printer's bed (printer.bed) takes with the plate's gap left at each edge, so it has no plate.",
    fix: 'Split it or turn it.',
  },
  'plate.near': {
    levels: ['warn'],
    meaning:
      "Two parts of a plate are nearer each other on the first layer than the printer's print_gap and twice its foot, so they print as one.",
    fix: 'Move the parts apart on the plate, or say in the plate that they meet (a fit, a joint or printInPlace).',
  },
  'plate.reference': {
    levels: ['fail'],
    meaning: 'A plate names references, which are not printed.',
    fix: 'Take the references off the plate.',
  },
  'plates.empty': {
    levels: ['refused'],
    meaning: 'The assembly has nothing printed to put on a plate.',
    fix: 'Check that its items are printed objects.',
  },
  'plot.empty': {
    levels: ['fail'],
    meaning: 'The drawing has no strokes.',
    fix: 'Give the drawing its strokes (an SVG with paths).',
  },
  'plot.sheet': {
    levels: ['fail'],
    meaning: 'A stroke leaves the sheet: the drawing is larger than it.',
    fix: 'Scale the drawing down, or use a larger sheet.',
  },
  'plot.time': {
    levels: ['info'],
    meaning: 'How long the plot or the gait takes, and its lengths.',
    fix: 'Nothing to do: figures to read.',
  },
  poses: {
    levels: ['pass'],
    meaning: 'The poses checked.',
    fix: 'Nothing to do.',
  },
  'power.supply': {
    levels: ['warn'],
    meaning: 'There is no supply among the bought items, so nothing checks the power.',
    fix: 'Add a supply as a bought item.',
  },
  'print.reference': {
    levels: ['pass'],
    meaning: 'An object marked as a reference is not printed, so it gets no print checks.',
    fix: 'Nothing to do.',
  },
  'program.limit': {
    levels: ['refused'],
    meaning:
      'CAD_PROGRAM_SECONDS, the longest a program cad starts (git, gh) may run, is not a number of seconds, 0 or more.',
    fix: 'Set it to a number of seconds (0 for no limit), or take it out of the environment for the usual limits.',
  },
  'program.stalled': {
    levels: ['refused'],
    meaning:
      'A program cad started (git, or gh for a short link) had not finished within its time limit, so cad stopped it. The message names the program and what cad was doing.',
    fix: 'Put right what held it up (a slow or broken network, a password or sign-in it was waiting for), then run the command again. CAD_PROGRAM_SECONDS, in seconds, gives the programs longer (0 for no limit).',
  },
  'project.exists': {
    levels: ['pass', 'refused'],
    meaning: 'cad new was asked for a project that is there already: nothing to change, or it would change fields.',
    fix: 'Change its fields with cad set <project> field=value.',
  },
  'project.material': {
    levels: ['pass', 'refused'],
    meaning:
      "The project's material, from which printed fittings are sized, or that it is not a material the kit knows.",
    fix: 'Name a material rule set (pla, petg, ...).',
  },
  'project.missing': {
    levels: ['refused'],
    meaning: 'There is no such project.',
    fix: 'Make it with cad new <project>.',
  },
  'project.printer': {
    levels: ['pass', 'refused'],
    meaning: "The project's printer, against which prints are checked, or that it names no printer rule set.",
    fix: 'Name a printer rule set (x1c, mk4, ...), or draft your own with cad rules draft printer <name>.',
  },
  'release.host': {
    levels: ['refused'],
    meaning: 'A release is kept in git, and this workspace is held in memory or by a host that cannot.',
    fix: 'Release from a workspace on disk, in a git repository.',
  },
  'requires.unused': {
    levels: ['fail'],
    meaning: 'An assembly requires an object that nothing in it uses.',
    fix: 'Take the requirement out, or use the object.',
  },
  'requires.version': {
    levels: ['pass', 'fail'],
    meaning: "An assembly's required version range against the object's version.",
    fix: 'Release the object at a version in range, or widen the range.',
  },
  'rods.span': {
    levels: ['pass', 'fail'],
    meaning: "How far a guide's rods sag under the carriage's load (by Roark's formula, an estimate).",
    fix: 'Thicker rods, a shorter span, or less load.',
  },
  'rules.alias': {
    levels: ['info'],
    meaning: "A rule of your set is also read under the vocabulary's name for it.",
    fix: "Nothing to do; rename the rule to the vocabulary's name if you like.",
  },
  'rules.changed': {
    levels: ['info'],
    meaning: "The kit's rule set has a newer figure than your copy.",
    fix: 'Copy the figures you want, or cad rules update <set>.',
  },
  'rules.draft': {
    levels: ['warn', 'fail'],
    meaning: "A drafted rule set still has the draft's figures or placeholder names.",
    fix: "Fill each from the maker's sheet, and rename each for what it is.",
  },
  'rules.estimate': {
    levels: ['warn'],
    meaning: 'The design rests on estimates, not measurements.',
    fix: 'Measure each and settle it with cad measured.',
  },
  'rules.name': {
    levels: ['refused'],
    meaning: '"printer" names whichever printer a project prints on, so a rule set cannot be named printer.',
    fix: 'Give the set a name of its own, as mk3s.',
  },
  'rules.new': {
    levels: ['info'],
    meaning: "The kit's rule set now has rules your copy lacks.",
    fix: 'Copy the ones you want, or cad rules update <set> adds them and keeps yours.',
  },
  'rules.same': {
    levels: ['info'],
    meaning: "Your copy of a rule set is the kit's as it is: nothing in it is yours.",
    fix: "You can delete it; the next design to use it copies the kit's in.",
  },
  schema: {
    levels: ['pass', 'warn', 'fail', 'refused'],
    meaning: "The workspace's files against their schemas.",
    fix: 'Correct the field at the place the finding names.',
  },
  'screw.buckling': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A lead screw's thrust (from its motor's holding torque) against its buckling load.",
    fix: 'A thicker screw, a shorter span, or ends held more stiffly.',
  },
  'screw.whip': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A lead screw's fastest speed against its critical speed, where it whips.",
    fix: 'A thicker screw, a shorter span, or give the motor a "speed" if it never runs that fast.',
  },
  'screwLoad.margin': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A fastened joint's screws against the load each carries, with the margin asked.",
    fix: 'A larger thread, more screws, or less load.',
  },
  'seat.drawn': {
    levels: ['info'],
    meaning: 'How a bearing or shaft seat is drawn, and the fit it rests on.',
    fix: 'Nothing to do: the sizes to check on a test print.',
  },
  'set.range': {
    levels: ['refused'],
    meaning: "A value set (cad set, or cad check --set) is outside its variable's tweak range, or is not a number.",
    fix: 'Give a number within the range the message names, or change the range first if it should go there.',
  },
  'service.mount': {
    levels: ['info'],
    meaning: 'How a device is mounted on the frame, and what holds it.',
    fix: 'Nothing to do: a note.',
  },
  'shaft.bore': {
    levels: ['fail'],
    meaning: "A part on a motor's shaft does not go round it at some place along it.",
    fix: "Draw the part's bore round the shaft there.",
  },
  'shaft.flat': {
    levels: ['pass', 'fail'],
    meaning: "A part on a D-shaft: whether its bore meets the shaft's flat.",
    fix: "Draw the bore's flat where the shaft's is.",
  },
  'shaft.hoop': {
    levels: ['pass', 'info', 'warn', 'fail'],
    meaning:
      "The hoop stress a pressed part's bore takes on a shaft, against its plastic, or why it was not judged: no strength is known for its metal, or the stress could not be worked out.",
    fix: "A thicker wall round the bore, or a looser press; where it was not judged, name the metal's alloy, or put right the figure the message names.",
  },
  'shaft.motor': {
    levels: ['fail'],
    meaning: 'A shaft fit names two items, neither a motor.',
    fix: 'Name the motor as one of the two.',
  },
  'shaft.part': {
    levels: ['fail'],
    meaning: 'A shaft fit names a part that is not there.',
    fix: "Name one of the item's parts.",
  },
  'shaft.seat': {
    levels: ['fail'],
    meaning: 'The part is not on the shaft.',
    fix: 'Move the part on to the shaft.',
  },
  'shaft.slide': {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'Whether a part held on a shaft by its press slides under its load.',
    fix: 'A tighter press, a flat, or a set screw.',
  },
  'stream.axes': {
    levels: ['warn'],
    meaning: 'The machine has more axes than the streamer steps on its board, so send.mjs refuses the file.',
    fix: 'Use a board with more driver slots, or fewer axes.',
  },
  'stream.wiring': {
    levels: ['info', 'fail'],
    meaning: "A motor's wiring against the slot the streamer steps it on.",
    fix: 'Wire the motor to the slot the finding names.',
  },
  sweep: {
    levels: ['pass', 'warn', 'fail'],
    meaning: 'A joint swept through its range: whether anything collides on the way.',
    fix: 'Move the parts that collide, or narrow the range.',
  },
  'task.chain': {
    levels: ['fail'],
    meaning: "A machine's task could not make its chain: the error it gave.",
    fix: 'Read the error; give the task a chain of joints from the base to the tool.',
  },
  'task.time': {
    levels: ['info'],
    meaning: 'How long a move across the task takes, at the acceleration planned.',
    fix: 'Nothing to do: figures to read.',
  },
  'tool.strain': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A gripper's fingers at full close: their stress against their plastic's strength.",
    fix: 'Longer or thinner leaves, less travel, or a more flexible plastic.',
  },
  units: {
    levels: ['warn', 'fail', 'refused'],
    meaning: 'A unit in a file is not one rulecad draws in, or reads differently: every length is in millimetres.',
    fix: 'Give the figure in mm, or the unit the message names.',
  },
  var: {
    levels: ['refused'],
    meaning: "A design's variables could not be worked out: the error the variables gave.",
    fix: 'Read the message: it names the variable and what is wrong with it.',
  },
  'var.no-rule': {
    levels: ['warn'],
    meaning: 'Variables have no rule saying why they are what they are.',
    fix: 'Give each a "rule": why the value is what it is.',
  },
  'var.referenced': {
    levels: ['refused'],
    meaning: 'A variable to remove is read by others.',
    fix: 'Change them first, then remove it.',
  },
  'var.unknown': {
    levels: ['refused'],
    meaning: 'There is no variable by that name.',
    fix: 'Use one of the variables the message lists, or add it with --new, a unit and a rule.',
  },
  'vars.literal': {
    levels: ['info'],
    meaning: "How many of the design's variables are bare numbers, out of all of them.",
    fix: 'Nothing to do for a figure this design alone uses; put one that two designs share in a rule set, with its kind and source, and read it from there.',
  },
  'versions.link': {
    levels: ['refused'],
    meaning: 'cad would unpack or read a released version through a link, so it did not.',
    fix: "Keep the versions folder a plain folder of the workspace's own.",
  },
  'wire.gauge': {
    levels: ['pass', 'warn', 'fail'],
    meaning: "A wire's gauge against the current it carries; nothing is checked where no gauge is given.",
    fix: 'Give the wire a gauge that carries the current.',
  },
  'wire.length': {
    levels: ['info'],
    meaning: "A wire's length with its loop, and how it changes as the joints move.",
    fix: 'Nothing to do: cut it to the length given.',
  },
  'wire.run': {
    levels: ['info', 'warn'],
    meaning: "A wire's run along the frame and the clips that hold it.",
    fix: 'Nothing to do; move the run where it warns.',
  },
  'workspace.outside': {
    levels: ['refused'],
    meaning:
      "A design would read outside its own project's folder (through a link, a hard link, or the cache key), so it is not run.",
    fix: "Keep the design's files plain files of its own project, and the cache key outside the workspace.",
  },
  'workspace.root': {
    levels: ['refused'],
    meaning: 'A program opened a workspace without a folder, or with a memory host whose folder is not the one given.',
    fix: "Give openWorkspace the workspace's folder, and a memory host made with the same root.",
  },
  'workspace.untrusted': {
    levels: ['refused'],
    meaning: 'The workspace is not trusted to run its designs, or a design lies outside it.',
    fix: 'Read its designs, then run cad trust once in that workspace.',
  },
};
