# Local agent handoff — DOS AI parity (Q31 closed, v0.7.30)

The engine through **v0.7.30** is the ship explore probe, the sealift path length, and embarked-army activation. The table below is the older movement and observer history. Q31 is closed.

## Done on `main` (movement + Q30 + observer)

| Item | Status |
|------|--------|
| G1–G3 production + masks + `0x3ADC` | **#161–#163** (v0.6.7–0.6.8) |
| H1a chart `ES:234` passability | **#165** (v0.6.9) |
| H1b rim bearing / `classicResolveLegalDirection` | **#167** (v0.6.10) |
| H2 islands rim regression fixture | **#168** (v0.6.11) |
| H3 `0x4C52` parity doc | **#169** |
| H4 escort `0x4600` close-range | **#170** (v0.6.12) |
| I1 escort station **[T]** rank | **#172** (v0.6.13) |
| I2 `0x4C52` DOSBox protocol | **#173** (doc) |
| I3 ALG-AI-004 resign doc | **#174** (v0.6.14) |
| I4 ALG-012 wake set | **#175** (v0.6.15) |
| I1b escort station [T] ruleset | **#176** |
| J0 Q30 handoff / tracker | **#177** |
| J1 escort 8-dir + `006C` first-hit | **#178** (v0.6.16) |
| J1 static trace (20-angle vs 8-dir) | **#179–#180** |
| Observer order overlays + `#mapBusy` | **#181** |

See **`agents/q28-post-q27-slices.md`**, **`agents/q29-i1-escort-station-ooda-plan.md`**, **`agents/q30-j1-escort-first-hit-ooda-plan.md`**.

## Q31 (closed 2026-11-29)

**Master plan:** **`agents/q31-multi-track-handoff-2026-11-21.md`**. Row list: **`agents/classic-migration-slices.md`**.

| Track | Focus |
|-------|--------|
| **A** | done — random window v0.6.17; `0x4C52` byte run; `0xDF58` re-checked |
| **B** | done — ship-mix **#104**, inventory **#184** |
| **C** | done — coast **#76/#95**, CI **#96**, docs **#94**, ledger refresh 2026-11-29 |
| **D** | done — observer paths **v0.7.25**. iPad pan, pinch, and menu gestures were checked in use and work |

Closed findings, not open work:

- The 10-slot fighter list at `player*0x3C+0x78` has no gameplay store. It stays empty. A full tank still draws `rand() % 3`. v0.7.26 walks the 20-slot army ring on remainder 0, and after a carrier miss.
- `0x4C52` is closed by the DOSBox byte run. A campaign save was never activated, and that is not a remaining task.
- The boarding class-3 glyph test is v0.7.27. A transport on the army's square drops the wait. v0.7.30 activates an army that is already aboard: open sea stays aboard, and a land step disembarks.
- `0x1DF56` is called from `0x1D50E` only when the order is not `0xE`, and the body returns unless the order is `0xE`. It does not change the ship step. v0.7.28 runs the `0x485E` probe before the contact masks.
- `0xDA38` stores sea path length minus 1 (v0.7.29). Chebyshev is only the gate that must be strictly under that best.
- `0x18BFF` subtracts `(move points − 1)` on a stay when the chart glyph class is not 6. Class 6 skips it. `settleFighterLoiter` already covers the airborne case. An owned city still refuels.

## Local traces vs cloud GUI

- **Your local agent (terminal):** binary/DOSBox traces — **`agents/local-agent-trace-workflow.md`**, `tools/disasm_empire_anchor.py`.
- **Cloud agent:** `npm test`, fixtures, browser smoke — not a substitute for DOSBox on rim/escort.

## Commands

```bash
npm run build && npm test
node --test tests/alg-ai-001-escort-station.test.mjs tests/alg-ai-001-islands-rim-regression.test.mjs
```

## Branch policy

- `cursor/<topic>-85b7` off current `main`
- One slice per PR; preserve AGENTS one-ALG-per-PR where engine behavior changes