# ALG-009 — capture production reset timing (2026-11-30)

Image SHA-256 `145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b`.

## Reset at capture [D]

Post-assault helper `0x195C6` runs on a successful city capture from ALG-004. It writes owner `1098`, production word `E06 ← 0xFFFF`, aux `16A ← 0`, and the five `1662` bytes to `0xFF`. Empirata `adjudicateCityCapture` clears `production`, `progress`, and `firstCycle` in the same instant.

## Production phase vs movement [D]

The turn path at `0xE818` runs the production slice (`0xE9E0`, cities with `E06 < 0` prompt humans; computers jump `0xECF5`) before the movement phase (`0xF69E`). A city captured during movement therefore still had its **old** production choice for that turn's production pass (already finished). The reset applies immediately at capture; the **new** owner does not pick a replacement until a later production pass.

## Empirata

`playAiOpponent` calls `runAlgAi002Production` before `runAlgAi001Tranche`, mirroring production-before-movement. A city captured during the classic tranche stays at `production: null` until the **next** `playAiOpponent` production loop (or the human assigns in the lab UI). That matches the DOS order for computer capture. Parity on prompt timing for humans is **close** (lab assigns before `endTurn`; DOS prompts on the next unset pass).