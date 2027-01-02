<!-- written by node scripts/codes.mjs --write from each package's codes.mjs; do not edit by hand -->
# Finding codes

Every check in rulecad gives its findings in one shape: a level (`pass`, `info`, `warn` or `fail`), words for
people, and a code for programs, which stays the same whatever the words say. An input a library cannot work with
is refused with an error that carries a code too. This page lists every code each library gives: what it means,
and what to do when it fails or warns. A code given only as `info` is a note to read, not a fault.

A program reads the same list from the library itself: `import { codes } from '@rulecad/flexures/codes'` (each
library's `codes`, keyed by code). `cad check --json` gives `{ level, text, code, refs }` for each finding.

A code written with `*` is built from parts: `gait.*` is `gait.` and the name of the figure refused.

## @rulecad/cad

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `agents.topic` | info | The design uses something (a frame, a motor, gears, a board) that a topic note for AI agents covers, and the workspace has AGENTS.md but not that note. | Nothing to do for a person. An AI agent runs the npx cad agents command it names and reads the note. Said once a topic. |
| `agents.unknown` | refused | cad agents was given a topic it has no note on. | Use one of the topics it lists (npx cad agents --list says what each is about). |
| `assembly.exists` | refused | cad new was asked for an assembly that is already there. | Change it with cad set, cad add, cad move and cad remove. |
| `assembly.fastened` | warn | A part is fastened to one that moves on a joint, but is placed where it stands, so it stays put in every pose. | Put the part on the joint too (or its parent), so it moves with what it is fastened to. |
| `assembly.frequency` | info | A machine's lowest mode, from the tool's stiffness and the mass it carries. | Nothing to do: a figure to read; stiffen the links or lighten the tool to raise it. |
| `assembly.held` | pass | Every part turns or slides on a joint, or is fastened to the first item. | Nothing to do. |
| `assembly.ids` | fail | Two entries of an assembly share an id. | Give each its own id. |
| `assembly.loose` | pass, warn | Parts placed in an assembly that nothing holds: no join, fit, fasten or joint. | Give each a join, a fit that fastens, a fasten or a joint. |
| `assembly.missing` | refused | There is no assembly at the place given. | Check the name (<project>/<assembly>), or make it with cad new. |
| `assembly.order` | pass, fail | The order of assembly: each item can be reached and put in place after those before it. | Open a way to the item named, or change the order. |
| `assembly.set` | refused | A value an assembly gives an item (its set or from, a layout's, a pose's) goes nowhere: nothing inside the item has the name, the variable does not take the value, or the item's kind does not read the field. | Name an item inside and a variable of its object (foot.w), with a value in the variable's range; the refusal says the field, and the names there are. |
| `beam.coupon` | info, fail | A printed beam's coupon: the figures it predicts, to measure on a test print. | Print the coupon and measure it; where it is not predicted, read the error. |
| `beam.creep` | pass, warn, fail | A printed beam's sag after its plastic creeps under the frame's long-term load. | A deeper printed section, a shorter span, a stiffer plastic, or a bought beam. |
| `beam.printable` | pass, info, fail | Which of a frame's beams are printed, and whether each prints. | Read the finding for the beam named; a bought profile is cut, not printed. |
| `belt.length` | info | A belt's length to cut, round its pulley and idler. | Nothing to do: cut the belt to it. |
| `belt.rub` | pass, fail | Whether a belt rubs on a part along its run. | Move the part or the belt's line, or add an idler. |
| `belt.stretch` | info | How far a belt stretches under its tension and load, and the error that adds at the carriage. | Nothing to do: a figure to read; a wider belt stretches less. |
| `belt.tension` | pass, warn, fail | A belt's tension against its least static tension and its rated tension. | Set the tension the finding asks. |
| `bought.item` | info | A bought item of an assembly: what to buy, from its rule set. | Nothing to do: the parts list. |
| `browser.needs-node` | refused | This work needs Node (the disc, threads, programs, the sandbox or the board engine) and a page has none. | Do this part in Node, or build only a trusted design from files held in memory. |
| `cad.refused` | refused | cad refused the command for the reason its message gives: a refusal with no code of its own yet. | Read the message: it says what was wrong and what to give instead. |
| `command.unknown` | refused | There is no cad command by that name. | Run cad help for the list (the message offers the nearest). |
| `command.usage` | refused | A command was given the wrong arguments. | Give them as the usage line says. |
| `coupons.exists` | refused | projects/coupons is there already, and cad coupons keeps it as it is. | Rename yours first (projects/coupons-old) and run cad coupons again to get the kit's newest. |
| `design.empty` | refused | main() returned no shape. | Return a JSCAD solid, or named parts ({ cap, pillar }). |
| `design.limit` | refused | A design's time or memory limit (cad.config.json or the environment) is not a number of the unit it takes. | Give a number at least the least the message names, or leave it out for the default. |
| `design.link` | refused | cad would write through a link, or outside the workspace, so it wrote nothing there. | Keep the workspace's projects/, rules/ and models/ plain folders of its own. |
| `design.main` | refused | The design has no exported main(v). | Export a main function: export function main(v) { ... }. |
| `design.memory` | refused | The design used more memory than its limit, and was stopped. | Make the design lighter (fewer or coarser shapes), or raise the limit in cad.config.json. |
| `design.missing` | refused | There is no design (its .js and .json) at the place given. | Check the name (<project>/<object>), or make it with cad new. |
| `design.place` | refused | A design file is not in a project's objects folder, so it is not run. | Put it at projects/<project>/objects/<name>.js with its .json beside it. |
| `design.run` | refused | The design failed as it ran: the error it gave is in the message. | Read the error and the line it names, and correct the design. |
| `design.sandbox` | refused | The design tried something the sandbox does not allow: an import outside the kit's list, a CommonJS file, or reaching Node's own modules. | Import only what the message lists, as ES modules; do the work in the design itself. |
| `design.time` | refused | The design ran longer than its time limit, and was stopped. | Make the design quicker, or raise the limit in cad.config.json. |
| `design.unknown` | refused | The design reads a variable it does not have. | Add it to the .json's variables, or its rule set to "uses" (the message offers the nearest). |
| `edit.address` | refused | cad set was given a place to change that the file does not have. | Name it as <id>.<field>, <list>.<n>.<field> or a top-level field, as the message lists. |
| `edit.ambiguous` | refused | A name matches more than one entry. | Say which, as the message offers. |
| `edit.broken` | refused | The edit would break the file's JSON, so nothing was changed. | Give the value as JSON, or as plain text. |
| `edit.build` | refused | The edit would leave something that does not build, so nothing was changed. | Read the reason in the message, and change what it names first. |
| `edit.dangling` | refused | The edit would leave entries naming what is no longer there, so nothing was changed. | Change or remove the entries the message names, first or with it. |
| `edit.duplicate` | refused | An entry of that id is there already. | Give the new entry another id. |
| `edit.generated` | refused | The entry is made by the assembly's generated frame, so it is not in the file to change. | Change the frame's own fields (frame.profile, frame.inside, frame.join), or write the frame out. |
| `edit.incomplete` | refused | A new entry lacks what it needs, such as a variable's value and rule, or a fasten's screw and parts. | Give what the message lists. |
| `edit.kind` | refused | An assembly's kind is not fit. | Make it a fit: a mechanism is a fit with joints, a machine a fit with a task. |
| `edit.move` | refused | cad move was asked to move something it does not move, or a guide off its beam. | Move items and guides only; change others with cad set. |
| `edit.name` | refused | A name is not lower case with dashes, or not <project>/<name>. | Give names in lower case with dashes. |
| `edit.nothing` | refused | There is nothing to put the new entry in place of. | Check the items named, or add the entry with cad add. |
| `edit.object` | refused | An item names an object, a variant or an assembly the project does not have. | Use one of the names the message lists (it offers the nearest). |
| `edit.part` | refused | A fit or a fasten names an item or a part that is not there. | Use one of the items or parts the message lists. |
| `edit.path` | refused | There is no place in the JSON to add the value to. | Add the place first, or name one that is there. |
| `edit.referenced` | refused | An entry to remove is named by others. | Remove them first, or add --with-refs to remove them with it. |
| `edit.refs` | pass | The names in the entries changed are all in the assembly. | Nothing to do. |
| `edit.renumber` | refused | The edit would renumber entries that have no id of their own, which others name by number. | Give those entries ids first. |
| `edit.rule` | refused | The edit would leave a rule set that its check fails, so nothing was changed. | Read the reason in the message, and give the rule what it needs. |
| `edit.twice` | refused | The key an edit would change, or an object it is in, is written more than once in the file. Only the last is read, so an edit could change one that is not. | Remove all but one of them from the file by hand, then make the edit again. |
| `edit.unread` | refused, info | A name is not a rule this check can read, or the frame was not expanded here. | Name a rule of the set; run cad check on the assembly to expand its frame. |
| `edit.value` | refused | A value starts like JSON and is not. | Write it as JSON (in single quotes in the shell), or as plain text. |
| `edit.what` | refused | cad add was asked to add something it does not add. | Add one of the kinds the message lists. |
| `engine.unknown` | refused | "engine" in cad.config.json is not one cad knows. | Set it to "manifold" (with manifold-3d installed) or "jscad", or leave it out. |
| `fasten.load` | pass, info, warn | What a screwed joint carries, shared out to its screws, from the assembly's loads. | Read the share each screw takes; where it warns, give the load path the message asks. |
| `fasten.suggest` | info | A hole fit and a fit that fastens are one screwed joint: a fasten would say both and check the screw. | Put a fasten in their place (cad add fasten). |
| `fea.coarse` | warn | An analysis's part has much of itself in members only a cell or two thick, where the stiffness is rough. | Use a smaller cell. |
| `fea.deflection` | pass, info, fail | How far an analysed part deflects under its load, against the limit given. | Stiffen the part (thicker where it bends), or ease the limit if it is too strict. |
| `fea.part` | fail | An analysis names a part the design does not have. | Name one of the design's parts. |
| `fea.report` | info | Where the analysis report was written. | Nothing to do: open the report. |
| `fea.settled` | pass, warn | Whether an analysis has settled: its stiffness and peak stress against a coarser grid. | Where it has not, use a smaller cell. |
| `fea.slow` | info | The finite-element solve took the slow way, and why. | A larger cell, or the setting the message names, speeds it. |
| `fea.strength` | pass, info, warn, fail | An analysed part's peak stress under each load, against its material's strength and the margin asked. | Thicken the part where the stress peaks, round its inside corners, or use a stronger material. |
| `fea.unverified` | warn | A safety-critical analysis has no verification: rulecad's analysis is a design aid. | Test the part, or have it analysed independently, and record that under "verification". |
| `fea.verified` | pass | A safety-critical analysis is verified, by the records named. | Nothing to do. |
| `fea.volume` | pass, info, fail | An optimised part's volume, against the share asked. | Where it fails, run the optimisation again with more steps, or change the volume asked. |
| `fit` | pass, warn, fail | A fit between two items: the clearance or press between them, against the fit asked. | Draw the parts to the fit the finding names (the fit's rule from the printer's rule set). |
| `fit.engage` | pass, fail | How far one item engages the other along the joint that holds them. | Lengthen the engagement, or add the joint the message says is missing. |
| `fit.holes` | pass, fail | Whether two items' holes line up. | Move the holes (or the items) so they line up. |
| `fit.magnet` | fail | A magnet fit could not be checked: the error it gave. | Read the error, and give the fit what it asks. |
| `fit.magnet.load` | pass, info | A magnet fit's pull, and its hold against the load given. | Give load to have it checked. |
| `fit.missing` | fail | A fit names an item or a part that is not there. | Use one of the items or parts the message lists. |
| `fit.pin` | fail | A pin fit could not be checked: the error it gave. | Read the error, and give the fit what it asks. |
| `fit.pin.load` | pass, info, warn, fail | A pin fit's strength under the load given: the pin's own, and that of the weaker of the two parts it is in. | Nothing to do; a thicker pin or less load where it is short. |
| `fit.range` | fail | A fit's figure lies outside the range its rule allows. | Give a figure within the range the message names. |
| `fit.seat` | pass, warn, fail | A bearing's seat: how much of its race the pocket holds, and its press on the project's printer, or that a figure of the printer's is no number, so it was not judged. | Deepen the pocket, or draw it with bearingSeat; where it was not judged, put right the figure the message names. |
| `fitting.margin` | pass, info, warn, fail | A frame's fitting against the load the frame puts on it, with the margin asked. | A larger or stronger fitting, or more of them. |
| `frame.generated` | pass, info | The assembly's frame expands: what it makes, and its size. | Nothing to do. |
| `frame.heat` | pass, info, warn, fail | A frame's beams against the heat of what they carry (a motor, a heater) and their material's softening point. | Move the heat away from printed beams, or print them in a plastic that softens higher. |
| `frame.nut` | pass, fail | Slot nuts in the same slot run into each other, or into something else there. | Move the joins apart along the beam. |
| `frame.preload` | pass, info | A slot-nut join's preload, from the torque it is tightened to. | Nothing to do: tighten to the torque the finding names. |
| `frame.refused` | refused | The edit would leave a frame that does not expand, so nothing was changed. | Read the reason in the message. |
| `frame.size` | info, warn, fail | Sizing a frame: the profile chosen for its loads, or that none of those given carries them. | Allow larger profiles, add braces, or lower the loads. |
| `frame.size.unchecked` | info | Some of the frame sizing was not checked, and why. | Nothing to do: a note of what was not checked. |
| `frame.solve` | fail | The frame could not be solved: the error it gave. | Read the error; usually a beam is not joined, or nothing holds the frame. |
| `frame.square` | warn, fail | How square the frame's bays can be built, from the cut list and the joins' play. | Tighter cuts, squaring jigs, or braces. |
| `gait.clearance` | pass, fail | A walking machine's swinging legs against the ground: below it, a leg drags. | A higher body, a bigger lift, or a knee bent the other way. |
| `gait.from` | info | A pose named to start from does not set every joint, so the file starts and ends at the cycle's first frame. | Give the pose every joint, or leave it out. |
| `gait.sweep` | pass, warn, fail | A walking machine's parts swept through its gait: whether any part hits another. | Move or shorten the parts that hit, or change the gait. |
| `gait.torque` | warn | A joint's torque through the gait is not checked: nothing drives it. | Give the joint a motor. |
| `guide.budget` | info | What a guide adds to the machine's error budget along its travel. | Nothing to do: figures to read. |
| `guide.coupler` | pass, warn | A lead screw's coupler against the motor's shaft and the screw. | Use the coupler the finding names. |
| `guide.drive` | info | How a guide is driven: its belt or lead screw and its motor. | Nothing to do: a note of the drive. |
| `guide.endstop` | info | A guide's endstop and where it trips. | Nothing to do: a note of the endstop. |
| `guide.jig` | info, fail | The printed jig that lines a guide's rail up, or why there is none. | Read the reason; line the rail up by hand where there is no jig. |
| `guide.rating` | info | A guide's rated loads against those it carries. | Nothing to do: figures to read. |
| `guide.travel` | info | A guide's travel along its beam. | Nothing to do: a figure to read. |
| `host.packages` | refused | The host in use cannot look up where the kit's packages are installed. | Run this with Node's host, or give the host a resolveFrom. |
| `inplace.bed` | pass, fail | Parts printed in place each stand on the bed: one that starts on another cannot come apart. | Give each part a face on the bed. |
| `inplace.first-layer` | pass, fail | Parts printed in place stand far enough apart on the first layer, with its spread (print_gap and twice foot). | Move the parts apart there, to the gap the finding names. |
| `inplace.gap` | pass, warn, fail | Parts printed in place are far enough apart everywhere (print_gap) to print apart. | Move the parts apart where the finding says; install manifold-3d to have the gaps measured. |
| `inplace.parts` | fail | A design printed in place returns fewer than two parts. | Return the parts that move apart as named parts ({ housing, sun, ... }), each described in the .json. |
| `inplace.support` | pass, fail | Something printed in place needs support, and no support can come out from between the parts. | Narrow the span to what the printer bridges, or give the underside something to start on. |
| `jig.drill` | warn | A drilling operation has no drill guide, and why. | Drill it by hand, measured, or change the operation so a guide fits. |
| `jig.print` | pass, info, warn, fail | A printed jig's own print check. | Read the jig's finding as any print finding. |
| `jig.square` | warn | A join has no squaring corner jig that fits, and why. | Square the join with an engineer's square. |
| `jig.tap` | warn | A tapping operation has no tap guide, and why. | Tap it by hand, square. |
| `join.drop` | info | How far a beam that hangs from one join drops, or that its drop is not predicted. | Give the profile its second moments and its material a modulus to have it predicted. |
| `join.end` | pass, warn | Beam ends that no join closes. | Join or cap the open ends. |
| `join.geometry` | pass, fail | Whether a join is made as it is drawn: its beams meet where it says. | Move the beams to meet, or change the join, as the finding says. |
| `join.stiffness` | info | A join's stiffness, which the frame check uses. | Nothing to do: a figure to read. |
| `joint.moment` | pass, info, warn, fail | The moment a joint's bearings or carriage take, against their rating. | Larger bearings or carriages, set further apart, or less load. |
| `joint.moment.mass` | warn | Some parts have no mass known, so they weigh nothing in the moment. | Give their rule sets a mass. |
| `joint.range` | fail | A pose puts joints outside their range. | Give poses within the joints' ranges, or widen them. |
| `joint.running` | pass, warn, fail | A running fit on a joint's pin: the bore against the pin, after a printed bore comes out small. | Draw the bore to the size the finding names. |
| `json` | refused | A file is not valid JSON. | Correct the JSON at the place the message names. |
| `kit.check` | refused | cad check fails the design, and a kit is written only for a design that passes. | Fix the checks the message lists, then run cad kit again. |
| `kit.empty` | refused | The design has nothing to build a kit from: no beams, nothing printed and nothing bought. | Give the assembly its parts. |
| `kit.order` | refused | The order of assembly is stuck, so there is no build to write. | Open a way to the item named, or change the order. |
| `kit.pictures` | refused | cad kit --pictures was given no preview to draw with. | Run it where the preview is installed. |
| `link.deflection` | info | How far a machine's tool drops under its load, link by link, by finite elements from the parts as drawn. | Nothing to do: stiffen the link that gives the most. |
| `lint.numbers` | pass, fail | Every measurement is a variable: numbers other than 0, 1 and 2 in a design, or in the files of the workspace it imports, fail, as does a sum made of them alone. A file a script of the workspace wrote, that says so on its first line, is let through. | Put each number in the design's variables, with its rule, or in a rule set. |
| `loop` | pass, fail | A closed loop of joints: whether it closes in each pose, within a gap and an angle. | Change the lengths or the joints so the loop closes. |
| `mass.parts` | info | The mass printed, and the heaviest parts. | Nothing to do: figures to read. |
| `measure.source` | refused | --rules was given without --source. | Say where the model comes from, with --source. |
| `measured.assembly` | refused | cad measured names no assembly there is. | Give <project>/<assembly>. |
| `measured.name` | refused | A measured figure is not named as <set>.<rule>, or by its check's code. | Name it as x1c.press, or by its check's code (task.accuracy). |
| `measured.rule` | refused | A measured figure names a rule its set does not have. | Add it with --rule "what it is", or give the assembly first to measure a prediction. |
| `measured.strike` | refused | The ledger has no row, or more than one, for the date and name given to strike. | Name the row as cad history shows it, with its figure where there are several. |
| `measured.unit` | refused | A measured figure is given in another unit than the rule's. | Give it in the rule's unit. |
| `measured.usage` | refused | cad measured was given the wrong arguments. | Give them as the usage line says. |
| `measured.value` | refused | A measured figure is missing after its "=", or is not one the rule takes. | Give the figure measured (name=0.25), as the message says. |
| `mesh.bevel` | fail | Two bevel gears' cones do not meet at one point, so they do not mesh. | Move one along its axis until the apexes meet. |
| `mesh.face` | pass, warn, fail | How much of two meshed gears' faces overlap along their axes. | Move one along its axis (its anchor's height, a spacer) until the faces line up. |
| `mesh.ratio` | info, warn | A gear pair's ratio, as a note, or against the joints' ratio where they differ. | Make the joints' ratio the gears' (their tooth counts). |
| `motor.accel` | info, warn, fail | Whether a motor gives the torque the load takes at the acceleration and speed asked: short of it, the motor stalls. | Lower the acceleration or the speed, change the ratio, or use a stronger motor. |
| `motor.axis` | pass, fail | A motor's shaft against the joint it drives: square to a belt's travel, or along a lead screw. | Turn the motor so its shaft lies as the finding says. |
| `motor.driver` | pass, warn, fail | A motor's driver against the current it is set to; nothing is checked where no driver is named. | Name a bought driver item, and set the current within its rating. |
| `motor.heat` | pass, info, warn | A motor's case temperature against the softening point of the printed part it is mounted on; not checked where that plastic's rule set gives none. | Lower the current, cool the motor, or mount it on a plastic that softens higher; give a set with none a softening rule. |
| `motor.holds` | pass, warn, fail | Whether a joint holds its load with the power off: a brake, a lead screw that locks, or nothing. | Add a brake, a lead screw that locks, or a counterweight. |
| `motor.loads` | warn | A motor's loads are not all known, so its torque is not fully checked. | Give the masses and loads the finding names. |
| `motor.model` | info | A motor of the assembly: its model, mass and what it drives. | Nothing to do: a note. |
| `motor.mount` | pass, info, warn, fail | A motor's mount: its plate found at its screw holes, and the mount's own check in the plate's own material. | Draw the plate where the motor's screws go, or read the mount's finding. |
| `motor.speed` | info, fail | The speed a motor is asked for, against what it does. | Lower the speed or change the ratio, or use a faster motor. |
| `motor.torque` | pass, info, warn, fail | The torque a joint needs (through a gait, a task or its load), against what its motor gives, with the margin asked. | A stronger motor, more ratio, or less load. |
| `name.clash` | refused | A project has an assembly and an object of the same name, so cad cannot tell which is meant. | Rename one of them. |
| `object.exists` | refused | cad new was asked for an object that is already there. | Change its variables with cad set <project>/<name> name=value. |
| `object.material` | info, warn | What the object's own "material" is read as, where that is not plain: a name the kit does not know (a warning: it is judged as the project's plastic), one read in part, "plastic" alone, or a metal, whose part is still drawn and checked as a print. | Name a material the kit has a rule set for (cad rules list names them), or add its set to rules/. |
| `object.no-name` | warn | The object has no "name". | Give it the file's name, so links and releases say what it is. |
| `optimise.memory` | refused | An optimisation would hold more memory than building a design may use, so it was not run during the build. Or CAD_OPTIMISE_MEMORY is not a number of megabytes. | Run it on its own first with cad optimise <project>/<object>: builds and checks then read the result it keeps. Or set CAD_OPTIMISE_MEMORY to a number of megabytes, 16 or more. |
| `option.not-taken` | refused | An option was given that this command does not take. | Run cad help <command> for the options it takes. |
| `option.unknown` | refused | There is no option by that name. | Run cad help <command> for the list (the message offers the nearest). |
| `option.value` | refused | An option needs a value after it, was given one it cannot take (--depth abc), or takes none and was given one (--json=yes). | Give the value after the option, or joined to it by an = (--bump minor, --bump=minor); the message says what it takes. |
| `outline.schema` | fail | A profile's outline file does not match its schema. | Correct the outline at the place the finding names. |
| `output.link` | refused | cad would write or remove through a link, so it did not. | Keep the folder a plain folder of the workspace's own. |
| `overlap` | pass, warn, fail | Items of an assembly that overlap where nothing says they meet, in a pose. | Move the items apart, or say how they meet (a fit or a join). |
| `planetary.phase` | fail | A planet cannot mesh with the output ring where it is placed. | Make every tooth count a multiple of the planets, or place the planets where they mesh. |
| `plate.bed` | fail | A part is bigger than the printer's bed (printer.bed) takes with the plate's gap left at each edge, so it has no plate. | Split it or turn it. |
| `plate.near` | warn | Two parts of a plate are nearer each other on the first layer than the printer's print_gap and twice its foot, so they print as one. | Move the parts apart on the plate, or say in the plate that they meet (a fit, a joint or printInPlace). |
| `plate.reference` | fail | A plate names references, which are not printed. | Take the references off the plate. |
| `plates.empty` | refused | The assembly has nothing printed to put on a plate. | Check that its items are printed objects. |
| `plot.empty` | fail | The drawing has no strokes. | Give the drawing its strokes (an SVG with paths). |
| `plot.sheet` | fail | A stroke leaves the sheet: the drawing is larger than it. | Scale the drawing down, or use a larger sheet. |
| `plot.time` | info | How long the plot or the gait takes, and its lengths. | Nothing to do: figures to read. |
| `poses` | pass | The poses checked. | Nothing to do. |
| `power.supply` | warn | There is no supply among the bought items, so nothing checks the power. | Add a supply as a bought item. |
| `print.reference` | pass | An object marked as a reference is not printed, so it gets no print checks. | Nothing to do. |
| `program.limit` | refused | CAD_PROGRAM_SECONDS, the longest a program cad starts (git, gh) may run, is not a number of seconds, 0 or more. | Set it to a number of seconds (0 for no limit), or take it out of the environment for the usual limits. |
| `program.stalled` | refused | A program cad started (git, or gh for a short link) had not finished within its time limit, so cad stopped it. The message names the program and what cad was doing. | Put right what held it up (a slow or broken network, a password or sign-in it was waiting for), then run the command again. CAD_PROGRAM_SECONDS, in seconds, gives the programs longer (0 for no limit). |
| `project.exists` | pass, refused | cad new was asked for a project that is there already: nothing to change, or it would change fields. | Change its fields with cad set <project> field=value. |
| `project.material` | pass, refused | The project's material, from which printed fittings are sized, or that it is not a material the kit knows. | Name a material rule set (pla, petg, ...). |
| `project.missing` | refused | There is no such project. | Make it with cad new <project>. |
| `project.printer` | pass, refused | The project's printer, against which prints are checked, or that it names no printer rule set. | Name a printer rule set (x1c, mk4, ...), or draft your own with cad rules draft printer <name>. |
| `release.host` | refused | A release is kept in git, and this workspace is held in memory or by a host that cannot. | Release from a workspace on disk, in a git repository. |
| `requires.unused` | fail | An assembly requires an object that nothing in it uses. | Take the requirement out, or use the object. |
| `requires.version` | pass, fail | An assembly's required version range against the object's version. | Release the object at a version in range, or widen the range. |
| `rods.span` | pass, fail | How far a guide's rods sag under the carriage's load (by Roark's formula, an estimate). | Thicker rods, a shorter span, or less load. |
| `rules.alias` | info | A rule of your set is also read under the vocabulary's name for it. | Nothing to do; rename the rule to the vocabulary's name if you like. |
| `rules.changed` | info | The kit's rule set has a newer figure than your copy. | Copy the figures you want, or cad rules update <set>. |
| `rules.draft` | warn, fail | A drafted rule set still has the draft's figures or placeholder names. | Fill each from the maker's sheet, and rename each for what it is. |
| `rules.estimate` | warn | The design rests on estimates, not measurements. | Measure each and settle it with cad measured. |
| `rules.name` | refused | "printer" names whichever printer a project prints on, so a rule set cannot be named printer. | Give the set a name of its own, as mk3s. |
| `rules.new` | info | The kit's rule set now has rules your copy lacks. | Copy the ones you want, or cad rules update <set> adds them and keeps yours. |
| `rules.same` | info | Your copy of a rule set is the kit's as it is: nothing in it is yours. | You can delete it; the next design to use it copies the kit's in. |
| `schema` | pass, warn, fail, refused | The workspace's files against their schemas. | Correct the field at the place the finding names. |
| `screw.buckling` | pass, warn, fail | A lead screw's thrust (from its motor's holding torque) against its buckling load. | A thicker screw, a shorter span, or ends held more stiffly. |
| `screw.whip` | pass, warn, fail | A lead screw's fastest speed against its critical speed, where it whips. | A thicker screw, a shorter span, or give the motor a "speed" if it never runs that fast. |
| `screwLoad.margin` | pass, warn, fail | A fastened joint's screws against the load each carries, with the margin asked. | A larger thread, more screws, or less load. |
| `seat.drawn` | info | How a bearing or shaft seat is drawn, and the fit it rests on. | Nothing to do: the sizes to check on a test print. |
| `service.mount` | info | How a device is mounted on the frame, and what holds it. | Nothing to do: a note. |
| `set.range` | refused | A value set (cad set, or cad check --set) is outside its variable's tweak range, or is not a number. | Give a number within the range the message names, or change the range first if it should go there. |
| `shaft.bore` | fail | A part on a motor's shaft does not go round it at some place along it. | Draw the part's bore round the shaft there. |
| `shaft.flat` | pass, fail | A part on a D-shaft: whether its bore meets the shaft's flat. | Draw the bore's flat where the shaft's is. |
| `shaft.hoop` | pass, info, warn, fail | The hoop stress a pressed part's bore takes on a shaft, against its plastic, or why it was not judged: no strength is known for its metal, or the stress could not be worked out. | A thicker wall round the bore, or a looser press; where it was not judged, name the metal's alloy, or put right the figure the message names. |
| `shaft.motor` | fail | A shaft fit names two items, neither a motor. | Name the motor as one of the two. |
| `shaft.part` | fail | A shaft fit names a part that is not there. | Name one of the item's parts. |
| `shaft.seat` | fail | The part is not on the shaft. | Move the part on to the shaft. |
| `shaft.slide` | pass, warn, fail | Whether a part held on a shaft by its press slides under its load. | A tighter press, a flat, or a set screw. |
| `stream.axes` | warn | The machine has more axes than the streamer steps on its board, so send.mjs refuses the file. | Use a board with more driver slots, or fewer axes. |
| `stream.wiring` | info, fail | A motor's wiring against the slot the streamer steps it on. | Wire the motor to the slot the finding names. |
| `sweep` | pass, warn, fail | A joint swept through its range: whether anything collides on the way. | Move the parts that collide, or narrow the range. |
| `task.chain` | fail | A machine's task could not make its chain: the error it gave. | Read the error; give the task a chain of joints from the base to the tool. |
| `task.time` | info | How long a move across the task takes, at the acceleration planned. | Nothing to do: figures to read. |
| `tool.strain` | pass, warn, fail | A gripper's fingers at full close: their stress against their plastic's strength. | Longer or thinner leaves, less travel, or a more flexible plastic. |
| `units` | warn, fail, refused | A unit in a file is not one rulecad draws in, or reads differently: every length is in millimetres. | Give the figure in mm, or the unit the message names. |
| `var` | refused | A design's variables could not be worked out: the error the variables gave. | Read the message: it names the variable and what is wrong with it. |
| `var.no-rule` | warn | Variables have no rule saying why they are what they are. | Give each a "rule": why the value is what it is. |
| `var.referenced` | refused | A variable to remove is read by others. | Change them first, then remove it. |
| `var.unknown` | refused | There is no variable by that name. | Use one of the variables the message lists, or add it with --new, a unit and a rule. |
| `vars.literal` | info | How many of the design's variables are bare numbers, out of all of them. | Nothing to do for a figure this design alone uses; put one that two designs share in a rule set, with its kind and source, and read it from there. |
| `versions.link` | refused | cad would unpack or read a released version through a link, so it did not. | Keep the versions folder a plain folder of the workspace's own. |
| `wire.gauge` | pass, warn, fail | A wire's gauge against the current it carries; nothing is checked where no gauge is given. | Give the wire a gauge that carries the current. |
| `wire.length` | info | A wire's length with its loop, and how it changes as the joints move. | Nothing to do: cut it to the length given. |
| `wire.run` | info, warn | A wire's run along the frame and the clips that hold it. | Nothing to do; move the run where it warns. |
| `workspace.outside` | refused | A design would read outside its own project's folder (through a link, a hard link, or the cache key), so it is not run. | Keep the design's files plain files of its own project, and the cache key outside the workspace. |
| `workspace.root` | refused | A program opened a workspace without a folder, or with a memory host whose folder is not the one given. | Give openWorkspace the workspace's folder, and a memory host made with the same root. |
| `workspace.untrusted` | refused | The workspace is not trusted to run its designs, or a design lies outside it. | Read its designs, then run cad trust once in that workspace. |

## @rulecad/fea

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `fea.coarse-stress` | warn | The highest stress is in a member fewer cells through than it takes to read stress there: the figure is the grid's, not the part's. | Use a finer grid (a smaller h), so the member is several cells through. |
| `fea.density` | refused | A cell's density is not a share from 0 (empty) to 1 (solid). | Give each cell a density from 0 to 1. |
| `fea.frame.axes` | refused | An element's up or roll is wrong: up is a direction [x, y, z] across the element, roll an angle in degrees. | Give up as a direction that does not run along the element, or roll in degrees. |
| `fea.frame.compression` | refused | Buckling was asked, and no element is squeezed along its length under these loads, so nothing can buckle. | Give a load that puts at least one element in compression, or leave buckling out. |
| `fea.frame.fit` | refused | Sizing a frame: no design of the choices given goes together, as the fits say. | Give the groups choices that fit each other, or join them another way. |
| `fea.frame.input` | refused | A frame or its options are not in the shape the function takes, or hold a key it does not know. | Give a frame as { nodes, elements, supports, loads }, and only the options the message lists. |
| `fea.frame.join` | refused | An element's end is joined in a way the solver does not know. | Join ends 'rigid', 'pinned', 'ball', or { rx, ry, rz } each 'rigid', 'free' or a spring in N·mm/rad. |
| `fea.frame.length` | refused | An element has no length: its two nodes are at the same place. | Join two nodes some way apart. |
| `fea.frame.load` | refused | The loads or gravity are not in the shape the solver takes. | Give loads as a list of { node, force, moment } and { element, spread }, and gravity as [x, y, z] in N/kg. |
| `fea.frame.mass` | refused | Masses are given wrong, or nothing in the frame has mass, so it has no frequencies. | Give the materials a density (g/cm³), or lumped masses in kg by node, { head: 0.4 }. |
| `fea.frame.material` | refused | An element's material is missing or has a modulus that is not above 0. | Give each element a material { E, nu or G, density } in MPa and g/cm³. |
| `fea.frame.mechanism` | refused | The frame is a mechanism: it can move with nothing resisting, or is barely held. | Hold the freedoms the message names with a support, or join the elements there more stiffly. |
| `fea.frame.node` | refused | A node has no position, or an element, support or load names a node that is not in nodes. | Give each node a position [x, y, z] in mm, and name only nodes that are there. |
| `fea.frame.section` | refused | An element's section is missing or has a figure that is not above 0. | Give each element a section { A, Iy, Iz, J } in mm² and mm⁴. |
| `fea.frame.support` | refused | A support is given in a way the solver does not know. | Give each supported node 'fixed', 'pinned' or { x, y, z, rx, ry, rz }, each true, false or a spring. |
| `fea.frame.unheld` | refused | Nothing in the frame is held, so it just moves. | Give at least one node a support (supports: { a: 'fixed' }). |
| `fea.grid` | refused | The grid is not one grid() makes: its cells along each side must be whole numbers and its side in mm. | Make the grid with grid({ nx, ny, nz, h }). |
| `fea.input` | refused | A list or a figure is of the wrong kind or length for the grid. | Give what the message asks: one value for each cell or node, each a number. |
| `fea.layout.input` | refused | The ground grid for a layout is given wrong, or would make too many nodes. | Give grid as { from, to, pitch } in mm, with a pitch that makes 20000 nodes or fewer. |
| `fea.layout.load` | refused | The load cases are missing, empty, or name a node that is not there. | Give cases as a list of { label, loads }, each load { node, force } on a node of the layout. |
| `fea.layout.node` | refused | A node has no place, shares one with another, or lies inside an avoided region. | Give each node its own place [x, y] or [x, y, z] in mm, outside the avoided regions. |
| `fea.layout.strength` | refused | The strength is not MPa above 0. | Give strength as one number in MPa, or { tension, compression }. |
| `fea.layout.support` | refused | The supports are missing, or name a node that is not there, or are given in a way the solver does not know. | Give supports as { node: "pinned" or { x, y, z } }, at least one. |
| `fea.layout.unstable` | refused | No frame of the candidate members carries the loads to the supports, or none can be found. | Hold more freedoms, or add nodes and members: a larger reach, a finer grid, or less avoided. |
| `fea.load` | refused | A load has a force that is not a number. | Give each force as numbers in N. |
| `fea.material` | refused | The material's modulus is not above 0, or its Poisson's ratio is not between -1 and 0.5. | Give E in MPa above 0 and nu (about 0.35 for printed plastics). |
| `fea.solver` | refused | A solver option is wrong: an unknown method, or a tolerance or step count out of range. | Use direct, cg or mg, a tol above 0 and at most 0.1, and a whole maxIter of 1 or more. |
| `fea.stiffness` | refused | A cell's stiffness is not above 0: a density, modulus or thickness is 0, negative or not a number. | Check the densities, the material and the thickness for zeros and slips. |
| `fea.supports` | refused | Nothing is held, so the part just moves. | Fix at least one support. |
| `fea.threads` | refused | FEA_THREADS is not a whole number of threads from 1 to 8. | Set FEA_THREADS from 1 to 8, or leave it unset. |
| `fea.unheld` | refused | The part is not held still: it can slide or turn under the load. | Add supports in each direction it could move, or join loose pieces to it. |
| `worker.call` | refused | The worker was asked for a call it does not have: the page's worker.mjs and the worker's module, dist/worker.mjs, are from different versions of the package. | Serve dist/worker.mjs from the same version of the package as worker.mjs, or ask only for the calls the message lists. |
| `worker.cancelled` | refused | The call was still waiting when cancel() or close() stopped the worker, so it has no answer. | Nothing to do when the page stopped it on purpose. Ask again and a new worker is started. |
| `worker.failed` | refused | The worker stopped, or its module did not load, so no call waiting on it will be answered. | Check that dist/worker.mjs is served at the address the message gives (give { url } if it is somewhere else) and look in the browser's console for the error in it; then ask again. |
| `worker.input` | refused | What a call was given cannot be sent to a worker: a function (a backend, say), or another value that cannot be copied. | Give plain values, arrays, objects and typed arrays, and leave out functions. |
| `worker.none` | refused | There are no Web Workers here (Node has none), so the worker entry cannot start its worker. | In Node, import the package itself and call its functions. Use ./worker in a browser, Deno or Bun. |
| `worker.result` | refused | The call's answer could not be sent back from the worker to the page. | Report it at the package's issues, with the call that gave it: an answer should always be plain data. Meanwhile call the package's own function on the page. |

## @rulecad/fit

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `fit.input` | refused | What was given cannot be measured: a mesh that is not a list of faces or has none, a face that is not three or more [x, y, z] corners of numbers, a reach that is not above 0 mm, or a point that is not [x, y, z]. | Give each mesh as a solid's faces ([[x, y, z], …] each) and the reach in mm; the error's field says which was refused. |
| `worker.call` | refused | The worker was asked for a call it does not have: the page's worker.mjs and the worker's module, dist/worker.mjs, are from different versions of the package. | Serve dist/worker.mjs from the same version of the package as worker.mjs, or ask only for the calls the message lists. |
| `worker.cancelled` | refused | The call was still waiting when cancel() or close() stopped the worker, so it has no answer. | Nothing to do when the page stopped it on purpose. Ask again and a new worker is started. |
| `worker.failed` | refused | The worker stopped, or its module did not load, so no call waiting on it will be answered. | Check that dist/worker.mjs is served at the address the message gives (give { url } if it is somewhere else) and look in the browser's console for the error in it; then ask again. |
| `worker.input` | refused | What a call was given cannot be sent to a worker: a function (a backend, say), or another value that cannot be copied. | Give plain values, arrays, objects and typed arrays, and leave out functions. |
| `worker.none` | refused | There are no Web Workers here (Node has none), so the worker entry cannot start its worker. | In Node, import the package itself and call its functions. Use ./worker in a browser, Deno or Bun. |
| `worker.result` | refused | The call's answer could not be sent back from the worker to the page. | Report it at the package's issues, with the call that gave it: an answer should always be plain data. Meanwhile call the package's own function on the page. |

## @rulecad/fixings

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `bolt.load` | pass, warn, fail | A printed bolt's load against what it carries (its thread's shear or its shank), with the margin asked. | A larger thread, a stronger plastic, a bought steel screw, or less load. |
| `bolt.mass` | info | A printed bolt's mass, an estimate from its outline. | Nothing to do: a figure to read. |
| `bolt.nut` | info | In a standard thread (a steel nut, an insert or a tapped hole) a printed bolt's teeth shear first. | Nothing to do: size the bolt from its own thread. |
| `bolt.strength` | info | What a printed bolt carries: its thread's shear and its shank, in its plastic. | Nothing to do: a figure to read. |
| `captiveNut.drawn` | info | How a closed pocket for a captive nut is drawn: across flats and high, from the nut's figures and slack. | Nothing to do: the sizes to check on a test print. |
| `captiveNut.pause` | info | Where to pause the print to drop the nut into its closed pocket: the height, a whole number of layers, and the layer that ends there. | Set a pause in the slicer at that layer. |
| `captiveNut.printable` | pass | A closed nut pocket prints: a flat floor and a 45° roof, nothing spans. | Nothing to do. |
| `captiveNut.side` | info | Which side to bring the screw in from, so it pulls the nut on to the pocket's flat floor. | Bring the screw in from below, through the floor. |
| `counterbore.diameter` | fail | A counterbore's diameter is smaller than the head once printed. | Make the seat at least the diameter the finding names. |
| `counterbore.drawn` | info | How a counterbore is drawn: across and deep, against the head's figures. | Nothing to do: the sizes to check on a test print. |
| `counterbore.printable` | pass | How a counterbore prints in its direction: teardrops, or a 45° cone; nothing spans. | Nothing to do. |
| `counterbore.proud` | warn | The head stands proud of a counterbore that is shallower than the head is high. | Deepen the seat to the head's height, or leave it if proud is wanted. |
| `counterbore.socket` | warn | A hexagon head's seat clears its corners by the printer's fit only: no room for a socket or a spanner. | Give { diameter } for your socket's outside. |
| `countersink.drawn` | info | How a countersink is drawn: across, its angle and depth, against the head's figures. | Nothing to do: the sizes to check on a test print. |
| `countersink.printable` | pass, warn | How a countersink prints in its direction: opening on to the bed, its wall's overhang against the printer's. | Turn the part, or use a counterbore where the cone overhangs too far. |
| `engagement.depth` | pass, warn | How far a screw engages its thread, against what the rule for its material asks (engagement.<class>). | A longer screw or a deeper hole, to the depth the finding names. |
| `fasten.access` | pass, fail | The key's way to a screw's head along its axis, with every other part in place, in the order of assembly. | Open a way for the key, or change the order of assembly so the screw goes in first. |
| `fasten.clearance` | pass, info, warn, fail | Each hole a screw passes through is its thread's clearance hole: too tight binds, too loose leaves it loose. | Draw the holes with v.fixings, to the clearance the finding names. |
| `fasten.end` | pass, warn, fail | What holds a screw at its far end (a pilot, a hole to tap, an insert, a printed thread or a nut). | Draw the far hole for what holds the screw there, with v.fixings. |
| `fasten.engagement` | pass, info, fail | The thread a screw engages, against the rule for what it is in (engagement.steel, engagement.plastic). | A longer screw, a deeper hole, or an insert. |
| `fasten.holes` | fail | A screw's holes do not lie on one axis through every part it joins, or none are found. | Draw the holes with v.fixings, or place each screw with "at". |
| `fasten.length` | pass, info, warn, fail | A screw's length against the stack and what holds its far end: too short to engage, or so long it bottoms. | Use the length the finding names. |
| `fasten.material` | warn | A part is of a material the screw check does not know, so its thread and seat are judged as plastic. | Name a material of the kit's (a rule set's name), or leave it out. |
| `fasten.seat` | pass, warn, fail | A flat seat under the screw's head, and the pressure it takes. | Draw a counterbore or a flat for the head, or add a washer. |
| `fasten.slot` | pass, fail | A screw into a beam's slot: its slot nut, and the screw's reach into it. | Use the slot nut and the screw length the finding names. |
| `fasten.stack` | pass, warn, fail | The parts a screw joins meet along it, with no gap or overlap between them. | Move the parts to meet, or fill the gap. |
| `fasten.torque` | pass, warn, fail | A torque given for a screw, against what its thread strips at. | Tighten to less, or use an insert or a deeper thread. |
| `fasten.wall` | pass, warn | The plastic round the far hole, against what the thread asks. | Thicken the wall round the hole, or move the hole in from the edge. |
| `fixing.mass` | info | A fixing's mass, an estimate from its outline. | Nothing to do: a figure to read. |
| `fixing.printable` | info, fail | A bought fixing given to a print check: its hole and seat are what print; a printed bolt: its thread. | Check the hole and the seat (hole, counterbore, nutPocket), or print the bolt with printedBolt. |
| `fixing.printed` | info | A fixing named as printed in a plastic, not bought. | Read its strength with printedBoltModel. |
| `fixings.fit` | refused | A hole, pocket or seat does not fit its part: deeper than the part, a lead-in that overhangs, too thin a floor. | Make it shallower, or the part thicker, as the message says. |
| `fixings.input` | refused | An input is not in the shape the function takes. | Give what the message asks. |
| `fixings.kind` | refused | A fixing of the wrong kind was given, such as a nut where a screw is wanted, or a metal for a printed bolt. | Name a fixing of the kind the message asks. |
| `fixings.name` | refused | A name is not one the kit knows: a fixing, a head or a magnet. | Use one of the names the message lists. |
| `fixings.pull` | refused | There is no seller's pull for a magnet of that size. | Use a size the kit holds, or give its maker's pull touching steel. |
| `fixings.rule` | refused | A rule set lacks a rule the function needs, such as a density or a washer. | Add the rule to its set. |
| `hole.depth` | warn | A hole is shorter than what holds the screw in it asks (its thread, or an insert's blind hole). | Deepen the hole to the depth the finding names. |
| `hole.drawn` | info | How a hole (or a threaded hole) is drawn, and the rule it rests on. | Nothing to do: the sizes to check on a test print. |
| `hole.material` | warn | A pilot was sized in another plastic than the one the part is printed in. | Try it before trusting it, or measure the pilot for your plastic. |
| `hole.point` | info | Going up from the bed, a threaded hole ends in a point, so its end needs no bridge. | Nothing to do. |
| `hole.printable` | pass | How a hole prints in its direction: a teardrop lying on its side, or upright. | Nothing to do. |
| `hole.printer` | info | The printer has no hole_comp, so the X1C's is used. | Measure hole_comp on your printer (the kit's hole coupon) and give it in its rule set. |
| `hole.side` | warn | A pilot lying on its side has a teardrop's roof, and its rule is for a hole standing upright: less to bite. | Try it, or turn the part so the hole stands upright. |
| `insertBoss.depth` | warn | An insert's blind hole runs on under the boss's foot: what it stands on must be thicker there. | Thicken the part under the boss, or make the boss taller. |
| `insertBoss.drawn` | info | How a boss for a heat-set insert is drawn round its hole. | Nothing to do: the sizes to check on a test print. |
| `insertBoss.printable` | pass | Standing up, the boss is a plain column with its hole open above. | Nothing to do. |
| `lengthFor.chosen` | pass | The screw length chosen for the job: what it engages, and the room left before it bottoms out. | Nothing to do. |
| `lengthFor.depth` | info | How deep to draw the blind hole for the length chosen. | Draw the hole that deep or deeper. |
| `lengthFor.longer` | info | The next length up, and why it does not fit. | Nothing to do: a choice to read. |
| `lengthFor.named` | pass, warn | A length written in the screw's name ('M3x20 cap'), judged against the joint: it fits, or it is too short, too long or not a length sold. The screw given back is the shortest sold that fits, which may be another. | Use the sold length the finding names, or change the stack or the far end so the length named fits. |
| `lengthFor.shorter` | info | The next length down, and why it does not fit. | Nothing to do: a choice to read. |
| `magnet.hold` | pass, warn, fail | Magnets' pull against the load they must hold, with the margin asked. | More or larger magnets, a smaller gap, or less load. |
| `magnet.mass` | info | A magnet's mass. | Nothing to do: a figure to read. |
| `magnet.pocket` | info | How a magnet's pocket is drawn, and how deep under the face it sits. | Nothing to do: the sizes to check on a test print. |
| `magnet.printable` | pass, fail | How a magnet's pocket prints in its direction; a magnet itself is bought, not printed. | Check the pocket (magnetSeat), not the magnet. |
| `magnet.pull` | info | A magnet's pull touching steel, and across the gap given (an estimate). | Nothing to do: a figure to read. |
| `magnet.pullout` | pass, info, warn, fail | Whether a magnet pulls out of its pocket under its own pull: held by the floor, its press, or its glue. | A tighter press, crush ribs, glue, or the steel on the far side of the floor. |
| `magnet.tolerance` | info | Magnets are sold within a tolerance as large as the press: a small one may drop in loose, a large one split it. | Use crush ribs (fit 'ribs') to take up the tolerance. |
| `magnet.wall` | pass, info, warn, fail | The hoop stress a pressed magnet puts in its pocket's wall, against the part's strength where one is known. | A thicker wall, a looser press, or crush ribs. |
| `nutPocket.drawn` | info | How a nut pocket is drawn: across the flats and deep, from the nut's figures. | Nothing to do: the sizes to check on a test print. |
| `nutPocket.printable` | pass | How a nut pocket prints in its direction: open above, or a roof that rises at 45°. | Nothing to do. |
| `nutPocket.proud` | warn | The nut stands proud of a pocket shallower than the nut. | Deepen the pocket to the nut's height, or leave it if proud is wanted. |
| `nutTrap.drawn` | info | How a nut slot is drawn: across the flats, along the screw and in from the face. | Nothing to do: the sizes to check on a test print. |
| `nutTrap.printable` | pass | How a nut slot prints: open above, or a roof that rises from its flat. | Nothing to do. |
| `nutTrap.side` | info | The slot's floor is flat and its roof is not: bring the screw in through the floor. | Bring the screw in through the floor, so it pulls the nut on to the flat. |
| `pin.friction` | warn | The friction given for a snap pin is past the 0.6 printed plastic reaches on itself, so its forces may read high. | Measure the friction on the print, or give 0.6 at most. |
| `pin.hole` | info | How a pin's hole or socket is drawn, and the clearance it rests on. | Nothing to do: the sizes to check on a test print. |
| `pin.length` | pass | A pin's length against the parts it passes. | Nothing to do. |
| `pin.mass` | info | A pin's mass. | Nothing to do: a figure to read. |
| `pin.printable` | pass | How a pin's hole prints in its direction. | Nothing to do. |
| `pin.printed` | info | A printed pin's size is as close as the printer's. | Try the fit before relying on it. |
| `pin.snap` | info | A snap pin's forces to push in and pull out, and the strain in its halves. | Nothing to do: figures to read. |
| `pin.strain` | pass, info, fail | A snap pin's strain as it goes in, against its material's limit where that is known: over it the pin breaks. | A smaller barb, a longer slot, or a more flexible plastic, as the finding says. |
| `pin.strength` | info, pass, warn, fail | What a pin carries across and along, against the load given and the margin asked. A warning too where a pull is not judged, as friction alone holds the barb. | A thicker pin, a stronger plastic, or less load; give load to have it checked. For a pull not judged, a friction measured on the print, or a square back. |
| `pin.tolerance` | info | Filament is sold within a tolerance coarser than the fit asked. | Measure the reel the pin is cut from. |
| `preload.force` | info | The clamp force a torque gives a screw, by its nut factor K. | Nothing to do: a figure to read. |
| `preload.proof` | pass, warn, fail | A screw's preload against its proof load. | Tighten to less, or use a stronger class of screw. |
| `printer.figure` | warn | A figure of the printer's is past what a printer plausibly has (a hole_comp over 1 mm): likelier a slip of the decimal point or a figure in another unit. It is used as it was given. | Check the figure in the printer's rule set, or the values handed in, and give it in the unit its rule names. |
| `rules.damaged` | refused | load read a rule set whose module holds another set, or none: the installed @rulecad/rules is damaged. fixings, frames and motors give it. | Reinstall @rulecad/rules (npm install), then load again. |
| `rules.not-loaded` | refused | A call reads a rule set that is not loaded yet. fixings, frames and motors load their rule sets when asked, so a page fetches only those it uses; the message names the set and the load to make. | Run the load the message gives first (await fixings.load(["m4"]), or load() for every set), then the call. |
| `rules.unknown` | refused | load was given a name that is no set of the package's index (a path, an address, a set the package does not read, or a mistyped name): nothing is fetched. | Name the set as ruleSets() lists it, or the part it is of (thread, slot_nut). |
| `screwLoad.margin` | pass, warn, fail | A screw's load against what it carries, with the margin asked. | A larger thread, more screws, or less load. |
| `screwLoad.slip` | pass, warn | Whether a joint clamped by its preload slips under the load across it. | More preload, more screws, or a pin to take the load across. |
| `seating.face` | warn | The face a head seats on is narrower than the head. | Draw a flat for the head, or add a washer. |
| `seating.pressure` | pass, warn, fail | A head's pressure on the face it seats on, against the material. | A washer or a larger head, or tighten to less. |
| `snap.closed` | info | How far a snap lid's joint is from the closed end, and how much stiffer that holds it. | Nothing to do: a figure to read. |
| `snap.fingers` | info | A snap lid's skirt slotted into fingers: their count, width and reach. | Nothing to do: figures to read. |
| `snap.forces` | info | The force to push a snap lid on, and to pull it off. | Nothing to do: figures to read. |
| `snap.hold` | pass, info, warn, fail | Whether a snap lid stays on against the pull given, with the margin asked. | A larger bead or a steeper return face; give pull to have it checked. |
| `snap.least` | warn | A snap's undercut is under the least the print's own error allows: the lid may not catch. | A larger bead, to fixings.snap_least or more. |
| `snap.printable` | pass, fail | Whether a snap box and its lid print with no support: the bead's and groove's faces against the overhang. | A gentler return face, or print the lid another way up. |
| `snap.push` | pass, warn | Whether a snap lid goes on square with the push given. | A shallower lead or a smaller bead. |
| `snap.remote` | info | How far a snap lid's joint is from a free end, and how much stiffer it is there. | Nothing to do: a figure to read. |
| `snap.root` | pass, fail | The strain where a snap's wall meets its end, against the plastic's limit. | Move the joint further from the end, or make the bead smaller. |
| `snap.skirt` | pass, fail | What the groove leaves of a snap lid's skirt, against a line's width. | A thicker skirt or a shallower groove. |
| `snap.strain` | pass, fail | A snap's bending strain as it goes on, against the plastic's limit. | A smaller bead, longer fingers, or a more flexible plastic. |
| `snap.undercut` | info | A snap's undercut: the bead, the skirt's clearance and how they share it. | Nothing to do: the sizes to check on a test print. |
| `stripping.held` | pass, warn, fail | What a thread in plastic holds before it strips, against the load. | A deeper thread, an insert, or less load. |
| `stripping.hole` | warn | A hole for a thread in plastic that strips more easily than the rule expects. | Use an insert, or the hole the finding names. |
| `stripping.load` | info | The load at which a thread in plastic strips. | Nothing to do: a figure to read. |
| `stripping.margin` | pass, info | How far a thread in plastic is from stripping under its load. | Nothing to do. |
| `thread.clearance` | info | The clearance between a printed thread and its mate, from the printer's thread_gap. | Measure thread_gap with the fixings coupon where it is an estimate. |
| `thread.drawn` | info | How a printed thread is drawn: over its roots and crests, and long. | Nothing to do: the sizes to check on a test print. |
| `thread.overlap` | info, warn, fail | A printed thread's flanks against its mate's: overlap past the standard's binds. | Give more clearance (thread_gap), or check the mate. |
| `thread.printable` | pass, warn | How a printed thread prints, lying or standing: its flanks against the printer's overhang. | Print it standing up, or use a flank angle that prints. |
| `thread.printer` | info | The printer has no thread_gap, so the X1C's is used. | Measure thread_gap with the fixings coupon and give it in the printer's rule set. |

## @rulecad/flexures

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `bistable.frame` | pass, warn | Sat on its blocks, the bistable's frame bar bends and its roots spread, giving back some of the preload. | A stiffer frame bar, so it keeps more of the preload. |
| `bistable.mass` | pass | The bistable's printed mass. | Nothing to do: a figure to read. |
| `bistable.snap` | pass, fail | The bistable's snap: the most force it takes to push, where it snaps on by itself, and whether it snaps at all. | Change the tilt, the length or the thickness until it snaps, as the finding says. |
| `bistable.solver` | warn | The beam solver did not settle at every step, so the bistable's force curve is a guide only. | Check it with a finer step, or on a test print. |
| `bistable.stiffness` | pass | The bistable's stiffness at rest, by its leaves' formula and by the beam solver. | Nothing to do: figures to read. |
| `cell.balance` | pass | A negative-stiffness strip alone, squeezed, with its pad free to turn: its stiffness at the middle. | Nothing to do: a figure to read. |
| `cell.flat` | pass, warn, fail | A zero-stiffness cell: how far its stiffness stays within the share asked of the spring's, about the middle. | Tune the spring or the strip's squeeze to flatten it. |
| `cell.input` | refused | A cell's arch is not given as { length, rise, thickness, width }. | Give the arch as the message says. |
| `cell.leaves` | info | How many fixed-guided leaves a printed spring of the stiffness asked takes, within half the strain limit. | Nothing to do: the spring to draw. |
| `cell.mass` | pass | The negative-stiffness cell's printed mass. | Nothing to do: a figure to read. |
| `cell.material` | refused | The cell's material is missing, or has no modulus E above 0 MPa (or no strain limit). | Give the material's rule set (pla, petg, ...), with its modulus and strain limit. |
| `cell.negative` | pass, fail, refused | Where the arch's stiffness is negative, and how far; refused where the model cannot give it. | A higher rise or a thinner arch makes it more negative. |
| `cell.rise` | refused | A rise over a fifth of the span: the shallow-arch model does not hold. | Give a rise up to a fifth of the span. |
| `cell.solver` | warn | The beam solver did not settle at every step, so the cell's force curve is a guide only. | Check it with a finer step, or on a test print. |
| `cell.spring` | refused | The positive spring's stiffness is not above 0 N/mm. | Give the spring's stiffness in N/mm. |
| `cell.stable` | fail | Together the spring and the strip are below 0 N/mm at the middle: the carriage runs off to one side. | A stiffer spring. |
| `cell.steps` | refused | steps is not a whole number of 10 or more. | Give steps of 10 or more. |
| `cell.within` | refused | within is not a share between 0 and 1. | Give within as a share, such as 0.1. |
| `clutch.friction` | warn | The friction given is past what printed plastic reaches on itself, so the slip torques may be wrong. | Give a friction from 0.2 to 0.6. |
| `clutch.lock` | fail | Turned that way the clutch never slips: the arms take the whole torque until they break. | A gentler flank, or arms curved the other way. |
| `clutch.mass` | pass | The clutch's printed mass. | Nothing to do: a figure to read. |
| `clutch.slip` | pass | What lifts each arm, and the torque the clutch slips at each way. | Nothing to do: figures to read. |
| `clutch.solver` | warn | The beam solver did not settle at every step, so the clutch's slip torques is a guide only. | Check it with a finer step, or on a test print. |
| `clutch.stiffness` | pass | Each arm's stiffness at its tip, by the beam solver and its formula. | Nothing to do: figures to read. |
| `clutch.torque` | pass, warn, fail | The torque the clutch slips at, against the torque asked. | Change the arms (thickness, bump height) to slip at the torque asked. |
| `core.beads` | warn | The beads slide into their pockets from the open top: something must keep them in. | Mount the joint so its part covers the top, or tape it. |
| `core.mass` | pass | The rolling joint's printed mass. | Nothing to do: a figure to read. |
| `core.range` | info | How far the rolling joint turns either way before a roller meets the other's lug. | Nothing to do: a figure to read. |
| `core.stiffness` | info | The rolling joint has no spring of its own. | Nothing to do; add a spring if it should return. |
| `core.tension` | info | How much pull each band takes before it reaches its limit. | Nothing to do: a figure to read. |
| `curve.input` | refused | A curve is not given as { points, thickness, width, ... }. | Give the curve as the message says. |
| `curve.job` | refused | shapeCurve could not do the job asked: the reason is in the message. | Change the job (travel, force, room) as the message says. |
| `developable.angle` | refused | The cone's half-angle is not above 0 and at most 60 degrees. | Give an angle up to 60°; at 0 it is a tube: tubeFourBar. |
| `developable.direction` | pass | Printed standing, every hinge bends within its layers, and the first layer is the whole ring. | Nothing to do. |
| `developable.gap` | pass, fail | Links that are not joined stay apart by the printer's gap. | Widen the gaps between the links. |
| `developable.height` | refused | The height takes the cone's radius under a third. | Give a lower height, up to the one the message names. |
| `developable.hinge` | refused | hinge is not { flex, thickness }. | Give each joint's web as { flex, thickness }. |
| `developable.input` | refused | A tube four-bar is not given as { radius, wall, height, joints, hinge }. | Give it as the message says. |
| `developable.joints` | refused | joints is not four angles in degrees round the tube. | Give four angles. |
| `developable.layers` | warn | A tube height is not a whole number of the printer's layers, so it prints a little off what is drawn. | Make it a whole number of layers. |
| `developable.material` | refused | The tube four-bar's material is missing, or has no modulus E above 0 MPa. | Give the material's rule set, with its modulus and strain limit. |
| `developable.overhang` | pass, fail | The cone's wall leans in as it rises: its inside overhang against the printer's. | A smaller cone angle. |
| `developable.printer` | refused | The printer's figures given for the tube four-bar are missing or wrong. | Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them. |
| `developable.reach` | fail | The linkage does not reach the input turn asked: its loop no longer closes. | Ask for less turn, or change the joints. |
| `developable.strain` | pass, fail | The hinges' strain at the input turn asked, against the limit. | Thinner or longer webs, or less turn. |
| `developable.surface` | info | What leaves the surface at the turn asked, and the torque it takes at the input. | Nothing to do: figures to read. |
| `developable.wall` | refused | The wall is thicker than the radius. | Give a thinner wall. |
| `developable.web` | pass, warn, fail | The webs' thickness against the printer's lines: too thin to print, or not a whole number of lines. | Make the webs a whole number of lines, two or more. |
| `flexure.count` | refused | A count is out of range, such as a spiral's turns under 1.25. | Give the count the message asks. |
| `flexure.friction` | warn | The friction given to a snap hook or a ratchet is past what printed plastic reaches on itself, so the forces worked out at it may read high. | Give a friction from 0.2 to 0.6, or measure it on the print. |
| `flexure.geometry` | refused | A flexure's shape does not go together, such as a knuckle under half its bar. | Change the sizes as the message says. |
| `flexure.input` | refused | A flexure's parameters are missing or not in the shape the function takes. | Give the parameters the message names. |
| `flexure.kind` | refused, fail | A flexure kind that is not one the kit has (kinds.mjs), or has no model for what was asked. | Name one of the kinds the message lists. |
| `flexure.layers` | warn | A split tube prints standing, so its twist shears the wall along the layers' bonds, which are weaker. | Print it lying down, or keep its twist well under the limit. |
| `flexure.lines` | pass, warn | A flexure's thickness against the printer's line: a whole number of lines prints as drawn. | Make the thickness a whole number of lines. |
| `flexure.load` | refused | A load, a travel or a stroke is not above 0, or not a number. | Give it as the message says. |
| `flexure.material` | refused | The material is missing, or has no modulus E above 0 MPa or no strain limit. | Give the material's rule set (pla, petg, ...), with its modulus and strain limit. |
| `flexure.option` | refused | An option is not one the function takes, or not one of its values. | Give one of the values the message lists. |
| `flexure.printer` | refused | The printer's figures are missing or wrong. | Give the printer's rule set (its line, layer, fit and gap). |
| `flexure.size` | refused | A size is out of range for the flexure. | Give the size the message asks. |
| `flexure.stop` | pass, warn, fail | Whether something stops the flexure before its strain limit. | Add a stop (travelStop) before the limit, as the finding says. |
| `flexure.strain` | pass, warn, fail | A flexure's strain at the travel or angle asked, against its material's limit. | Thinner or longer flexures, or less travel. |
| `flexure.thin` | fail | A flexure is thinner than the least lines the printer lays as a wall. | Make it thicker, two lines or more. |
| `flexure.torque` | refused | A torque given to a pivot is out of range. | Give the torque the message asks. |
| `fold.clash` | pass, fail | Folding a sheet from flat: whether any two bodies come nearer than the clearance on the way. | Move the hinges or shrink the panels where they meet. |
| `fold.clearance` | pass, fail, refused | The clearance kept between folded bodies; refused when it is not a gap of 0 mm or more. | Give the clearance in mm; where it fails, move the panels apart. |
| `fold.hinge` | refused | A hinge has no name, or shares one. | Give each hinge a name of its own. |
| `fold.input` | refused | A sheet is not given as { thickness, panels, hinges }. | Give the sheet as the message says. |
| `fold.kind` | refused | A hinge is neither let: { ... } nor living: { flex, thickness }. | Give each hinge as let or living. |
| `fold.loop` | refused | A panel is reached twice: a sheet here is a tree of panels from the root. | Break the loop of creases. |
| `fold.loose` | info | A panel's hinge bands cut bits off it that no hinge holds. | Nothing to do; the bits are left out. |
| `fold.material` | refused | The folding sheet's material is missing, or has no modulus E above 0 MPa (or no strain limit). | Give the material's rule set (pla, petg, ...), with its modulus and strain limit. |
| `fold.panels` | refused | A sheet has no panels. | Give panels: { name: [[x, y], ...] }. |
| `fold.pinch` | fail | A hinge folds past its pinch, where the bodies either side of a pin meet. | Fold it less, or widen the hinge's slot. |
| `fold.pose` | refused | A pose names a hinge that is not there. | Use one of the hinges the message lists. |
| `fold.root` | refused | The root is not a panel. | Name one of the panels as the root. |
| `fold.steps` | refused | steps is not a whole number of 1 or more. | Give steps of 1 or more. |
| `fold.strain` | pass, fail | A hinge's strain at its fold, against the limit. | More pins in series, a thinner web, or less fold. |
| `fold.strips` | refused | Two hinges' joints overlap, so they would print joined. | Narrower joints, or fewer of them. |
| `fold.thickness` | refused | The sheet's thickness is not above 0 mm. | Give the thickness in mm. |
| `fold.tree` | refused | A hinge runs from the panel nearer the leaves to the one nearer the root. | Give each hinge its from panel on the root's side. |
| `fold.web` | refused | A living hinge's web is not thinner than the sheet. | Give a thinner web. |
| `fold.width` | refused | A hinge's joints span more than the crease is long. | Fewer joints in parallel, or narrower ones. |
| `gauge.calibration` | pass, warn | A force gauge's calibration: the factor every reading is multiplied by. | Where it is far from 1, check the gauge's material and print. |
| `gauge.drop` | pass | How far the needle drops from the scale at the range. | Nothing to do: a figure to read. |
| `gauge.mass` | pass | The force gauge's printed mass. | Nothing to do: a figure to read. |
| `gauge.solver` | warn | The beam solver did not settle at every step, so the gauge's ticks is a guide only. | Check it with a finer step, or on a test print. |
| `gauge.stiffness` | pass | The gauge's stiffness, by the beam solver and by its formula. | Nothing to do: figures to read. |
| `gauge.straight` | pass, info | How far the scale runs from straight at the range. | Nothing to do: a figure to read. |
| `gauge.ticks` | pass, warn, fail | The gauge's ticks: how far apart the nearest two are, and whether they are drawn. | A larger tick step, or a softer gauge, so the ticks stand apart. |
| `gear.geometry` | refused | A split-tooth gear's preload is as wide as its slit or wider. | A wider slit or less preload. |
| `gear.halves` | pass, warn, fail | Each half of a split tooth, in lines of the printer at the pitch circle. | A larger module or a narrower slit. |
| `gear.input` | refused | A split-tooth gear's parameters are missing. | Give module, teeth and width. |
| `gear.mass` | pass | The split-tooth gear's printed mass. | Nothing to do: a figure to read. |
| `gear.mesh` | pass, warn | The split-tooth gear with its mate: centre distance and contact ratio. | Check the mate's backlash and the centre distance. |
| `gear.preload` | pass, fail | How far a mate in mesh pushes each half back along the flank: the preload that takes up backlash. | Change the preload or the slit, as the finding says. |
| `gear.printer` | refused | The printer's figures given for the split-tooth gear are missing or wrong. | Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them. |
| `gear.size` | refused | A size is out of range, such as a mate's backlash below 0. | Give the size the message asks. |
| `gear.slit` | fail | The slit is narrower than the printer's gap, so the halves print fused. | Widen the slit to the printer's gap or more. |
| `gear.stop` | info | Driven harder, the force at which a half closes its slit. | Nothing to do: a figure to read. |
| `gripper.bar` | warn | The gripper's bar bends: it is under ten times as stiff as the guide. | A wider bar keeps the grip. |
| `gripper.drive` | pass | How the servo's horn opens each jaw. | Nothing to do: figures to read. |
| `gripper.grip` | pass, warn, fail | The grip: the stiffness at each jaw, the objects it holds, and the force on them. | Change the guide's stiffness or the jaws' gap to grip what is asked. |
| `gripper.holds` | pass | The springs hold the grip with the servo off. | Nothing to do. |
| `gripper.mass` | pass | The gripper's printed mass. | Nothing to do: a figure to read. |
| `gripper.servo` | pass, warn, fail | The servo's push against the springs. | A stronger servo, or softer springs. |
| `gripper.stop` | pass, warn, fail | The gripper's opening stop against the horn's stroke. | Move the stop to the stroke. |
| `joint.clearance` | pass, warn | A printed pin joint: the clearance round the pin against the printer's fit. | Give the printer's fit round the pin, or more. |
| `joint.gap` | pass, warn | A printed pin joint: the gap under the ring and the cap, against a support gap. | Keep it near the support gap, so it breaks free with a twist. |
| `joint.play` | pass | How far the ring can rock on the pin. | Nothing to do: a figure to read. |
| `kirigami.count` | refused | A count of squares is not a whole number of 2 or more. | Give 2 or more. |
| `kirigami.direction` | pass | The squares lie in the bed's plane: every neck bends within its layers. | Nothing to do. |
| `kirigami.force` | refused | A pull is not a force of 0 N or more. | Give the pull in N. |
| `kirigami.input` | refused | A kirigami sheet or neck is not given as the function takes it. | Give it as the message says. |
| `kirigami.layers` | warn | The sheet thickness is not a whole number of the printer's layers, so it prints a little off what is drawn. | Make it a whole number of layers. |
| `kirigami.material` | refused | The kirigami sheet's material is missing, or has no modulus E above 0 MPa (or no strain limit). | Give the material's rule set (pla, petg, ...), with its modulus and strain limit. |
| `kirigami.neck` | pass, warn, fail | The necks' width against the printer's lines. | Make the necks two lines or more. |
| `kirigami.pitch` | refused | The pitch leaves no room for the slot and the neck. | Give a larger pitch, over the one the message names. |
| `kirigami.printer` | refused | The printer's figures given for the kirigami sheet are missing or wrong. | Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them. |
| `kirigami.radius` | refused | A round end's radius is outside the range the model holds. | Give a radius in the range the message names. |
| `kirigami.size` | refused | A size is out of range, such as the grid's cell. | Give the size the message asks. |
| `kirigami.slot` | pass, fail | The slots' width against two lines: under it, the squares print joined. | Widen the slots. |
| `kirigami.strain` | pass, fail | The necks' strain at the stretch asked. | Wider necks with rounder ends, or less stretch. |
| `kirigami.stretch` | refused | A stretch is outside what the squares can open to. | Give a stretch in the range the message names. |
| `kresling.height` | refused | A Kresling height is not above 0 mm. | Give the height in mm. |
| `kresling.input` | refused | A Kresling cell is not given as { sides, radius, height, twist }. | Give it as the message says. |
| `kresling.mass` | pass | The Kresling cell's printed mass. | Nothing to do: a figure to read. |
| `kresling.material` | refused | The Kresling cell's material is missing, or has no modulus E above 0 MPa (or no strain limit). | Give the material's rule set (pla, petg, ...), with its modulus and strain limit. |
| `kresling.overhang` | pass, fail | Printed standing, the cell's steepest underside against the printer's overhang. | Less twist or a lower height. |
| `kresling.panel` | refused | The panels, set back from their creases, leave next to nothing. | Larger panels, or a thinner web. |
| `kresling.sides` | refused | sides is not a whole number from 3 to 12. | Give 3 to 12 sides. |
| `kresling.states` | pass, fail | Whether the cell has a second state with its top above its floor. | A taller first state or more twist. |
| `kresling.stretch` | pass, fail | How far the panels stretch between the states, against the limit. | A stiffer-to-softer design: less twist, or a more flexible material. |
| `kresling.twist` | refused | The twist is outside the range for the sides given. | Give a twist in the range the message names. |
| `kresling.web` | refused | The panels' thickness or the creases' web is missing. | Give panel: { thickness } and hinge: { flex }. |
| `lamina.across` | pass, warn, fail | Pushed across the plane (a hand's pull 15° off it), how far each body moves out of it. | Hold it across the plane with a guide or a cap, or stiffen what holds it. |
| `lamina.attached` | fail | Each flexure runs into its bodies, not just along an edge (an edge join prints as two pieces). | Run the flexure's ends into its bodies. |
| `lamina.beams` | pass, fail | Each flexure's strain all the way through, bending as far as it bends (large-deflection beams). | Thinner or longer flexures, or less travel. |
| `lamina.bite` | pass, fail | Which way the held load pushes the catch: from the physics' contact forces, normal only, against how each contact point moves as the catch lets go. Under `check.bite` (5°) into the catch, it holds by friction or its own spring alone, and a printed catch slips. | Lean the catch's face further into it. |
| `lamina.body` | pass, info, warn, fail, refused | Each body's strength, though the physics moves it as a rigid piece: its peak strain under what pushes on it, against the limit, and how far it bends against its spring's travel. | Thicken the body where it bends, or tie its free arm back. |
| `lamina.bridge` | pass, warn, fail, refused | A bridge drawn over a body, in 3D: it has something to cross, and spans no more than the printer bridges. | Shorten the span, or give the bridge a body it belongs to (the ground or a body). |
| `lamina.carried` | pass, fail | A loose part (a disc) is held over and under, its middle over a bridge and a floor, loaded and all through the shot while it is in the frame. | Add bridges or a floor where it is not held. |
| `lamina.coils` | warn | A spiral spring's coils close up as it winds: a warning with their gap at rest, since the stop sweeps the bodies and not the coils. | Stop it before they touch, and check a wide turn with the beam solver. |
| `lamina.collide` | pass, fail | Nothing runs into anything in any state or on the way; a step into a state a catch holds may settle on the catch. | Move the parts apart, or change the states. |
| `lamina.energy` | info | What each state stores, and the forces. | Nothing to do: figures to read. |
| `lamina.fire` | info, warn, fail | Let go and stepped through time: each body's top speed, and the disc's exit speed and energy against a limit. A disc given less than `fire.least` (default a quarter) of what the springs stored fails. Each shot says where all of what was stored is as the disc leaves (the disc, its spin as well as its flight, the other parts, the springs, the parts still pressed into what they hit, the flexures' own motion, the simulation's damping, and the rest, lost in its steps and contacts; a rest below nothing is said as energy the simulation's steps gained, which no design does) and how much mass the simulation added to keep its steps stable; more than a tenth warns, since the speeds then read low. | Stiffer springs, a lighter disc, or less lost to the other parts. |
| `lamina.flood` | info | The frame is flooded: solid all but the room the moving parts sweep, loose bits left out. | Nothing to do: a note of what was flooded. |
| `lamina.follow` | fail | A follower would have to give past its limit. | Change the driver's path or the follower's limit. |
| `lamina.follows` | refused | A follows entry names a joint that is not there. | Name a joint of the mechanism. |
| `lamina.force` | info, fail | The force a hand needs along each driven step, from the physics: a force curve. The travel is the joint's own, as the state sets it (mm along a slide, mm of a leaf's tip, degrees for a turn), with how far the hand moved along its straight line beside it. Over a hand's 50 N, it jams. | Softer springs or a longer lever, so the force stays under 50 N. |
| `lamina.frame` | pass, warn, fail | How the frame itself bends under what loads it (its springs' roots, what pushes on it), where it is held. | Say where the frame is held, over an area or a long strip, near what loads it; or turn it off with check.frame: false. |
| `lamina.free` | pass, fail | At rest, everything clears what it is not joined to by the printer's gap, and each flexure touches only its two bodies, in one place each: else it prints fused. | Move the parts apart by the printer's gap where the finding says. |
| `lamina.guide` | pass, fail | A guide (a ridge in a groove, flanks at 45°) that holds a body across the plane: it names a body that passes through it. | Name a body that runs in the guide, and place it where the body passes. |
| `lamina.held` | pass, fail | Let go of in a state a catch holds, the body stays, and the force the catch takes (the physics, with physics.friction or frictionless, so cautious). | A deeper or steeper catch, or a stronger spring behind it. |
| `lamina.hold` | refused | A holds entry names a joint or a part that is not there. | Name a joint and a part of the mechanism. |
| `lamina.holds` | pass, info, fail | A catch holds: the joint pushing back towards rest jams on it. It says the least friction it holds at, and how far the catch must move to let go. A catch that bites presses into what it holds as it is moved: what it holds is cammed back out of it first. | A steeper catch face, or more overlap. |
| `lamina.holes` | pass, fail | Each fastener hole through a flooded frame is all frame: inside the outline, clear of the moving parts' room. | Move the hole into solid frame. |
| `lamina.home` | pass, fail | At the end of the sequence, everything is back where it started. | Give the sequence the steps that bring each body home, or a spring that does. |
| `lamina.input` | refused | The mechanism is not given as { ground, bodies, joints, height, gap, material }, or a joint has no kind or shape. | Give it as the message says. |
| `lamina.jam` | fail | A driver jams on a follower: it meets a face too steep to push aside. | A gentler face, or less friction. |
| `lamina.joint` | refused | A joint is given wrong: a kind it does not know, a body that is not there. | Give the joint as the message says. |
| `lamina.limit` | info | The strain limit is for a flexure bent and held: fatigue and creep are not modelled. | For many cycles or a steady load, keep the strain well under the limit. |
| `lamina.manifold` | refused | Lamina mechanisms need manifold-3d, version 4: its 2D geometry is what the checks trust. | npm install manifold-3d@4 in the workspace. |
| `lamina.model` | info | A flexure whose strain is not from its own model: one that turns on a pin (its strain from the physics), or one of your own (not checked). | Nothing to do; give a kind the kit has to have it checked. |
| `lamina.module` | refused | A module to place is not given as { ground, bodies, joints, ports }. | Give the module as the message says. |
| `lamina.peak` | pass, info, fail | Each flexure's real peak strain, by finite elements: the flexure and a band of each body it meets, laid on a grid of squares, held beyond the band at its root and pushed at its tip to the travel it reaches. A peak at a square inside corner fails: the strain there has no bound, and it is where a print yields. A spiral spring's hub, or a body turning about its own middle, is not a push along a line: it says so (info), and its strain is the model's. | Round the inside corner, or thin the flexure. |
| `lamina.physics` | info | Flexures with no centreline to solve as beams (a notch, a cartwheel, a shape of your own): how they behave comes from the kinematic model only. | Nothing to do: a note of what the physics skipped. |
| `lamina.pin` | pass, warn, fail | A pin printed in place: a post with no floor joining it to its body fails; the clearance round it against the printer's fit; how tall the carried body turns on it. | Give the pin an under (its floor), and the printer's fit round it. |
| `lamina.printer` | refused | The printer's figures given for the lamina are missing or wrong. | Give the printer's rule set (its line, layer, fit and gap). |
| `lamina.release` | info | Where a body is let go of on the way (a latch letting go), and how far the hand had moved, with what force. | Nothing to do: figures to read. |
| `lamina.requires` | pass, fail | A driven step's force curve does what you asked: its peak, its click (the fall after the peak), its end. | Change the springs or the catch until the curve meets what you asked. |
| `lamina.rigid` | warn | A rigid part has an arm narrower than check.rigid (3 mm) tied on at one end only: it bends under load. | Fill it in, or tie its other end back. |
| `lamina.room` | pass, info, warn, fail | In every frame, planned and as the physics moved it, the shot included, nothing that moves runs into the frame deeper than half the gap (a flexure where it is anchored aside). With the physics off, each flexure is checked in the planned frames, bent as the kinematic model draws it: what it runs into there is a warning, and a clear run is information, since that bend is an estimate. | Cut more room in the frame where the finding says. |
| `lamina.seat` | pass, info, fail | Each curve's end flare and run on lie inside its body (a seat added where they would not); one hanging out of a frame drawn as it is fails. | Fill the body out there, or move the end in. |
| `lamina.sequence` | pass, fail | Nothing runs into anything in any state or on the way through the sequence. | Move the parts apart, or change the states. |
| `lamina.shape` | refused | A shape is not a 2D shape, a prism standing on the bed, or a loop of [x, y], or a corner of it is not a finite number. | Give the shape as the message says. |
| `lamina.solver` | warn, fail | A step of the physics the beam solver did not settle, even taken again in smaller steps, warns: the force and shapes there are its best try. Where a hold (`lamina.held`), a flexure's most strain (`lamina.beams`) or the start of the shot (`lamina.fire`) rests on such a step, it fails. | Smaller steps, or a stiffer design that settles. |
| `lamina.state` | refused | A state gives a joint something that is not a number, or names a joint that is not there. | Give each joint in a state as mm or degrees. |
| `lamina.stop` | pass, fail | Something hard stops each flexure before its strain limit, scaled by its finite-element peak (swept from rest, so a stop that is jumped over does not count). | Add a stop before the limit. |
| `lamina.strain` | pass, fail | Each flexure's strain at the most it is moved, against the limit, by beam theory. | Thinner or longer flexures, or less travel. |
| `lamina.trip` | info | Pulling the trigger lets the catch go: how far and how hard the finger pulled, against the force the catch held. | Nothing to do: figures to read. |
| `lattice.angle` | refused | The slanted walls' angle is outside 5 to 85 degrees (or -5 to -85 re-entrant). | Give an angle in range. |
| `lattice.buckle` | pass, warn | Where the lattice's walls buckle, against the travel asked. | Thicker walls, or less travel. |
| `lattice.count` | refused | A count of cells is too small. | Give the count the message asks. |
| `lattice.cross` | refused | A re-entrant cell's upright walls are too short, so its points cross. | Lengthen the upright walls. |
| `lattice.direction` | pass | The cells lie in the bed's plane: every wall bends within its layers. | Nothing to do. |
| `lattice.ends` | refused | ends is not 'bonded' or 'sliding'. | Give ends as 'bonded' or 'sliding'. |
| `lattice.fillet` | refused | fillet is below 0 mm. | Give a fillet of 0 mm or more. |
| `lattice.gap` | pass, fail | The narrowest opening in a cell against two lines: under it, its walls print joined. | Larger cells or thinner walls. |
| `lattice.input` | refused | A cell is not given as { slant, upright, angle, thickness, depth }. | Give it as the message says. |
| `lattice.layers` | warn | The block depth is not a whole number of the printer's layers, so it prints a little off what is drawn. | Make it a whole number of layers. |
| `lattice.lines` | pass, warn, fail | The walls' thickness against the printer's lines. | Make the walls a whole number of lines, two or more. |
| `lattice.material` | refused | The lattice's material is missing, or has no modulus E above 0 MPa (or no strain limit). | Give the material's rule set (pla, petg, ...), with its modulus and strain limit. |
| `lattice.printer` | refused | The printer's figures given for the lattice are missing or wrong. | Give the printer's rule set (its line, layer, fit and gap), as the workspace's printer gives them. |
| `lattice.slender` | pass, warn | Walls thick for their length, past where the thin-wall sums hold. | Thinner or longer walls, or check by finite elements. |
| `lattice.strain` | pass, fail | The walls' strain at the travel asked, against the limit. | Thinner or longer walls, or less travel. |
| `lattice.thick` | refused | The walls fill the cell. | Thinner walls, or a larger cell. |
| `let.bridge` | refused | A LET joint has no torsion bar left between its bridges. | A wider joint, or narrower bridges. |
| `let.count` | refused | A count of joints is not a whole number of 1 or more. | Give 1 or more. |
| `let.input` | refused | A LET array is not given as { width, thickness, bar, slot, bridge, ... }. | Give it as the message says. |
| `let.size` | refused | A size is missing or not above 0. | Give the size in mm. |
| `lever.ratio` | pass | A lever amplifier's ratio, by the rigid lever and by the solver. | Nothing to do: figures to read. |
| `lever.solver` | warn | The beam solver did not settle at every step, so the lever's ratio is a guide only. | Check it with a finer step, or on a test print. |
| `lever.stiffness` | pass | The input's stiffness, by the pivot and by the solver. | Nothing to do: figures to read. |
| `linkage.buckle` | pass, warn, fail | The coupler's force through each flexure against the force it buckles at. | Shorter or thicker flexures, or less torque. |
| `linkage.clear` | pass, fail | Swung through its travel, the least air between the parts. | Move the parts apart where they meet. |
| `linkage.force` | pass, fail | The force the slider pushes with at the torque given. | More torque, or a better transmission angle. |
| `linkage.kind` | pass | The linkage's kind and its link lengths. | Nothing to do. |
| `linkage.mass` | pass | The linkage's printed mass. | Nothing to do: a figure to read. |
| `linkage.stroke` | pass | The slider's stroke over the crank's swing. | Nothing to do: figures to read. |
| `linkage.torque` | pass | The torque the flexures ask at the crank. | Nothing to do: a figure to read. |
| `linkage.transmission` | pass, warn | The transmission angle over the swing, against 40° to 140°. | Change the link lengths to keep it in range. |
| `mechanism` | pass, fail | A mechanism's flexures together: the most strained, against its limit. | Ease the flexure named: thinner, longer, or less travel. |
| `miura.angle` | refused | The facets' angle is not between 0 and 90 degrees. | Give an angle between 0 and 90. |
| `miura.count` | refused | A count of facets is not a whole number of 1 or more. | Give 1 or more. |
| `miura.fold` | refused | The fold is outside 0 to under 90 degrees. | Give a fold in range. |
| `miura.web` | refused | The web is not thinner than the panels. | Give a thinner web. |
| `pivot.mass` | pass | The pivot's printed mass. | Nothing to do: a figure to read. |
| `pivot.stiffness` | info | The pivot's stiffness at its output. | Nothing to do: a figure to read. |
| `shapes.input` | refused | seal() was given something that is not a JSCAD solid, or a distance to join corners within that is not above 0. | Give it a JSCAD solid (a geom3), and the distance in mm. |
| `stage.mass` | pass | The stage's printed mass. | Nothing to do: a figure to read. |
| `stage.stiffness` | info | The stage's stiffness along x, y and in turn. | Nothing to do: figures to read. |
| `stage.travel` | info | How far the stage travels and turns at the strain limit. | Nothing to do: figures to read. |
| `switch.frame` | warn | The switch's frame gives over a quarter of the squeeze: it depends on the frame's stiffness as much as the strip's. | A stiffer frame. |
| `switch.mass` | pass | The switch's printed mass. | Nothing to do: a figure to read. |
| `switch.rise` | pass | Fitted, how far the strip is squeezed, and the load on each pocket. | Nothing to do: figures to read. |
| `switch.snap` | pass, fail | The switch's snap: the most force at the pad, and that it snaps over and rests. | Change the squeeze or the strip until it snaps, as the finding says. |
| `switch.solver` | warn | The beam solver did not settle at every step, so the switch's force curve is a guide only. | Check it with a finer step, or on a test print. |
| `tensural.clear` | pass, fail | Over the swing, the least air between the parts, against the gap. | Move the parts apart where they meet. |
| `tensural.mass` | pass | The tensural click's printed mass. | Nothing to do: a figure to read. |
| `tensural.snap` | pass, fail | The click's snap: the most force, and that it snaps on by itself. | Change the chain or the anchors until it snaps. |
| `tensural.solver` | warn | The beam solver did not settle at every step, so the click's force curve is a guide only. | Check it with a finer step, or on a test print. |
| `tensural.tension` | info, fail | Through the middle, how far the chain is stretched, and its strain. | Longer thin segments, or less stretch. |
| `tristable.mass` | pass | The tristable's printed mass. | Nothing to do: a figure to read. |
| `tristable.order` | warn | The two pairs switch at nearly the same push: a finger may take it straight through the middle state. | Make the pairs' forces differ more. |
| `tristable.rests` | pass, fail | How many places the tristable rests in, and the pushes that move it between them. | Change the pairs until it rests in three places. |
| `tristable.solver` | warn | The beam solver did not settle at every step, so the tristable's force curve is a guide only. | Check it with a finer step, or on a test print. |
| `waterbomb.fold` | refused | The fold is outside the range the waterbomb folds through. | Give a fold in the range the message names. |
| `waterbomb.input` | refused | A waterbomb is not given as { sides, radius, thickness, hinge }. | Give it as the message says. |
| `waterbomb.mass` | pass | The waterbomb's printed mass. | Nothing to do: a figure to read. |
| `waterbomb.panel` | refused | The panels, set back from their creases, leave next to nothing. | Larger panels, or a thinner web. |
| `waterbomb.pinch` | pass, fail | Where the panels either side of a side crease meet, against the fold asked. | Fold it less. |
| `waterbomb.sides` | refused | sides is not a whole number from 3 to 8. | Give 3 to 8 sides. |
| `waterbomb.web` | refused | The creases have no hinge. | Give hinge: { flex, thickness }. |
| `young.class` | info | The click's class (US 6215081) and its four-bar. | Nothing to do: a note. |
| `young.clear` | pass, fail | Over the swing, the least air between the parts, against the gap. | Move the parts apart where they meet. |
| `young.mass` | pass | The Young click's printed mass. | Nothing to do: a figure to read. |
| `young.pins` | info | The click's pins and their holes. | Nothing to do: the parts to fit. |
| `young.snap` | pass, fail | The click's snap: the most torque, and that it turns on by itself. | Change the springs or the four-bar until it snaps. |
| `young.solver` | warn | The beam solver did not settle at every step, so the click's torque curve is a guide only. | Check it with a finer step, or on a test print. |

## @rulecad/frames

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `beam.creep` | pass, fail | A printed beam's sag after its plastic creeps under the load it carries for a long time, against the limit. | A deeper or stiffer printed section, a shorter span, a stiffer plastic, or a bought beam. |
| `beam.end` | pass, fail | A printed beam's end that takes a screw: in a heat-set insert or a captive nut in place of a tap, and the plastic round it. | Give the profile its end_thread and end_at, or join the end another way; where the wall is thin, a larger section. |
| `beam.length` | warn | A beam is longer than its profile is sold or cut in, or shorter than the maker cuts it to. | Join two lengths along it, or cut it yourself, or ask the maker. |
| `beam.mass` | info, warn | A beam's mass from its section and its material's density; it warns where the material has no density, or the drawn section strays from the sheet's mass per metre. | Give the profile a material with a density ({ material: 'al6063-t5' }); check a drawn outline against the sheet. |
| `beam.op` | info, warn, fail | A beam's operations (cuts, mitres, taps, holes) against each other and its length: taps that run into each other fail, a tapped mitre warns. | Move or shorten the operations the finding names, or use a longer beam. |
| `beam.printable` | pass, fail | Whether a beam prints: a bought profile is cut from stock, not printed; a printed beam is checked lying down. | Check the printed parts that fasten to a bought beam, or give the beam { printed: true } on a printed profile. |
| `beam.slot` | pass, info, warn | A printed beam's slot: what its lips and walls hold on a slot nut, against the pull it is asked to take (an estimate). | A thicker section round the slot, a larger nut, or less pull on the slot. |
| `beam.strength` | info | What a printed beam is designed to carry in bending, across or along its layers. | Nothing to do: a figure to read, from the plastic at its strength. |
| `belt.line` | pass, fail | The idler's top against the pulley's line along the travel: off square past the belt's limit, the belt walks off. | Line the idler up with the pulley. |
| `belt.tension` | pass, warn, fail | A belt's tension against its least static tension (it jumps teeth under it) and its rated tension (it wears and stretches past it). | Set the tension the finding asks, between the two. |
| `belt.tensioner` | pass, fail | Whether the idler's block can set the belt's tension within its slot, with the belt cut to the length given. | Cut the belt to the length the finding names, or lengthen the slot. |
| `carrier.first-layer` | pass | A printed slot-nut carrier's first layer is one solid piece. | Nothing to do. |
| `carrier.fit` | info | How a printed carrier sits in its slot: its cavity offset in by the printer's fit, and its sizes. | Nothing to do: the sizes to check on a test print. |
| `carrier.hold` | info, pass, fail | What each nut in a printed carrier holds straight out of the slot, against the pull asked. | A thicker roof over the nut or insert, a larger nut, or less pull. |
| `carrier.mass` | info | A printed carrier's mass. | Nothing to do: a figure to read. |
| `carrier.printable` | pass, warn | A printed carrier laid floor down: its steepest face looking down against the printer's overhang. | Print it with supports where it says, or use a slot with gentler lips. |
| `fitting.bearing` | pass, fail | A screw head's bearing pressure on a printed fitting under its load, against the plastic's crush strength. | A washer or a larger head, a thicker fitting, or less load on the screw. |
| `fitting.belt` | info | How a belt's ends sit in a printed belt clamp: the teeth meshed, and the channel's fit. | Nothing to do: check the mesh on a test print. |
| `fitting.cost` | info | A bought fitting's cost, from its rule set. | Nothing to do: a figure to read. |
| `fitting.device` | info, pass | How a device (an endstop, a switch, a board) is held on its fitting: the screws, holes and pilots. | Nothing to do: measure your device where the finding says its figures are estimates. |
| `fitting.fit` | pass, fail | Whether a bought fitting is made for the beam it is put on: its profile size and its slot. | Choose a fitting made for the beam, or "fitting": "printed". |
| `fitting.head` | info, warn | The head of a device's screw against the room for it on its fitting. | Use the head the finding names, or make room for it. |
| `fitting.idler` | info | How an idler is held on its fitting: the axle screw, the insert and the room it wants in the slot. | Nothing to do: the parts to buy and fit. |
| `fitting.load` | info, fail | The load a fitting carries: a bought one's maker's allowance, or no printed fitting that carries the load at the margin asked. | Use a bought bracket or plate, or a larger profile. |
| `fitting.magnet` | info | A door's magnet catch: its pull from the seller's figure, or that no figure is held for its size. | Nothing to do; use a magnet size the fixings rule set holds to have its pull worked out. |
| `fitting.margin` | pass, warn, fail | A printed fitting's strength under its load (by finite elements or beam formulas), against the margin asked. | A thicker fitting, a stronger plastic, or a bought fitting. |
| `fitting.mass` | info | A printed fitting's mass. | Nothing to do: a figure to read. |
| `fitting.motor` | info | How a motor is held on its fitting: the screws, the boss's pocket and the shaft's hole. | Nothing to do: the parts to buy and fit. |
| `fitting.nut` | pass, fail | What a slot nut holds against the pull its screw puts on it. | A larger nut, more screws, or less load. |
| `fitting.pin` | pass, warn | A door hinge's pin: the cap screw and lock nut that reach through its knuckles, or that none sold does. | Shorten the knuckles, or use the screw length the finding names. |
| `fitting.printable` | info | How a printed fitting is drawn to print, with no supports. | Nothing to do: print it the way the finding says. |
| `fitting.screw` | pass, info, warn | A fitting's screws: the length that engages its nut or thread fully, or that none sold does, or that a thread may strip. | Use the screw length the finding names, or a deeper thread. |
| `fitting.seat` | pass, warn | An end fitting's clamp: the force its screws clamp it with, against twice its share of the load. | More or larger screws, or less load. |
| `fitting.size` | info | A printed fitting's sizes. | Nothing to do: a figure to read. |
| `fitting.stiffness` | info | How stiffly a fitting holds a beam's end in bending and twist: a bought one's figure, a printed one's by finite elements (an estimate). | Nothing to do: the frame check uses it. |
| `fitting.swing` | info | How a door swings on its hinge: where it stands off the face and its axis. | Nothing to do: check the swing clears the frame. |
| `fitting.tongue` | pass, info | A printed fitting's tongue that keys into the slot: its width and depth. | Nothing to do. |
| `fitting.torque` | info, pass, fail | The torque to tighten a fitting's screw to, and the pressure its head puts on the plastic at that torque. | Tighten to the torque the finding names, or use a washer. |
| `frame.buckling` | pass, info, warn, fail | Whether a frame's beams (and the frame as a whole) buckle under the loads, against the margin asked. | A deeper profile, a shorter span, or a brace. |
| `frame.cut` | info, warn, fail | The cut list: a beam longer than any length its profile is sold or cut in, or two marks too close to tell apart. | Join two lengths along it, or make the lengths the same or further apart, as the finding says. |
| `frame.deflection` | pass, warn, fail | How far a frame's beams sag under the loads, with the joins' springs and with them rigid, against the limit. | A deeper profile, a shorter span, or stiffer joins. |
| `frame.frequency` | pass, info, warn, fail | A frame's lowest natural frequencies, against what the machine on it excites. | Stiffen the frame (braces, deeper beams) or lighten what it carries. |
| `frame.rack` | pass, info, warn | How far a frame racks (leans out of square) under a push from the side. | Brace the bay, add a panel, or use stiffer corner fittings. |
| `frame.solve` | info, warn | Whether the frame could be solved: beams missing from it, or supports that do not hold it. | Join every beam to the frame, and hold it with supports, as the finding says. |
| `frame.square` | info | How square a frame's bays can be built: the cut tolerances and the joins' play across each bay's diagonals. | Nothing to do: measure the diagonals as you build. |
| `frame.stress` | pass, info, warn, fail | The stress in each beam under the loads, against its strength and the margin asked. | A deeper profile or a shorter span. |
| `frame.tip` | pass, info, warn, fail | Whether the frame tips over under its loads, on its feet or held down: it fails under the loads that last, and warns where only a brief push tips it. | Set the feet wider, lower what it carries, or fix it down; where it warns, check that it settles back after the push. |
| `frames.fault` | refused | The frame generator, or the frame check, made a fault of its own: not a fault in the request. | Report it, with the request. |
| `frames.fit` | refused | Parts given together do not fit each other: a place past a beam's end, a pulley for another belt, and the like. | Give parts made for each other, as the message says. |
| `frames.grid` | refused | A fitting's finite-element grid found nothing held or nothing loaded: the fitting is too small for it. | Give a finer grid, or check the fitting's sizes. |
| `frames.input` | refused | An input is not in the shape the function takes. | Give what the message asks. |
| `frames.kind` | refused | A function was given the wrong kind of thing, such as a profile where a beam's model is wanted. | Give what the message names, such as a beam's model from beamModel. |
| `frames.name` | refused | A name is not one there is: a face, an anchor, a fitting or a part. | Use one of the names the message lists. |
| `frames.rule` | refused | A rule set lacks a rule the function needs, such as a bore_thread or a rating. | Give the rule in its set, or the option the message names. |
| `guide.bearings` | info | How a rod guide's bearings are pressed into their pockets. | Nothing to do: check the press on a test print. |
| `guide.clearance` | info | How much a printed slide may wander across the beam in its slot. | Nothing to do: a figure to read. |
| `guide.end` | warn | A rail's end against the beam it lies on. | Cut the rail as the finding says, or move it on the beam. |
| `guide.entry` | info | A slide is held under the slot's lips, so it goes in from the beam's end before anything closes it. | Fit it before the end is closed. |
| `guide.fit` | pass, info, warn, fail | How a guide (a rail or wheels) fits the beam it runs on. | Choose a guide made for the beam, as the finding says. |
| `guide.flag` | info | A carriage's flag that trips the endstop's lever: its size and place. | Nothing to do: check it trips the endstop. |
| `guide.friction` | info | A printed slide's friction and wear, from working figures rather than measurements. | Nothing to do: measure the drag on a test print. |
| `guide.hardware` | info | The parts to buy for a wheeled guide: screws, nuts, washers, spacers and wheels. | Nothing to do: the parts list. |
| `guide.holes` | info | A rail's holes against the beam's slot or its own pitch. | Nothing to do: drill or fit where the finding says. |
| `guide.jig` | info | A jig that centres a rail on its beam, and how closely. | Slide it along to each screw as it is tightened. |
| `guide.life` | info, pass, warn | A guide's rated life under its loads, from its dynamic rating; none is worked out where the set gives none. | A larger guide or less load; give dynamic_rating in its set to have it worked out. |
| `guide.nut` | info | How a lead screw's nut is held in its carriage. | Nothing to do: the parts to fit. |
| `guide.preload` | info | A wheeled guide's eccentric spacers: drawn at mid-turn, and how far turning them moves the wheels into the track. | Turn the eccentrics until the wheels just grip the track. |
| `guide.rating` | info | What each wheel is rated across the beam and along its axle. | Nothing to do: a figure to read. |
| `guide.seat` | info, warn | Where a wheeled guide's seat puts the axles, against the maker's own plate. | Check the wheels grip the track on a test print. |
| `guide.support` | info | How a rod's support is pressed into its pocket. | Nothing to do: check the press on a test print. |
| `guide.travel` | info | A guide's travel along its rail or beam. | Nothing to do: a figure to read. |
| `jig.drill` | pass, info | A drill jig: where its bush puts the hole, and how closely. | Nothing to do: measure from the end the finding names. |
| `jig.length` | pass | A length gauge for the saw: how closely it sets the stop. | Check it with a steel rule. |
| `jig.square` | pass, warn | A squaring jig: how closely its tongues hold two beams square. | Longer tongues, or check the corner with a square. |
| `jig.tap` | pass, info | A tapping guide: how square it holds the tap over the bores. | Give shank where your tap's is wider than the thread. |
| `join.fitting` | info, warn | A join that is checked by its estimate until its fitting is chosen, or a head in a blind join that is not the usual one. | Choose the fitting, or the head the finding names. |
| `join.geometry` | fail | A join that needs a slot meets a closed face. | Join it to a face with a slot, or use an end-tap join. |
| `panel.size` | info | A panel's size, thickness, corners and holes. | Nothing to do: the sizes to cut. |
| `panel.thickness` | pass, warn | Whether a panel's thickness is one its sheet is commonly stocked in. | Use one of the thicknesses the finding lists. |
| `profile.bore.clear` | fail | A profile's bore reaches outside the section or runs into a cavity or another bore. | A smaller bore, or a shallower cavity, as the finding says. |
| `profile.bore.tap` | info, warn, fail | A profile's bore against the thread it is tapped to: as wide as the thread leaves none; under the tap drill wants drilling out. | Check the bore and its thread against the maker's sheet. |
| `profile.bore.thread` | warn | A bore's thread is no thread set here (or has no tap_drill), so it is not checked. | Name a thread the kit has, or add its tap_drill. |
| `profile.outline.middle` | warn | A measured outline is not drawn about the middle of its envelope, so slots and bores are found off where the set says. | Draw the outline about its middle. |
| `profile.outline.size` | warn | A measured outline's size differs from the set's: another section, or not in mm. | Check the outline and its unit against the set. |
| `profile.section.area` | warn | The drawn or measured section's area differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe. | Check the outline and the sheet; give the sheet's figure where the maker lists one. |
| `profile.section.inertia_x` | warn | The drawn or measured section's second moment about x differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe. | Check the outline and the sheet; give the sheet's figure where the maker lists one. |
| `profile.section.inertia_y` | warn | The drawn or measured section's second moment about y differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe. | Check the outline and the sheet; give the sheet's figure where the maker lists one. |
| `profile.section.mass_per_metre` | warn | The drawn or measured section's mass per metre differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe. | Check the outline and the sheet; give the sheet's figure where the maker lists one. |
| `profile.section.torsion_constant` | warn | The drawn or measured section's torsion constant differs from the sheet's more than it is held to: a dimension is off, or the section has a shape its interface dimensions do not describe. | Check the outline and the sheet; give the sheet's figure where the maker lists one. |
| `profile.slot.fit` | fail | A profile's slot cavity reaches outside the section or runs into another. | A shallower or narrower cavity. |
| `rods.span` | pass, fail | How far a rod sags across its span under its load, against the limit. | A thicker rod, a shorter span, or less load. |
| `screw.buckling` | pass, warn, fail | A lead screw's thrust against its buckling load, with its ends' fixity. | A thicker screw, a shorter span, or ends held more stiffly. |
| `screw.whip` | pass, warn, fail | A lead screw's speed against its critical speed, where it whips. | A thicker screw, a shorter span, a slower speed, or ends held more stiffly. |
| `splice.fit` | pass, fail | A printed beam spliced to fit the bed: whether each half fits it lying down. | Splice the beam in more pieces, or use a larger printer. |
| `splice.place` | info | Where a splice's lap lies along the beam, against the bending there. | Nothing to do: a figure to read. |
| `splice.screw` | info | The screws across a splice's lap, their seats and their nuts. | Nothing to do: the parts to fit. |
| `splice.strength` | pass, fail | What a splice carries in bending, against what is asked there (an estimate). | A longer lap, more screws, or the splice moved to where the bending is less. |

## @rulecad/gears

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `compound.centre` | fail | In a compound planetary, the output ring's centre distance differs from the planets': the two rings' tooth counts must differ as the planets' steps do. | Choose tooth counts where the rings differ by what the stepped planets differ by (compound() searches for them). |
| `compound.efficiency` | info | An estimate of how efficient a compound planetary is; under 50% it cannot be driven backwards. | Nothing to do: a figure to read. A gearbox that must hold its load wants it under 50%. |
| `compound.inPlace` | info | A compound planetary printed in place: the clearance normal to each flank and under each tip, and the teeth it is drawn with. | Nothing to do: check the clearance against your printer's print_gap. |
| `compound.phase` | fail | A planet cannot mesh with the output ring at its place, whichever tooth of its first step meets the sun: the planets are not evenly placeable. | Change the number of planets or the tooth counts so the planets phase (compound() offers ones that do). |
| `compound.play` | info | How far the output ring turns with the sun and the held ring still: the compound's play, from the three meshes' backlash. | Nothing to do: lower the backlash to tighten it. |
| `compound.ratio` | pass, warn, fail | The ratio a compound planetary gives against the ratio asked, within the tolerance, with the tooth counts chosen. | Widen the tolerance, change the ratio asked, or allow a bigger ring. |
| `gear.fe` | info, pass, warn, fail | A tooth analysed by finite elements: its peak stress at the loaded root against the material's strength, beside Lewis's estimate. | Where it fails or warns: a larger module, a wider face, a stronger material, or less torque. |
| `gear.fe.coarse` | warn | The tooth's peak stress changed much between grids: the analysis has not settled. | Give more cells (a finer grid) and look again. |
| `gear.helix` | pass, warn | How far a helical gear's teeth (and its bed chamfer) lean from upright at their tips, against the printer's overhang: past it the flanks sag as they print. | A smaller helix angle, or draw the gear with chamfer: 0. |
| `gear.layers` | warn | A gear's width (or a worm's length) is not a whole number of layers, so it prints a little off what is drawn. | Make the width a whole number of the printer's layers. |
| `gear.module` | pass, fail | A tooth across at its pitch circle, in lines: under a module of twice the nozzle, a tooth is under three lines and prints as a blob. | Use a module of twice the nozzle or more. |
| `gear.pose` | pass, warn | How a worm prints standing on its end: the downward flank's lean against the printer's overhang. | Lower the pressure angle or the lead, or print with supports where it says. |
| `gear.root` | pass, fail | A tooth's thickness at its root, against the thinnest wall the printer lays. | Use a larger module, or more teeth for the same size. |
| `gear.strength` | info, pass, warn, fail | The stress at the teeth's roots at the torque given (Lewis), against the material's strength and the safety asked; or, with no torque, the torque the teeth carry. | A larger module, a wider face, a stronger material, or less torque. |
| `gear.thrust` | info | A helical gear pushes along its axis as it drives: how much for each newton. | Hold the gear on its shaft against the push, or make it a herringbone. |
| `gear.tip` | warn | The teeth's tips are narrower than a line: they print as one bead, rounded off. | Fine for meshing; use a larger module if the tip must carry load. |
| `gears.fit` | refused | The parameters are sound one by one and make no gear, pair or gearbox together: teeth undercut or drawn to a point, a bore with no web left, no teeth for the ratio. | Change the parameter the refusal names, as its message says. |
| `gears.grid` | refused | toothStress was given so few cells that none is near the load at the tooth's tip. | Give more cells across a module. |
| `gears.input` | refused | A parameter is missing, not a number, out of its range or not one of its names, or the wrong kind of thing was given. | Give what the message asks, in the field it names. |
| `gears.kind` | refused | What was given is not a gear's model, or is a gear of a kind the function does not take: two racks in mesh, a torque on a rack. | Give a gear of a kind the message names, as gearModel, internalModel or rackModel makes it. |
| `mesh.backlash` | pass, warn | The play between two meshed gears at the pitch circle, as drawn: too little and teeth printed a little fat bind. | Give more backlash, or open the centre distance a little. |
| `mesh.bevel` | fail | Two bevel gears' shaft angles differ, so they cannot mesh. | Draw both with the same shaft angle. |
| `mesh.centre` | pass, warn, fail | The centre distance against the gears: too close and the teeth jam or bind; too far and they knock. | Set the centre distance to the one the gears give (their pitch radii and the backlash). |
| `mesh.contact` | pass, warn, fail | Whether the teeth stay in touch as they turn, stepped through a tooth: none touching slips, base circles that overlap jam. | Bring the axes to the distance the finding names. |
| `mesh.error` | info | The transmission error across a tooth, as drawn: how unevenly the driven gear follows. | Nothing to do: a figure to read; finer outlines lower it. |
| `mesh.helix` | fail | Two helical gears whose helix angles or hands do not mesh: outer gears are of opposite hands, a pinion and its ring or rack the same, and a herringbone meshes only a herringbone. | Give both the same helix angle, of the hands the finding says. |
| `mesh.interference` | pass, warn, fail | Whether the teeth cross each other where the ratio puts them, or a pinion's tips foul its ring's as they leave. | Give the ring more teeth than its pinion, change the profile shift, or check the pair with contact(). |
| `mesh.module` | fail | Two gears' modules differ: teeth of different sizes do not mesh. | Draw both with the same module. |
| `mesh.pressure` | fail | Two gears' pressure angles differ: their flanks do not roll on each other. | Draw both with the same pressure angle. |
| `mesh.tipClearance` | pass, warn, fail | The room under each gear's tips in its mate's roots: tips that reach into the roots jam; little room rubs when printed fat. | Open the centre distance, give a larger dedendum, or shorten the tips, as the finding says. |
| `planetary.ratio` | pass, warn, fail | The ratio a planetary gives against the ratio asked, within the tolerance, with the tooth counts chosen. | Widen the tolerance, change the ratio asked, or allow a bigger ring. |
| `worm.flanks` | info, warn | A worm's flank that faces down as it prints is laid back to print, so it drives on the other: its contact ratio that way. | Turn the worm the way the finding says, so the full flank drives. |
| `worm.lead` | warn | A worm's lead angle is steep: the wheel's teeth lean as much, and print poorly past about 45° at their tips. | Use fewer starts or a larger worm diameter. |
| `worm.locks` | pass, info | Whether the wheel can turn the worm back: it locks while the lead angle is under the friction angle. | For a drive that must hold its load, a smaller lead angle; for one that must run back, a larger. |
| `worm.ratio` | info | The worm's turns for one turn of the wheel, and its lead angle. | Nothing to do: a figure to read. |

## @rulecad/keyboard-layout

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `layout.input` | refused | A layout that cannot be read: no list of rows, a row or a key of the wrong kind, a key's width that is not a number above 0, or a gap that is not a number. | Put right what the message names: widths and gaps are numbers in key units (1.5, not "1.5"). |
| `layout.kle` | refused | What fromKLE was given is not a layout from keyboard-layout-editor.com. | Paste the whole of the site's Raw data, or give its JSON download. |

## @rulecad/model-link

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `link.data` | warn, fail | A model link's data, read field by field: a field the page does not know is left out with a warning (the link may come from a newer cad); a field of the wrong kind fails, naming its path. | Make the link again with cad link from the design; for a warning, update the viewer to the version that made the link. |
| `link.input` | refused | A function that makes or writes a model was not given one: fromParts without its parts or their triangles, or stl or threemf without a model. | Give fromParts [{ name, triangles }, …], and stl and threemf what fromTriangles, fromParts or decode gives; for triangles as they are, use stlFile([triangles]). |
| `link.limit` | refused | GitHub refused to send a short link's data: it answers a limited number of requests an hour from one internet connection. | Wait as long as the message says (the error's minutes, null where GitHub gave no time), then open the link again. |
| `link.stl` | refused | The bytes given to fromSTL are not an STL file: not text that reads as one, and not of the size a binary one's count of triangles gives (extra: how many bytes too many). | Save the model as an STL again and check that the file copied whole; a 3MF, STEP or OBJ file has to be exported as STL first. |

## @rulecad/motors

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `bore.depth` | warn | A part's bore for a motor's shaft is deeper than the shaft is long: the last of it holds nothing. | Make the bore as deep as the shaft, or leave it as it is if the depth is wanted. |
| `bore.flat` | warn | Little of the bore meets the shaft's flat, and it is the flat that turns the part. | Move the part further on to the shaft, or lengthen the bore along the flat. |
| `bore.grip` | warn | Too little of the shaft is in the bore for the part to sit square on it: it rocks. | Lengthen the bore or move the part on to the shaft, to the length the finding asks. |
| `motor.driver` | warn, fail | The current a motor is asked to carry against its driver's rating: over what it carries bare it warns (it needs a heat sink and moving air), over what it carries cooled or at peak it fails. | Lower the current asked, cool the driver, or choose a driver rated for the current. |
| `motor.printable` | fail | A motor was given to a print check: it is bought and fitted, not printed. | Check the printed parts round the motor (its mount, its coupler), not the motor. |
| `motor.speed` | fail | The speed asked at the output, through the ratio, is past the motor's speed limit. | Lower the ratio (more ratio makes it worse) or the speed asked, or choose a faster motor. |
| `motors.figure` | refused | A sum needs a figure this motor does not have: its torque curve, a rating. | Give the figure the refusal names to motorModel, from the motor's data sheet or measured. |
| `motors.fit` | refused | Sound values that do not go together: a screw of another thread than the motor's holes, a plate too thin for the counterbores it is asked to hold. | Change the value the refusal names, as its message says. |
| `motors.input` | refused | A value is missing, not a number, out of its range or not one of its names, or the wrong kind of thing was given. | Give what the message asks, in the field it names. |
| `motors.kind` | refused | What was given is not a motor's or a driver's model, or is a motor of a type the function does not take: a bore for a servo's spline. | Give a model as motorModel or driver makes it, of a type the message allows. |
| `motors.name` | refused | There is no motor, driver, variant of a driver, screw or figure of a motor by that name. | Give one of the names the message lists, or a rule set of your own for a motor that is not in the kit. |
| `mount.engagement` | pass, fail | How much of a mount screw's thread engages the motor's tapped holes, past the plate: less than the least engagement for metal (engagement.steel), or not reaching at all, fails. | Use the screw length the finding names, or a counterbore or a thinner plate at the screws. |
| `mount.plate` | warn, fail | The mount's plate against its screws: thinner than one and a half of the screws' diameters warns; a pocket for the motor's boss as deep as the plate or deeper fails. | Thicken the plate, or make the pocket shallower than the plate. |
| `mount.printable` | pass, warn, fail | How the mount prints in the pose it is drawn for, and whether anything in it needs supports there. | Print the mount with a face on the bed as the finding says, or draw its holes so they go straight through. |
| `mount.screw` | warn | The mount's screws are longer than the plate and the motor's thread together: they bottom out before they tighten. | Use shorter screws, to the length the finding names. |
| `power.supply` | pass, fail | The machine's current draw at its voltage, with the margin asked, against what the supply gives. | Choose a supply that gives the current the finding asks, or lower the currents of the motors. |

## @rulecad/pcb

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `pcb.castellated` | pass, fail | Castellated holes on the board's edge, against the fab's least hole and least gap between them (JLCPCB's, from the jlcpcb rule set). | Make the holes larger or space them further apart, to the figures the finding names. |
| `pcb.circuit` | pass | A board cloned from a source has the same circuit: every net joins the same pins as the source's, and no others. | Nothing to do: the clone is wired as its source. |
| `pcb.circuit.extra` | fail | Pins on the clone are joined to nets the source leaves them out of. | Take the pins the finding names out of those nets. |
| `pcb.circuit.missing` | fail | Nets name pins the board does not have. | Check the parts' names and pins against the source, or add the missing parts. |
| `pcb.circuit.shorted` | fail | Nets the source keeps apart are joined on the board: a short. | Find the copper that joins them (a track, a pour or a via) and move or cut it. |
| `pcb.circuit.split` | fail | A net is in two or more pieces on the board: a connection is missing. | Route the missing connection, or reach the plane the net should be on. |
| `pcb.drc` | pass, fail | tscircuit's design-rule check: traces, clearances, holes and the board's edge. | Fix the errors the finding lists: move the parts or tracks they name. |
| `pcb.drc.body` | info | A part's courtyard reaches past the board's edge and its pads and holes don't. That is no fault by itself, but its body was not judged: none is given, or the board has an outline, where bodies are not held to the edge. | Nothing to do for an edge connector. For another part, see how far it passes, and give its body ({ w, h }) or look at the maker's drawing. |
| `pcb.drc.unread` | fail | tscircuit's design-rule check could not read the board, so it was not checked. | Read the error it gives; it usually names a part or a footprint that is drawn wrong. |
| `pcb.drill` | pass, fail | The smallest hole on the board against the fab's least drill. | Make the hole at least the least drill the finding names. |
| `pcb.drill.unplated` | fail | An unplated hole under the fab's least for unplated holes. | Make the unplated hole larger, to the figure the finding names. |
| `pcb.drill.unsized` | fail | A hole has no size to drill (or no size for the copper round it), so the fab cannot make it. | Give the footprints the finding names their holes' sizes. |
| `pcb.fab` | refused | The fab files can't be made as asked: the board needs KiCad to plot it and KiCad isn't installed, or KiCad's own check, plots or drill files don't agree with the design. | Install KiCad, or name its kicad-cli in KICAD_CLI; else mend what the message names on the board. |
| `pcb.file` | refused | Text given as a KiCad board or footprint that can't be read as one: another kind of file, one of KiCad 5 or older, or one with a place, a size or a drill missing. | Open the file in KiCad 6 or later, mend what the message names, save it and read it again. |
| `pcb.finish` | pass, warn, fail | The board's finish: tracks that leave SMD pads square to the pad's edge, and no tracks meeting at an acute angle. | Set finish: true on the board to square and fill them, or re-route the places named. |
| `pcb.finish.source` | warn | Finish faults that the source's own routing has, with no room to change them without moving other copper. | Nothing to do on the clone; fix them on the source if they matter. |
| `pcb.fit` | refused | Sound values that don't go together: a pin in two nets, a net that shorts a diode, more keys than the Pico has pins for, a corner rounder than its board, a pad with no way to its plane. | Change the value the refusal names, as its message says. |
| `pcb.inherited` | info | Design-rule errors the source has too, so not failed on the clone. | Nothing to do on the clone; fix them on the source if they matter. |
| `pcb.input` | refused | A value is missing, not a number, out of its range or not one of its words, or the wrong kind of thing was given. | Give what the message asks, in the field it names. |
| `pcb.kept` | pass, fail | Whether the source's own tracks and vias are kept where the source has them on a clone. | Find what moved them (a part moved or a repair) and put them back, or route the board afresh. |
| `pcb.kicad` | pass, fail | KiCad's design-rule check, with its own planes poured: a second opinion beside tscircuit's. | Fix the errors it lists: move the parts or tracks they name. |
| `pcb.kicad.failed` | warn | KiCad's design-rule check did not run: the error it gave is in the finding. | Read the error; check that KiCad is a version the kit reads (kicad-cli on the path). |
| `pcb.kicad.missing` | info | KiCad is not installed, so its design-rule check, a second opinion, was skipped. | Install KiCad (kicad-cli on the path) to have the board checked twice. |
| `pcb.limit` | refused | A model or a KiCad file is larger than the most that is read: 64 MB of text, 4 million bracketed lists, 2 million triangles. | Give a smaller file: export the model with fewer triangles, or take what the board does not need out of it. |
| `pcb.makeable` | fail | The board cannot be made as drawn: the finding lists what is broken. | Fix each fault the finding lists. |
| `pcb.name` | refused | There is no part, pin, net, layer, option or standard footprint by that name. | Give a name the board or the circuit has, as the message says. |
| `pcb.notes` | info | tscircuit's notes that say nothing about the copper. | Nothing to do: notes to read. |
| `pcb.outline` | pass, info, fail | Pads and holes against the board's outline: one outside it fails. | Move the pads or holes inside the outline, or widen the outline. |
| `pcb.placement` | pass, fail | Small parts (capacitors and the like) against their anchors: each within the reach of the pin it serves, as the source has them. | Move the part nearer its anchor pin, to the distance the finding names. |
| `pcb.placement.missing` | fail | A placement rule names a part or an anchor that is not on the board. | Check the rule's part and anchor names against the board's parts. |
| `pcb.plane` | pass, fail | A plane's copper against what it should reach: every pad on its net, and its vias and holes inside it. | Widen the pour, or move the vias and holes the finding names into it. |
| `pcb.plane.missing` | fail | A plane is named but no copper is drawn for it. | Pour the plane, or take it out of the board. |
| `pcb.price` | pass, info | The board's size against the fab's lowest-price size. | Nothing to do; a smaller board costs less where it is just over. |
| `pcb.repair.cut` | warn | Routing repairs were cut short by the clock, so the board may come out otherwise on another machine. | Route again on a faster machine, or give the router more time. |
| `pcb.ring` | pass, warn, fail | The copper ring round vias and plated holes, against the fab's least and what it recommends. | Make the pads larger or the holes smaller, to the figures the finding names. |
| `pcb.routed` | pass, fail | Whether every connection has a track. | Route the connections left, by hand or with more room for the router. |
| `pcb.router` | refused | The board has connections left for the autorouter, and it can't be run: it isn't installed, it is of another version than pcb draws with, or Node is too old for it. | Run the install line the message gives, or install a newer Node, and build again. |
| `pcb.silkscreen` | pass, fail | Silkscreen lines and text against the fab's least width and height. | Make the lines wider and the text taller, to the figures the finding names. |
| `pcb.tracks` | pass, fail | Track widths and the gaps between tracks, measured on the board, against the fab's least. | Widen the track or move the tracks apart where the finding says. |
| `pcb.unrouted` | refused | Connections are left with no track: the autorouter couldn't route them, ran one through a part, or the board isn't autorouted. | Move the parts apart or give the board more room or layers; draw the track by hand; or set autoroute. |
| `pcb.via.size` | fail | Vias under the fab's least hole in its least pad. | Use vias of the fab's least size or larger. |
| `pcb.via.track` | pass, fail | Tracks of other nets closer to a via's hole than the fab allows. | Move the track or the via apart, to the distance the finding names. |
| `pcb.wiring` | pass, fail | A keyboard's wiring: direct, each key on a GPIO of its own; or a matrix, each key on its own row and column. | Give each key its own GPIO, or its own row and column in the matrix. |

## @rulecad/printcheck

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `print.base` | pass, fail | How much of the part lies flat on the bed. It fails when nothing does: the part would stand on an edge or a point. | Turn the part so that a flat face is on the bed (z = 0), or give it a flat foot to stand on. |
| `print.bed` | pass, fail | The part's size against the printer's bed, from its rule set (printer.bed, the workspace's printer: one size, or a build volume [x, y, z]). | Make the part smaller, split it into parts that are joined after printing, or turn it as the finding says when it would fit turned a quarter turn. |
| `print.bed-near` | pass | Undersides that lie within a layer or two of the bed: they are laid down with the first layers, so they need no support. | Nothing to do: a note of what is printed with the first layers. |
| `print.breakaway` | pass, info, warn | Undersides held by a breakaway support drawn into the model, with the gap drawn and the gap the printer needs to snap it off. It warns when the two are drawn nearer than half that gap: they print joined. A note says the same of two parts printed together, neither a support. | Snip the support off after printing. If it warns, join the two into one solid if they should be one, or draw the support the printer's full gap (printer.support_gap) under the part. |
| `print.bridge` | pass, warn | A flat underside held at both ends, against the widest gap the printer can span (printer.bridge). | Shorten the span, add a pillar or a breakaway support under it, or turn the part so the span is not flat. |
| `print.closed` | pass, warn | Whether the model is a closed solid: every edge met by faces on the other side. T-junctions and hairline seams under 0.01 mm count as closed; a wider gap, or faces turned inside out, is reported. | Close the gaps the finding names (booleans of solids that only touch leave them: overlap them a little), and reverse any face turned inside out. Slicers often repair small gaps. |
| `print.empty` | fail | The model has no faces, so there is nothing to check. | Check that the design returns its solid: each face three or more corners, each [x, y, z] in mm. |
| `print.first-layer` | pass, warn | Parts printed in place, against the first layer's spread: two parts on the bed nearer than printer.print_gap and twice printer.foot print as one. | Move the parts apart on the bed, or lift one a layer off it. |
| `print.first-layer.sprawl` | warn | The first layer's outline is long for its area (a ladder or a skeleton on the bed): edges are where a first layer lifts and curls. | Make the footprint smaller and solid, and put open work higher up the part. |
| `print.inside-out` | fail | Every face points inwards: the solid is inside out. | Reverse every face's corners, or the exporter's winding. |
| `print.island` | pass, warn | A point of the model that starts in mid-air, with nothing under it to print on. | Join it to the part below, add a support, or turn the part. |
| `print.islands` | pass, warn | Islands when sliced: a layer with a region that nothing in the layer below holds up. | Join the region to the part below it, add a support, or turn the part. |
| `print.ledge` | warn | A flat underside that reaches out past what holds it, held at one side only (or at ends too far apart to bridge), further than the printer can lay a line on nothing. | Shorten the ledge, chamfer it to the printer.overhang angle, or support it. |
| `print.mid-air` | warn | A flat underside above the bed that starts in mid-air, held by nothing. | Support it, draw a breakaway support under it with the printer's gap, or turn the part. |
| `print.off-bed` | fail | The lowest point of the part is not at z = 0, so it does not sit on the bed. | Move the part down (or up) so its lowest point is at z = 0: a design is built the way it prints. |
| `print.overhang` | pass, info, warn | Sloped faces that lean out past the printer's overhang angle (printer.overhang). Where the part is sliced too, this is a note and the layers decide. | Make the slope steeper than the overhang angle, add supports, or print the part another way up. |
| `print.overhang.sliced` | pass, warn | Sliced, the layers that lie out past what the layer below holds at the overhang angle and a line. | Make the slope steeper, add supports, or print the part another way up. |
| `print.pieces` | pass, warn | How many separate pieces the model is, its breakaway supports left out: pieces loose from the main one print as loose parts, and pieces drawn nearer than half a support gap, one over the other, print joined. | Join the loose pieces to the part if they should be one, or print them as parts of their own. Join pieces that print joined into one solid, or draw them the printer's full gap (printer.support_gap) apart. |
| `print.unsliced` | info | The model was not sliced ({ slice: false }), so the layer checks (islands, the first layer, the overhang as sliced) were left out. | Leave slice on, with the printer's layer height (printer.layer), to have the layers checked. |
| `worker.call` | refused | The worker was asked for a call it does not have: the page's worker.mjs and the worker's module, dist/worker.mjs, are from different versions of the package. | Serve dist/worker.mjs from the same version of the package as worker.mjs, or ask only for the calls the message lists. |
| `worker.cancelled` | refused | The call was still waiting when cancel() or close() stopped the worker, so it has no answer. | Nothing to do when the page stopped it on purpose. Ask again and a new worker is started. |
| `worker.failed` | refused | The worker stopped, or its module did not load, so no call waiting on it will be answered. | Check that dist/worker.mjs is served at the address the message gives (give { url } if it is somewhere else) and look in the browser's console for the error in it; then ask again. |
| `worker.input` | refused | What a call was given cannot be sent to a worker: a function (a backend, say), or another value that cannot be copied. | Give plain values, arrays, objects and typed arrays, and leave out functions. |
| `worker.none` | refused | There are no Web Workers here (Node has none), so the worker entry cannot start its worker. | In Node, import the package itself and call its functions. Use ./worker in a browser, Deno or Bun. |
| `worker.result` | refused | The call's answer could not be sent back from the worker to the page. | Report it at the package's issues, with the call that gave it: an answer should always be plain data. Meanwhile call the package's own function on the page. |

## @rulecad/robots

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `chain.anchor` | refused | A closed loop's anchor (a or b, or a point of it) is not a rigid transform of 12 numbers, or not [x, y, z]. | Give a and b as three rows of four numbers, and points as [x, y, z]. |
| `chain.axis` | refused | A joint's axis is not a direction [x, y, z], or has no length. | Give the axis as a direction such as [0, 0, 1]. |
| `chain.base` | refused | The chain's base is not a point [x, y, z] or a rigid transform of 12 numbers. | Give base as [x, y, z], or three rows of four numbers. |
| `chain.empty` | refused | The chain has no links or joints to work with. | Give links: [150, 120], or joints: [{ name, type, origin, axis, limits }, ...]. |
| `chain.follow` | refused | A joint's follow is wrong: it names a joint that is not in the chain, joints follow each other round, or it is not { joint, ratio?, offset? }. | Make each following joint follow a driven joint of the chain, with no loop. |
| `chain.input` | refused, fail | The chain is not given as the function takes it: links or joints (not both), and a tool. As a finding, the refusal that made the chain fail. | Give { joints: [...], tool } or { links: [...] }. |
| `chain.joint` | refused | A joint is not an object. | Give each joint as { name, type, origin, axis, limits }. |
| `chain.limits` | refused | A joint's limits are missing (a prismatic joint needs them), not [lo, hi], or the wrong way round, or those of a joint that follows another allow none of the poses its leader can take. | Give limits as [lo, hi], lo below hi (degrees for a turn, mm for a slide). For a following joint, give limits that meet what its leader turns it through. |
| `chain.link` | refused | A link has no length in mm, or a negative one. | Give each link a length in mm, 0 or more (above 0 for a planar two-link arm). |
| `chain.locked` | warn | A joint cannot move: its limits are equal. | Give the joint a range, or make it a fixed joint. |
| `chain.motion` | refused | A chain made from an assembly's motion: the motion is missing, names no such item, or its joints go round in a loop. | Give the assembly's motion, { items, joints }, and the name of an item that is in it. |
| `chain.name` | refused | A joint has no name, or two joints share one. | Give each joint a name of its own. |
| `chain.ok` | pass | The chain is well made: how many joints, and how many are driven. | Nothing to do. |
| `chain.origin` | refused | A joint's origin is not a point [x, y, z] in the parent link's frame. | Give the origin as [x, y, z] in mm. |
| `chain.ratio` | refused | A joint's ratio (the drive's motor turns per joint turn) is zero or not a number. | Give a ratio that is not zero. |
| `chain.tool` | refused | The tool is not a point [x, y, z] in the last link's frame. | Give the tool as [x, y, z] in mm. |
| `chain.type` | refused | A joint's type is not one a chain takes. | Give revolute or prismatic (and fixed, from an assembly). |
| `gait.clearance` | pass, fail | The lowest point of a swinging leg in the middle of its swing: below the ground, the leg drags. | A higher body, a shorter upper leg, a bigger lift, or a knee bent the other way. |
| `gait.duty` | refused | The gait's duty (the share of a cycle each foot is down) is not above 0 and at most 1. | Give a duty such as 0.75. |
| `gait.friction` | refused | friction was given, and nothing here checks whether a foot slips, so it is no option. | Leave friction out. |
| `gait.height` | refused | The gait's body height is not above 0. | Give the height of the hips above the ground, in mm. |
| `gait.input` | refused | The gait is not given as the function takes it. | Give { legs, pattern, stride, lift, height, period, mass }. |
| `gait.legs` | refused | legs is not a list of leg()s. | Make each leg with leg() and give them as a list. |
| `gait.lift` | refused | The gait's lift is not above 0. | Give how high a foot lifts as it swings, in mm. |
| `gait.mass` | refused | The gait's body mass is not above 0. | Give the mass of the body in kg. |
| `gait.pattern` | refused | The gait pattern is not one the kit has, or a pattern of your own with a phase for a different number of legs. | Name one of the patterns the message lists, or give { duty, phase } with one phase a leg. |
| `gait.period` | pass, warn, refused | The period of a gait's cycle: refused when it is not above 0; as a finding, the time a cycle takes on the motors against it (too slow when the motors cannot keep up). | Give a period above 0; where it warns, a longer period or faster motors. |
| `gait.phase` | refused | A leg's phase is not a share of the cycle from 0 up to but not including 1. | Give each phase from 0 to under 1. |
| `gait.reach` | fail | A leg cannot reach its foot at some time of the cycle. | A shorter stride or a lower body. |
| `gait.stable` | pass, info, fail | Whether the body stands through the cycle: its centre of mass over the feet on the ground, and two feet or more down together. | Move the centre of mass over the feet, set them wider, or give each foot longer on the ground (a higher duty). |
| `gait.steps` | refused | steps is not a whole number of frames, 1 or more. | Give a whole number of frames. |
| `gait.stride` | refused | The gait's stride is not above 0. | Give the length of a step in mm. |
| `gait.torque` | info | The worst joint torque through the cycle, at the body mass given. | Nothing to do: size the motors and their drives from it. |
| `gaitBlocks.approach` | refused | approach is not a share of the axes' fastest, above 0 and at most 1. | Give approach such as 0.5. |
| `gaitBlocks.axes` | refused | The axes are not one for each joint of the sequence, or an axis's figure is not above 0. | Give axes as a list of { name, stepsPerUnit, maxRate }, one for each joint. |
| `gaitBlocks.cycles` | refused | cycles is not a whole number of 1 or more. | Give a whole number of cycles. |
| `gaitBlocks.from` | refused | from is not a pose with one value for each joint. | Give from as one value for each joint the sequence names. |
| `gaitBlocks.period` | refused | period is not the seconds of one cycle, above 0. | Give the period in seconds. |
| `gaitBlocks.sequence` | refused | The sequence is not { period, names, q }, or has fewer than two frames. | Give the sequence a gait gives. |
| `ik.elbow` | refused | elbow is not 'left' or 'right', or was given for a chain or a solver it does not belong to. | Give 'left' or 'right' for a planar two-link arm; for the numeric solver, a start near the branch you want. |
| `ik.iterations` | refused | maxIterations is not 1 or more. | Give maxIterations of 1 or more. |
| `ik.method` | refused | method is not 'auto' or 'numeric'. | Give method 'auto' or 'numeric'. |
| `ik.target` | refused | The target is not [x, y] or [x, y, z] in mm, or is [x, y] for a chain that is not planar. | Give [x, y, z], or [x, y] for a chain that works in the XY plane. |
| `ik.tolerance` | refused | tolerance is not a distance in mm above 0. | Give tolerance in mm, above 0. |
| `leg.at` | refused | A leg's at (its hip in the body's frame) is not [x, y, z]. | Give at as [x, y, z] in mm. |
| `leg.force` | refused | The force on a leg is not three numbers in N. | Give the force as [x, y, z] in N. |
| `leg.name` | refused | A leg has no name. | Give each leg a name. |
| `leg.size` | refused | A leg's length is not above 0 mm. | Give each length in mm, above 0. |
| `limits` | fail | Inverse kinematics: the target needs a joint past its limits (or a following joint past its own), so the nearest allowed pose misses by the distance given. | Move the target into the range the limits allow, or widen the limits. |
| `order.start` | refused | orderStrokes: start is not [x, y]. | Give start as [x, y] in mm. |
| `reach` | fail | Inverse kinematics: the target is out of reach, by the distance given. | Move the target nearer, or lengthen the links. |
| `reach.input` | refused | reach was not given one of sheet, region or volume, with a step. | Give { sheet \| region \| volume, step }. |
| `reach.miss` | fail | Samples of the sheet, region or volume are out of reach: how many, and the worst miss. | Move the work nearer the base, shrink it, or lengthen the links. |
| `reach.ok` | pass | Every sample is in reach, with the least margin. | Nothing to do. |
| `reach.step` | refused | step is not a distance above 0, or makes too many samples. | Give a larger step in mm. |
| `region.z` | refused | A region's z is not a height in mm. | Give z in mm. |
| `sheet.at` | refused | The sheet's at (its centre) is not [x, y, z]. | Give at as [x, y, z] in mm. |
| `sheet.input` | refused | The sheet is not { size or width and height, at }. | Give the sheet as { size: "a4", at: [x, y, z] }. |
| `sheet.normal` | refused | The sheet's normal is not a direction [x, y, z] with length. | Give the normal as a direction such as [0, 0, 1]. |
| `sheet.size` | refused | The sheet's size is not a paper size the kit knows, or [width, height] above 0. | Name a paper size the message lists, or give [width, height] in mm. |
| `sheet.u` | refused | The sheet's u runs along its normal, not across the sheet. | Give u as a direction across the sheet. |
| `singular` | fail | A toolpath point lies where the arm is singular: it cannot move the tool every way there. | Move the work away from where the arm stretches straight or folds back. |
| `singularity.chain` | refused | singularityDistance was asked of a chain that is not a planar two-link arm. | Use it with a planar two-link arm only. |
| `stalled` | fail | Inverse kinematics did not settle from the start given: the closest it came. | Give a start nearer the pose wanted, or more iterations. |
| `steps.accel` | refused | stepBlocks: accel is not above 0. | Give the acceleration above 0. |
| `steps.axes` | refused | The axes are not one for each driven joint, or an axis lacks its steps per unit. | Give axes as a list of { name, stepsPerUnit } (or stepAngle and microsteps), one per driven joint. |
| `steps.blockTime` | info | Short moves were slowed to last at least minBlockTime each, so the streamer keeps up. | Nothing to do: a note of how the plan was slowed. |
| `steps.corner` | refused | stepBlocks: corner is below 0. | Give corner as 0 or more. |
| `steps.input` | refused | stepBlocks (or estimate, or replay) was not given what it takes. | Give stepBlocks { axes, speed, accel }; give estimate and replay what stepBlocks returned. |
| `steps.jump` | info | Changes of direction were slowed so no axis changes speed by more than its jump at once. | Nothing to do: a note of how the plan was slowed. |
| `steps.maxRate` | info | Axes with no maxRate are held to the example streamers' limit. | Give each axis its motor's own maxRate. |
| `steps.minBlockTime` | refused | stepBlocks: minBlockTime is below 0. | Give minBlockTime as 0 or more. |
| `steps.penDown` | refused | stepBlocks: penDown is below 0. | Give penDown as 0 or more. |
| `steps.penUp` | refused | stepBlocks: penUp is below 0. | Give penUp as 0 or more. |
| `steps.plan` | refused | stepBlocks was not given a plan from planToolpath, or the plan was refused or has no moves. | Give the plan planToolpath returned, once its findings pass. |
| `steps.rate` | info | Moves were slowed by an axis's step-rate limit. | Nothing to do; a longer period or faster axes avoid it. |
| `steps.resolution` | warn | Whole steps can put the tool further off the line than half the plan's tolerance: the drawing comes out coarser than planned. | Give more microsteps or finer drives, or a larger tolerance. |
| `steps.speed` | refused | stepBlocks: speed is not above 0. | Give the speed above 0. |
| `steps.travelSpeed` | refused | stepBlocks: travelSpeed is not above 0. | Give the travel speed above 0, or leave it out to use speed. |
| `strokes.empty` | refused | There are no strokes to draw. | Give at least one stroke. |
| `strokes.input` | refused | The strokes are not a list of { points: [[x, y], ...] }. | Give strokes as a list of { points }. |
| `strokes.points` | refused | A stroke has fewer than two points, or a point that is not [x, y] or [x, y, z]. | Give each stroke two points or more, each [x, y] or [x, y, z]. |
| `svg.input` | refused | The SVG is refused: something in it is never closed, or it nests deeper than a drawing needs. | Save the drawing again from a drawing program, as plain SVG. |
| `svg.length` | warn | A length in the SVG was not understood, or is a percentage of a page whose size the drawing does not give. | Give lengths in mm, px or plain numbers, and the drawing a viewBox or a width and height. |
| `svg.path` | warn | A path's data is broken part way; it is drawn up to there. | Save the drawing again from a drawing program. |
| `svg.points` | warn | A shape has an odd number of coordinates; the last is ignored. | Check the shape the finding names. |
| `svg.skipped` | warn | Elements that are not paths or shapes (such as text) were not drawn. | Convert text to paths first. |
| `svg.tolerance` | refused | svgToStrokes: tolerance is not a distance in mm above 0. | Give tolerance in mm, above 0. |
| `svg.transform` | warn | A transform in the SVG was not understood, or is in a style attribute, and is ignored. | Flatten the transforms in a drawing program, or check the shape it moves. |
| `svg.unit` | refused | svgToStrokes: unit is not 'mm', 'px' or the mm in one user unit. | Give unit 'mm', 'px' or a number. |
| `svg.units` | info | The drawing gives no physical size, so one user unit is taken as a millimetre. | Give unit to change it. |
| `svg.viewBox` | warn | The viewBox was not understood and is ignored. | Give the viewBox as four numbers. |
| `toolpath.home` | refused | planToolpath: home is not one value for each joint. | Give home as one value for each joint. |
| `toolpath.input` | refused | planToolpath was given sheet and transform both. | Give sheet or transform, not both. |
| `toolpath.limits` | fail | A point of the toolpath needs a joint past its limits. | Move the work into the range the limits allow, or widen them. |
| `toolpath.ok` | pass | Every stroke is reached, and within the tolerance of straight. | Nothing to do. |
| `toolpath.reach` | fail | A point of the toolpath is out of reach. | Move the work nearer, shrink it, or lengthen the links. |
| `toolpath.singular` | fail | A point of the toolpath lies where the arm is singular. | Move the work away from where the arm stretches straight or folds back. |
| `toolpath.tolerance` | refused | planToolpath: tolerance is not a distance in mm above 0. | Give tolerance in mm, above 0. |
| `toolpath.transform` | refused | planToolpath: transform is not 12 numbers, three rows of four. | Give the transform as three rows of four numbers. |
| `toolpath.zUp` | refused | planToolpath: zUp is not a height above 0, or the chain has no axis that lifts off the sheet. | Give zUp in mm; for a chain in one plane, use the pen commands (penUp, penDown) for a servo lift. |

## @rulecad/shapes

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `engine.gap` | refused | gap() was asked of the JSCAD engine: it needs the manifold engine's offsets. | Use ops('manifold'), with manifold-3d installed in the workspace. |
| `engine.missing` | refused | The manifold engine was asked for, and manifold-3d is not installed, or is older than version 4. | Run npm install manifold-3d@4 in the workspace, or use the JSCAD engine. |
| `shapes.fit` | refused | The sizes are sound one by one and do not go together: walls that leave no room, a head no wider than its hole. | Change the size the refusal names, or the one the message sets it against. |
| `shapes.input` | refused | A size, name or option is missing, not a number, out of its range or not one of its names, or the wrong kind of thing was given. | Give what the message asks, in the field it names. |

## @rulecad/topopt

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `topopt.count` | refused | A count, such as the most steps to take, is not a whole number of 1 or more. | Give a whole number, 1 or more. |
| `topopt.grid` | refused | The grid does not suit what was asked: a solid (3D) result from a flat grid or the other way round, or a grid's size that is not a whole number of cells. | Use outlines for a flat result and surface for a solid one; give each side of the grid a whole number of cells, 1 or more. |
| `topopt.input` | refused | The input is not what the function takes: densities of the wrong count or not numbers, or a value of the wrong kind. | Give what the message asks: one density from 0 to 1 a cell, and each value as the README says. |
| `topopt.load` | refused | A load case or its weight is wrong: a case name that no load has, a weight below 0, or every case weighted 0. | Name the load cases the loads give (default "load"), and weight at least one above 0. |
| `topopt.material` | refused | The material's figures are missing or wrong: E, the Young's modulus in MPa above 0, and nu, the Poisson's ratio, between -1 and 0.5. | Give the material's E in MPa and its nu (such as 0.35), as a rule set holds them. |
| `topopt.mma` | refused | The optimiser (MMA) was given figures that are not numbers, or lists of the wrong length: a fault in what called it. | Give one value a variable, each a number; check the objective and the constraints for NaN. |
| `topopt.option` | refused | Options that do not go together: a volume and a stress limit both, voids prevented for a mechanism, or bridge without overhang. | Give the options the message names together, and leave out the one it says to. |
| `topopt.process` | refused | A making process is set wrong: the build direction, the side a tool comes from, or the parting plane. | Give a direction such as +z (+x, -x, +y, -y, +z or -z) and a parting plane inside the grid. |
| `topopt.region` | refused | The regions do not leave a problem to solve: keep regions that fill more than the volume, no free cells, or a space not given as a region. | Raise the volume, shrink the keep and avoid regions, or give the space as a region such as { at: [60, 0], size: [140, 40] }. |
| `topopt.size` | refused | A size is out of range: a refine factor, a tolerance or a radius that is not a whole number or not above 0. | Give the size the message asks: a whole number of cells from 1, or a distance in mm above 0. |
| `topopt.symmetry` | refused | A symmetry or an extrusion names an axis the grid does not have, or turns other than 2 or 4. | Mirror and extrude across the grid's own axes (x, y, z), and give turns as 2 or 4. |
| `worker.call` | refused | The worker was asked for a call it does not have: the page's worker.mjs and the worker's module, dist/worker.mjs, are from different versions of the package. | Serve dist/worker.mjs from the same version of the package as worker.mjs, or ask only for the calls the message lists. |
| `worker.cancelled` | refused | The call was still waiting when cancel() or close() stopped the worker, so it has no answer. | Nothing to do when the page stopped it on purpose. Ask again and a new worker is started. |
| `worker.failed` | refused | The worker stopped, or its module did not load, so no call waiting on it will be answered. | Check that dist/worker.mjs is served at the address the message gives (give { url } if it is somewhere else) and look in the browser's console for the error in it; then ask again. |
| `worker.input` | refused | What a call was given cannot be sent to a worker: a function (a backend, say), or another value that cannot be copied. | Give plain values, arrays, objects and typed arrays, and leave out functions. |
| `worker.none` | refused | There are no Web Workers here (Node has none), so the worker entry cannot start its worker. | In Node, import the package itself and call its functions. Use ./worker in a browser, Deno or Bun. |
| `worker.result` | refused | The call's answer could not be sent back from the worker to the page. | Report it at the package's issues, with the call that gave it: an answer should always be plain data. Meanwhile call the package's own function on the page. |

## @rulecad/variables

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `rules.async` | refused | The load function gave a promise for a rule set: load must give the set itself. | Fetch the set first, and hand it in as sets.<name>. |
| `rules.checked` | fail | A rule's (or a variant's) checked date is not a real date of the form YYYY-MM-DD, or lies ahead. | Write the day the figure was last checked against its source, as YYYY-MM-DD. |
| `rules.choice` | fail | A rule whose vocabulary gives a list of choices holds a value that is not one of them. | Use one of the choices the finding lists. |
| `rules.clash` | refused | Two rule sets read as one name in an expression (a _ reads as a -), so set.rule could mean either. | Use one of them, or rename one file. |
| `rules.interface` | fail | A rule set's interface names one of its own rules that it does not have. | Name a rule the set has, or add the rule. |
| `rules.kind` | fail | A rule's (or a variant's) kind is not one the kit knows (spec, measured, estimate and the like). | Give one of the kinds the finding lists. |
| `rules.list` | fail | A rule that is a list (or points) is given as one value, or the other way round, or with a count of numbers that is not whole points. | Give "value": [ … ] for a list, with whole points; one number for one value. |
| `rules.missing` | refused, fail | A rule set in uses (or the printer that "printer" names, or a rule a part needs) is not there. | Give the printer option, hand the set in as sets.<name>, give a load function, or add the rule the part needs. |
| `rules.name` | fail | A rule's name is not in the vocabulary (packages/rules/vocabulary.json), whose names say the same thing in every set. | Use the vocabulary's name for it, or add the name to the vocabulary. |
| `rules.near` | fail | Two rules that the vocabulary holds near each other are not. | Check both figures against their sources; one is likely a slip. |
| `rules.order` | fail | A list that must rise, or rules that must be larger one than the next, are out of order. | Put the values in order, or check the figure the finding names for a slip. |
| `rules.part` | fail | A rule set's part is not one of the parts the vocabulary knows. | Give one of the parts the finding lists. |
| `rules.range` | fail | A rule's low or high is not a number, or does not hold its value. | Give low below and high above the value, in the rule's unit. |
| `rules.says` | fail | A rule does not say what it is: its "rule" text is missing or too short. | Write what the figure is in "rule", in plain words. |
| `rules.sense` | fail | A rule's value lies outside the range the vocabulary holds sensible for it: likely a slip. | Check the figure and its unit against the source. |
| `rules.shape` | refused, fail | A rule set has no "rules". | Give the set its rules, as { "rules": { name: { value, unit, rule, source, kind } } }. |
| `rules.source` | fail | A rule (or a variant) has no source: where its value comes from. | Give the source: a link, a document, or the measurement. |
| `rules.unit` | fail | A rule's unit is missing, unknown, or not the one the vocabulary gives that name. | Give the unit the finding names ("" for a plain number). |
| `rules.value` | fail | A rule has no value, or a list with an entry that is not a number. | Give the value. |
| `rules.variant` | fail | A variant changes a rule the set does not have. | Name a rule of the set in the variant, or add the rule. |
| `set.fixed` | refused | A variable was set that its rule fixes: only variables with a tweak range can be set. | Give the variable a tweak range, or change the rule it reads. |
| `set.range` | refused | A variable was set outside its tweak range, or to something that is not a number. | Give a number in figures within the range the message names. |
| `set.unknown` | refused | A variable was set that the design does not have. | Use one of the variables the message lists. |
| `var.choice` | refused | A name or text variable is given a value it may not hold: none of its names, or a text too long for it. | Give one of the names the message lists, or a shorter text. |
| `var.clash` | refused | A name is both a rule set in uses and a variable. | Rename the variable, so each name means one thing. |
| `var.cycle` | refused | A variable refers back to itself, through others or directly. | Break the loop: work one of them out from rules alone. |
| `var.expression` | refused | An expression cannot be read, or comes to no number (a division by 0). | Correct the expression the message quotes. |
| `var.input` | refused | One of the package's functions was called with nothing, or the wrong kind of thing, where it reads one. | Give what the message asks. |
| `var.list` | refused | A variable holds a list, which only a rule in a rule set may, or an expression uses a list as if it were a number. | Put the list in a rule set, and read it in the design as v.<set>.<rule>; in an expression, take its min or max. |
| `var.name` | refused | A variable, rule or rule set has a name every object already carries, so its value would be lost. | Give it another name (or rename the rule set's file). |
| `var.range` | refused | An expression reads a rule's low or high, and the rule gives no range. | Read the rule's value instead, or give the rule a range. |
| `var.text` | refused | A variable is text, not a number, so it cannot be worked out with. | Give a number, or read the text where text is wanted. |
| `var.too-long` | refused | An expression is too long to work out. | Split it into variables of its own. |
| `var.tweak` | refused | A tweak range's end is not a plain number. | Write the figure itself: an expression is not worked out there. |
| `var.unknown` | refused | An expression names a variable that is not there. | Correct the name (the message offers the nearest), or add the variable. |
| `var.unknown-rule` | refused | An expression names a rule that its set does not have, or a rule name that is not <set>.<rule>. | Correct the name (the message offers the nearest). |
| `var.unknown-set` | refused | An expression names a rule set that is not in uses. | Add the set to uses, or correct the name (the message offers the nearest). |
| `var.value` | refused | A variable has no value. | Give it a value: a number, an expression or a rule. |

## @rulecad/versions

| Code | Levels | What it means | What to do |
|---|---|---|---|
| `versions.input` | refused | A snapshot given to compare lacks its object, entries or js, or a version, a range or a kind of release is not written as one. | Give each snapshot as { object, entries, js }, a version as 1.2.0 and a range as ^1.2.0, ~1.2.0 or 1.2.0; the error's field says which was refused. |

