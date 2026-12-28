# The end of a game: whole map, and live matches (0.13.40)

**Observe**
- After a game against the computer the map stayed under the player's own fog. The manual (pp. 52-53, View) opens the whole world, or an opponent's view, when a game ends and only then.
- A live match never said it was over. `refreshSeat` hid the result and the seat went on "waiting", because `SeatView` had no outcome. With a match server, a campaign against the computer is a live match too.

**Orient**
- Nothing here changes a rule. Fog holds until `gameOutcome` says finished.
- Once finished no order is accepted (`applyCommand` rejects it), so the finished game holds no secret. It carries no seat link.
- Computer vs computer has its own Observe choice and is left alone.

**Decide**
- `getWorldView(game, faction)` in `src/engine/knowledge.ts`; it throws while the game runs.
- `SeatView.final?: Game`, sent only once finished. Older pages ignore it; a page on an older server behaves as before.
- **Map shows** in Overview: Whole world (default), What you knew, What Red (or Blue) knew. The choice is not saved; every running game resets it.

**Act**
1. `getWorldView`, `SeatView.final`, `LiveStatus.final`. Done when `tests/final-map.test.mjs` passes.
2. `finishedGame()`, `finalView()`, `showResult()` in `src/ui/main.ts` for both kinds of game; victory and defeat sound in a live match (`seatSoundCues`).
3. Browser checks: `smoke/ui-behavior.mjs` (local) and `smoke/live-local.mjs` (live match ended by the computer resigning).

**Risk:** the finished game is larger than a view. It is sent with each update of a finished match, which gets no more commands.
