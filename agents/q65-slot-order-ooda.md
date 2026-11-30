# Q65 — overload walks DOS slots

## Observe

`1E46:077B` allocates the lowest free slot `0..999`. ALG-011 walks `6D9E−1` down and keeps the first `capacity` matches. Empirata kept the highest array index, which changes when a removed unit shifts the array and a new unit is appended.

## Orient

Classic and modern share `resolveCargoOverload`. One slice, v0.7.37. Human city stop stays. No RNG.

## Decide

Stamp `dosSlot` at creation with the lowest free index. Overload sorts by that slot, high to low.

## Act

Extend `alg-011-overload.test.mjs`. Run goldens; update them only if survivor order changes a campaign.