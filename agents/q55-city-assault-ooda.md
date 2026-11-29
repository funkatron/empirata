# Q55 — city assault remainder

## Observe

`0x19561` calls `25E6:0F64`, divides by `0x64`, and compares `ES:6368[player]` with the remainder. `jl` at `0x19582` takes the repulse path when the word is less than the remainder. The grade helper `0xDE40` is not in this window.

Empirata compared a unit interval with `efficiency/100`, and classic policy scaled that efficiency by the grade factor.

## Orient

Shared conquest rule. Modern strategy code stays frozen. One engine slice, v0.7.32. The army is still lost on both outcomes.

## Decide

Draw `nextRandom15` and capture when the stored combat efficiency is greater than or equal to `value % 100`. Do not apply the grade factor.

## Act

Edge tests for a remainder the old half-range test would capture, and for remainder 0 at efficiency 0. Then both golden layouts.
