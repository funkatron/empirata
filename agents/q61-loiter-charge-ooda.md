# Q61 — classic loiter charge at activation end

## Observe

DOS burns unused move points inside `0x1869D` on a stay during `0xF69E`. `14F2` is human-only; computers never write it (trace `agents/alg-ai-001-14f2-trace-2026-11-29.md`). Empirata waited until `endTurn` for every owner, including classic AI.

## Orient

One engine slice, v0.7.35. Human `endTurn` and Skip stay. Owned city and carrier skip stay. Do not model `14F2` or the defer pass.

## Decide

`applyFighterLoiterFuel` at the end of each classic unit activation; `remaining <= 0` avoids a second charge at `endTurn`.

## Act

Extend `fighter-loiter-fuel.test.mjs`, then goldens.