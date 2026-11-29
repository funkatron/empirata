# Carrier station order — OODA

## Observe

`0x1D29E` probes `n=10` around the nearest own fighter city when `180C < 0` and the city is farther than 10. A hit, or a later hunt hit, is order `0xA`. Arrival writes order 9. Grade 2 clears every carrier order except Load while `180C` is negative. `0x1DC3C` is still undecoded. Fighter homing is the only writer that makes `180C` non-negative, and it is not in Empirata.

## Orient

Classic policy only. Grade 1 keeps the order, so a campaign that builds a carrier can change the golden hash. Modern AI is untouched. Do not invent `0x1DC3C` or the fighter's store into `180C`.

## Decide

One patch: the scan, the window, order `0xA`, arrival hold, the grade-2 clear, and the chart stand-in (uncharted or charted sea keeps the order). Leave homing and `0x1DC3C` marked open.

## Act

`classicCarrierReissue` in `src/engine/ai/classic-carrier.ts`, called from the carrier's order-0 reissue. Tests cover the tie, the 10-square skip, the window, the hunt skip when `180C >= 0`, the chart, both grades, and the save.
