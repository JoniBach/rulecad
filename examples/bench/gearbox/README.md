# The gearbox the arm and the leg share

Every joint of the drawing arm (`projects/arm`) and the leg (`projects/leg`) turns on the same compound planetary
gearbox: a housing with the fixed ring, a sun on the motor's shaft, three stepped planets on a carrier, an output ring
with its flange, a spindle through a 6800 bearing, a bridge that holds the bearing, and the clips that keep the next
joint's output ring on its posts. EXAMPLES chapters 11, 12 and 14 explain it part by part.

This folder is the one copy of its parts. `objects/` holds them (`housing`, `sun`, `planet`, `speck` (the carrier,
not printed), `output`, `spindle`, `bridge` and `clip`), and `../rules/gearbox.json` holds what they share: the motor,
the plate, the gear faces, the gaps, the flange, the bridge and the stack's heights, each from the motor's mounting face,
and the teeth, the module, the posts, the columns and the bolt circle that more than one of the parts is drawn from.
The parts read nothing of the arm's or the leg's own rule sets, so one file serves both; the 6800's figures come from
the kit's `bearing-6800` rule set, through the bridge's and the spindle's `uses`.

cad mounts in an assembly only the objects of its own project, and runs a design with only its own project's folder to
read, so each machine holds a copy of the parts. To change the gearbox:

1. Edit the part here, or the rule in `../rules/gearbox.json`.
2. Run `node packages/create-rulecad/scripts/machines.mjs` from the top of the repository. It copies the parts into
   `projects/arm/objects/` and `projects/leg/objects/`, and writes the template machines that `npm create rulecad --
   --machine arm` (or `leg`) makes from the bench (`packages/create-rulecad/machines/`), with `rules/gearbox.json`.
3. Check the parts and the assemblies that mount them: `cad check arm/housing`, `cad check arm/arm`, `cad check
   leg/stand`.

A test (`packages/create-rulecad/test/gearbox-shared.test.mjs`) fails while any copy differs from this one, and holds
each part to its volume and size.
