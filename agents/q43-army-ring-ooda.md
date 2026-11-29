# Q43 — 20-slot army ring

## Observe

Charting an enemy army calls `0x1EA94` and stores the square in the 20-word ring at `player * 0x28 + 0xD02`. A duplicate is ignored. The highest empty slot is filled. A full ring shifts toward the high index and the new square goes in slot 0. Unit setup `0x499E` zeros a slot equal to that unit's square. `0x1F5F4` walks from slot 0 and, for the first slot within Chebyshev 12 with a nonzero path, sets order 5. The bytes are in `agents/alg-ai-001-remaining-traces-2026-11-29.md`. The 10-slot fighter table still has no gameplay writer.

## Orient

Classic policy only. One slice: remember the square and send the army. `0x3ADC` (production word cleared from the ring), `0x1D92C`, order 9, and `0x45E4` stay out. The path test uses the existing chart land path. Modern games must not gain the field. Grade-1 goldens move when a campaign sights an enemy army.

## Decide

Store `classicArmyRing` on the game, beside the ship hunt list. Sighting an enemy army inserts the square. Each classic activation forgets the unit's own square. After the city task misses, and before transport boarding, the army takes the first qualifying square as a Move To.

## Act

Tests cover fill order, the shift, the forget, reach 12, a blocked path, and a save round-trip. `npm test` refreshes the grade-1 goldens. Version 0.7.18.
