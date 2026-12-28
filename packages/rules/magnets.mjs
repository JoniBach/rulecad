// Made from magnets.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change magnets.json, not this file, and run the script again.
export default {
  "_doc": "Disc and block neodymium (NdFeB) magnets for printed parts: the sizes held, each with its seller's pull straight off thick steel and its grade, the remanence of each grade (to scale a pull to another grade), the size tolerance, the density, and the formula a pull across a gap is taken from. A magnet's pocket takes its fit from the printer's rules (x1c.magnet_press, x1c.magnet_glue, x1c.magnet_crush). Read by @rulecad/fixings' magnetModel. kind as in x1c.json.",
  "name": "magnets",
  "rules": {
    "disc_6x2_pull": {
      "value": 7.26,
      "unit": "N",
      "rule": "A 6 x 2 mm disc magnet of grade N45 pulls this hard, straight off, on a thick plate of mild steel it touches: the seller's adhesive force. Another grade is scaled from it by the square of its remanence; a gap or a thin steel strike takes less",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 6 x 2 mm, item S-06-02-N, N45, nickel-plated: adhesive force approx. 0.74 kg (approx. 7.26 N), 0.43 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-6mm-2mm_S-06-02-N",
      "checked": "2026-11-21"
    },
    "disc_6x2_grade": {
      "value": "N45",
      "rule": "The grade of the 6x2 disc magnet whose pull is held (disc_6x2_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 6 x 2 mm, item S-06-02-N, N45, nickel-plated: adhesive force approx. 0.74 kg (approx. 7.26 N), 0.43 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-6mm-2mm_S-06-02-N",
      "checked": "2026-11-21"
    },
    "disc_6x3_pull": {
      "value": 9.71,
      "unit": "N",
      "rule": "A 6 x 3 mm disc magnet of grade N45 pulls this hard, straight off, on a thick plate of mild steel it touches: the seller's adhesive force. Another grade is scaled from it by the square of its remanence; a gap or a thin steel strike takes less",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 6 x 3 mm, item S-06-03-N, N45, nickel-plated: adhesive force approx. 0.99 kg (approx. 9.71 N), 0.64 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-6mm-3mm_S-06-03-N",
      "checked": "2026-11-21"
    },
    "disc_6x3_grade": {
      "value": "N45",
      "rule": "The grade of the 6x3 disc magnet whose pull is held (disc_6x3_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 6 x 3 mm, item S-06-03-N, N45, nickel-plated: adhesive force approx. 0.99 kg (approx. 9.71 N), 0.64 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-6mm-3mm_S-06-03-N",
      "checked": "2026-11-21"
    },
    "disc_8x3_pull": {
      "value": 14.7,
      "unit": "N",
      "rule": "A 8 x 3 mm disc magnet of grade N45 pulls this hard, straight off, on a thick plate of mild steel it touches: the seller's adhesive force. Another grade is scaled from it by the square of its remanence; a gap or a thin steel strike takes less",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 8 x 3 mm, item S-08-03-N, N45, nickel-plated: adhesive force approx. 1.5 kg (approx. 14.7 N), 1.1 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-8mm-3mm_S-08-03-N",
      "checked": "2026-11-21"
    },
    "disc_8x3_grade": {
      "value": "N45",
      "rule": "The grade of the 8x3 disc magnet whose pull is held (disc_8x3_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 8 x 3 mm, item S-08-03-N, N45, nickel-plated: adhesive force approx. 1.5 kg (approx. 14.7 N), 1.1 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-8mm-3mm_S-08-03-N",
      "checked": "2026-11-21"
    },
    "disc_10x2_pull": {
      "value": 12.7,
      "unit": "N",
      "rule": "A 10 x 2 mm disc magnet of grade N42 pulls this hard, straight off, on a thick plate of mild steel it touches: the seller's adhesive force. Another grade is scaled from it by the square of its remanence; a gap or a thin steel strike takes less",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 10 x 2 mm, item S-10-02-N, N42, nickel-plated: adhesive force approx. 1.3 kg (approx. 12.7 N), 1.2 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-10mm-2mm_S-10-02-N",
      "checked": "2026-11-21"
    },
    "disc_10x2_grade": {
      "value": "N42",
      "rule": "The grade of the 10x2 disc magnet whose pull is held (disc_10x2_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 10 x 2 mm, item S-10-02-N, N42, nickel-plated: adhesive force approx. 1.3 kg (approx. 12.7 N), 1.2 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-10mm-2mm_S-10-02-N",
      "checked": "2026-11-21"
    },
    "disc_10x3_pull": {
      "value": 17.7,
      "unit": "N",
      "rule": "A 10 x 3 mm disc magnet of grade N42 pulls this hard, straight off, on a thick plate of mild steel it touches: the seller's adhesive force. Another grade is scaled from it by the square of its remanence; a gap or a thin steel strike takes less",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 10 x 3 mm, item S-10-03-N, N42, nickel-plated: adhesive force approx. 1.8 kg (approx. 17.7 N), 1.8 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-10mm-3mm_S-10-03-N",
      "checked": "2026-11-21"
    },
    "disc_10x3_grade": {
      "value": "N42",
      "rule": "The grade of the 10x3 disc magnet whose pull is held (disc_10x3_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 10 x 3 mm, item S-10-03-N, N42, nickel-plated: adhesive force approx. 1.8 kg (approx. 17.7 N), 1.8 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-10mm-3mm_S-10-03-N",
      "checked": "2026-11-21"
    },
    "disc_12x3_pull": {
      "value": 23.5,
      "unit": "N",
      "rule": "A 12 x 3 mm disc magnet of grade N45 pulls this hard, straight off, on a thick plate of mild steel it touches: the seller's adhesive force. Another grade is scaled from it by the square of its remanence; a gap or a thin steel strike takes less",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 12 x 3 mm, item S-12-03-N, N45, nickel-plated: adhesive force approx. 2.4 kg (approx. 23.5 N), 2.6 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-12mm-3mm_S-12-03-N",
      "checked": "2026-11-21"
    },
    "disc_12x3_grade": {
      "value": "N45",
      "rule": "The grade of the 12x3 disc magnet whose pull is held (disc_12x3_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), disc magnet 12 x 3 mm, item S-12-03-N, N45, nickel-plated: adhesive force approx. 2.4 kg (approx. 23.5 N), 2.6 g, https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-12mm-3mm_S-12-03-N",
      "checked": "2026-11-21"
    },
    "block_10x5x2_pull": {
      "value": 11.8,
      "unit": "N",
      "rule": "A 10 x 5 x 2 mm block magnet of grade N50, magnetised through its last size, pulls this hard straight off a thick plate of mild steel it touches: the seller's adhesive force",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), block magnet 10 x 5 x 2 mm, item Q-10-05-02-N, N50, nickel-plated, magnetised through its height: adhesive force approx. 1.2 kg (approx. 11.8 N), 0.76 g, https://www.supermagnete.de/eng/block-magnets-neodymium/block-magnet-10mm-5mm-2mm_Q-10-05-02-N",
      "checked": "2026-11-21"
    },
    "block_10x5x2_grade": {
      "value": "N50",
      "rule": "The grade of the 10x5x2 block magnet whose pull is held (block_10x5x2_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), block magnet 10 x 5 x 2 mm, item Q-10-05-02-N, N50, nickel-plated, magnetised through its height: adhesive force approx. 1.2 kg (approx. 11.8 N), 0.76 g, https://www.supermagnete.de/eng/block-magnets-neodymium/block-magnet-10mm-5mm-2mm_Q-10-05-02-N",
      "checked": "2026-11-21"
    },
    "block_20x10x2_pull": {
      "value": 20.6,
      "unit": "N",
      "rule": "A 20 x 10 x 2 mm block magnet of grade N45, magnetised through its last size, pulls this hard straight off a thick plate of mild steel it touches: the seller's adhesive force",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), block magnet 20 x 10 x 2 mm, item Q-20-10-02-N, N45, nickel-plated, magnetised through its height: adhesive force approx. 2.1 kg (approx. 20.6 N), 3 g, https://www.supermagnete.de/eng/block-magnets-neodymium/block-magnet-20mm-10mm-2mm_Q-20-10-02-N",
      "checked": "2026-11-21"
    },
    "block_20x10x2_grade": {
      "value": "N45",
      "rule": "The grade of the 20x10x2 block magnet whose pull is held (block_20x10x2_pull)",
      "kind": "community",
      "source": "supermagnete (Webcraft GmbH), block magnet 20 x 10 x 2 mm, item Q-20-10-02-N, N45, nickel-plated, magnetised through its height: adhesive force approx. 2.1 kg (approx. 20.6 N), 3 g, https://www.supermagnete.de/eng/block-magnets-neodymium/block-magnet-20mm-10mm-2mm_Q-20-10-02-N",
      "checked": "2026-11-21"
    },
    "remanence_N35": {
      "value": [
        1.17,
        1.21
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N35 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "remanence_N38": {
      "value": [
        1.22,
        1.26
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N38 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "remanence_N40": {
      "value": [
        1.26,
        1.29
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N40 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "remanence_N42": {
      "value": [
        1.29,
        1.32
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N42 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "remanence_N45": {
      "value": [
        1.32,
        1.37
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N45 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "remanence_N48": {
      "value": [
        1.37,
        1.42
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N48 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "remanence_N50": {
      "value": [
        1.4,
        1.46
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N50 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "remanence_N52": {
      "value": [
        1.42,
        1.47
      ],
      "unit": "T",
      "rule": "The remanence Br of grade N52 NdFeB, least and most: a magnet's pull is scaled between grades by the square of the middle of this range",
      "kind": "community",
      "source": "supermagnete, physical magnet data (remanence Br of each NdFeB grade, min to max), https://www.supermagnete.de/eng/physical-magnet-data",
      "checked": "2026-11-21"
    },
    "grade": {
      "value": "N35",
      "rule": "The grade a magnet is taken to be where its name gives none: N35, the commonest and weakest sold, so a pull is not overstated",
      "kind": "default",
      "source": "A working figure of @rulecad/fixings: N35 is the lowest grade the sellers list",
      "checked": "2026-11-21"
    },
    "tolerance": {
      "value": 0.1,
      "unit": "mm",
      "rule": "A sintered disc or block magnet is within this of its nominal size, each way: so a press pocket is a close call and crush ribs take up the spread",
      "kind": "community",
      "source": "supermagnete S-08-03-N and ALB Materials D-D8H3-N35 both give a tolerance of ±0.1 mm, https://www.albmaterials.com/disc-magnets/3989-8mm-dia-x-3mm-thick-round-disc-magnets-d-d8h3-n35.html",
      "checked": "2026-11-21"
    },
    "density": {
      "value": 7.5,
      "unit": "g/cm³",
      "rule": "Density of sintered NdFeB, for a magnet's mass",
      "kind": "derived",
      "source": "Worked from sellers' weights: an 8 x 3 mm disc is 150.8 mm³ and weighs 1.131 g (ALB D-D8H3-N35) and 1.1 g (supermagnete S-08-03-N), 7.5 and 7.3 g/cm³",
      "checked": "2026-11-21"
    },
    "field_formula": {
      "value": "B(z) = Br/2 [(D+z)/sqrt(R²+(D+z)²) - z/sqrt(R²+z²)]",
      "rule": "The flux density on the axis of a disc magnet, at z from its face (D its thickness, R its radius); a block's is Br/π [atan(LW / (2z sqrt(4z²+L²+W²))) - atan(LW / (2(D+z) sqrt(4(D+z)²+L²+W²)))]. The pull across a gap is taken as the pull touching times (B(z)/B(0))²: an estimate",
      "kind": "estimate",
      "source": "supermagnete FAQ, How do you calculate the magnetic flux density?, https://www.supermagnete.de/eng/faq/How-do-you-calculate-the-magnetic-flux-density (the formulas); the square from the force on an iron face, F = B² A / 2μ0, https://en.wikipedia.org/wiki/Force_between_magnets (the approach, not the sellers' figures, which are measured)",
      "checked": "2026-11-21"
    }
  }
};
