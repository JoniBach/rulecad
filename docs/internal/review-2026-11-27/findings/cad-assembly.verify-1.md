# verify-1 notes cad-assembly

## cad-assembly-1 fasten stack includes air: CONFIRMED, high
Own ws (setup.mjs copy) bracket at base.tall+20, no fit: exit 0, M3x30 chosen "25 mm under its head", all fasten.* pass; all other checks pass/info (no assembly.loose since fasten holds it). 3 mm: M3x16. With a gap fit declared it is only a warn. fasten.mjs:766 grip = zGrip - zHead, no gap test between members. README:472 says "stack as measured", no contact claim.

## cad-assembly-2 motor.torque excludes part weight: CONFIRMED, high
m3.mjs (own ws): A no loads/no gravity: exit 0, only info "add loads" though 605 g arm needs 0.961 N m vs 0.417. C with 10 g load + gravity: motor.torque pass 14.18x, motor.holds pass 20.1x, and motor.accel fail "stalls ... 0.961 N m" in same run. motors.mjs:116-133 loadAt sums only `loads` entries. README:631 says loads = "what it has to do", gravity defaults to -z, nothing says part masses are left out.

## cad-assembly-3 motor.accel on a slide: CONFIRMED, high
m3 D: vertical lead 8 slide 1.26 kg: "757 °/s² (reflected inertia 31561.1 kg mm², 0.417 N m left after the load)" -> gravity 0 and inertia from radial distance to the slide line. loads.mjs:188-196 uses m*rad^2 about axis, loadAt(...).torque (moment about Z, zero for a force along Z), ignores trainFrom's t.slide (motors.mjs:97); unit °/s². Hand m(lead/2pi)^2 = 2.0 kg mm^2 + rotor. Belt E: 19107. test only asserts alpha>0 (test.mjs:2945).

## cad-assembly-4 flat analysis box support = point: CONFIRMED, high
Own ws, PLA 60x10x4, cell 1, CAD_NO_CACHE=1: box support -> 7.11 mm, 1.41 N/mm, 90.2 MPa; two point supports 0.809 mm (beam theory 0.806); cad optimise vol 1 same box 0.757 mm. Polygon load -> "Cannot read properties of undefined (reading '0')" exit 1. optimise.mjs:485-498 near(s.at, s.r) ignores size/points/part though region() (optimise.mjs:237-238) produces them. Errs soft/conservative in stress, but 10x wrong.

## cad-assembly-5 clip/link FE cache key: CONFIRMED, high
loads.mjs:85 key [tris.length, tris[0], force, modulus, cell], :133 [tris.length, tris.slice(0,4), O, far, force, E, cell]; no nu, no full mesh. Own wsclip (c1.mjs copy): neck 4 -> pass 11.98 MPa 3.3x (19 s); neck 1 same ws -> same 11.98 MPa pass in 1.6 s; neck 1 CAD_NO_CACHE=1 -> fail 41.05 MPa.

## cad-assembly-6 negative-min fit passes any overlap: PARTLY, medium
Reproduced (own ws j4): min -0.05: 0.05/1/8 mm in -> "pass fit: press fit, 5/100/800 mm³" and "pass overlap". assembly.mjs:883 ok = lo < 0 when overlapping. BUT README:369 documents the exemption ("no overlaps (unless a fit allows a press fit with a negative min)") and the kit uses negative min as an allow switch (README:773 "min": -5, min -1000 silent fits). Undocumented part: depth never held to min. Also a fit out of range is only a warn (3 mm gap: warn, exit 0), so the net loss is a warn becoming pass; overlap.fail being off is by design.

## cad-assembly-7 stress at cell centres: CONFIRMED, high
Own ws o4 (CAD_NO_CACHE): beam theory 15.0 MPa, SF 2.60. cell 2: 12.7 MPa 3.08x pass min_safety 3; 2.5: 11.7, 3.32 pass; 1: 17.7 fail; deflection 3.64-3.72 (settled). optimise.mjs:521-531 takes element stress (cell centre); README:1708 only warns about corners rising; fea.settled tests stiffness alone so it passes. Errs unsafe.
JSON saved
