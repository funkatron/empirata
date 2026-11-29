# Q41 — Per-city tally `51A` (v0.7.16)

## Observe

- Image `145cfaba…`. The word is `ES:51A + player*0xC8 + city*2`. New game `0xF0D2` stores 0 for players 0..3 and cities 0..0x63. The only `mov …, 1` is `0x1EA21`. The only other store of 0 is capture `0x19809`, and that store is the current player (`6CB4`) and one city.
- `0x1E901` returns immediately for the player's own glyph. A foreign city with tally 0 resets own transports on order 3 or `0xD` within Chebyshev 10, then stores 1.
- Army task `0x1F454`: tally 0 skips. Grade 1 (`62F6 == 0`) accepts within 12 and does not increment. Grade 2 accepts within 20 when the tally is strictly under `(0x78 − 6368[p]) / 10`, then increments (`0x1F55C`). The `91B2` store is on that accept path, beside the order `0xF` write.
- Transport objective at `0x1DA38`: tally 0 skips. Grade 1 skips the cap. Grade 2 uses `0x78 − combat/10` for a neutral city and `0xB4 − combat/10` for any other owner, strict `<`. A committed pick adds cargo (`0x1DC2E`).
- The standing scan is the tail of `0x30EB` (entry of the unit loop `0x3303`). Order `0xF` increments when the tally is already nonzero (`0x33FD`). Order `0xB` on a type-3 adds cargo (`0x3478`). The add is not cap-checked.
- `0x1DC3C` skips tally 0 (`0x1DC9A`). Empirata v0.7.15 still treats a charted own city as a sail target.

## Orient

- One slice, classic policy only. Modern AI stays frozen.
- `classicInventoryBlock0x30EB` stays a pure count. The standing add runs once at the start of `runAlgAi002Production`.
- A save with no tally record seeds already-known foreign cities to 1 and does not reset transports. An explicit 0 is kept, so the next foreign sight resets.
- Out of scope: `0x40E4`, the body of `0x1F0DF`, `91B2` as a second order, the empty `0x1F94E` lists, pickers `0x45E4` and `0x46FC`.

## Decide

- Store the word on `Knowledge.classicCityTally`. Gate the army task, the transport objective, and `0x1DC3C` on tally ≠ 0. Grade 2 applies the two caps. Capture clears the capturer. The standing tick and the objective commit perform the adds.

## Act

- `src/engine/ai/classic-tally.ts`, wired from knowledge, capture, the army task, the transport reissue, the city scan, and the classic production pass.
- Behavior tests, then `npm test`. Classic goldens move where own-city sails and post-capture resets change a campaign. Modern goldens must stay put.
- Patch bump 0.7.15 → 0.7.16.
