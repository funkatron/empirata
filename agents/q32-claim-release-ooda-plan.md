# Q32 OODA — boarding claim release and chart reset (2026-11-28)

## Observe

- v0.7.6 (`dbabaea`) stores a boarding claim only on the transport (`classicBoardGoal`) and leaves the army on Sentry. Nothing clears that Sentry when the transport dies.
- Image `145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b`. `0x3E7C` returns status 1 unless `24A` is a live own type-3 on order `0xE` and the army is not standing on a class-3 glyph; on success it copies the army square into the transport's `24A`.
- `0x1E901` (the routine previously cited as `0x1E930`) sets own transports on order 3 or `0xD` within Chebyshev 10 to order 0 when a non-own city is first charted. Order `0xB` stays.
- Loaded-transport Move To did not record whether it was `0xB` or `0xD`.

## Orient

- One ALG-AI-001 PR. Modern AI is untouched (it never sets these fields).
- Do not invert the staged model: DOS picker `0x45E4` would walk the army toward the ship. Empirata still sends the transport to the army.
- Class-3 glyph release is skipped because embarked armies are not activated.
- The per-city tally is still absent, so only the first time a city enters the chart triggers the reset.
- Game bytes stay out of git.

## Decide

- `classicBoardClaim` on the army. `0x3E7C` either refreshes the goal or reissues in the same activation.
- `classicSailOrder` on the transport. Charting a new foreign city clears 3 and `0xD` within 10.
- Patch version 0.7.7. Gameplay, so golden values move and a 3-seed campaign is recorded on the PR.

## Act

Branch `cursor/classic-claim-release-8ab4`. Tests in `tests/alg-ai-001-transport-boarding.test.mjs`. Trace note updated. Merge only when asked.
