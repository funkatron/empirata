# ALG-AI-001 city tally `51A` (2026-11-29)

Image SHA-256 `145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b`. Flat 8086. No game bytes in this tree.

The word is `ES:51A + player*0xC8 + cityIndex*2`.

## Writers [D]

| Site | What it stores |
|---|---|
| `0xF0D2` | 0, for each player 0..3 and each city 0..0x63. New game. |
| `0x1EA21` | 1. The only store of 1. First chart of a city this player does not own, after the order 3 / `0xD` reset. |
| `0x19809` | 0. One word: current player `6CB4` times `0xC8`, plus city `[bp-0x12]`. The path at `0x197EE` is the one that stores. `jmp 0x19810` skips it. |
| `0x1F55C` | `inc`. Grade-2 army city task, after the cap accepts. |
| `0x1DC2E` | `add` cargo from `12C2:0DAD`. End of a committed transport objective. |
| `0x33FD` | `inc`. Standing scan, order `0xF`, only when the word is already nonzero. |
| `0x3478` | `add` cargo. Standing scan, order `0xB` and type 3, only when the word is already nonzero. |

Byte search of that image: `inc` at `0x33FD` and `0x1F55C`; `mov 0` at `0xF0D2` and `0x19809`; `mov 1` at `0x1EA21` only; `add` at `0x3478` and `0x1DC2E`.

## Grade-2 caps [D]

Army accept, after a nonzero tally, distance ≤ `0x14`, and a nonzero land path:

```
1f516 mov ax, 0x78
1f519 sub ax, es:[bx+0x6368]
1f522 idiv cx            ; cx = 10
1f538 cmp WORD PTR es:[bx+0x51a], cx
1f53d jl  1f542          ; tally < cap, then inc and order 0xF
```

`0x1F4FE` stores the city at `ds:0x91B2` on that same accept. Grade 1 (`0x1F590`) uses distance ≤ `0x0C`, writes order `0xF`, and does not increment. Combat 50 → cap 7. The first chart stores 1, so six later accepts land and the seventh sees 7.

Transport objective, linear `0x1DA38` (the short name `0xDA38`):

```
1da77 idiv 10            ; [bp-8] = combat/10
1da8c mov ax, 0x78       ; neutral owner
1da8f sub ax, [bp-8]
1dba1 mov ax, 0xb4       ; any other owner, then the same sub
1daae cmp tally, cx
1dab3 jl  1dab8          ; else the next city
```

Grade 1 (`62F6 == 0`) jumps past the cap. Combat 50 → neutral 115, enemy 175. The cargo add after the loop is not cap-checked.

## Standing scan [D]

`0x3303` is not a call target. It is the tail of `0x30EB` (prologue `0x30EB`, `retf` at `0x348F`). For each own unit (`1E46:08A7` nonzero): order `0xC` updates escort word `17F6` and skips the city word; order `0xF` resolves the city from `24A` and increments when the tally is nonzero; order `0xB` on type 3 adds cargo when the tally is nonzero.

## Readers left out of this slice

`0x1DC9A` is inside `0x1DC3C` and skips tally 0. That gate is in v0.7.16. `0x4115` is `0x40E4` (a city within 6 of `ds:0x8AD6`). `0x1F0DF` is the early-out of the chart routine; Empirata still treats "the city was not on this chart, and it is not ours" as that call.
