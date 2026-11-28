# Q34 OODA — computer escort `0x1DD44` (2026-11-28)

## Observe

- E4 in `agents/classic-trace-engine-prs-ooda-2026-11-26.md` is the grade-gated warship escort. E1–E3 are on `main` through v0.7.8.
- `0x1DD44` [D] (`agents/alg-ai-001-wait-order-0xc-trace-2026-11-25.md`): caller `0x1D23C`, types 2/4/5/7. One `rand() %` slot count, then one full scan. First own live transport with a nonzero sea path (`1A9E:006C`) gets order `0xC` and `24A` = that transport.
- Flag `62F2` is `62E8[5]` (`agents/alg-ai-003-mode-flags-trace-2026-11-26.md`). Grade 1 is 0: order `0xC` returns status 1 every activation, and `0x1D1A6` calls `0x1DD44`. Grade 2 keeps the escort until `84E[24A]` is 0 and does not call `0x1DD44` from there.
- Empirata already paths an escort order (`classicEscortStep` / `0x4600`). The computer never assigned one. `0x1D6AA` is the other writer of `0xC` and is out of this PR.

## Orient

- One PR, ALG-AI-001, classic policy only. Grade 1 is the default. Modern AI is untouched.
- A standing move, patrol, home, or sentry order is not a reissue. Order 3 (a stored wander heading whose neighbor is still on the map) is not a reissue either.
- DOS passability for `006C` is the chart glyph. Empirata movement also refuses a friendly stack, which would make every transport square unreachable. The attach probe allows the goal square to hold that transport. The escort step still will not sail onto it.
- Golden and the 3-seed campaign move, because idle grade-1 warships draw once and may escort instead of wandering.

## Decide

- `classicWarshipComputerEscort` on grade 1 attaches, or records the miss and lets the existing wander run. On grade 2 it only releases a dead escort.
- Patch 0.7.9. `0x1D6AA` stays unmodelled.

## Act

Branch `cursor/classic-ship-escort-8ab4`. Tests in `tests/alg-ai-001-ship-escort.test.mjs`.
