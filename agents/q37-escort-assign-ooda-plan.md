# Q37 OODA — grade-2 escort assignment 0x1D6AA (2026-11-28)

## Observe

- E4 (v0.7.9) runs `0x1DD44` and left `0x1D6AA` out. E1–E6 are on `main` through v0.7.11.
- `0x1D6AA` [D]: if `17F6[X]` is already at the limit, return. Otherwise scan slots from the end. Skip an empty location. Owner must be the current player. Type must be 4, 2, or 5 (submarine, destroyer, cruiser). Order must be 0, 3, 0xB, or 0xD. Distance is Chebyshev. The best starts at `0x270F` and only a strictly smaller distance replaces it. Order becomes `0xC`, `24A` = X, and `17F6` adds the escort's remaining HP (`163C`). The scan restarts while the tally is still under the limit. The only writer of `17F6` is that add.
- Callers, all grade 2 (`ES:504` != 0): loaded transport `0x1D0E4` limit 2, battleship `0x1D1F3` limit 2 (type byte 7 only), carrier `0x1D2EA` limit 5. Grade 1 never calls it.
- `moveUnit` clears standing orders. A same-turn escort step would drop `0xC` unless it is restored. Standing orders would also spend a computer escort's whole move allowance on the next turn.

## Orient

- One PR, ALG-AI-001, classic policy only. Grade 1 campaigns, including the golden seeds, must not call this.
- Do not implement carrier order `0xA` or the n=10 station search.
- Human escort still moves through standing orders. A classic computer's escort does not.
- The tally is stored. It is not recomputed from whoever is currently escorting.

## Decide

- `classicAssignShipEscorts` is the scan. Battleship reissue, loaded-transport reissue, and carrier status-1 reissue call it with limits 2, 2, and 5.
- The executor restores `0xC` after a step. Standing orders leave a classic computer escort for that executor.

## Act

Branch `cursor/classic-escort-assign-8ab4`. Tests in `tests/alg-ai-001-escort-assign.test.mjs`. Patch 0.7.12.
