# City order `0xB` — OODA

## Observe

`0x1DC3C` walks cities from the last toward the first. A known non-neutral city with a charted sea neighbor replaces the heading when its Chebyshev distance is inside the best (`0x2710` at the start) and its sea path is no longer than that best. The best then becomes the path length minus 1. Carrier reissue calls it after the `n=10` probe and the hunt both miss, with no coin. Warship reissue calls it after the hunt misses, and only when `rand() % 2` is nonzero. `0x41C0` drops the order when the ship is under 2 away, or the city is its own and still more than 10 away.

## Orient

Classic policy only. Modern AI is untouched. An enemy city square is not enterable, so the path length is the charted sea neighbor plus the last step. Grade 2 will not enter that coastal square, so the call usually returns nothing after the coin. Do not reuse the station order. A grade-2 carrier still clears every order except Load, including this one, and then reissues. The warship coin has to stay on the game the caller keeps, or the escort draw that follows an even coin uses the wrong seed.

## Decide

One patch. `classicCitySail` marks the heading. Carrier reissue returns `order: 'city' | 'station' | null`. The warship result gains a `city` kind, and `release` / the reissue `skip` carry the game so the coin is not thrown away.

## Act

`classicShipCityOrder` in `src/engine/ai/classic-city-order.ts`. Wire it through carrier reissue and `huntOrAttach`. The activation steps toward the city, or toward the nearest charted sea beside it, and drops the heading when dispatch would. Tests cover the nearer city, the neutral skip, the own-city drop, the warship coin, the beside-city drop, and the save.
