# Q54 — grade 2 ship contact order

## Observe

`0x1D50E` sends grade 2 (`62F4` ≠ 0) through the mask pair before `0x485E`. A hit returns. Order `0xE` then legalizes and skips the probe. Any other miss can still probe. Grade 2 does not run the late pair. Grade 1 skips the early pair, probes, then runs the late pair. Empirata v0.7.28 probes first for both grades.

`resolveCombat` already uses the `%200` threshold. The ALG-002 body still describes the older weighted test.

## Orient

Classic policy only. Grade 1 behavior stays. One engine slice, v0.7.31. The combat sentence is a correction in the same pull request, not a combat change.

## Decide

Run the existing mask pair before the probe when the grade is 2. Skip the attack call on go-home. Skip the probe for a transport whose sail order is `0xE`. Do not run the masks again after the probe.

## Act

Tests for a grade 2 attack that beats an uncharted probe, a grade 2 probe when the masks miss, and an order `0xE` heading that stays. Then the classic goldens.
