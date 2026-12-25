// Made from vocabulary.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change vocabulary.json, not this file, and run the script again.
export default {
  "_doc": "The names rule sets share for what a part mounts by and what it does, so one piece of code can read any of them: a motor, a bearing, a driver, a screw. A set with \"part\" uses these names directly. An older set keeps its own names and says which is which in \"interface\". \"checks\" says what must hold between a part's figures (a head wider than its clearance hole). A check with \"when\" holds only where the set's rules have those values (a square pattern of holes sits inside the motor's face; a servo's pair of holes is out in its tabs). \"ranges\" holds a figure of any set, part or not, that has a rule by that name, to its unit and to what such a figure can be: a density in g/cm³ (a figure in kg/m³ is a thousand times out), a Poisson ratio from 0 to 0.5, a printer's layer under a millimetre. Every set's units are among \"units\". A unit in \"spellings\" is a data sheet's way of writing another of them (°C for degC, ° for deg): a set of your own may keep it, as cad rules draft reads it off a sheet, and the kit's own sets write the other, so that code comparing units reads one spelling. A field marked \"list\" holds a list, in ascending order; one marked \"points\" holds points of that many numbers each, one after another, in the order they are. A thread's older names are its vocabulary: clearance is the normal clearance hole, head and head_height the socket cap head, nut_flats and nut_height the hexagon nut. A profile (a beam's section), a slot family, a slot nut and a bought fitting for a frame are parts too: a profile names its slot family on each face, the thread its bores tap to and its material by their rule sets, and \"drafts\" holds every field of those parts with a starting value, in the order cad rules draft writes them. A rail is a miniature linear guide: its rail, its standard carriage in the set's rules and its long carriage as a variant, with the carriage's load and moment ratings. A workspace's joins set (part joins) holds how stiff each kind of join between beams is, written by cad measured from the joint rig; it has no file in the kit, which starts from @rulecad/frames' estimates. Read by cad rules check and cad rules draw.",
  "units": [
    "mm",
    "deg",
    "kg",
    "g",
    "N m",
    "N",
    "V",
    "A",
    "ohm",
    "mH",
    "rpm",
    "rpm/V",
    "Hz",
    "s",
    "degC",
    "g cm2",
    ":1",
    "teeth",
    "A/V",
    "mT",
    "W",
    "bit",
    "N/strain",
    "N/strain/mm",
    "MPa",
    "mm²",
    "mm³",
    "mm⁴",
    "kg/m",
    "mm/m",
    "deg/m",
    "N/mm",
    "N mm/rad",
    "EUR",
    "GBP",
    "USD",
    "EUR/kg",
    "g/cm³",
    "1/K",
    "°C",
    "°",
    "T",
    "pins",
    "A/mm²",
    "mm³/s",
    "J",
    "%",
    "mm/s",
    "kJ/m²",
    ""
  ],
  "spellings": {
    "°C": "degC",
    "°": "deg"
  },
  "prefixes": [
    "body_",
    "boss_",
    "shaft_",
    "mount_",
    "cable_",
    "horn_",
    "screw_",
    "clearance_",
    "head_",
    "button_",
    "countersunk_",
    "hex_head_",
    "pan_head_",
    "nut_",
    "square_nut_",
    "lock_nut_",
    "washer_",
    "set_screw_",
    "insert_",
    "pilot_",
    "tap_",
    "slot_",
    "bore_",
    "corner_bore_",
    "corner_hollow_",
    "cavity_",
    "lip_",
    "floor_",
    "flank_",
    "track_",
    "cells_",
    "chamber_",
    "inertia_",
    "section_",
    "cut_",
    "tongue_",
    "rail_",
    "carriage_",
    "moment_",
    "wheel_",
    "spacer_",
    "eccentric_"
  ],
  "fields": {
    "type": {
      "choice": [
        "stepper",
        "dc",
        "servo",
        "brushless",
        "radial",
        "flanged",
        "thrust"
      ],
      "says": "what sort of motor, or of bearing"
    },
    "body_shape": {
      "choice": [
        "square",
        "round",
        "box"
      ],
      "says": "the body's outline, seen from the mounting face"
    },
    "body_width": {
      "unit": "mm",
      "says": "a square frame's side, a box's long side, or a pulley's overall width along its axis"
    },
    "body_depth": {
      "unit": "mm",
      "says": "a box's short side"
    },
    "body_diameter": {
      "unit": "mm",
      "says": "a round body"
    },
    "body_length": {
      "unit": "mm",
      "says": "from the mounting face back"
    },
    "body_top": {
      "unit": "mm",
      "says": "what stands above the mounting face, beside the shaft"
    },
    "body_corner": {
      "unit": "mm",
      "says": "how far each corner of a square frame is cut back"
    },
    "boss_diameter": {
      "unit": "mm",
      "says": "the pilot boss round the shaft"
    },
    "boss_height": {
      "unit": "mm",
      "says": "how far the boss stands proud of the mounting face"
    },
    "boss_offset": {
      "unit": "mm",
      "says": "the shaft's distance from the body's centre, where it isn't central"
    },
    "shaft_diameter": {
      "unit": "mm",
      "says": "the output shaft or spline"
    },
    "shaft_length": {
      "unit": "mm",
      "says": "from the mounting face to the shaft's tip"
    },
    "shaft_flat_across": {
      "unit": "mm",
      "says": "across the shaft at its flat, or across two flats"
    },
    "shaft_flat_length": {
      "unit": "mm",
      "says": "the flat's length, back from the tip"
    },
    "shaft_flats": {
      "unit": "",
      "says": "how many flats: 0, 1 (a D) or 2"
    },
    "horn_screw": {
      "says": "the thread that holds a servo's horn"
    },
    "horn_spline": {
      "unit": "teeth",
      "says": "teeth on a servo's output"
    },
    "mount_pattern": {
      "choice": [
        "square",
        "pair"
      ],
      "says": "four holes on a square, or two"
    },
    "mount_hole_spacing": {
      "unit": "mm",
      "says": "between hole centres"
    },
    "mount_hole_thread": {
      "says": "a tapped hole's thread: M3"
    },
    "mount_hole_depth": {
      "unit": "mm",
      "says": "the thread's depth in the part"
    },
    "mount_hole_diameter": {
      "unit": "mm",
      "says": "a plain hole's diameter"
    },
    "mount_holes": {
      "unit": "mm",
      "list": true,
      "points": 2,
      "says": "the mounting holes' centres from the middle of the part's mounting face, x then y for each hole (x1, y1, x2, y2, ...), in its own frame (x along its length, y across, seen from the side away from that face): a board's or a supply's, read by a printed mount"
    },
    "mount_hole_reach": {
      "unit": "mm",
      "says": "the farthest a screw may go into a tapped mounting hole, as its maker gives it (a supply's L): a mount's screw stops within it"
    },
    "board_thickness": {
      "unit": "mm",
      "says": "a circuit board's thickness through its mounting holes"
    },
    "mount_ear_radius": {
      "unit": "mm",
      "says": "the radius of an ear round its hole"
    },
    "mount_ear_thickness": {
      "unit": "mm",
      "says": "how thick an ear is"
    },
    "mount_tab_length": {
      "unit": "mm",
      "says": "a servo's tabs, end to end"
    },
    "mount_tab_thickness": {
      "unit": "mm",
      "says": "how thick a tab is"
    },
    "cable_width": {
      "unit": "mm",
      "says": "room for the wires, across the part"
    },
    "cable_reach": {
      "unit": "mm",
      "says": "the wire housing's far side, from the body's centre"
    },
    "screw_clearance": {
      "unit": "mm",
      "says": "a clearance hole for the screw"
    },
    "screw_head": {
      "unit": "mm",
      "says": "the screw head's diameter"
    },
    "screw_head_height": {
      "unit": "mm",
      "says": "the screw head's height"
    },
    "mass": {
      "unit": "kg",
      "says": "the part's mass"
    },
    "rated_voltage": {
      "unit": "V",
      "says": "the voltage its figures are given at"
    },
    "rated_current": {
      "unit": "A",
      "says": "amps per phase, or the most it works at"
    },
    "resistance": {
      "unit": "ohm",
      "says": "per phase; a brushless motor's between two of its three leads"
    },
    "inductance": {
      "unit": "mH",
      "says": "per phase"
    },
    "holding_torque": {
      "unit": "N m",
      "says": "powered, standing still"
    },
    "detent_torque": {
      "unit": "N m",
      "says": "unpowered, standing still"
    },
    "pull_in_torque": {
      "unit": "N m",
      "says": "what a geared stepper starts against"
    },
    "pull_in_rate": {
      "unit": "Hz",
      "says": "the step rate a geared stepper's pull_in_torque was measured at"
    },
    "friction_torque": {
      "unit": "N m",
      "says": "friction in a built-in gearbox, at the output"
    },
    "stall_torque": {
      "unit": "N m",
      "says": "at the rated voltage"
    },
    "stall_current": {
      "unit": "A",
      "says": "at the rated voltage"
    },
    "torque_limit": {
      "unit": "N m",
      "says": "the most its gearbox should see"
    },
    "no_load_speed": {
      "unit": "rpm",
      "says": "free running at the rated voltage"
    },
    "ratio": {
      "unit": ":1",
      "says": "a built-in gearbox"
    },
    "step_angle": {
      "unit": "deg",
      "says": "one step"
    },
    "step_rate": {
      "unit": "Hz",
      "says": "the fastest it starts unloaded"
    },
    "speed_60": {
      "unit": "s",
      "says": "a servo's time to turn 60°"
    },
    "range": {
      "unit": "deg",
      "says": "a servo's travel"
    },
    "kv": {
      "unit": "rpm/V",
      "says": "a brushless motor's speed per volt"
    },
    "rotor_inertia": {
      "unit": "g cm2",
      "says": "the rotor's inertia"
    },
    "temperature_rise": {
      "unit": "degC",
      "says": "the case above the room, at rated current"
    },
    "radial_load": {
      "unit": "N",
      "says": "the most sideways load on the shaft"
    },
    "bore": {
      "unit": "mm",
      "says": "a bearing's bore: the shaft fits here"
    },
    "outer_diameter": {
      "unit": "mm",
      "says": "a bearing's outside diameter: the housing fits here"
    },
    "width": {
      "unit": "mm",
      "says": "a bearing's width along its axis; a thrust bearing's height; a profile's section across (x); a slot nut across its slot"
    },
    "chamfer": {
      "unit": "mm",
      "says": "the corner radius of a bearing's rings, the most a shaft or housing fillet may be"
    },
    "static_rating": {
      "unit": "N",
      "says": "a bearing's basic static load rating (radial, or axial for a thrust bearing)"
    },
    "dynamic_rating": {
      "unit": "N",
      "says": "a bearing's basic dynamic load rating (radial, or axial for a thrust bearing)"
    },
    "radial_play": {
      "says": "a radial bearing's internal clearance class: CN is normal"
    },
    "flange_diameter": {
      "unit": "mm",
      "says": "a flanged bearing's flange, or a lead-screw nut's"
    },
    "flange_width": {
      "unit": "mm",
      "says": "how thick a flanged bearing's or nut's flange is"
    },
    "shaft_washer_diameter": {
      "unit": "mm",
      "says": "the outside of a thrust bearing's shaft washer"
    },
    "housing_washer_bore": {
      "unit": "mm",
      "says": "the bore of a thrust bearing's housing washer: the shaft must clear it"
    },
    "actuation_force": {
      "unit": "N",
      "says": "the force to operate a switch"
    },
    "rating_mark": {
      "says": "the rating marked on a switch's case"
    },
    "resolution": {
      "unit": "bit",
      "says": "an encoder's resolution over a turn"
    },
    "air_gap_min": {
      "unit": "mm",
      "says": "the least gap between an encoder's magnet and chip"
    },
    "air_gap_max": {
      "unit": "mm",
      "says": "the most gap between an encoder's magnet and chip"
    },
    "magnet_field_min": {
      "unit": "mT",
      "says": "the least field across an encoder's chip"
    },
    "magnet_field_max": {
      "unit": "mT",
      "says": "the most field across an encoder's chip"
    },
    "magnet_diameter": {
      "unit": "mm",
      "says": "an encoder's disc magnet"
    },
    "magnet_thickness": {
      "unit": "mm",
      "says": "an encoder's disc magnet, along its axis"
    },
    "magnet_polarity": {
      "says": "how the magnet is magnetised: diametric is across the round face"
    },
    "supply_voltage_min": {
      "unit": "V",
      "says": "the least supply a board works from"
    },
    "supply_voltage_max": {
      "unit": "V",
      "says": "the most supply a board works from"
    },
    "pin_pitch": {
      "unit": "mm",
      "says": "pin spacing along a header row"
    },
    "row_spacing": {
      "unit": "mm",
      "says": "between a board's two header rows"
    },
    "pin_count": {
      "unit": "",
      "says": "pins in all"
    },
    "pinout": {
      "says": "what each pin is, in order"
    },
    "motor_voltage_min": {
      "unit": "V",
      "says": "a driver's least motor supply"
    },
    "motor_voltage_max": {
      "unit": "V",
      "says": "a driver's most motor supply"
    },
    "logic_voltage_min": {
      "unit": "V",
      "says": "a driver's least logic level or supply"
    },
    "logic_voltage_max": {
      "unit": "V",
      "says": "a driver's most logic level or supply"
    },
    "current_bare": {
      "unit": "A",
      "says": "a driver's continuous current per coil with no heat sink or moving air"
    },
    "current_cooled": {
      "unit": "A",
      "says": "a driver's most current per coil with cooling"
    },
    "current_peak": {
      "unit": "A",
      "says": "a driver's peak current per coil"
    },
    "sense_resistor": {
      "unit": "ohm",
      "says": "the resistor a driver measures coil current through"
    },
    "vref_formula": {
      "says": "how the voltage on a driver's trimmer sets its current"
    },
    "vref_gain": {
      "unit": "A/V",
      "says": "the current limit per volt of Vref: A = Vref * gain, in the driver's current_measure (RMS for a TMC2209, the peak limit otherwise)"
    },
    "vref_max": {
      "unit": "V",
      "says": "the most voltage a driver's reference pin takes"
    },
    "current_measure": {
      "choice": [
        "peak",
        "rms"
      ],
      "says": "whether a driver's trimmer and its current limits are the peak current per coil or its RMS"
    },
    "microsteps": {
      "says": "the step divisions a driver offers"
    },
    "max_microsteps": {
      "unit": "",
      "says": "a driver's finest division of a full step"
    },
    "thermal_shutdown": {
      "unit": "degC",
      "says": "the temperature a driver's chip stops at"
    },
    "uart_note": {
      "says": "how a driver's UART is wired"
    },
    "output_voltage": {
      "unit": "V",
      "says": "a supply's output"
    },
    "output_current": {
      "unit": "A",
      "says": "a supply's rated output current"
    },
    "output_power": {
      "unit": "W",
      "says": "a supply's rated output power"
    },
    "diameter": {
      "unit": "mm",
      "says": "a lead screw's or smooth rod's outside diameter"
    },
    "lead": {
      "unit": "mm",
      "says": "a lead screw's travel in one turn (or the screw a nut fits)"
    },
    "pitch": {
      "unit": "mm",
      "says": "thread pitch, or a belt's or pulley's tooth pitch"
    },
    "starts": {
      "unit": "",
      "says": "a lead screw's independent threads"
    },
    "thread": {
      "says": "a thread as it is written: M3, 6-32 UNC, Tr8x8(P2)"
    },
    "pitch_diameter": {
      "unit": "mm",
      "says": "a thread's or a pulley's pitch diameter"
    },
    "root_diameter": {
      "unit": "mm",
      "says": "a thread's root diameter"
    },
    "helix_angle": {
      "unit": "deg",
      "says": "a lead screw's lead angle at the pitch diameter"
    },
    "friction_coefficient": {
      "unit": "",
      "says": "the thread friction assumed for a lead screw's efficiency"
    },
    "efficiency_note": {
      "says": "how a lead screw's efficiency and back-driving are worked out, and how far to trust them"
    },
    "length": {
      "unit": "mm",
      "says": "a nut, linear bearing or coupler end to end; a slot nut along its slot"
    },
    "flange_offset": {
      "unit": "mm",
      "says": "from a nut's short end to its flange"
    },
    "hole_circle": {
      "unit": "mm",
      "says": "the circle a part's mounting holes sit on"
    },
    "hole_count": {
      "unit": "",
      "says": "mounting holes"
    },
    "material": {
      "says": "what the part is made of; for a profile, the name of the material rule set it is analysed with: al6063-t5"
    },
    "tolerance": {
      "says": "a rod's diameter tolerance, as the source gives it"
    },
    "hardness": {
      "says": "a rod's surface hardness, as the source gives it"
    },
    "straightness": {
      "says": "a rod's straightness, as the source gives it"
    },
    "bore_a": {
      "unit": "mm",
      "says": "a coupler's first bore"
    },
    "bore_b": {
      "unit": "mm",
      "says": "a coupler's second bore"
    },
    "style": {
      "says": "what sort of coupler, and how it grips"
    },
    "pitch_line_offset": {
      "unit": "mm",
      "says": "a belt's pitch line beyond the pulley's teeth, each side"
    },
    "stiffness": {
      "unit": "N/strain",
      "says": "the tension that stretches a belt by unit strain, for its width: stretch = tension * length / stiffness"
    },
    "stiffness_per_width": {
      "unit": "N/strain/mm",
      "says": "a belt's stiffness per mm of its width"
    },
    "rated_tension": {
      "unit": "N",
      "says": "a belt's rated working tension"
    },
    "breaking_strength": {
      "unit": "N",
      "says": "a belt's minimum breaking strength"
    },
    "min_static_tension": {
      "unit": "N",
      "says": "a belt's least static tension per span"
    },
    "min_inside_idler_grooves": {
      "unit": "teeth",
      "says": "the smallest toothed idler inside a belt"
    },
    "min_backside_idler_diameter": {
      "unit": "mm",
      "says": "the smallest idler on a belt's back"
    },
    "min_flat_idler_diameter": {
      "unit": "mm",
      "says": "the smallest smooth idler running on a belt's teeth"
    },
    "teeth": {
      "unit": "teeth",
      "says": "a pulley's or idler's tooth count"
    },
    "tooth_diameter": {
      "unit": "mm",
      "says": "a pulley's diameter across the teeth"
    },
    "belt_width": {
      "unit": "mm",
      "says": "the belt a pulley or idler takes"
    },
    "toothed": {
      "choice": [
        "yes",
        "no"
      ],
      "says": "whether an idler has teeth"
    },
    "thread_form": {
      "choice": [
        "metric",
        "unified",
        "plastic"
      ],
      "says": "a fixing thread's family: ISO metric, unified inch, or a thread-forming screw for plastic"
    },
    "major_diameter": {
      "unit": "mm",
      "says": "a screw thread's major (nominal) diameter"
    },
    "pitch_fine": {
      "unit": "mm",
      "says": "the pitch of the thread's common fine partner, where one is common"
    },
    "tap_drill": {
      "unit": "mm",
      "says": "the drill for tapping the coarse thread in metal"
    },
    "clearance_close": {
      "unit": "mm",
      "says": "a clearance hole for the screw, close fit"
    },
    "clearance": {
      "unit": "mm",
      "says": "a clearance hole for the screw, normal (medium) fit: the one to use unless there is a reason"
    },
    "clearance_loose": {
      "unit": "mm",
      "says": "a clearance hole for the screw, loose fit"
    },
    "head": {
      "unit": "mm",
      "says": "a socket head cap screw's head diameter, at most"
    },
    "head_height": {
      "unit": "mm",
      "says": "a socket head cap screw's head height, at most"
    },
    "head_key": {
      "unit": "mm",
      "says": "the hex key a socket head cap screw takes"
    },
    "head_face": {
      "unit": "mm",
      "says": "the flat face under a socket head cap screw's head that bears on the part, at least (dw): the load spreads over a ring this wide"
    },
    "button_head": {
      "unit": "mm",
      "says": "a button head socket screw's head diameter, at most"
    },
    "button_head_height": {
      "unit": "mm",
      "says": "a button head socket screw's head height, at most"
    },
    "button_key": {
      "unit": "mm",
      "says": "the hex key a button head socket screw takes"
    },
    "button_head_face": {
      "unit": "mm",
      "says": "the flat face under a button head socket screw's head that bears on the part, at least (dw)"
    },
    "countersunk_head": {
      "unit": "mm",
      "says": "a countersunk socket screw's head diameter where the cone meets a sharp edge: a seat this wide at the surface takes the head flush"
    },
    "countersunk_head_height": {
      "unit": "mm",
      "says": "a countersunk socket screw's head height, at most"
    },
    "countersunk_angle": {
      "unit": "deg",
      "says": "the cone of a countersunk head, across the whole of it"
    },
    "countersunk_key": {
      "unit": "mm",
      "says": "the hex key a countersunk socket screw takes"
    },
    "hex_head_flats": {
      "unit": "mm",
      "says": "a hexagon head screw's width across flats: its spanner"
    },
    "hex_head_height": {
      "unit": "mm",
      "says": "a hexagon head screw's head height"
    },
    "hex_head_face": {
      "unit": "mm",
      "says": "the flat face under a hexagon head screw's head that bears on the part, at least (dw): narrower than its flats, as the corners are chamfered off"
    },
    "pan_head": {
      "unit": "mm",
      "says": "a pan head screw's head diameter, at most"
    },
    "pan_head_height": {
      "unit": "mm",
      "says": "a pan head screw's head height, at most"
    },
    "pan_head_drive": {
      "says": "the driver a pan head screw takes: T10, PZ1"
    },
    "pan_head_face": {
      "unit": "mm",
      "says": "the flat face under a pan head screw's head that bears on the part, at least (dw)"
    },
    "nut_flats": {
      "unit": "mm",
      "says": "a hexagon nut's width across flats"
    },
    "nut_height": {
      "unit": "mm",
      "says": "a hexagon nut's height, at most"
    },
    "square_nut_flats": {
      "unit": "mm",
      "says": "a thin square nut's width across flats"
    },
    "square_nut_height": {
      "unit": "mm",
      "says": "a thin square nut's height, at most"
    },
    "lock_nut_flats": {
      "unit": "mm",
      "says": "a nylon-insert lock nut's width across flats"
    },
    "lock_nut_height": {
      "unit": "mm",
      "says": "a nylon-insert lock nut's height, at most"
    },
    "washer_bore": {
      "unit": "mm",
      "says": "a plain washer's hole"
    },
    "washer_diameter": {
      "unit": "mm",
      "says": "a plain washer's outside diameter"
    },
    "washer_thickness": {
      "unit": "mm",
      "says": "a plain washer's thickness"
    },
    "set_screw_key": {
      "unit": "mm",
      "says": "the hex key a socket set screw takes"
    },
    "set_screw_point": {
      "unit": "mm",
      "says": "the diameter of a flat point set screw's end, at most"
    },
    "lengths": {
      "unit": "mm",
      "list": true,
      "says": "the lengths the socket head cap screw is sold in, shortest first (a countersunk screw's length includes its head); for a profile, the stock bars it is sold as"
    },
    "property_class": {
      "unit": "",
      "says": "the steel property class its strength figure is for: 8.8"
    },
    "proof_stress": {
      "unit": "MPa",
      "says": "the stress a steel screw of that class holds with no permanent set"
    },
    "stainless_class": {
      "says": "the stainless grade and class its second strength figure is for: A2-70"
    },
    "stainless_proof_stress": {
      "unit": "MPa",
      "says": "the 0.2 % proof stress of a stainless screw of that grade"
    },
    "insert_diameter": {
      "unit": "mm",
      "says": "a heat-set insert's outside diameter, over its knurls"
    },
    "insert_length": {
      "unit": "mm",
      "says": "a heat-set insert's length"
    },
    "insert_hole": {
      "unit": "mm",
      "says": "the printed hole a heat-set insert melts into, as drawn: no hole compensation"
    },
    "insert_depth": {
      "unit": "mm",
      "says": "the least depth of a blind hole for a heat-set insert"
    },
    "insert_taper": {
      "unit": "deg",
      "says": "the taper of a heat-set insert's hole, across the whole of it, where its maker asks for one"
    },
    "insert_wall": {
      "unit": "mm",
      "says": "the least plastic round a heat-set insert's hole"
    },
    "pilot": {
      "unit": "mm",
      "says": "a starting hole for the screw to form its own thread in printed plastic, as drawn, before a printer's measured figure (x1c.pilot_m3) replaces it"
    },
    "pilot_depth": {
      "unit": "mm",
      "says": "the least depth of thread a screw needs in plastic"
    },
    "pilot_boss": {
      "unit": "mm",
      "says": "the least outside diameter of a boss round a pilot hole"
    },
    "family": {
      "choice": [
        "t-slot",
        "v-slot",
        "tube",
        "round-tube",
        "angle",
        "channel",
        "bar",
        "round-bar",
        "custom",
        "printed"
      ],
      "says": "what sort of section a profile is: slotted for nuts (t-slot), slotted with faces wheels run on (v-slot), a plain bought section, an outline of your own (custom), or one printed in plastic"
    },
    "series": {
      "unit": "mm",
      "says": "a slotted profile's base size: the side of one cell, which is the pitch of its slots and bores"
    },
    "cells_across": {
      "unit": "",
      "says": "how many cells side by side across the section (x): 2 for a 40 x 20 lying flat. In a model, cells is [across, up]"
    },
    "cells_up": {
      "unit": "",
      "says": "how many cells one above another up the section (y)"
    },
    "height": {
      "unit": "mm",
      "says": "a profile's section upward (y); a slot nut from its seat under the lips to its back"
    },
    "corner_radius": {
      "unit": "mm",
      "says": "the radius of a profile's outside corners"
    },
    "wall": {
      "unit": "mm",
      "says": "the wall thickness of a tube, an angle or a channel"
    },
    "slot": {
      "says": "the slot family in every face of a profile, by its rule set's name (slot-6-misumi), or closed for none; for a slot nut, the slot family it is made for"
    },
    "slot_top": {
      "says": "the top face (+y) where it differs: a slot family, closed, or one of either per slot along +x, with commas (slot-6, closed)"
    },
    "slot_bottom": {
      "says": "the bottom face (-y) where it differs, written as slot_top is, along +x"
    },
    "slot_front": {
      "says": "the front face (-x) where it differs, written as slot_top is, along +y"
    },
    "slot_back": {
      "says": "the back face (+x) where it differs, written as slot_top is, along +y"
    },
    "cells_absent": {
      "says": "cells of the grid that are not there, as across,up pairs counted from 1 at the lower left with semicolons between: a C-beam is 4 cells by 2 with \"2,2; 3,2\" absent. The faces left open by them carry slots as outside faces do"
    },
    "chamber_width": {
      "unit": "mm",
      "says": "the width of the closed hollow between two cells of a profile, where it is wider than the slot's cavity; 0 for a solid web between cells"
    },
    "chamber_length": {
      "unit": "mm",
      "says": "how far the hollow between two cells keeps its full width, along the line joining the cells' middles; left out where it starts closing in at once"
    },
    "chamber_depth": {
      "unit": "mm",
      "says": "how far the hollow between two cells reaches to each side of the line between them; left out where it is the slot's cavity depth (two cavities back to back)"
    },
    "bore_diameter": {
      "unit": "mm",
      "says": "the bore through the centre of each cell of a profile, as extruded"
    },
    "bore_thread": {
      "says": "the thread a profile's centre bore is tapped to, as its thread set writes it: M5"
    },
    "bore_at": {
      "says": "where a profile's bores are: cells for the centre of every cell (the default), none, or their centres from the middle of the section as x,y pairs with semicolons between (-10,0; 10,0)"
    },
    "end_thread": {
      "says": "a printed profile's end fixing: the thread a heat-set insert or a captive nut in each end takes, in place of a tapped bore, as its thread set writes it: M4"
    },
    "end_at": {
      "says": "where a printed profile's end fixing sits, from the middle of the section, as x,y: 0,-3.9"
    },
    "corner_bore_diameter": {
      "unit": "mm",
      "says": "a hole in each corner of a profile, as extruded"
    },
    "corner_bore_thread": {
      "says": "the thread a profile's corner holes are tapped to, as its thread set writes it"
    },
    "corner_bore_inset": {
      "unit": "mm",
      "says": "a corner hole's centre from each of the two faces it sits between"
    },
    "corner_hollow_width": {
      "unit": "mm",
      "says": "the side of the closed square hollow in each corner of a profile, where it has them (a lighter section)"
    },
    "corner_hollow_wall": {
      "unit": "mm",
      "says": "the wall between a corner hollow and each of the two faces it sits behind"
    },
    "area": {
      "unit": "mm²",
      "says": "a profile's cross-sectional area of metal"
    },
    "inertia_x": {
      "unit": "mm⁴",
      "says": "a profile's second moment of area about its x axis (across), for bending up and down"
    },
    "inertia_y": {
      "unit": "mm⁴",
      "says": "a profile's second moment of area about its y axis (upward), for bending side to side"
    },
    "section_modulus_x": {
      "unit": "mm³",
      "says": "a profile's section modulus about its x axis: inertia_x over the distance to the furthest fibre"
    },
    "section_modulus_y": {
      "unit": "mm³",
      "says": "a profile's section modulus about its y axis"
    },
    "torsion_constant": {
      "unit": "mm⁴",
      "says": "a profile's torsion constant (St Venant's, written It or J on a sheet): torque = shear modulus x torsion_constant x twist per length. Far below the polar moment for a slotted section"
    },
    "mass_per_metre": {
      "unit": "kg/m",
      "says": "a profile's mass for a metre of length"
    },
    "alloy": {
      "says": "a profile's alloy and temper, as its sheet writes them: EN AW-6063 T66"
    },
    "cut_tolerance": {
      "unit": "mm",
      "says": "how far a cut length may be over or under what was ordered, each way"
    },
    "cut_length_min": {
      "unit": "mm",
      "says": "the shortest length a maker cuts a profile to"
    },
    "cut_length_max": {
      "unit": "mm",
      "says": "the longest length a maker cuts a profile to"
    },
    "straightness_per_metre": {
      "unit": "mm/m",
      "says": "how far a profile may bow from straight, for each metre of length"
    },
    "twist_per_metre": {
      "unit": "deg/m",
      "says": "how far a profile may twist about its axis, for each metre of length"
    },
    "opening": {
      "unit": "mm",
      "says": "a slot's width at its narrowest, between the lips: what a screw or a tongue passes"
    },
    "lip_thickness": {
      "unit": "mm",
      "says": "a slot's lip, from the profile's face to the lip's underside at the opening: what a nut clamps against"
    },
    "lip_angle": {
      "unit": "deg",
      "says": "how the underside of a slot's lip slopes away from the face, going from the opening outward: 0 where it is parallel to the face"
    },
    "cavity_width": {
      "unit": "mm",
      "says": "a slot's widest width, under the lips: what a nut must be narrower than"
    },
    "cavity_depth": {
      "unit": "mm",
      "says": "from the profile's face to the floor of its slot"
    },
    "floor_width": {
      "unit": "mm",
      "says": "the width of the flat floor of a slot, where its walls close in below the lips; left out for straight walls"
    },
    "flank_angle": {
      "unit": "deg",
      "says": "the angle of the flanks that close a slot in toward its floor, from the face's plane: 45 for the usual slot, 90 for straight walls"
    },
    "track_width": {
      "unit": "mm",
      "says": "the width across a V-slot's chamfered mouth at the face: the track a V-wheel runs on"
    },
    "track_angle": {
      "unit": "deg",
      "says": "the angle between the two faces of a V-slot's mouth: 90 for a wheel with a 90 degree V"
    },
    "groove_width": {
      "unit": "mm",
      "says": "the width of a groove down the middle of a slot's floor, narrower than the floor (room for a screw's end under a nut); left out where the floor is plain"
    },
    "groove_depth": {
      "unit": "mm",
      "says": "how far that groove goes below the slot's floor"
    },
    "nut_family": {
      "says": "the slot family whose nuts a slot takes, by its rule set's name: its own, or the one it is made to match"
    },
    "nut_kind": {
      "choice": [
        "slide-in",
        "drop-in",
        "roll-in",
        "hammer",
        "t-bolt",
        "square",
        "hex"
      ],
      "says": "what sort of slot nut: slid in from an end, dropped in and turned, rolled in on a spring, a hammer head, a bolt with a T head, or a plain square or hexagon nut"
    },
    "nut_entry": {
      "choice": [
        "anywhere",
        "end"
      ],
      "says": "whether a slot nut goes in anywhere along the slot, or only from an open end"
    },
    "tongue_width": {
      "unit": "mm",
      "says": "the width of the step on a slot nut's back that stands in the slot's opening and keeps the nut square to it; left out where it has none"
    },
    "tongue_height": {
      "unit": "mm",
      "says": "how far that step stands above the nut's back, up into the opening"
    },
    "hold": {
      "unit": "N",
      "says": "the pull a slot nut takes straight out of its slot with its screw tight, as its maker rates it, or an estimate until it is tested"
    },
    "hold_along": {
      "unit": "N",
      "says": "the pull along its slot at which a slot nut slips, its screw tightened: no maker publishes it, so it is only ever measured (the joint rig's luggage scale)"
    },
    "tightening_torque": {
      "unit": "N m",
      "says": "the torque a maker gives for tightening a screw into a slot nut"
    },
    "bolt_length": {
      "unit": "mm",
      "says": "a T-bolt's shank under its head, as it is sold: 20 for an M6x20"
    },
    "fitting_kind": {
      "choice": [
        "corner-bracket",
        "joining-plate",
        "inner-connector",
        "anchor-connector",
        "hinge",
        "end-cap",
        "levelling-foot"
      ],
      "says": "what sort of bought fitting for a frame: a corner bracket over a join, a flat joining plate, an inner connector hidden in the slots, an anchor connector in a hole drilled near a beam's end, a hinge, an end cap, or a levelling foot"
    },
    "screw_form": {
      "choice": [
        "cap",
        "button",
        "countersunk",
        "hex",
        "set",
        "pan"
      ],
      "says": "the head of the screws a fitting is fixed with, as the kit draws them: cap, button, countersunk, hex, set (a grub screw) or pan"
    },
    "screw_length": {
      "unit": "mm",
      "says": "the length of the screws a fitting is fixed with, as they are sold"
    },
    "screw_count": {
      "unit": "",
      "says": "how many screws one fitting is fixed with, each with its slot nut where the fitting names one"
    },
    "holes_a": {
      "unit": "mm",
      "list": true,
      "points": 2,
      "says": "where a fitting's screws pass into beam a (the beam whose end is joined), x then y for each: x from the outside of the fitting's corner along a (an anchor's or an inner connector's from a's end), y across the face from its middle"
    },
    "holes_b": {
      "unit": "mm",
      "list": true,
      "points": 2,
      "says": "where a fitting's screws pass into beam b (the beam a's end meets), x then y for each: x from the outside of the fitting's corner along b (a plate's along its bar, from its middle), y across the face from its middle"
    },
    "leg": {
      "unit": "mm",
      "says": "a bracket's or a connector's leg along b, from the outside of its corner to its end"
    },
    "leg_a": {
      "unit": "mm",
      "says": "a bracket's or a connector's leg along a, where it differs from the leg along b"
    },
    "thickness": {
      "unit": "mm",
      "says": "a bracket's leg or a plate where the screws pass through it: the grip they clamp"
    },
    "plate_shape": {
      "choice": [
        "L",
        "T",
        "cross",
        "straight"
      ],
      "says": "a joining plate's shape: an L for a corner, a T where a meets b along its length, a cross for four beams, straight for two in line"
    },
    "pocket_diameter": {
      "unit": "mm",
      "says": "the hole an anchor connector needs drilled across beam a near its end"
    },
    "pocket_distance": {
      "unit": "mm",
      "says": "that hole's centre from a's end"
    },
    "pin_diameter": {
      "unit": "mm",
      "says": "a hinge's pin"
    },
    "knuckle_diameter": {
      "unit": "mm",
      "says": "a hinge's knuckle round its pin"
    },
    "thread_length": {
      "unit": "mm",
      "says": "a levelling foot's threaded stem, as it is sold"
    },
    "stand_height": {
      "unit": "mm",
      "says": "a levelling foot from the floor to the top of the nut it stands on, screwed fully home: the least it holds a beam's end up"
    },
    "allowable_load": {
      "unit": "N",
      "says": "the load a maker allows on a fitting, as its sheet gives it"
    },
    "bending_stiffness": {
      "unit": "N mm/rad",
      "says": "how stiffly a fitting holds a beam's end against turning across its axis, its screws tight: no maker publishes it, so an estimate until the joint rig measures it"
    },
    "twist_stiffness": {
      "unit": "N mm/rad",
      "says": "how stiffly a fitting holds a beam's end against twisting about its own axis: an estimate until the joint rig measures it"
    },
    "cost": {
      "says": "the price of one, as its seller lists it on the date checked, in the unit of its currency (EUR, GBP, USD), or per kilogram for a printing plastic (EUR/kg): the rule says whether tax is in it"
    },
    "rail_width": {
      "unit": "mm",
      "says": "a guide rail's width across (WR on a maker's drawing)"
    },
    "rail_height": {
      "unit": "mm",
      "says": "a guide rail's height from the face it is screwed to (HR)"
    },
    "rail_hole_pitch": {
      "unit": "mm",
      "says": "the distance between a guide rail's mounting holes along it (P)"
    },
    "rail_hole_end": {
      "unit": "mm",
      "says": "a guide rail's standard distance from its end to the centre of its last hole (E)"
    },
    "rail_hole_diameter": {
      "unit": "mm",
      "says": "a guide rail's mounting hole, through it under the counterbore (d)"
    },
    "rail_counterbore_diameter": {
      "unit": "mm",
      "says": "the counterbore for a rail screw's head (D)"
    },
    "rail_counterbore_depth": {
      "unit": "mm",
      "says": "how deep a rail's counterbore is from its top (h)"
    },
    "rail_thread": {
      "says": "the thread of the screws that hold a guide rail down: M3"
    },
    "rail_screw_length": {
      "unit": "mm",
      "says": "the length of the screw its maker lists for a rail's holes"
    },
    "rail_mass": {
      "unit": "kg/m",
      "says": "a guide rail's mass per metre"
    },
    "rail_length_max": {
      "unit": "mm",
      "says": "the longest rail its maker sells in one piece"
    },
    "rail_parallelism": {
      "unit": "mm",
      "list": true,
      "points": 2,
      "says": "how far a carriage's running faces may stray from parallel to the rail's base: for each step, the rail's length up to which it holds, then the tolerance"
    },
    "carriage_length": {
      "unit": "mm",
      "says": "a guide carriage's length along its rail, end seals included (L)"
    },
    "carriage_length_max": {
      "unit": "mm",
      "says": "a guide carriage's greatest length along its rail with its seal lips and screws (L max): its travel is counted from it"
    },
    "carriage_body_length": {
      "unit": "mm",
      "says": "a guide carriage's steel body along its rail, without its end caps (L1)"
    },
    "carriage_width": {
      "unit": "mm",
      "says": "a guide carriage's width across its rail (W)"
    },
    "carriage_height": {
      "unit": "mm",
      "says": "the height of a guide carriage's top face over the face its rail is screwed to (H)"
    },
    "carriage_clearance": {
      "unit": "mm",
      "says": "the gap under a guide carriage, over the face its rail is screwed to (H1)"
    },
    "carriage_hole_x": {
      "unit": "mm",
      "says": "the distance between a guide carriage's tapped holes along its rail (C)"
    },
    "carriage_hole_y": {
      "unit": "mm",
      "says": "the distance between a guide carriage's tapped holes across its rail (B)"
    },
    "carriage_thread": {
      "says": "the thread of a guide carriage's tapped holes: M3"
    },
    "carriage_thread_depth": {
      "unit": "mm",
      "says": "how deep a guide carriage's tapped holes go"
    },
    "carriage_mass": {
      "unit": "kg",
      "says": "a guide carriage's mass"
    },
    "carriage_play": {
      "unit": "mm",
      "says": "the most a guide carriage moves across its rail with no load, at the preload class it is sold in"
    },
    "carriage_stiffness": {
      "unit": "N/mm",
      "says": "a guide carriage's radial stiffness on its rail, at the preload class it is sold in"
    },
    "moment_roll": {
      "unit": "N m",
      "says": "a guide carriage's static moment rating about its rail's axis (MR)"
    },
    "moment_pitch": {
      "unit": "N m",
      "says": "a guide carriage's static moment rating about the axis across its rail, tipping it end over end (MP)"
    },
    "moment_yaw": {
      "unit": "N m",
      "says": "a guide carriage's static moment rating about the axis out of its rail's face, turning it across the rail (MY)"
    },
    "wheel_diameter": {
      "unit": "mm",
      "says": "a V-wheel's outside diameter, at the flat of its rim"
    },
    "wheel_width": {
      "unit": "mm",
      "says": "a V-wheel's width along its axle"
    },
    "wheel_flat": {
      "unit": "mm",
      "says": "the width of the flat at the tip of a V-wheel's rim, between its two flanks"
    },
    "wheel_angle": {
      "unit": "deg",
      "says": "the angle between a V-wheel's two flanks: 90 for a wheel that runs in a 90 degree V track"
    },
    "wheel_bearing": {
      "says": "the bearing set a V-wheel runs on: bearing-625"
    },
    "wheel_bearings": {
      "unit": "",
      "says": "how many of its bearing a V-wheel takes, side by side"
    },
    "wheel_seat_depth": {
      "unit": "mm",
      "says": "how deep each bearing's seat is from a V-wheel's face"
    },
    "wheel_lip": {
      "unit": "mm",
      "says": "the width of the lip inside a V-wheel between its two bearings"
    },
    "wheel_material": {
      "says": "what a V-wheel is moulded from: delrin, polycarbonate"
    },
    "wheel_modulus": {
      "unit": "MPa",
      "says": "the tensile modulus of a V-wheel's plastic, for its contact on the track"
    },
    "wheel_poisson": {
      "unit": "",
      "says": "Poisson's ratio of a V-wheel's plastic"
    },
    "wheel_contact_stress": {
      "unit": "MPa",
      "says": "the contact pressure a V-wheel's plastic is held to on its track: past it the rim flattens"
    },
    "wheel_thread": {
      "says": "the thread of the screw a V-wheel turns on: M5"
    },
    "wheel_eccentric": {
      "says": "the eccentric spacer set made for a V-wheel: eccentric-6-openbuilds"
    },
    "wheel_plate_across": {
      "unit": "mm",
      "says": "how far apart its maker's plate puts two V-wheels' axles across a 20 mm beam, the eccentric turned to its middle"
    },
    "wheel_plate_hole": {
      "unit": "mm",
      "says": "the hole in its maker's plate for a fixed V-wheel's screw"
    },
    "spacer_diameter": {
      "unit": "mm",
      "says": "the outside diameter of the plain spacer under a fixed wheel"
    },
    "spacer_bore": {
      "unit": "mm",
      "says": "the bore of the plain spacer under a fixed wheel"
    },
    "spacer_lengths": {
      "unit": "mm",
      "list": true,
      "says": "the lengths the plain spacer is sold in"
    },
    "eccentric_offset": {
      "unit": "mm",
      "says": "how far an eccentric spacer's bore stands off the axis of its rim: turning it moves the wheel twice this from end to end"
    },
    "eccentric_height": {
      "unit": "mm",
      "says": "an eccentric spacer's height between the plate and the wheel (its cam height)"
    },
    "eccentric_rim_diameter": {
      "unit": "mm",
      "says": "the diameter of the round rim under an eccentric spacer that turns in the plate's hole"
    },
    "eccentric_rim_height": {
      "unit": "mm",
      "says": "how far an eccentric spacer's rim reaches into the plate's hole"
    },
    "eccentric_hole": {
      "unit": "mm",
      "says": "the hole its maker's plate has for an eccentric spacer's rim"
    },
    "eccentric_bore": {
      "unit": "mm",
      "says": "the bore through an eccentric spacer, for the wheel's screw"
    },
    "eccentric_hex": {
      "unit": "mm",
      "says": "across the flats of an eccentric spacer's hex, the spanner that turns it"
    }
  },
  "parts": {
    "motor": [
      "type",
      "body_shape",
      "body_length",
      "shaft_diameter",
      "shaft_length",
      "shaft_flats",
      "mount_pattern",
      "mount_hole_spacing",
      "mass"
    ],
    "bearing": [
      "type",
      "bore",
      "outer_diameter",
      "width",
      "chamfer",
      "static_rating",
      "dynamic_rating"
    ],
    "switch": [
      "body_width",
      "body_depth",
      "body_length",
      "mount_hole_spacing",
      "mount_hole_diameter",
      "actuation_force",
      "rated_voltage",
      "rated_current"
    ],
    "encoder": [
      "resolution",
      "air_gap_min",
      "air_gap_max",
      "magnet_diameter",
      "magnet_thickness",
      "supply_voltage_min",
      "supply_voltage_max",
      "body_width",
      "body_depth"
    ],
    "driver": [
      "motor_voltage_min",
      "motor_voltage_max",
      "logic_voltage_min",
      "logic_voltage_max",
      "current_bare",
      "current_cooled",
      "sense_resistor",
      "vref_formula",
      "vref_gain",
      "microsteps",
      "max_microsteps",
      "pin_pitch",
      "row_spacing",
      "pin_count",
      "body_width",
      "body_depth",
      "pinout"
    ],
    "board": [
      "body_width",
      "body_depth",
      "pinout"
    ],
    "supply": [
      "output_voltage",
      "output_current",
      "output_power",
      "body_width",
      "body_depth",
      "body_length"
    ],
    "leadscrew": [
      "thread",
      "diameter",
      "pitch",
      "lead",
      "starts",
      "efficiency_note"
    ],
    "nut": [
      "thread",
      "lead",
      "flange_diameter",
      "body_diameter",
      "length",
      "hole_circle",
      "hole_count"
    ],
    "rod": [
      "diameter"
    ],
    "linear_bearing": [
      "bore",
      "outer_diameter",
      "length",
      "static_rating",
      "dynamic_rating"
    ],
    "coupler": [
      "bore_a",
      "bore_b",
      "length",
      "outer_diameter"
    ],
    "belt": [
      "pitch",
      "pitch_line_offset",
      "width",
      "stiffness"
    ],
    "pulley": [
      "teeth",
      "pitch_diameter",
      "bore",
      "belt_width",
      "outer_diameter",
      "body_width"
    ],
    "idler": [
      "toothed",
      "bore",
      "belt_width",
      "outer_diameter",
      "body_width"
    ],
    "thread": [
      "thread_form",
      "thread",
      "major_diameter",
      "pitch"
    ],
    "profile": [
      "family",
      "width",
      "height"
    ],
    "slot": [
      "opening",
      "lip_thickness",
      "cavity_width",
      "cavity_depth"
    ],
    "slot_nut": [
      "slot",
      "thread",
      "nut_kind",
      "length",
      "width",
      "height",
      "nut_entry"
    ],
    "fitting": [
      "fitting_kind",
      "series",
      "material"
    ],
    "rail": [
      "rail_width",
      "rail_height",
      "rail_hole_pitch",
      "rail_hole_end",
      "rail_thread",
      "carriage_length",
      "carriage_length_max",
      "carriage_width",
      "carriage_height",
      "static_rating",
      "moment_roll",
      "moment_pitch",
      "moment_yaw"
    ],
    "wheel": [
      "wheel_diameter",
      "wheel_width",
      "wheel_flat",
      "wheel_angle",
      "wheel_bearing",
      "wheel_bearings",
      "wheel_thread",
      "wheel_eccentric",
      "wheel_contact_stress",
      "wheel_modulus"
    ],
    "eccentric": [
      "eccentric_offset",
      "eccentric_height",
      "eccentric_rim_diameter",
      "eccentric_hole",
      "eccentric_bore"
    ],
    "joins": []
  },
  "drafts": {
    "profile": {
      "family": "t-slot",
      "series": 20,
      "cells_across": 1,
      "cells_up": 1,
      "width": 20,
      "height": 20,
      "corner_radius": 1,
      "wall": 2,
      "slot": "slot-6",
      "slot_top": "slot-6",
      "slot_bottom": "slot-6",
      "slot_front": "slot-6",
      "slot_back": "slot-6",
      "chamber_width": 12,
      "chamber_length": 2,
      "chamber_depth": 6,
      "bore_diameter": 4.2,
      "bore_thread": "M5",
      "bore_at": "cells",
      "corner_bore_diameter": 0,
      "corner_bore_thread": "M3",
      "corner_bore_inset": 3,
      "corner_hollow_width": 0,
      "corner_hollow_wall": 2,
      "area": 183,
      "inertia_x": 7030,
      "inertia_y": 7030,
      "section_modulus_x": 703,
      "section_modulus_y": 703,
      "torsion_constant": 1100,
      "mass_per_metre": 0.5,
      "alloy": "EN AW-6063 T5",
      "material": "al6063-t5",
      "lengths": [
        1000,
        2000,
        3000
      ],
      "cut_length_min": 50,
      "cut_length_max": 3000,
      "cut_tolerance": 0.5,
      "straightness_per_metre": 1,
      "twist_per_metre": 0.5
    },
    "slot": {
      "opening": 6,
      "lip_thickness": 2,
      "lip_angle": 0,
      "cavity_width": 12,
      "cavity_depth": 6,
      "floor_width": 6,
      "flank_angle": 45,
      "track_width": 9,
      "track_angle": 90,
      "nut_family": "slot-6"
    },
    "slot_nut": {
      "slot": "slot-6",
      "thread": "M5",
      "nut_kind": "slide-in",
      "nut_entry": "end",
      "length": 10,
      "width": 10,
      "height": 4,
      "tongue_width": 5.8,
      "tongue_height": 0.8,
      "hold": 1000,
      "tightening_torque": 6,
      "material": "steel"
    }
  },
  "checks": {
    "thread": [
      {
        "ascending": [
          "tap_drill",
          "major_diameter",
          "clearance_close",
          "clearance",
          "clearance_loose"
        ],
        "says": "a tap drill is under the thread, and the clearance holes over it in order: close, normal, loose"
      },
      {
        "near": "tap_drill",
        "to": "major_diameter - pitch",
        "within": "0.2 * pitch",
        "says": "a tap drill is about the major diameter less the pitch"
      },
      {
        "ascending": [
          "pitch_fine",
          "pitch"
        ],
        "says": "a fine pitch is finer than the coarse one"
      },
      {
        "ascending": [
          "tap_drill",
          "pilot",
          "clearance_close"
        ],
        "says": "a pilot in plastic is wider than a tap drill and tighter than the closest clearance hole"
      },
      {
        "near": "pilot",
        "to": "major_diameter",
        "within": "0.25 * major_diameter",
        "says": "a pilot is close to the thread it is formed by (drawn for printing, it can pass a small thread's own diameter)"
      },
      {
        "ascending": [
          "root_diameter",
          "pilot"
        ],
        "says": "a pilot is wider than the root of the thread formed in it"
      },
      {
        "ascending": [
          "root_diameter",
          "major_diameter"
        ],
        "says": "a thread's root is inside its crest"
      },
      {
        "ascending": [
          "head_key",
          "head"
        ],
        "says": "a key fits inside its head"
      },
      {
        "ascending": [
          "clearance_loose",
          "head"
        ],
        "says": "a cap head is wider than the loosest clearance hole, or it pulls through"
      },
      {
        "ascending": [
          "clearance_loose",
          "head_face",
          "head"
        ],
        "says": "a cap head's bearing face lies between the loosest clearance hole and the head's rim"
      },
      {
        "ascending": [
          "button_key",
          "button_head"
        ],
        "says": "a key fits inside its head"
      },
      {
        "ascending": [
          "clearance_loose",
          "button_head"
        ],
        "says": "a button head is wider than the loosest clearance hole"
      },
      {
        "ascending": [
          "clearance_loose",
          "button_head_face",
          "button_head"
        ],
        "says": "a button head's bearing face lies between the loosest clearance hole and the head's rim"
      },
      {
        "ascending": [
          "countersunk_key",
          "countersunk_head"
        ],
        "says": "a key fits inside its head"
      },
      {
        "ascending": [
          "clearance_loose",
          "countersunk_head"
        ],
        "says": "a countersunk head is wider than the loosest clearance hole"
      },
      {
        "ascending": [
          "clearance_loose",
          "hex_head_flats"
        ],
        "says": "a hexagon head is wider than the loosest clearance hole"
      },
      {
        "ascending": [
          "clearance_loose",
          "hex_head_face",
          "hex_head_flats"
        ],
        "says": "a hexagon head's bearing face lies between the loosest clearance hole and its flats"
      },
      {
        "ascending": [
          "clearance_loose",
          "pan_head"
        ],
        "says": "a pan head is wider than the loosest clearance hole"
      },
      {
        "ascending": [
          "clearance_loose",
          "pan_head_face",
          "pan_head"
        ],
        "says": "a pan head's bearing face lies between the loosest clearance hole and the head's rim"
      },
      {
        "ascending": [
          "major_diameter",
          "nut_flats"
        ],
        "says": "a nut is wider than its thread"
      },
      {
        "ascending": [
          "major_diameter",
          "square_nut_flats"
        ],
        "says": "a nut is wider than its thread"
      },
      {
        "ascending": [
          "nut_height",
          "lock_nut_height"
        ],
        "says": "a lock nut is taller than a plain one, by its nylon ring"
      },
      {
        "ascending": [
          "major_diameter",
          "washer_bore",
          "washer_diameter"
        ],
        "says": "a washer's hole passes the thread, and its rim stands outside it"
      },
      {
        "ascending": [
          "clearance_loose",
          "washer_diameter"
        ],
        "says": "a washer covers the loosest clearance hole"
      },
      {
        "ascending": [
          "set_screw_key",
          "major_diameter"
        ],
        "says": "a set screw's key fits inside its thread"
      },
      {
        "ascending": [
          "major_diameter",
          "insert_hole",
          "insert_diameter"
        ],
        "says": "an insert's hole is wider than its thread and narrower than its knurls, which the plastic flows round"
      },
      {
        "ascending": [
          "insert_length",
          "insert_depth"
        ],
        "says": "a blind hole is deeper than its insert"
      },
      {
        "ascending": [
          "stainless_proof_stress",
          "proof_stress"
        ],
        "says": "the stainless figure is the lower of the two"
      }
    ],
    "profile": [
      {
        "ascending": [
          "bore_diameter",
          "series"
        ],
        "says": "a bore is inside its cell"
      },
      {
        "ascending": [
          "corner_bore_inset",
          "series"
        ],
        "says": "a corner hole is inside its corner"
      },
      {
        "ascending": [
          "corner_hollow_width",
          "series"
        ],
        "says": "a corner hollow is inside its corner"
      },
      {
        "ascending": [
          "cut_length_min",
          "cut_length_max"
        ],
        "says": "the shortest cut is shorter than the longest"
      }
    ],
    "slot": [
      {
        "ascending": [
          "opening",
          "cavity_width"
        ],
        "says": "a slot is wider under its lips than between them, or it holds no nut"
      },
      {
        "ascending": [
          "lip_thickness",
          "cavity_depth"
        ],
        "says": "a slot's floor is below its lips"
      },
      {
        "ascending": [
          "floor_width",
          "cavity_width"
        ],
        "says": "a slot closes in toward its floor (leave floor_width out for straight walls)"
      },
      {
        "ascending": [
          "opening",
          "track_width"
        ],
        "says": "a V-slot's mouth is wider at the face than between the lips"
      }
    ],
    "slot_nut": [
      {
        "ascending": [
          "tongue_width",
          "width"
        ],
        "says": "a slot nut's tongue is narrower than the nut it stands on"
      }
    ],
    "bearing": [
      {
        "ascending": [
          "bore",
          "outer_diameter"
        ],
        "says": "a bearing's bore is inside its outside"
      },
      {
        "ascending": [
          "outer_diameter",
          "flange_diameter"
        ],
        "says": "a flange stands out from the bearing's outside"
      },
      {
        "ascending": [
          "bore",
          "housing_washer_bore",
          "outer_diameter"
        ],
        "says": "a thrust bearing's housing washer clears the shaft and is inside the bearing's outside"
      }
    ],
    "linear_bearing": [
      {
        "ascending": [
          "bore",
          "outer_diameter"
        ],
        "says": "a bearing's bore is inside its outside"
      }
    ],
    "idler": [
      {
        "ascending": [
          "bore",
          "outer_diameter"
        ],
        "says": "an idler's bore is inside its outside"
      }
    ],
    "pulley": [
      {
        "ascending": [
          "bore",
          "outer_diameter"
        ],
        "says": "a pulley's bore is inside its outside"
      }
    ],
    "motor": [
      {
        "when": {
          "mount_pattern": "square"
        },
        "ascending": [
          "mount_hole_spacing",
          "body_width"
        ],
        "says": "a square pattern of holes is inside the motor's face"
      },
      {
        "when": {
          "mount_pattern": "square"
        },
        "ascending": [
          "mount_hole_spacing",
          "body_diameter"
        ],
        "says": "a square pattern of holes is inside the motor's face"
      },
      {
        "when": {
          "mount_pattern": "pair"
        },
        "ascending": [
          "mount_hole_spacing",
          "mount_tab_length"
        ],
        "says": "a pair of holes is inside the tabs they go through"
      },
      {
        "ascending": [
          "shaft_diameter",
          "body_width"
        ],
        "says": "a shaft is narrower than the motor it comes out of"
      },
      {
        "ascending": [
          "shaft_diameter",
          "body_diameter"
        ],
        "says": "a shaft is narrower than the motor it comes out of"
      }
    ],
    "driver": [
      {
        "ascending": [
          "row_spacing",
          "body_width"
        ],
        "says": "a driver's two rows of pins are inside its board"
      }
    ]
  },
  "ranges": {
    "density": {
      "unit": "g/cm³",
      "low": 0.01,
      "high": 23,
      "says": "a density in g/cm³, from a foam's to osmium's (22.6): a figure in kg/m³ is a thousand times out"
    },
    "poisson": {
      "unit": null,
      "low": 0,
      "high": 0.5,
      "says": "a Poisson ratio, a plain number from 0 to 0.5 (rubber's): above a half no solid material has one"
    },
    "modulus": {
      "unit": "MPa",
      "low": 0.1,
      "high": 1200000,
      "says": "a stiffness in MPa, from a soft rubber's to diamond's: a figure in GPa is a thousand times out"
    },
    "layer": {
      "unit": "mm",
      "low": 0.01,
      "high": 1,
      "says": "a printed layer's height in mm, under a millimetre"
    }
  }
};
