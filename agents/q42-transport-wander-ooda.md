# Q42 — loaded transport order 3

## Observe

`0x1D114` always runs for a loaded transport. When the city objective and the explore cell both miss, `0x1D16C` stores order 3 and a `03BF:0C46` heading unless the order byte is already 3. The same activation then dispatches order 3 through `0x3F64` / `0x45A2`. The bytes are in `agents/alg-ai-001-remaining-traces-2026-11-29.md`.

Empirata calls `classicLoadedTransportReissue` only while the transport has no Move To. A miss used to return no order. The idle step then rolled its own heading. A second miss ticked that heading, but the unit never carried sail order 3, so the chart reset (`0x1E901`) could not see it.

## Orient

Classic policy only. One slice: the order-3 fallback. `0x1D92C`, `0x40E4`, `0x45E4`, and the 20-slot army ring stay recorded and unimplemented. Modern AI does not call this reissue. Grade-1 goldens move because the first miss now draws the heading in the reissue and the order-3 tick still draws. Modern goldens stay.

## Decide

On a miss, store `classicSailOrder` 3 and `classicWander` from `classicWanderHeadingRoll`. If sail order is already 3, do not roll. The existing idle step then ticks and legalizes that heading. A newly charted foreign city within 10 clears sail order 3 even when the order kind is None, and clears the stored heading.

## Act

Tests cover the first roll, the second miss, a successful objective (no roll), and the chart reset. `npm test` includes the grade-1 goldens. Version 0.7.17.
