# Q63 — classic defer / second pass (closed docs)

## Observe

DOS `0xF69E` may restore a deferred unit once per turn (`0xF880`, pass count 1). That pairs with the `14F2` stay clear and in-activator multistep loops. v0.7.35 already charges loiter fuel and zeros fighter `spent` after each activation.

## Orient

A naive second tranche pass broke escort and carrier depth tests because DOS defer is not “every unit with leftover spent.”

## Decide

Docs only. No engine slice until a call-specific defer rule is traced.

## Act

Point ALG-010 mapping at `agents/alg-ai-001-14f2-trace-2026-11-29.md`.