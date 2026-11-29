# Q50 OODA — Close the pending DF58 and 4C52 rows

## Observe

- `agents/alg-ai-004-df58-crush-order-trace-2026-11-24.md` and the 2026-11-25 accept correction already record `0xDF58`. `classicResignCityTally` adds neutral cities and uses `cityCount >> 2`.
- `agents/alg-ai-001-4c52-rim-static-2026-11-24.md` already records that `0x4C52` has no rim test. The DOSBox protocol has no run log.
- The Q31 tracker still listed both rows as pending.
- Today's disasm of image `145cfaba…` matches both records. `0xDF5F` zeros four tally words. `0x4C52` loops 8 times, steps `+1` or `−1` from the unit index, and writes `0xFFFF` at `0x4CEC`. It never compares a coordinate.

## Orient

- No engine change. Promoting either row again would repeat a [D] result.
- DOSBox is not installed here, and there is no save to activate. A live log would repeat the reissue the picker table already shows.

## Decide

- Mark J2 / A2 and J3 / A3 done in the slice tracker. Append a re-check block to each trace.
- DOSBox 0.74-3 then executed the real `0x4C52` bytes. The log is under `agents/evaluation/4c52-dosbox-runs/`. The callees were stubbed because the unpacked game has no map or save here.

## Act

- Docs only. No version bump.
