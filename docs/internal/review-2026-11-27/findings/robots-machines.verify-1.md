# Verify robots-machines (checker 1)

## robots-machines-1: confirmed, high
- send.mjs:146 builds lines ending in 'd'; send():131-135 writes each line once the previous is answered, then closes the port. Identical in leg/send.mjs and both create-rulecad copies (cmp).
- arm.ino:159 obeys 'd' at once (ENABLE HIGH); only 'h' waits (:163); m/p/w answered ok when queued (:170-182), QUEUE-1 ahead.
- STREAMER.md:132 says only "Drivers off"; :38 says the sender "turns the drivers off" after sending; nothing says d is immediate on purpose.
- Re-ran scratch/robots-machines/sim-d.mjs: "d -> ok at 0.000 s"; "16000 steps of 16000; 15895 after ENABLE went high".
- firmware.mjs:276-289 waits for an empty queue before 'd', so CI does not see it.
- Tracked: no open issue or PR (gh search for send.mjs / streamer gave nothing open); #190 in docs/issues-2026-11-22.md is the hardware bench test, not this bug.
