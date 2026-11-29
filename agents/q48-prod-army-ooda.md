# Q48 OODA — Production word from the army ring (`0x3ADC`)

## Observe

- `0x3490` stores the city count in `ds:0x8AC2`, then walks cities downward. For an owned city it stores `19D8[city]` in `ds:0x8ACC`.
- `0x377D` calls `0x3ADC`. The ring base is `player * 0x28 + 0xD02`, 20 words, walked from slot 0. A zero word is skipped. `1A9E:004C` is pushed as the city location then the slot. A nonzero path writes `E06[city] = 0` and returns 1.
- Empirata treated the slots as up to 20 charted enemies of any type (`classicTrackedThreatLocations`).

## Orient

- Classic production only. The path predicate stays `classicArmyReachableOnChart` (army mask, chart, threat square toward the city).
- An in-progress build still returns early. DOS can overwrite `E06` mid-build. That early return is the existing staging and is not this slice.
- One ALG. Stacked on the fallback-direction branch so the version is 0.7.23.

## Decide

- `classicCityPathInvasionThreat` walks `classicArmyRing` from slot 0. The first reachable slot returns true, and the chooser sets production to army.

## Act

- Tests: a remembered square threatens, a sea wall does not, a charted ship does not, and a leftover sighting does not once the ring slot is cleared.
- `npm test`. Update the classic golden when the hash moves.
