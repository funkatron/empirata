# Movement-phase defer — who is activated again (2026-11-30)

Image SHA-256 `145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b` (227408 bytes). Text only. Locals are the `0xF69E` frame.

## Pass count and the scan [D]

`0xF6E1` reads `63C0` for the active player. A computer stores pass count **1** at `[bp-2]` (`0xF6E8`). A human stores **0x64**. `[bp-0x12]` starts at 0 and counts deferred units. `[bp-0xA]` starts at 1 at `0xF78C` and means “this scan has not deferred anyone.”

Own units with a nonzero position word receive a fresh `19D4` byte from the type table at `0x168E` (`0xF748`). Everyone else is set to 0. The scan then starts at `rand() % 6D9E`.

A unit is activated only when its `19D4` byte is **greater than 0** (`0xF7BB`). The activator is `0xF804`.

## Who is deferred [D]

The activator returns **0** at `0xF880`. For a computer (`63C0 == 0`) whose own `19D4` is still **greater than 0** (`0xF8A5`), the phase clears `[bp-0xA]`, negates that byte (`0xF86A`), and increments the defer count. A human, or a computer whose byte is already 0 or negative, does not take that negate. A negative byte on this path is stored as 0 (`0xF8D6`).

The activator returns **nonzero** at `0xF810` (the human direction routine aborted). That also clears `[bp-0xA]`. If `14F2` equals the current index, this unit’s byte is negated and the defer count increments (`0xF85E`). If `14F2` names a different unit, the scan switches to that index and, when that byte is negative, negates it back to positive immediately (`0xF84B`) and activates it.

A computer stay is the traced return-0 that leaves the **current** byte positive. The stay epilogue returns 0 (`0x187B0`). It does not decrement this unit at `0x18A15`. The computer clear at `0x18DB8` writes `19D4[14F2]`, and the computer path does not store the activated index in `14F2`. The current byte therefore stays at the value loaded for this phase, and `0xF880` defers **this** unit.

A computer whose steps run until its own `19D4` is 0 is not deferred. The activator loops while the step returns nonzero and the byte is still positive (`0x18681`). The phase then sees a non-positive byte and skips the negate.

## When the deferred units run again [D]

Negated bytes fail the `19D4 > 0` test, so they are skipped for the rest of the scan.

If `[bp-0xA]` is 0 when the scan returns to its start index, `0xF96D` **skips** the restore loop and `0xF9C5` jumps to `0xF78C` for another scan. The computer defer path sets that flag to 0, so the restore does not run in the same scan that deferred the unit.

The next scan still skips the negative bytes. If that scan finishes with `[bp-0xA]` still 1, the defer count still positive, and the pass count still positive, `0xF97F` decrements the pass count and `0xF989` walks every slot from `6D9E−1` down through 0. Each negative `19D4` is negated back to positive. `[bp-0xA]` is cleared. `0xF9C5` starts one more scan, and those units are activated because their bytes are positive again.

The computer pass count starts at 1, so this restore happens **once**. A later stay can negate the byte again, and a zero pass count leaves it negative until the next phase reloads `19D4` from the type table.

## Empirata

Do not add a second tranche for every unit that still has `spent` left. DOS defers a computer unit only when the activator returns 0 while **that** unit’s `19D4` is still positive, then restores every such unit together for one later scan. Empirata v0.7.39 does that. A unit that already stepped is not in the second wave. A deferred fighter stay burns loiter fuel and leaves the move points in place.