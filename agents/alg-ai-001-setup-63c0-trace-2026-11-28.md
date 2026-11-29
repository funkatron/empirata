# ALG-AI-001 setup words `63C2`, `63C4`, `63C6`

```text
RUN_ID: setup-63c0-2026-11-28
TRACE_ID: setup-63c0
IMAGE_SHA256: 145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b (227408)
FINDING: 63C2, 63C4, and 63C6 are 63C0[1], 63C0[2], and 63C0[3]. Zero is a computer. Nonzero is a human. A computer's starting city is set to produce fighters.
EMPIRATA_GAP: the carrier scan still does not run. Its E06==1 test is the city's current production type, which starts as fighter only for a computer.
NOTES: clear 0x7D2F; human stores 0x7DA7, 0x7DF8, 0x7E49; placement 0xE4E6, 0xE63B, 0xE6E8; force-computer 0xED63
```

These are not a separate trio. `63C0` is a word array indexed by player. `63C0 + player*2` is the address: player 1 is `63C2`, player 2 is `63C4`, player 3 is `63C6`. The glossary row and ALG-AI-003 already say nonzero means human and zero means computer. This trace is the city-placement use that the carrier note left open.

## 1. New-game menu `0x7D2F` [D]

The loop index runs 4, 3, 2, 1. Each pass writes `63C0[p] = 0`, `840[p] = 0`, and `6DA6[p] = 0xFF`. Human count `646C` is cleared. Player count `6C7E` starts at 2.

The three menu words are `[bp-2]`, `[bp-6]`, and `[bp-8]`, for players 1, 2, and 3.

| Menu word | Effect |
|---|---|
| 0 | Human. `63C0[p] = 1`, `646C` increments, `6DA6[p] = p`. Player 3 also increments `6C7E`. |
| 1 | Computer grade A. `840[p] = 1`. `63C0[p]` stays 0. Player 3 also increments `6C7E`. |
| 2 | Computer grade B. `840[p] = 2`. `63C0[p]` stays 0. Player 3 also increments `6C7E`. |

The stores are absolute because each player has its own block: `63C2`/`842`/`6DA7`, then `63C4`/`844`/`6DA8`, then `63C6`/`846`/`6DA9`. Any other menu value leaves that player as the cleared computer with grade 0.

## 2. Starting city `0xE4E6` [D]

Three copies, one per player. Current player `6CB4` and city owner `1098` are set to 1, then 2, then 3. The chosen city index is saved at `1502`, `1504`, or `1506` (`1500[p]`).

| `63C0[p]` | Starting city's `E06` |
|---|---|
| 0 (computer) | `1` (production type 1, fighter). Then a near call with the pushed words `1`, player, `1` returns the value stored in `18F4[city]`. |
| nonzero (human) | `0xFFFF` (unset). The call is skipped. |

`E06` is the production-type word from ALG-008 and ALG-009. Type 1 is a fighter. The computer production chooser `0x3490` overwrites it later, so the carrier scan's `E06 == 1` test means "this city is currently set to produce a fighter," not "this is the start city." A computer start city begins that way. A human start city begins unset.

## 3. All-computer start `0xED43` [D]

If `6396 != 0`, this path does not ask for a world map. `rand % 2 + 2` is stored in `6C7E` (2 or 3 players). `63C2`, `63C4`, and `63C6` are written 0. `840[1]`, `840[2]`, and `840[3]` are written 2. Human count `646C` is 0. Ids `6DA7` and `6DA8` are 1 and 2, and `6DA9` is 3 when the player count is 3.

`6396` is set to 1 at `0xA21B` when a menu result equals `0x140`, and cleared at `0xA265` and `0xA384`. What menu `0x140` is labeled is not in this trace.

When `6396 == 0`, the same function reaches the `Random` / `Select` prompt whose title is `World Map?` (`DS:17BA`, `DS:17CC`).

## 4. Later read `0xFE1A` [D]

Entered only when `646C >= 2` and the current player's `6D8E` word is at most 100. A player is marked in the routine when `638E[p] == 0` and `63C0[p] != 0`. Player 3 is left unmarked when `6C7E == 2`. The marked humans are the ones whose city `18F4` words are compared, and only a human (`63C0[p] != 0` again at `0xFF40`) can replace the running minimum. The rest of the routine is not part of the setup-word question.

## Carrier scan

`0x1D335` keeps an owned city when `E06 == 1`. That is current fighter production. It is true of a computer's starting city until `0x3490` or a capture (`0x195C6` writes `0xFFFF`) changes the word. It is not a flag that stays 1 for the whole game.
