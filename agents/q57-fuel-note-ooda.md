# Q57 — stay-fuel table cell

## Observe

`0x18B38` enters the fuel path only for a fighter. Chart class `0xFF` is class −1, a city. An owned city calls `0x192A3` (fuel 20, move points 0) and returns before `0x18BFF`. Any other city destroys the fighter. The mapping cell still called the stay subtract unknown.

## Orient

Documentation only. No semver bump. Do not dump fuel on an owned city. Do not add the foreign-city destroy in this note.

## Decide

Record the city return and retire the `[?]` cell. Leave the loiter schedule as still needing a trace.

## Act

One docs pull request on `main` after the v0.7.32 stack merge.
