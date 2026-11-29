# Q46 OODA — Empty-transport city search (`0x1D92C`)

## Observe

- `0x1D0F4` calls `0x1D92C` only when cargo is 0. Cities run from the high index down. A city counts when its owner is the current player and `E06` is 0 (army production). Chebyshev must be strictly under the best so far (the best starts at `0x2710`). `1E46:0CBA` must be 0 (no charted sea beside the city). `1E46:08E3` must be 0. `1A9E:006C` must be nonzero and no longer than the best. A hit stores order `0xE` and the city in `24A`, then sets the best to `pathLength - 1`.
- `08E3` returns 1 when any ring slot is within Chebyshev 14 and `1A9E:004C` has length 1 through 15.
- A zero return stores order `0xE` and always rolls `03BF:0C46`. It does not keep an existing heading.
- Empirata sent an empty transport to the nearest own coastal city when an offshore objective existed (`classicEmptyTransportPortStep`).

## Orient

- Classic policy only. `production === 'army'` is `E06 == 0`. Unset production is not 0.
- The 20-slot ring is already on this stack (`classicArmyRing`).
- A ship path does not enter charted land except an own city. Most misses therefore wander. The search is still the DOS scan.
- One ALG. Stack on the sentry-path branch so the version continues past 0.7.20.

## Decide

- `classicEmptyTransportReissue` replaces the coastal-port step for an empty transport that is not already on Move To. A hit is Move To with sail order `0xE`. A miss sets sail order `0xE` and a new `classicWander`, and the existing idle tick steps it.

## Act

- Tests for the inland hit, the skipped cities, the ring block, and a second miss that rolls again.
- `npm test`. Update the classic golden when the hash moves.
