# Q62 — ALG-009 capture timing

## Observe

`0x195C6` clears `E06` on capture. `0xE9E0` runs before `0xF69E`. Empirata production runs before the classic tranche in `playAiOpponent`.

## Orient

Documentation only. No semver bump. No change to capture adjudication.

## Decide

Record the order and close the mapping “needs fixture” note.

## Act

One docs PR on `main`.