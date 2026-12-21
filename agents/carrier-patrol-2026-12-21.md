# Carrier patrols (v0.13.11)

**Observe.**
- Finding MF-05: a fighter patrol's endpoints were fixed map squares.
- A fighter given a patrol while aboard a carrier dropped the order at once. The standing-order loop called `moveUnit`, which refuses an embarked unit.

**Orient.** Manual p. 46 says a carrier fighter's patrol range is 6 (already enforced), and that "the target square is always kept relative to the carrier's position".

**Decide.** Edward chose MF-05. The rule comes from the manual text; there is no binary trace.

**Act.**
- The patrol order gains `carrierId`, which `setOrder` sets for a fighter aboard a carrier.
- At each step, standing orders rebuild `from` as the carrier's square and `to` as the carrier plus the original offset, clamped to the map.
- An embarked fighter launches with `launchFighter`. Landing back aboard turns the next leg outward.
- A missing carrier ends the order with `order.noRoute`.
- The save check accepts a string `carrierId`.
- No computer player issues patrols, so the frozen AI is unchanged.
