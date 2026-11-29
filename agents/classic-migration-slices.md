# Classic migration — slice tracker (2026-11-23)

Authoritative **order** for post–v0.5.2 classic work. Update status as PRs land.

| Slice | Deliverable | Status |
|-------|-------------|--------|
| **A** | Doc reconcile: ALG §2 mapping, TEST_STRATEGY 483 tests, roadmap dates | done (Q15) |
| **B** | Campaign **AI policy + grade** UI (ALG-AI-003 selectors, saves) | done (Q14 → v0.5.3) |
| **C** | ALG-AI-001 depth: escort/load, glyph passability, ship set B | done (Q16 → v0.5.4) |
| **D** | ALG-AI-002 threat / `0x3ADC` reachability refinements | done (Q17 → v0.5.6) |
| **E** | Default opponent = Classic DOS when staged complete | done (Q18 → v0.6.0) |
| **F1** | Spectator Blue+Red intel + classic land conquest | done (v0.6.3 / v0.6.6) |
| **F2** | Classic offshore sealift | done (Q19 → v0.6.4) |
| **F3** | ALG-AI-001 `0x4462` move-to reissue | done (Q20 → v0.6.5) |
| **F4** | Held-out capture eval + P4 doc pointers | done (Q21–Q22) |
| **F5** | Slice F documentation reconcile | done (Q23) |
| **G1** | ALG-AI-002 `0x3ADC` stale+fresh slots | done (v0.6.7, Raiden **[D] high**) |
| **G2** | ALG-AI-002 `0x30EB` / `0x3B45` / `0x393A` | done (v0.6.8, Q26 + #163 Raiden **[D]**) |
| **G3** | ALG-AI-001 mask bytes @ `0x2E410` in engine | done (#163) |
| **H1a** | ALG-AI-001 chart `ES:234` pathfinding | done (v0.6.9, Q27a) |
| **H1b** | Map-rim stuck ships (`none` / wander) | done (v0.6.10, Q27b) |
| **H2** | Islands seed `3898486421` round-376 rim regression | done (v0.6.11, Q28 #168) |
| **H3** | ALG-AI-001 `0x4C52` parity documentation | done (Q28 #169) |
| **H4** | Escort close-range `0x4600` | done (v0.6.12, Q28 #170) |
| **H5** | Post-Q27 handoff doc hygiene | done (Q28 #171) |
| **I1** | Escort stationing `1D09:03C2` | done (v0.6.13, Q29 #172) |
| **I2** | `0x4C52` DOSBox border A/B | done (#173) |
| **I3** | ALG-AI-004 resign bookkeeping trace | done (v0.6.14, #174) |
| **I4** | ALG-012 patrol/wait wake | done (v0.6.15, #175) |
| **I1b** | Escort station sort [T] ruleset honesty | done (#176) |
| **J0** | Q30 handoff + slice tracker post–#176 | done (Q30) |
| **J1** | Escort `1D09:03C2` eight-dir + `006C` first-hit | done (v0.6.16, Q30) |
| **J-trace** | Static trace `03C2` 20-angle vs 8-dir | done (#180) |
| **J-UI** | CvC order paths, `#mapBusy`, drop `roundProgress` | done (#181) |

## Q31 (closed 2026-11-29 — see `agents/q31-multi-track-handoff-2026-11-21.md`)

| Slice | Deliverable | Status |
|-------|-------------|--------|
| **J1b / A1** | Escort station 20-probe random window | done (v0.6.17) — `idiv (2n+1)`, `n=3`; one roll per activation |
| **J2 / A2** | DOSBox `0x4C52` rim evidence | closed. DOSBox 0.74-3 run `agents/evaluation/4c52-dosbox-runs/4c52-dosbox-2026-11-29.txt`. Real `0x4C52` bytes write `−1` after eight failures at `y=1` and at `y=30`. Callees were stubbed. A campaign save was not activated, and that is not remaining work |
| **J3 / A3** | ALG-AI-004 `0xDF58` static trace | done (2026-11-24, accept correction 2026-11-25, re-checked 2026-11-29). Owner 0 is zeroed; resign is before crush; accept crushes at once |
| **B1** | DOS production ship-mix | done (#104) |
| **B2** | DOS production own-unit inventory (`PlayerView`) | done (#184) |
| **C1** | Diagonal shoreline / shared sea atlas | done (#76, #95) |
| **C2** | GitHub Actions Node 24 majors | done (#96) |
| **C3** | Performance integration baseline | done (#94) |
| **C4** | `WORKSTREAM_STATUS` refresh | done (2026-11-29). Ledger date refreshed. Roadmap and the ruleset carrier summary match main |
| **D1–D4** | Observer path polish | done (v0.7.25). Lab order paths use the destinations toggle and start on. Selection clears the cached route. Smoke counts the path stroke |

Closed with the tranche, not left as next work:

- The 10-slot fighter list (`player*0x3C+0x78`) has no gameplay store. Empirata leaves it empty. v0.7.26 walks the 20-slot army ring when the full-tank draw is 0, and again when the carrier search misses.
- The `0x4C52` DOSBox byte run is the evidence. A campaign save is not outstanding.
- The boarding class-3 glyph test is v0.7.27. A transport on the army's square drops the wait. v0.7.30 activates an army that is already aboard: open sea stays aboard, and a land step disembarks.
- v0.7.28 runs the ship explore probe before contact. `0x1DF56` does not change that step. v0.7.29 ranks a loaded transport's city by sea path length. The stay-fuel subtract is recorded in ALG-010; a carrier square skips it, and an owned city still refuels.
- iPad pan, pinch, and menu gestures were checked in use on 2026-11-29 and work.

**Policy:** patch semver (0.5.x) for shipped UI/behavior; **0.6.0** minor when classic became default (slice E). Further 0.6.x patches through 0.6.x classic expansion (F).