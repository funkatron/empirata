# Q69 — random movement-scan origin

## Observe

`0xF78C` sets the scan flag and then calls `rand()`. `0xF7A0` divides by `ES:6D9E`. The remainder is the first slot. `0xF9C5` jumps back to `0xF78C`, so the deferred scan draws again. `6D9E` is the unit high-water, and the restore walks from `6D9E−1` down through 0.

## Orient

One engine slice, v0.7.41. High water is one past the highest live DOS slot. Empty slots below that stay in the modulus. The square tick and the defer rule stay as they are.

## Decide

Stamp missing slots, draw once per scan, and activate this owner's units in that wrapped slot order.

## Act

Lock slots 0 and 3 (high water 4, seed 2 starts at slot 3) and two sentry armies whose phase draws twice. Measure seed-17 classic goldens.
